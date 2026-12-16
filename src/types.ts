export type PowerUnit = 'M' | 'B';
export type LaneId = 'left' | 'center' | 'right';
export type Side = 'enemy' | 'ally';
export type SortMode = 'asc' | 'manual';

export const LANE_IDS: LaneId[] = ['left', 'center', 'right'];
export const MAX_UNITS_PER_LANE = 20;

export const LANE_LABELS: Record<LaneId, string> = {
  left: '左レーン',
  center: '中央レーン',
  right: '右レーン',
};

export const LANE_SHORT_LABELS: Record<LaneId, string> = {
  left: '左',
  center: '中',
  right: '右',
};

export interface Unit {
  id: string;
  name: string;
  /** 内部保持は実数（総力） */
  powerM: number;
  preferredUnit: PowerUnit;
}

export interface SideLanes {
  left: Unit[];
  center: Unit[];
  right: Unit[];
}

export interface BoardData {
  enemy: SideLanes;
  ally: SideLanes;
  /** 相手戦力への安全マージン倍率 (0.8 ~ 1.3, 既定 1.0) */
  enemyMultiplier: number;
  /** 'asc' = ゲーム準拠(総力昇順出撃), 'manual' = 登録/並び替え順に出撃 */
  sortMode: SortMode;
}

export interface AllianceSummary {
  id: string;
  name: string;
  share_token: string;
  passcode: string;
  sort_order: number;
  room_count?: number;
  created_at?: string;
  updated_at?: string;
}

export interface ShareInfo {
  id: string;
  name: string;
  requiresPasscode: boolean;
}

export interface AuthCredentials {
  passcode: string;
  shareToken?: string;
}

export interface RoomSummary {
  id: string;
  alliance_id?: string;
  title: string;
  opponent_name: string;
  ally_name: string;
  version: number;
  created_at: string;
  updated_at: string;
}

export interface RoomDetail extends RoomSummary {
  data: BoardData;
}

export interface BattleLogEntry {
  round: number;
  allyName: string;
  allyPowerBefore: number;
  allyPowerAfter: number;
  allyStreakAfter: number;
  allyRetiredByStreak: boolean;
  enemyName: string;
  enemyPowerBefore: number;
  enemyPowerAfter: number;
  enemyStreakAfter: number;
  enemyRetiredByStreak: boolean;
  winner: 'ally' | 'enemy' | 'draw';
}

export interface LaneSimResult {
  laneId: LaneId;
  winner: 'ally' | 'enemy' | 'draw';
  allyTotalPowerM: number;
  enemyTotalPowerM: number;
  enemyEffectivePowerM: number;
  allyRemainingUnits: number;
  enemyRemainingUnits: number;
  allyRemainingPowerM: number;
  enemyRemainingPowerM: number;
  logs: BattleLogEntry[];
}

export interface OverallSimResult {
  lanes: Record<LaneId, LaneSimResult>;
  allyWins: number;
  enemyWins: number;
  draws: number;
  overallWinner: 'ally' | 'enemy' | 'draw';
  allyGrandTotalM: number;
  enemyGrandTotalM: number;
  enemyEffectiveGrandTotalM: number;
  allyTotalUnits: number;
  enemyTotalUnits: number;
}
