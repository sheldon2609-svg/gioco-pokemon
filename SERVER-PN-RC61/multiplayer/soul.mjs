import {emptyBossCap,capFor,configureBossCap,advanceBoss} from './bosscap.mjs';
import fs from 'node:fs';
const species=JSON.parse(fs.readFileSync(new URL('../memory/species.json',import.meta.url),'utf8'));
const types=['normal','fire','water','electric','grass','ice','fighting','poison','ground','flying','psychic','bug','rock','ghost','dragon','dark','steel','fairy'];
const die=(message)=>{throw Object.assign(Error(message),{status:400});};
const nat=n=>species[n]?.id??null;
const integer=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max;
const text=(s,n)=>typeof s==='string'&&s.trim().length>0&&s.length<=n&&!/[\x00-\x1f\x7f]/.test(s);
export function newSoul(){return {version:1,groups:[],encounters:{},candidates:[],cap:0,bossCap:emptyBossCap(),log:[],next:1};}
const log=(s,at,message)=>{s.log.push({id:s.next++,at,message});s.log=s.log.slice(-100);};
const keyOf=s=>s.trim().toLowerCase().replace(/\s+/g,' ');
const members=g=>Object.values(g.members);
const memberFor=(s,player,id)=>s.groups.flatMap(g=>members(g).filter(m=>m.player===player&&m.monId===id).map(m=>({g,m})))[0];
function status(g,r){const all=members(g);if(all.some(m=>m.failed))return 'failed';if(all.some(m=>m.dead)&&r.config.rules.sharedFaint)return 'lost';if(all.some(m=>m.dead))return 'partial';return r.players.every(p=>g.members[p.id])?'linked':'pending';}
function lose(r,g,m,at,reason){if(m.dead||m.failed)return false;m.dead=true;m.reason=reason;if(r.config.rules.sharedFaint){for(const x of members(g))if(!x.failed&&!x.dead){x.dead=true;x.reason='KO condiviso';}}g.active=false;log(r.soul,at,`${g.label}: ${r.config.rules.sharedFaint?'KO condiviso': 'KO individuale'} (${reason}).`);return true;}
export function observeSoul(r,p,e,at){const s=r.soul;if(!s)return false;const found=e.id&&memberFor(s,p.id,e.id);let changed=false;
 if(e.type==='capture-probable'&&e.id&&nat(e.species)&&e.metLocation!==null&&!found&&!s.candidates.some(c=>c.player===p.id&&c.monId===e.id)&&s.candidates.length<200){s.candidates.push({key:e.key,player:p.id,monId:e.id,species:nat(e.species),current:nat(e.species),metLocation:e.metLocation,at,ko:false});changed=true;}
 if(e.type==='ko-observed'&&e.id){const c=s.candidates.find(c=>c.player===p.id&&c.monId===e.id);if(c&&!c.ko){c.ko=true;changed=true;}if(found&&!found.m.dead){ // observations from memory must be checked before an irreversible shared KO
  if(!found.m.koPending){found.m.koPending=true;found.g.active=false;log(s,at,`${p.name}: possibile KO in ${found.g.label}, da confermare.`);changed=true;}
 }}
 if(e.type==='species-changed'&&e.id&&nat(e.species)){const c=s.candidates.find(c=>c.player===p.id&&c.monId===e.id);if(c&&c.current!==nat(e.species)){c.current=nat(e.species);changed=true;}if(found&&found.m.species!==nat(e.species)){found.m.species=nat(e.species);if(!found.m.history.includes(found.m.species))found.m.history.push(found.m.species);found.m.primary=null;found.g.active=false;log(s,at,`${p.name}: evoluzione in ${found.g.label}; ricontrollare il tipo.`);changed=true;}}
 return changed;
}
function checkTypes(r,g){if(!r.config.rules.typeClause)return;const seen=new Set();for(const x of [...r.soul.groups.filter(x=>x.active&&x!==g),g])for(const m of members(x)){if(!m.primary)die('Indica il tipo primario effettivo di tutti i Pokémon dei legami attivi');if(seen.has(m.primary))die('Tipo primario duplicato nei legami attivi');seen.add(m.primary);}}
const independent=r=>r.config.seedMode==='independent';
const coordinated=r=>r.config.rules.sharedReroll===true&&(r.editableRules===true||r.config.rules.duplicates);
const terrains={grass:{slot:1,label:'Erba normale'},tallGrass:{slot:2,label:'Erba alta'},water:{slot:3,label:'Acqua (Surf o pesca)'}};
function encounterSlot(r,d){
 if(!text(d.route,60))die('Inserisci un percorso o codice condiviso');
 if(r.config.rules.captureByTerrain===true){
  if(typeof d.terrain!=='string'||!Object.hasOwn(terrains,d.terrain))die(['Nero','Nero 2'].includes(r.config.game)?'Seleziona erba normale, erba alta oppure acqua (Surf o pesca)':'Seleziona erba oppure acqua (Surf o pesca)');
  if(!['Nero','Nero 2'].includes(r.config.game)&&d.terrain==='tallGrass')die('Questo gioco usa due categorie: erba e acqua');
  const t=terrains[d.terrain];if(d.round!==undefined&&d.round!==t.slot)die('Categoria incontro non coerente');
  return {key:`${keyOf(d.route)}#${t.slot}`,label:`${d.route.trim()} · ${t.label}`,route:d.route.trim(),terrain:d.terrain};
 }
 const round=d.round??1;if(!integer(round,1,20)||r.config.rules.onePerRoute&&round!==1)die('Una sola cattura per percorso oppure numero incontro non valido');
 return {key:`${keyOf(d.route)}#${round}`,label:d.route.trim()+(round>1?` · ${round}`:'')};
}
function maximum(r){return r.config.game==='Smeraldo Expansion'?1025:['Rosso','Blu','Giallo'].includes(r.config.game)?151:['Oro','Argento','Cristallo'].includes(r.config.game)?251:['Diamante','Perla','Platino','HeartGold','SoulSilver'].includes(r.config.game)?493:['Nero','Bianco','Nero 2','Bianco 2'].includes(r.config.game)?649:386;}
function reportEncounter(r,p,d,at){
 if(!coordinated(r))die('Reroll condiviso non attivo');const s=r.soul,slot=encounterSlot(r,d),{key}=slot;s.encounters??={};
 if(s.groups.some(g=>g.key===key))die('Cattura già registrata: impossibile cambiare tentativo');
 const prior=s.encounters[key];if(!prior&&Object.keys(s.encounters).length>=200)die('Registro incontri pieno');
 const e=prior??{...slot,attempt:1,reports:{},approved:false,lastReroll:null};
 if(e.auto)die('Percorso gestito dal rilevamento automatico');
 if(d.attempt!==e.attempt)die('Tentativo non aggiornato: aspetta la sincronizzazione');
 if(e.approved||Object.hasOwn(e.reports,p.id))die('Hai già proposto un incontro per questo tentativo');
 if(!integer(d.species,1,maximum(r)))die('Specie non compatibile con il gioco');
 const duplicate=r.config.rules.duplicates&&s.groups.some(g=>members(g).some(m=>m.history?.includes(d.species)));
 if(independent(r)){e.reports[p.id]=d.species;e.duplicates??={};if(duplicate)e.duplicates[p.id]=d.species;if(r.players.every(x=>Object.hasOwn(e.reports,x.id))){const values=Object.values(e.reports),repeated=values.find((v,i)=>values.indexOf(v)!==i),dup=Object.entries(e.duplicates)[0];if(dup||repeated!==undefined){e.lastReroll={attempt:e.attempt,player:dup?.[0]??p.id,species:dup?.[1]??repeated,reason:dup?'history':'same-species'};e.attempt++;e.reports={};e.duplicates={};e.approved=false;log(s,at,`${e.label}: specie duplicata — tutti devono ripetere l’incontro.`);}else{e.approved=true;log(s,at,`${e.label}: incontro ${e.attempt} approvato per tutti.`);}}}
 else if(duplicate){e.lastReroll={attempt:e.attempt,player:p.id,species:d.species};e.attempt++;e.reports={};e.approved=false;log(s,at,`${e.label}: duplicato (#${d.species}) — tutti devono ripetere l’incontro.`);}
 else {e.reports[p.id]=d.species;e.approved=r.players.every(x=>Object.hasOwn(e.reports,x.id));if(e.approved)log(s,at,`${e.label}: incontro ${e.attempt} approvato per tutti.`);}
 s.encounters[key]=e;
}
export function observeWild(r,p,snapshot,at){
 if(r.config.rules.captureByTerrain===true||!r.started||!coordinated(r)||!r.config.rules.onePerRoute||r.config.rules.autoReroll!==true||r.config.game!=='Smeraldo'||!snapshot||!Object.hasOwn(snapshot,'wild'))return false;
 const s=r.soul;let changed=false;
 for(const e of Object.values(s.encounters||{})){if(!e.auto||e.approved||!Object.hasOwn(e.reports,p.id))continue;if(!snapshot.battle||snapshot.wild&&snapshot.wild.id!==e.used?.[p.id]){e.expired??={};if(!e.expired[p.id]){e.expired[p.id]=true;changed=true;}}}
 if(!snapshot.battle||!snapshot.wild)return changed;
 const w=snapshot.wild,sp=nat(w.species),route=`met:${w.section}`,key=route+'#1';if(!sp||s.groups.some(g=>g.key===key))return changed;
 s.encounters??={};let e=s.encounters[key];if(!e&&Object.keys(s.encounters).length>=200)return changed;
 if(!e)e=s.encounters[key]={key,label:route,attempt:1,reports:{},approved:false,lastReroll:null,auto:true,used:{},duplicates:{},expired:{}};
 // Never mix automatic and manual proposals; a stale battle cannot count for another round.
 if(!e.auto||e.approved||Object.hasOwn(e.reports,p.id)||e.used?.[p.id]===w.id)return changed;
 e.used??={};e.duplicates??={};e.used[p.id]=w.id;e.reports[p.id]=sp;
 if(s.groups.some(g=>members(g).some(m=>m.history?.includes(sp))))e.duplicates[p.id]=sp;
 if(r.players.every(x=>Object.hasOwn(e.reports,x.id))){
  const dup=Object.entries(e.duplicates)[0];const values=Object.values(e.reports),repeated=independent(r)?values.find((v,i)=>values.indexOf(v)!==i):undefined;
  if(dup||repeated!==undefined||Object.keys(e.expired||{}).length){e.lastReroll=dup?{attempt:e.attempt,player:dup[0],species:dup[1]}:repeated!==undefined?{attempt:e.attempt,player:p.id,species:repeated,reason:'same-species'}:{attempt:e.attempt,reason:'early-exit'};e.attempt++;e.reports={};e.duplicates={};e.expired={};e.approved=false;log(s,at,dup?`${route}: duplicato (#${dup[1]}) — tutti devono ripetere l’incontro.`:repeated!==undefined?`${route}: stessa specie per due giocatori — ripetete il tentativo.`:`${route}: incontro terminato prima dell’approvazione — ripetete il tentativo.`);}
  else{e.approved=true;log(s,at,`${route}: incontro ${e.attempt} approvato automaticamente per tutti.`);}
 }
 return true;
}
export function soulCommand(r,p,d,at){if(!r.started)die('Avvia prima la sessione');const s=r.soul;const action=d.action;const host=p.id===r.host;
 if(action==='encounter'){reportEncounter(r,p,d,at);return;}
 if(action==='boss-plan'){if(independent(r)){if(!p.ready?.sha||d.romHash!==p.ready.sha)die('Importa il piano della tua ROM personale');s.playerBossCaps??={};const local={bossCap:s.playerBossCaps[p.id]??emptyBossCap()};configureBossCap({...r,rom:p.ready.sha,soul:local},d);s.playerBossCaps[p.id]=local.bossCap;log(s,at,`${p.name}: piano boss personale aggiornato.`);}else{if(!host)die('Solo l’host configura i boss');configureBossCap(r,d);log(s,at,'Piano boss aggiornato.');}return;}
 if(action==='boss-defeated'){const name=advanceBoss(r,p,d);log(s,at,`${p.name}: sconfitto ${name}.`);return;}
 if(action==='cap'){if(!host)die('Solo l’host imposta il level cap');if(!integer(d.cap,0,100))die('Level cap: da 0 a 100');if(s.bossCap?.mode==='boss'&&Object.values(s.bossCap.progress).some(n=>n>0))die('Non puoi disattivare il piano boss dopo aver iniziato la progressione.');s.bossCap=emptyBossCap();s.cap=d.cap;log(s,at,`Level cap: ${s.cap||'disattivato'}.`);return;}
 if(action==='dismiss'){const c=s.candidates.find(c=>c.key===d.candidate&&c.player===p.id);if(!c)die('Proposta non trovata');s.candidates=s.candidates.filter(x=>x!==c);return;}
 if(action==='register'){
  const c=d.candidate==null?null:s.candidates.find(c=>c.key===d.candidate&&c.player===p.id);if(d.candidate!=null&&!c)die('Proposta non trovata');
  const failed=d.failed===true;if(failed&&c)die('Non puoi segnare una cattura rilevata come fallita');
  const slot=encounterSlot(r,d),{key}=slot;
  let g=s.groups.find(x=>x.key===key);if(g?.members[p.id])die('Hai già registrato questo incontro');if(!g&&s.groups.length>=200)die('Registro pieno (200 incontri)');
  const bound=d.monId==null?null:p.snapshot?.party.find(m=>m.id===d.monId&&!m.egg);if(d.monId!=null&&!bound)die('Pokémon non presente nella tua squadra live');if(c&&bound)die('Seleziona solo una fonte');if(failed&&bound)die('Incontro fallito non associabile');
  const original=failed?null:c?c.species:bound?nat(bound.species):d.species;const current=failed?null:c?c.current:original;const max=r.config.game==='Smeraldo Expansion'?1025:['Rosso','Blu','Giallo'].includes(r.config.game)?151:['Oro','Argento','Cristallo'].includes(r.config.game)?251:['Diamante','Perla','Platino','HeartGold','SoulSilver'].includes(r.config.game)?493:['Nero','Bianco','Nero 2','Bianco 2'].includes(r.config.game)?649:386;
  if(!failed&&!integer(original,1,max))die('Specie non compatibile con il gioco');const monId=c?.monId??bound?.id??null;if(monId&&memberFor(s,p.id,monId))die('Pokémon già collegato');if(r.config.rules.duplicates&&!failed&&s.groups.some(x=>x.members[p.id]?.history?.includes(original)))die('Clausola duplicati: specie già registrata');
  if(coordinated(r)){const e=s.encounters?.[key];if(!e?.approved||d.attempt!==e.attempt)die('Prima ottenete tutti l’approvazione dello stesso tentativo');if(!failed&&e.reports[p.id]!==original)die('Specie diversa dall’incontro approvato');}
  if(d.primary!=null&&!types.includes(d.primary))die('Tipo primario non valido');
  if(!g){g={...slot,members:{},active:false};s.groups.push(g);}
  const m={player:p.id,species:current,history:failed?[]:[...new Set([original,current])],monId,primary:failed?null:d.primary??null,failed,dead:false,koPending:!!c?.ko,reason:null};g.members[p.id]=m;g.active=false;
  if(c)s.candidates=s.candidates.filter(x=>x!==c);
  if(!failed&&r.config.rules.sharedFaint&&members(g).some(x=>x!==m&&x.dead)){m.dead=true;m.reason='KO condiviso precedente';}
  log(s,at,`${p.name}: ${failed?'incontro fallito':'Pokémon registrato'} in ${g.label}.`);return;
 }
 const g=s.groups.find(x=>x.key===d.group);if(!g)die('Legame non trovato');const m=g.members[p.id];
 if(action==='active'){if(!host)die('Solo l’host modifica i legami attivi');if(typeof d.active!=='boolean')die('Stato non valido');if(d.active){if(status(g,r)!=='linked'||members(g).some(m=>m.koPending))die('Legame incompleto, non utilizzabile o KO da verificare');if(!g.active&&s.groups.filter(x=>x.active).length>=6)die('Massimo sei legami attivi');checkTypes(r,g);}g.active=d.active;log(s,at,`${g.label}: ${g.active?'attivato':'messo in riserva'}.`);return;}
 if(!m||m.failed)die('Non hai un Pokémon in questo legame');
 if(action==='evolve'){if(m.dead||m.monId)die('Modifica manuale disponibile solo per Pokémon registrati senza RAM e utilizzabili');const max=r.config.game==='Smeraldo Expansion'?1025:['Rosso','Blu','Giallo'].includes(r.config.game)?151:['Oro','Argento','Cristallo'].includes(r.config.game)?251:['Diamante','Perla','Platino','HeartGold','SoulSilver'].includes(r.config.game)?493:['Nero','Bianco','Nero 2','Bianco 2'].includes(r.config.game)?649:386;if(!integer(d.species,1,max))die('Specie non compatibile');m.species=d.species;if(!m.history.includes(m.species))m.history.push(m.species);m.primary=null;g.active=false;log(s,at,`${p.name}: evoluzione manuale in ${g.label}.`);return;}
 if(action==='type'){if(m.dead)die('Pokémon non utilizzabile');if(!types.includes(d.primary))die('Tipo primario non valido');m.primary=d.primary;g.active=false;return;}
 if(action==='ko'){if(m.dead)die('KO già registrato');lose(r,g,m,at,m.koPending?'KO confermato dal giocatore':'KO manuale');m.koPending=false;return;}
 if(action==='reject-ko'){if(!m.koPending||m.dead)die('Nessun KO da verificare');m.koPending=false;log(s,at,`${p.name}: osservazione KO scartata in ${g.label}.`);return;}
 die('Azione SoulLink sconosciuta');
}
export function soulView(r,now=Date.now(),player=null){ const s=r.soul;const warnings=[];const caps=Object.fromEntries(r.players.map(p=>[p.id,capFor(s,p.id)]));for(const p of r.players){if(p.last===null||now-p.last>=8000)continue;for(const m of p.snapshot?.party||[]){if(m.egg)continue;const found=memberFor(s,p.id,m.id);const cap=caps[p.id].cap;if(cap&&m.level>cap)warnings.push({player:p.name,species:nat(m.species),reason:`Livello ${m.level} oltre il cap ${cap}`});if(found&&(found.m.dead||status(found.g,r)==='failed'))warnings.push({player:p.name,species:nat(m.species),reason:'Pokémon non utilizzabile ancora in squadra'});}}
 return {...s,...(independent(r)&&player?{bossCap:s.playerBossCaps?.[player]??emptyBossCap()}:{}),caps,groups:s.groups.map(g=>({...g,status:status(g,r)})),warnings};}

