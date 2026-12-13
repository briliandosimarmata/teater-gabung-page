'use client';
import {useId,useRef,useState} from 'react';
import {X,ChevronLeft,ChevronRight,Maximize2} from 'lucide-react';
export function Album({images,title}:{images:string[],title:string}){
 const ref=useRef<HTMLDialogElement>(null);const [index,setIndex]=useState(0);const titleId=useId();
 if(!images.length)return null;
 const step=(n:number)=>setIndex(i=>(i+n+images.length)%images.length);
 return <><div className="album-grid">{images.map((url,i)=><button key={url+'-'+i} onClick={()=>{setIndex(i);ref.current?.showModal();}} aria-label={`Perbesar foto ${i+1}: ${title}`}><img src={url} alt={`${title} — foto ${i+1}`} loading="lazy"/><Maximize2 aria-hidden/></button>)}</div><dialog ref={ref} className="lightbox" aria-labelledby={titleId} onClick={e=>{if(e.target===e.currentTarget)ref.current?.close();}} onKeyDown={e=>{if(e.key==='ArrowLeft'){e.preventDefault();step(-1);}if(e.key==='ArrowRight'){e.preventDefault();step(1);}}}><div className="lightbox-head"><span><span id={titleId}>{title}</span> · <span role="status" aria-live="polite" aria-atomic="true">Foto {index+1} dari {images.length}</span></span><button className="icon-button" onClick={()=>ref.current?.close()} aria-label="Tutup foto"><X/></button></div><img className="lightbox-image" src={images[index]} alt={`${title} — foto ${index+1}`}/>{images.length>1&&<div className="lightbox-nav"><button className="action outline" onClick={()=>step(-1)}><ChevronLeft/>Sebelumnya</button><button className="action outline" onClick={()=>step(1)}>Berikutnya<ChevronRight/></button></div>}</dialog></>;
}
