import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, rm, readFile, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { migrate } from '../lib/database.ts';
import { repository, seed } from '../lib/repository.ts';
import { uploadMedia, deleteMedia, validateReferences } from '../lib/media.ts';
import { importContent } from '../lib/importer.ts';
import { adminInsertSql, backup, dumpSql } from '../lib/backup.ts';
import { createAdmin, hashPassword, login } from '../lib/sessions.ts';
import { testDatabase } from './mysql-fixture.ts';
const mediaSource = path.resolve('tests/fixtures/media');
const png = await readFile(path.join(mediaSource,'00000000-0000-4000-8000-000000000001.png'));

async function fixture(t: TestContext) {
 const f = await testDatabase();
 t.after(f.close);
 const dir = await mkdtemp(path.join(tmpdir(),'teater-unit-'));
 t.after(() => rm(dir,{recursive:true,force:true}));
 return { ...f, dir, uploads:path.join(dir,'uploads'), repo:repository(f.db) };
}

test('migrasi tercatat, seed sekali, dan draf tersembunyi',async t=>{
 const {db,repo}=await fixture(t);
 assert.equal(await seed(db),true);assert.equal(await seed(db),false);await migrate(db);
 assert.equal((await repo.publicContent()).works.length,6);
 await db.run("UPDATE entries SET status='draft' WHERE id='sample-poem'");
 assert.equal((await repo.listEntries('works',true)).length,5);
 assert.equal(await repo.findWork('yang-tinggal-setelah-riuh'),null);
 await db.run('DELETE FROM entries');assert.equal(await seed(db),false);
 assert.equal((await repo.publicContent()).works.length,0);
 assert.equal((await db.one<{n:number}>('SELECT count(*) n FROM vps_migrations'))?.n,1);
});

test('versi dan slug unik mencegah penimpaan data',async t=>{
 const {db}=await fixture(t);await seed(db);
 const update='UPDATE settings SET version=version+1 WHERE id=? AND version=?';
 const versions = await Promise.all([db.run(update,'main',1),db.run(update,'main',1)]);
 assert.deepEqual(versions.sort(), [0,1]);
 await assert.rejects(db.run("UPDATE entries SET slug='kursi-terakhir' WHERE id='sample-poem'"));
});

test('unggahan memeriksa byte, traversal, referensi, dan kegagalan DB',async t=>{
 const {db,uploads}=await fixture(t);await seed(db);
 const media=await uploadMedia(db,uploads,png,'foto.svg');
 assert.equal(media.mime,'image/png');assert.deepEqual(await readFile(path.join(uploads,media.id)),png);
 await assert.rejects(uploadMedia(db,uploads,Buffer.from('<svg/>'),'foto.png'));
 await assert.rejects(uploadMedia(db,uploads,Buffer.alloc(10*1024*1024+1),'besar.png'));
 await assert.rejects(deleteMedia(db,uploads,'../teater.sql'));
 await assert.rejects(validateReferences(db,{cover:'/media/aaa.png'}));
 await db.run('UPDATE settings SET data=? WHERE id=?',JSON.stringify({heroImage:media.url}),'main');
 await assert.rejects(deleteMedia(db,uploads,media.id),/masih dipakai/);
 await db.run('UPDATE settings SET data=? WHERE id=?','{}','main');
 await deleteMedia(db,uploads,media.id);assert.deepEqual(await readdir(uploads),[]);
 await db.pool.query("CREATE TRIGGER fail_media BEFORE INSERT ON media FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='test write failure'");
 await assert.rejects(uploadMedia(db,uploads,png,'file.png'));assert.deepEqual(await readdir(uploads),[]);
});

test('ekspor CMS lama mendukung dry-run, metadata, konflik, dan rollback',async t=>{
 const {db,uploads,repo}=await fixture(t);
 const data=JSON.parse(await readFile(new URL('./fixtures/cms-export.json',import.meta.url),'utf8'));
 assert.equal((await importContent(db,uploads,data,mediaSource,true)).dryRun,true);
 assert.equal((await repo.listEntries('works')).length,0);
 const bad=structuredClone(data);bad.media[0].size++;
 await assert.rejects(importContent(db,uploads,bad,mediaSource));
 await db.pool.query("CREATE TRIGGER fail_import BEFORE INSERT ON entries FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='test import failure'");
 await assert.rejects(importContent(db,uploads,data,mediaSource));assert.deepEqual(await readdir(uploads),[]);
 assert.equal((await db.one<{n:number}>('SELECT count(*) n FROM media'))?.n,0);
 await db.pool.query('DROP TRIGGER fail_import');
 await importContent(db,uploads,data,mediaSource);
 assert.equal(await seed(db),false);assert.equal((await repo.getSettings()).version,data.settings.version);
 const work=(await repo.listEntries('works')).find(w=>w.id===data.works[0].id)!;
 assert.equal(work.version,data.works[0].version);assert.equal(work.updatedAt,data.works[0].updatedAt);
 assert.equal((await repo.exportContent()).settings.version,data.settings.version);
 await assert.rejects(importContent(db,uploads,data,mediaSource),/konflik/);
 assert.equal((await repo.listEntries('works')).length,6);
});

test('SQL bootstrap tanpa admin, SQL admin terpisah, dan backup SQL dengan media',async t=>{
 const {db,dir,uploads}=await fixture(t);await seed(db);
 const item=await uploadMedia(db,uploads,png,'test.png');
 const password='private-fixture-password';
 await createAdmin(db,'source-admin',password);
 await db.run('UPDATE settings SET version=7 WHERE id=?','main');
 const initial=await testDatabase(false);t.after(initial.close);
 await initial.importGeneratedSql(await dumpSql(db));await migrate(initial.db);
 assert.equal(await seed(initial.db),false);
 assert.equal((await initial.db.one<{n:number}>('SELECT count(*) n FROM admins'))?.n,0);
 await initial.importGeneratedSql(adminInsertSql('offline-admin','offline-admin',await hashPassword(password)));
 assert.ok((await login(initial.db,'offline-admin',password,'local')).token);
 const archive=path.join(dir,'backup');await backup(db,uploads,archive);
 const sql=await readFile(path.join(archive,'teater.sql'),'utf8');
 const manifest=JSON.parse(await readFile(path.join(archive,'manifest.json'),'utf8'));
 assert.equal(manifest.files['teater.sql'],createHash('sha256').update(sql).digest('hex'));
 const restored=await testDatabase(false);t.after(restored.close);
 await restored.importGeneratedSql(sql);await migrate(restored.db);
 assert.equal((await repository(restored.db).getSettings()).version,7);
 assert.equal((await repository(restored.db).listMedia())[0].id,item.id);
 assert.deepEqual(await readFile(path.join(archive,'uploads',item.id)),png);
 assert.ok((await login(restored.db,'source-admin',password,'local')).token);
});
