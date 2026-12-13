export class HttpError extends Error { status:number; retryAfter?:number; constructor(status:number,message:string,retryAfter?:number){super(message);this.status=status;this.retryAfter=retryAfter;} }
export function checkOrigin(request:Request,canonicalUrl:string){const origin=request.headers.get('origin');if(!origin)throw new HttpError(403,'Origin diperlukan.');let trusted:string;try{trusted=new URL(canonicalUrl).origin;}catch{throw new HttpError(403,'Origin tidak valid.');}if(origin!==trusted)throw new HttpError(403,'Permintaan lintas situs ditolak.');}
export function detectFileType(bytes:Uint8Array):{mime:string,extension:string}|null{
 if(bytes.length>=8&&[137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v))return {mime:'image/png',extension:'png'};
 if(bytes.length>=3&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255)return {mime:'image/jpeg',extension:'jpg'};
 const str=(a:number,b:number)=>String.fromCharCode(...bytes.slice(a,b));
 if(bytes.length>=12&&str(0,4)==='RIFF'&&str(8,12)==='WEBP')return {mime:'image/webp',extension:'webp'};
 if(bytes.length>=5&&str(0,5)==='%PDF-')return {mime:'application/pdf',extension:'pdf'};
 return null;
}
export const MAX_UPLOAD_BYTES=10*1024*1024;
export const MAX_JSON_BYTES=1024*1024;
export async function readBounded(request:Request,limit:number):Promise<Uint8Array<ArrayBuffer>>{
 const reader=request.body?.getReader();if(!reader)return new Uint8Array(0);
 const chunks:Uint8Array[]=[];let size=0;
 while(true){const next=await reader.read();if(next.done)break;size+=next.value.byteLength;if(size>limit){await reader.cancel();throw new HttpError(413,'Ukuran permintaan terlalu besar.');}chunks.push(next.value);}
 const result=new Uint8Array(size);let offset=0;for(const c of chunks){result.set(c,offset);offset+=c.byteLength;}return result;
}
export async function readJson(request:Request){if(!request.headers.get('content-type')?.includes('application/json'))throw new HttpError(415,'Gunakan application/json.');const data=new TextDecoder().decode(await readBounded(request,MAX_JSON_BYTES));try{return JSON.parse(data);}catch{throw new HttpError(400,'JSON tidak valid.');}}
