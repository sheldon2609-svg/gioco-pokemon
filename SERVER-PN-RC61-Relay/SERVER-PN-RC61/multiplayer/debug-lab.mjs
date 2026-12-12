import {levelCapView,setLevelCap} from './manual-level-cap.mjs';
import {fixedRules} from './manual-rules.mjs';
import {randomBytes} from 'node:crypto';
import {cleanEncounter,manualView,observeManualState,manualCommand} from './manual-tracker.mjs';

const hex=n=>randomBytes(n).toString('hex');
const fail=(s,status=409)=>{throw Object.assign(Error(s),{status});};
const zones=[{id:1,name:'Percorso 101'},{id:2,name:'Percorso 102'},{id:3,name:'Bosco Petalo'},{id:4,name:'Grotta Pietrosa'},{id:5,name:'Petalipoli'},{id:6,name:'Percorso 104'},{id:7,name:'Percorso 103'}];
const kantoZones=[{id:88,name:'Biancavilla'},{id:101,name:'Percorso 1'},{id:89,name:'Smeraldopoli'},{id:102,name:'Percorso 2'},{id:126,name:'Bosco Smeraldo'},{id:90,name:'Plumbeopoli'},{id:127,name:'Monte Luna'}];
const gameZones=game=>game==='Rosso Fuoco'?kantoZones:zones;
const defaults=fixedRules();
const fresh=(game)=>({team:[],box:[],eggs:[],specialEvents:[],active:null,ended:null,zone:{...gameZones(game)[0]}});
const isObj=x=>x&&typeof x==='object'&&!Array.isArray(x);
const mon=(x,zone,kind='wild')=>{
 const m=cleanEncounter({id:hex(16),species:x?.species,primary:x?.primary,secondary:x?.secondary,level:5,kind,zone});
 if(!m)fail('Specie o tipo di prova non valido');
 return m;
};
const individual=m=>({identity:hex(8),species:m.species,primary:m.primary,secondary:m.secondary,hp:20,maxHp:20,level:m.level??5});
export function createDebugLab({now=Date.now,maxRooms=24,ttl=30*60*1000}={}){
 const rooms=new Map();
 function prune(){for(const [code,r] of rooms)if(now()-r.touched>=ttl)rooms.delete(code);}
 function member(name){
  if(typeof name!=='string'||!name.trim()||name.trim().length>24)fail('Inserisci un nome da 1 a 24 caratteri');
  return {id:hex(8),token:hex(32),name:name.trim(),last:now(),manualConnected:true};
 }
 function feed(r,p){
  const v=r.samples[p.id];observeManualState(r,p,{active:v.active?.kind==='static'?null:v.active,ended:v.ended?.kind==='static'?null:v.ended,zone:v.zone,team:v.team,specialEvents:v.specialEvents,eggs:v.eggs.length},now());
 }
 function view(r,p){
  const stamp=now();return {lab:{code:r.code,host:r.host,me:p.id,capacity:2,config:r.config,started:true,levelCapManual:1,levelCapExpLab:1,levelCapCandyLab:1,levelCap:levelCapView(r),manualTrackerSupported:12,fixedRules:true,
   players:r.players.map(x=>({id:x.id,name:x.name,online:stamp-x.last<8000,manualConnected:stamp-x.last<8000})),
   manualTracker:manualView(r,stamp),sample:r.samples[p.id],zones:gameZones(r.config.game),expiresAfterMinutes:Math.round(ttl/60000)}};
 }
 function execute(d){
  if(!isObj(d)||d.debugLab!==1)fail('Richiesta laboratorio non valida',400);
  prune();
  if(d.labAction==='ping')return {debugLab:1};
  if(d.labAction==='create'){
   if(rooms.size>=maxRooms)fail('Laboratorio pieno: chiudi una prova');
   const p=member(d.name);let code;do{code='LAB-'+hex(5).toUpperCase();}while(rooms.has(code));
   const game=d.game==='Rosso Fuoco'?'Rosso Fuoco':'Smeraldo';
   const r={code,host:p.id,capacity:2,config:{game,rules:{...defaults}},manualTracker:true,wildTracking:d.wildTracking===true,fixedRules:true,started:true,players:[p],soul:{},samples:{[p.id]:fresh(game)},touched:now()};
   feed(r,p);rooms.set(code,r);return {labToken:p.token,...view(r,p)};
  }
  if(typeof d.labCode!=='string'||!/^LAB-[A-F0-9]{10}$/.test(d.labCode))fail('Codice LAB non valido');
  const r=rooms.get(d.labCode);if(!r)fail('Prova non trovata o scaduta',404);
  if(d.labAction==='join'){
   if(r.players.length>=2)fail('Laboratorio pieno');
   const p=member(d.name);if(r.players.some(x=>x.name.toLowerCase()===p.name.toLowerCase()))fail('Nome già utilizzato');
   r.players.push(p);r.samples[p.id]=fresh(r.config.game);r.touched=now();feed(r,p);return {labToken:p.token,...view(r,p)};
  }
  const p=typeof d.labToken==='string'&&r.players.find(x=>x.token===d.labToken);
  if(!p)fail('Credenziali laboratorio non valide',403);
  const host=p.id===r.host,v=r.samples[p.id],a=d.labAction;
  if(['close','reset','rules'].includes(a)&&!host)fail('Solo l’host può eseguire questa azione',403);
  if(a==='close'){rooms.delete(r.code);return {lab:null};}
  if(a==='leave'){
   if(host){rooms.delete(r.code);return {lab:null};}
   // Do not recycle an occupied slot into an existing pair history.
   p.last=now()-8000;return {lab:null};
  }
  p.last=now();r.touched=now();
  if(a==='poll')return view(r,p);
  if(a==='reset'){
   r.soul={};for(const x of r.players){r.samples[x.id]=fresh(r.config.game);feed(r,x);}
   return view(r,p);
  }
  if(a==='rules')fail('Regolamento SoulLink fisso');
  if(a==='tracker'){
   if(d.command?.action==='levelCap'){setLevelCap(r,p,d.command,{lab:true});return view(r,p);}
   if(!isObj(d.command)||!['confirm','confirmWaiting','repairLink','method','skip','markStatic','loseLive','enableWild'].includes(d.command.action))fail('Comando tracker non valido');
   manualCommand(r,p,d.command,now());return view(r,p);
  }
  if(a==='gift'||a==='eggReceive'||a==='eggHatch'){
   if(v.active)fail('Concludi prima l’incontro in corso');
   if(a==='eggReceive'){if(v.team.length+v.eggs.length>=6)fail('Squadra piena');v.eggs.push({identity:hex(8),zone:v.zone});}
   else{const kind=a==='gift'?'gift':'egg',enc=mon(d.mon,v.zone,kind);let m=individual(enc);if(a==='eggHatch'){if(!v.eggs.length)fail('Nessun uovo');const egg=v.eggs[0];enc.zone=egg.zone;m.identity=egg.identity;v.eggs.shift();}if(v.team.length+v.eggs.length>=6&&v.box.length>=60)fail('Box di prova pieno');(v.team.length+v.eggs.length<6?v.team:v.box).push(m);v.specialEvents.push({...enc,result:'caught',identity:m.identity});}
  }else if(a==='wild'||a==='starter'||a==='static'){
   if(v.active&&(a!=='starter'||v.active.kind!=='starter'))fail('Concludi prima l’incontro in corso');
   v.active=mon(d.mon,v.zone,a);if(a==='wild'&&['grass','tallGrass','water'].includes(d.method))v.active.method=d.method;v.ended=null;if(a==='static')v.specialEvents.push({...v.active,result:'active'});
  }else if(a==='catch'||a==='choose'||a==='flee'||a==='ko'){
   if(!v.active)fail('Nessun incontro in corso');
   if(v.active.kind==='starter'&&a!=='choose'||v.active.kind!=='starter'&&a==='choose')fail('Esito non valido per questo incontro');
   const result={catch:'caught',choose:'selected',flee:'fled',ko:'ko'}[a];
   const captured=a==='catch'||a==='choose';
   if(captured&&v.team.length+v.eggs.length>=6&&v.box.length>=60)fail('Box di prova pieno');
   const m=captured?individual(v.active):null;
   if(m)(v.team.length+v.eggs.length<6?v.team:v.box).push(m);
   v.ended={...v.active,result,...(m?{identity:m.identity}:{})};if(v.active.kind==='static')v.specialEvents=v.specialEvents.map(e=>e.id===v.ended.id?v.ended:e);v.active=null;
  }else if(a==='trainer'){
   if(v.active)fail('Concludi prima l’incontro in corso');
   v.ended=null;
  }else if(a==='zone'){
   if(v.active)fail('Concludi prima l’incontro in corso');
   const zone=gameZones(r.config.game).find(x=>x.id===d.zoneId);if(!zone)fail('Zona di prova non valida');v.zone={...zone};
  }else if(a==='add'){
   if(v.active)fail('Concludi prima l’incontro in corso');
   if(v.team.length+v.eggs.length>=6)fail('Squadra piena');
   v.team.push(individual(mon(d.mon,v.zone)));
  }else if(a==='stats'){
   const m=v.team.find(x=>x.identity===d.identity);if(!m)fail('Pokémon non presente');
   if(!Number.isInteger(d.level)||d.level<1||d.level>100||!Number.isInteger(d.maxHp)||d.maxHp<1||d.maxHp>65535||!Number.isInteger(d.hp)||d.hp<0||d.hp>d.maxHp)fail('Livello o PS non validi');
   if(m.level!==d.level)m.exp=d.level**3;
   Object.assign(m,{level:d.level,hp:d.hp,maxHp:d.maxHp});
  }else if(a==='gainExp'){
   if(v.active)fail('Concludi prima l’incontro in corso');
   const m=v.team.find(x=>x.identity===d.identity);if(!m)fail('Pokémon non presente');
   if(!Number.isInteger(d.amount)||d.amount<1||d.amount>1000000)fail('EXP non valida');
   const cap=levelCapView(r),limit=cap.enabled?cap.limit:100;
   const before=m.exp??m.level**3;
   const gained=m.level>=limit?0:Math.min(d.amount,Math.max(0,limit**3-before));
   m.exp=before+gained;while(m.level<100&&(m.level+1)**3<=m.exp)m.level++;
   v.lastExp={identity:m.identity,requested:d.amount,gained,discarded:d.amount-gained,level:m.level,exp:m.exp};
  }else if(a==='rareCandy'){
   if(v.active)fail('Concludi prima l’incontro in corso');
   const m=v.team.find(x=>x.identity===d.identity);if(!m)fail('Pokémon non presente');
   const cap=levelCapView(r),limit=cap.enabled?cap.limit:100,before=m.level,allowed=before<limit;
   if(allowed){m.level++;m.exp=m.level**3;}
   v.lastCandy={identity:m.identity,allowed,consumed:allowed?1:0,before,level:m.level,limit};
  }else if(a==='faint'||a==='heal'){
   const m=v.team.find(x=>x.identity===d.identity);if(!m)fail('Pokémon non presente');
   m.hp=a==='faint'?0:m.maxHp??20;
  }else if(a==='evolve'||a==='deposit'||a==='withdraw'){
   if(v.active)fail('Concludi prima l’incontro in corso');
   const from=a==='withdraw'?v.box:v.team,to=a==='withdraw'?v.team:v.box;
   const i=from.findIndex(x=>x.identity===d.identity);if(i<0)fail('Pokémon non presente');
   if(a==='evolve'){const m=mon(d.mon,v.zone);from[i]={...from[i],species:m.species,primary:m.primary,secondary:m.secondary};}
   else{if(to.length>=(a==='withdraw'?6-v.eggs.length:60))fail('Destinazione piena');to.push(from.splice(i,1)[0]);}
  }else fail('Comando laboratorio sconosciuto',400);
  v.specialEvents=v.specialEvents.slice(-256);feed(r,p);return view(r,p);
 }
 return execute;
}
