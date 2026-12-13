'use client';
import Link from 'next/link';
import {useState,type FormEvent} from 'react';
export function AdminLogin(){
 const [error,setError]=useState('');const [busy,setBusy]=useState(false);
 async function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();setError('');setBusy(true);const form=new FormData(e.currentTarget);
  try{const r=await fetch('/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({login:form.get('login'),password:form.get('password')})});const data=await r.json();if(!r.ok)throw new Error(data.error);window.location.assign('/admin');}catch(e){setError((e as Error).message);setBusy(false);}
 }
 return <main className="section access-page" id="main-content"><div className="eyebrow">Studio Konten</div><h1>Admin Teater Gabung</h1><form className="edit-box" onSubmit={submit}><label className="cms-field"><span>Email atau username</span><input name="login" autoComplete="username" required maxLength={200}/></label><label className="cms-field"><span>Password</span><input name="password" type="password" autoComplete="current-password" required maxLength={256}/></label>{error&&<p className="form-error" role="alert">{error}</p>}<button className="action" disabled={busy}>{busy?'Memeriksa…':'Masuk'}</button></form><Link className="text-link" href="/">Kembali ke website</Link></main>;
}
