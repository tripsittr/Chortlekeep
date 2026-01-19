import { state } from '../core/state.js';
import { addYield } from '../core/utils.js';
import { computeTroopUpkeep } from '../core/utils.js';
import { computeIncome } from './income.js';
import { processTrainingQueue } from './military.js';

export function tick() {
    state.tick += 1;
    const income = computeIncome();
    addYield(income);
    const foodUpkeep = Math.ceil(state.resources.population / 5);
    state.resources.food -= foodUpkeep;
    if (state.resources.food < 0) { state.happiness = Math.max(0, state.happiness - 5); }
    const upkeep = computeTroopUpkeep();
    state.resources.food -= upkeep.food;
    state.resources.gold -= upkeep.gold;
    processTrainingQueue();
    if (state.military.cooldownTicks > 0) state.military.cooldownTicks -= 1;
    for (const key of Object.keys(state.cooldowns)) {
        if (state.cooldowns[key] > 0) state.cooldowns[key] -= 1;
    }
}
