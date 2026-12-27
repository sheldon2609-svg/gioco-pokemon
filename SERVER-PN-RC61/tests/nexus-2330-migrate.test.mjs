import test from 'node:test';
import assert from 'node:assert/strict';
import {open,games,flags} from './tracker230-fixture.mjs';
for(const game of games)for(const size of [2,3]){
 test(game+' · '+size+' · update during a legacy pending catch and retain its original zone',()=>{
  delete flags.routeClient;
  const f=open(game,false,null,size);
  f.enable();
  const a=f.ids.map((_,i)=>f.mon(i+1,i+1,['fire','water','grass'][i]));
  for(let i=0;i<size;i++)f.emit(i,a[i]);
  f.emit(0,a[0],'caught');
  flags.routeClient=1;
  let v=f.emit(0,a[0],'caught');
  assert.equal(v.manualTracker.routeCapture.zone.id,f.zone.id);
  for(let i=1;i<size;i++)v=f.emit(i,a[i],'caught');
  const q=v.manualTracker.waitingPairs[0];assert(q.ready);
  v=f.cmd(0,'confirmWaiting',{pairId:q.id,result:'caught',method:'water',revision:v.manualTracker.revision});
  assert.equal(v.manualTracker.wildEnabled,false);
  assert.equal(v.manualTracker.routes['z:177'].water,true);
  assert.equal(v.manualTracker.routes['z:177'].grass,false);
 });
 test(game+' · '+size+' · no carryover from disabled encounters or an old guest',()=>{
  flags.routeClient=1;
  const f=open(game,false,null,size),m=f.mon(1,1,'water');
  let v=f.emit(0,m);
  f.sync(1,{routeClient:0});
  assert.throws(()=>f.cmd(0,'armRoute',{serial:0,zoneId:f.zone.id}));
  f.emit(1,null);f.emit(0,m);
  f.cmd(0,'armRoute',{serial:0,zoneId:f.zone.id});
  for(const stage of ['active','caught']){v=f.emit(0,m,stage);assert.deepEqual(v.manualTracker.pending,{});assert.equal(v.manualTracker.waitingPairs.length,0);}
  assert(v.manualTracker.wildEnabled);
 });
}
