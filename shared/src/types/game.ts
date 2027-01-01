export type StarterCityColour = 'red' | 'green' | 'yellow' | 'pink' | 'blue';
export type CityId = StarterCityColour | 'market';

export type Gamemode = 'classic' | 'random';

export interface MatchConfig {
  gamemode: Gamemode;
  citiesLimit: number;  // 1..5
  towersLimit: number;  // 1..10  
  relicsLimit: number;  // 0..6
  allowSellTowers: boolean;
}

export const DEFAULT_MATCH_CONFIG: MatchConfig = {
  gamemode: 'classic',
  citiesLimit: 3,
  towersLimit: 5,
  relicsLimit: 3,
  allowSellTowers: false,
};

export type TowerId =
  | 'gun'
  | 'cannon'
  | 'axe'
  | 'orb'
  | 'wall'
  | 'beanstalk'
  | 'forcefield'
  | 'generator'
  | 'garden'
  | 'booster'
  | 'purifier'
  | 'spear'
  | 'mirage'
  | 'flicker'
  | 'sunburst'
  | 'paintball'
  | 'castle'
  | 'dam'
  | 'bridge'
  | 'flag'
  ;

export type TowerCategory = 'offence' | 'defence' | 'income' | 'support';

export type RelicId =
  | 'darkness'
  | 'tranquility'
  | 'wonder'
  | 'corruption'
  | 'smoke'
  | 'winter'
  | 'magic'
  | 'growth'
  | 'ruin'
  | 'cleansing'
  | 'glitching'
  | 'delirium'
  | 'colours'
  | 'victory'
  | 'stories'
  ;

export type EffectId = 'vulnerable' | 'purified' | 'shattered' | 'pulse';

export type CityEffects = Record<EffectId, number>;

export type StatType = 'damage' | 'bonusDamage' | 'defence' | 'income' | 'healing' | 'worth' | 'idrDamageMultiplier';

export interface StatModifier {
  source: string;          // e.g. 'booster', 'winter', 'pod', 'flag_decay'
  stat: StatType;
  mode: 'percent' | 'flat' | 'mult';
  value: number;
  expiresOnDay?: number;   // auto-cleaned by progressDay()
}

export type TowerCustomState =
  | { kind: 'mirage'; baseHealth: number; baseIncome: number }
  | { kind: 'dewdrop'; charges: number }
  | { kind: 'artwork'; daysGrown: number }
  | { kind: 'forcefield'; glitchProtected: boolean };

export interface TowerInstance {
  id: string;
  towerId: TowerId;
  modifiers: StatModifier[];
  currentDefence?: number; // populated when a defence tower is placed on a city
  custom?: TowerCustomState;
}

export interface CityState {
  id: CityId;
  name: string;
  health: number;
  maxHealth: number;
  healthBuff: number;
  baseIncome: number;
  income: number;
  incomeBoost: number;
  countsForElimination: boolean;
  effectsImmune: boolean;
  towers: TowerInstance[];
  effects: CityEffects;
}

export interface PlayerBattleState {
  userId: string;
  username: string;
  cities: CityState[];
  kitTowers: TowerId[];
  relics: RelicId[];
  relicCounters: Partial<Record<RelicId, number>>; // only for persistent counters (e.g. smoke, ruin)
  money: number;
  inventory: TowerInstance[];
  stash: Partial<Record<TowerId, number>>;
  healing: number;
  maxHealing: number;
  peaceEnergy: number;
  idr: number;
  critRate: number;
  critDamage: number;
  superCritRate: number;
  superCritDamage: number;
  dailyPurchases: Partial<Record<TowerId, number>>;
  dailyUses: Partial<Record<TowerId, number>>;
  endedDay: boolean;
}

export interface LogEntry {
  text: string;
  privateTo?: string;
}

