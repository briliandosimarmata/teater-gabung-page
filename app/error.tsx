'use client';
export default function ErrorPage({reset}:{error:Error,reset:()=>void}){return <main className="section" id="main-content"><h1>Halaman belum dapat dimuat.</h1><p className="page-intro">Silakan coba lagi sebentar lagi.</p><button className="action" onClick={reset}>Coba lagi</button></main>;}
