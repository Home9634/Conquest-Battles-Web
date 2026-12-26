import { config } from './config.js';
import { IMatchRepository, IUserRepository } from './repositories/interfaces.js';
import { initSqliteDatabase } from './repositories/sqlite/database.js';
import { SqliteMatchRepository } from './repositories/sqlite/SqliteMatchRepository.js';
import { SqliteUserRepository } from './repositories/sqlite/SqliteUserRepository.js';

export interface AppContainer {
  userRepo: IUserRepository;
  matchRepo: IMatchRepository;
}

export function createContainer(): AppContainer {
  const db = initSqliteDatabase(config.dbPath);

  return {
    userRepo: new SqliteUserRepository(db),
    matchRepo: new SqliteMatchRepository(db),
  };
}