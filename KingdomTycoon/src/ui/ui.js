import { state, TICK_MS, AUTOSAVE_EVERY, save, defaultState, migrateState, TROOP_TRAIN_COST } from '../core/state.js';
import { capitalize, fmtBonus, fmtCost, getBuildingCost, hasBarracks, canAfford, pay, computeTroopUpkeep } from '../core/utils.js';
import { computeIncome, marketTrade, buy, tick, conquerTerritory, upgradeBarracks, trainTroop, gatherWood, gatherFood, gatherGold, computeUpgradeCost, applyUpgrade, setLogger, computeAttackPower } from '../systems/index.js';

function log(msg) {
    const li = document.createElement('li');
    li.textContent = `[${new Date().toLocaleTimeString()}] ${msg}`;
    const list = document.getElementById('logList');
    list.appendChild(li);
    list.scrollTop = list.scrollHeight;
}
setLogger(log);

export function render() {
    const { gold, wood, food, stone, metal, population } = state.resources;
    document.getElementById('gold').textContent = gold;
    document.getElementById('wood').textContent = wood;
    document.getElementById('food').textContent = food;
    const stoneEl = document.getElementById('stone'); if (stoneEl) stoneEl.textContent = stone;
    const metalEl = document.getElementById('metal'); if (metalEl) metalEl.textContent = metal;
    document.getElementById('population').textContent = population;
    document.getElementById('tick').textContent = state.tick;

    const income = computeIncome();
    document.getElementById('incomeText').textContent = `Income: +${income.gold} gold / +${income.wood} wood / +${income.food} food / +${income.stone} stone / +${income.metal} metal per tick`;

    const bgrid = document.getElementById('buildingsGrid');
    if (bgrid) {
        // Clear grid before re-rendering to avoid duplication each tick
        bgrid.innerHTML = '';

        for (const [type, count] of Object.entries(state.buildings)) {
            const card = document.createElement('div');
            card.className = 'stat';
            const name = document.createElement('span');
            name.textContent = capitalize(type);
            const val = document.createElement('strong');
            val.textContent = count;
            card.appendChild(name);
            card.appendChild(val);
            bgrid.appendChild(card);
        }
    }
    updateBuildButtons();
    updateGatherButtons();
    const panel = document.getElementById('militaryPanel');
    if (panel) {
        if (hasBarracks()) { panel.classList.remove('hidden'); renderMilitary(); }
        else { panel.classList.add('hidden'); }
    }
}

function updateGatherButtons() {
    const gw = document.getElementById('gatherWoodBtn');
    const gf = document.getElementById('gatherFoodBtn');
    const gg = document.getElementById('gatherGoldBtn');
    const applyCooldownAnim = (btn, active) => {
        if (!btn) return;
        if (active) {
            if (btn.dataset.cooldownActive !== 'true') {
                btn.style.setProperty('--cooldownMs', `${TICK_MS / 2}ms`);
                btn.classList.add('cooldown');
                btn.dataset.cooldownActive = 'true';
                setTimeout(() => { btn.classList.remove('cooldown'); btn.dataset.cooldownActive = 'false'; }, TICK_MS / 2);
            }
        } else {
            btn.classList.remove('cooldown');
            btn.dataset.cooldownActive = 'false';
        }
    };
    if (gw) { const active = state.cooldowns.gatherWood > 0; gw.disabled = active; gw.title = `Gather +${state.upgrades.gather.wood} wood per click`; applyCooldownAnim(gw, active); }
    if (gf) { const active = state.cooldowns.gatherFood > 0; gf.disabled = active; gf.title = `Gather +${state.upgrades.gather.food} food per click`; applyCooldownAnim(gf, active); }
    if (gg) { const active = state.cooldowns.gatherGold > 0; gg.disabled = active; gg.title = `Gather +${state.upgrades.gather.gold} gold per click`; applyCooldownAnim(gg, active); }
}

