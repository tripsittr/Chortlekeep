import { state } from '../core/state.js';
import { canAfford, pay, getBuildingCost, fmtCost, hasBarracks } from '../core/utils.js';
import { logMsg } from './logger.js';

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
