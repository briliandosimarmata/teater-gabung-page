'use client';
import Image from 'next/image';
import {useState} from 'react';
import {ImageIcon} from 'lucide-react';
import type {Work} from '@/lib/types';
import {coverSource} from '@/lib/presentation';
const gridSizes='(max-width: 600px) calc(100vw - 56px), (max-width: 820px) 45vw, (max-width: 1439px) 30vw, 352px';
const sliderSizes='(max-width: 600px) 80vw, (max-width: 820px) 60vw, (max-width: 1439px) 43vw, 450px';
const detailSizes='(max-width: 600px) calc(100vw - 56px), (max-width: 820px) calc(100vw - 80px), (max-width: 1100px) calc(100vw - 112px), 940px';
function CoverImage({src,title,priority,sizes}:{src:string,title:string,priority:boolean,sizes:string}) {
  const [failed,setFailed]=useState(false);
  if(failed)return <div className="cover-placeholder" role="img" aria-label={'Sampul '+title+' belum dapat dimuat'}><ImageIcon aria-hidden="true"/><span>Sampul belum dapat dimuat</span></div>;
  const props={src,loading:priority?'eager' as const:'lazy' as const,fetchPriority:priority?'high' as const:'auto' as const,width:900,height:600,onError:()=>setFailed(true)};
  return src.startsWith('/images/')||src.startsWith('/media/')?<Image {...props} alt={title} sizes={sizes}/>:<img {...props} alt={title}/>;
}
export function WorkCover({work:w,priority=false,slider=false}:{work:Pick<Work,'cover'|'isExample'|'kind'|'title'>,priority?:boolean,slider?:boolean}) {
  const src=coverSource(w);
  return <div className={'work-cover work-cover-'+w.kind}>
    {src?<CoverImage key={src} src={src} title={w.title} priority={priority} sizes={priority?detailSizes:slider?sliderSizes:gridSizes}/>
      :<div className="cover-placeholder"><ImageIcon aria-hidden="true"/><span>Sampul belum ditambahkan</span></div>}
  </div>;
}
