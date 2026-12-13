import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultWorks} from '../lib/defaults.ts';
import {filterWorks,cardExcerpt,authorName,coverSource,parseWorkFilter,galleryUrl,workUrl} from '../lib/presentation.ts';

test('filter sastra mencakup cerpen, puisi dan lakon tanpa kehilangan data karya',()=>{
  assert.deepEqual(filterWorks(defaultWorks,'writing').map(w=>w.kind).sort(),['poem','script','story']);
  assert.equal(filterWorks(defaultWorks,'all').length,6);
  assert.equal(filterWorks(defaultWorks,'music')[0].kind,'music');
});
test('kategori pada URL mempertahankan konteks arsip dan menolak nilai asing',()=>{
  assert.equal(parseWorkFilter('writing'),'writing');
  for(const value of [undefined,'','unknown',['stage','music'],'https://evil.example'])assert.equal(parseWorkFilter(value),'all');
  assert.equal(galleryUrl('writing','kursi-terakhir'),'/galeri?kategori=writing#karya-kursi-terakhir');
  assert.equal(galleryUrl('all'),'/galeri');
  assert.equal(workUrl('kursi-terakhir','writing'),'/karya/kursi-terakhir?kategori=writing');
  assert.equal(workUrl('kursi-terakhir'),'/karya/kursi-terakhir');
});
test('kartu memakai teks sumber dan tidak membuat nama pengarang atau sampul karya resmi',()=>{
  const sample=defaultWorks.find(w=>w.kind==='story')!;
  assert.match(cardExcerpt(sample),/^Lampu panggung mulai padam/);
  assert.doesNotMatch(cardExcerpt(sample),/— Cuplikan/);
  assert.equal(authorName(sample),'[Nama pengarang]');
  assert.equal(coverSource(sample),'/images/cover-story.png');
  const real={...sample,isExample:false,excerpt:'Ringkasan milik pengarang',author:'',cover:''};
  assert.equal(authorName(real),'');assert.equal(coverSource(real),'');
  assert.equal(cardExcerpt(real),'Ringkasan milik pengarang');
  assert.equal(authorName({...real,author:'  Nama asli  '}),'Nama asli');
  assert.equal(coverSource({...real,cover:'/media/foto.jpg'}),'/media/foto.jpg');
});
