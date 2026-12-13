'use client';
import {useEffect,useRef,useState} from 'react';
import {ArrowLeft,ArrowRight} from 'lucide-react';
import type {Work} from '@/lib/types';
import {filterWorks,galleryUrl,type WorkFilter} from '@/lib/presentation';
import {WorkCard} from './work-card';
import {WorkFilters} from './work-filters';
export function WorkSlider({works}:{works:Work[]}) {
  const [filter,setFilter]=useState<WorkFilter>('all');
  const [position,setPosition]=useState({first:1,start:true,end:false});
  const track=useRef<HTMLDivElement>(null);const filtered=filterWorks(works,filter);
  useEffect(()=>{
    const el=track.current;if(!el)return;el.scrollLeft=0;
    const update=()=>{
      const child=el.firstElementChild as HTMLElement|null;
      const step=child?child.getBoundingClientRect().width+parseFloat(getComputedStyle(el).gap||'0'):1;
      setPosition({first:filtered.length?Math.min(filtered.length,Math.round(el.scrollLeft/step)+1):0,start:el.scrollLeft<2,end:el.scrollLeft+el.clientWidth>=el.scrollWidth-2});
    };
    update();el.addEventListener('scroll',update,{passive:true});const resize=new ResizeObserver(update);resize.observe(el);
    return()=>{el.removeEventListener('scroll',update);resize.disconnect();};
  },[filter,filtered.length]);
  function move(direction:number) {
    const el=track.current;const child=el?.firstElementChild as HTMLElement|null;if(!el||!child)return;
    const step=child.getBoundingClientRect().width+parseFloat(getComputedStyle(el).gap||'0');
    el.scrollBy({left:direction*step,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
  }
  return <div className="work-slider"><div className="slider-toolbar"><WorkFilters value={filter} onChange={setFilter}/><span className="slider-hint">Geser untuk menjelajah <ArrowRight aria-hidden="true"/></span></div>
    <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">{filtered.length} karya pilihan ditampilkan.</p>
    <div ref={track} id="featured-works" className="slider-track" role="region" aria-label="Galeri karya, geser horizontal" tabIndex={0}>{filtered.map(w=><WorkCard key={w.id} work={w} filter={filter} slider/>)}</div>
    {!filtered.length&&<div className="empty-state"><p>Belum ada karya pilihan pada kategori ini.</p><a className="text-link" href={galleryUrl(filter)}>Lihat arsip kategori ini <ArrowRight aria-hidden="true"/></a></div>}
    <div className="slider-bottom"><div className="slider-controls"><button className="circle-button" aria-label="Karya sebelumnya" aria-controls="featured-works" disabled={position.start} onClick={()=>move(-1)}><ArrowLeft/></button><button className="circle-button" aria-label="Karya berikutnya" aria-controls="featured-works" disabled={position.end||!filtered.length} onClick={()=>move(1)}><ArrowRight/></button><span aria-label={`Karya ${position.first} dari ${filtered.length}`}>{String(position.first).padStart(2,'0')} <span className="muted">/ {String(filtered.length).padStart(2,'0')}</span></span></div><a className="text-link" href={galleryUrl(filter)}>Jelajahi seluruh karya <ArrowRight aria-hidden="true"/></a></div>
  </div>;
}
