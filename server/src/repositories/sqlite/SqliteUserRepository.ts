import { DatabaseSync } from 'node:sqlite';
import { CreateLocalUserInput, IUserRepository, UserRecord } from '../interfaces.js';

interface UserRow {
  id: string;
  username: string;
  password_hash: string | null;
  auth_provider: 'local' | 'discord';
  provider_id: string | null;
  swords: number;
  sparks: number;
  wins: number;
  losses: number;
  created_at: string;
}

function mapRow(row: UserRow | undefined): UserRecord | null {
  if (!row) return null;
  return {
    id: row.id,
    username: row.username,
    passwordHash: row.password_hash,
    authProvider: row.auth_provider,
    providerId: row.provider_id,
    swords: row.swords,
    sparks: row.sparks,
    wins: row.wins,
    losses: row.losses,
    createdAt: row.created_at,
  };
}

export class SqliteUserRepository implements IUserRepository {
  constructor(private readonly db: DatabaseSync) {}

  async findById(id: string): Promise<UserRecord | null> {
    const row = this.db.prepare('SELECT * FROM users WHERE id = ?').get(id) as UserRow | undefined;
    return mapRow(row);
  }

  async findByUsername(username: string): Promise<UserRecord | null> {
    const row = this.db.prepare('SELECT * FROM users WHERE username = ?').get(username) as UserRow | undefined;
    return mapRow(row);
  }

  async createLocalUser(input: CreateLocalUserInput): Promise<UserRecord> {
    this.db
      .prepare(
        `INSERT INTO users (id, username, password_hash, auth_provider)
         VALUES (?, ?, ?, 'local')`
      )
      .run(input.id, input.username, input.passwordHash);

    const created = await this.findById(input.id);
    if (!created) {
      throw new Error('Failed to retrieve newly created user.');
    }
    return created;
  }

  async recordMatchOutcome(
    winnerId: string,
    loserId: string,
    swordsDelta: number,
    sparksGain: number
  ): Promise<void> {
    this.db.exec('BEGIN');
    try {
      this.db
        .prepare(
          `UPDATE users
           SET wins = wins + 1,
               swords = swords + ?,
               sparks = sparks + ?
           WHERE id = ?`
        )
        .run(swordsDelta, sparksGain, winnerId);

      this.db
        .prepare(
          `UPDATE users
           SET losses = losses + 1,
               swords = MAX(0, swords - ?),
               sparks = sparks + ?
           WHERE id = ?`
        )
        .run(Math.floor(swordsDelta / 2), Math.floor(sparksGain / 2), loserId);

      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }
}