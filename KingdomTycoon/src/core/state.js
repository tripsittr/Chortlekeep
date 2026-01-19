export const TICK_MS = 1000;
export const AUTOSAVE_EVERY = 30;

export const yields = {
    farm: { food: 2 },
    lumberyard: { wood: 2 },
    // Mines now produce stone and metal; stone is more common
    mine: { stone: 2, metal: 1 },
};

export const costs = {
    farm: { wood: 20 },
    lumberyard: { wood: 25 },
    mine: { wood: 30 },
    house: { wood: 40, food: 10 },
    barracks: { wood: 300, stone: 120, gold: 150 },
};

export function seedKingdoms() {
    return [
        { id: 'rivermarch', name: 'Rivermarch', defenseRange: [40, 60], territories: ['rm-fields', 'rm-glen'] },
        { id: 'stonehold', name: 'Stonehold', defenseRange: [80, 120], territories: ['sh-quarry', 'sh-woods'] },
        { id: 'sunvale', name: 'Sunvale', defenseRange: [90, 110], territories: ['sv-market'] },
        { id: 'grimspire', name: 'Grimspire', defenseRange: [150, 180], territories: ['gs-fort'] },
        { id: 'frostgate', name: 'Frostgate', defenseRange: [200, 240], territories: ['fg-citadel'] },
    ];
}

export function seedTerritories() {
    return [
        { id: 'rm-fields', name: 'Rivermarch Fields', owner: 'kingdom', kingdomId: 'rivermarch', defense: 50, value: 80, bonus: { food: 1 }, status: 'available' },
        { id: 'rm-glen', name: 'Rivermarch Glen', owner: 'kingdom', kingdomId: 'rivermarch', defense: 60, value: 90, bonus: { food: 1 }, status: 'available' },
        { id: 'sh-quarry', name: 'Stonehold Quarry', owner: 'kingdom', kingdomId: 'stonehold', defense: 100, value: 120, bonus: { wood: 1 }, status: 'available' },
        { id: 'sh-woods', name: 'Stonehold Woods', owner: 'kingdom', kingdomId: 'stonehold', defense: 90, value: 110, bonus: { wood: 1 }, status: 'available' },
        { id: 'sv-market', name: 'Sunvale Market', owner: 'kingdom', kingdomId: 'sunvale', defense: 100, value: 140, bonus: { gold: 1 }, status: 'available' },
        { id: 'gs-fort', name: 'Grimspire Fort', owner: 'kingdom', kingdomId: 'grimspire', defense: 170, value: 200, bonus: { gold: 1 }, status: 'available' },
        { id: 'fg-citadel', name: 'Frostgate Citadel', owner: 'kingdom', kingdomId: 'frostgate', defense: 220, value: 280, bonus: { gold: 1, wood: 1 }, status: 'available' },
        { id: 'neutral-mill', name: 'Old Mill', owner: 'neutral', defense: 30, value: 60, bonus: { wood: 1 }, status: 'available' },
        { id: 'neutral-farm', name: 'Sunny Farm', owner: 'neutral', defense: 25, value: 50, bonus: { food: 1 }, status: 'available' },
        { id: 'neutral-crossroads', name: 'Crossroads', owner: 'neutral', defense: 40, value: 70, bonus: { gold: 1 }, status: 'available' },
    ];
}

export const BARRACKS_UPGRADE_COSTS = [
    null,
    { wood: 120, stone: 40, gold: 50 },
    { wood: 220, stone: 100, metal: 40, gold: 120 },
    { wood: 360, stone: 180, metal: 90, gold: 220 },
    { wood: 540, stone: 260, metal: 140, gold: 340 },
];
export const BARRACKS_POP_REQ = [null, 12, 18, 25, 35];
export const TROOP_BASE_POWER = { militia: 1, swordsmen: 3, archers: 3, knights: 6, siege: 8 };
export const TROOP_TRAIN_COST = {
    militia: { wood: 5, food: 5 },
    swordsmen: { wood: 10, food: 10, gold: 5 },
    archers: { wood: 15, food: 10, gold: 5 },
    knights: { wood: 30, food: 20, gold: 20 },
    siege: { wood: 40, gold: 40 },
};
export const TROOP_TRAIN_TIME = { militia: 3, swordsmen: 5, archers: 5, knights: 8, siege: 12 };
export const TROOP_UPKEEP_PER_10 = { militia: { food: 1 }, swordsmen: { food: 2, gold: 1 }, archers: { food: 2, gold: 1 }, knights: { food: 3, gold: 3 }, siege: { food: 2, gold: 3 } };
export const TRADE_COST_NEUTRAL = { wood: 100, food: 50 };

export const defaultState = () => ({
    tick: 0,
    playerKingdomName: 'Chortlekeep',
    resources: { gold: 0, wood: 0, food: 0, stone: 0, metal: 0, population: 0 },
    happiness: 80,
    buildings: { farm: 0, lumberyard: 0, mine: 0, house: 0, barracks: 0 },
    map: { territories: seedTerritories(), selectedTerritoryId: null },
    military: { barracksLevel: 1, troops: { militia: 0, swordsmen: 0, archers: 0, knights: 0, siege: 0 }, trainingQueue: [], cooldownTicks: 0 },
    kingdoms: seedKingdoms(),
    upgrades: { gather: { wood: 1, food: 1, gold: 1 }, buildingYield: 1, troopPower: 1 },
    cooldowns: { gatherWood: 0, gatherFood: 0, gatherGold: 0 },
});

export let state = null;

export function migrateState(s) {
    const d = defaultState();
    return {
        tick: s.tick ?? d.tick,
        playerKingdomName: s.playerKingdomName ?? d.playerKingdomName,
        resources: {
            gold: s.resources?.gold ?? d.resources.gold,
            wood: s.resources?.wood ?? d.resources.wood,
            food: s.resources?.food ?? d.resources.food,
            stone: s.resources?.stone ?? d.resources.stone,
            metal: s.resources?.metal ?? d.resources.metal,
            population: s.resources?.population ?? d.resources.population,
        },
        happiness: s.happiness ?? d.happiness,
        buildings: {
            farm: s.buildings?.farm ?? d.buildings.farm,
            lumberyard: s.buildings?.lumberyard ?? d.buildings.lumberyard,
            mine: s.buildings?.mine ?? d.buildings.mine,
            house: s.buildings?.house ?? d.buildings.house,
            barracks: s.buildings?.barracks ?? d.buildings.barracks,
        },
        map: s.map ?? d.map,
        military: s.military ?? d.military,
        kingdoms: s.kingdoms ?? d.kingdoms,
        flags: s.flags ?? {},
        upgrades: s.upgrades ?? d.upgrades,
        cooldowns: s.cooldowns ?? d.cooldowns,
    };
}

export function save() {
    localStorage.setItem('kingdom-tycoon-save', JSON.stringify(state));
}
export function load() {
    try {
        const raw = localStorage.getItem('kingdom-tycoon-save');
        if (!raw) return null;
        const data = JSON.parse(raw);
        return migrateState(data);
    } catch {
        return null;
    }
}
export function reset() { state = defaultState(); save(); }

// initialize state on module load (load save if present)
const loaded = load();
state = loaded ?? defaultState();
