import {closeRoute} from './route-capture.mjs';
// Adapt verified DS observations to the same tracker, validation and team rules as FireRed.
// The DS checkpoint ledger stays authoritative. This projection can be discarded after each call.
import {randomBytes} from 'node:crypto';
import {manualView,manualCommand} from './manual-tracker.mjs';
import {pairReasons,failed,terminal} from './manual-confirmations.mjs';
import {updateTeamOrder,formFields} from './manual-team.mjs';

const fail=message=>{throw Object.assign(Error(message),{status:409})};
const fields=(ids,get)=>Object.fromEntries(ids.map(id=>[id,get(id)]));
const member=(m,kind,zone=m.location)=>({...m,identity:m.id,kind,primary:m.types?.[0]??null,secondary:m.types?.[1]??null,zone});
const special=k=>['gift','egg','static'].includes(k);
const savedKind=k=>special(k)||k==='starter'?k:'wild';
const normalizePair=q=>({...q,zone:q.location,result:q.result||'caught',
 members:fields(Object.keys(q.members),id=>member(q.members[id],savedKind(q.method),q.location))});

export function dsModel(r,visible,enabled,now){
 const ledger=r.soul,ids=r.players.map(p=>p.id),q=enabled&&ledger.ssRound;
 const live=fields(ids,id=>visible(r,r.players.find(x=>x.id===id)));
 const players=r.players.map(p=>({...p,manualConnected:!!live[p.id]}));
 const s={ds:true,grassUnified:true,dsTall:['Nero','Nero 2'].includes(r.config.game),wildEnabled:enabled,
  pending:{},active:{},finished:{},outcomes:{},blocked:{},revision:ledger.ssRevision||0,
  zones:fields(ids,id=>live[id]?.context?.location??ledger.ssZones?.[id]??null),
  teams:fields(ids,id=>live[id]?.party.map(m=>member(m,'wild'))??null),
  pairs:(ledger.ssPairs||[]).map(normalizePair),lostAttempts:(ledger.ssLosses||[]).map(normalizePair),
  faintedIdentities:ledger.ssFainted??{},discarded:{},routes:{},obtainedSpecies:{},waitingPairs:[],
  specialPending:fields(ids,()=>[]),specialAttempts:[],eggs:{},rerollRequired:{},teamOrder:[...(ledger.ssTeamOrder||[])]};
 const model={...r,players,manualTracker:true,soul:{...ledger,manualTracker:s}};
 for(const n of ledger.ssSpecies||[])s.obtainedSpecies[n]=true;
 const linked=fields(ids,()=>new Set());
 for(const pair of s.pairs)for(const [id,m] of Object.entries(pair.members)){
  linked[id]?.add(m.identity);
  s.obtainedSpecies[m.species]=true;
  if(s.faintedIdentities[id]?.[m.identity])pair.fainted={...pair.fainted,[id]:true};
 }
 for(const pair of [...s.pairs,...s.lostAttempts]){
  if(special(pair.method))s.specialAttempts.push({id:pair.id,kind:pair.method,zone:pair.zone,result:pair.result,at:pair.at});
  if(pair.zone&&['grass','tallGrass','water'].includes(pair.method)){
   const row=s.routes['z:'+pair.zone.id]??={name:pair.zone.name,grass:false,tallGrass:false,water:false};
   row[!s.dsTall&&pair.method==='tallGrass'?'grass':pair.method]=true;
  }
 }
 s.specialAttempts.sort((a,b)=>a.at-b.at);
 const hasStarter=s.pairs.some(x=>x.method==='starter');
 for(const id of ids){
  const records=ledger.ssRecords?.[id]||[],excluded=new Set(ledger.ssExcluded?.[id]||[]);
  const eggs=new Set(records.filter(m=>m.kind==='egg').map(m=>m.id));
  for(const m of s.teams[id]||[])if(m.egg)eggs.add(m.id);else eggs.delete(m.id);
  s.eggs[id]=eggs.size;
  for(const m of records){
   if(m.doubleBattle||m.excluded||m.beforeWild)excluded.add(m.id);
   if(linked[id].has(m.id)||excluded.has(m.id))continue;
   if(['obtained','hatched'].includes(m.kind))s.specialPending[id].push({...member(m,m.kind==='obtained'?'gift':'egg'),result:'caught'});
   if(m.kind==='starter'&&!q&&!hasStarter){s.pending[id]=member(m,'starter');s.finished[id]='selected';}
  }
  s.discarded[id]=fields([...excluded],key=>key);
  const preview=live[id]?.context?.starterPreview;
  if(!q&&preview&&!s.pending[id]&&!s.teams[id]?.length&&!hasStarter)
   s.pending[id]=s.active[id]=member(preview,'starter',s.zones[id]);
 }
 for(const kind of ['gift','egg']){
  while(ids.length===r.capacity&&ids.every(id=>s.specialPending[id].some(m=>m.kind===kind))){
   const members=fields(ids,id=>{const a=s.specialPending[id];return a.splice(a.findIndex(m=>m.kind===kind),1)[0]});
   s.waitingPairs.push({id:ids.map(id=>members[id].identity).join(':'),members,finished:fields(ids,()=> 'caught'),specialKind:kind});
  }
 }
 for(const id of ledger.ssReroll?.waiting||[])s.rerollRequired[id]=true;
 if(q){
  const method=q.method??Object.values(q.slots).map(v=>v.caught?.terrainHint||v.terrainHint).find(Boolean)??null;
  const isStatic=method==='static';
  s.captureZone=q.location;
  for(const [id,v] of Object.entries(q.slots)){
   const raw=v.caught||v.foe;
   if(!raw)continue;
   const m=member(raw,isStatic?'static':'wild',q.location);
   m.id=v.foe?.id||raw.id;
   m.method=isStatic||ledger.routeCapture?null:method;
   if(!v.caught)delete m.identity;
   s.pending[id]=m;
   if(v.loss||v.caught){s.finished[id]=v.loss||'caught';s.outcomes[id]={...m,result:s.finished[id]};}
   else if(['active','ko','capture-pending'].includes(v.state))s.active[id]=m;
  }
  const keys=Object.keys(s.pending),full=keys.length===r.capacity;
  const incompat=pairReasons(model,s,s.pending).length>0;
  const loss=Object.values(s.finished).some(failed);
  s.lossRequested=q.lossRequested===true;
  s.failedValid=s.lossRequested||loss&&(!incompat||q.failedValid===true);
  s.skipRequested=q.skipRequested===true;
  if(r.capacity!==3&&!s.failedValid&&!isStatic&&full&&incompat){
   s.rerollRequired=fields(keys,id=>s.pending[id].id);s.blocked=fields(keys,()=>true);
  }
  const singleFailure=!isStatic&&loss&&(keys.length===1||r.capacity===3&&!full&&keys.every(id=>terminal(s.finished[id])));
  if(!(r.capacity===3&&Object.keys(s.rerollRequired).length)&&(singleFailure||full&&keys.every(id=>terminal(s.finished[id])))&&(!incompat||s.failedValid||isStatic)){
   const captureFailed=s.failedValid||isStatic&&incompat;
   s.waitingPairs.unshift({id:q.id,members:s.pending,finished:s.finished,lossRequested:s.lossRequested,captureFailed,singleFailure,...(isStatic?{specialKind:'static'}:{})});
   if(captureFailed)for(const id of keys)if(s.pending[id].identity)s.discarded[id][s.pending[id].id]=s.pending[id].identity;
   s.pending={};s.active={};s.finished={};s.failedValid=false;s.lossRequested=false;
  }else if(isStatic){
   for(const id of keys)s.specialPending[id].push({...s.pending[id],result:s.finished[id]||'active'});
   s.pending={};s.active={};s.finished={};s.failedValid=false;
  }
 }
 updateTeamOrder(model,s);
 return model;
}
export function dsView(r,visible,enabled,now){
 return {...manualView(dsModel(r,visible,enabled,now),now),ds:true};
}

