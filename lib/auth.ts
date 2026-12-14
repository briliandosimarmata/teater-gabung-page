import {headers} from 'next/headers';
import {database} from './database.ts';
import {config} from './config.ts';
import {readSession,sessionToken} from './sessions.ts';
import {HttpError} from './security.ts';
export async function requireAdmin(request?:Request){
 const h=request?request.headers:await headers();
 const user=await readSession(database(),sessionToken(new Headers(h),config().secure));
 if(!user)throw new HttpError(401,'Masuk untuk membuka CMS.');
 return {id:user.id,name:user.login,email:user.login.includes('@')?user.login:''};
}