export function updateBuildButtons() {
    document.querySelectorAll('.actions .action').forEach(btn => {
        const type = btn.dataset.type;
        if (!type) return;
        if (type === 'market') { btn.disabled = false; return; }
        const cost = getBuildingCost(type);
        let disabled = !canAfford(cost);
        if (type === 'barracks') {
            const requiredHouses = 8;
            disabled = disabled || state.buildings.barracks > 0 || (state.buildings.house || 0) < requiredHouses;
            btn.title = `Requires ${requiredHouses} Houses`;
            // Hide barracks button until requirement met
            btn.classList.toggle('hidden', (state.buildings.house || 0) < requiredHouses);
        }
        if (type === 'mine') {
            const needLumberyard = (state.buildings.lumberyard || 0) < 1;
            disabled = disabled || needLumberyard;
            btn.title = needLumberyard ? 'Requires 1 Lumberyard' : btn.title;
            // Hide mine button until unlocked
            btn.classList.toggle('hidden', needLumberyard);
        }
        btn.disabled = disabled;
        // dynamic cost label
        const small = btn.querySelector('small');
        if (small) small.textContent = `Cost: ${fmtCost(cost)}`;
    });
}

// -------- World Map (SVG with pan/zoom) ---------
let mapScale = 1;
let mapOffsetX = 0;
let mapOffsetY = 0;
let mapDragging = false;
let mapLastX = 0;
let mapLastY = 0;
let mapSelectedId = null;

// Simple layout for territories in a grid
const TERR_POSITIONS = (() => {
    const positions = {};
    const cols = 4; const cellW = 160; const cellH = 120; const margin = 20;
    state.map.territories.forEach((t, idx) => {
        const r = Math.floor(idx / cols);
        const c = idx % cols;
        positions[t.id] = { x: margin + c * (cellW + margin), y: margin + r * (cellH + margin), w: cellW, h: cellH };
    });
    return positions;
})();

function ownerClass(owner) {
    if (owner === 'player') return 'owner-player';
    if (owner === 'neutral') return 'owner-neutral';
    return 'owner-kingdom';
}

function ensureMapSidebar() {
    const nameEl = document.getElementById('mapSelName');
    const detailsEl = document.getElementById('mapSelDetails');
    const actionsEl = document.getElementById('mapSelActions');
    if (!mapSelectedId) {
        if (nameEl) nameEl.textContent = 'No selection';
        if (detailsEl) detailsEl.innerHTML = '<small>Select a territory to see actions.</small>';
        if (actionsEl) actionsEl.innerHTML = '';
        return;
    }
    const t = state.map.territories.find(tt => tt.id === mapSelectedId);
    if (!t) return;
    if (nameEl) nameEl.textContent = t.name;
    if (detailsEl) detailsEl.innerHTML = `<small>${t.owner === 'player' ? 'Owned' : t.owner === 'neutral' ? 'Neutral' : 'Kingdom'} · Defense ${t.defense} · Cost ${t.value} gold · Bonus ${fmtBonus(t.bonus)}</small>`;
    if (actionsEl) {
        actionsEl.innerHTML = '';
        const purchaseBtn = document.createElement('button'); purchaseBtn.className = 'ghost'; purchaseBtn.textContent = 'Purchase';
        const tradeBtn = document.createElement('button'); tradeBtn.className = 'ghost'; tradeBtn.textContent = 'Trade';
        const conquerBtn = document.createElement('button'); conquerBtn.className = 'ghost'; conquerBtn.textContent = 'Conquer';
        purchaseBtn.disabled = !(t.owner !== 'player' && canAfford({ gold: t.value }));
        tradeBtn.disabled = !(t.owner !== 'player' && canAfford({ wood: 100, food: 50 }));
        conquerBtn.classList.toggle('hidden', !hasBarracks() || t.owner === 'player');
        purchaseBtn.addEventListener('click', () => { purchaseTerritory(t.id); renderWorldMap(); render(); });
        tradeBtn.addEventListener('click', () => { tradeTerritory(t.id); renderWorldMap(); render(); });
        conquerBtn.addEventListener('click', () => { conquerTerritory(t); renderWorldMap(); render(); });
        actionsEl.appendChild(purchaseBtn);
        actionsEl.appendChild(tradeBtn);
        actionsEl.appendChild(conquerBtn);
    }
}

