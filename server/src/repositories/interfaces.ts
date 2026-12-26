import { PublicUser } from '@conquest/shared';

export interface UserRecord extends PublicUser {
  passwordHash: string | null; // null if created via future OAuth (e.g. Discord)
  authProvider: 'local' | 'discord';
  providerId: string | null;
}

export interface CreateLocalUserInput {
  id: string;
  username: string;
  passwordHash: string;
}

export interface MatchRecord {
  id: string;
  winnerId: string;
  loserId: string;
  days: number;
  reason: 'eliminated' | 'resign';
  createdAt: string;
}

export interface IUserRepository {
  findById(id: string): Promise<UserRecord | null>;
  findByUsername(username: string): Promise<UserRecord | null>;
  createLocalUser(input: CreateLocalUserInput): Promise<UserRecord>;
  recordMatchOutcome(winnerId: string, loserId: string, swordsDelta: number, sparksGain: number): Promise<void>;
}

export interface IMatchRepository {
  saveMatch(match: Omit<MatchRecord, 'createdAt'>): Promise<MatchRecord>;
  getRecentMatchesByUser(userId: string, limit?: number): Promise<MatchRecord[]>;
}