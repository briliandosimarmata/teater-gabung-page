import {database} from '@/lib/database';
export const dynamic='force-dynamic';
export const runtime='nodejs';
export async function GET(){
 try{
  const db=database();
  if(!db.prepare('SELECT id FROM settings WHERE id=?').get('main')||!db.prepare('SELECT name FROM vps_migrations WHERE name=?').get('0001_vps_auth.sql'))throw new Error('Not ready');
  return Response.json({ok:true},{headers:{'Cache-Control':'no-store'}});
 }catch{return Response.json({ok:false},{status:503,headers:{'Cache-Control':'no-store'}});}
}
