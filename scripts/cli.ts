import {readFileSync,writeFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {createInterface} from 'node:readline/promises';
import path from 'node:path';
import {config} from '../lib/config.ts';
import {openDatabase,migrate} from '../lib/database.ts';
import {seed} from '../lib/repository.ts';
import {createAdmin,resetPassword,loginName,passwordSchema,hashPassword} from '../lib/sessions.ts';
import {importContent} from '../lib/importer.ts';
import {adminInsertSql,backup,dumpSql,schemaSql} from '../lib/backup.ts';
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
async function promptAdmin(){
 if(!process.stdin.isTTY||!process.stdout.isTTY)throw new Error('Gunakan terminal interaktif untuk membuat/reset admin.');
 const prompt=createInterface({input:process.stdin,output:process.stdout});
 let identifier:string;
 try{identifier=loginName.parse(await prompt.question('Email atau username admin: '));}
 finally{prompt.close();}
 const password=passwordSchema.parse(await hiddenPassword('Password baru (minimal 12 karakter): '));
 if(await hiddenPassword('Ulangi password: ')!==password)throw new Error('Password tidak sama.');
 return {identifier,password};
}
async function main(){
 process.umask(0o077);
 const [command,...args]=process.argv.slice(2);
 if(command==='schema-sql'){
  if(args.length!==1)throw new Error('schema-sql NEW_FILE.sql');
  writeFileSync(args[0],schemaSql(),{flag:'wx',mode:0o600});return;
 }
 if(command==='admin-sql'){
  if(args.length!==1)throw new Error('admin-sql NEW_FILE.sql');
  const {identifier,password}=await promptAdmin();
  const hash=await hashPassword(password);
  writeFileSync(args[0],adminInsertSql(randomUUID(),identifier,hash),{flag:'wx',mode:0o600});
  console.log('File SQL admin dibuat. Simpan secara privat.');
  return;
 }
 const db=openDatabase();
 try{
  if(command==='migrate'){if(args.length)throw new Error('migrate tidak menerima argumen.');await migrate(db);console.log('Migrasi selesai.');}
  else if(command==='seed'){if(args.length)throw new Error('seed tidak menerima argumen.');console.log({seeded:await seed(db)});}
  else if(command==='admin-create'||command==='admin-reset'){
   if(args.length)throw new Error('Jangan masukkan login/password ke argumen shell.');
   const {identifier,password}=await promptAdmin();
   if(command==='admin-create')await createAdmin(db,identifier,password);else await resetPassword(db,identifier,password);
   console.log(command==='admin-create'?'Admin dibuat.':'Password direset; seluruh sesi admin tersebut dicabut.');
  }else if(command==='import'){
   const dryRun=args.includes('--dry-run');const inputs=args.filter(a=>a!=='--dry-run');
   if(inputs.length!==2||args.length!==inputs.length+(dryRun?1:0))throw new Error('import EXPORT.json MEDIA_DIR [--dry-run]');
   console.log(await importContent(db,config().uploads,JSON.parse(readFileSync(inputs[0],'utf8')),path.resolve(inputs[1]),dryRun));
  }else if(command==='backup'){
   if(args.length!==1)throw new Error('backup NEW_BACKUP_DIR');console.log(await backup(db,config().uploads,path.resolve(args[0])));
  }else if(command==='dump-sql'){
   if(args.length!==1)throw new Error('dump-sql NEW_FILE.sql');
   writeFileSync(args[0],await dumpSql(db),{flag:'wx',mode:0o600});
  }else throw new Error('Perintah: migrate | seed | admin-create | admin-reset | admin-sql | import | backup | schema-sql | dump-sql');
 }finally{await db.close();}
}
main().catch(e=>{console.error(e instanceof Error?e.message:'Operasi gagal.');process.exitCode=1;});
