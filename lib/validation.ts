import { z } from 'zod';
export function safeUrl(value: string, allowLocal=false): boolean {
 if(!value) return true;
 if(allowLocal && /^\/(?:media\/[a-zA-Z0-9._-]+|images\/[a-zA-Z0-9._-]+)$/.test(value)) return true;
 try { const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password; }catch{return false;}
}
const text=(max=500)=>z.string().trim().max(max);
const url=text(2048).refine(v=>safeUrl(v),'Gunakan URL https yang valid.');
const media=text(2048).refine(v=>safeUrl(v,true),'URL media tidak valid.');
const status=z.enum(['draft','published']);
const order=z.number().int().min(0).max(9999);
export function parseStream(value: string):{provider:'youtube'|'spotify';embed:string;url:string}|null {
 if(!value)return null;
 try{
  const u=new URL(value);if(u.protocol!=='https:'||u.username||u.password)return null;
  const h=u.hostname.toLowerCase().replace(/^www\./,'');
  if(['youtube.com','m.youtube.com','youtu.be','youtube-nocookie.com'].includes(h)){
   const id=h==='youtu.be'?u.pathname.slice(1).split('/')[0]:u.pathname==='/watch'?u.searchParams.get('v'):u.pathname.match(/^\/(?:embed|shorts|live)\/([^/]+)\/?$/)?.[1];
   if(id&&/^[A-Za-z0-9_-]{11}$/.test(id))return {provider:'youtube',embed:`https://www.youtube-nocookie.com/embed/${id}`,url:`https://www.youtube.com/watch?v=${id}`};
  }
  if(h==='open.spotify.com'){
   const m=u.pathname.match(/^\/(?:intl-[a-z]{2}\/)?(?:embed\/)?(track|album|playlist|episode|show)\/([a-zA-Z0-9]{22})\/?$/);
   if(m)return {provider:'spotify',embed:`https://open.spotify.com/embed/${m[1]}/${m[2]}`,url:`https://open.spotify.com/${m[1]}/${m[2]}`};
  }
 }catch{}return null;
}
const social=(hosts:string[])=>url.refine(v=>!v||hosts.some(h=>{try{const a=new URL(v).hostname.toLowerCase();return a===h||a.endsWith('.'+h)}catch{return false}}),'Domain akun sosial tidak sesuai.');
export const settingsSchema=z.object({
 name:text(100).min(1),tagline:text(120),university:text(160),heroLabel:text(100),heroTitle:text(160).min(1),heroDescription:text(600),heroImage:media,heroImageAlt:text(300),heroImageCredit:text(200),heroImageCreditUrl:url,
 aboutTitle:text(160).min(1),aboutText:text(20000).min(1),contactTitle:text(160),contactIntro:text(600),contactName:text(160),whatsapp:text(25).refine(v=>!v||/^\+?[0-9\s()-]{8,25}$/.test(v),'Nomor WhatsApp tidak valid.'),email:text(200).refine(v=>!v||z.string().email().safeParse(v).success,'Email tidak valid.'),address:text(1000),mapUrl:url,
 instagram:social(['instagram.com']),youtube:social(['youtube.com','youtu.be']),spotify:social(['spotify.com']),tiktok:social(['tiktok.com'])
}).strict();
export const workSchema=z.object({
 slug:text(100).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/,'Slug hanya huruf kecil, angka, dan tanda hubung.'),kind:z.enum(['stage','poem','story','script','art','music']),title:text(180).min(1),excerpt:text(500),body:text(150000),author:text(160),date:text(10).refine(v=>!v||/^\d{4}-\d{2}-\d{2}$/.test(v),'Tanggal tidak valid.'),location:text(300),medium:text(200),cover:media,images:z.array(media).max(50),attachment:media,streamUrl:text(2048).refine(v=>!v||!!parseStream(v),'Gunakan tautan karya YouTube atau Spotify yang valid.'),status,featured:z.boolean(),isExample:z.boolean(),sortOrder:order
}).strict();
export const achievementSchema=z.object({title:text(180).min(1),organizer:text(250),year:text(4).refine(v=>!v||/^\d{4}$/.test(v),'Isi tahun 4 digit.'),level:text(100),description:text(10000),image:media,status,isExample:z.boolean(),sortOrder:order}).strict();
export const saveSettingsSchema=z.object({data:settingsSchema,version:z.number().int().positive()});
export const saveEntrySchema=z.object({data:z.unknown(),version:z.number().int().positive().optional()});
export function slugify(value:string){return value.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,100).replace(/-+$/,'');}
export function whatsappUrl(value:string){let d=value.replace(/\D/g,'');if(d.startsWith('0'))d='62'+d.slice(1);return d?`https://wa.me/${d}`:'';}
