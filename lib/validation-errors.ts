import type {ZodError,ZodIssue} from 'zod';
import type {FieldErrors} from './admin-errors';

function message(issue:ZodIssue) {
  if(issue.code==='too_small')return issue.origin==='string'?(issue.minimum===1?'Kolom ini wajib diisi.':`Isi minimal ${issue.minimum} karakter.`):`Nilai minimal ${issue.minimum}.`;
  if(issue.code==='too_big')return issue.origin==='string'?`Maksimal ${issue.maximum} karakter.`:issue.origin==='array'?`Maksimal ${issue.maximum} berkas.`:`Nilai maksimal ${issue.maximum}.`;
  if(issue.code==='invalid_type')return 'Isi nilai yang sesuai.';
  if(issue.code==='invalid_value')return 'Pilih salah satu pilihan yang tersedia.';
  if(issue.code==='unrecognized_keys')return 'Ada kolom yang tidak dikenali.';
  if(issue.code==='invalid_format'&&issue.message.startsWith('Invalid'))return 'Format belum sesuai.';
  return issue.message;
}

export function validationFeedback(error:ZodError) {
  const fieldErrors:FieldErrors={};
  for(const issue of error.issues) {
    const key=String(issue.path[0]==='data'?issue.path[1]??'_form':issue.path[0]??'_form');
    (fieldErrors[key]??=[]).push(message(issue));
  }
  return {error:'Periksa kembali kolom yang ditandai.',code:'VALIDATION_ERROR' as const,fieldErrors};
}
