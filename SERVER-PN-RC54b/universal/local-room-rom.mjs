import fs from 'node:fs/promises';
import fss from 'node:fs';
import path from 'node:path';
import {createHash,randomBytes} from 'node:crypto';
const limit=512*1024*1024,MAX_ENTRIES=24;
const valid=e=>e&&typeof e.path==='string'&&path.isAbsolute(e.path)&&/^\.(gb|gbc|gba|nds)$/i.test(path.extname(e.path))&&/^[a-f0-9]{64}$/.test(e.sha)&&/^[A-F0-9]{12}$/.test(e.code);
const key=(code,sha)=>`${code}:${sha}`;
// Local references only. The actual ROM is rehashed before being returned, and never sent to the relay.
export function createLocalRoomRom({storePath=null}={}){
 const records=new Map();
 if(storePath)try{const stat=fss.statSync(storePath);if(stat.isFile()&&stat.size<=65536){const list=JSON.parse(fss.readFileSync(storePath,'utf8'));if(Array.isArray(list))for(const e of list.slice(-MAX_ENTRIES))if(valid(e))records.set(key(e.code,e.sha),{path:e.path,sha:e.sha,code:e.code});}}catch{}
 function persist(){if(!storePath)return;let tmp;try{fss.mkdirSync(path.dirname(storePath),{recursive:true});tmp=storePath+'.'+randomBytes(8).toString('hex')+'.tmp';fss.writeFileSync(tmp,JSON.stringify([...records.values()]),{flag:'wx',mode:0o600});fss.renameSync(tmp,storePath);}catch{/* In-memory fallback: the user can still select their verified ROM. */}finally{if(tmp)try{fss.rmSync(tmp,{force:true});}catch{}}}
 return {
  remember(result,room){
   const e={path:result?.path,sha:result?.sha,code:room?.code};if(!valid(e)||room.rom!==result.sha)throw Error('ROM personale non verificata');
   const k=key(e.code,e.sha);records.delete(k);records.set(k,e);while(records.size>MAX_ENTRIES)records.delete(records.keys().next().value);persist();
  },
  async read(code,sha){
   const saved=records.get(key(code,sha));if(!saved)throw Error('Copia locale non disponibile: scegli la ROM personale già verificata.');
   const file=await fs.open(saved.path,'r').catch(()=>{throw Error('Copia locale non disponibile: scegli la ROM personale già verificata.');});
   try{const st=await file.stat();if(!st.isFile()||st.size<192||st.size>limit)throw Error('Dimensione ROM non valida');const bytes=await file.readFile();if(bytes.length!==st.size||createHash('sha256').update(bytes).digest('hex')!==sha)throw Error('La ROM personale è stata modificata. Seleziona la copia verificata.');return {bytes,name:path.basename(saved.path)};}finally{await file.close();}
  }
 };
}
