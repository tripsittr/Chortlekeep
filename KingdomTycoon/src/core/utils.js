import { state, costs, TROOP_UPKEEP_PER_10 } from './state.js';

export function canAfford(cost) {
    return Object.entries(cost).every(([k, v]) => (state.resources[k] || 0) >= v);
}
export function pay(cost) {
    Object.entries(cost).forEach(([k, v]) => { state.resources[k] -= v; });
}
export function addYield(y) {
    Object.entries(y).forEach(([k, v]) => { state.resources[k] += v; });
}
export function fmtCost(cost) {
    return Object.entries(cost).map(([k, v]) => `${v} ${k}`).join(', ');
}
export function capitalize(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
export function fmtBonus(b) { return Object.entries(b || {}).map(([k, v]) => `+${v} ${k}/tick`).join(' ') || '—'; }
export function hasBarracks() { return (state.buildings?.barracks || 0) > 0; }

// Progressive building costs: +25% per built
export function getBuildingCost(type) {
    const base = costs[type];
    const built = state.buildings[type] || 0;
    const multiplier = 1 + built * 0.25;
    const scaled = {};
    for (const [k, v] of Object.entries(base)) { scaled[k] = Math.ceil(v * multiplier); }
    return scaled;
}

export function computeTroopUpkeep() {
    let food = 0, gold = 0;
    for (const [type, count] of Object.entries(state.military.troops)) {
        const per10 = TROOP_UPKEEP_PER_10[type] || {};
        const scale = Math.ceil(count / 10);
        food += (per10.food || 0) * scale;
        gold += (per10.gold || 0) * scale;
    }
    return { food, gold };
}
