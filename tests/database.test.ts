import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync,writeFileSync,readdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {openDatabase,migrate} from '../lib/database.ts';
import {repository} from '../lib/repository.ts';
import {uploadMedia,deleteMedia,validateReferences} from '../lib/media.ts';
import {importContent} from '../lib/importer.ts';
import {backup,restore} from '../lib/backup.ts';
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aYfoAAAAASUVORK5CYII=','base64');
function fixture(){const dir=mkdtempSync(path.join(tmpdir(),'teater-unit-'));const db=openDatabase(path.join(dir,'teater.sqlite'));migrate(db);return {dir,db,uploads:path.join(dir,'uploads'),dispose(){db.close();rmSync(dir,{recursive:true,force:true});}};}
test('migrasi tercatat, seed sekali, draf tersembunyi, restart tidak mengembalikan contoh',async()=>{
 const f=fixture();try{const r=repository(f.db);assert.equal(r.initialize(),true);assert.equal(r.initialize(),false);migrate(f.db);assert.equal((await r.publicContent()).works.length,6);
 f.db.prepare("UPDATE entries SET status='draft' WHERE id='sample-poem'").run();assert.equal((await r.listEntries('works',true)).length,5);assert.equal(await r.findWork('yang-tinggal-setelah-riuh'),null);
 f.db.prepare('DELETE FROM entries').run();assert.equal(r.initialize(),false);assert.equal((await r.publicContent()).works.length,0);
 assert.equal(f.db.pragma('journal_mode',{simple:true}),'wal');
 assert.equal((f.db.prepare('SELECT count(*) n FROM vps_migrations').get() as {n:number}).n,3);
 }finally{f.dispose();}
});
test('versi dan slug unik mencegah penimpaan data',()=>{const f=fixture();try{repository(f.db).initialize();const update=f.db.prepare('UPDATE settings SET version=version+1 WHERE id=? AND version=?');assert.equal(update.run('main',1).changes,1);assert.equal(update.run('main',1).changes,0);assert.throws(()=>f.db.prepare("UPDATE entries SET slug='kursi-terakhir' WHERE id='sample-poem'").run());}finally{f.dispose();}});
test('unggahan: validasi byte, traversal, referensi, dan kompensasi kegagalan DB',()=>{
 const f=fixture();try{
 repository(f.db).initialize();const media=uploadMedia(f.db,f.uploads,png,'foto.svg');assert.equal(media.mime,'image/png');assert.deepEqual(readFileSync(path.join(f.uploads,media.id)),png);
 assert.throws(()=>uploadMedia(f.db,f.uploads,Buffer.from('<svg/>'),'foto.png'));
 assert.throws(()=>uploadMedia(f.db,f.uploads,Buffer.alloc(10*1024*1024+1),'besar.png'));
 assert.throws(()=>deleteMedia(f.db,f.uploads,'../teater.sqlite'));
 assert.throws(()=>validateReferences(f.db,{cover:'/media/aaa.png'}));
 f.db.prepare('UPDATE settings SET data=? WHERE id=?').run(JSON.stringify({heroImage:media.url}),'main');assert.throws(()=>deleteMedia(f.db,f.uploads,media.id),/masih dipakai/);
 f.db.prepare('UPDATE settings SET data=? WHERE id=?').run('{}','main');deleteMedia(f.db,f.uploads,media.id);assert.equal(readdirSync(f.uploads).length,0);
 f.db.exec("CREATE TRIGGER fail_media BEFORE INSERT ON media BEGIN SELECT RAISE(ABORT,'test write failure'); END;");
 assert.throws(()=>uploadMedia(f.db,f.uploads,png,'file.png'));assert.equal(readdirSync(f.uploads).length,0);
 }finally{f.dispose();}
});
test('fixture format ekspor CMS lama: dry-run, metadata, konflik, rollback, seed tidak menimpa impor',async()=>{
 const f=fixture();try{
 const data=JSON.parse(readFileSync(new URL('./fixtures/cms-export.json',import.meta.url),'utf8'));
 const source=path.resolve('tests/fixtures/media');
 assert.equal(importContent(f.db,f.uploads,data,source,true).dryRun,true);assert.equal((await repository(f.db).listEntries('works')).length,0);
 const bad=structuredClone(data);bad.media[0].size++;assert.throws(()=>importContent(f.db,f.uploads,bad,source));
 f.db.exec("CREATE TRIGGER fail_import BEFORE INSERT ON entries BEGIN SELECT RAISE(ABORT,'test import failure'); END;");
 assert.throws(()=>importContent(f.db,f.uploads,data,source));assert.equal(readdirSync(f.uploads).length,0);assert.equal((f.db.prepare('SELECT count(*) n FROM media').get() as {n:number}).n,0);
 f.db.exec('DROP TRIGGER fail_import');
 importContent(f.db,f.uploads,data,source);const r=repository(f.db);assert.equal(r.initialize(),false);assert.equal((await r.getSettings()).version,data.settings.version);
 const work=(await r.listEntries('works')).find(w=>w.id===data.works[0].id)!;assert.equal(work.version,data.works[0].version);assert.equal(work.updatedAt,data.works[0].updatedAt);
 assert.equal(r.exportContent().settings.version,data.settings.version);
 assert.throws(()=>importContent(f.db,f.uploads,data,source),/konflik/);assert.equal((await r.listEntries('works')).length,6);
 }finally{f.dispose();}
});
test('backup API menyertakan WAL dan media, restore memverifikasi hash serta menolak target aktif',async()=>{
 const f=fixture();const dest=f.dir+'-restored';try{
 repository(f.db).initialize();const item=uploadMedia(f.db,f.uploads,png,'test.png');
 f.db.prepare('UPDATE settings SET version=7 WHERE id=?').run('main');
 const archive=path.join(f.dir,'backup');await backup(f.db,f.uploads,archive);
 assert.deepEqual([...readFileSync(path.join(archive,'teater.sqlite')).subarray(18,20)],[1,1]);
 restore(archive,dest);
 const restored=openDatabase(path.join(dest,'teater.sqlite'));try{assert.equal((await repository(restored).getSettings()).version,7);assert.deepEqual(readFileSync(path.join(dest,'uploads',item.id)),png);}finally{restored.close();}
 assert.throws(()=>restore(archive,f.dir),/kosong/);writeFileSync(path.join(archive,'uploads',item.id),'rusak');assert.throws(()=>restore(archive,dest+'-bad'),/Checksum/);
 }finally{f.dispose();rmSync(dest,{recursive:true,force:true});}
});
