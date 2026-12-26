import test from 'node:test';
import assert from 'node:assert/strict';
import {open,games} from './tracker229-fixture.mjs';
for(const game of games)for(const zx of [false,true])for(const owner of [0,1]){
 test('22.9 '+game+' ZX='+zx+' owner='+owner+' · first bonus, reroll, normal quota, second bonus',()=>{
  const {ids,mon,emit,enable,cmd,gba}=open(game,zx),other=1-owner;
  const shiny=mon(1),bad=mon(2,26),good=mon(3,7,'water');
  assert.deepEqual(emit(owner,shiny).shinyBonus.candidates,{});
  enable();
  const id=emit(owner,shiny).shinyBonus.candidates[ids[owner]].id;
  assert.throws(()=>cmd(other,'markShiny',{encounterId:id}));
  emit(other,bad);
  let v=cmd(owner,'markShiny',{encounterId:id});
  const pairId=v.shinyBonus.current.id;
  assert.equal(v.shinyBonus.current.reroll.player,ids[other]);
  assert.equal(v.shinyBonus.current.owner,ids[owner]);
  assert.deepEqual(v.manualTracker.rerollRequired,{});
  assert.deepEqual(v.manualTracker.pending,{});
  assert.throws(()=>cmd(other,'markShiny',{encounterId:bad.id}));
  assert.throws(()=>cmd(0,'confirmShiny',{pairId}));
  emit(other,bad,'fled');emit(owner,shiny,'caught');
  v=emit(other,good);assert.equal(v.shinyBonus.current.reroll,null);
  assert.equal(v.shinyBonus.current.members[ids[owner]].mon.id,id);
  v=emit(other,good,'caught');assert(v.shinyBonus.ready);
  assert.throws(()=>cmd(1,'confirmShiny',{pairId}),/host/);
  v=cmd(0,'confirmShiny',{pairId});assert.equal(v.shinyBonus.current,null);
  assert.equal(v.manualTracker.pairs[0].shinyOwner,ids[owner]);
  assert.throws(()=>cmd(0,'confirmShiny',{pairId}));
  v=emit(other,good,'caught');assert.deepEqual(v.manualTracker.routes,{});
  assert.equal(v.manualTracker.waitingPairs.length,0);assert.equal(v.manualTracker.lostAttempts.length,0);
  assert.equal(v.manualTracker.pairs.length,1);
  const x=mon(4,1,'grass'),y=mon(5,4,'fire');
  emit(0,x);emit(1,y);emit(0,x,'caught');v=emit(1,y,'caught');
  const normal=v.manualTracker.waitingPairs[0];assert(normal?.ready);
  v=cmd(0,'confirmWaiting',{pairId:normal.id,method:'grass',result:'caught',revision:v.manualTracker.revision});
  const route=structuredClone(v.manualTracker.routes);assert(route['z:177'].grass);
  const another=mon(6,23,'poison'),partner=mon(7,74,'rock');
  v=emit(owner,another);assert.equal(v.shinyBonus.candidates[ids[owner]].id,another.id);
  v=cmd(owner,'markShiny',{encounterId:another.id});
  const bonus=v.shinyBonus.current.id;
  const dup=mon(8,7,'water');v=emit(other,dup);assert.match(v.shinyBonus.current.reroll.reason,/registrata/);
  emit(other,dup,'fled');emit(other,partner);emit(other,partner,'caught');emit(owner,another,'caught');
  v=cmd(0,'confirmShiny',{pairId:bonus});
  assert.deepEqual(v.manualTracker.routes,route);assert.equal(v.manualTracker.pairs.length,3);
  assert.equal(v.manualTracker.lostAttempts.length,0);
 });
}
for(const game of games){
 test('22.9 '+game+' · only wild, same area, no stale claim, loss outside quota',()=>{
  const {zone,mon,emit,cmd,enable,gba,ids,tick,sync}=open(game);
  enable();const a=mon(1),b=mon(2,7,'water',{...zone,id:178});
  for(const kind of ['static','starter','gift','egg']){
   const v=emit(1,{...a,kind},'active',gba?{}:{wild:false,encounters:[]});
   assert(!v.shinyBonus.candidates[ids[1]]);
  }
  emit(0,a);tick(6001);assert.throws(()=>cmd(0,'markShiny',{encounterId:a.id}));
  sync(1);emit(0,a);let v=cmd(0,'markShiny',{encounterId:a.id});
  const pairId=v.shinyBonus.current.id;
  v=emit(1,b);assert.equal(v.shinyBonus.current.members[ids[1]],undefined);
  tick(20000);sync(1);v=sync(0);assert(!v.shinyBonus.current.failed);
  emit(0,a,'fled');v=cmd(0,'loseShiny',{pairId});
  assert.deepEqual(v.manualTracker.routes,{});assert.equal(v.manualTracker.lostAttempts.length,0);
 });
 test('22.9 '+game+' · old peer disables the button and stale frames clear it',()=>{
  const f=open(game);f.enable();f.sync(1,{shinyClient:0});
  assert.deepEqual(f.emit(0,f.mon(1)).shinyBonus.candidates,{});
  f.sync(1);f.emit(0,f.mon(1));assert.deepEqual(f.sync(0).shinyBonus.candidates,{});
 });
}
for(const game of games){
 test('22.9 '+game+' · caught owner survives group checkpoint, run reset clears bonus',()=>{
  const f=open(game),{mon,ids,cmd,sync,call,emit,enable,shas}=f;
  enable();const a=mon(1),b=mon(2,7,'water');emit(0,a);
  const pairId=cmd(0,'markShiny',{encounterId:a.id}).shinyBonus.current.id;
  emit(0,a,'caught');
  for(const i of [0,1])sync(i,{checkpointReady:true});
  const checkpoint=(i,command,data={})=>call(i,'checkpoint',{command,...data});
  const cp=checkpoint(0,'request').checkpoints.pending.id;
  assert.throws(()=>cmd(0,'loseShiny',{pairId,abandon:true}));
  const proof=i=>({sha:shas[i],digest:String(i+1).repeat(64)});
  for(const i of [0,1])checkpoint(i,'ack',{id:cp,...proof(i)});
  cmd(0,'loseShiny',{pairId,abandon:true});
  const id=checkpoint(0,'restore-request',{id:cp}).checkpoints.restore.id;
  for(const command of ['restore-prepared','restore-applied'])for(const i of [0,1])checkpoint(i,command,{id,...proof(i)});
  for(const i of [0,1])sync(i,{restoreReady:id});
  const view=checkpoint(0,'restore-release',{id});
  assert.equal(view.shinyBonus.current.members[ids[0]].result,'caught');
  assert.throws(()=>cmd(0,'loseShiny',{pairId,abandon:true}),/aggiornata/);
  f.restore(id);emit(1,b);emit(1,b,'caught');
  const done=cmd(0,'confirmShiny',{pairId});
  assert.equal(done.manualTracker.pairs[0].shinyOwner,ids[0]);
  const c=mon(3,4,'fire');emit(0,c);cmd(0,'markShiny',{encounterId:c.id});
  const end=sync(0,{consoleOpen:true,wipe:{confirmed:true,count:1,sha:shas[0],runId:done.runId,epoch:id}});
  assert(end.defeat);
  for(const i of [0,1])call(i,'run',{command:'finish',closed:true});
  const fresh=call(0,'run',{command:'restart'});
  assert.notEqual(fresh.runId,done.runId);assert.equal(fresh.shinyBonus.current,null);
  assert.deepEqual(fresh.manualTracker.pairs,[]);
 });
}
for(const game of games.slice(2)){
 test('22.9 '+game+' · static, wrong ownership, uncertain readings and compatible different terrain',()=>{
  const {cmd,emit,enable,mon,zone,ids}=open(game);enable();
  const a=mon(1),b=mon(2,4,'fire'),c=mon(3,7,'water');
  const event=(foe,terrainHint)=>({foe,location:zone,result:'active',terrainHint});
  assert.deepEqual(emit(0,a,'active',{encounters:[event(a,'static')]}).shinyBonus.candidates,{});
  emit(0,b);cmd(0,'markShiny',{encounterId:b.id});
  let v=emit(1,c,'active',{encounters:[event(c,'water')]});
  assert(v.shinyBonus.current.members[ids[1]]);
  v=emit(0,b,'active',{battle:false,opponents:[],encounters:[{...event(b,'grass'),capturePending:true}]});
  assert.equal(v.shinyBonus.current.members[ids[0]].result,'active');
  v=emit(0,null,'active',{battle:null,records:[{...mon(4,4,'fire'),kind:'caught',location:zone,source:a.id}]});
  assert.equal(v.shinyBonus.current.members[ids[0]].result,'active');
  emit(0,b,'caught');v=emit(1,c,'caught');assert(v.shinyBonus.ready);
  assert.equal(v.ssRound.slots[ids[0]].foe.id,a.id);
 });
}
for(const game of ['Nero','Nero 2']){
 test('22.9 '+game+' · wild double and survivor excluded, dark grass single allowed',()=>{
  const {cmd,emit,enable,mon,zone,ids}=open(game);enable();
  const a=mon(1),b=mon(2,4,'fire'),c=mon(3,7,'water');
  emit(0,a);cmd(0,'markShiny',{encounterId:a.id});emit(0,a,'caught');
  const double={doubleBattle:true,opponents:[b,c]};
  emit(1,b,'active',double);
  assert(!emit(1,c).shinyBonus.current.members[ids[1]]);
  const x=mon(4,7,'water');
  const v=emit(1,x,'active',{encounters:[{foe:x,location:zone,result:'active',terrainHint:'tallGrass'}]});
  assert.equal(v.shinyBonus.current.members[ids[1]].mon.id,x.id);
 });
}
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
for(const game of games)test('22.9 '+game+' · water, locked side, suspend, disk restart and resume',t=>{
 const dir=mkdtempSync(join(tmpdir(),'pn229-'));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const f=open(game,true,join(dir,'rooms.json')),{mon,ids,cmd,sync,call,emit,enable,shas}=f;
 enable();const a={...mon(1),method:'water'},b=mon(2,7,'water'),extra=mon(3,4,'fire');
 emit(1,a,'active',f.gba?{}:{encounters:[{foe:a,location:f.zone,result:'active',terrainHint:'water'}]});
 const current=cmd(1,'markShiny',{encounterId:a.id}).shinyBonus.current;
 assert.equal(current.members[ids[1]].mon.method,'water');
 emit(1,a,'caught');emit(1,extra);const idle=emit(1,extra,'fled');
 assert.equal(idle.shinyBonus.current.members[ids[1]].mon.id,a.id);
 assert.deepEqual(idle.manualTracker.pending,{});assert.equal(idle.manualTracker.waitingPairs.length,0);
 for(const i of [0,1])sync(i,{checkpointReady:true});
 const checkpoint=(i,command,data={})=>call(i,'checkpoint',{command,...data});
 const cp=checkpoint(0,'suspend-request').checkpoints.pending.id;
 const proof=i=>({sha:shas[i],digest:String(i+1).repeat(64)});
 for(const i of [0,1])checkpoint(i,'ack',{id:cp,...proof(i)});
 f.reload();
 for(const i of [0,1]){
  const v=sync(i,{consoleOpen:false});
  assert.equal(v.shinyBonus.current.id,current.id);assert.equal(v.manualTracker.pairs.length,0);
 }
 const id=checkpoint(0,'resume-request').checkpoints.restore.id;
 for(const command of ['restore-prepared','restore-applied'])for(const i of [0,1])checkpoint(i,command,{id,...proof(i)});
 for(const i of [0,1])sync(i,{restoreReady:id});
 const view=checkpoint(0,'restore-release',{id});
 assert.deepEqual(view.shinyBonus.candidates,{});assert.equal(view.shinyBonus.current.members[ids[1]].result,'caught');
 f.restore(id);emit(0,b);emit(0,b,'caught');
 const done=cmd(0,'confirmShiny',{pairId:current.id});
 assert.equal(done.manualTracker.pairs[0].shinyOwner,ids[1]);assert.deepEqual(done.manualTracker.routes,{});
 assert.equal(done.manualTracker.waitingPairs.length,0);
});
