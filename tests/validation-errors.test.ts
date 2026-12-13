import test from 'node:test';
import assert from 'node:assert/strict';
import {z} from 'zod';
import {validationFeedback} from '../lib/validation-errors.ts';

test('kesalahan validasi memakai bahasa Indonesia dan mengacu pada field yang dapat diperbaiki',()=>{
  const schema=z.object({data:z.object({title:z.string().min(1),excerpt:z.string().max(3),images:z.array(z.string().url()).max(1)})});
  const result=schema.safeParse({data:{title:'',excerpt:'terlalu panjang',images:['invalid','https://example.com']}});
  assert.equal(result.success,false);if(result.success)return;
  const feedback=validationFeedback(result.error);
  assert.equal(feedback.code,'VALIDATION_ERROR');
  assert.deepEqual(feedback.fieldErrors.title,['Kolom ini wajib diisi.']);
  assert.deepEqual(feedback.fieldErrors.excerpt,['Maksimal 3 karakter.']);
  assert.equal(feedback.fieldErrors.images.length,2);
  assert.ok(!Object.keys(feedback.fieldErrors).some(key=>key.startsWith('data.')));
});
