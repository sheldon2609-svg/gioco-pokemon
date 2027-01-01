// The relay sees only a locally confirmed loss, never save bytes or party IDs.
import {randomBytes} from 'node:crypto';
import {newSoul} from './soul.mjs';
import {restoreLocked} from './restore.mjs';
const id=()=>randomBytes(16).toString('hex');
const supported=new Set(['Smeraldo','Rosso Fuoco','Platino','SoulSilver','Nero','Nero 2']);
function check(ok,message,status=409){if(!ok)throw Object.assign(Error(message),{status});}
export function armRun(r){
 if(!r.fixedRules||!supported.has(r.config.game)||r.players.length!==(r.capacity??2)||!r.players.every(p=>p.runClient===1))return false;
 if(!r.runId)r.runId=id();
 delete r.restart;
 return true;
}
export function runView(r){
 const f=r.defeat;
 return {runProtocol:1,runId:r.runId??null,runSlot:r.runSlot??null,restart:r.restart===true,
  defeat:f?{loser:f.loser,finished:[...f.finished]}:null};
}
export function acceptWipe(r,p,d){
 const w=d.wipe;
 if(!w||!r.started||!r.runId||r.defeat||r.suspended||r.recoveryRequired||restoreLocked(r)||
    r.checkpoints?.pending||p.runClient!==1||!r.players.every(x=>x.runClient===1)||
    d.consoleOpen!==true||d.runId!==r.runId||w.runId!==r.runId||!p.ready||w.sha!==p.ready.sha||
    w.epoch!==(r.checkpoints?.restore?.phase==='released'?r.checkpoints.restore.id:null)||
    !Number.isInteger(w.count)||w.count<1||w.count>6||w.confirmed!==true)return false;
 r.defeat={loser:p.id,finished:[]};
 for(const x of r.players){x.checkpointReady=false;x.restoreReady=null;}
 return true;
}
export function runCommand(r,p,d,now){
 check(r.runId&&r.runId===d.runId,'Richiesta di un’altra run');
 if(d.command==='change-game'){
  check(p.id===r.host,'Solo l’host può cambiare ROM',403);
  check(r.fixedRules&&r.runSlot&&!r.started&&!r.restart&&!r.pendingConfig&&!r.suspended&&!r.defeat&&!restoreLocked(r)&&!r.checkpoints?.pending,'Cambio ROM non disponibile');
  const {protocol,engineHash,rules}=r.config;
  r.config={game:'Da configurare',engine:'zx',seedMode:'independent',protocol,engineHash,rules};
  delete r.expandedRequested;delete r.expandedGame;
  r.pendingConfig=true;r.rom=r.baseRom=null;r.rareCandyEnabled=false;
  r.manualTracker=true;r.wildTracking=r.lobbyWildTracking??true;
  r.runId=id();r.runSlot=r.runId;
  r.soul=newSoul();r.events=[];r.seen=[];delete r.checkpoints;
  for(const x of r.players){
   x.ready=x.snapshot=x.capStatus=x.restoreReady=null;
   x.manualConnected=x.checkpointReady=false;
   delete x.seed;delete x.generationId;
  }
  return;
 }
 if(d.command==='cancel-restart'){
  check(p.id===r.host,'Solo l’host può tornare alla lobby',403);
  check(!r.started&&r.restart,'Riavvio non in corso');
  delete r.restart;return;
 }
 check(r.started&&r.defeat,'La run non è terminata');
 if(d.command==='finish'){
  check(d.closed===true,'Chiusura della console non confermata');
  if(!r.defeat.finished.includes(p.id))r.defeat.finished.push(p.id);
  p.last=now;return;
 }
 check(p.id===r.host,'Solo l’host può scegliere la prossima run',403);
 check(['lobby','restart'].includes(d.command),'Scelta non valida');
 check(r.players.every(x=>r.defeat.finished.includes(x.id)),r.capacity===3?'Attendi la scelta di tutti e tre gli allenatori':'Attendi la scelta di entrambi gli allenatori');
 const classic=r.config.mode==='classic';
 check(classic||r.config.seedMode==='independent','Modalità di generazione non supportata');
 const oldSeeds=new Set(r.players.map(x=>x.seed));
 const cap=r.soul.manualLevelCap;
 r.soul=newSoul();
 if(cap)r.soul.manualLevelCap=structuredClone(cap);
 r.events=[];r.seen=[];r.started=false;r.rom=classic?r.baseRom:null;
 delete r.checkpoints;delete r.recoveryRequired;delete r.suspended;delete r.defeat;
 r.runId=id();r.runSlot=r.runId;r.restart=d.command==='restart';
 for(const x of r.players){
  x.snapshot=null;x.capStatus=null;x.checkpointReady=false;x.restoreReady=null;
  x.manualConnected=false;x.resumeLobby=false;delete x.checkpointAuto;
  if(!classic){
   x.ready=null;
   do{x.seed=randomBytes(8).readBigInt64BE().toString();}while(oldSeeds.has(x.seed));
   oldSeeds.add(x.seed);x.generationId=id();
  }
 }
}
