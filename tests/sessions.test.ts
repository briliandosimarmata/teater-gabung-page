import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {openDatabase,migrate} from '../lib/database.ts';
import {createAdmin,resetPassword,login,readSession,hashToken,revokeSession,cookieHeader,clientIP} from '../lib/sessions.ts';
test('password hash, sesi nyata, rotasi, kedaluwarsa, logout, reset dan rate limit',async()=>{
 const db=openDatabase(':memory:');migrate(db);const password=randomBytes(24).toString('base64url');
 try{
 await createAdmin(db,'admin@example.test',password);
 const row=db.prepare('SELECT password_hash FROM admins').get() as {password_hash:string};assert.match(row.password_hash,/^scrypt\$/);assert.ok(!row.password_hash.includes(password));
 await assert.rejects(()=>login(db,'admin@example.test','salah','127.0.0.1'));
 const first=await login(db,'ADMIN@example.test',password,'127.0.0.1');assert.ok(readSession(db,first.token));
 const stored=db.prepare('SELECT token_hash FROM sessions').get() as {token_hash:string};assert.equal(stored.token_hash,hashToken(first.token));assert.notEqual(stored.token_hash,first.token);
 const second=await login(db,'admin@example.test',password,'127.0.0.1',first.token);assert.equal(readSession(db,first.token),null);assert.ok(readSession(db,second.token));assert.equal(readSession(db,second.token,Date.now()+9*60*60*1000),null);
 revokeSession(db,second.token);assert.equal(readSession(db,second.token),null);
 const third=await login(db,'admin@example.test',password,'127.0.0.1');await resetPassword(db,'admin@example.test',randomBytes(24).toString('hex'));assert.equal(readSession(db,third.token),null);
 for(let i=0;i<10;i++)await assert.rejects(()=>login(db,'missing','salah','192.0.2.1'));
 await assert.rejects(()=>login(db,'missing','salah','192.0.2.1'),(e:{status?:number})=>e.status===429);
 assert.match(cookieHeader('test',true),/__Host-teater_session=.*HttpOnly; SameSite=Strict.*Secure/);assert.match(cookieHeader('',true,0),/Max-Age=0/);
 assert.equal(clientIP(new Headers({'x-forwarded-for':'1.2.3.4','x-real-ip':'1.2.3.4'}),'none'),'direct-local');assert.throws(()=>clientIP(new Headers({'x-real-ip':'malformed'}),'nginx'));
 }finally{db.close();}
});
