import {moved} from './route-capture.mjs';
import {resolveSlots} from './link-policy.mjs';
import {observeShiny,shinyReserved} from './shiny-bonus.mjs';
import {wildEnabled,ignoreWild} from './manual-wild-policy.mjs';
import {archiveReady,updateArchived,waitingView,confirmWaiting,repairLink,skipLive,terminal,failed,rememberDiscard,bindDiscarded,pairReasons,loseLive} from './manual-confirmations.mjs';
import {observeSpecial,specialView,specialCompatibility} from './manual-special.mjs';
import {obtainedSet,reconcileSpecies} from './manual-species.mjs';
import {bindIdentity,observeTeam,updateTeamOrder,teamView,recordSharedFaint} from './manual-team.mjs';
const types=new Set(['normal','fighting','flying','poison','ground','rock','bug','ghost','steel','fire','water','grass','electric','psychic','ice','dragon','dark']);
const methods=new Set(['grass','water']);
const fail=s=>{throw Object.assign(Error(s),{status:409});};
const owns=(o,k)=>Object.hasOwn(o,k);
export function cleanZone(z){return z&&Number.isInteger(z.id)&&z.id>=0&&z.id<255&&typeof z.name==='string'&&z.name.length<=60&&/^[\p{L}\p{N} ._'-]+$/u.test(z.name)?{id:z.id,name:z.name}:null;}
import {formFields} from './manual-team.mjs';
export function cleanEncounter(x,expanded=false){if(!x||!/^([a-f0-9]{32})$/.test(x.id)||!Number.isInteger(x.species)||!(expanded?x.species>=1&&x.species<=1025:((x.species>=1&&x.species<=251)||(x.species>=277&&x.species<=411)))||!Number.isInteger(x.level)||x.level<1||x.level>100||!(types.has(x.primary)||expanded&&x.primary==='fairy'))return null;return {...(expanded?formFields(x):{}),id:x.id,species:x.species,level:x.level,primary:x.primary,secondary:(types.has(x.secondary)||expanded&&x.secondary==='fairy')&&x.secondary!==x.primary?x.secondary:null,kind:['starter','gift','egg','static'].includes(x.kind)?x.kind:'wild',...(x.method==='tallGrass'?{method:'grass'}:methods.has(x.method)?{method:x.method}:{}),zone:cleanZone(x.zone)};}
function state(r){const s=r.soul.manualTracker??={pending:{},seen:{},pairs:[],routes:{},blocked:{},revision:0};if(r.config.expandedProfile==='expanded-118-room-v1')s.expanded=true;if(!s.grassUnified){for(const row of Object.values(s.routes||{}))if(row.tallGrass)row.grass=true;
 for(const q of [...s.pairs,...(s.waitingPairs||[]),...(s.lostAttempts||[]),{members:s.pending}]){
  if(q.method==='tallGrass')q.method='grass';
  for(const mon of Object.values(q.members))if(mon.method==='tallGrass')mon.method='grass';
 }
 s.grassUnified=true;}
 if(s.pairs.some(q=>q.result!=='caught')){for(const q of s.pairs.filter(q=>q.result!=='caught'))rememberDiscard(s,q,true);s.pairs=s.pairs.filter(q=>q.result==='caught');}if(!s.obtainedSpecies)reconcileSpecies(s);return s;}
export function manualView(r,now){const s=state(r),rules=r.config.rules,players=r.players,mons=players.map(p=>s.pending[p.id]).filter(Boolean),used=obtainedSet(s);const reasons=[];
 if(rules.duplicates&&mons.some(m=>used.has(m.species)))reasons.push('Specie già registrata');
 if(rules.sharedReroll&&new Set(mons.map(m=>m.species)).size!==mons.length)reasons.push(r.capacity===3?'Stessa specie nella tripletta':'Stessa specie nella coppia');
 if(rules.typeClause&&new Set(mons.map(m=>m.primary)).size!==mons.length)reasons.push('Stesso tipo primario');
 if(new Set(mons.map(m=>m.kind)).size>1)reasons.push('Starter e selvatici non formano una coppia');
 const failedAttempt=!!(r.fixedRules&&s.failedValid);if(s.lossRequested||mons.every(m=>m.kind==='wild')&&Object.values(s.finished||{}).some(failed))reasons.push(failedAttempt?'Tentativo fallito · cattura persa':'Incontro fallito · reroll');
 const full=players.length===r.capacity&&mons.length===r.capacity,blocked=Object.keys(s.blocked).length>0||Object.keys(s.rerollRequired||{}).length>0;
 const gate=r.soul.routeCapture;
 return {version:12,...(gate?{routeCapture:{zone:gate.zone,serial:gate.serial,ready:r.players.every(x=>x.routeClient),current:s.ds?s.zones?.[r.host]:gate.hostZone??null}}:{}),wildEnabled:gate?!!gate.zone:wildEnabled(r,s),lostAttempts:s.lostAttempts||[],rerollRequired:s.rerollRequired||{},specialPending:specialView(s),specialCompatibility:specialCompatibility(r,s),specialAttempts:s.specialAttempts||[],eggs:s.eggs||{},failedAttempt,duplicateByPlayer:Object.fromEntries(players.map(p=>[p.id,!!(rules.duplicates&&s.active?.[p.id]&&used.has(s.active[p.id].species))])),waitingPairs:waitingView(r,s),team:teamView(r,s,now),pending:s.pending,active:s.active||{},finished:s.finished||{},outcomes:s.outcomes||{},zones:s.zones||{},zone:gate?(gate.zone??s.zones?.[r.host]??null):s.captureZone||s.zones?.[r.host]||null,pairs:s.pairs,routes:s.routes,activeRoute:s.activeRoute??null,revision:s.revision,blocked:s.blocked,skipRequested:!!s.skipRequested,status:reasons.length||blocked?'invalid':full?'valid':'waiting',reasons:reasons.length?reasons:blocked?['Attesa dei nuovi incontri']:[],};}
function refreshRetries(r,s){
 if(r.capacity!==3||s.failedValid||!Object.values(s.pending).every(m=>m.kind==='wild'))return;
 const lost=resolveSlots(s,s.pending,obtainedSet(s),s.finished||{},id=>{
  const m=s.pending[id];
  ((s.discarded??={})[id]??={})[m.id]=m.identity??null;
  const ignored=(s.ignoredWild??={})[id]??=[];
  if(!ignored.includes(m.id))ignored.push(m.id);
  delete s.pending[id];delete s.finished[id];delete s.active?.[id];delete s.outcomes?.[id];
  s.revision++;
 });
 s.failedValid=lost;s.blocked={};s.rerollRequired={...s.retry};
}
export function observeManual(r,p,value){const m=cleanEncounter(value,r.config.expandedProfile==='expanded-118-room-v1');if(!m)return false;if(r.soul.routeCapture&&m.kind==='wild')delete m.method;const s=state(r),revision=s.revision;if(shinyReserved(r,p.id,m.id)||ignoreWild(r,s,p.id,m))return s.revision!==revision;if(s.seen[p.id]===m.id)return false;s.seen[p.id]=m.id;s.pending[p.id]=m;delete s.blocked[p.id];if(m.kind==='wild'&&s.rerollRequired?.[p.id]&&s.rerollRequired[p.id]!==m.id)delete s.rerollRequired[p.id];s.revision++;
 if(r.capacity===3){refreshRetries(r,s);return true;}
 const v=manualView(r);if(m.kind!=='starter'&&r.config.rules.sharedReroll&&r.players.length===r.capacity&&r.players.every(x=>s.pending[x.id])&&!v.failedAttempt&&v.reasons.some(x=>x!=='Attesa dei nuovi incontri')&&!Object.keys(s.blocked).length&&!Object.keys(s.rerollRequired||{}).length){s.rerollRequired=Object.fromEntries(r.players.map(x=>[x.id,s.pending[x.id].id]));for(const x of r.players)s.blocked[x.id]=true;}
 return true;}
export function observeManualState(r,p,value,now=Date.now()){
 const s=state(r),id=p.id;
 const frlg=r.config.game==='Rosso Fuoco'&&r.config.expandedProfile==='expanded-118-room-v1';
 // Expanded FRLG may publish a previous terminal outcome and a new cursor
 // in the same poll. Resolve the old encounter before considering the new one.
 if(frlg&&value?.ended?.id&&value?.active?.id&&value.ended.id!==value.active.id&&terminal(value.ended.result)){
  const a=observeManualState(r,p,{...value,active:null},now);
  const b=observeManualState(r,p,{...value,ended:null},now);
  return a||b;
 }
 s.active??={};s.finished??={};s.zones??={};s.outcomes??={};s.rerollEligible??={};let changed=observeTeam(r,s,p,value);
 if(changed&&reconcileSpecies(s))changed=true;
 const z=cleanZone(value?.zone);
 if(r.soul.routeCapture&&id===r.host)r.soul.routeCapture.hostZone=z;
 if(z&&JSON.stringify(s.zones[id])!==JSON.stringify(z)){s.zones[id]=z;if(id===r.host&&!s.pending[id])s.captureZone=z;changed=true;}
 let rawM=cleanEncounter(value?.active,s.expanded),rawEnd=cleanEncounter(value?.ended,s.expanded),result=value?.ended?.result;
 if((r.capacity===3||frlg)&&rawM?.kind==='starter'&&s.pairs.some(q=>q.members[id]?.kind==='starter'))rawM=null;
 if(frlg&&rawM?.kind==='wild'&&[...s.pairs,...(s.lostAttempts||[])].some(q=>q.members[id]?.id===rawM.id))rawM=null;
 if(r.capacity===3&&s.pending[id]?.kind==='starter'&&s.finished[id]==='selected'&&rawM?.id!==s.pending[id].id)rawM=null;
 if(r.soul.routeCapture)for(const m of [rawM,rawEnd])if(m?.kind==='wild')delete m.method;
 const marked=x=>!!x&&s.markedStatic?.[id]?.[x.id]===true;
 const manualSpecial=[...(Array.isArray(value?.specialEvents)?value.specialEvents:[])];
 if(marked(rawM))manualSpecial.push({...rawM,kind:'static',result:'active'});
 if(marked(rawEnd))manualSpecial.push({...rawEnd,kind:'static',result,identity:value.ended.identity});
 const rev=s.revision;const oldDiscard=s.discarded?.[id]?.[rawEnd?.id];
 if(observeShiny(r,p,marked(rawM)||value?.active?.kind!=='wild'?null:rawM,rawEnd?.kind==='wild'&&{...rawEnd,result,identity:value.ended.identity},now))changed=true;
 const knownFrlgEnd=frlg&&rawEnd?.kind==='wild'&&(s.pending[id]?.id===rawEnd.id||(s.waitingPairs||[]).some(q=>q.members[id]?.id===rawEnd.id));
 const ignoredEnd=shinyReserved(r,id,rawEnd?.id)||(!knownFrlgEnd&&ignoreWild(r,s,id,rawEnd,result,value?.ended?.identity));
 // Short fights at high speed can fall entirely between two relay polls.
 // Reconstruct only a validated missing side, never a new standalone round.
 if(r.fixedRules&&!ignoredEnd&&!marked(rawEnd)&&rawEnd?.kind==='wild'&&terminal(result)&&
    !s.pending[id]&&s.seen[id]!==rawEnd.id&&(Object.values(s.pending).some(m=>m.kind==='wild')||frlg&&!!r.soul.routeCapture?.zone&&r.soul.routeCapture.zone.id===rawEnd.zone?.id)&&
    ![...s.pairs,...(s.waitingPairs||[]),...(s.lostAttempts||[])].some(q=>q.members[id]?.id===rawEnd.id)){
  changed=observeManual(r,p,rawEnd)||changed;
 }
 const ignoredM=shinyReserved(r,id,rawM?.id)||ignoreWild(r,s,id,rawM);
 if(s.revision!==rev||oldDiscard!==s.discarded?.[id]?.[rawEnd?.id])changed=true;
 // A suppressed sample must not erase a separate valid pending encounter.
 const m=marked(rawM)||ignoredM?null:rawM,end=marked(rawEnd)||ignoredEnd?null:rawEnd;
 if(ignoredM&&s.pending[id]?.id===rawM.id&&!s.finished[id]){delete s.pending[id];delete s.blocked[id];delete s.rerollEligible[id];s.revision++;changed=true;}
 if(m){if(s.active[id]?.id!==m.id){s.active[id]=m;changed=true;}if(s.seen[id]!==m.id){if(s.pending[id]?.id!==m.id&&s.finished[id]&&archiveReady(r,s,now,true))changed=true;if(!s.finished[id]||!s.pending[id]){delete s.finished[id];delete s.outcomes[id];changed=observeManual(r,p,m)||changed;delete s.rerollEligible[id];if(Object.keys(s.pending).length===r.capacity&&manualView(r).status==='valid')s.rerollEligible={};}if(m.kind==='wild'&&id===r.host&&m.zone)s.captureZone=m.zone;}}
 else if(s.active[id]){delete s.active[id];changed=true;}
 if(end&&s.pending[id]?.id===end.id&&!(r.capacity===3&&s.pending[id].identity&&['caught','selected'].includes(s.finished[id]))&&s.finished[id]!==result&&(!r.fixedRules||end.kind!=='wild'||terminal(result))){if(terminal(result)){s.outcomes[id]={...end,result};const lone=Object.keys(s.pending).length===1;const invalid=manualView(r).status==='invalid'||s.rerollEligible[id]===end.id;if(r.capacity!==3&&r.fixedRules&&end.kind==='wild'&&failed(result)&&!s.skipRequested&&!Object.keys(s.blocked||{}).length&&!Object.keys(s.rerollRequired||{}).length&&!pairReasons(r,s,s.pending).length)s.failedValid=true;if(r.capacity!==3&&r.fixedRules&&end.kind==='wild'&&failed(result)&&Object.keys(s.rerollRequired||{}).length&&!s.lossRequested)s.rerollRequired[id]=end.id;if(!r.fixedRules&&end.kind==='wild'&&failed(result)&&!s.skipRequested&&(lone||(invalid&&!r.config.rules.sharedReroll&&!Object.values(s.finished).some(failed)))&&!Object.values(s.finished).includes('caught')){for(const [other,entry] of Object.entries(s.pending))if(other!==id)s.rerollEligible[other]=entry.id;delete s.pending[id];delete s.finished[id];delete s.blocked[id];delete s.rerollEligible[id];}else{s.finished[id]=result;}}else if(!(r.fixedRules&&end.kind==='wild')){delete s.pending[id];delete s.finished[id];}s.revision++;changed=true;}
 // A cursor that disappears without a validated starter selection is not a capture.
 if(!m&&!end&&!ignoredM&&!ignoredEnd&&s.pending[id]&&!s.finished[id]&&!(r.fixedRules&&s.pending[id].kind==='wild')){delete s.pending[id];s.revision++;changed=true;}
 if(end&&bindIdentity(s,id,{...end,result,identity:value.ended.identity}))changed=true;
 if(end&&result==='caught'&&bindDiscarded(s,id,end,value.ended.identity))changed=true;
 if(reconcileSpecies(s))changed=true;
 if(end&&r.capacity===3&&s.pending[id]?.id===end.id)refreshRetries(r,s);
 if(end&&updateArchived(r,s,id,end,result,value.ended.identity,now))changed=true;
 if(archiveReady(r,s,now))changed=true;
 if(frlg)for(const peer of r.players){const a=s.active[peer.id];if(a?.kind==='starter'&&s.pairs.some(q=>q.members[peer.id]?.kind==='starter')){delete s.active[peer.id];changed=true;}}
 if(moved(r,p,z))changed=true;
 if(r.fixedRules&&observeSpecial(r,s,p,{...value,specialEvents:manualSpecial.slice(-256)},v=>cleanEncounter(v,s.expanded),now))changed=true;
 if(reconcileSpecies(s))changed=true;
 if(recordSharedFaint(r,s,now))changed=true;
 if(updateTeamOrder(r,s))changed=true;
 return changed;
}
export function manualCommand(r,p,d,now){if(p.id!==r.host)fail('Solo l’host può confermare');if(!r.started||!r.manualTracker)fail('Tracker non disponibile');const s=state(r);
 if(d.action==='enableWild'){if(!r.fixedRules||d.enabled!==true)fail('Gli incontri possono essere soltanto attivati');if(r.checkpoints?.pending)fail('Attendi la conclusione del checkpoint');if(!wildEnabled(r,s)){s.wildEnabled=true;s.revision++;}return;}
 if(d.action==='loseLive'){
  if(d.revision!==undefined&&d.revision!==s.revision)fail('Incontro aggiornato');
  if(d.resolveMissing===true&&(d.revision!==s.revision||Object.keys(s.active||{}).length))fail('Ricontrolla l’incontro in corso');
  loseLive(r,s);
  if(d.resolveMissing!==true){archiveReady(r,s,now);return;}
  for(const [key,m] of Object.entries(s.pending))if(m.kind==='wild'&&!s.finished[key])s.finished[key]='lost';
  if((Object.keys(s.pending).length===1||r.capacity===3&&Object.keys(s.pending).length<3&&Object.values(s.finished).every(x=>x==='caught'))&&Object.values(s.finished)[0]==='caught')s.finished[Object.keys(s.pending)[0]]='lost';
  archiveReady(r,s,now);return;
 }
 if(d.action==='markStatic'){
  const target=r.players.find(x=>x.id===d.playerId),m=target&&s.active?.[target.id];
  if(!r.fixedRules||!target||m?.kind!=='wild'||s.pending[target.id]?.id!==m.id||Object.keys(s.finished||{}).length||s.failedValid||s.skipRequested)fail('Classifica lo statico mentre l’incontro è ancora in corso, prima di ogni esito');
  const marks=(s.markedStatic??={})[target.id]??={};marks[m.id]=true;delete s.active[target.id];delete s.pending[target.id];s.blocked={};s.rerollEligible={};s.revision++;
  if(r.capacity===3){s.retry={};s.kept={};refreshRetries(r,s);}
  observeSpecial(r,s,target,{specialEvents:[{...m,kind:'static',result:'active'}]},v=>cleanEncounter(v,s.expanded),now);return;
 }
 if(d.action==='skip'){skipLive(r,s,now);reconcileSpecies(s);updateTeamOrder(r,s);return;}
 if(d.action==='confirmWaiting'){confirmWaiting(r,s,d,now);reconcileSpecies(s);recordSharedFaint(r,s,now);updateTeamOrder(r,s);return;}
 if(d.action==='repairLink'){if(r.fixedRules&&(Object.values(s.pending).some(m=>m.kind==='wild')||s.waitingPairs?.some(q=>!q.specialKind)))fail('Completa prima la coppia in corso');repairLink(r,s,d,now);reconcileSpecies(s);recordSharedFaint(r,s,now);updateTeamOrder(r,s);return;}
 if(d.action==='confirm'){if(!Object.keys(s.pending).length&&d.revision===s.revision&&d.result==='caught'&&s.waitingPairs?.length===1){confirmWaiting(r,s,{pairId:s.waitingPairs[0].id,method:d.method},now);updateTeamOrder(r,s);return;}if(r.fixedRules)fail('Conferma gli esiti rilevati nella sezione coppie in sospeso');const v=manualView(r);if(v.status!=='valid'||d.revision!==s.revision||!['caught','lost'].includes(d.result)||!r.players.every(x=>x.last!==null&&now-x.last<8000))fail('La coppia non è più confermabile');if(Object.values(s.pending).some(m=>m.kind==='starter')&&!r.players.every(x=>s.finished?.[x.id]==='selected'))fail('Confermate prima gli starter nel gioco');if(d.result==='lost'){if(Object.values(s.pending).some(m=>m.kind==='starter'))fail('Gli starter non possono essere scartati');rememberDiscard(s,{members:s.pending,finished:s.finished},true);}else{if(s.pairs.length>=2000)fail('Registro pieno');s.pairs.push({id:s.revision,result:'caught',at:now,members:structuredClone(s.pending)});}s.pending={};s.blocked={};s.finished={};s.skipRequested=false;s.rerollEligible={};s.revision++;reconcileSpecies(s);updateTeamOrder(r,s);return;}
 if(d.action==='method'&&r.fixedRules)fail('Il registro si aggiorna confermando l’esito e il metodo');
 if(d.action==='method'&&Number.isInteger(d.zoneId)){const z=s.captureZone||s.zones?.[p.id];if(!r.config.rules.onePerRoute||!methods.has(d.method)||typeof d.used!=='boolean'||!z||d.zoneId!==z.id)fail('Zona non più attuale');const k='z:'+z.id;const row=s.routes[k]??={name:z.name,grass:false,tallGrass:false,water:false};row[d.method]=d.used;s.activeRoute=z.name;return;}
 if(d.action==='method'){if(!r.config.rules.onePerRoute||!methods.has(d.method)||typeof d.used!=='boolean'||typeof d.route!=='string')fail('Metodo non valido');const name=d.route.trim().replace(/\s+/g,' ');if(!name||name.length>60||!/^[\p{L}\p{N} ._'-]+$/u.test(name))fail('Nome percorso non valido');const k='r:'+name.toLowerCase();if(!owns(s.routes,k)&&Object.keys(s.routes).length>=500)fail('Registro percorsi pieno');const row=s.routes[k]??={name,grass:false,tallGrass:false,water:false};row[d.method]=d.used;s.activeRoute=row.name;return;}
 fail('Comando tracker sconosciuto');}