export function renderWorldMap() {
    const container = document.getElementById('worldMapContainer');
    if (!container) return;
    container.innerHTML = '';
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.classList.add('world-map-svg');
    svg.setAttribute('viewBox', `0 0 800 600`);
    const layer = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    layer.setAttribute('transform', `translate(${mapOffsetX},${mapOffsetY}) scale(${mapScale})`);
    svg.appendChild(layer);

    for (const t of state.map.territories) {
        const pos = TERR_POSITIONS[t.id]; if (!pos) continue;
        const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
        rect.setAttribute('x', pos.x);
        rect.setAttribute('y', pos.y);
        rect.setAttribute('width', pos.w);
        rect.setAttribute('height', pos.h);
        rect.setAttribute('rx', 12);
        rect.dataset.id = t.id;
        rect.classList.add('territory-shape', ownerClass(t.owner));
        if (mapSelectedId === t.id) rect.classList.add('selected');
        rect.addEventListener('click', (e) => {
            mapSelectedId = e.target.dataset.id;
            renderWorldMap();
        });
        layer.appendChild(rect);

        const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
        text.setAttribute('x', pos.x + 10);
        text.setAttribute('y', pos.y + 24);
        text.textContent = t.name;
        text.setAttribute('fill', '#e2e8f0');
        text.setAttribute('font-size', '12');
        layer.appendChild(text);
    }

    // Drag to pan
    svg.addEventListener('mousedown', (e) => { mapDragging = true; mapLastX = e.clientX; mapLastY = e.clientY; svg.classList.add('grabbing'); });
    window.addEventListener('mouseup', () => { mapDragging = false; svg.classList.remove('grabbing'); });
    window.addEventListener('mousemove', (e) => {
        if (!mapDragging) return;
        const dx = e.clientX - mapLastX; const dy = e.clientY - mapLastY;
        mapLastX = e.clientX; mapLastY = e.clientY;
        mapOffsetX += dx; mapOffsetY += dy;
        layer.setAttribute('transform', `translate(${mapOffsetX},${mapOffsetY}) scale(${mapScale})`);
    });
    // Wheel to zoom
    svg.addEventListener('wheel', (e) => {
        e.preventDefault();
        const delta = Math.sign(e.deltaY);
        const newScale = Math.min(2.5, Math.max(0.6, mapScale + (delta > 0 ? -0.1 : 0.1)));
        mapScale = newScale;
        layer.setAttribute('transform', `translate(${mapOffsetX},${mapOffsetY}) scale(${mapScale})`);
    }, { passive: false });

    container.appendChild(svg);
    ensureMapSidebar();
}

function purchaseTerritory(id) {
    const t = state.map.territories.find(tt => tt.id === id);
    if (!t || t.owner === 'player') return;
    const cost = { gold: t.value };
    if (!canAfford(cost)) { log(`Cannot purchase ${t.name}. Need ${fmtCost(cost)}.`); return; }
    pay(cost);
    t.owner = 'player';
    log(`Purchased ${t.name} for ${fmtCost(cost)}.`);
    render();
}
function tradeTerritory(id) {
    const t = state.map.territories.find(tt => tt.id === id);
    if (!t || t.owner === 'player') return;
    const cost = { wood: 100, food: 50 };
    if (!canAfford(cost)) { log(`Cannot trade for ${t.name}. Need ${fmtCost(cost)}.`); return; }
    pay(cost);
    t.owner = 'player';
    log(`Traded resources (${fmtCost(cost)}) for ${t.name}.`);
    render();
}

