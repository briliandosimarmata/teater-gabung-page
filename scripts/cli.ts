import {readFileSync} from 'node:fs';
import {createInterface} from 'node:readline/promises';
import path from 'node:path';
import {config} from '../lib/config.ts';
import {openDatabase,migrate} from '../lib/database.ts';
import {repository} from '../lib/repository.ts';
import {createAdmin,resetPassword,loginName,passwordSchema} from '../lib/sessions.ts';
import {importContent} from '../lib/importer.ts';
import {backup,restore} from '../lib/backup.ts';
async function hiddenPassword(label:string){
 if(!process.stdin.isTTY||!process.stdout.isTTY)throw new Error('Password hanya dapat diisi melalui terminal interaktif (docker compose exec -it).');
 process.stdout.write(label);const input=process.stdin;input.setRawMode(true);input.resume();
 return await new Promise<string>((resolve,reject)=>{
  let value='';const finish=(e?:Error)=>{input.off('data',onData);input.setRawMode(false);input.pause();process.stdout.write('\n');if(e)reject(e);else resolve(value);};
  const onData=(chunk:Buffer)=>{for(const char of chunk.toString('utf8')){
   if(char==='\u0003'||char==='\u0004'){finish(new Error('Dibatalkan.'));return;}
   if(char==='\r'||char==='\n'){finish();return;}
   if(char==='\u007f'||char==='\b')value=value.slice(0,-1);
   else if(char>=' '&&value.length<256)value+=char;
  }};input.on('data',onData);
 });
}
async function main(){
 process.umask(0o077);
 const [command,...args]=process.argv.slice(2);
 if(command==='restore'){
  if(args.length!==2)throw new Error('restore BACKUP_DIR EMPTY_DEST_DIR');
  console.log(restore(path.resolve(args[0]),path.resolve(args[1])));return;
 }
 const c=config();const db=openDatabase(c.database);
 try{
  if(command==='migrate'){if(args.length)throw new Error('migrate tidak menerima argumen.');migrate(db);console.log('Migrasi selesai.');}
  else if(command==='seed'){if(args.length)throw new Error('seed tidak menerima argumen.');console.log({seeded:repository(db).initialize()});}
  else if(command==='admin-create'||command==='admin-reset'){
   if(args.length)throw new Error('Jangan masukkan login/password ke argumen shell.');
   if(!process.stdin.isTTY||!process.stdout.isTTY)throw new Error('Gunakan terminal interaktif untuk membuat/reset admin.');
   const prompt=createInterface({input:process.stdin,output:process.stdout});
   const identifier=loginName.parse(await prompt.question('Email atau username admin: '));prompt.close();
   const password=passwordSchema.parse(await hiddenPassword('Password baru (minimal 12 karakter): '));
   if(await hiddenPassword('Ulangi password: ')!==password)throw new Error('Password tidak sama.');
   if(command==='admin-create')await createAdmin(db,identifier,password);else await resetPassword(db,identifier,password);
   console.log(command==='admin-create'?'Admin dibuat.':'Password direset; seluruh sesi admin tersebut dicabut.');
  }else if(command==='import'){
   const dryRun=args.includes('--dry-run');const inputs=args.filter(a=>a!=='--dry-run');
   if(inputs.length!==2||args.length!==inputs.length+(dryRun?1:0))throw new Error('import EXPORT.json MEDIA_DIR [--dry-run]');
   console.log(importContent(db,c.uploads,JSON.parse(readFileSync(inputs[0],'utf8')),path.resolve(inputs[1]),dryRun));
  }else if(command==='backup'){
   if(args.length!==1)throw new Error('backup NEW_BACKUP_DIR');console.log(await backup(db,c.uploads,path.resolve(args[0])));
  }else throw new Error('Perintah: migrate | seed | admin-create | admin-reset | import | backup | restore');
 }finally{db.close();}
}
main().catch(e=>{console.error(e instanceof Error?e.message:'Operasi gagal.');process.exitCode=1;});
