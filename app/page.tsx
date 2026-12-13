import {ArrowRight} from 'lucide-react';
import {publicContent} from '@/lib/store';
import {SiteHeader} from '@/components/site-header';
import {SiteFooter} from '@/components/site-footer';
import {WorkSlider} from '@/components/work-slider';
import {AchievementList} from '@/components/achievement-list';
import {ArtDisciplines} from '@/components/art-disciplines';
export const dynamic='force-dynamic';
export default async function Home() {
  const {settings:s,works,achievements}=await publicContent();const featured=works.filter(w=>w.featured);
  return <><SiteHeader settings={s}/><main id="main-content">
    <section className="hero">
      {s.heroImage&&<img className="hero-background" src={s.heroImage} alt={s.heroImageAlt} fetchPriority="high" width={1600} height={1000}/>}
      <div className="container hero-inner"><div className="hero-copy"><div className="eyebrow">{s.heroLabel}</div><h1>{s.heroTitle}</h1><p>{s.heroDescription}</p><div className="hero-actions"><a className="action" href="/galeri">Jelajahi karya <ArrowRight/></a><a className="action hero-secondary" href="#tentang">Kenali kami</a></div></div>
        {s.heroImage&&s.heroImageCredit&&<p className="hero-credit">{s.heroImageCreditUrl?<a href={s.heroImageCreditUrl} target="_blank" rel="noopener noreferrer">{s.heroImageCredit}</a>:s.heroImageCredit}</p>}
      </div>
    </section>
    <section className="section about container" id="tentang"><div className="about-heading"><div className="eyebrow">Tentang kami</div><h2>{s.aboutTitle}</h2><p className="about-signature">{s.tagline}</p></div><div className="about-copy">{s.aboutText.split(/\n\s*\n/).map((p,i)=><p key={i} className="preserve-lines">{p}</p>)}</div><ArtDisciplines/></section>
    <section className="gallery-section section"><div className="container"><div className="section-head"><div><div className="eyebrow">Ruang karya</div><h2>Galeri & karya</h2></div><p>Dari panggung ke halaman tulisan,<br/>dari kanvas hingga bunyi.</p></div><WorkSlider works={featured.length?featured:works}/></div></section>
    <section className="section achievements container"><div className="section-head"><div><div className="eyebrow">Apresiasi</div><h2>Prestasi & pencapaian</h2></div><a className="text-link" href="/prestasi">Lihat semua prestasi <ArrowRight/></a></div><AchievementList items={achievements.slice(0,3)}/></section>
  </main><SiteFooter settings={s}/></>;
}