export function renderMilitary() {
    document.getElementById('barracksLevel').textContent = state.military.barracksLevel;
    const { troops, barracksLevel } = state.military;

    // Rebuild troop grid with lock states and clearer layout
    const grid = document.querySelector('.troop-grid');
    if (grid) {
        grid.innerHTML = '';
        const unlockByLevel = { militia: 1, swordsmen: 2, archers: 3, knights: 4, siege: 5 };
        const ordered = [
            { key: 'militia', label: 'Militia' },
            { key: 'swordsmen', label: 'Swordsmen' },
            { key: 'archers', label: 'Archers' },
            { key: 'knights', label: 'Knights' },
            { key: 'siege', label: 'Siege' },
        ];
        for (const { key, label } of ordered) {
            const card = document.createElement('div');
            const locked = barracksLevel < unlockByLevel[key];
            if (locked) card.classList.add('locked');
            const title = document.createElement('div');
            title.style.display = 'flex';
            title.style.justifyContent = 'space-between';
            const nameEl = document.createElement('strong');
            nameEl.textContent = label;
            const countEl = document.createElement('span');
            countEl.id = `${key}Count`;
            countEl.textContent = troops[key];
            title.appendChild(nameEl);
            title.appendChild(countEl);
            card.appendChild(title);

            const meta = document.createElement('div');
            const small = document.createElement('small');
            if (locked) {
                small.textContent = `Locked · Requires Barracks Lv ${unlockByLevel[key]}`;
            } else {
                const cost = TROOP_TRAIN_COST[key];
                small.textContent = `Cost: ${fmtCost(cost)}`;
            }
            meta.appendChild(small);
            card.appendChild(meta);

            const actionsWrap = document.createElement('div');
            actionsWrap.style.marginTop = '0.25rem';
            const trainBtn = document.createElement('button');
            trainBtn.className = 'ghost train-btn';
            trainBtn.dataset.type = key;
            trainBtn.textContent = 'Train';
            trainBtn.disabled = locked;
            trainBtn.addEventListener('click', () => { trainTroop(key); renderMilitary(); render(); });
            actionsWrap.appendChild(trainBtn);
            card.appendChild(actionsWrap);

            grid.appendChild(card);
        }
    }

    const upkeep = computeTroopUpkeep();
    document.getElementById('upkeepText').textContent = `Upkeep: ${upkeep.food} food / ${upkeep.gold} gold per tick`;
    // Conquer target selection removed from Military; handled in World Map
    const q = document.getElementById('trainingList'); q.innerHTML = '';
    for (const item of state.military.trainingQueue) {
        const li = document.createElement('li'); li.textContent = `${item.type} · ${item.remainingTicks} ticks remaining`;
        q.appendChild(li);
    }
}

// Attack preview removed; conquering via World Map only

let __gameLoopId = null;

function enterGame() {
    const gameRoot = document.getElementById('gameRoot');
    const startMenu = document.getElementById('startMenu');
    if (gameRoot) gameRoot.classList.remove('hidden');
    if (startMenu) startMenu.classList.add('hidden');
    render();
    if (__gameLoopId == null) {
        __gameLoopId = setInterval(() => {
            tick();
            render();
            if (state.tick % AUTOSAVE_EVERY === 0) { save(); log('Game saved.'); }
        }, TICK_MS);
    }
}

export function start() {
    // Show Start Menu as the main page; do not start the game yet
    const startMenu = document.getElementById('startMenu');
    if (startMenu) startMenu.classList.remove('hidden');
    wireStartMenu();

    // Save when the app/window is about to close or reload
    window.addEventListener('beforeunload', () => {
        try { save(); } catch { }
    });

    // Reset button removed
    document.querySelectorAll('.action').forEach(btn => {
        const type = btn.dataset.type;
        // Only bind build/market actions when a data-type exists; gather buttons are handled separately
        if (!type) return;
        if (type === 'market') btn.addEventListener('click', marketTrade);
        else btn.addEventListener('click', () => { buy(type); render(); });
    });

    const upgBtn = document.getElementById('barracksUpgradeBtn'); if (upgBtn) upgBtn.addEventListener('click', () => { upgradeBarracks(); renderMilitary(); render(); });
    document.querySelectorAll('.train-btn').forEach(btn => { if (btn) btn.addEventListener('click', () => { trainTroop(btn.dataset.type); renderMilitary(); render(); }); });
    // Attack button removed from Military

    // Map modal
    const openMapBtn = document.getElementById('openMapBtn');
    const mapModal = document.getElementById('mapModal');
    const closeMapBtn = document.getElementById('mapCloseBtn');
    if (openMapBtn && mapModal) openMapBtn.addEventListener('click', () => { mapModal.classList.remove('hidden'); renderWorldMap(); });
    if (closeMapBtn && mapModal) closeMapBtn.addEventListener('click', () => { mapModal.classList.add('hidden'); });

    // Upgrades modal
    const openUpgBtn = document.getElementById('openUpgradesBtn');
    const upgModal = document.getElementById('upgradesModal');
    const closeUpgBtn = document.getElementById('upgradesCloseBtn');
    if (openUpgBtn && upgModal) openUpgBtn.addEventListener('click', () => { upgModal.classList.remove('hidden'); renderUpgrades(); });
    if (closeUpgBtn && upgModal) closeUpgBtn.addEventListener('click', () => { upgModal.classList.add('hidden'); });

    // Manual gather
    const gw = document.getElementById('gatherWoodBtn'); const gf = document.getElementById('gatherFoodBtn'); const gg = document.getElementById('gatherGoldBtn');
    if (gw) gw.addEventListener('click', () => { gatherWood(); render(); });
    if (gf) gf.addEventListener('click', () => { gatherFood(); render(); });
    if (gg) gg.addEventListener('click', () => { gatherGold(); render(); });

    // Dev Console modal and shortcut
    const devConsoleModal = document.getElementById('devConsoleModal');
    const devConsoleCloseBtn = document.getElementById('devConsoleCloseBtn');
    const consoleInput = document.getElementById('consoleInput');
    const consoleRunBtn = document.getElementById('consoleRunBtn');
    const consoleOutputList = document.getElementById('consoleOutputList');
    if (devConsoleCloseBtn && devConsoleModal) devConsoleCloseBtn.addEventListener('click', () => { devConsoleModal.classList.add('hidden'); });
    if (consoleRunBtn && consoleInput && consoleOutputList) consoleRunBtn.addEventListener('click', () => {
        const cmd = consoleInput.value.trim();
        if (!cmd) return;
        runConsoleCommand(cmd, consoleOutputList);
        consoleInput.value = '';
    });
    if (consoleInput && consoleOutputList) consoleInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            const cmd = consoleInput.value.trim();
            if (!cmd) return;
            runConsoleCommand(cmd, consoleOutputList);
            consoleInput.value = '';
        }
    });
    window.addEventListener('keydown', (e) => {
        // Use physical key 'KeyY' to avoid mac Option producing special characters
        const isToggle = e.code === 'KeyY' && e.altKey && (e.ctrlKey || e.metaKey);
        if (isToggle) {
            e.preventDefault();
            if (!devConsoleModal) return;
            const hidden = devConsoleModal.classList.contains('hidden');
            if (hidden) {
                devConsoleModal.classList.remove('hidden');
                if (consoleInput) consoleInput.focus();
            } else {
                devConsoleModal.classList.add('hidden');
            }
        }
    });
}

