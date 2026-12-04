import {randomBytes} from 'node:crypto';
import {cleanEncounter,manualView,observeManualState,manualCommand} from './manual-tracker.mjs';

const hex=n=>randomBytes(n).toString('hex');
const fail=(s,status=409)=>{throw Object.assign(Error(s),{status});};
const zones=[{id:1,name:'Percorso 101'},{id:2,name:'Percorso 102'},{id:3,name:'Bosco Petalo'},{id:4,name:'Grotta Pietrosa'},{id:5,name:'Petalipoli'},{id:6,name:'Percorso 104'},{id:7,name:'Percorso 103'}];
const defaults={duplicates:true,sharedReroll:true,typeClause:true,onePerRoute:true,sharedFaint:false};
const fresh=()=>({team:[],box:[],active:null,ended:null,zone:{...zones[0]}});
const isObj=x=>x&&typeof x==='object'&&!Array.isArray(x);
const mon=(x,zone,kind='wild')=>{
 const m=cleanEncounter({id:hex(16),species:x?.species,primary:x?.primary,secondary:x?.secondary,level:5,kind,zone});
 if(!m)fail('Specie o tipo di prova non valido');
 return m;
};
const individual=m=>({identity:hex(8),species:m.species,primary:m.primary,secondary:m.secondary});
export function createDebugLab({now=Date.now,maxRooms=24,ttl=30*60*1000}={}){
 const rooms=new Map();
 function prune(){for(const [code,r] of rooms)if(now()-r.touched>=ttl)rooms.delete(code);}
 function member(name){
  if(typeof name!=='string'||!name.trim()||name.trim().length>24)fail('Inserisci un nome da 1 a 24 caratteri');
  return {id:hex(8),token:hex(32),name:name.trim(),last:now(),manualConnected:true};
 }
 function feed(r,p){
  const v=r.samples[p.id];observeManualState(r,p,{active:v.active,ended:v.ended,zone:v.zone,team:v.team},now());
 }
 function view(r,p){
  const stamp=now();return {lab:{code:r.code,host:r.host,me:p.id,capacity:2,config:r.config,started:true,manualTrackerSupported:7,
   players:r.players.map(x=>({id:x.id,name:x.name,online:stamp-x.last<8000,manualConnected:stamp-x.last<8000})),
   manualTracker:manualView(r,stamp),sample:r.samples[p.id],zones,expiresAfterMinutes:Math.round(ttl/60000)}};
 }
 function execute(d){
  if(!isObj(d)||d.debugLab!==1)fail('Richiesta laboratorio non valida',400);
  prune();
  if(d.labAction==='ping')return {debugLab:1};
  if(d.labAction==='create'){
   if(rooms.size>=maxRooms)fail('Laboratorio pieno: chiudi una prova');
   const p=member(d.name);let code;do{code='LAB-'+hex(5).toUpperCase();}while(rooms.has(code));
   const r={code,host:p.id,capacity:2,config:{game:'Smeraldo',rules:{...defaults}},manualTracker:true,started:true,players:[p],soul:{},samples:{[p.id]:fresh()},touched:now()};
   feed(r,p);rooms.set(code,r);return {labToken:p.token,...view(r,p)};
  }
  if(typeof d.labCode!=='string'||!/^LAB-[A-F0-9]{10}$/.test(d.labCode))fail('Codice LAB non valido');
  const r=rooms.get(d.labCode);if(!r)fail('Prova non trovata o scaduta',404);
  if(d.labAction==='join'){
   if(r.players.length>=2)fail('Laboratorio pieno');
   const p=member(d.name);if(r.players.some(x=>x.name.toLowerCase()===p.name.toLowerCase()))fail('Nome già utilizzato');
   r.players.push(p);r.samples[p.id]=fresh();r.touched=now();feed(r,p);return {labToken:p.token,...view(r,p)};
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
   r.soul={};for(const x of r.players){r.samples[x.id]=fresh();feed(r,x);}
   return view(r,p);
  }
  if(a==='rules'){
   if(!isObj(d.rules)||Object.keys(defaults).some(k=>typeof d.rules[k]!=='boolean'))fail('Regole non valide');
   if(r.players.some(x=>r.samples[x.id].active)||Object.values(r.soul.manualTracker?.pending||{}).length)fail('Termina gli incontri prima di cambiare regole');
   r.config.rules=Object.fromEntries(Object.keys(defaults).map(k=>[k,d.rules[k]]));return view(r,p);
  }
  if(a==='tracker'){
   if(!isObj(d.command)||!['confirm','confirmWaiting','repairLink','method','skip'].includes(d.command.action))fail('Comando tracker non valido');
   manualCommand(r,p,d.command,now());return view(r,p);
  }
  if(a==='wild'||a==='starter'){
   if(v.active&&(a!=='starter'||v.active.kind!=='starter'))fail('Concludi prima l’incontro in corso');
   v.active=mon(d.mon,v.zone,a);v.ended=null;
  }else if(a==='catch'||a==='choose'||a==='flee'||a==='ko'){
   if(!v.active)fail('Nessun incontro in corso');
   if(v.active.kind==='starter'&&a!=='choose'||v.active.kind==='wild'&&a==='choose')fail('Esito non valido per questo incontro');
   const result={catch:'caught',choose:'selected',flee:'fled',ko:'ko'}[a];
   const captured=a==='catch'||a==='choose';
   if(captured&&v.team.length>=6&&v.box.length>=60)fail('Box di prova pieno');
   const m=captured?individual(v.active):null;
   if(m)(v.team.length<6?v.team:v.box).push(m);
   v.ended={...v.active,result,...(m?{identity:m.identity}:{})};v.active=null;
  }else if(a==='trainer'){
   if(v.active)fail('Concludi prima l’incontro in corso');
   v.ended=null;
  }else if(a==='zone'){
   if(v.active)fail('Concludi prima l’incontro in corso');
   const zone=zones.find(x=>x.id===d.zoneId);if(!zone)fail('Zona di prova non valida');v.zone={...zone};
  }else if(a==='add'){
   if(v.active)fail('Concludi prima l’incontro in corso');
   if(v.team.length>=6)fail('Squadra piena');
   v.team.push(individual(mon(d.mon,v.zone)));
  }else if(a==='evolve'||a==='deposit'||a==='withdraw'){
   if(v.active)fail('Concludi prima l’incontro in corso');
   const from=a==='withdraw'?v.box:v.team,to=a==='withdraw'?v.team:v.box;
   const i=from.findIndex(x=>x.identity===d.identity);if(i<0)fail('Pokémon non presente');
   if(a==='evolve'){const m=mon(d.mon,v.zone);from[i]={...from[i],species:m.species,primary:m.primary,secondary:m.secondary};}
   else{if(to.length>=(a==='withdraw'?6:60))fail('Destinazione piena');to.push(from.splice(i,1)[0]);}
  }else fail('Comando laboratorio sconosciuto',400);
  feed(r,p);return view(r,p);
 }
 return execute;
}
