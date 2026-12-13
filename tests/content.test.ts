import test from 'node:test';import assert from 'node:assert/strict';
import {parseStream,safeUrl,slugify,settingsSchema,workSchema,whatsappUrl} from '../lib/validation.ts';
import {defaultSettings,defaultWorks} from '../lib/defaults.ts';
import {checkOrigin,detectFileType,readBounded,readJson} from '../lib/security.ts';
test('tautan streaming dikonversi hanya dari penyedia tepercaya',()=>{
 assert.equal(parseStream('https://youtu.be/dQw4w9WgXcQ?si=test')?.embed,'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
 assert.equal(parseStream('https://www.youtube.com/watch?v=dQw4w9WgXcQ')?.provider,'youtube');
 assert.equal(parseStream('https://open.spotify.com/track/1234567890123456789012')?.provider,'spotify');
 for(const url of ['javascript:alert(1)','https://youtube.com.evil.test/watch?v=dQw4w9WgXcQ','https://youtube.com@evil.test/watch?v=dQw4w9WgXcQ','https://youtube.com/watch?v=bad','https://open.spotify.com/user/alice'])assert.equal(parseStream(url),null);
});
test('validasi media dan kontak menolak URL aktif serta domain keliru',()=>{
 assert.equal(safeUrl('/media/abc.jpg',true),true);assert.equal(safeUrl('//evil.test/x',true),false);assert.equal(safeUrl('/media/../admin',true),false);assert.equal(safeUrl('data:text/html,hello',true),false);
 assert.equal(settingsSchema.safeParse(defaultSettings).success,true);
 assert.equal(settingsSchema.safeParse({...defaultSettings,instagram:'https://evil.test'}).success,false);
 const {id,version,updatedAt,...w}=defaultWorks[0];assert.equal(workSchema.safeParse(w).success,true);assert.equal(workSchema.safeParse({...w,slug:'unsafe/slash'}).success,false);
 assert.equal(slugify('Malam: Cerita Kita!'),'malam-cerita-kita');assert.equal(whatsappUrl('0812-1234-5678'),'https://wa.me/6281212345678');
});
test('mutasi harus berasal dari origin yang sama',()=>{
 assert.doesNotThrow(()=>checkOrigin(new Request('https://site.test/api',{headers:{origin:'https://site.test'}}),'https://site.test'));
 assert.throws(()=>checkOrigin(new Request('https://site.test/api',{headers:{origin:'https://evil.test'}}),'https://site.test'));
 assert.throws(()=>checkOrigin(new Request('https://site.test/api'),'https://site.test'));
 assert.doesNotThrow(()=>checkOrigin(new Request('https://internal.test/api',{headers:{origin:'https://site.test'}}),'https://site.test'));
});
test('unggahan memeriksa isi berkas, bukan ekstensi',()=>{
 assert.equal(detectFileType(new Uint8Array([137,80,78,71,13,10,26,10]))?.mime,'image/png');
 assert.equal(detectFileType(new TextEncoder().encode('%PDF-1.4'))?.mime,'application/pdf');
 assert.equal(detectFileType(new Uint8Array([255,216,255,224]))?.mime,'image/jpeg');
 assert.equal(detectFileType(new TextEncoder().encode('RIFF1234WEBP'))?.mime,'image/webp');
 assert.equal(detectFileType(new TextEncoder().encode('<svg onload="alert(1)">')),null);
});
test('pembacaan body dibatasi dan JSON invalid ditolak',async()=>{
 await assert.rejects(()=>readBounded(new Request('https://test.local',{method:'POST',body:'123456'}),5));
 await assert.rejects(()=>readJson(new Request('https://test.local',{method:'POST',headers:{'content-type':'application/json'},body:'invalid'})));
 assert.deepEqual(await readJson(new Request('https://test.local',{method:'POST',headers:{'content-type':'application/json'},body:'{"ok":true}'})),{ok:true});
});