// RC54b: optional automatic Emerald encounter channel. Same route keys and existing rules.
export function observeEmeraldCaptures(r,p,records,at){
 if(r.emeraldAuto!==true||r.config.game!=='Smeraldo'||!r.started||!r.config.rules.captureByTerrain||!Array.isArray(records)||records.length>24)return false;
 const digest=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x),valid=x=>x&&digest(x.id)&&integer(x.section,0,254)&&nat(x.species)&&['grass','water'].includes(x.terrain)&&['encounter','caught','failed'].includes(x.state)&&(x.state==='caught'?digest(x.monId):x.monId==null);
 if(!records.every(valid))return false;
 const s=r.soul;let changed=false;const slots=s.emeraldSlots??={},seen=s.emeraldSeen??={};
 for(const x of records){const route='met:'+x.section,slot=encounterSlot(r,{route,terrain:x.terrain}),key=slot.key,uid=p.id+':'+x.id;
  if(seen[uid]||s.groups.some(g=>g.key===key&&g.members[p.id]))continue;
  let a=slots[key];if(!a){if(Object.keys(slots).length>=200)continue;a=slots[key]={members:{}};}
  let row=a.members[p.id];if(row&&row.id!==x.id)continue;
  if(!row){const attempt=s.encounters[key]?.attempt??1;
   if(!coordinated(r)&&r.config.rules.duplicates&&s.groups.some(g=>g.members[p.id]?.history?.includes(nat(x.species)))){seen[uid]=true;changed=true;continue;}
   if(coordinated(r)){try{reportEncounter(r,p,{route,terrain:x.terrain,species:nat(x.species),attempt},at);}catch{continue;}}
   row=a.members[p.id]={...x,attempt};changed=true;
  }else if(row.species!==x.species||row.section!==x.section||row.terrain!==x.terrain)continue;
  if(row.state==='encounter'&&x.state!=='encounter'){Object.assign(row,x);changed=true;}
  const e=s.encounters[key];if(coordinated(r)&&e&&Object.values(a.members).some(m=>m.attempt!==e.attempt)){
   for(const [pid,m] of Object.entries(a.members))seen[pid+':'+m.id]=true;
   a.members={};changed=true;continue;
  }
  if(coordinated(r)&&!e?.approved)continue;
  for(const [pid,m] of Object.entries(a.members)){
   if(m.state==='encounter')continue;const player=r.players.find(q=>q.id===pid);if(!player)continue;
   let candidate=null,added=false;const doneKey=pid+':'+m.id;
   if(seen[doneKey]||s.groups.some(g=>g.key===key&&g.members[pid])){delete a.members[pid];changed=true;continue;}
   if(m.state==='caught'){
    if(memberFor(s,pid,m.monId))continue;
    candidate=s.candidates.find(c=>c.player===pid&&c.monId===m.monId);
    if(candidate&&(candidate.species!==nat(m.species)||candidate.metLocation!==m.section))continue;
    if(!candidate){if(s.candidates.length>=200)continue;candidate={key:m.id,player:pid,monId:m.monId,species:nat(m.species),current:nat(m.species),metLocation:m.section,at,ko:false};s.candidates.push(candidate);added=true;}
   }
   try{soulCommand(r,player,{action:'register',route,terrain:m.terrain,attempt:m.attempt,failed:m.state==='failed',...(candidate?{candidate:candidate.key}:{})},at);seen[doneKey]=true;delete a.members[pid];changed=true;}
   catch{if(added)s.candidates=s.candidates.filter(c=>c!==candidate);}
  }
 }
 // Completed slot records are already protected by groups. Keep replay protection bounded.
 const keys=Object.keys(seen);if(keys.length>4000)for(const k of keys.slice(0,keys.length-4000))delete seen[k];
 return changed;
}
