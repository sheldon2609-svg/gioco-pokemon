import {open,games,flags} from './tracker230-fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
flags.routeClient=1;
const types=['fire','water','grass'];
const arm=(f,v,i=0)=>f.cmd(i,'armRoute',{serial:v.manualTracker.routeCapture.serial,zoneId:f.zone.id});
const members=(f,start)=>f.ids.map((_,i)=>({...f.mon(start+i,start+i,types[i]),method:i===0?'grass':'water'}));
const close=(f,v,method,result='caught')=>{
 const t=v.manualTracker,q=t.waitingPairs.find(q=>q.ready||q.readyLost);
 assert.ok(q,JSON.stringify(t.pending));return f.cmd(0,'confirmWaiting',{revision:t.revision,pairId:q.id,method,result});
};
for(const game of games)for(const zx of [false,true])for(const size of [2,3]){
 const label=game+' '+size+' '+(zx?'random':'classic');
 test(label+' · host arm, guest zone, stale actions, all manual methods, exhausted and Shiny',()=>{
  const f=open(game,zx,null,size),keys=types.slice(0,size).map((_,i)=>i);
  let v;for(const i of keys)v=f.emit(i,null);
  assert.equal(v.manualTracker.wildEnabled,false);assert.equal(v.manualTracker.routeCapture.ready,true);
  assert.throws(()=>arm(f,v,1));assert.throws(()=>f.cmd(0,'enableWild',{enabled:true}));
  const methods=game.startsWith('Nero')?['water','grass','tallGrass']:['water','grass'];
  const initial=v;
  for(const [j,method] of methods.entries()){
   const x=f.mon(110+j,110+j);v=f.emit(0,x);assert.deepEqual(v.manualTracker.pending,{});assert.ok(v.shinyBonus.candidates[f.ids[0]]);
   v=f.emit(0,x,'fled');assert.equal(v.manualTracker.waitingPairs.length,0);
   v=arm(f,v);assert.equal(v.manualTracker.wildEnabled,true);assert.throws(()=>arm(f,initial));
   v=f.emit(1,f.mon(90+j,90+j,'rock',{...f.zone,id:178}));assert.deepEqual(v.manualTracker.pending,{});
   const a=members(f,10+j*5);
   for(const i of keys)v=f.emit(i,a[i]);
   assert.equal(v.manualTracker.status,'valid');assert.equal(Object.keys(v.manualTracker.pending).length,size);
   for(const i of keys.slice().reverse())v=f.emit(i,a[i],'caught');
   const q=v.manualTracker.waitingPairs[0];assert(q.ready);assert.deepEqual(q.availableMethods.slice().sort(),methods.slice(j).sort());
   if(j)assert.throws(()=>close(f,v,methods[0]));
   v=close(f,v,method);assert.equal(v.manualTracker.routes['z:177'][method],true);
   assert.equal(v.manualTracker.wildEnabled,false);assert.equal(v.manualTracker.pairs.length,j+1);assert.throws(()=>arm(f,initial));
   for(const i of keys)v=f.emit(i,a[i],'caught');assert.deepEqual(v.manualTracker.pending,{});assert.equal(v.manualTracker.waitingPairs.length,0);
  }
  assert.throws(()=>arm(f,v),/esaurite/);const routes=structuredClone(v.manualTracker.routes);
  const a=members(f,53);v=f.emit(0,a[0]);v=f.cmd(0,'markShiny',{encounterId:a[0].id});const pairId=v.shinyBonus.current.id;
  for(const i of keys.slice(1))v=f.emit(i,a[i]);for(const i of keys)v=f.emit(i,a[i],'caught');
  assert(v.shinyBonus.ready);v=f.cmd(0,'confirmShiny',{pairId});assert.deepEqual(v.manualTracker.routes,routes);assert.equal(v.manualTracker.wildEnabled,false);
 });
 test(label+' · empty route change, active reservation, KO, loss, rearm',()=>{
  const f=open(game,zx,null,size);let v=f.emit(0,null);
  v=arm(f,v);const z={...f.zone,id:178,name:'Altro'};v=f.emit(0,null,'active',f.gba?{zone:z}:{location:z});
  assert.equal(v.manualTracker.wildEnabled,false);assert.throws(()=>arm(f,v));v=f.emit(0,null);v=arm(f,v);
  const a=members(f,34);v=f.emit(1,a[1]);v=f.emit(0,null,'active',f.gba?{zone:z}:{location:z});
  assert.equal(v.manualTracker.routeCapture.zone.id,177);
  v=f.emit(0,null);for(let i=0;i<size;i++)v=f.emit(i,a[i]);
  for(let i=0;i<size;i++)v=f.emit(i,{...a[i],hp:0},'ko');v=close(f,v,'water','lost');
  assert.equal(v.manualTracker.wildEnabled,false);assert.equal(v.manualTracker.routes['z:177'].water,true);
  v=arm(f,v);assert.equal(v.manualTracker.wildEnabled,true);
 });
 test(label+' · incompatible encounters keep route armed',()=>{
  const f=open(game,zx,null,size);let v=arm(f,f.emit(0,null));let a=members(f,60);a[1]=f.mon(62,66,'fire');
  for(let i=0;i<size;i++)v=f.emit(i,a[i]);assert.equal(v.manualTracker.status,'invalid');
  for(let i=0;i<2;i++)v=f.emit(i,a[i],'fled');
  assert.equal(v.manualTracker.wildEnabled,true);assert.deepEqual(v.manualTracker.routes,{});
  a=members(f,80);for(let i=0;i<2;i++)v=f.emit(i,a[i]);assert.equal(v.manualTracker.status,'valid');
 });
}
