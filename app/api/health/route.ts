import {database} from '@/lib/database';
export const dynamic='force-dynamic';
export const runtime='nodejs';
export async function GET(){
 try{
  const db=database();
  if(!await db.one('SELECT id FROM settings WHERE id=?','main')||!await db.one('SELECT name FROM vps_migrations WHERE name=?','0000_initial.sql'))throw new Error('Not ready');
  return Response.json({ok:true},{headers:{'Cache-Control':'no-store'}});
 }catch{return Response.json({ok:false},{status:503,headers:{'Cache-Control':'no-store'}});}
}
