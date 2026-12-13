import {createHash,randomBytes,randomUUID,scrypt as scryptCallback,timingSafeEqual} from 'node:crypto';
import {isIP} from 'node:net';
import {z} from 'zod';
import type {Sqlite} from './database.ts';
import {HttpError} from './security.ts';
let activeHashes=0;
const scrypt=async(password:string,salt:Buffer,length:number,opts:typeof options)=>{
 if(activeHashes>=2)throw new HttpError(429,'Layanan masuk sedang sibuk. Coba sebentar lagi.',2);
 activeHashes++;try{return await new Promise<Buffer>((resolve,reject)=>scryptCallback(password,salt,length,opts,(error,key)=>error?reject(error):resolve(key)));}finally{activeHashes--;}
};
const options={N:32768,r:8,p:3,maxmem:64*1024*1024};
export const SESSION_SECONDS=8*60*60;
export const loginName=z.string().trim().toLowerCase().min(3).max(200).regex(/^[a-z0-9@._+\-]+$/);
export const passwordSchema=z.string().min(12,'Password minimal 12 karakter.').max(256);
export const hashToken=(token:string)=>createHash('sha256').update(token).digest('hex');
export async function hashPassword(password:string){passwordSchema.parse(password);const salt=randomBytes(16);const hash=await scrypt(password,salt,64,options) as Buffer;return `scrypt$32768$8$3$${salt.toString('hex')}$${hash.toString('hex')}`;}
export async function verifyPassword(password:string,encoded:string){
 const [algorithm,n,r,p,salt,expected]=encoded.split('$');
 if(algorithm!=='scrypt'||n!=='32768'||r!=='8'||p!=='3'||!/^[a-f0-9]{32}$/.test(salt??'')||!/^[a-f0-9]{128}$/.test(expected??''))return false;
 const hash=await scrypt(password,Buffer.from(salt,'hex'),64,options) as Buffer;
 return timingSafeEqual(hash,Buffer.from(expected,'hex'));
}
export async function createAdmin(db:Sqlite,login:string,password:string){const hash=await hashPassword(password);db.prepare('INSERT INTO admins (id,login,password_hash,created_at) VALUES (?,?,?,?)').run(randomUUID(),loginName.parse(login),hash,new Date().toISOString());}
export async function resetPassword(db:Sqlite,login:string,password:string){
 const hash=await hashPassword(password);db.transaction(()=>{
  const user=db.prepare('SELECT id FROM admins WHERE login=?').get(loginName.parse(login)) as {id:string}|undefined;
  if(!user)throw new Error('Admin tidak ditemukan.');
  db.prepare('UPDATE admins SET password_hash=? WHERE id=?').run(hash,user.id);
  db.prepare('DELETE FROM sessions WHERE admin_id=?').run(user.id);
 }).immediate();
}
export function sessionCookieName(secure:boolean){return secure?'__Host-teater_session':'teater_session';}
export function sessionToken(headers:Headers,secure:boolean){const name=sessionCookieName(secure);const parts=(headers.get('cookie')||'').split(';').map(s=>s.trim());return parts.find(s=>s.startsWith(name+'='))?.slice(name.length+1)||'';}
export function readSession(db:Sqlite,token:string,now=Date.now()){
 if(!/^[A-Za-z0-9_-]{43}$/.test(token))return null;
 return db.prepare('SELECT a.id,a.login FROM sessions s JOIN admins a ON a.id=s.admin_id WHERE s.token_hash=? AND s.expires_at>?').get(hashToken(token),now) as {id:string,login:string}|undefined??null;
}
export function revokeSession(db:Sqlite,token:string){db.prepare('DELETE FROM sessions WHERE token_hash=?').run(hashToken(token));}
export function clientIP(headers:Headers,proxy:string){
 if(proxy==='none')return 'direct-local'; // No untrusted request header can change the local bucket.
 const value=headers.get('x-real-ip')||'';
 if(!isIP(value))throw new HttpError(400,'Header proxy tidak valid.');
 return value;
}
function reserveAttempt(db:Sqlite,keys:string[],now:number){
 db.transaction(()=>{
  db.prepare('DELETE FROM login_limits WHERE reset_at<=?').run(now);
  db.prepare('DELETE FROM sessions WHERE expires_at<=?').run(now);
  const total=db.prepare('SELECT count(*) AS n FROM login_limits').get() as {n:number};
  if(total.n>=20000)throw new HttpError(429,'Terlalu banyak percobaan. Coba lagi nanti.');
  for(const key of keys){const row=db.prepare('SELECT attempts FROM login_limits WHERE key=?').get(key) as {attempts:number}|undefined;if(row&&row.attempts>=10)throw new HttpError(429,'Terlalu banyak percobaan. Coba lagi setelah 15 menit.');}
  for(const key of keys)db.prepare('INSERT INTO login_limits (key,attempts,reset_at) VALUES (?,1,?) ON CONFLICT(key) DO UPDATE SET attempts=attempts+1').run(key,now+15*60*1000);
 }).immediate();
}
// A valid dummy hash makes nonexistent accounts incur the same password work.
const dummy='scrypt$32768$8$3$00000000000000000000000000000000$'+'00'.repeat(64);
export async function login(db:Sqlite,identifier:string,password:string,ip:string,previous='',now=Date.now()){
 const name=loginName.parse(identifier);
 const keys=['ip:'+hashToken(ip),'account:'+hashToken(name)];reserveAttempt(db,keys,now);
 const user=db.prepare('SELECT id,login,password_hash FROM admins WHERE login=?').get(name) as {id:string,login:string,password_hash:string}|undefined;
 const valid=await verifyPassword(password,user?.password_hash||dummy);
 if(!user||!valid)throw new HttpError(401,'Login atau password tidak sesuai.');
 const token=randomBytes(32).toString('base64url');
 db.transaction(()=>{
  // Reset while hashing must never create a new session for an obsolete password.
  const current=db.prepare('SELECT password_hash FROM admins WHERE id=?').get(user.id) as {password_hash:string}|undefined;
  if(current?.password_hash!==user.password_hash)throw new HttpError(401,'Password telah diubah. Silakan masuk kembali.');
  if(previous)revokeSession(db,previous);
  db.prepare('INSERT INTO sessions VALUES (?,?,?,?)').run(hashToken(token),user.id,now+SESSION_SECONDS*1000,now);
  // Preserve IP limit on success; prevent an account being used to reset IP limits.
  db.prepare('DELETE FROM login_limits WHERE key=?').run(keys[1]);
 }).immediate();
 return {token,user:{id:user.id,name:user.login,email:user.login.includes('@')?user.login:''}};
}
export function cookieHeader(token:string,secure:boolean,seconds=SESSION_SECONDS){return `${sessionCookieName(secure)}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${seconds}${secure?'; Secure':''}`;}
