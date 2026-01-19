import { state, yields, BARRACKS_UPGRADE_COSTS, BARRACKS_POP_REQ, TRADE_COST_NEUTRAL, TROOP_BASE_POWER, TROOP_TRAIN_COST, TROOP_TRAIN_TIME, save } from '../core/state.js';
import { canAfford, pay, addYield, computeTroopUpkeep, getBuildingCost, fmtCost, hasBarracks } from '../core/utils.js';

export function computeIncome() {
    const income = { gold: 0, wood: 0, food: 0, stone: 0, metal: 0 };
    const bym = state.upgrades?.buildingYield ?? 1;
    income.food += yields.farm.food * state.buildings.farm * bym;
    income.wood += yields.lumberyard.wood * state.buildings.lumberyard * bym;
    // Mines produce stone and metal (stone more common)
    income.stone += (yields.mine.stone || 0) * state.buildings.mine * bym;
    income.metal += (yields.mine.metal || 0) * state.buildings.mine * bym;
    // Territory passive bonuses
    for (const t of (state.map?.territories ?? [])) {
        if (t.owner === 'player' && t.bonus) {
            income.wood += t.bonus.wood ?? 0;
            income.food += t.bonus.food ?? 0;
            // Territories may grant gold; do not include stone/metal from territories currently
        }
    }
    return income;
}

export function tick() {
    state.tick += 1;
    const income = computeIncome();
    addYield(income);
    // Population food upkeep
    const foodUpkeep = Math.ceil(state.resources.population / 5);
    state.resources.food -= foodUpkeep;
    if (state.resources.food < 0) { state.happiness = Math.max(0, state.happiness - 5); }
    // Troop upkeep
    const upkeep = computeTroopUpkeep();
    state.resources.food -= upkeep.food;
    state.resources.gold -= upkeep.gold;
    // Training queue
    processTrainingQueue();
    // Military cooldown
    if (state.military.cooldownTicks > 0) state.military.cooldownTicks -= 1;
    // Gather cooldowns
    for (const key of Object.keys(state.cooldowns)) {
        if (state.cooldowns[key] > 0) state.cooldowns[key] -= 1;
    }
}

export function buy(type) {
    const cost = getBuildingCost(type);
    if (type === 'barracks') {
        if (state.buildings.barracks > 0) { return logMsg('You already have a Barracks.'); }
        const requiredHouses = 8;
        if ((state.buildings.house || 0) < requiredHouses) { return logMsg(`Barracks requires ${requiredHouses} Houses.`); }
    }
    if (type === 'mine') {
        if ((state.buildings.lumberyard || 0) < 1) { return logMsg('Mine requires at least 1 Lumberyard.'); }
    }
    if (!canAfford(cost)) { return logMsg(`Cannot afford ${type}. Need ${fmtCost(cost)}.`); }
    pay(cost);
    state.buildings[type] += 1;
    if (type === 'house') state.resources.population += 1;
    if (type === 'barracks') logMsg('Barracks constructed. Military unlocked!');
    logMsg(`Built ${type}. Spent ${fmtCost(cost)}.`);
}

export function marketTrade() {
    const tradeCost = { wood: 20 };
    if (!canAfford(tradeCost)) { return logMsg('Not enough wood to trade at market (need 20).'); }
    pay(tradeCost);
    state.resources.gold += 10;
    logMsg('Traded 20 wood for 10 gold at market.');
}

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

export function gatherWood() {
    if (state.cooldowns.gatherWood > 0) return;
    const amt = state.upgrades?.gather?.wood ?? 1;
    state.resources.wood += amt;
    state.cooldowns.gatherWood = 1; // 1 tick cooldown
    logMsg(`Gathered ${amt} wood.`);
}
export function gatherFood() {
    if (state.cooldowns.gatherFood > 0) return;
    const amt = state.upgrades?.gather?.food ?? 1;
    state.resources.food += amt;
    state.cooldowns.gatherFood = 1;
    logMsg(`Foraged ${amt} food.`);
}
export function gatherGold() {
    if (state.cooldowns.gatherGold > 0) return;
    const amt = state.upgrades?.gather?.gold ?? 1;
    state.resources.gold += amt;
    state.cooldowns.gatherGold = 1;
    logMsg(`Collected ${amt} gold.`);
}

export function computeUpgradeCost(type) {
    switch (type) {
        case 'gatherWood': { const lvl = state.upgrades.gather.wood; return { wood: 20 * lvl, gold: 5 * lvl }; }
        case 'gatherFood': { const lvl = state.upgrades.gather.food; return { food: 20 * lvl, gold: 5 * lvl }; }
        case 'gatherGold': { const lvl = state.upgrades.gather.gold; return { wood: 10 * lvl, food: 10 * lvl }; }
        case 'buildingYield': { const lvl = state.upgrades.buildingYield; return { wood: 50 * lvl, gold: 50 * lvl }; }
        case 'troopPower': { const lvl = state.upgrades.troopPower; return { gold: 80 * lvl }; }
        default: return { gold: 10 };
    }
}

export function applyUpgrade(type) {
    const cost = computeUpgradeCost(type);
    if (!canAfford(cost)) return logMsg(`Cannot upgrade. Need ${fmtCost(cost)}.`);
    pay(cost);
    switch (type) {
        case 'gatherWood': state.upgrades.gather.wood += 1; break;
        case 'gatherFood': state.upgrades.gather.food += 1; break;
        case 'gatherGold': state.upgrades.gather.gold += 1; break;
        case 'buildingYield': state.upgrades.buildingYield = +(state.upgrades.buildingYield + 0.1).toFixed(2); break;
        case 'troopPower': state.upgrades.troopPower = +(state.upgrades.troopPower + 0.1).toFixed(2); break;
    }
    logMsg('Upgrade applied.');
}

// lightweight logger hook
let logger = null;
export function setLogger(fn) { logger = fn; }
export function logMsg(msg) { if (logger) logger(msg); }
