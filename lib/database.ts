import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { createPool, type Pool, type PoolOptions, type ResultSetHeader, type RowDataPacket } from 'mysql2/promise';

export type DbParam = string | number | null | Buffer;

interface QueryClient {
  execute: Pool['execute'];
}

export class DbConnection {
  constructor(private readonly client: QueryClient) {}

  async all<T>(sql: string, ...params: DbParam[]): Promise<T[]> {
    const [rows] = await this.client.execute<RowDataPacket[]>(sql, params);
    return rows as T[];
  }

  async one<T>(sql: string, ...params: DbParam[]): Promise<T | undefined> {
    return (await this.all<T>(sql, ...params))[0];
  }

  async run(sql: string, ...params: DbParam[]) {
    const [result] = await this.client.execute<ResultSetHeader>(sql, params);
    return result.affectedRows;
  }
}

type Lock = 'cms' | 'auth';

export class CommitOutcomeUnknown extends Error {
  constructor(cause: unknown) {
    super('Konfirmasi commit database tidak diterima.', { cause });
    this.name = 'CommitOutcomeUnknown';
  }
}

export class Database extends DbConnection {
  constructor(readonly pool: Pool) { super(pool); }

  async transaction<T>(work: (tx: DbConnection) => Promise<T>, lock?: Lock): Promise<T> {
    const connection = await this.pool.getConnection();
    try {
      await connection.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ');
      await connection.beginTransaction();
      const tx = new DbConnection(connection);
      if (lock && !await tx.one('SELECT `key` FROM app_meta WHERE `key`=? FOR UPDATE', `${lock}_write_lock`)) {
        throw new Error('Database belum dimigrasikan.');
      }
      const result = await work(tx);
      try { await connection.commit(); }
      catch (error) { throw new CommitOutcomeUnknown(error); }
      return result;
    } catch (error) {
      try { await connection.rollback(); }
      catch { connection.destroy(); }
      throw error;
    } finally {
      connection.release();
    }
  }

  close() { return this.pool.end(); }
}

export function databaseOptions(env: Record<string, string | undefined> = process.env): PoolOptions {
  const port = Number(env.DB_PORT ?? 3306);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('DB_PORT tidak valid.');
  if (!env.DB_USER || !env.DB_NAME || env.DB_PASSWORD === undefined) {
    throw new Error('Isi DB_USER, DB_NAME, dan DB_PASSWORD.');
  }
  return {
    host: env.DB_HOST || '127.0.0.1', port,
    user: env.DB_USER, password: env.DB_PASSWORD, database: env.DB_NAME,
    charset: 'utf8mb4', connectionLimit: 6, queueLimit: 64,
    connectTimeout: 5000, multipleStatements: false,
    ...(env.DB_SSL === 'true' ? { ssl: { rejectUnauthorized: true } } : {}),
  };
}

export function openDatabase(options = databaseOptions()) {
  return new Database(createPool(options));
}

export function migrations(directory = path.resolve('db/mysql')) {
  return readdirSync(directory).filter(name => /^\d+.*\.sql$/.test(name)).sort().map(name => {
    const sql = readFileSync(path.join(directory, name), 'utf8');
    return { name, checksum: createHash('sha256').update(sql).digest('hex'), sql };
  });
}

export const migrationTable = `CREATE TABLE IF NOT EXISTS vps_migrations (
  name VARCHAR(190) PRIMARY KEY,
  checksum CHAR(64) NOT NULL,
  applied_at VARCHAR(40) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin`;

export async function migrate(db: Database) {
  const conn = await db.pool.getConnection();
  let lock: string | undefined;
  try {
    const [rows] = await conn.query<RowDataPacket[]>('SELECT DATABASE() AS name');
    lock = 'teater-migrate-' + createHash('sha256').update(String(rows[0].name)).digest('hex').slice(0, 40);
    const tx = new DbConnection(conn);
    if ((await tx.one<{ locked: number }>('SELECT GET_LOCK(?, 20) AS locked', lock))?.locked !== 1) throw new Error('Migrasi lain masih berjalan.');
    await conn.query(migrationTable);
    for (const { name, checksum, sql } of migrations()) {
      const applied = await tx.one<{ checksum: string }>('SELECT checksum FROM vps_migrations WHERE name=?', name);
      if (applied) {
        if (applied.checksum !== checksum) throw new Error('Migrasi berubah: ' + name);
        continue;
      }
      // MySQL DDL commits independently. Migration statements must be retryable.
      for (const statement of sql.split(/\n-- statement-breakpoint\n/)) await conn.query(statement.trim().replace(/;$/, ''));
      await tx.run('INSERT INTO vps_migrations VALUES (?,?,?)', name, checksum, new Date().toISOString());
    }
  } finally {
    try { if (lock) await conn.execute('SELECT RELEASE_LOCK(?)', [lock]); }
    catch { conn.destroy(); }
    conn.release();
  }
}

const runtime = globalThis as typeof globalThis & { teaterMysql?: Database };
export function database() { return runtime.teaterMysql ??= openDatabase(); }
