import {z,ZodError} from 'zod';
import {database} from '@/lib/database';
import {config} from '@/lib/config';
import {checkOrigin,HttpError,readJson,readBounded} from '@/lib/security';
import {login,loginName,sessionToken,revokeSession,cookieHeader,clientIP} from '@/lib/sessions';
export const dynamic='force-dynamic';
export const runtime='nodejs';
export async function POST(request:Request,{params}:{params:Promise<{action:string}>}){
 try{
  const c=config();checkOrigin(request,c.origin);
  const {action}=await params;let token='';
  if(action==='login'){
   const body=z.object({login:loginName,password:z.string().min(1).max(256)}).strict().parse(await readJson(request));
   token=(await login(database(),body.login,body.password,clientIP(request.headers,c.proxy),sessionToken(request.headers,c.secure))).token;
  }else if(action==='logout'){
   await readBounded(request,1024);await revokeSession(database(),sessionToken(request.headers,c.secure));
  }else throw new HttpError(404,'Endpoint tidak ditemukan.');
  return Response.json({ok:true},{headers:{'Cache-Control':'no-store','Set-Cookie':cookieHeader(token,c.secure,action==='logout'?0:undefined)}});
 }catch(e){
  const status=e instanceof HttpError?e.status:e instanceof ZodError?400:500;
  if(status===500)console.error('Authentication request failed');
  return Response.json({error:e instanceof HttpError?e.message:status===400?'Isian login tidak valid.':'Login belum dapat diproses.'},{status,headers:{'Cache-Control':'no-store',...(status===429?{'Retry-After':String(e instanceof HttpError?e.retryAfter??900:900)}:{})}});
 }
}
