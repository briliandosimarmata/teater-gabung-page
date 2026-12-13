import {Download,ArrowLeft,MapPin} from 'lucide-react';
import Link from 'next/link';
import {kindLabels,type Work} from '@/lib/types';
import {authorName,coverSource,galleryUrl,type WorkFilter} from '@/lib/presentation';
import {Album} from './album';
import {MusicPlayer} from './music-player';
import {WorkCover} from './work-cover';
export function WorkArticle({work:w,filter='all'}:{work:Work,filter?:WorkFilter}) {
  const cover=coverSource(w);const photos=w.images.length?w.images:cover?[cover]:[];
  const author=authorName(w);const date=w.date?new Date(w.date+'T00:00:00+07:00').toLocaleDateString('id-ID',{day:'numeric',month:'long',year:'numeric'}):'';
  return <main className={'work-detail detail-'+w.kind} id="main-content">
    <div className="container"><Link className="text-link reading-back" href={galleryUrl(filter,w.slug)}><ArrowLeft aria-hidden="true"/>Kembali ke galeri</Link></div>
    <header className="reading-header"><div className="eyebrow">{kindLabels[w.kind]}</div><h1>{w.title}</h1>
      {author&&<p className="reading-byline">Oleh {author}</p>}{date&&<p className="reading-date">{date}</p>}
      {w.isExample&&<p className="reading-example">{w.excerpt||'Contoh konten'}</p>}
      {(w.location||w.medium)&&<p className="reading-metadata">{w.location&&<span><MapPin aria-hidden="true"/>{w.location}</span>}{w.medium&&<span>{w.medium}</span>}</p>}
    </header>
    <div className="reading-visual container">{w.kind==='music'?<MusicPlayer url={w.streamUrl} title={w.title} cover={cover}/>:w.kind==='stage'||w.kind==='art'?<Album images={photos} title={w.title}/>:cover?<WorkCover work={{kind:w.kind,title:w.title,cover:w.cover,isExample:w.isExample}} priority/>:null}
      {w.isExample&&cover&&w.kind!=='music'&&<p className="image-caption">{w.kind==='stage'?'Foto ilustrasi · York College of Pennsylvania. Bukan dokumentasi Teater Gabung.':'Ilustrasi contoh untuk tampilan karya.'}</p>}
    </div>
    <div className="reading-column">
      <div className={'reading-body '+(w.kind==='poem'?'poem-text':w.kind==='script'?'script-text':w.kind==='story'?'story-text':'')}>
        {w.body.split(/\n\s*\n/).map((p,i)=><p key={i} className={w.kind==='script'?/^BABAK\b/i.test(p)?'script-act':!p.trim().startsWith('—')?'script-direction':undefined:undefined}>{p}</p>)}
      </div>
      {w.attachment&&<a className="action outline attachment-link" href={w.attachment} target="_blank" rel="noopener noreferrer"><Download/>Unduh lampiran</a>}
      <div className="reading-end"><Link className="text-link" href={galleryUrl(filter,w.slug)}><ArrowLeft aria-hidden="true"/>Kembali ke galeri</Link></div>
    </div>
    {w.isExample&&<p className="sample-notice container">Contoh konten untuk memperlihatkan tampilan website. Belum merupakan arsip resmi Teater Gabung.</p>}
  </main>;
}
