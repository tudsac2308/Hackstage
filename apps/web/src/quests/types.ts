// Mirrors docs/QUESTS_CONTRACTS.md §1. Do not change without P1.

export type Category = 'explorare' | 'sport' | 'artisti' | 'parteneri' | 'social' | 'comunitate';
export type Rarity = 'common' | 'rare' | 'epic' | 'legendary';
export type Verification = 'qr' | 'photo' | 'code' | 'staff' | 'clip';

export interface Zone {
  id: string;
  name: string;
  tagline: string;
  order: number;
  map: { x: number; y: number; size: 'xl' | 'l' | 'm' };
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

export type Me = Player & { completed: string[] };

export interface Completion {
  id: string;
  player_id: string;
  quest_id: string;
  status: 'approved' | 'rejected';
  reason?: string;
  xp: number;
  shells: number;
  created_at: string;
}

export interface CompletionResult {
  completion: Completion;
  quest: Quest;
  player: Player;
  project_id?: string;
}

export interface LeaderboardEntry {
  rank: number;
  player_id: string;
  nickname: string;
  avatar: string;
  xp: number;
}

export interface Leaderboard {
  scope: 'day' | 'all';
  top: LeaderboardEntry[];
  me?: LeaderboardEntry;
  around_me?: LeaderboardEntry[];
}

export interface FeedItem {
  id: string;
  kind: 'completion' | 'duel' | 'reward' | 'flash' | 'level_up';
  text: string;
  created_at: string;
}

export interface Reward {
  id: string;
  name: string;
  description: string;
  tier: 'shop' | 'competitive' | 'guaranteed';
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
  status: 'issued' | 'used';
  created_at: string;
  used_at?: string;
}
