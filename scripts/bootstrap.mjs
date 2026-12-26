import {accounts} from './accounts.mjs';
process.umask(0o077);
const remote=process.argv.includes('--postgres');
let db;
if(remote){
 const {postgres,connection}=await import('./postgres.mjs');
 try{db=await postgres(connection());}catch{console.error('Check PostgreSQL settings and migration.');process.exit(1);}
}else db=accounts();
try{
 const {name,password}=await db.create(process.argv.slice(2).find(x=>x!=='--postgres')??'teacher','faculty');
 console.log('Synthetic faculty login (save privately, shown once)\nUsername:',name,'\nPassword:',password);
}catch(e){console.error(e.status?e.message:'Account creation failed.');process.exitCode=1;}finally{await db.close();}
