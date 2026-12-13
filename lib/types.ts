export type WorkKind = 'stage' | 'poem' | 'story' | 'script' | 'art' | 'music';
export type Status = 'draft' | 'published';
export type Collection = 'works' | 'achievements';
export type Work = {
  id: string; slug: string; kind: WorkKind; title: string; excerpt: string;
  body: string; author: string; date: string; location: string; medium: string;
  cover: string; images: string[]; attachment: string; streamUrl: string;
  status: Status; featured: boolean; isExample: boolean; sortOrder: number;
  version: number; updatedAt: string;
};
export type Achievement = {
  id: string; title: string; organizer: string; year: string; level: string;
  description: string; image: string; status: Status; isExample: boolean;
  sortOrder: number; version: number; updatedAt: string;
};
export type Settings = {
  name: string; tagline: string; university: string;
  heroLabel: string; heroTitle: string; heroDescription: string; heroImage: string;
  heroImageAlt: string; heroImageCredit: string; heroImageCreditUrl: string;
  aboutTitle: string; aboutText: string; contactTitle: string; contactIntro: string;
  contactName: string; whatsapp: string; email: string; address: string; mapUrl: string;
  instagram: string; youtube: string; spotify: string; tiktok: string;
};
export type SettingsDoc = { data: Settings; version: number; updatedAt: string };
export type MediaItem = { id: string; name: string; mime: string; size: number; createdAt: string; url: string };
export type PublicContent = { settings: Settings; works: Work[]; achievements: Achievement[] };
export const kindLabels: Record<WorkKind,string> = { stage:'Pementasan', poem:'Puisi', story:'Cerpen', script:'Lakon', art:'Lukisan', music:'Musik' };
