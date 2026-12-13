import {defaultSettings,defaultWorks,defaultAchievements} from './defaults.ts';
import type {Sqlite} from './database.ts';
import type {SettingsDoc,Work,Achievement,Collection,PublicContent,MediaItem} from './types.ts';
type Row={id:string,data:string,version:number,updated_at:string};
const decode=(r:Row)=>({...JSON.parse(r.data),id:r.id,version:r.version,updatedAt:r.updated_at});
export function repository(db:Sqlite){
 function initialize(){
  return db.transaction(()=>{
   if(db.prepare("SELECT value FROM app_meta WHERE key='seed_completed'").get())return false;
   // Never add examples to an imported or previously populated database.
   if(!db.prepare('SELECT id FROM settings LIMIT 1').get()&&!db.prepare('SELECT id FROM entries LIMIT 1').get()){
    const now=new Date().toISOString();
    for(const [collection,items] of [['works',defaultWorks],['achievements',defaultAchievements]] as const){
     for(const item of items){const {id,version,updatedAt,...data}=item;
      db.prepare('INSERT INTO entries (id,collection,slug,data,status,sort_order,version,updated_at) VALUES (?,?,?,?,?,?,?,?)').run(id,collection,'slug' in item?item.slug:null,JSON.stringify(data),item.status,item.sortOrder,version,updatedAt||now);
     }
    }
    db.prepare('INSERT INTO settings (id,data,version,updated_at) VALUES (?,?,?,?)').run('main',JSON.stringify(defaultSettings),1,now);
   }
   db.prepare("INSERT INTO app_meta VALUES ('seed_completed',?)").run(new Date().toISOString());return true;
  }).immediate();
 }
 function getSettings():SettingsDoc{
  const r=db.prepare('SELECT data,version,updated_at FROM settings WHERE id=?').get('main') as Row|undefined;
  if(!r)throw new Error('Profil belum tersedia. Jalankan migrasi dan seed atau impor.');
  return {data:JSON.parse(r.data),version:r.version,updatedAt:r.updated_at};
 }
 function listEntries(collection:Collection,publishedOnly=false):(Work|Achievement)[]{
  const rows=db.prepare(`SELECT id,data,version,updated_at FROM entries WHERE collection=?${publishedOnly?' AND status=?':''} ORDER BY sort_order ASC, updated_at DESC`).all(...(publishedOnly?[collection,'published']:[collection])) as Row[];
  return rows.map(decode);
 }
 function publicContent():PublicContent{return db.transaction(()=>({settings:getSettings().data,works:listEntries('works',true) as Work[],achievements:listEntries('achievements',true) as Achievement[]})).deferred();}
 function findWork(slug:string):Work|null{const r=db.prepare('SELECT id,data,version,updated_at FROM entries WHERE collection=? AND slug=? AND status=?').get('works',slug,'published') as Row|undefined;return r?decode(r):null;}
 function listMedia():MediaItem[]{const rows=db.prepare('SELECT id,name,mime,size,created_at FROM media ORDER BY created_at DESC').all() as {id:string,name:string,mime:string,size:number,created_at:string}[];return rows.map(m=>({id:m.id,name:m.name,mime:m.mime,size:m.size,createdAt:m.created_at,url:'/media/'+m.id}));}
 function exportContent(){return db.transaction(()=>({exportedAt:new Date().toISOString(),settings:getSettings(),works:listEntries('works'),achievements:listEntries('achievements'),media:listMedia()})).deferred();}
 return {initialize,getSettings,listEntries,publicContent,findWork,listMedia,exportContent};
}
