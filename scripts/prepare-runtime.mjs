import {cpSync,realpathSync,rmSync,mkdirSync} from 'node:fs';
import {createRequire} from 'node:module';
import path from 'node:path';
// CLI dependencies may have been bundled into Next's server chunks and thus
// omitted by tracing. Include them explicitly, along with the native loader.
const sqliteRoot=realpathSync('node_modules/better-sqlite3');
const require=createRequire(path.join(sqliteRoot,'package.json'));
for(const [name,source] of [
 ['better-sqlite3',sqliteRoot],
 ['node-addon-api',path.dirname(require.resolve('node-addon-api'))],
 ['zod',realpathSync('node_modules/zod')],
]){
 const destination=path.join('.next/standalone/node_modules',name);
 rmSync(destination,{recursive:true,force:true});mkdirSync(path.dirname(destination),{recursive:true});
 cpSync(source,destination,{recursive:true,dereference:true});
}

mkdirSync('.next/standalone/dist',{recursive:true});
cpSync('dist/site-transfer-worker.cjs','.next/standalone/dist/site-transfer-worker.cjs');
