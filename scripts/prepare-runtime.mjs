import {cpSync,mkdirSync} from 'node:fs';
import path from 'node:path';

const root = '.next/standalone';
for (const item of ['public','.next/static','db/mysql','dist/cli.mjs','dist/site-transfer-worker.cjs']) {
  const target = path.join(root,item);
  mkdirSync(path.dirname(target), {recursive:true});
  cpSync(item,target,{recursive:true});
}
