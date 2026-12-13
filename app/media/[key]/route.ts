import {readFileSync,lstatSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {database} from '@/lib/database';
import {config} from '@/lib/config';
import {MEDIA_KEY,mediaPath} from '@/lib/media';
export const dynamic='force-dynamic';
export const runtime='nodejs';
export async function GET(request:Request,{params}:{params:Promise<{key:string}>}){
 const {key}=await params;if(!MEDIA_KEY.test(key))return new Response('Not found',{status:404});
 const row=database().prepare('SELECT mime,size FROM media WHERE id=?').get(key) as {mime:string,size:number}|undefined;
 if(!row)return new Response('Not found',{status:404});
 let bytes:Buffer;
 try{const file=mediaPath(config().uploads,key);if(!lstatSync(file).isFile())return new Response('Not found',{status:404});bytes=readFileSync(file);}catch{return new Response('Not found',{status:404});}
 const etag='"'+createHash('sha256').update(bytes).digest('hex')+'"';
 const headers=new Headers({'Content-Type':row.mime,'ETag':etag,'X-Content-Type-Options':'nosniff','Cache-Control':'public, max-age=86400','Content-Length':String(bytes.length)});
 if(row.mime==='application/pdf')headers.set('Content-Disposition','attachment; filename="naskah.pdf"');
 if(request.headers.get('if-none-match')===etag){headers.delete('Content-Length');return new Response(null,{status:304,headers});}
 return new Response(new Uint8Array(bytes),{headers});
}
