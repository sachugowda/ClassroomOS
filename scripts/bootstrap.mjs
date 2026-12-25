import {accounts} from './accounts.mjs';
process.umask(0o077);
const db=accounts();
try{
 const {name,password}=await db.create(process.argv[2]??'teacher','faculty');
 console.log('Local synthetic faculty login (save privately, shown once)\nUsername:',name,'\nPassword:',password);
}catch(e){console.error(e.message);process.exitCode=1;}finally{db.close();}
