import Database from 'better-sqlite3';
import {constants,mkdirSync,existsSync,readdirSync,lstatSync,copyFileSync,readFileSync,writeFileSync,rmSync,chmodSync} from 'node:fs';
import path from 'node:path';
import {randomUUID,createHash} from 'node:crypto';
import {z} from 'zod';
import type {Sqlite} from './database.ts';
import {mediaPath,MEDIA_KEY} from './media.ts';
const digest=(file:string)=>createHash('sha256').update(readFileSync(file)).digest('hex');
const manifestSchema=z.object({format:z.literal(1),createdAt:z.string().datetime(),files:z.record(z.string().regex(/^[a-f0-9]{64}$/))}).strict();
export async function backup(db:Sqlite,uploads:string,destination:string){
 if(existsSync(destination))throw new Error('Tujuan backup harus belum ada.');
 mkdirSync(destination,{recursive:true,mode:0o700});const target=path.join(destination,'teater.sqlite');
 // Block all CMS/CLI writers while a separate read connection uses SQLite's
 // online backup API. WAL committed pages are included; never copy the live DB.
 let locked=false;let reader:Database.Database|undefined;
 try{
  db.exec('BEGIN IMMEDIATE');locked=true;
  reader=new Database(db.name,{readonly:true,fileMustExist:true});
  await reader.backup(target);
  // Normalize only the completed backup, so restore from a read-only mount
  // never depends on a missing WAL/SHM sidecar. Live DB stays in WAL mode.
  const snapshot=new Database(target,{fileMustExist:true});
  try{snapshot.pragma('wal_checkpoint(TRUNCATE)');if(snapshot.pragma('journal_mode = DELETE',{simple:true})!=='delete')throw new Error('Snapshot belum mandiri.');if(snapshot.pragma('integrity_check',{simple:true})!=='ok')throw new Error('Snapshot backup tidak valid.');}finally{snapshot.close();}
  rmSync(target+'-wal',{force:true});rmSync(target+'-shm',{force:true});
  chmodSync(target,0o600);
  mkdirSync(path.join(destination,'uploads'),{mode:0o700});
  const files:Record<string,string>={'teater.sqlite':digest(target)};
  for(const row of db.prepare('SELECT id FROM media').all() as {id:string}[]){
   const src=mediaPath(uploads,row.id);if(!lstatSync(src).isFile())throw new Error('Media bukan file reguler: '+row.id);
   const dest=mediaPath(path.join(destination,'uploads'),row.id);copyFileSync(src,dest);chmodSync(dest,0o600);files['uploads/'+row.id]=digest(dest);
  }
  writeFileSync(path.join(destination,'manifest.json'),JSON.stringify({format:1,createdAt:new Date().toISOString(),files},null,2),{mode:0o600});
  return {files:Object.keys(files).length};
 }catch(e){rmSync(destination,{recursive:true,force:true});throw e;}finally{reader?.close();if(locked)db.exec('ROLLBACK');}
}
export function restore(source:string,destination:string){
 if(existsSync(destination)&&readdirSync(destination).some(name=>name!=='uploads'||!lstatSync(path.join(destination,name)).isDirectory()||readdirSync(path.join(destination,name)).length))throw new Error('Restore hanya ke direktori kosong (uploads kosong diperbolehkan), bukan data aktif.');
 const manifest=manifestSchema.parse(JSON.parse(readFileSync(path.join(source,'manifest.json'),'utf8')));
 if(!manifest.files['teater.sqlite'])throw new Error('Database tidak tercantum pada manifest.');
 for(const [key,hash] of Object.entries(manifest.files)){
  if(key!=='teater.sqlite'&&!(key.startsWith('uploads/')&&MEDIA_KEY.test(key.slice(8))))throw new Error('Path manifest tidak valid.');
  const file=path.join(source,key);if(!lstatSync(file).isFile()||digest(file)!==hash)throw new Error('Checksum backup tidak cocok: '+key);
 }
 const check=new Database(path.join(source,'teater.sqlite'),{readonly:true,fileMustExist:true});
 try{
  if(check.pragma('integrity_check',{simple:true})!=='ok')throw new Error('Database backup rusak.');
  for(const row of check.prepare('SELECT id FROM media').all() as {id:string}[])if(!manifest.files['uploads/'+row.id])throw new Error('Media tidak tercantum: '+row.id);
 }finally{check.close();}
 mkdirSync(destination,{recursive:true,mode:0o700});mkdirSync(path.join(destination,'uploads'),{recursive:true,mode:0o700});
 const installed:string[]=[];
 try{
  for(const key of Object.keys(manifest.files)){const dest=path.join(destination,key);copyFileSync(path.join(source,key),dest,constants.COPYFILE_EXCL);installed.push(key);chmodSync(dest,0o600);}
  const db=new Database(path.join(destination,'teater.sqlite'));
  try{db.exec('DELETE FROM sessions; DELETE FROM login_limits;');db.prepare("UPDATE app_meta SET value=? WHERE key='cms_generation'").run(randomUUID().replaceAll('-',''));if(db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='site_transfers'").get())db.exec('DELETE FROM site_transfers;');db.prepare("DELETE FROM app_meta WHERE key='cms_maintenance'").run();}finally{db.close();}
 }catch(e){for(const key of installed)rmSync(path.join(destination,key),{force:true});if(installed.includes('teater.sqlite'))for(const key of ['teater.sqlite-wal','teater.sqlite-shm'])rmSync(path.join(destination,key),{force:true});throw e;}
 return {files:Object.keys(manifest.files).length,sessionsRevoked:true};
}
