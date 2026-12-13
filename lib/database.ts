import Database from 'better-sqlite3';
import {mkdirSync,readFileSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {config} from './config.ts';
export type Sqlite=Database.Database;
export function openDatabase(filename:string):Sqlite {
 if(filename!==':memory:')mkdirSync(path.dirname(filename),{recursive:true,mode:0o700});
 const db=new Database(filename);
 db.pragma('journal_mode = WAL');db.pragma('busy_timeout = 5000');db.pragma('foreign_keys = ON');db.pragma('synchronous = FULL');
 return db;
}
export function migrate(db:Sqlite,directory=path.resolve('drizzle')) {
 db.exec('CREATE TABLE IF NOT EXISTS vps_migrations (name TEXT PRIMARY KEY, checksum TEXT NOT NULL, applied_at TEXT NOT NULL)');
 db.transaction(()=>{
  for(const name of readdirSync(directory).filter(n=>/^\d+.*\.sql$/.test(n)).sort()) {
   const sql=readFileSync(path.join(directory,name),'utf8');const checksum=createHash('sha256').update(sql).digest('hex');
   const applied=db.prepare('SELECT checksum FROM vps_migrations WHERE name=?').get(name) as {checksum:string}|undefined;
   if(applied){if(applied.checksum!==checksum)throw new Error('Migrasi berubah: '+name);continue;}
   db.exec(sql);db.prepare('INSERT INTO vps_migrations VALUES (?,?,?)').run(name,checksum,new Date().toISOString());
  }
 }).immediate();
}
let singleton:Sqlite|undefined;
export function database(){return singleton??=openDatabase(config().database);}
