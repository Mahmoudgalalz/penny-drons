import { Injectable, OnModuleInit, Logger } from '@nestjs/common';
import { drizzle, BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import * as schema from './schema';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const Database = require('better-sqlite3');

@Injectable()
export class DatabaseService implements OnModuleInit {
  private readonly logger = new Logger(DatabaseService.name);
  public db: BetterSQLite3Database<typeof schema>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private sqlite: any;

  onModuleInit() {
    const dbPath = process.env.DATABASE_URL || './drone-delivery.db';
    this.logger.log(`Initializing database at: ${dbPath}`);
    
    try {
      this.sqlite = new Database(dbPath);
      this.db = drizzle(this.sqlite, { schema });
      this.logger.log('Database initialized successfully');
    } catch (error) {
      this.logger.error('Failed to initialize database', error);
      throw error;
    }
  }

  getDb() {
    return this.db;
  }
}
