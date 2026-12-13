import {publicContent} from '@/lib/store';
import {SiteHeader} from '@/components/site-header';import {SiteFooter} from '@/components/site-footer';import {WorkGrid} from '@/components/work-grid';
export const dynamic='force-dynamic';export const metadata={title:'Galeri & Karya'};
export default async function Gallery(){const d=await publicContent();return <><SiteHeader settings={d.settings}/><main className="section container archive-page" id="main-content"><div className="eyebrow">Ruang Karya</div><h1>Galeri & karya</h1><p className="page-intro">Arsip pementasan, tulisan, lukisan, dan musik. Temukan cerita yang ingin kamu jelajahi.</p><WorkGrid works={d.works}/></main><SiteFooter settings={d.settings}/></>;}
