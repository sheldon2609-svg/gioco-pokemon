// One persistent DS wild attempt per room. Only sanitized telemetry enters here.
// Opponent identifiers and owned identifiers are distinct after a capture.
import {randomBytes} from 'node:crypto';
const uid=()=>randomBytes(12).toString('hex');
const fail=message=>{throw Object.assign(Error(message),{status:409})};
const methods=r=>['Nero','Nero 2'].includes(r.config.game)?['grass','tallGrass','water']:['grass','water'];
const used=(r,z,k)=>[...r.soul.ssPairs??[],...r.soul.ssLosses??[]].some(q=>q.location?.id===z.id&&(q.method===k||k==='grass'&&q.method==='tallGrass'&&!methods(r).includes('tallGrass')));
const unavailable=(r,id,m)=>m.egg||m.beforeWild||m.excluded||r.soul.ssBaseline?.[id]?.includes(m.id)||
 (r.soul.ssPairs||[]).some(q=>q.members[id]?.id===m.id)||(r.soul.ssExcluded?.[id]||[]).includes(m.id);
const exclude=(s,id,key)=>{
 if(!key)return;
 const list=(s.ssExcluded??={})[id]??=[];
 if(!list.includes(key))list.push(key);
};
const open=(s,location)=>s.ssRound={id:uid(),location,slots:{}};
const fresh=(r,id,foe)=>!(r.soul.ssSeenFoes?.[id]||[]).includes(foe.id);
function remember(s,id,foe){
 const a=(s.ssSeenFoes??={})[id]??=[];a.push(foe.id);if(a.length>64)a.shift();
}
export function problem(r,q){
 const mons=Object.values(q?.slots||{}).map(v=>v.caught||v.foe).filter(Boolean);
 const seen=new Set((r.soul.ssPairs||[]).flatMap(x=>Object.values(x.members).map(m=>m.species)));
 if(mons.some(m=>seen.has(m.species))||new Set(mons.map(m=>m.species)).size!==mons.length)return 'Specie duplicata';
 if(mons.length===2&&mons[0].types?.[0]&&mons[0].types[0]===mons[1].types?.[0])return 'Stesso tipo primario';
 return null;
}
export function roundView(r){
 const s=r.soul,q=s.ssRound;
 return {ssFlow:s.ssFlow===true,ssRevision:s.ssRevision||0,ssExcluded:s.ssExcluded||{},ssBaseline:s.ssBaseline||{},ssLosses:s.ssLosses||[],
  ssRound:q?{...q,problem:problem(r,q),methods:methods(r).filter(k=>!used(r,q.location,k))}:null};
}
export function observeRound(r,p,team,added){
 const s=r.soul,c=team?.context,id=p.id;
 if(!c||!s.ssFlow)return false;
 let q=s.ssRound,changed=false;
 const current=c.battle===true&&c.opponents?.length===1&&c.location?c.opponents[0]:null;
 const active=current&&(c.wild===true||current.id===q?.slots[id]?.foe?.id)?current:null;

 // A confirmed capture always wins over a cursor change within the same sample.
 for(const m of added){
  if(m.kind!=='caught'||!m.location||unavailable(r,id,m))continue;
  if(m.source&&!fresh(r,id,{id:m.source})&&q?.slots[id]?.foe?.id!==m.source){
   m.excluded=true;exclude(s,id,m.id);changed=true;continue;
  }
  if(m.source&&fresh(r,id,{id:m.source}))remember(s,id,{id:m.source});
  if(!q)q=open(s,m.location);
  const slot=q.slots[id];
  if(slot?.caught||slot?.loss||q.location.id!==m.location.id||
     slot?.foe&&slot.foe.species!==m.species||slot?.foe&&m.source&&m.source!==slot.foe.id){
   m.excluded=true;exclude(s,id,m.id);changed=true;continue;
  }
  q.slots[id]={...slot,caught:structuredClone(m),state:'caught'};changed=true;
 }
 if(active&&fresh(r,id,active)){
  remember(s,id,active);changed=true;
  if(!q&&methods(r).some(k=>!used(r,c.location,k)))q=open(s,c.location);
  if(q&&q.location.id===c.location.id&&!q.slots[id]?.foe&&!q.slots[id]?.caught&&!q.slots[id]?.loss)
   q.slots[id]={foe:active,state:'active'};
 }
 const side=q?.slots[id];
 if(side&&!side.caught&&!side.loss){
  // Never interpret absent packets, an unknown battle flag or a new foe as a confirmed loss.
  if(side.state==='ko'&&c.battle===false){side.loss='ko';changed=true;}
  const next=active&&active.id===side.foe?.id&&active.hp===0?'ko':
   side.state==='ko'?'ko':c.battle===false||active&&active.id!==side.foe?.id?'ended':c.battle===null&&side.state==='active'?'uncertain':active&&side.foe?.id===active.id?'active':side.state;
  if(next!==side.state){side.state=next;changed=true;}
 }
 if(side?.caught&&s.ssFainted?.[id]?.[side.caught.id]&&!side.loss){side.loss='ko';changed=true;}
 if(changed)s.ssRevision=(s.ssRevision||0)+1;
 return changed;
}
export function roundCommand(r,p,d,now,live,link){
 const s=r.soul,id=p.id,q=s.ssRound,z=live?.context?.location;
 if(!s.ssFlow||!r.started||r.suspended||r.checkpoints?.pending||r.players.length!==2||
    r.players.some(x=>x.last==null||now-x.last>=8000))fail('Attendi entrambi i giocatori e la fine del checkpoint');
 if(d.revision!==(s.ssRevision||0)||d.round!==(q?.id??null))fail('Tentativo aggiornato. Controlla il tracker.');
 const side=q?.slots[id];
 if(d.op217==='open'){
  if(!z||q||d.zone!==z.id||!methods(r).some(k=>!used(r,z,k)))fail('Verifica il percorso e i metodi disponibili');
  const v=open(s,z);
  const foe=live.context.battle===true&&live.context.opponents?.length===1?live.context.opponents[0]:null;
  v.slots[id]={state:'active',...(foe?{foe}:{})};
  if(foe&&fresh(r,id,foe))remember(s,id,foe);
 }else if(d.op217==='caught'){
  if(!z||!q||z.id!==q.location.id||side?.caught||side?.loss||live.context.battle===true)fail('Controlla percorso, incontro e squadra');
  const m=live.party.find(m=>m.id===d.mon);
  const list=(s.ssRecords??={})[id]??=[],old=list.find(x=>x.id===d.mon);
  if(!m||m.hp<=0||!m.types?.length||s.ssFainted?.[id]?.[m.id]||unavailable(r,id,m)||
    old&&(!['caught','obtained'].includes(old.kind)||old.location?.id!==z.id||unavailable(r,id,old)||old.species!==m.species)||
    side?.foe&&side.foe.species!==m.species||!old&&list.length>=256)fail('Cattura non verificabile o già utilizzata');
  const member=old||{id:m.id,species:m.species,types:m.types,kind:'caught',location:z,manual:true};
  if(!old)list.push(member);
  else if(old.kind==='obtained')Object.assign(old,{kind:'caught',manual:true,types:m.types});
  q.slots[id]={...side,caught:structuredClone(member),state:'caught'};
 }else if(['ko','fled','lost'].includes(d.op217)){
  if(!q||side?.caught||side?.loss||(!side&&z?.id!==q.location.id))fail('Nessun incontro da dichiarare perso in questa zona');
  q.slots[id]={...side,loss:d.op217,state:d.op217};
 }else{
  if(id!==r.host||!q)fail('Solo l’host può confermare');
  const members=Object.fromEntries(Object.entries(q.slots).filter(([,v])=>v.caught).map(([k,v])=>[k,v.caught]));
  const lost=Object.values(q.slots).some(v=>v.loss);
  const reason=problem(r,q);
  if(d.op217==='reroll'){
   if(!reason)fail('Reroll consentito solo per incontri incompatibili');
  }else if(d.op217==='ignore'){
   if(!methods(r).includes(d.method)||!used(r,q.location,d.method))fail('Il metodo non è esaurito');
  }else{
   if(reason)fail(reason+' · Reroll necessario');
   if(!methods(r).includes(d.method)&&!(d.op217==='link'&&d.method==='static'))fail('Metodo non valido');
   if(used(r,q.location,d.method))fail('Metodo già utilizzato in questa zona');
   if(d.op217==='loss'&&lost){
    (s.ssLosses??=[]).push({id:q.id,location:q.location,method:d.method,at:now,members,result:'lost',
     outcomes:Object.fromEntries(Object.entries(q.slots).map(([k,v])=>[k,v.loss||v.state]))});
   }else if(d.op217==='link'&&!lost&&Object.keys(members).length===2){
    link({members:Object.fromEntries(Object.entries(members).map(([k,m])=>[k,m.id])),method:d.method});
   }else fail('Attendi la conferma di entrambi gli esiti');
  }
  if(d.op217!=='link')for(const [k,m] of Object.entries(members)){
   exclude(s,k,m.id);
   const record=s.ssRecords?.[k]?.find(v=>v.id===m.id);if(record)record.excluded=true;
  }
  delete s.ssRound;
 }
 s.ssRevision=(s.ssRevision||0)+1;
}
