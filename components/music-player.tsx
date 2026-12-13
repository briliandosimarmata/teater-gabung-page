'use client';
import {useState} from 'react';
import {Play,ExternalLink} from 'lucide-react';
import {parseStream} from '@/lib/validation';
export function MusicPlayer({url,title,cover}:{url:string,title:string,cover?:string}) {
  const [loaded,setLoaded]=useState(false);const stream=parseStream(url);
  return <div className="music-player">{loaded&&stream?
    <iframe className={stream.provider==='youtube'?'youtube-player':'spotify-player'} src={stream.embed} title={title} allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" allowFullScreen loading="lazy"/>:
    <div className="media-stage">
      {cover&&<img src={cover} alt="" width={900} height={600}/>}
      {stream?<button className="media-load" onClick={()=>setLoaded(true)}><span className="media-play"><Play aria-hidden="true"/></span><span>Muat pemutar {stream.provider==='youtube'?'YouTube':'Spotify'}</span></button>:
        <div className="media-unavailable"><span className="media-play" aria-hidden="true"><Play/></span><p>Tautan karya musik belum ditambahkan.</p></div>}
    </div>}
    {stream&&<a className="text-link" href={stream.url} target="_blank" rel="noopener noreferrer">Buka di {stream.provider==='youtube'?'YouTube':'Spotify'}<ExternalLink/></a>}
  </div>;
}
