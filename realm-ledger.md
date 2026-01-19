# Realm Ledger

A compact kingdom management tycoon focused on taxation, edicts, and steady growth. Players balance citizen happiness, resource production, and gold flow while unlocking districts and governance tools.

## Elevator Pitch
- Be the steward of a growing realm.
- Collect taxes, build farms/lumberyards/mines, and enact edicts.
- Keep happiness up to avoid strikes; grow population to unlock new tiers.

## Core Loop
1. Build/upgrade production buildings (farms, lumberyards, mines).
2. Each tick generates resources; population consumes food.
3. Convert wood→gold at markets and invest in houses to grow population.
4. Enact edicts (e.g., "Tax Relief", "Festival Week") to tweak rates.
5. Hit milestones to unlock new districts and buildings.

## Resources
- Gold (currency), Wood (construction), Food (consumption), Population (workforce/housing), Happiness (0–100).

## Buildings (Tiers)
- T1: Farm (+2 food/tick), Lumberyard (+2 wood/tick), Mine (+2 gold/tick), House (+1 population, +1 food upkeep).
- T2 (unlock at Town milestone): Granary (+10% food retention), Sawmill (+1 wood/tick bonus to each lumberyard), Mint (+1 gold/tick bonus to each mine).
- T3 (unlock at City milestone): Manor (+3 population, +2 food upkeep), Academy (+research points/tick), Trade Post (caravan bonuses).

## Systems
- Upkeep: Population consumes 1 food per 5 people each tick; if food < 0, happiness -5.
- Taxes: Passive gold from population (0.1 gold per pop per tick). Edicts change tax rate ±50% and happiness ±10.
- Edicts: Temporary 60-second buffs/nerfs with cooldowns (e.g., "Tax Relief", "Harvest Focus", "Workday Extension").
- Events: Small chance each minute for mini-events (windfall wood, mine cave-in, bumper harvest).

## Progression & Milestones
- Hamlet (start) → Village (10 pop) → Town (25 pop) → City (60 pop).
- Each milestone unlocks buildings and edicts; grants a one-time bonus (gold, wood, research).
- Prestige: After City, reset for permanent +10% production bonus and a cosmetic banner.

## Player Workflows
- Build: Spend wood/food; watch affordability and upkeep.
- Convert: Use Market to turn 20 wood into 10 gold to fund early growth.
- Edicts: Pick one active edict at a time; manage happiness vs. income.
- Milestones: Target population thresholds; build houses and food first.

## UI Model (maps to current scaffold)
- Panels: Resources, Build, Edicts, Buildings, Log.
- Buttons disabled when unaffordable; tooltips show cost and upkeep.
- Happiness bar under Resources; warning when low.

## Balancing Snapshot (starter numbers)
- Base tick: 1s; autosave every 10 ticks.
- Population tax: 0.1 gold/pop/tick.
- Food upkeep: 1 food/5 pop/tick (rounded up).
- T2 building costs: Sawmill 60 wood, Granary 50 wood/20 gold, Mint 80 wood/30 gold.

## Data Model (extend `main.js`)
- `state.happiness: number` (0–100)
- `state.edicts: { active: string|null, cooldowns: Record<string, number> }`
- `state.milestone: 'hamlet'|'village'|'town'|'city'`

## Implementation Notes
- Affordability: check cost + upkeep impact before allowing build.
- Edicts: apply modifiers to `computeIncome()` and food upkeep; track remaining duration.
- Events: random roll each 60 ticks; push to `log`.

## World Map & Territories
- Overview: A browsable world map with discrete territories. Players can purchase, trade for, or conquer land. Owning land grants passive bonuses and milestone progress.
- Territory data: `id`, `name`, `owner: 'neutral'|'kingdom'|'player'`, `defense: number (base 10–200)`, `value: number (purchase cost)`, `bonus: { gold?: number, wood?: number, food?: number, taxRate?: number }`, `status: 'locked'|'available'|'owned'`, `unlockReq?: milestone`.
- Actions:
	- Purchase: Pay `value` in gold to acquire low-defense neutral land.
	- Trade: Spend resource bundles (e.g., 100 wood + 50 food) for amicable neighbors; price adjusts by happiness/edicts.
	- Conquer: Launch a battle against preset kingdoms/territories. Victory transfers ownership; failure causes casualties and cooldown.
- Bonuses: Each territory grants a small passive bonus (e.g., +1 wood/tick, +2% tax rate) that stacks but caps at a sensible limit.

## Military: Barracks & Troops
- Barracks levels (1–5): Unlock troop tiers and increase training speed.
	- L1: Militia (cheap, weak)
	- L2: Swordsmen (balanced)
	- L3: Archers (ranged bonus vs. low-defense)
	- L4: Knights (strong, costly)
	- L5: Siege (bonus vs. fortified territories)
