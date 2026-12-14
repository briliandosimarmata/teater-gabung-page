import { createHash } from 'node:crypto';
import { Database, type DbConnection } from './database.ts';
import { HttpError } from './security.ts';

export class CMSStateError extends HttpError {
  constructor(status: number, message: string, public code: 'CMS_BUSY' | 'CMS_RELOAD_REQUIRED' | 'VERSION_CONFLICT') {
    super(status, message);
  }
}

export async function cmsGeneration(db: DbConnection) {
  const row = await db.one<{value: string}>("SELECT value FROM app_meta WHERE `key`='cms_generation'");
  if (!row) throw new Error('Database belum dimigrasikan.');
  return row.value;
}

export async function assertCMSWrite(db: DbConnection, generation: string | null) {
  if (generation !== await cmsGeneration(db))
    throw new CMSStateError(409, 'Website telah dipulihkan atau editor diperbarui. Salin isian lalu muat ulang CMS.', 'CMS_RELOAD_REQUIRED');
  if (await db.one("SELECT value FROM app_meta WHERE `key`='cms_maintenance'"))
    throw new CMSStateError(423, 'Cadangan atau pemulihan sedang diproses. Tunggu sebentar lalu coba lagi.', 'CMS_BUSY');
}

export async function contentRevision(db: DbConnection): Promise<string> {
  if (db instanceof Database) return db.transaction(tx => contentRevision(tx));
  return createHash('sha256').update(JSON.stringify({
    generation: await cmsGeneration(db),
    settings: await db.all('SELECT * FROM settings ORDER BY id'),
    entries: await db.all('SELECT * FROM entries ORDER BY id'),
    media: await db.all('SELECT * FROM media ORDER BY id'),
  })).digest('hex');
}
