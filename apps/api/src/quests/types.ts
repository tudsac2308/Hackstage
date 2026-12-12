// Beach, Please! Quests types (docs/QUESTS_CONTRACTS.md §1).

export type Category = "explorare" | "sport" | "artisti" | "parteneri" | "social" | "comunitate";
export type Rarity = "common" | "rare" | "epic" | "legendary";
export type Verification = "qr" | "photo" | "code" | "staff" | "clip";

export interface Zone {
  id: string;
  name: string;
  tagline: string;
  order: number;
  map: { x: number; y: number; size: "xl" | "l" | "m" };
  color: string;
  emoji: string;
  sponsor?: string;
  unlock_level: number;
  quest_count: number;
  done_count?: number;
}

export interface Quest {
  id: string;
  title: string;
  description: string;
  category: Category;
  rarity: Rarity;
  verification: Verification;
  xp: number;
  shells: number;
  zone_id: string;
  spot: string;
  guide: string[];
  sponsor?: string;
  artist?: string;
  photo_prompt?: string;
  station_id?: string;
  flash?: boolean;
  starts_at?: string;
  ends_at?: string;
  max_completions?: number;
  completions: number;
  done?: boolean;
}

/** Server-side quest: adds the secret answer for code quests. Never sent to clients. */
export interface StoredQuest extends Omit<Quest, "done"> {
  code?: string;
}

export interface Player {
  id: string;
  nickname: string;
  avatar: string;
  xp: number;
  shells: number;
  level: number;
  rank_day: number;
  rank_all: number;
  created_at: string;
}

export interface StoredPlayer {
  id: string;
  nickname: string;
  avatar: string;
  xp: number;
  xp_day: number;
  day: string; // YYYY-MM-DD that xp_day belongs to
  fake?: boolean;
  created_at: string;
}

export interface Completion {
  id: string;
  player_id: string;
  quest_id: string;
  status: "approved" | "rejected";
  reason?: string;
  xp: number;
  shells: number;
  created_at: string;
}

export interface LedgerEntry {
  id: string;
  player_id: string;
  delta: number;
  reason: "quest" | "duel_stake" | "duel_win" | "duel_refund" | "reward" | "seed";
  ref_id: string;
  created_at: string;
}

export interface LeaderboardEntry {
  rank: number;
  player_id: string;
  nickname: string;
  avatar: string;
  xp: number;
}

export interface Leaderboard {
  scope: "day" | "all";
  top: LeaderboardEntry[];
  me?: LeaderboardEntry;
  around_me?: LeaderboardEntry[];
}

export interface TriviaQuestion {
  q: string;
  options: string[];
}

export interface PlayerRef {
  id: string;
  nickname: string;
  avatar: string;
}

export interface Duel {
  id: string;
  challenger: PlayerRef;
  opponent: PlayerRef;
  stake: number;
  status: "pending" | "active" | "done" | "declined";
  questions: TriviaQuestion[];
  answers: Record<string, (number | null)[]>;
  scores: Record<string, number>;
  winner_id?: string | null;
  created_at: string;
}

export interface StoredDuel extends Duel {
  correct: number[]; // answer index per question, never sent to clients
}

export interface Reward {
  id: string;
  name: string;
  description: string;
  tier: "shop" | "competitive" | "guaranteed";
  cost: number;
  stock: number;
  sponsor?: string;
  emoji: string;
}

export interface Voucher {
  code: string;
  reward_id: string;
  reward_name: string;
  player_id: string;
  status: "issued" | "used";
  created_at: string;
  used_at?: string;
}

export interface FeedItem {
  id: string;
  kind: "completion" | "duel" | "reward" | "flash" | "level_up";
  text: string;
  created_at: string;
}

export interface Station {
  id: string;
  name: string;
  quest_id: string;
}

export interface QuestDraft {
  title: string;
  description: string;
  category: Category;
  rarity: Rarity;
  verification: "qr" | "photo" | "code";
  photo_prompt?: string;
  zone_id: string;
  spot: string;
  guide: string[];
  xp: number;
  shells: number;
  duration_min: number;
  max_completions?: number;
}
