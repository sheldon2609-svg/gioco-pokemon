import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {open,games,fullTeam,flags,engineHash,protocol} from './tracker230-fixture.mjs';
flags.routeClient=1;
const types=['water','grass','fire'];
function restore(f,isBonus){
 const seats=f.ids.map((id,i)=>i),cp=(i,command,data={})=>f.call(i,'checkpoint',{command,...data});
 for(const i of seats)f.sync(i,{checkpointReady:true});
 const checkpoint=cp(0,isBonus?'suspend-request':'request').checkpoints.pending.id;
 const proof=i=>({sha:f.shas[i],digest:String(i+1).repeat(64)});
 for(const i of seats){
  const v=cp(i,'ack',{id:checkpoint,...proof(i)});
  if(i<seats.length-1)assert.equal(v.checkpoints.pending.id,checkpoint);
 }
 if(isBonus){f.reload();for(const i of seats)f.sync(i,{consoleOpen:false});}
 const id=cp(0,isBonus?'resume-request':'restore-request',{id:checkpoint}).checkpoints.restore.id;
 for(const command of ['restore-prepared','restore-applied'])for(const i of seats){
  cp(i,command,{id,...proof(i)});
  if(i<seats.length-1)assert.throws(()=>cp(0,'restore-release',{id}));
 }
 for(const i of seats)f.sync(i,{restoreReady:id});
 const v=cp(0,'restore-release',{id});
 f.restore(id);return v;
}
function special(f,game,i,m,kind){
 const identity=m.id.slice(f.gba?-16:-64);
 if(f.gba){
  if(kind==='starter'){f.emit(i,{...m,kind});return f.emit(i,{...m,kind},'selected');}
  const eggs=kind==='egg'?1:0,specialEvents=eggs?[]:[{...m,identity,kind:({obtained:'gift',hatched:'egg'})[kind]||kind,result:kind==='static'?'ko':'caught'}];
  return f.emit(i,null,'active',{eggs,specialEvents});
 }
 if(kind==='static')return f.emit(i,{...m,hp:0,method:'static'},'ko');
 const obj={...m,egg:kind==='egg'};
 return f.sync(i,{teamLive:{version:1,game,captureFlow:1,romSha:f.shas[i],frame:151+i,sampleAge:0,party:[obj],context:{location:f.zone,encounters:[],records:[{...obj,location:f.zone,kind}]}}});
}
for(const game of games)for(const zx of [false,true])for(const size of [2,3]){
 const key='23.3 '+game+' ZX='+zx+' seats='+size;
 const seats=Array.from({length:size},(_,i)=>i);
 test(key+' · starters, gifts, eggs, static',()=>{
  const f=open(game,zx,null,size);let v;
  for(const [j,kind,method] of [[1,'starter'],[2,'obtained','gift'],[3,'egg'],[3,'hatched','egg'],[4,'static','static']]){
   if(kind==='starter')f.emit(0,null);
   for(const i of seats)v=special(f,game,i,f.mon(j*10+i,j*10+i,j===1?types[i]:'ice'),kind);
   const t=v.manualTracker;
   if(kind==='starter'){assert.equal(t.pairs.length,1);assert.equal(Object.keys(t.pairs[0].members).length,size);if(f.gba)assert(Object.values(t.pairs[0].members).every(m=>m.kind==='starter'));else assert.equal(t.pairs[0].method,'starter');continue;}
   if(kind==='egg'){for(const id of f.ids)assert.equal(t.eggs[id],1);continue;}
   const q=t.waitingPairs[0];assert.equal(q?.specialKind,method);assert.equal(Object.keys(q.members).length,size);
   v=f.cmd(0,'confirmWaiting',{pairId:q.id,method:null,result:kind==='static'?'lost':'caught',revision:t.revision});
   if(kind!=='static'){const record=v.manualTracker.pairs.at(-1);if(f.gba)assert(Object.values(record.members).every(m=>m.kind===method));else assert.equal(record.method,method);}
  }
  assert.equal(v.manualTracker.pairs.length,3);assert.deepEqual(v.manualTracker.routes,{});
 });
 test(key+' · bonus, suspend to disk, reload, resume, epoch, seeds',t=>{
  const dir=mkdtempSync(join(tmpdir(),'pn230-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const f=open(game,zx,join(dir,'rooms.json'),size,true);f.emit(0,null);
  const a=seats.map(i=>f.mon(i+1,i+1,types[i])),owner=size-1;
  f.emit(owner,a[owner]);const pairId=f.cmd(owner,'markShiny',{encounterId:a[owner].id}).shinyBonus.current.id;
  f.emit(owner,a[owner],'caught');
  const v=restore(f,true);assert.equal(v.shinyBonus.current.id,pairId);
  for(const i of seats){
   if(zx)assert.equal(f.sync(i).playerSeed,f.seeds[i]);
   if(i!==owner){f.emit(i,a[i]);f.emit(i,a[i],'caught');}
  }
  assert.throws(()=>f.cmd(0,'confirmShiny',{epoch:null,pairId}));
  const done=f.cmd(0,'confirmShiny',{pairId});assert.deepEqual(done.manualTracker.routes,{});
  assert.equal(done.manualTracker.pairs[0].shinyOwner,f.ids[owner]);
 });
 test(key+' · restore partial catch, loss, shared water quota',()=>{
  const f=open(game,zx,null,size);f.emit(0,null);f.cmd(0,'armRoute',{zoneId:177,serial:0});const a=seats.map(i=>({...f.mon(i+1,i+1,types[i]),method:'water'}));
  f.emit(0,a[0]);f.emit(0,a[0],'caught');
  let v=restore(f,false);assert.equal(v.manualTracker.finished[f.ids[0]],'caught');
  for(const i of seats.slice(1))f.emit(i,a[i]);
  for(const i of seats.slice(1))v=f.emit(i,a[i],i===1?'fled':'caught');
  const q=v.manualTracker.waitingPairs[0];assert(q?.readyLost);
  v=f.cmd(0,'confirmWaiting',{pairId:q.id,method:'water',result:'lost',revision:v.manualTracker.revision});
  assert.equal(v.manualTracker.wildEnabled,false);assert.deepEqual(v.manualTracker.routes['z:177'],{water:true,name:'Percorso 29',grass:false,tallGrass:false});
 });
}
