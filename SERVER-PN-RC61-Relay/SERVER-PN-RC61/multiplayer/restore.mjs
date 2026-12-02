import {randomBytes} from 'node:crypto';
const fail=s=>{throw Object.assign(Error(s),{status:409});};
const online=(r,now)=>r.players.length===r.capacity&&r.players.every(p=>p.last!==null&&now-p.last<8000&&p.ready);
export const restoreLocked=r=>['prepare','apply','review'].includes(r.checkpoints?.restore?.phase);
export function restoreView(r,p){const t=r.checkpoints?.restore;if(!t)return null;const item=r.checkpoints.history.find(x=>x.id===t.checkpoint);return {id:t.id,checkpoint:t.checkpoint,phase:t.phase,prepared:Object.keys(t.prepared),applied:Object.keys(t.applied),digest:item?.acks[p.id]??null};}
export function restoreCommand(r,p,d,now){const c=r.checkpoints??={history:[],pending:null,last:now};let t=c.restore;
 if(d.command==='restore-request'){
  if(p.id!==r.host||!r.started||!online(r,now)||c.pending||restoreLocked(r))fail('Solo l’host può avviare un ripristino con tutti online e nessun checkpoint in corso');
  const item=c.history.find(x=>x.id===d.id);if(!item||!r.players.every(x=>item.acks[x.id]))fail('Checkpoint di gruppo non disponibile');
  c.restore={id:randomBytes(16).toString('hex'),checkpoint:item.id,phase:'prepare',prepared:{},applied:{}};return;
 }
 if(!t||d.id!==t.id)fail('Ripristino non valido');const item=c.history.find(x=>x.id===t.checkpoint);
 if(d.command==='restore-cancel'){if(t.phase!=='prepare')fail('Non annullabile dopo l’avvio del caricamento');t.phase='cancelled';return;}
 if(d.command==='restore-prepared'){
  if(t.phase!=='prepare'||!item||d.digest!==item.acks[p.id]||d.sha!==p.ready?.sha)fail('Checkpoint personale non verificato');
  t.prepared[p.id]=true;if(r.players.every(x=>t.prepared[x.id])&&online(r,now))t.phase='apply';return;
 }
 if(d.command==='restore-applied'){
  if(!['apply','review'].includes(t.phase)||!t.prepared[p.id]||!item||d.digest!==item.acks[p.id]||d.sha!==p.ready?.sha)fail('Caricamento non valido');
  t.applied[p.id]=true;if(r.players.every(x=>t.applied[x.id]))t.phase='review';return;
 }
 if(d.command==='restore-release'){
  if(p.id!==r.host||t.phase!=='review'||!online(r,now)||!r.players.every(x=>t.applied[x.id]&&x.restoreReady===t.id)||!item)fail('Attendi tutti i caricamenti e le riconnessioni');
  r.soul=structuredClone(item.soul);r.events=structuredClone(item.events);r.seen=structuredClone(item.seen);
  for(const x of r.players){x.snapshot=null;x.checkpointReady=false;}
  c.history=c.history.filter(x=>x.time<=item.time);c.last=now;t.phase='released';return;
 }
 fail('Comando ripristino sconosciuto');
}
