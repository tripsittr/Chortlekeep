import { state } from '../core/state.js';
import { canAfford, pay } from '../core/utils.js';
import { logMsg } from './logger.js';

export function marketTrade() {
    const tradeCost = { wood: 20 };
    if (!canAfford(tradeCost)) { return logMsg('Not enough wood to trade at market (need 20).'); }
    pay(tradeCost);
    state.resources.gold += 10;
    logMsg('Traded 20 wood for 10 gold at market.');
}
