import path from 'node:path';
import {z} from 'zod';
// Lazy: next build can import every server module without runtime configuration.
export function config() {
 const origin=z.string().url().parse(process.env.SITE_URL);
 const url=new URL(origin);
 if(url.origin!==origin||url.username||url.password)throw new Error('SITE_URL harus origin tanpa path atau slash akhir.');
 if(url.protocol!=='https:'&&!(process.env.ALLOW_HTTP_LOCAL==='true'&&url.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(url.hostname)))throw new Error('HTTPS diperlukan; HTTP hanya pada loopback dengan ALLOW_HTTP_LOCAL=true.');
 const proxy=process.env.TRUST_PROXY??'none';
 if(!['none','nginx'].includes(proxy))throw new Error('TRUST_PROXY harus none atau nginx.');
 const dataDir=path.resolve(process.env.DATA_DIR||'./data');
 for(const dir of ['public','.next','dist'])if(dataDir===path.resolve(dir)||dataDir.startsWith(path.resolve(dir)+path.sep))throw new Error('DATA_DIR harus di luar public dan build.');
 return {origin,secure:url.protocol==='https:',proxy,dataDir,database:path.join(dataDir,'teater.sqlite'),uploads:path.join(dataDir,'uploads')};
}