- Training:
	- Costs (example): Militia (5 food/5 wood), Swordsmen (10 food/10 wood/5 gold), Archers (10 food/15 wood/5 gold), Knights (20 food/30 wood/20 gold), Siege (40 wood/40 gold).
	- Time: 2–8 ticks depending on troop tier; reduced by barracks level.
	- Workforce: Training converts `population` into `troops`; demobilize returns a portion of population.
- Upkeep per 10 troops/tick: Militia (1 food), Swordsmen (1 food/1 gold), Archers (1 food/1 gold), Knights (2 food/2 gold), Siege (1 food/2 gold).
- Upgrades & modifiers: Armory (+10% troop power), Academy research (+5–15%), Happiness affects morale.

## Combat & Conquest (Single-Player)
- Battle formula (deterministic):
	- Attack Power: `Σ(troops[type] × basePower[type] × (1 + upgrades[type])) × morale × barracksBonus × (1 + festival/edict bonus)`
	- Defense Power: `territory.defense × (1 + fortressBonus)`
	- Morale: `0.8 + happiness/200` (range ~0.8–1.3).
	- Result: If Attack ≥ Defense → Victory. Otherwise → Defeat.
- Casualties:
	- On Victory: 10–25% of attacking troops lost (scaled by ratio `defense/attack`).
	- On Defeat: 25–50% lost; cooldown (e.g., 30 ticks) before next attempt on that territory.
- Rewards:
	- Ownership transfer; apply territory `bonus` passives.
	- One-time loot (gold/wood) for fortified territories.
- Cooldowns & Prep:
	- After any battle, brief barracks cooldown (3–5 ticks) before new training completes.

## Preset Kingdoms (Targets to Conquer)
- Rivermarch (Easy): Defense 40–60; bonus +1 food/tick, friendly trade prices.
- Stonehold (Medium): Defense 80–120; bonus +1 wood/tick and +5% lumber efficiency.
- Sunvale (Medium): Defense 100; bonus +2% tax rate, occasional gold windfalls.
- Grimspire (Hard): Defense 150–180; bonus +1 gold/tick and +10% mine output.
- Frostgate (Boss): Defense 200–240; bonus +3% global production, unlocks prestige banner.
- Each kingdom controls 3–6 territories with varied bonuses and a flagship fortress territory.

## UI Additions (maps to scaffold)
- New panels: World Map, Military.
- World Map:
	- List/grid of territories with owner, defense, cost, and bonus.
	- Actions per territory: Purchase, Trade, Conquer (contextual enable/disable).
- Military:
	- Barracks view: level, upgrade button, training queue.
	- Troop counts by type; train/demobilize controls; upkeep summary.
	- Attack selector: choose territory, preview battle odds (Attack vs. Defense).
- Global:
	- Log entries for training, upgrades, battles, and territory changes.

## Balancing Snapshot (military/map)
- Barracks upgrade costs: L2 (60 wood/20 gold), L3 (120 wood/60 gold), L4 (200 wood/120 gold), L5 (320 wood/220 gold).
- Base troop powers: Militia 1, Swordsmen 3, Archers 3 (bonus ×1.2 vs. low-defense), Knights 6, Siege 8 (bonus ×1.5 vs. fortified).
- Territory purchase cost: 50–300 gold; trade bundles tuned to be ~20% cheaper than purchase but require mixed resources.
- Battle preview: show `attackPower` and `defensePower` plus expected casualty bands.

## Data Model (extend `main.js`)
- `state.map = { territories: Array<Territory>, selectedTerritoryId?: string }`
- `type Territory = { id: string, name: string, owner: 'neutral'|'kingdom'|'player', defense: number, value: number, bonus: Partial<{ gold: number, wood: number, food: number, taxRate: number }>, status: 'locked'|'available'|'owned', kingdomId?: string }`
- `state.military = { barracksLevel: number, troops: { militia: number, swordsmen: number, archers: number, knights: number, siege: number }, trainingQueue: Array<{ type: TroopType, remainingTicks: number }>, cooldownTicks: number }`
- `state.kingdoms = Array<{ id: string, name: string, defenseRange: [number, number], territories: string[] }>`
- Derived: `attackPower(state)`, `defensePower(territory)`, `morale(state.happiness)`.

## Implementation Notes (map/military)
- Keep deterministic combat (no RNG) for clarity; use ratio-based casualties.
- Disable actions when unaffordable or during cooldowns; surface clear preview numbers.
- Upkeep ticks after training completes; warn if upkeep would drive food/gold negative.
- Territory bonuses apply passively in `computeIncome()` and `taxRate` when owned.
- Start with a small starter map (8–12 territories) and expand later.