export function renderUpgrades() {
    const list = document.getElementById('upgradesModalList'); if (!list) return;
    list.innerHTML = '';
    const items = [
        { key: 'gatherWood', label: 'Gather Wood', levelText: `Lv ${state.upgrades.gather.wood}`, tooltip: `Effect: +1 wood per click per level (current: +${state.upgrades.gather.wood})` },
        { key: 'gatherFood', label: 'Forage Food', levelText: `Lv ${state.upgrades.gather.food}`, tooltip: `Effect: +1 food per click per level (current: +${state.upgrades.gather.food})` },
        { key: 'gatherGold', label: 'Collect Taxes', levelText: `Lv ${state.upgrades.gather.gold}`, tooltip: `Effect: +1 gold per click per level (current: +${state.upgrades.gather.gold})` },
        { key: 'buildingYield', label: 'Building Yield Rate', levelText: `x${state.upgrades.buildingYield.toFixed(2)}`, tooltip: `Effect: Building yields ×multiplier (+0.1 per upgrade). Current: x${state.upgrades.buildingYield.toFixed(2)}` },
        { key: 'troopPower', label: 'Soldier Strength', levelText: `x${state.upgrades.troopPower.toFixed(2)}`, tooltip: `Effect: Soldier power ×multiplier (+0.1 per upgrade). Current: x${state.upgrades.troopPower.toFixed(2)}` },
    ];
    for (const item of items) {
        const li = document.createElement('li'); li.title = item.tooltip;
        const header = document.createElement('div'); header.className = 'territory-header'; header.innerHTML = `<strong>${item.label}</strong><small>${item.levelText}</small>`;
        const details = document.createElement('div'); const cost = computeUpgradeCost(item.key);
        const effectText = {
            gatherWood: `Each level adds +1 wood per click.`,
            gatherFood: `Each level adds +1 food per click.`,
            gatherGold: `Each level adds +1 gold per click.`,
            buildingYield: `Each upgrade adds +0.1 to building yield multiplier.`,
            troopPower: `Each upgrade adds +0.1 to troop power multiplier.`
        }[item.key] || '';
        details.innerHTML = `<small>Cost: ${fmtCost(cost)}</small><br/><small>${effectText}</small>`;
        const actions = document.createElement('div'); actions.className = 'territory-actions';
        const btn = document.createElement('button'); btn.className = 'ghost'; btn.textContent = 'Upgrade'; btn.disabled = !canAfford(cost);
        btn.addEventListener('click', () => { applyUpgrade(item.key); renderUpgrades(); render(); });
        actions.appendChild(btn); li.appendChild(header); li.appendChild(details); li.appendChild(actions); list.appendChild(li);
    }
}

