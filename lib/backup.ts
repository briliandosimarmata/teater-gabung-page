import { createHash } from 'node:crypto';
import { constants, createReadStream } from 'node:fs';
import { copyFile, chmod, lstat, mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Database, migrationTable, migrations, type DbConnection, type DbParam } from './database.ts';
import { mediaPath } from './media.ts';

export async function copySnapshotMedia(uploads: string, destination: string, media: {id:string;size:number}[]) {
  const directory = path.join(destination, 'uploads');
  await mkdir(directory, {recursive:true, mode:0o700});
  for (const {id, size} of media) {
    const source = mediaPath(uploads, id);
    const stat = await lstat(source);
    if (!stat.isFile() || stat.size !== size) throw new Error('Media hilang atau ukuran tidak cocok: ' + id);
    const target = mediaPath(directory, id);
    await copyFile(source, target, constants.COPYFILE_EXCL);
    await chmod(target, 0o600);
  }
}

async function digest(file: string) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return hash.digest('hex');
}

function sqlValue(value: DbParam) {
  if (value === null) return 'NULL';
  if (typeof value === 'number' && Number.isSafeInteger(value)) return String(value);
  if (typeof value === 'string') return `CONVERT(X'${Buffer.from(value).toString('hex')}' USING utf8mb4)`;
  throw new Error('Tipe nilai database tidak didukung.');
}

export function schemaSql() {
  const files = migrations();
  return [
    '-- Teater Gabung. Pilih database baru sebelum mengimpor.',
    'SET NAMES utf8mb4;', migrationTable+';',
    ...files.flatMap(({sql, name, checksum}) => [sql, `INSERT INTO vps_migrations VALUES (${sqlValue(name)},${sqlValue(checksum)},CURRENT_TIMESTAMP) ON DUPLICATE KEY UPDATE checksum=vps_migrations.checksum;`]),
  ].join('\n')+'\n';
}

const tables = ['settings', 'entries', 'media', 'admins'] as const;
export function adminInsertSql(id: string, login: string, hash: string) {
  const values = [id, login, hash, new Date().toISOString()].map(sqlValue);
  return `INSERT INTO admins (id,login,password_hash,created_at) VALUES (${values.join(',')});\n`;
}

export async function dumpSql(db: DbConnection, includeAdmins = false): Promise<string> {
  if (db instanceof Database) return db.transaction(tx => dumpSql(tx, includeAdmins));
  const lines = [schemaSql(), 'START TRANSACTION;'];
  for (const table of tables) {
    if (table === 'admins' && !includeAdmins) continue;
    const rows = await db.all<Record<string, DbParam>>(`SELECT * FROM ${table} ORDER BY id`);
    for (const row of rows) {
      const cols = Object.keys(row).map(key => '`'+key+'`').join(',');
      lines.push(`INSERT INTO ${table} (${cols}) VALUES (${Object.values(row).map(sqlValue).join(',')});`);
    }
  }
  lines.push("INSERT INTO app_meta (`key`,value) VALUES ('seed_completed',CURRENT_TIMESTAMP) ON DUPLICATE KEY UPDATE value=app_meta.value;", 'COMMIT;', '');
  return lines.join('\n');
}

export async function backup(db: Database, uploads: string, destination: string) {
  await mkdir(destination, {mode:0o700});
  try {
    const files: Record<string,string> = {};
    await db.transaction(async tx => {
      const media = await tx.all<{id:string;size:number}>('SELECT id,size FROM media');
      await copySnapshotMedia(uploads, destination, media);
      const sql = await dumpSql(tx, true);
      await writeFile(path.join(destination,'teater.sql'),sql,{flag:'wx',mode:0o600});
      for (const item of media) files['uploads/'+item.id] = await digest(mediaPath(path.join(destination,'uploads'),item.id));
    }, 'cms');
    files['teater.sql'] = await digest(path.join(destination,'teater.sql'));
    await writeFile(path.join(destination,'manifest.json'),JSON.stringify({format:2,createdAt:new Date().toISOString(),files},null,2),{mode:0o600});
    return {files:Object.keys(files).length};
  } catch (error) {
    await rm(destination,{recursive:true,force:true});
    throw error;
  }
}
