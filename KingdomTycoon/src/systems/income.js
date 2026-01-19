import { state, yields } from '../core/state.js';

export function computeIncome() {
    const income = { gold: 0, wood: 0, food: 0, stone: 0, metal: 0 };
    const bym = state.upgrades?.buildingYield ?? 1;
    income.food += yields.farm.food * state.buildings.farm * bym;
    income.wood += yields.lumberyard.wood * state.buildings.lumberyard * bym;
    income.stone += (yields.mine.stone || 0) * state.buildings.mine * bym;
    income.metal += (yields.mine.metal || 0) * state.buildings.mine * bym;
    for (const t of (state.map?.territories ?? [])) {
        if (t.owner === 'player' && t.bonus) {
            income.wood += t.bonus.wood ?? 0;
            income.food += t.bonus.food ?? 0;
        }
    }
    return income;
}
