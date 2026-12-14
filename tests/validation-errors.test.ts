import test from 'node:test';
import assert from 'node:assert/strict';
import {z} from 'zod';
import {validationFeedback} from '../lib/validation-errors.ts';

test('kesalahan validasi memakai bahasa Indonesia dan mengacu pada field yang dapat diperbaiki',()=>{
  const schema=z.object({data:z.strictObject({
    title:z.string().min(1),
    excerpt:z.string().max(3),
    status:z.enum(['draft','published']),
    cover:z.url(),
  })});
  const result=schema.safeParse({data:{title:'',excerpt:'terlalu panjang',status:'unknown',cover:'invalid',extra:true}});
  assert.equal(result.success,false);if(result.success)return;
  const feedback=validationFeedback(result.error);
  assert.equal(feedback.code,'VALIDATION_ERROR');
  assert.deepEqual(feedback.fieldErrors.title,['Kolom ini wajib diisi.']);
  assert.deepEqual(feedback.fieldErrors.excerpt,['Maksimal 3 karakter.']);
  assert.deepEqual(feedback.fieldErrors.status,['Pilih salah satu pilihan yang tersedia.']);
  assert.deepEqual(feedback.fieldErrors.cover,['Format belum sesuai.']);
  assert.deepEqual(feedback.fieldErrors._form,['Ada kolom yang tidak dikenali.']);
  assert.ok(!Object.keys(feedback.fieldErrors).some(key=>key.startsWith('data.')));
});
