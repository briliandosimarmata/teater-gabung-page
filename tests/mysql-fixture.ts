import { randomBytes } from 'node:crypto';
import { createConnection } from 'mysql2/promise';
import { databaseOptions, migrate, openDatabase } from '../lib/database.ts';

export async function testDatabase(runMigration = true) {
  const port = process.env.TEST_MYSQL_PORT;
  const user = process.env.TEST_MYSQL_USER;
  if (!port || !user) throw new Error('Set TEST_MYSQL_PORT and TEST_MYSQL_USER for an isolated MySQL/MariaDB test server.');
  const name = 'teater_test_' + randomBytes(12).toString('hex');
  const env = {
    DB_NAME: name, DB_PORT: port, DB_USER: user, DB_SSL: 'false',
    DB_HOST: process.env.TEST_MYSQL_HOST || '127.0.0.1',
    DB_PASSWORD: process.env.TEST_MYSQL_PASSWORD || '',
  };
  const options = databaseOptions(env);
  const provisioner = await createConnection({ ...options, database: undefined });
  const identifier = '\x60' + name + '\x60';
  try { await provisioner.query('CREATE DATABASE ' + identifier); }
  catch (error) { await provisioner.end(); throw error; }
  const db = openDatabase(options);
  const close = async () => {
    try { await db.close(); await provisioner.query('DROP DATABASE ' + identifier); }
    finally { await provisioner.end(); }
  };
  try { if (runMigration) await migrate(db); }
  catch (error) { await close(); throw error; }
  return {
    env, db, close,
    async importGeneratedSql(sql: string) {
      const client = await createConnection({ ...options, multipleStatements: true });
      try { await client.query(sql); }
      finally { await client.end(); }
    },
  };
}
