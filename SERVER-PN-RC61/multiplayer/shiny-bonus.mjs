import {conflicts} from './link-policy.mjs';
// The live cursor is ephemeral. Only claimed encounters travel with a checkpoint.
import {randomBytes} from 'node:crypto';
import {restoreLocked} from './restore.mjs';
import {wildEnabled} from './manual-wild-policy.mjs';
const live=new WeakMap();
const fail=message=>{throw Object.assign(Error(message),{status:409})};
const ds=r=>['SoulSilver','Platino','Nero','Nero 2'].includes(r.config.game);
const wildOn=r=>r.soul.routeCapture?true:ds(r)?(r.soul.ssWildEnabled??r.soul.ssPairs?.some(q=>['grass','tallGrass','water','static'].includes(q.method))):
 r.manualTracker&&wildEnabled(r,r.soul.manualTracker||{});
const ready=(r,now)=>r.started&&r.fixedRules&&r.players.length===(r.capacity??2)&&!r.defeat&&!r.suspended&&!r.recoveryRequired&&
 !r.checkpoints?.pending&&!restoreLocked(r)&&r.players.every(p=>p.shinyClient&&p.last!=null&&now-p.last<8000);
const pairs=r=>ds(r)?r.soul.ssPairs||[]:r.soul.manualTracker.pairs;
const linked=(r,id,key)=>pairs(r).some(q=>(ds(r)?q.members[id]?.id:q.members[id]?.identity)===key);
const ledger=r=>r.soul.shinyBonus??={reserved:{},current:null};
const entry=(r,id,key)=>r.soul.shinyBonus?.reserved[id]?.[key];
export const shinyReserved=(r,id,key)=>!!key&&!!entry(r,id,key);
export function shinyIdentity(r,id,key){
 return !!key&&Object.values(r.soul.shinyBonus?.reserved[id]||{}).some(e=>e.identity===key);
}
export function clearShinyCursor(r,id){live.get(r.soul)?.delete(id)}
function cursor(r,id,now){
 const a=live.get(r.soul)?.get(id);
 if(!a||now-a.at>=6000||now<a.at||a.epoch!==(r.checkpoints?.restore?.id??null))return;
 const m=a.mon,s=r.soul.manualTracker;
 if(shinyReserved(r,id,m.id)||s?.markedStatic?.[id]?.[m.id])return;
 if(ds(r)){
  const v=r.soul.ssRound?.slots[id];
  if(v?.foe?.id===m.id&&(v.loss||v.caught||v.state==='capture-pending'||v.terrainHint==='static'))return;
  if(r.soul.ssRecords?.[id]?.some(x=>x.source===m.id))return;
 }else if(s.finished?.[id]&&s.pending[id]?.id===m.id||[...s.pairs,...s.waitingPairs||[],...s.lostAttempts||[]].some(q=>q.members[id]?.id===m.id))return;
 return m;
}
function detach(r,id,m){
 // Move exactly this live opponent, leaving earlier or unrelated ordinary attempts intact.
 if(ds(r)){
  const s=r.soul,q=s.ssRound;
  if(q?.slots[id]?.foe?.id===m.id){
   delete q.slots[id];
   if(!Object.keys(q.slots).length)delete s.ssRound;
   else q.method=Object.values(q.slots).map(v=>v.caught?.terrainHint||v.terrainHint).find(Boolean);
  }
  if(r.capacity===3){
   if(q){delete q.retry?.[id];delete q.kept?.[id];}
   if(s.ssReroll){s.ssReroll.waiting=s.ssReroll.waiting.filter(pid=>pid!==id);if(!s.ssRound||!s.ssReroll.waiting.length)delete s.ssReroll;}
  }
  s.ssRevision=(s.ssRevision||0)+1;
 }else{
  const s=r.soul.manualTracker;
  if(s.pending[id]?.id===m.id&&!s.finished?.[id]){
   delete s.pending[id];delete s.retry?.[id];delete s.kept?.[id];delete s.outcomes?.[id];delete s.rerollEligible?.[id];
   if(!Object.values(s.finished||{}).some(Boolean)){
    s.blocked={};s.rerollRequired={};s.skipRequested=false;s.failedValid=false;s.lossRequested=false;
   }
  }
  if(s.active?.[id]?.id===m.id)delete s.active[id];
  s.revision++;
 }
}
function why(r,owner,m){
 const used=ds(r)?r.soul.ssSpecies||[]:Object.keys(r.soul.manualTracker.obtainedSpecies||{}).map(Number);
 if(used.includes(m.species)||pairs(r).some(q=>Object.values(q.members).some(x=>x.species===m.species)))return 'Specie già registrata';
 if(owner.species===m.species)return 'Stessa specie';
 if(owner.primary===m.primary)return 'Stesso tipo primario';
 return null;
}
function take(r,id,m){
 const b=ledger(r),q=b.current;
 if(!m||q.failed||m.zone.id!==q.zone.id||shinyReserved(r,id,m.id))return false;
 // An additional wild on an already locked side cannot start an ordinary
 // attempt in this area while its partner is rerolling.
 if(q.members[id]){
  const ordinary=ds(r)?r.soul.ssRound?.slots[id]?.foe:r.soul.manualTracker.pending[id];
  if(ordinary?.id===m.id)return false;
  b.reserved[id][m.id]={species:m.species,rejected:true};
  return true;
 }
 if(r.capacity===3){
  (b.reserved[id]??={})[m.id]={species:m.species,rejected:false};
  detach(r,id,m);
  const retry=q.retry??={},kept=q.kept??={};
  delete retry[id];
  q.members[id]={mon:structuredClone(m),result:'active'};
  const used=new Set(ds(r)?r.soul.ssSpecies||[]:Object.keys(r.soul.manualTracker.obtainedSpecies||{}).map(Number));
  for(const pair of pairs(r))for(const x of Object.values(pair.members))used.add(x.species);
  const mons=Object.fromEntries(Object.entries(q.members).map(([key,v])=>[key,v.mon]));
  const bad=conflicts(mons,used,kept,q.owner);
  for(const [key,reason] of Object.entries(bad)){
   const foe=q.members[key].mon.id;
   discard(r,key,foe,entry(r,key,foe));
   delete q.members[key];delete kept[key];retry[key]=reason;
  }
  if(Object.keys(bad).length)for(const key of Object.keys(q.members))kept[key]=true;
  const players=Object.keys(retry);
  q.reroll=players.length?{players,player:players[0],reason:retry[players[0]]}:null;
  return true;
 }
 const reason=id===q.owner?null:why(r,q.members[q.owner].mon,m);
 (b.reserved[id]??={})[m.id]={species:m.species,rejected:!!reason};
 detach(r,id,m);
 if(reason)q.reroll={player:id,reason};
 else {q.members[id]={mon:structuredClone(m),result:'active'};q.reroll=null;}
 return true;
}
export function shinyView(r,now){
 const current=r.soul.shinyBonus?.current??null;
 const candidates=!current&&ready(r,now)&&wildOn(r)?Object.fromEntries(r.players.map(p=>[p.id,cursor(r,p.id,now)]).filter(([,m])=>m)):{};
 return {candidates,current,ready:!!current&&!current.failed&&r.players.every(p=>current.members[p.id]?.result==='caught'&&current.members[p.id].identity)};
}
function discard(r,id,key,e){
 e.rejected=true;
 if(!e.identity)return;
 if(ds(r)){
  const a=(r.soul.ssExcluded??={})[id]??=[];
  if(!a.includes(e.identity))a.push(e.identity);
  const old=r.soul.ssRecords?.[id]?.find(x=>x.id===e.identity);
  if(old)old.excluded=true;
 }else ((r.soul.manualTracker.discarded??={})[id]??={})[key]=e.identity;
}
function finish(r,id,end){
 const e=end&&entry(r,id,end.id);
 if(!e||e.species!==end.species||e.identity)return false;
 const q=r.soul.shinyBonus.current,v=q?.members[id],same=v?.mon.id===end.id;
 if(end.result==='caught'){
  const key=end.identity;
  if(typeof key!=='string'||!(ds(r)?/^[a-f0-9]{64}$/:/^[a-f0-9]{16}$/).test(key)||linked(r,id,key)||shinyIdentity(r,id,key))return false;
  e.identity=key;
  if(!same||e.rejected)discard(r,id,end.id,e);
  else{
   v.identity=key;v.result='caught';
   if(ds(r))v.record={...end.record,terrainHint:end.record.terrainHint??v.mon.method};
   q.failed=Object.values(q.members).some(x=>['ko','fled','lost'].includes(x.result));
  }
  return true;
 }
 if(same&&v.result==='active'&&['ko','fled','lost'].includes(end.result)){
  v.result=end.result;q.failed=true;return true;
 }
 return false;
}
export function observeShiny(r,p,m,end,now){
 if(!wildOn(r)||!p.shinyClient&&!r.soul.shinyBonus)return false;
 const changed=finish(r,p.id,end);
 clearShinyCursor(r,p.id);
 if(m?.kind!=='wild'||!m.zone||!m.primary||end?.id===m.id||shinyReserved(r,p.id,m.id))return changed;
 if(!live.has(r.soul))live.set(r.soul,new Map());
 live.get(r.soul).set(p.id,{mon:m,at:now,epoch:r.checkpoints?.restore?.id??null});
 return !!r.soul.shinyBonus?.current&&take(r,p.id,cursor(r,p.id,now))||changed;
}
export function observeDsShiny(r,p,team,added,now){
 const c=team.context,id=p.id,s=r.soul;
 const foe=c.battle===true&&c.wild===true&&!c.doubleBattle&&c.opponents?.length===1?c.opponents[0]:null;
 const ev=foe&&c.encounters?.find(e=>e.foe.id===foe.id);
 const valid=foe?.hp>0&&c.location&&ev?.result==='active'&&ev.location.id===c.location.id&&
  !ev.capturePending&&!ev.doubleBattle&&ev.terrainHint!=='static'&&!s.ssDoubleFoes?.[id]?.includes(foe.id);
 const m=valid?{id:foe.id,species:foe.species,primary:foe.types[0],secondary:foe.types[1],level:foe.level,zone:ev.location,method:ev.terrainHint??null,kind:'wild'}:null;
 let changed=observeShiny(r,p,m,null,now-team.sampleAge);
 const q=s.shinyBonus?.current,v=q?.members[id];
 if(v&&s.ssDoubleFoes?.[id]?.includes(v.mon.id)){
  discard(r,id,v.mon.id,entry(r,id,v.mon.id));
  if(id===q.owner){if(v.result==='lost')return changed;v.result='lost';q.failed=true;}
  else {delete q.members[id];q.reroll={player:id,reason:'Lotta doppia'};if(r.capacity===3){(q.retry??={})[id]='Lotta doppia';q.reroll.players=Object.keys(q.retry);delete q.kept?.[id];}}
  changed=true;
 }
 for(const rec of added){
  if(rec.kind!=='caught'||!shinyReserved(r,id,rec.source)||rec.doubleBattle||rec.excluded||rec.beforeWild)continue;
  if((v?.mon.id===rec.source&&rec.location?.id!==q?.zone.id)||rec.terrainHint==='static'||s.ssBaseline?.[id]?.includes(rec.id))continue;
  if(finish(r,id,{id:rec.source,species:rec.species,result:'caught',identity:rec.id,record:rec}))changed=true;
 }
 for(const e of c.encounters||[]){
  if(!e.capturePending&&!e.doubleBattle&&finish(r,id,{id:e.foe.id,species:e.foe.species,result:e.result}))changed=true;
 }
 return changed;
}
export function commandShiny(r,p,d,now){
 if(!ready(r,now)||!wildOn(r))fail(r.capacity===3?'Attiva le catture e attendi i tre client aggiornati e online':'Attiva le catture e attendi entrambi i client aggiornati e online');
 if((d.runId??null)!==(r.runId??null)||(d.epoch??null)!==(r.checkpoints?.restore?.id??null))fail('Partita aggiornata, riprova');
 if(d.action==='markShiny'){
  if(r.soul.shinyBonus?.current)fail(r.capacity===3?'Completa prima la tripletta Shiny':'Completa prima la coppia Shiny in corso');
  const m=cursor(r,p.id,now);
  if(!m||m.id!==d.encounterId)fail('Incontro selvatico non più attivo');
  ledger(r).current={id:'shiny-'+randomBytes(12).toString('hex'),owner:p.id,zone:m.zone,members:{},reroll:null,failed:false};
  take(r,p.id,m);
  for(const other of r.players)if(other.id!==p.id)take(r,other.id,cursor(r,other.id,now));
  return;
 }
 const q=r.soul.shinyBonus?.current;
 if(p.id!==r.host&&(d.action!=='loseShiny'||q?.owner!==p.id))fail(r.capacity===3?'Solo l’host può confermare la tripletta. Il titolare può chiudere il bonus.':'Solo l’host può confermare la coppia; il titolare del bonus può chiuderlo');
 if(!q||q.id!==d.pairId)fail('Coppia Shiny non più attiva');
 if(d.action==='confirmShiny'){
  if(!shinyView(r,now).ready)fail(r.capacity===3?'Attendi la verifica di tutte e tre le catture':'Attendi entrambe le catture accertate');
  const members={};
  for(const x of r.players){
   const v=q.members[x.id];
   if(linked(r,x.id,v.identity))fail('Pokémon già collegato');
   members[x.id]=ds(r)?{...v.record,id:v.identity,kind:'caught'}:{...v.mon,identity:v.identity};
  }
  const pair={id:q.id,members,shinyOwner:q.owner,at:now};
  if(ds(r)){
   const list=r.soul.ssPairs??=[];
   if(list.length>=256)fail('Registro pieno');
   list.push({...pair,method:'shiny',location:q.zone});
  }else{
   const s=r.soul.manualTracker;
   if(s.pairs.length>=2000)fail('Registro pieno');
   s.pairs.push({...pair,result:'caught',method:null,specialKind:'shiny',zone:q.zone,finished:Object.fromEntries(r.players.map(x=>[x.id,'caught']))});
  }
 }else if(d.action==='loseShiny'){
  if(shinyView(r,now).ready)fail('Catture già rilevate, conferma la coppia');
  if(!q.failed&&d.abandon!==true)fail('La coppia Shiny non è ancora fallita');
  for(const [id,v] of Object.entries(q.members))discard(r,id,v.mon.id,entry(r,id,v.mon.id));
 }else fail('Comando Shiny non valido');
 r.soul.shinyBonus.current=null;
 if(ds(r))r.soul.ssRevision=(r.soul.ssRevision||0)+1;
 else r.soul.manualTracker.revision++;
}
