import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {exportSchema} from '../lib/importer.ts';
import {detectFileType} from '../lib/security.ts';
import {mediaPath,mediaReferences} from '../lib/media.ts';
test('fixture mengikuti format nyata ekspor CMS lama dan metadata byte file',()=>{
 const raw=JSON.parse(readFileSync(new URL('./fixtures/cms-export.json',import.meta.url),'utf8'));
 const parsed=exportSchema.parse(raw);assert.equal(parsed.settings.version,4);assert.equal(parsed.works[0].version,3);assert.deepEqual(parsed,raw);
 const item=parsed.media[0];const bytes=readFileSync(new URL('./fixtures/media/'+item.id,import.meta.url));assert.equal(bytes.length,item.size);assert.equal(detectFileType(bytes)?.mime,item.mime);
 assert.ok(mediaReferences(parsed.works).includes(item.id));assert.throws(()=>mediaPath('/tmp/uploads','../../etc/passwd'));
 const invalid=structuredClone(raw);invalid.works[0].status='private';assert.equal(exportSchema.safeParse(invalid).success,false);
 const incomplete=structuredClone(raw);delete incomplete.settings.version;assert.equal(exportSchema.safeParse(incomplete).success,false);
});
test('referensi berkas hanya dari field media; teks karya dipertahankan sebagai teks',()=>{
 const key='00000000-0000-4000-8000-000000000001.png';
 assert.deepEqual(mediaReferences([{heroImage:'/media/'+key},{cover:'/media/'+key,images:['/media/'+key],attachment:'/media/file.pdf',body:'Contoh teks /media/tidak-ada.png'}]),[key,key,key,'file.pdf']);
});
