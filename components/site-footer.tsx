import {Camera,Play,Headphones,Music2,ArrowUpRight,Mail} from 'lucide-react';
import {whatsappUrl} from '@/lib/validation';
import type {Settings} from '@/lib/types';
import {SymbolIcon} from './symbol-icon';
export function SiteFooter({settings:s}:{settings:Settings}) {
  const links=[{label:'Instagram',href:s.instagram,icon:Camera},{label:'YouTube',href:s.youtube,icon:Play},{label:'Spotify',href:s.spotify,icon:Headphones},{label:'TikTok',href:s.tiktok,icon:Music2}].filter(x=>x.href);
  return <div className="site-bottom"><section className="contact container" id="kontak">
    <div className="contact-intro"><div className="eyebrow">Kontak</div><h2>{s.contactTitle}</h2><p>{s.contactIntro}</p></div>
    <div className="contact-detail">
      <div className="contact-column"><div className="contact-row"><SymbolIcon name="user"/><div><h3>{s.contactName||'Narahubung'}</h3>
        {s.whatsapp?<a href={whatsappUrl(s.whatsapp)} target="_blank" rel="noopener noreferrer" className="contact-link">WhatsApp <ArrowUpRight/></a>:<p>Nomor kontak segera diperbarui.</p>}
        {s.email&&<a className="contact-link" href={'mailto:'+s.email}><Mail/>{s.email}</a>}
      </div></div></div>
      <div className="contact-column"><div className="contact-row"><SymbolIcon name="location"/><div><h3>Temukan kami</h3><p className="preserve-lines">{s.address}</p>
        {s.mapUrl&&<a className="contact-link" href={s.mapUrl} target="_blank" rel="noopener noreferrer">Buka peta <ArrowUpRight/></a>}
      </div></div>
      <div className="contact-row contact-social"><SymbolIcon name="community"/><div className="socials">{links.length?links.map(({label,href,icon:Icon})=><a key={label} href={href} target="_blank" rel="noopener noreferrer"><Icon aria-hidden="true"/>{label}</a>):<p>Akun media sosial segera diperbarui.</p>}</div></div></div>
    </div>
  </section><footer className="footer container"><span>© {new Date().getFullYear()} {s.name} · {s.tagline}.</span></footer></div>;
}
