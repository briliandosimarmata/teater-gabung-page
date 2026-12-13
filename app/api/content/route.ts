import {publicContent} from '@/lib/store';
export const dynamic='force-dynamic';
export async function GET(){return Response.json(await publicContent(),{headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});}
