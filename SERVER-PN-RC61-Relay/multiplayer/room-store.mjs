import fs from 'node:fs';
import path from 'node:path';
import {randomBytes} from 'node:crypto';
export function writeRooms(file,rooms){
 const dir=path.dirname(file);fs.mkdirSync(dir,{recursive:true});
 const tmp=path.join(dir,'.rooms-'+randomBytes(12).toString('hex')+'.tmp');
 let fd;try{fd=fs.openSync(tmp,'wx',0o600);fs.writeFileSync(fd,JSON.stringify({version:1,rooms}));fs.fsyncSync(fd);fs.closeSync(fd);fd=undefined;fs.renameSync(tmp,file);if(process.platform!=='win32'){const d=fs.openSync(dir,'r');try{fs.fsyncSync(d);}finally{fs.closeSync(d);}}}finally{if(fd!==undefined)fs.closeSync(fd);fs.rmSync(tmp,{force:true});}
}
