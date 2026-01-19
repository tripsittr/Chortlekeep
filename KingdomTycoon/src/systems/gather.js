import { state, TICK_MS } from '../core/state.js';
import { logMsg } from './logger.js';

export function gatherWood() {
    if (state.cooldowns.gatherWood > 0) return;
    const amt = state.upgrades?.gather?.wood ?? 1;
    state.resources.wood += amt;
    state.cooldowns.gatherWood = 1;
    logMsg(`Gathered ${amt} wood.`);
    // Half cooldown fallback (0.5s) in case tick loop isn't running yet
    setTimeout(() => { state.cooldowns.gatherWood = 0; }, TICK_MS / 2);
}
export function gatherFood() {
    if (state.cooldowns.gatherFood > 0) return;
    const amt = state.upgrades?.gather?.food ?? 1;
    state.resources.food += amt;
    state.cooldowns.gatherFood = 1;
    logMsg(`Foraged ${amt} food.`);
    setTimeout(() => { state.cooldowns.gatherFood = 0; }, TICK_MS / 2);
}
export function gatherGold() {
    if (state.cooldowns.gatherGold > 0) return;
    const amt = state.upgrades?.gather?.gold ?? 1;
    state.resources.gold += amt;
    state.cooldowns.gatherGold = 1;
    logMsg(`Collected ${amt} gold.`);
    setTimeout(() => { state.cooldowns.gatherGold = 0; }, TICK_MS / 2);
}