export function dsCommand(r,p,d,now,visible,enabled){
 if(!r.started||!r.fixedRules||r.suspended||r.checkpoints?.pending||r.players.length!==(r.capacity??2)||
  r.players.some(x=>x.last==null||now-x.last>=8000))fail('Attendi entrambi i giocatori e la fine del checkpoint');
 const ledger=r.soul,q=ledger.ssRound,model=dsModel(r,visible,enabled,now),s=model.soul.manualTracker;
 if(d.revision!==s.revision)fail('Incontro aggiornato');
 const entry=s.waitingPairs.find(x=>x.id===d.pairId);
 if(d.action==='repairLink'){
  if(q||Object.keys(s.pending).length)fail('Completa prima la coppia in corso');
  for(const {id} of r.players){
   const m=s.teams[id]?.find(v=>v.identity===d.members?.[id]);
   if(!m||m.egg||!m.primary||!(m.hp>0)||s.faintedIdentities[id]?.[m.identity])fail('Pokémon non presente nella squadra');
  }
 }
 if(d.action==='loseLive'&&(!q||s.failedValid&&!d.resolveMissing||d.resolveMissing&&Object.values(q.slots).some(v=>v.state==='capture-pending')))fail('Ricontrolla l’incontro in corso');
 if(d.action==='confirmWaiting'&&(!entry||d.result!=='lost'&&Object.values(entry.members).some(m=>!m.primary)))fail('Coppia in sospeso non confermabile');
 // Run the same command against the projection first. Rejected actions cannot modify the DS ledger.
 manualCommand(model,p,d,now);
 if(d.action==='loseLive'||d.action==='skip'){
  if(d.action==='skip')q.skipRequested=true;
  else{
   q.lossRequested=true;delete q.skipRequested;delete ledger.ssReroll;
   if(d.resolveMissing&&r.capacity===3&&Object.keys(q.slots).length<3&&Object.values(q.slots).every(v=>v.caught))Object.values(q.slots)[0].loss='lost';
   if(d.resolveMissing)for(const v of Object.values(q.slots))if(!v.loss&&(!v.caught||Object.keys(q.slots).length===1)){
    v.loss='lost';v.state='lost';
   }
  }
 }else{
  const repair=d.action==='repairLink',result=repair?'caught':d.result??'caught';
  const members=repair?s.pairs.at(-1).members:entry.members;
  const ids=Object.keys(members),method=repair?(s.pairs.length===1&&r.players.every(x=>s.teams[x.id]?.length===1)?'starter':'repair'):entry.specialKind||d.method;
  const owned=fields(ids,id=>{
   const m=members[id];
   return {id:m.identity||m.id,species:m.species,types:[m.primary,m.secondary].filter(Boolean),...(r.hgTracker264===true?{...formFields(m),...(Number.isInteger(m.form)?{form:m.form}:{})}:{}),
    kind:method==='starter'?'starter':method==='egg'?'hatched':method==='gift'?'obtained':'caught',location:m.zone??null};
  });
  const location=repair?null:members[r.host]?.zone||Object.values(members)[0]?.zone;
  const item={id:repair?randomBytes(12).toString('hex'):entry.id,location,method,members:owned,at:now};
  if(result==='caught'){
   if((ledger.ssPairs||[]).length>=256)fail('Registro pieno');
   (ledger.ssPairs??=[]).push(item);
  }else{
   if(result==='lost')(ledger.ssLosses??=[]).push({...item,result,outcomes:entry.finished});
   for(const id of ids)if(members[id].identity){
    const key=members[id].identity,list=(ledger.ssExcluded??={})[id]??=[];
    if(!list.includes(key))list.push(key);
    const old=ledger.ssRecords?.[id]?.find(m=>m.id===key);
    if(old)old.excluded=true;
   }
  }
  if(q&&entry?.id===q.id){if(!entry.specialKind&&['caught','lost'].includes(result))closeRoute(ledger);delete ledger.ssRound;delete ledger.ssReroll;}
 }
 ledger.ssRevision=(ledger.ssRevision||0)+1;
}
