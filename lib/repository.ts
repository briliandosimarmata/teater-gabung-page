import {defaultSettings,defaultWorks,defaultAchievements} from './defaults.ts';
import {Database, type DbConnection} from './database.ts';
import type {SettingsDoc,Work,Achievement,Collection,PublicContent,MediaItem} from './types.ts';

type Row={id:string,data:string,version:number,updated_at:string};
const decode=(row:Row)=>({...JSON.parse(row.data),id:row.id,version:row.version,updatedAt:row.updated_at});

export function repository(db: DbConnection){
 async function getSettings():Promise<SettingsDoc>{
  const row=await db.one<Row>('SELECT data,version,updated_at FROM settings WHERE id=?','main');
  if(!row)throw new Error('Profil belum tersedia. Jalankan migrasi dan seed atau impor.');
  return {data:JSON.parse(row.data),version:row.version,updatedAt:row.updated_at};
 }
 async function listEntries(collection:Collection,publishedOnly=false):Promise<(Work|Achievement)[]>{
  const rows=await db.all<Row>(`SELECT id,data,version,updated_at FROM entries WHERE collection=?${publishedOnly?' AND status=?':''} ORDER BY sort_order ASC, updated_at DESC`,...(publishedOnly?[collection,'published']:[collection]));
  return rows.map(decode);
 }
 async function findWork(slug:string):Promise<Work|null>{
  const row=await db.one<Row>('SELECT id,data,version,updated_at FROM entries WHERE collection=? AND slug=? AND status=?','works',slug,'published');
  return row?decode(row):null;
 }
 async function listMedia():Promise<MediaItem[]>{
  const rows=await db.all<{id:string,name:string,mime:string,size:number,created_at:string}>('SELECT id,name,mime,size,created_at FROM media ORDER BY created_at DESC');
  return rows.map(m=>({id:m.id,name:m.name,mime:m.mime,size:m.size,createdAt:m.created_at,url:'/media/'+m.id}));
 }
 async function readContent(publishedOnly: boolean){
  const settings=await getSettings();
  const works=await listEntries('works',publishedOnly) as Work[];
  const achievements=await listEntries('achievements',publishedOnly) as Achievement[];
  return {settings,works,achievements};
 }
 async function publicContent():Promise<PublicContent>{
  if(db instanceof Database)return db.transaction(tx=>repository(tx).publicContent());
  const result=await readContent(true);
  return {...result,settings:result.settings.data};
 }
 async function exportContent():Promise<{exportedAt:string;settings:SettingsDoc;works:Work[];achievements:Achievement[];media:MediaItem[]}>{
  if(db instanceof Database)return db.transaction(tx=>repository(tx).exportContent());
  return {exportedAt:new Date().toISOString(),...await readContent(false),media:await listMedia()};
 }
 return {getSettings,listEntries,publicContent,findWork,listMedia,exportContent};
}

export async function seed(db: Database){
 return db.transaction(async tx=>{
  if(await tx.one("SELECT value FROM app_meta WHERE `key`='seed_completed'"))return false;
  if(!await tx.one('SELECT id FROM settings LIMIT 1')&&!await tx.one('SELECT id FROM entries LIMIT 1')){
   const now=new Date().toISOString();
   for(const [collection,items] of [['works',defaultWorks],['achievements',defaultAchievements]] as const){
    for(const {id,version,updatedAt,...data} of items){
     await tx.run('INSERT INTO entries (id,collection,slug,data,status,sort_order,version,updated_at) VALUES (?,?,?,?,?,?,?,?)',id,collection,'slug' in data?data.slug:null,JSON.stringify(data),data.status,data.sortOrder,version,updatedAt||now);
    }
   }
   await tx.run('INSERT INTO settings (id,data,version,updated_at) VALUES (?,?,?,?)','main',JSON.stringify(defaultSettings),1,now);
  }
  await tx.run("INSERT INTO app_meta VALUES ('seed_completed',?)",new Date().toISOString());
  return true;
 },'cms');
}
