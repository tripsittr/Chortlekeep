import { state } from '../core/state.js';
import { canAfford, pay, fmtCost } from '../core/utils.js';
import { logMsg } from './logger.js';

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
