import {z} from 'zod';
import {readFileSync,lstatSync,existsSync,mkdirSync,writeFileSync,renameSync,unlinkSync,openSync,fsyncSync,closeSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {settingsSchema,workSchema,achievementSchema} from './validation.ts';
import {detectFileType,MAX_UPLOAD_BYTES} from './security.ts';
import {MEDIA_KEY,mediaPath,mediaReferences} from './media.ts';
import type {Sqlite} from './database.ts';
const timestamp=z.string().datetime({offset:true});
const meta={id:z.string().min(1).max(200),version:z.number().int().positive(),updatedAt:timestamp};
export const exportSchema=z.object({
 exportedAt:timestamp,
 settings:z.object({data:settingsSchema,version:meta.version,updatedAt:timestamp}).strict(),
 works:z.array(workSchema.extend(meta).strict()).max(100000),
 achievements:z.array(achievementSchema.extend(meta).strict()).max(100000),
 media:z.array(z.object({id:z.string().regex(MEDIA_KEY),name:z.string().max(200),mime:z.enum(['image/jpeg','image/png','image/webp','application/pdf']),size:z.number().int().positive().max(MAX_UPLOAD_BYTES),createdAt:timestamp,url:z.string()}).strict()).max(100000),
}).strict();
export function importContent(db:Sqlite,uploads:string,input:unknown,source:string,dryRun=false){
 const data=exportSchema.parse(input);
 const ids=new Set<string>();const slugs=new Set<string>();
 for(const row of [...data.works,...data.achievements]){if(ids.has(row.id))throw new Error('ID duplikat: '+row.id);ids.add(row.id);if('slug' in row){if(slugs.has(row.slug))throw new Error('Slug duplikat: '+row.slug);slugs.add(row.slug);}}
 const files=new Map<string,Buffer>();
 for(const item of data.media){
  if(files.has(item.id)||item.url!=='/media/'+item.id)throw new Error('Metadata media tidak valid: '+item.id);
  const file=mediaPath(source,item.id);const stat=lstatSync(file);
  if(!stat.isFile()||stat.size!==item.size||stat.size>MAX_UPLOAD_BYTES)throw new Error('Ukuran/jenis file tidak cocok: '+item.id);
  const bytes=readFileSync(file);const type=detectFileType(bytes);
  if(type?.mime!==item.mime||!item.id.endsWith('.'+type.extension))throw new Error('MIME media tidak cocok: '+item.id);
  files.set(item.id,bytes);
 }
 const refs=mediaReferences([data.settings.data,data.works,data.achievements]);
 for(const key of refs)if(!files.has(key))throw new Error('Media yang dirujuk tidak ada dalam ekspor: '+key);
 const installed:string[]=[];
 try{return db.transaction(()=>{
  const conflicts:string[]=[];
  if(db.prepare('SELECT id FROM settings WHERE id=?').get('main'))conflicts.push('settings/main');
  for(const row of [...data.works,...data.achievements])if(db.prepare('SELECT id FROM entries WHERE id=?').get(row.id))conflicts.push('entries/'+row.id);
  for(const row of data.works)if(db.prepare('SELECT id FROM entries WHERE collection=? AND slug=?').get('works',row.slug))conflicts.push('slug/'+row.slug);
  for(const row of data.media)if(db.prepare('SELECT id FROM media WHERE id=?').get(row.id)||existsSync(mediaPath(uploads,row.id)))conflicts.push('media/'+row.id);
  if(conflicts.length)throw new Error('Impor dibatalkan; konflik: '+conflicts.join(', '));
  const report={dryRun,works:data.works.length,achievements:data.achievements.length,media:files.size};
  if(dryRun)return report;
  mkdirSync(uploads,{recursive:true,mode:0o700});
  for(const row of data.media){
   const dest=mediaPath(uploads,row.id);const temp=dest+'.'+randomUUID()+'.tmp';
   try{writeFileSync(temp,files.get(row.id)!,{flag:'wx',mode:0o600,flush:true});renameSync(temp,dest);installed.push(dest);const directoryFD=openSync(uploads,'r');try{fsyncSync(directoryFD);}finally{closeSync(directoryFD);}}finally{if(existsSync(temp))unlinkSync(temp);}
   db.prepare('INSERT INTO media VALUES (?,?,?,?,?)').run(row.id,row.name,row.mime,row.size,row.createdAt);
  }
  db.prepare('INSERT INTO settings VALUES (?,?,?,?)').run('main',JSON.stringify(data.settings.data),data.settings.version,data.settings.updatedAt);
  for(const [collection,rows] of [['works',data.works],['achievements',data.achievements]] as const){for(const row of rows){const {id,version,updatedAt,...content}=row;db.prepare('INSERT INTO entries VALUES (?,?,?,?,?,?,?,?)').run(id,collection,'slug' in row?row.slug:null,JSON.stringify(content),row.status,row.sortOrder,version,updatedAt);}}
  db.prepare("INSERT INTO app_meta (key,value) VALUES ('seed_completed',?) ON CONFLICT(key) DO NOTHING").run(new Date().toISOString());
  return report;
 }).immediate();}catch(e){for(const file of installed)if(existsSync(file))unlinkSync(file);throw e;}
}