// ---------------- Developer Console ----------------
// In-memory console history
const CONSOLE_HISTORY = [];
let CONSOLE_HISTORY_INDEX = 0;

function pushConsoleOutput(listEl, text) {
    if (!listEl) return;
    const li = document.createElement('li');
    li.textContent = text;
    listEl.prepend(li);
}

function parseTokens(str) {
    return str.split(/\s+/).filter(Boolean);
}

function runConsoleCommand(input, listEl) {
    const tokens = parseTokens(input);
    const rawCmd = (tokens[0] || '').toLowerCase();
    const cmd = ALIASES[rawCmd] || rawCmd;
    const args = tokens.slice(1);
    try {
        switch (cmd) {
            case 'help':
                showHelp(listEl);
                break;
            case 'export':
                handleExport(args, listEl);
                break;
            case 'import':
                handleImport(listEl);
                break;
            case 'give':
                handleGive(args, listEl); render();
                break;
            case 'set':
                handleSet(args, listEl); render();
                break;
            case 'reset':
                handleReset(listEl); render();
                break;
            case 'addtroop':
                handleAddTroop(args, listEl); render();
                break;
            case 'clearterritories':
                handleClearTerritories(listEl); render();
                break;
            case 'setupgrade':
                handleSetUpgrade(args, listEl); render();
                break;
            case 'export':
                handleExport(args, listEl);
                break;
            case 'import':
                handleImport(listEl);
                break;
            default:
                pushConsoleOutput(listEl, `Unknown command: ${cmd}. Try 'help'.`);
        }
    } catch (err) {
        pushConsoleOutput(listEl, `Error: ${err?.message || String(err)}`);
    }
}

// IPC: handle console run from external Electron window and return outputs
try {
    if (window.electronAPI && typeof window.electronAPI.onConsoleRun === 'function') {
        window.electronAPI.onConsoleRun((cmd) => {
            const outputs = [];
            const fakeList = { prepend: (li) => { outputs.push(li.textContent); } };
            try {
                runConsoleCommand(cmd, fakeList);
            } catch (err) {
                outputs.push(`Error: ${err?.message || String(err)}`);
            }
            if (typeof window.electronAPI.sendConsoleResult === 'function') {
                window.electronAPI.sendConsoleResult(outputs);
            }
        });
    }
} catch { }

// Aliases for convenience
const ALIASES = {
    g: 'give',
    s: 'set',
    r: 'reset',
    at: 'addtroop',
    ct: 'clearterritories',
    su: 'setupgrade'
};

function handleGive(args, listEl) {
    // give <res|building|pop> <key> <amt>
    if (args.length < 3) { pushConsoleOutput(listEl, 'Usage: give <res|building|pop> <key> <amt>'); return; }
    const target = args[0].toLowerCase();
    const key = args[1].toLowerCase();
    const amt = Number(args[2]);
    if (Number.isNaN(amt) || !Number.isFinite(amt)) { pushConsoleOutput(listEl, 'Amount must be a number'); return; }

    if (target === 'res' || target === 'resource') {
        if (!(key in state.resources)) { pushConsoleOutput(listEl, `Unknown resource: ${key}`); return; }
        state.resources[key] += amt;
        pushConsoleOutput(listEl, `Gave ${amt} ${key}.`);
    } else if (target === 'building') {
        if (!(key in state.buildings)) { pushConsoleOutput(listEl, `Unknown building: ${key}`); return; }
        state.buildings[key] += Math.max(0, Math.floor(amt));
        pushConsoleOutput(listEl, `Gave ${amt} ${key} building(s).`);
    } else if (target === 'pop' || target === 'population') {
        state.resources.population += amt;
        state.resources.population = Math.max(0, state.resources.population);
        pushConsoleOutput(listEl, `Adjusted population by ${amt}.`);
    } else {
        pushConsoleOutput(listEl, 'Target must be res|building|pop');
    }
}

