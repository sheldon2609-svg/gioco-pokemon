import {closeRoute} from './route-capture.mjs';
import {shinyIdentity} from './shiny-bonus.mjs';
import {availableWildMethods,discardExhaustedQueue,ignoreUnknownUsed} from './manual-wild-policy.mjs';
import {obtainedSet,reconcileSpecies} from './manual-species.mjs';
// FIX 11: preserve encounter identities independently of the live cursor.
const validId=x=>typeof x==='string'&&/^[a-f0-9]{16}$/.test(x);
const ownedId=(s,key)=>s?.ds===true?typeof key==='string'&&/^[a-f0-9]{64}$/.test(key):validId(key);
const fail=s=>{throw Object.assign(Error(s),{status:409});};
const queue=s=>s.waitingPairs??=[];
const full=(r,m)=>r.players.length===r.capacity&&r.players.every(p=>m[p.id]);
export function pairReasons(r,s,members){
 const mons=Object.values(members),rules=r.config.rules,used=obtainedSet(s),reasons=[];
 if(rules.duplicates&&mons.some(m=>used.has(m.species)))reasons.push('Specie già registrata');
 if(rules.sharedReroll&&new Set(mons.map(m=>m.species)).size!==mons.length)reasons.push(r.capacity===3?'Stessa specie nella tripletta':'Stessa specie nella coppia');
 if(rules.typeClause&&new Set(mons.map(m=>m.primary)).size!==mons.length)reasons.push('Stesso tipo primario');
 if(new Set(mons.map(m=>m.kind)).size>1)reasons.push('Categorie di incontro diverse');
 return reasons;
}
const complete=(r,q)=>full(r,q.members)&&r.players.every(p=>ownedId(r.soul?.manualTracker,q.members[p.id]?.identity)&&['caught','selected'].includes(q.finished[p.id]));
export const terminal=v=>['caught','selected','ko','fled','lost'].includes(v);
export const failed=v=>['ko','fled','lost'].includes(v);
const done=(r,q)=>full(r,q.members)&&r.players.every(p=>terminal(q.finished[p.id]));
const retainedSpecial=q=>['gift','egg'].includes(q.specialKind);
const permanentFailure=(r,s,q)=>q.specialKind==='static'&&(q.captureFailed||q.skip||pairReasons(r,s,q.members).length>0||Object.values(q.finished).some(failed))||!!q.lossRequested;
// Keep only individual identities of accidental catches, never a skipped pair or a species blacklist.
export function rememberDiscard(s,q,legacy=false){
 for(const [id,m] of Object.entries(q.members)){if(!legacy&&q.finished?.[id]!=='caught'&&!(q.lossRequested&&validId(m.identity)))continue; if(!m.id)continue;const entries=(s.discarded??={})[id]??={};entries[m.id]=validId(m.identity)?m.identity:entries[m.id]??null;}
}
export function discardedIdentity(s,id,key){return ownedId(s,key)&&Object.values(s.discarded?.[id]||{}).includes(key);}
export function bindDiscarded(s,id,end,key){const entries=s.discarded?.[id];if(end.kind!=='wild'||!entries||!Object.hasOwn(entries,end.id)||!validId(key)||entries[end.id])return false;entries[end.id]=key;return true;}
const reset=s=>{if(s.retry){s.retry={};s.kept={};s.rerollRequired={};}s.pending={};s.finished={};s.blocked={};s.skipRequested=false;s.failedValid=false;s.lossRequested=false;s.rerollEligible={};s.revision++;};
function finish(r,s,q,now,result='caught',method=null){
 const zone=q.members[r.host]?.zone||Object.values(q.members).find(m=>m.zone)?.zone||null;
 const consumes=result==='caught'||(r.fixedRules&&result==='lost');
 const wild=Object.values(q.members).every(m=>m.kind==='wild');
 const hostMon=q.members[r.host]||Object.values(q.members)[0];
 if(r.soul.routeCapture&&wild&&consumes&&(!zone||zone.id!==r.soul.routeCapture.zone?.id||
    Object.values(q.members).some(m=>m.zone?.id!==zone.id)))fail('Tentativo fuori percorso');
 if(r.fixedRules&&consumes&&wild&&zone&&method&&!availableWildMethods(s,hostMon).includes(method))fail('Metodo già consumato o diverso dal metodo rilevato');
 if(q.specialKind&&method!==null)fail('Gli incontri speciali non consumano i metodi del percorso');
 if(r.fixedRules&&consumes&&wild&&zone&&!method)fail('Scegli il metodo di cattura');
 if(result==='caught'&&s.pairs.length>=2000)fail('Registro pieno');
 if(consumes&&method!==null){if(!r.config.rules.onePerRoute||!zone||!['grass','water',...(s.dsTall?['tallGrass']:[])].includes(method))fail('Metodo di cattura non valido');const k='z:'+zone.id,row=s.routes[k]??={name:zone.name,grass:false,tallGrass:false,water:false};if(r.fixedRules&&row[method])fail('Tentativo già consumato in questa zona');row[method]=true;s.activeRoute=zone.name;if(wild&&!s.ds)closeRoute(r.soul);}
 if(q.specialKind&&result!=='skipped'){const attempts=s.specialAttempts??=[];if(attempts.length>=2000)fail('Registro speciale pieno');attempts.push({id:q.id,kind:q.specialKind,result,zone,at:now});}
 if(result==='lost'){const losses=s.lostAttempts??=[];losses.push({id:q.id,result:'lost',at:now,members:structuredClone(q.members),zone,method});if(losses.length>2000)losses.shift();}
 if(result!=='caught'){rememberDiscard(s,q);const i=queue(s).indexOf(q);if(i>=0)queue(s).splice(i,1);s.revision++;discardExhaustedQueue(r,s);return;}
 s.pairs.push({id:q.id,result,at:now,members:structuredClone(q.members),finished:structuredClone(q.finished||{}),zone,method});
 reconcileSpecies(s);
 const i=queue(s).indexOf(q);if(i>=0)queue(s).splice(i,1);
 s.revision++;discardExhaustedQueue(r,s);
}
function auto(r,s,q,now){
 if(r.fixedRules&&Object.values(q.members).every(m=>m.kind==='wild')&&(done(r,q)||q.singleFailure)){
  if(q.skip&&!q.lossRequested){finish(r,s,q,now,'skipped');return true;}
  if(Object.values(q.finished).some(failed)||q.lossRequested)rememberDiscard(s,q);
  return false;
 }
 if(done(r,q)&&Object.values(q.members).every(m=>m.kind==='wild')&&(Object.values(q.finished).some(failed)||((q.skip||pairReasons(r,s,q.members).length)&&!Object.values(q.finished).some(v=>v==='caught')))){finish(r,s,q,now,'skipped');return true;}
 if(complete(r,q)&&Object.values(q.members).every(m=>m.kind==='starter')&&!pairReasons(r,s,q.members).length){finish(r,s,q,now);return true;}
 return false;
}
export function archiveReady(r,s,now,force=false){
 if(r.capacity===3&&Object.keys(s.rerollRequired||{}).length&&!s.failedValid)return false;
 const singleFailure=r.fixedRules&&(Object.keys(s.pending).length===1||r.capacity===3&&s.failedValid&&Object.keys(s.pending).length<3&&Object.keys(s.pending).every(id=>terminal(s.finished?.[id])))&&Object.values(s.pending).every(m=>m.kind==='wild')&&Object.values(s.finished||{}).some(failed);
 if((!full(r,s.pending)&&!singleFailure)||!Object.values(s.finished||{}).some(terminal))return false;
 const q={id:s.revision,members:structuredClone(s.pending),finished:structuredClone(s.finished||{}),at:now,singleFailure:!!singleFailure,captureFailed:!!(r.fixedRules&&s.failedValid),lossRequested:!!s.lossRequested,skip:Object.values(s.pending).every(m=>m.kind==='wild')&&(r.fixedRules?(!s.failedValid&&(!!s.skipRequested||Object.keys(s.blocked||{}).length>0||Object.keys(s.rerollRequired||{}).length>0||pairReasons(r,s,s.pending).length>0)):(Object.values(s.finished||{}).some(failed)||Object.keys(s.blocked||{}).length>0||pairReasons(r,s,s.pending).length>0))};
 if(!force&&!singleFailure&&!complete(r,q)&&(!done(r,q)||Object.values(q.members).some(m=>m.kind==='starter')))return false;
 if(r.players.some(p=>validId(q.members[p.id]?.identity)&&[...s.pairs,...queue(s)].some(x=>x.members[p.id]?.identity===q.members[p.id]?.identity)))return false;
 if(queue(s).length>=2000)return false;
 queue(s).push(q);reset(s);auto(r,s,q,now);return true;
}
export function updateArchived(r,s,id,end,result,key,now){
 const q=queue(s).find(q=>q.members[id]?.id===end.id);if(!q)return false;
 const m=q.members[id];if(r.capacity===3&&m.identity&&['caught','selected'].includes(q.finished[id]))return false;
 if(m.species!==end.species||m.kind!==end.kind)return false;
 let changed=false;
 if(q.finished[id]!==result){q.finished[id]=result;changed=true;if(r.fixedRules&&failed(result)&&!q.skip)q.captureFailed=true;}
 if(['caught','selected'].includes(result)&&validId(key)&&!m.identity&&![...s.pairs,...queue(s).filter(x=>x!==q),{members:s.pending}].some(x=>x.members[id]?.identity===key)){m.identity=key;changed=true;}
 if(changed)s.revision++;
 return auto(r,s,q,now)||changed;
}
export function waitingView(r,s){
 return queue(s).map(q=>{const keep=retainedSpecial(q),permanent=permanentFailure(r,s,q),reasons=pairReasons(r,s,q.members);const hostMon=q.members[r.host]||Object.values(q.members)[0];return {...q,availableMethods:availableWildMethods(s,hostMon),ready:complete(r,q)&&(keep||!q.skip&&!permanent&&!reasons.length)&&!Object.values(q.finished).some(failed),readyLost:!!(r.fixedRules&&!keep&&(done(r,q)||q.singleFailure)&&(permanent||!q.skip&&Object.values(q.finished).some(failed))),readySkip:!q.specialKind&&!permanent&&done(r,q)&&!!(q.skip||(!r.fixedRules&&reasons.length))&&Object.values(q.members).every(m=>m.kind==='wild'),reasons};});
}
export function provisionalPairs(s){return queue(s).filter(q=>!q.captureFailed&&!q.singleFailure).map(q=>({id:q.id,result:'pending',members:q.members}));}
export function confirmWaiting(r,s,d,now){
 const q=queue(s).find(q=>q.id===d.pairId);
 if(!q||!r.players.every(p=>p.last!==null&&now-p.last<8000))fail('Coppia in sospeso non confermabile');
 const result=d.result==='lost'&&!r.fixedRules?'skipped':d.result??'caught',view=waitingView(r,s).find(x=>x.id===q.id);
 if(result==='ignored'){if(r.soul.routeCapture)fail('Scegli un metodo disponibile');if(!(view.ready||view.readyLost)||!ignoreUnknownUsed(r,s,q,d.method))fail('Puoi ignorare soltanto un metodo non rilevato e già consumato');return;}
 if(!((result==='caught'&&view.ready)||(result==='lost'&&view.readyLost)||(result==='skipped'&&view.readySkip)))fail('Esito della coppia non confermabile');
 finish(r,s,q,now,result,result==='skipped'?null:d.method??null);
}
export function loseLive(r,s){
 if(r.capacity===3&&Object.keys(s.rerollRequired||{}).length)fail('Attendi i nuovi incontri');
 if(!r.fixedRules||!Object.values(s.pending).length||Object.values(s.pending).some(m=>m.kind!=='wild'))fail('Nessuna cattura in corso');
 s.lossRequested=true;s.failedValid=true;s.skipRequested=false;s.rerollRequired={};s.blocked={};s.revision++;
}
export function skipLive(r,s,now){
 if(!full(r,s.pending)||Object.values(s.pending).some(m=>m.kind!=='wild')||(r.fixedRules&&s.failedValid)||(!Object.keys(s.blocked||{}).length&&!pairReasons(r,s,s.pending).length&&!Object.values(s.finished||{}).some(failed)))fail('Skip consentito soltanto per coppie incompatibili');
 if(!r.players.every(p=>terminal(s.finished?.[p.id]))){s.skipRequested=true;for(const p of r.players)s.blocked[p.id]=true;s.revision++;return;}
 const q={id:s.revision,members:structuredClone(s.pending),finished:structuredClone(s.finished||{}),skip:true};finish(r,s,q,now,'skipped');reset(s);
}
export function repairLink(r,s,d,now){
 if(!d.members||!r.players.every(p=>p.manualConnected===true&&p.last!==null&&now-p.last<8000))fail('Squadre non sincronizzate');
 const members={};
 for(const p of r.players){
  const key=d.members[p.id],m=s.teams?.[p.id]?.find(m=>m.identity===key);
  if(!ownedId(s,key)||!m||r.capacity===3&&(!(m.hp>0)||m.egg||s.faintedIdentities?.[p.id]?.[key]))fail('Pokémon non presente nella squadra');
  if(shinyIdentity(r,p.id,key)||discardedIdentity(s,p.id,key)||(s.specialPending?.[p.id]||[]).some(e=>e.identity===key)||[...s.pairs,...queue(s),{members:s.pending}].some(q=>q.members[p.id]?.identity===key))fail('Pokémon già associato a una coppia');
  members[p.id]={...m,kind:'wild',level:null,zone:null};
 }
 if(pairReasons(r,s,members).length)fail(pairReasons(r,s,members).join(' · '));
 finish(r,s,{id:s.revision,members},now);
}
