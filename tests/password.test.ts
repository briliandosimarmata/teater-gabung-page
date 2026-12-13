import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {hashPassword,verifyPassword,cookieHeader,clientIP,sessionToken} from '../lib/sessions.ts';
import {config} from '../lib/config.ts';
test('scrypt memakai salt acak, memverifikasi password dan menolak hash tidak valid',async()=>{
 const password=randomBytes(24).toString('base64url');const a=await hashPassword(password);const b=await hashPassword(password);
 assert.notEqual(a,b);assert.equal(await verifyPassword(password,a),true);assert.equal(await verifyPassword('wrong',a),false);assert.equal(await verifyPassword(password,'invalid'),false);
 await assert.rejects(()=>hashPassword('short'));
});
test('cookie aman dan topologi IP eksplisit',()=>{
 assert.match(cookieHeader('token',true),/__Host-teater_session=.*HttpOnly; SameSite=Strict.*Secure/);
 assert.match(cookieHeader('',true,0),/Max-Age=0/);assert.doesNotMatch(cookieHeader('token',false),/; Secure/);
 assert.equal(sessionToken(new Headers({cookie:'other=x; __Host-teater_session=token'}),true),'token');
 assert.equal(clientIP(new Headers({'x-real-ip':'1.2.3.4','x-forwarded-for':'1.2.3.4'}),'none'),'direct-local');
 assert.equal(clientIP(new Headers({'x-real-ip':'192.0.2.1','x-forwarded-for':'1.2.3.4'}),'nginx'),'192.0.2.1');assert.throws(()=>clientIP(new Headers(),'nginx'));
});
test('origin konfigurasi tidak berasal dari Host; HTTP hanya loopback eksplisit',()=>{
 const old={...process.env};try{
 process.env.SITE_URL='http://example.test';process.env.ALLOW_HTTP_LOCAL='true';assert.throws(config);
 process.env.SITE_URL='http://localhost:3100';assert.equal(config().secure,false);process.env.ALLOW_HTTP_LOCAL='false';assert.throws(config);
 process.env.SITE_URL='https://staging.example.test/path';assert.throws(config);
 process.env.SITE_URL='https://staging.example.test';assert.equal(config().secure,true);
 }finally{process.env=old;}
});
test('hashing dibatasi agar login paralel tidak membuat antrean memori tanpa batas',async()=>{
 const results=await Promise.allSettled([hashPassword(randomBytes(24).toString('hex')),hashPassword(randomBytes(24).toString('hex')),hashPassword(randomBytes(24).toString('hex'))]);
 assert.equal(results.filter(r=>r.status==='fulfilled').length,2);const rejected=results.find(r=>r.status==='rejected');assert.ok(rejected&&rejected.status==='rejected'&&rejected.reason.status===429);
});
