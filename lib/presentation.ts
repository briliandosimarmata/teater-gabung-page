import type {Work, WorkKind} from './types';
export const workFilters = [{id:'all',label:'Semua'},{id:'stage',label:'Pementasan'},{id:'writing',label:'Sastra'},{id:'art',label:'Lukisan'},{id:'music',label:'Musik'}] as const;
export type WorkFilter = typeof workFilters[number]['id'];
export function parseWorkFilter(value:unknown):WorkFilter {
  return workFilters.find(f=>f.id===value)?.id??'all';
}
export function galleryUrl(filter:WorkFilter='all',slug?:string) {
  return '/galeri'+(filter==='all'?'':'?kategori='+filter)+(slug?'#karya-'+encodeURIComponent(slug):'');
}
export function workUrl(slug:string,filter:WorkFilter='all') {
  return '/karya/'+encodeURIComponent(slug)+(filter==='all'?'':'?kategori='+filter);
}
export function filterWorks(works:Work[],filter:WorkFilter) {
  return works.filter(w=>filter==='all'||(filter==='writing'?['story','poem','script'].includes(w.kind):w.kind===filter));
}
const exampleCovers:Record<WorkKind,string>={story:'/images/cover-story.png',poem:'/images/cover-poem.png',script:'/images/cover-script.png',art:'/images/cover-art.svg',music:'/images/cover-music.svg',stage:'/images/theatre-reference.jpg'};
export function coverSource(work:Pick<Work,'cover'|'isExample'|'kind'>) { return work.cover||(work.isExample?exampleCovers[work.kind]:''); }
export function cardExcerpt(work:Work) {
  // Use existing opening text for the sample cards, without inventing new copy.
  const paragraphs=work.body.split(/\n\s*\n/).filter(p=>p.trim()&&!p.trim().startsWith('—'));
  const first=paragraphs[0]?.replace(/\s+/g,' ').trim()||'';
  const sample=paragraphs.join(' ').replace(/\s+/g,' ').trim();
  return work.isExample?sample||work.excerpt:work.excerpt||first;
}
export function authorName(work:Work) {
  if(work.author.trim())return work.author.trim();
  if(!work.isExample)return '';
  return work.kind==='art'?'[Nama seniman]':['stage','music'].includes(work.kind)?'[Nama kreator]':'[Nama pengarang]';
}
