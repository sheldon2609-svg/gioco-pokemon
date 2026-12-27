// One persistent DS wild attempt per room. Only sanitized telemetry enters here.
// Opponent identifiers and owned identifiers are distinct after a capture.
import {resolveSlots} from './link-policy.mjs';
import {observeDsShiny,shinyReserved} from './shiny-bonus.mjs';
import {randomBytes} from 'node:crypto';
const uid=()=>randomBytes(12).toString('hex');
const fail=message=>{throw Object.assign(Error(message),{status:409})};
const methods=r=>['Nero','Nero 2'].includes(r.config.game)?['grass','tallGrass','water']:['grass','water'];
const used=(r,z,k)=>!(k==='static'&&shared(r))&&[...r.soul.ssPairs??[],...r.soul.ssLosses??[]].some(q=>q.location?.id===z.id&&(q.method===k||k==='grass'&&q.method==='tallGrass'&&!methods(r).includes('tallGrass')));
const unavailable=(r,id,m)=>m.egg||m.beforeWild||m.excluded||r.soul.ssBaseline?.[id]?.includes(m.id)||
 (r.soul.ssPairs||[]).some(q=>q.members[id]?.id===m.id)||(r.soul.ssExcluded?.[id]||[]).includes(m.id);
const exclude=(s,id,key)=>{
 if(!key)return;
 const list=(s.ssExcluded??={})[id]??=[];
 if(!list.includes(key))list.push(key);
};
const nero=r=>r.config.game==='Nero';
// Legacy clients offered manual terrain selection. The shared client binds an observed method.
const shared=r=>r.players.some(p=>p.sharedTracker226);
const bindMethod=r=>nero(r)||shared(r);
const gen5=r=>nero(r)||r.config.game==='Nero 2';
const doubleSeen=(r,id,source)=>!!source&&(r.soul.ssDoubleFoes?.[id]||[]).includes(source);
// Only the player who found two wilds must reroll. Record the original
// opposing identities before the cursor or the caught record can open a slot.
function skipDoubles(r,id,c,added){
 if(!gen5(r))return false;
 const s=r.soul,ids=new Set(),ownedIds=new Set();
 if(c.doubleBattle||c.battle===true&&c.wild===true&&c.opponents?.length>1)for(const m of c.opponents||[])ids.add(m.id);
 for(const e of c.encounters||[])if(e.doubleBattle||e.alternates?.length>1){ids.add(e.foe.id);for(const m of e.alternates||[])ids.add(m.id);}
 for(const m of [...added,...(c.records||[])])if(m.kind==='caught'&&m.doubleBattle){ownedIds.add(m.id);if(m.source)ids.add(m.source);}
 let changed=false;
 if(ids.size){
  const list=(s.ssDoubleFoes??={})[id]??=[];
  for(const key of ids)if(!list.includes(key)){list.push(key);remember(s,id,{id:key});changed=true;}
  if(list.length>512)list.splice(0,list.length-512);
 }
 const q=s.ssRound,v=q?.slots[id];
 const skip=m=>m?.kind==='caught'&&(m.doubleBattle||ownedIds.has(m.id)||doubleSeen(r,id,m.source));
 if(v&&(doubleSeen(r,id,v.foe?.id)||v.alternates?.some(m=>doubleSeen(r,id,m.id))||skip(v.caught))){
  if(v.caught){exclude(s,id,v.caught.id);const old=s.ssRecords?.[id]?.find(m=>m.id===v.caught.id);if(old){old.excluded=true;old.doubleBattle=true;}}
  delete q.slots[id];
  if(shared(r)){delete q.skipRequested;delete q.lossRequested;}
  if(!Object.keys(q.slots).length)delete s.ssRound;
  else if(bindMethod(r)){delete q.method;const method=roundMethod(q);if(method)q.method=method;}
  changed=true;
 }
 // Capture stays a real owned Pokémon, but can never count as a link,
 // a loss, a gift or a second wild attempt. Preserve prior confirmed pairs.
 for(const m of s.ssRecords?.[id]||[])if(skip(m)&&!(s.ssPairs||[]).some(pair=>pair.members[id]?.id===m.id)){
  if(!m.excluded||!m.doubleBattle){m.excluded=true;m.doubleBattle=true;exclude(s,id,m.id);changed=true;}
 }
 return changed;
}
const options=v=>v?.caught?[v.caught]:v?.alternates?.length?v.alternates:v?.foe?[v.foe]:[];
const matches=(v,id)=>!!id&&(v?.foe?.id===id||v?.alternates?.some(m=>m.id===id));
const open=(s,location)=>s.ssRound={id:uid(),location,slots:{}};
const fresh=(r,id,foe)=>!(r.soul.ssSeenFoes?.[id]||[]).includes(foe.id);
function remember(s,id,foe){
 const a=(s.ssSeenFoes??={})[id]??=[];if(!a.includes(foe.id)){a.push(foe.id);if(a.length>64)a.shift();}
}
export function problem(r,q){
 const sides=Object.values(q?.slots||{}).map(options).filter(x=>x.length);
 const seen=new Set([...(r.soul.ssSpecies||[]),...(r.soul.ssPairs||[]).flatMap(x=>Object.values(x.members).map(m=>m.species))]);
 const combos=sides.reduce((a,b)=>a.flatMap(x=>b.map(y=>[...x,y])),[[]]);
 const unique=combos.filter(mons=>!mons.some(m=>seen.has(m.species))&&new Set(mons.map(m=>m.species)).size===mons.length);
 if(!unique.length)return 'Specie duplicata';
 if(!unique.some(mons=>new Set(mons.map(m=>m.types?.[0]).filter(Boolean)).size===mons.filter(m=>m.types?.[0]).length))return 'Stesso tipo primario';
 return null;
}
// A script match is only a suggestion. The host can still choose the
// method. Two consistent signatures are needed to suggest a static pair.
function staticHint(q){
 const v=Object.values(q.slots);
 return v.length>0&&v.every(x=>x.terrainHint==='static');
}
const known=e=>['grass','tallGrass','water','static'].includes(e?.terrainHint)?e.terrainHint:null;
const roundMethod=q=>q?.method??Object.values(q?.slots||{}).map(v=>known(v.caught)||known(v)).find(Boolean)??null;
const quota=(r,e)=>{const k=known(e);
 if(r.soul.routeCapture&&k!=='static')return !!e.location&&r.soul.routeCapture.zone?.id===e.location.id&&methods(r).some(x=>!used(r,e.location,x));
 return k?!used(r,e.location,k):
 // Unknown legacy telemetry cannot spend a different unconsumed method
 // in a location where a regular attempt was already recorded.
 methods(r).every(k=>!used(r,e.location,k));};
