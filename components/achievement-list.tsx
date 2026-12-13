import type {Achievement} from '@/lib/types';
import {SymbolIcon} from './symbol-icon';
export function AchievementList({items,detail=false}:{items:Achievement[],detail?:boolean}) {
  if(!items.length)return <p className="empty-state">Arsip prestasi sedang dilengkapi.</p>;
  return <div className={'award-list '+(detail?'award-list-detail':'award-list-featured')}>{items.map((a,i)=><article className="award" key={a.id}>
    <div className="award-symbol"><SymbolIcon name={i%2===0?'trophy':'award'}/>{a.year&&<span>{a.year}</span>}</div>
    <div className="award-copy"><h3>{a.title}</h3><p>{[a.organizer,a.level].filter(Boolean).join(' · ')}</p>
      {detail&&a.description&&<p className="preserve-lines">{a.description}</p>}
      {detail&&a.image&&<a href={a.image} target="_blank" rel="noopener noreferrer"><img className="award-image" src={a.image} alt={'Dokumentasi '+a.title} loading="lazy"/></a>}
      {a.isExample&&<span className="award-tag">Contoh konten</span>}
    </div>
  </article>)}</div>;
}
