import {randomUUID} from 'node:crypto';
import {mkdirSync,writeFileSync,renameSync,unlinkSync,existsSync,lstatSync,openSync,fsyncSync,closeSync} from 'node:fs';
import path from 'node:path';
import type {Sqlite} from './database.ts';
import {HttpError,detectFileType,MAX_UPLOAD_BYTES} from './security.ts';
export const MEDIA_KEY=/^[a-f0-9-]{1,80}\.(png|jpg|webp|pdf)$/;
export function mediaPath(directory:string,key:string){if(!MEDIA_KEY.test(key))throw new HttpError(400,'Key media tidak valid.');return path.join(directory,key);}
export function mediaReferences(value:unknown):string[]{
 if(Array.isArray(value))return value.flatMap(mediaReferences);
 if(!value||typeof value!=='object')return [];
 const refs:string[]=[];
 for(const [field,content] of Object.entries(value)){
  if(['heroImage','cover','attachment','image'].includes(field)&&typeof content==='string'&&content.startsWith('/media/'))refs.push(content.slice(7));
  else if(field==='images'&&Array.isArray(content)){for(const url of content)if(typeof url==='string'&&url.startsWith('/media/'))refs.push(url.slice(7));}
  else if(content&&typeof content==='object')refs.push(...mediaReferences(content));
 }
 return refs;
}
export function validateReferences(db:Sqlite,value:unknown){for(const id of mediaReferences(value)){if(!MEDIA_KEY.test(id)||!db.prepare('SELECT id FROM media WHERE id=?').get(id))throw new HttpError(400,'Referensi media tidak ditemukan: '+id);}}
export function uploadMedia(db:Sqlite,directory:string,bytes:Uint8Array,filename:string,assertWrite?:()=>void){
 if(bytes.length>MAX_UPLOAD_BYTES)throw new HttpError(413,'Ukuran file maksimal 10 MiB.');
 const type=detectFileType(bytes);if(!type)throw new HttpError(415,'Gunakan JPG, PNG, WebP, atau PDF.');
 mkdirSync(directory,{recursive:true,mode:0o700});
 const id=randomUUID()+'.'+type.extension;const dest=mediaPath(directory,id);const temp=dest+'.tmp';
 const name=filename.replace(/[\x00-\x1f\x7f]/g,'').slice(0,200)||id;const createdAt=new Date().toISOString();
 try{
  // Use the same write lock as content mutations, import and backup.
  db.transaction(()=>{
   assertWrite?.();
   writeFileSync(temp,bytes,{flag:'wx',mode:0o600,flush:true});renameSync(temp,dest);const directoryFD=openSync(directory,'r');try{fsyncSync(directoryFD);}finally{closeSync(directoryFD);}
   db.prepare('INSERT INTO media (id,name,mime,size,created_at) VALUES (?,?,?,?,?)').run(id,name,type.mime,bytes.length,createdAt);
  }).immediate();
 }catch(e){for(const p of [temp,dest])if(existsSync(p))unlinkSync(p);throw e;}
 return {id,name,mime:type.mime,size:bytes.length,createdAt,url:'/media/'+id};
}
export function deleteMedia(db:Sqlite,directory:string,id:string,assertWrite?:()=>void){
 const file=mediaPath(directory,id);
 db.transaction(()=>{
   assertWrite?.();
  const settings=db.prepare('SELECT data FROM settings').all() as {data:string}[];
  const entries=db.prepare('SELECT data FROM entries').all() as {data:string}[];
  if([...settings,...entries].some(row=>mediaReferences(JSON.parse(row.data)).includes(id)))throw new HttpError(409,'File masih dipakai pada konten. Lepaskan dari konten sebelum menghapus.');
  db.prepare('DELETE FROM media WHERE id=?').run(id);
 }).immediate();
 // Commit metadata first: a process/disk failure can leave an unreferenced file,
 // but can never leave a DB reference to a file deleted before a rolled-back commit.
 try{if(existsSync(file)){if(!lstatSync(file).isFile())throw new Error('Bukan berkas reguler');unlinkSync(file);}}catch{console.error('Unreferenced media cleanup needed:',id);}
}
