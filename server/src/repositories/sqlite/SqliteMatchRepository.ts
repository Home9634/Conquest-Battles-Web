import { DatabaseSync } from 'node:sqlite';
import { IMatchRepository, MatchRecord } from '../interfaces.js';

interface MatchRow {
  id: string;
  winner_id: string;
  loser_id: string;
  days: number;
  reason: 'eliminated' | 'resign';
  created_at: string;
}

function mapMatch(row: MatchRow): MatchRecord {
  return {
    id: row.id,
    winnerId: row.winner_id,
    loserId: row.loser_id,
    days: row.days,
    reason: row.reason,
    createdAt: row.created_at,
  };
}

export class SqliteMatchRepository implements IMatchRepository {
  constructor(private readonly db: DatabaseSync) {}

  async saveMatch(match: Omit<MatchRecord, 'createdAt'>): Promise<MatchRecord> {
    this.db
      .prepare(
        `INSERT INTO matches (id, winner_id, loser_id, days, reason)
         VALUES (?, ?, ?, ?, ?)`
      )
      .run(match.id, match.winnerId, match.loserId, match.days, match.reason);

    const row = this.db.prepare('SELECT * FROM matches WHERE id = ?').get(match.id) as unknown as MatchRow;
    return mapMatch(row);
  }

  async getRecentMatchesByUser(userId: string, limit = 10): Promise<MatchRecord[]> {
    const rows = this.db
      .prepare(
        `SELECT * FROM matches
         WHERE winner_id = ? OR loser_id = ?
         ORDER BY datetime(created_at) DESC
         LIMIT ?`
      )
      .all(userId, userId, limit) as unknown as MatchRow[];

    return rows.map(mapMatch);
  }
}