export interface GameState {
  id: string;
  day: number;
  config: MatchConfig;
  turnPlayerId: string;
  firstToEndPlayerId: string | null;
  players: Record<string, PlayerBattleState>;
  playerOrder: [string, string];
  winnerId: string | null;
  winReason: 'eliminated' | 'resign' | null;
  log: LogEntry[];
}

export type UseTarget =
  | { kind: 'friendly_city'; cityId: CityId }
  | { kind: 'enemy_city'; cityId: CityId }
  | { kind: 'inventory_tower'; towerInstanceId: string }
  | { kind: 'self' };

export type GameAction =
  | { type: 'BUY_TOWER'; towerId: TowerId; amount?: number }
  | { type: 'USE_TOWER'; towerInstanceId: string; target: UseTarget }
  | { type: 'SELL_TOWER'; towerInstanceId: string }
  | { type: 'END_TURN' }
  | { type: 'RESIGN' };

// Pre-computed display views so the React client never duplicates engine math
export interface ClientTowerView {
  id: string;
  towerId: TowerId;
  worth: number;
  modifiers: StatModifier[];
  computedDamage?: number;
  computedBonusDamage?: number;
  computedDefence?: number;
  currentDefence?: number;
  computedIncome?: number;
  computedHealing?: number;
}

export interface ClientCityView {
  id: CityId;
  name: string;
  health: number;
  maxHealth: number;
  baseIncome: number;
  income: number;
  countsForElimination: boolean;
  effectsImmune: boolean;
  towers: ClientTowerView[];
  effects: CityEffects;
}

export interface OpponentPublicView {
  userId: string;
  username: string;
  cities: ClientCityView[];
  kitTowers: TowerId[];
  relics: RelicId[];
  relicCounters: Partial<Record<RelicId, number>>;
  money: number;
  inventoryCount: number;
  stash: Partial<Record<TowerId, number>>;
  healing: number;
  maxHealing: number;
  peaceEnergy: number;
  idr: number;
  critRate: number;
  superCritRate: number;
  endedDay: boolean;
}

export interface PlayerPublicView extends Omit<OpponentPublicView, 'inventoryCount'> {
  inventory: ClientTowerView[];
  dailyPurchases: Partial<Record<TowerId, number>>;
  dailyUses: Partial<Record<TowerId, number>>;
  kitDamage: Partial<Record<TowerId, number>>;
}

export interface ClientGameView extends Omit<GameState, 'players' | 'playerOrder' | 'firstToEndPlayerId' | 'log'> {
  log: string[];
  you: PlayerPublicView;
  opponent: OpponentPublicView;
}


// Add `kitCosts` to PlayerPublicView:
export interface PlayerPublicView extends Omit<OpponentPublicView, 'inventoryCount'> {
  inventory: ClientTowerView[];
  kitCosts: Partial<Record<TowerId, number>>;
  dailyPurchases: Partial<Record<TowerId, number>>;
  dailyUses: Partial<Record<TowerId, number>>;
}

// Add at the bottom of shared/src/types/game.ts:
export interface CityPreviewDelta {
  owner: 'you' | 'opponent';
  cityId: CityId;
  cityName: string;
  healthBefore: number;
  healthAfter: number;
  defenceBefore: number;
  defenceAfter: number;
  incomeBefore: number;
  incomeAfter: number;
  shieldsBroken: string[];
  effectsAdded: string[];
  customNotes: string[];
}

export interface InventoryTowerPreviewDelta {
  towerInstanceId: string;
  towerName: string;
  damageBefore: number;
  damageAfter: number;
}

export interface TargetPreview {
  target: UseTarget;
  ok: boolean;
  error?: string;
  cityDeltas: CityPreviewDelta[];
  inventoryDelta?: InventoryTowerPreviewDelta;
  idrBefore: number;
  idrAfter: number;
  peBefore: number;
  peAfter: number;
  maxHealingBefore: number;
  maxHealingAfter: number;
  rngNotes: string[];
}