const canOpen=(r,e)=>bindMethod(r)?quota(r,e):methods(r).some(k=>!used(r,e.location,k))||
 e.terrainHint==='static'&&!used(r,e.location,'static');
// Statics have their own pending pair, even when the first target was lost.
// An unrelated wild or a missing terrain must not fill that side.
const staticPair=(r,q)=>shared(r)&&roundMethod(q)==='static';
const admissible=(r,e,q)=>!bindMethod(r)||quota(r,e)&&(!q||staticPair(r,q)&&known(e)==='static'||
 !staticPair(r,q)&&(!roundMethod(q)||!known(e)||roundMethod(q)===known(e))&&
 !(shared(r)&&known(e)==='static'&&Object.keys(q.slots).length));
const rememberEncounter=(s,id,e)=>{remember(s,id,e.foe);for(const m of e.alternates||[])remember(s,id,m);};
const begin=(r,e)=>{const q=open(r.soul,e.location);if(bindMethod(r)&&known(e))q.method=known(e);return q;};
const lock=(r,q,e)=>{if(bindMethod(r)&&!q.method&&known(e))q.method=known(e);};
function clearExhausted(r,q){
 if(!bindMethod(r)||!q||!roundMethod(q)||!used(r,q.location,roundMethod(q)))return false;
 for(const [id,v] of Object.entries(q.slots)){
  if(v.foe)rememberEncounter(r.soul,id,{foe:v.foe,alternates:v.alternates});
  if(v.caught){exclude(r.soul,id,v.caught.id);const old=r.soul.ssRecords?.[id]?.find(x=>x.id===v.caught.id);if(old)old.excluded=true;}
 }
 delete r.soul.ssRound;return true;
}
export function roundView(r){
 const s=r.soul,q=s.ssRound;
 return {ssAuto:s.ssAuto===true,ssSpecies:s.ssSpecies||[],ssReroll:s.ssReroll??null,ssFlow:s.ssFlow===true,ssRevision:s.ssRevision||0,ssExcluded:s.ssExcluded||{},ssBaseline:s.ssBaseline||{},ssLosses:s.ssLosses||[],
  ssRound:q?{...q,staticHint:staticHint(q),staticUsed:used(r,q.location,'static'),problem:problem(r,q),methods:methods(r).filter(k=>!used(r,q.location,k)&&(!bindMethod(r)||!roundMethod(q)||roundMethod(q)===k)),...(bindMethod(r)?{method:roundMethod(q)}:{})}:null};
}
function discardRound(r,q,reason){
 const s=r.soul;
 for(const [id,v] of Object.entries(q.slots))if(v.caught){
  exclude(s,id,v.caught.id);
  const old=s.ssRecords?.[id]?.find(x=>x.id===v.caught.id);if(old)old.excluded=true;
 }
 if(shared(r)&&Object.keys(q.slots).length<r.capacity)delete s.ssReroll;
 else s.ssReroll={reason,waiting:r.players.map(x=>x.id)};
 delete s.ssRound;
}
function syncSpecies(s,id,team){
 let changed=false;
 for(const pair of s.ssPairs||[]){
  const member=pair.members[id],current=team.party.find(x=>x.id===member?.id);
  if(!current||current.egg||!current.types?.length)continue;
  if(current.species!==member.species||current.types.join()!==member.types?.join()){
   s.ssSpecies=[...new Set([...(s.ssSpecies||[]),member.species,current.species])];
   member.species=current.species;member.types=[...current.types];changed=true;
  }
 }
 return changed;
}
export function observeRound(r,p,team,added,enabled=true,now=Date.now()){
 const s=r.soul,id=p.id;let c=team?.context;
 if(!c)return false;
 let changed=skipDoubles(r,id,c,added);
 if(!s.ssFlow){if(changed)s.ssRevision=(s.ssRevision||0)+1;return changed;}
 if(enabled&&(p.shinyClient||s.shinyBonus)&&observeDsShiny(r,p,team,added,now))changed=true;
 // Keep static evidence. The host chooses each ordinary method at confirmation.
 if(s.routeCapture){
  const ordinary=x=>{if(x&&x.terrainHint!=='static')delete x.terrainHint;};
  c={...c,encounters:c.encounters?.map(e=>{const x={...e};ordinary(x);return x;})};
  for(const x of added)if(x.kind==='caught')ordinary(x);
  if(s.ssRound&&roundMethod(s.ssRound)!=='static'){
   delete s.ssRound.method;
   for(const v of Object.values(s.ssRound.slots)){ordinary(v);ordinary(v.caught);}
  }
 }
 let q=s.ssRound;if(clearExhausted(r,q)){q=null;changed=true;}
 if(c.encounters&&!s.ssAuto){s.ssAuto=true;changed=true}
 if(s.ssAuto&&syncSpecies(s,id,team))changed=true;
 if(!enabled){
  for(const e of c.encounters||[])if(fresh(r,id,e.foe)){if(nero(r))rememberEncounter(s,id,e);else remember(s,id,e.foe);changed=true}
  return changed;
 }
 // Resolve each distinct opponent before the current cursor. Even an entire
 // short encounter between two network ticks must reach the pending slot.
 for(const e of c.encounters||[]){
  const foe=e.foe;
  if(shinyReserved(r,id,foe.id))continue;
  if(gen5(r)&&(e.doubleBattle||doubleSeen(r,id,foe.id)))continue;
  if(fresh(r,id,foe)){
   if(s.routeCapture&&!quota(r,e)){rememberEncounter(s,id,e);changed=true;continue;}
   if(bindMethod(r)&&!q&&!known(e)&&!quota(r,e))continue;
   if(r.capacity!==3&&q&&!q.lossRequested&&roundMethod(q)!=='static'&&problem(r,q)&&q.slots[id]&&q.location.id===e.location.id&&(!bindMethod(r)||Object.values(q.slots).every(v=>v.loss||v.caught))){
    discardRound(r,q,problem(r,q));q=null;
   }
   if(nero(r))rememberEncounter(s,id,e);else remember(s,id,foe);changed=true;
   if(!q&&canOpen(r,e))q=begin(r,e);
   if(q&&q.location.id===e.location.id&&!q.slots[id]&&(staticPair(r,q)||!Object.values(q.slots).some(v=>v.loss))&&admissible(r,e,q)){
    lock(r,q,e);q.slots[id]={foe,state:'active',terrainHint:e.terrainHint,...(nero(r)&&e.alternates?{alternates:e.alternates}:{} )};
   }
  }
  const v=q?.slots[id];
  if(!matches(v,foe.id)||v.caught||v.loss)continue;
  if(bindMethod(r)&&known(e)){
   if(!admissible(r,e,q)){if(used(r,e.location,known(e))){delete q.slots[id];if(!Object.keys(q.slots).length){delete s.ssRound;q=null;}changed=true;}continue;}
   if(v.terrainHint!==known(e)){v.terrainHint=known(e);lock(r,q,e);changed=true;}
  }
  if(nero(r)&&e.alternates){rememberEncounter(s,id,e);const key=JSON.stringify(e.alternates);if(JSON.stringify(v.alternates)!==key){v.alternates=e.alternates;changed=true;}}
  if(gen5(r)&&e.capturePending&&v.state!=='capture-pending'){v.state='capture-pending';changed=true;}
  if(e.result==='ko'||e.result==='fled'||nero(r)&&e.result==='lost'){v.detected=true;v.loss=e.result;v.state=e.result;changed=true;}
  else if(!e.capturePending&&foe.hp===0&&(!v.alternates||v.alternates.every(m=>m.hp===0))&&v.state!=='ko'){v.state='ko';changed=true;}
 }
 const current=c.battle===true&&c.opponents?.length===1&&c.location?c.opponents[0]:null;
 const active=current&&(c.wild===true||current.id===q?.slots[id]?.foe?.id)?current:null;

 // A confirmed capture always wins over a cursor change within the same sample.
 for(const m of added){
  if(shinyReserved(r,id,m.source))continue;
  if(m.kind!=='caught'||!m.location||unavailable(r,id,m)||gen5(r)&&(m.doubleBattle||doubleSeen(r,id,m.source)))continue;
  if(m.source&&!fresh(r,id,{id:m.source})&&!matches(q?.slots[id],m.source)){
   m.excluded=true;exclude(s,id,m.id);changed=true;continue;
  }
  if(m.source&&fresh(r,id,{id:m.source}))remember(s,id,{id:m.source});
  const recordMethod=bindMethod(r)&&!known(m)&&matches(q?.slots[id],m.source)?{...m,terrainHint:known(q.slots[id])}:m;
  if(!admissible(r,recordMethod,q)||!q&&!canOpen(r,recordMethod)){m.excluded=true;exclude(s,id,m.id);changed=true;continue;}
  if(!q)q=begin(r,recordMethod);
  const slot=q.slots[id];
  // The owned record may arrive after an inferred escape (nickname/PC
  // delay). It can correct that specific opponent only until confirmation.
  if(slot?.detected&&['fled',...(nero(r)?['lost']:[])].includes(slot.loss)&&matches(slot,m.source)&&
     options(slot).some(x=>x.species===m.species)&&q.location.id===m.location.id){
   delete slot.loss;delete slot.detected;
  }
  if(slot?.caught||slot?.loss||!slot&&!staticPair(r,q)&&Object.values(q.slots).some(v=>v.loss)||q.location.id!==m.location.id||
     slot?.foe&&!options(slot).some(x=>x.species===m.species)||slot?.foe&&m.source&&!matches(slot,m.source)){
   m.excluded=true;exclude(s,id,m.id);changed=true;continue;
  }
  lock(r,q,recordMethod);q.slots[id]={...slot,...(nero(r)&&slot?.alternates&&m.source?{foe:slot.alternates.find(x=>x.id===m.source)??slot.foe}:{}),caught:structuredClone(m),state:'caught'};changed=true;
 }
 if(active&&!shinyReserved(r,id,active.id)&&(!gen5(r)||!c.doubleBattle&&!doubleSeen(r,id,active.id))&&(!bindMethod(r)||!Array.isArray(c.encounters))&&fresh(r,id,active)&&!matches(q?.slots[id],active.id)){
  remember(s,id,active);changed=true;
  if(!q&&canOpen(r,{location:c.location}))q=begin(r,{location:c.location});
  if(q&&admissible(r,{location:c.location},q)&&!Object.values(q.slots).some(v=>v.loss)&&q.location.id===c.location.id&&!q.slots[id]?.foe&&!q.slots[id]?.caught&&!q.slots[id]?.loss)
   q.slots[id]={foe:active,state:'active'};
 }
 const side=q?.slots[id];
 if(side&&!side.caught&&!side.loss){
  // Never interpret absent packets, an unknown battle flag or a new foe as a confirmed loss.
  if(side.state==='ko'&&c.battle===false&&!side.alternates){side.loss='ko';changed=true;}
  const next=side.state==='capture-pending'?'capture-pending':active&&active.id===side.foe?.id&&active.hp===0&&!side.alternates?'ko':
   side.state==='ko'?'ko':c.battle===false||active&&active.id!==side.foe?.id?'ended':c.battle===null&&side.state==='active'?'uncertain':active&&side.foe?.id===active.id?'active':side.state;
  if(next!==side.state){side.state=next;changed=true;}
 }
 if(side?.caught&&s.ssFainted?.[id]?.[side.caught.id]&&!side.loss){side.loss='ko';changed=true;}
 if(s.ssAuto&&q&&r.capacity===3&&!staticPair(r,q)){
  const slots=Object.entries(q.slots),members={},outcomes={};
  for(const [pid,v] of slots){
   const m=v.caught||v.foe;
   if(!m)continue;
   members[pid]={...m,id:v.foe?.id||m.id};
   if(v.loss||v.caught)outcomes[pid]=v.loss||'caught';
  }
  const seen=new Set([...(s.ssSpecies||[]),...(s.ssPairs||[]).flatMap(x=>Object.values(x.members).map(m=>m.species))]);
  const reason=problem(r,q);
  q.failedValid=resolveSlots(q,members,seen,outcomes,pid=>{
   const v=q.slots[pid];
   if(v.caught){
    exclude(s,pid,v.caught.id);
    const old=s.ssRecords?.[pid]?.find(m=>m.id===v.caught.id);
    if(old)old.excluded=true;
   }
   delete q.slots[pid];changed=true;
  });
  const waiting=Object.keys(q.retry);
  if(waiting.length)s.ssReroll={reason:reason||s.ssReroll?.reason||'Attesa nuovi incontri',waiting};
  else delete s.ssReroll;
 }else if(s.ssAuto&&q){
  if(s.ssReroll&&q.slots[id]&&s.ssReroll.waiting.includes(id)){
   s.ssReroll.waiting=s.ssReroll.waiting.filter(x=>x!==id);changed=true;
   if(!s.ssReroll.waiting.length)delete s.ssReroll;
  }
  const reason=problem(r,q);
  if(reason&&!q.lossRequested&&(!shared(r)||roundMethod(q)!=='static')&&Object.values(q.slots).every(v=>v.loss||v.caught)){
   discardRound(r,q,reason);changed=true;
  }
 }
 if(changed)s.ssRevision=(s.ssRevision||0)+1;
 return changed;
}
export function roundCommand(r,p,d,now,live,link){
 const s=r.soul,id=p.id,q=s.ssRound,z=live?.context?.location;
 if(!s.ssFlow||!r.started||r.suspended||r.checkpoints?.pending||r.players.length!==(r.capacity??2)||
    r.players.some(x=>x.last==null||now-x.last>=8000))fail('Attendi entrambi i giocatori e la fine del checkpoint');
 if(d.revision!==(s.ssRevision||0)||d.round!==(q?.id??null))fail('Tentativo aggiornato. Controlla il tracker.');
 const side=q?.slots[id];
 if(d.op217==='open'){
  if(gen5(r)&&live?.context?.doubleBattle||nero(r)&&s.ssAuto||!z||q||d.zone!==z.id||!methods(r).some(k=>!used(r,z,k)))fail('Verifica il percorso e i metodi disponibili');
  const v=open(s,z);
  const foe=live.context.battle===true&&live.context.opponents?.length===1?live.context.opponents[0]:null;
  v.slots[id]={state:'active',...(foe?{foe}:{})};
  if(foe&&fresh(r,id,foe))remember(s,id,foe);
 }else if(d.op217==='caught'){
  if(!z||!q||z.id!==q.location.id||side?.caught||side?.loss||live.context.battle===true)fail('Controlla percorso, incontro e squadra');
  const m=live.party.find(m=>m.id===d.mon);
  const list=(s.ssRecords??={})[id]??=[],old=list.find(x=>x.id===d.mon);
  if(!m||m.hp<=0||!m.types?.length||s.ssFainted?.[id]?.[m.id]||unavailable(r,id,m)||
    old&&(old.doubleBattle||doubleSeen(r,id,old.source)||!['caught','obtained'].includes(old.kind)||old.location?.id!==z.id||unavailable(r,id,old)||old.species!==m.species)||
    side?.foe&&side.foe.species!==m.species||!old&&list.length>=256)fail('Cattura non verificabile o già utilizzata');
  if(nero(r)&&s.ssAuto&&(!side||!roundMethod(q)||used(r,q.location,roundMethod(q))||known(old)&&known(old)!==roundMethod(q)))fail('Cattura non verificabile per questo metodo');
  const member=old||{id:m.id,species:m.species,types:m.types,kind:'caught',location:z,manual:true};
  if(!old)list.push(member);
  else if(old.kind==='obtained')Object.assign(old,{kind:'caught',manual:true,types:m.types});
  q.slots[id]={...side,caught:structuredClone(member),state:'caught'};
 }else if(['ko','fled','lost'].includes(d.op217)){
  if(!q||nero(r)&&s.ssAuto&&!side||side?.caught||side?.loss||(!side&&z?.id!==q.location.id))fail('Nessun incontro da dichiarare perso in questa zona');
  q.slots[id]={...side,loss:d.op217,state:d.op217};
 }else{
  if(id!==r.host||!q)fail('Solo l’host può confermare');
  const members=Object.fromEntries(Object.entries(q.slots).filter(([,v])=>v.caught).map(([k,v])=>[k,v.caught]));
  const lost=q.lossRequested||Object.values(q.slots).some(v=>v.loss);
  const reason=problem(r,q);
  if(d.op217==='reroll'){
   if(!reason||q.lossRequested)fail('Reroll consentito solo per incontri incompatibili');
   if(s.ssAuto){discardRound(r,q,reason);s.ssRevision++;return;}
  }else if(d.op217==='ignore'){
   if(nero(r)&&roundMethod(q)&&roundMethod(q)!==d.method||!methods(r).includes(d.method)||!used(r,q.location,d.method))fail('Il metodo non è esaurito');
  }else{
   if(reason&&!q.lossRequested)fail(reason+' · Reroll necessario');
   if(!methods(r).includes(d.method)&&!((d.op217==='link'||s.ssAuto&&d.op217==='loss')&&d.method==='static'))fail('Metodo non valido');
   if(bindMethod(r)&&roundMethod(q)&&d.method!==roundMethod(q))fail('Il metodo non corrisponde all’incontro rilevato');
   if(bindMethod(r)&&!roundMethod(q)&&d.method==='static')fail('Incontro statico non rilevato');
   if(used(r,q.location,d.method))fail('Metodo già utilizzato in questa zona');
   if(d.op217==='loss'&&lost){
    if(shared(r)&&Object.values(q.slots).some(v=>!v.loss&&!v.caught))fail('Attendi la conferma di entrambi gli esiti');
    (s.ssLosses??=[]).push({id:q.id,location:q.location,method:d.method,at:now,members,result:'lost',
     outcomes:Object.fromEntries(Object.entries(q.slots).map(([k,v])=>[k,v.loss||v.state]))});
   }else if(d.op217==='link'&&!lost&&Object.keys(members).length===r.capacity){
    link({members:Object.fromEntries(Object.entries(members).map(([k,m])=>[k,m.id])),method:d.method});
   }else fail('Attendi la conferma di entrambi gli esiti');
  }
  if(d.op217!=='link')for(const [k,m] of Object.entries(members)){
   exclude(s,k,m.id);
   const record=s.ssRecords?.[k]?.find(v=>v.id===m.id);if(record)record.excluded=true;
  }
  delete s.ssRound;delete s.ssReroll;
 }
 s.ssRevision=(s.ssRevision||0)+1;
}
