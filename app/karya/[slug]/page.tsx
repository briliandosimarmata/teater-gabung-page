import {notFound} from 'next/navigation';
import {findWork,getSettings} from '@/lib/store';
import {WorkArticle} from '@/components/work-article';
import {SiteHeader} from '@/components/site-header';
import {SiteFooter} from '@/components/site-footer';
import {parseWorkFilter} from '@/lib/presentation';
export const dynamic='force-dynamic';
export async function generateMetadata({params}:{params:Promise<{slug:string}>}) {
  const w=await findWork((await params).slug);return {title:w?.title||'Karya tidak ditemukan',description:w?.excerpt};
}
export default async function WorkPage({params,searchParams}:{params:Promise<{slug:string}>,searchParams:Promise<{kategori?:string|string[]}>}) {
  const w=await findWork((await params).slug);if(!w)notFound();const {data:s}=await getSettings();
  const filter=parseWorkFilter((await searchParams).kategori);
  return <><SiteHeader settings={s}/><WorkArticle work={w} filter={filter}/><SiteFooter settings={s}/></>;
}
