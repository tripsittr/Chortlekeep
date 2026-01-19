import { state, BARRACKS_UPGRADE_COSTS, BARRACKS_POP_REQ, TROOP_BASE_POWER, TROOP_TRAIN_COST, TROOP_TRAIN_TIME } from '../core/state.js';
import { canAfford, pay, fmtCost, hasBarracks } from '../core/utils.js';
import { logMsg } from './logger.js';

export function computeAttackPower() {
    const { troops, barracksLevel } = state.military;
    const morale = 0.8 + state.happiness / 200;
    const barracksBonus = 1 + (barracksLevel - 1) * 0.05;
    const troopMult = state.upgrades?.troopPower ?? 1;
    let power = 0;
    for (const [type, count] of Object.entries(troops)) {
        power += (count * (TROOP_BASE_POWER[type] || 1));
    }
    return Math.floor(power * morale * barracksBonus * troopMult);
}
export function computeDefensePower(territory) { return territory.defense; }

export function conquerTerritory(t) {
    if (t.owner === 'player') return;
    if (!hasBarracks()) return logMsg('Build Barracks first to lead an army.');
    if (state.military.cooldownTicks > 0) return logMsg('Army is regrouping. Please wait.');
    const atk = computeAttackPower();
    const def = computeDefensePower(t);
    if (atk >= Math.ceil(def * 1.1)) {
        const lossRatio = Math.min(0.3, Math.max(0.15, def / Math.max(1, atk) * 0.3));
        applyCasualties(lossRatio);
        t.owner = 'player';
        state.military.cooldownTicks = 5;
        logMsg(`Victory! Captured ${t.name}. Casualties ~${Math.round(lossRatio * 100)}%.`);
    } else {
        const lossRatio = 0.35 + (def - atk) / Math.max(def, 1) * 0.25;
        applyCasualties(Math.min(0.6, Math.max(0.35, lossRatio)));
        state.military.cooldownTicks = 10;
        logMsg(`Defeat at ${t.name}. Casualties suffered. Army regrouping.`);
    }
}

export function applyCasualties(ratio) {
    for (const type of Object.keys(state.military.troops)) {
        const count = state.military.troops[type];
        const lost = Math.floor(count * ratio);
        state.military.troops[type] = Math.max(0, count - lost);
    }
}

export function upgradeBarracks() {
    if (!hasBarracks()) return logMsg('Build Barracks first.');
    const lvl = state.military.barracksLevel;
    if (lvl >= 5) return logMsg('Barracks at max level.');
    const cost = BARRACKS_UPGRADE_COSTS[lvl];
    const popReq = BARRACKS_POP_REQ[lvl];
    if (state.resources.population < popReq) return logMsg(`Need at least ${popReq} population to upgrade barracks.`);
    if (!canAfford(cost)) return logMsg(`Cannot upgrade barracks. Need ${fmtCost(cost)}.`);
    pay(cost);
    state.military.barracksLevel += 1;
    logMsg(`Barracks upgraded to level ${state.military.barracksLevel}.`);
}

export function trainTroop(type) {
    if (!hasBarracks()) return logMsg('Build Barracks to train troops.');
    const unlockByLevel = { militia: 1, swordsmen: 2, archers: 3, knights: 4, siege: 5 };
    if (state.military.barracksLevel < unlockByLevel[type]) return logMsg(`${type} requires barracks level ${unlockByLevel[type]}.`);
    const cost = TROOP_TRAIN_COST[type];
    if (!canAfford(cost)) return logMsg(`Cannot train ${type}. Need ${fmtCost(cost)}.`);
    pay(cost);
    const time = Math.max(2, Math.ceil(TROOP_TRAIN_TIME[type] * (1 - (state.military.barracksLevel - 1) * 0.08)));
    state.military.trainingQueue.push({ type, remainingTicks: time });
    logMsg(`Training ${type} (ready in ${time} ticks).`);
}

export function processTrainingQueue() {
    const q = state.military.trainingQueue;
    if (!q.length) return;
    q.forEach(item => item.remainingTicks -= 1);
    while (q.length && q[0].remainingTicks <= 0) {
        const done = q.shift();
        state.military.troops[done.type] += 1;
        state.resources.population = Math.max(0, state.resources.population - 1);
        logMsg(`${done.type} ready for duty.`);
    }
}