function handleSet(args, listEl) {
    // set <res|pop> <key> <value>
    if (args.length < 3) { pushConsoleOutput(listEl, 'Usage: set <res|pop> <key> <value>'); return; }
    const target = args[0].toLowerCase();
    const key = args[1].toLowerCase();
    const value = Number(args[2]);
    if (Number.isNaN(value) || !Number.isFinite(value)) { pushConsoleOutput(listEl, 'Value must be a number'); return; }

    if (target === 'res' || target === 'resource') {
        if (!(key in state.resources)) { pushConsoleOutput(listEl, `Unknown resource: ${key}`); return; }
        state.resources[key] = Math.max(0, value);
        pushConsoleOutput(listEl, `Set ${key} to ${value}.`);
    } else if (target === 'pop' || target === 'population') {
        state.resources.population = Math.max(0, value);
        pushConsoleOutput(listEl, `Set population to ${value}.`);
    } else {
        pushConsoleOutput(listEl, 'Target must be res|pop');
    }
}

function handleReset(listEl) {
    const fresh = defaultState();
    Object.assign(state, fresh);
    pushConsoleOutput(listEl, 'State reset to defaults (zeros).');
}

function handleAddTroop(args, listEl) {
    // addtroop <type> <amt>
    if (args.length < 2) { pushConsoleOutput(listEl, 'Usage: addtroop <type> <amt>'); return; }
    const type = args[0].toLowerCase();
    const amt = Number(args[1]);
    if (Number.isNaN(amt) || !Number.isFinite(amt)) { pushConsoleOutput(listEl, 'Amount must be a number'); return; }
    if (!(type in state.military.troops)) { pushConsoleOutput(listEl, `Unknown troop type: ${type}`); return; }
    state.military.troops[type] += Math.max(0, Math.floor(amt));
    pushConsoleOutput(listEl, `Added ${amt} ${type}(s).`);
}

function handleClearTerritories(listEl) {
    state.map.territories.forEach(t => { t.owner = 'neutral'; });
    pushConsoleOutput(listEl, 'Cleared all territory ownership to neutral.');
}

function handleSetUpgrade(args, listEl) {
    // setupgrade <gather|buildingYield|troopPower> [subkey] <value>
    if (args.length < 2) {
        pushConsoleOutput(listEl, 'Usage: setupgrade <gather|buildingYield|troopPower> [wood|food|gold] <value>');
        return;
    }
    const target = args[0].toLowerCase();
    if (target === 'gather') {
        if (args.length < 3) { pushConsoleOutput(listEl, 'Usage: setupgrade gather <wood|food|gold> <value>'); return; }
        const sub = args[1].toLowerCase();
        const value = Number(args[2]);
        if (!['wood', 'food', 'gold'].includes(sub)) { pushConsoleOutput(listEl, 'Subkey must be wood|food|gold'); return; }
        if (Number.isNaN(value) || !Number.isFinite(value)) { pushConsoleOutput(listEl, 'Value must be a number'); return; }
        state.upgrades.gather[sub] = Math.max(0, Math.floor(value));
        pushConsoleOutput(listEl, `Set gather ${sub} to ${value}.`);
    } else if (target === 'buildingyield') {
        const value = Number(args[1]);
        if (Number.isNaN(value) || !Number.isFinite(value)) { pushConsoleOutput(listEl, 'Value must be a number'); return; }
        state.upgrades.buildingYield = Math.max(0, value);
        pushConsoleOutput(listEl, `Set buildingYield to x${value}.`);
    } else if (target === 'trooppower') {
        const value = Number(args[1]);
        if (Number.isNaN(value) || !Number.isFinite(value)) { pushConsoleOutput(listEl, 'Value must be a number'); return; }
        state.upgrades.troopPower = Math.max(0, value);
        pushConsoleOutput(listEl, `Set troopPower to x${value}.`);
    } else {
        pushConsoleOutput(listEl, 'Unknown upgrade target. Use gather|buildingYield|troopPower');
    }
}

