'use client';
import {useEffect} from 'react';
import {useSearchParams} from 'next/navigation';
import type {Work} from '@/lib/types';
import {filterWorks,parseWorkFilter,galleryUrl,type WorkFilter} from '@/lib/presentation';
import {WorkFilters} from './work-filters';
import {WorkCard} from './work-card';
export function WorkGrid({works}:{works:Work[]}) {
  const params=useSearchParams();const categories=params.getAll('kategori');const filter=parseWorkFilter(categories.length===1?categories[0]:undefined);const filtered=filterWorks(works,filter);
  function setFilter(next:WorkFilter){window.history.pushState(null,'',galleryUrl(next));}
  useEffect(()=>{
    // The server renders the filtered cards too, so direct links retain their anchor.
    let id:string;try{id=decodeURIComponent(window.location.hash.slice(1));}catch{return;}
    if(!id.startsWith('karya-'))return;
    document.getElementById(id)?.focus({preventScroll:true});
  },[filter]);
  return <><WorkFilters value={filter} onChange={setFilter}/><p className="filter-results" role="status" aria-live="polite" aria-atomic="true">{filtered.length} karya ditampilkan.</p><div className="works-grid">{filtered.map(w=><WorkCard key={w.id} work={w} filter={filter}/>)}</div>{!filtered.length&&<div className="empty-state"><p>Belum ada karya pada kategori ini.</p>{filter!=='all'&&<button className="text-link" onClick={()=>setFilter('all')}>Tampilkan semua karya</button>}</div>}</>;
}
