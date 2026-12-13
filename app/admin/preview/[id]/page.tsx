import {notFound,redirect} from 'next/navigation';import {requireAdmin} from '@/lib/auth';import {listEntries,getSettings} from '@/lib/store';import type {Work} from '@/lib/types';import {SiteHeader} from '@/components/site-header';import {WorkArticle} from '@/components/work-article';
export const dynamic='force-dynamic';export const metadata={title:'Pratinjau karya',robots:{index:false,follow:false}};
export default async function Preview({params}:{params:Promise<{id:string}>}){
 try{await requireAdmin();}catch{redirect('/admin/login');}
 const {id}=await params;const w=(await listEntries('works')).find(w=>w.id===id) as Work|undefined;if(!w)notFound();const {data:s}=await getSettings();return <><div className="draft-banner"><span>Pratinjau konten tersimpan · {w.status==='draft'?'Draf, belum tampil publik':'Sudah diterbitkan'}</span><a href="/admin">Kembali ke admin</a></div><SiteHeader settings={s}/><WorkArticle work={w}/></>;
}