// Start Menu wiring
function wireStartMenu() {
    const startMenu = document.getElementById('startMenu');
    const newBtn = document.getElementById('startNewBtn');
    const loadBtn = document.getElementById('startLoadBtn');
    const importBtn = document.getElementById('startImportBtn');
    const optsBtn = document.getElementById('startOptionsBtn');
    const quitBtn = document.getElementById('startQuitBtn');
    const optionsModal = document.getElementById('optionsModal');
    const optionsCloseBtn = document.getElementById('optionsCloseBtn');
    if (newBtn) newBtn.addEventListener('click', () => { Object.assign(state, defaultState()); save(); enterGame(); });
    if (loadBtn) loadBtn.addEventListener('click', () => { try { const loadedRaw = localStorage.getItem('kingdom-tycoon-save'); if (loadedRaw) { const data = JSON.parse(loadedRaw); const migrated = migrateState(data); Object.assign(state, migrated); enterGame(); } } catch { } });
    if (importBtn) importBtn.addEventListener('click', () => { try { if (window.electronAPI && window.electronAPI.requestImport) { window.electronAPI.requestImport(); } } catch { } });
    if (optsBtn) optsBtn.addEventListener('click', () => { if (optionsModal) optionsModal.classList.remove('hidden'); });
    if (optionsCloseBtn && optionsModal) optionsCloseBtn.addEventListener('click', () => { optionsModal.classList.add('hidden'); });
    if (quitBtn) quitBtn.addEventListener('click', () => { try { if (window.electronAPI && window.electronAPI.quitApp) { window.electronAPI.quitApp(); } } catch { } });
    // From menu: open start
    try { if (window.electronAPI && window.electronAPI.onOpenStartMenu) { window.electronAPI.onOpenStartMenu(() => { if (startMenu) startMenu.classList.remove('hidden'); }); } } catch { }
}

function handleExport(args, listEl) {
    const name = (args[0] || '').trim() || `save-${new Date().toISOString().slice(0, 10)}`;
    if (!(window.electronAPI && typeof window.electronAPI.exportSave === 'function')) {
        pushConsoleOutput(listEl, 'Export not available in browser-only mode.');
        return;
    }
    try {
        const dataString = JSON.stringify(state);
        window.electronAPI.exportSave(name, dataString);
        pushConsoleOutput(listEl, `Export requested: ${name}`);
    } catch (err) {
        pushConsoleOutput(listEl, `Export failed: ${err?.message || String(err)}`);
    }
}

function handleImport(listEl) {
    if (!(window.electronAPI && typeof window.electronAPI.requestImport === 'function')) {
        pushConsoleOutput(listEl, 'Import not available in browser-only mode.');
        return;
    }
    try {
        window.electronAPI.requestImport();
        pushConsoleOutput(listEl, 'Import requested: choose a .kingdomsave file');
    } catch (err) {
        pushConsoleOutput(listEl, `Import failed: ${err?.message || String(err)}`);
    }
}

function showHelp(listEl) {
    const lines = [
        `──────── Commands ────────`,
        `help : Show this help`,
        `export <name> : Export current progress as <name>.kingdomsave`,
        `import : Import progress from a .kingdomsave file`,
        `give res|building|pop <key> <amt>`,
        `set res|pop <key> <value>`,
        `reset : Reset state to zeros`,
        `addtroop <type> <amt>`,
        `clearterritories : Set all territories to neutral`,
        `setupgrade gather|buildingYield|troopPower [...]`,
        ``,
        `──────── Aliases ────────`,
        `g=give  s=set  r=reset  at=addtroop  ct=clearterritories  su=setupgrade`,
        ``,
        `──────── Examples ───────`,
        `give res wood 50`,
        `give building lumberyard 1`,
        `set res gold 0`,
        `addtroop militia 10`,
        `setupgrade gather food 3`,
        `setupgrade buildingYield 1.6`,
        ``,
        `──────── Keys ───────────`,
        `Resources: gold, wood, food, stone, metal`,
        `Buildings: farm, lumberyard, mine, house, barracks`,
        `Troops: militia, swordsmen, archers, knights, siege`,
        ``,
        `Upgrades: gather wood=${state.upgrades.gather.wood}, food=${state.upgrades.gather.food}, gold=${state.upgrades.gather.gold}; buildingYield=x${state.upgrades.buildingYield.toFixed(2)}, troopPower=x${state.upgrades.troopPower.toFixed(2)}`,
    ];
    // Prepend in reverse so headers appear first
    for (let i = lines.length - 1; i >= 0; i--) {
        pushConsoleOutput(listEl, lines[i]);
    }
}

// Apply imported save data from main process
try {
    if (window.electronAPI && typeof window.electronAPI.onImportData === 'function') {
        window.electronAPI.onImportData((dataString) => {
            try {
                const parsed = JSON.parse(dataString);
                const migrated = migrateState(parsed);
                Object.assign(state, migrated);
                save();
                enterGame();
            } catch (err) {
                console.error('Failed to import save:', err);
            }
        });
    }
} catch (e) { /* no-op */ }

