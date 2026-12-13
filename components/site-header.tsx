'use client';
import Link from 'next/link';
import {useRef,useState} from 'react';
import {usePathname} from 'next/navigation';
import {Menu,X} from 'lucide-react';
import type {Settings} from '@/lib/types';
export function SiteHeader({settings:s}:{settings:Settings}) {
  const [open,setOpen]=useState(false);const path=usePathname();const menuButton=useRef<HTMLButtonElement>(null);
  return <header className="site-header" onKeyDown={e=>{if(e.key==='Escape'&&open){e.preventDefault();setOpen(false);menuButton.current?.focus();}}}><div className="container nav-inner">
    <Link href="/" className="brand" aria-label={s.name+' — Beranda'}><img src="/images/logo.png" alt="" width={52} height={52}/><span>{s.name.toUpperCase()}<small>{s.tagline}</small></span></Link>
    <button ref={menuButton} className="menu-btn" aria-label={open?'Tutup menu':'Buka menu'} aria-expanded={open} aria-controls="site-navigation" onClick={()=>setOpen(!open)}>{open?<X/>:<Menu/>}</button>
    <nav id="site-navigation" className={'nav-links'+(open?' open':'')} aria-label="Navigasi utama">
      {[['/','Beranda'],['/#tentang','Tentang kami'],['/prestasi','Prestasi'],['/galeri','Galeri & karya']].map(([href,label])=><a key={href} href={href} aria-current={path===href?'page':undefined} onClick={()=>setOpen(false)}>{label}</a>)}
      <Link className="nav-contact" href="/#kontak" onClick={()=>setOpen(false)}>Hubungi kami</Link>
    </nav>
  </div></header>;
}
