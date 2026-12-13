import {ArrowRight} from 'lucide-react';
import Link from 'next/link';
import {kindLabels,type Work} from '@/lib/types';
import {authorName,cardExcerpt,workUrl,type WorkFilter} from '@/lib/presentation';
import {WorkCover} from './work-cover';
export function WorkCard({work:w,filter='all',slider=false}:{work:Work,filter?:WorkFilter,slider?:boolean}) {
  const author=authorName(w);const href=workUrl(w.slug,filter);
  return <article className="work-card" id={'karya-'+w.slug} tabIndex={-1}>
    <Link className="work-image-link" href={href} aria-label={'Buka '+w.title}><WorkCover work={w} slider={slider}/></Link>
    <div className="card-kicker"><span>{kindLabels[w.kind]}</span></div>
    <h3><Link href={href}>{w.title}</Link></h3><p className="card-excerpt">{cardExcerpt(w)}</p>
    {author&&<p className="card-author">Oleh {author}</p>}
    {w.isExample&&<span className="sample-label">Contoh konten</span>}
    <Link className="work-open" href={href}>{w.kind==='stage'?'Lihat album':w.kind==='music'?'Lihat musik':'Buka karya'}<ArrowRight aria-hidden="true"/></Link>
  </article>;
}
