import {open,games} from './tracker230-fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
const trainers=[0,1,2],types=['fire','water','grass'];
const set=f=>trainers.map(i=>f.mon(i+1,i+1,types[i]));
for(const game of games)for(const zx of [false,true]){
 const title='23.0 '+game+' ZX='+zx;
 for(const bad of [[0,1],[0,2],[1,2],[0,1,2]])test(title+' · reroll '+bad,()=>{
  const f=open(game,zx);f.enable();
  const a=set(f),third=trainers.find(i=>!bad.includes(i));
  if(third!=null){f.emit(third,a[third]);f.emit(third,a[third],'caught');}
  let v;
  for(const i of bad){a[i]=f.mon(i+10,i+10,'poison');v=f.emit(i,a[i]);}
  assert.deepEqual(Object.keys(v.manualTracker.rerollRequired).sort(),bad.map(i=>f.ids[i]).sort());
  for(const i of bad)v=f.emit(i,a[i],i===bad[0]?'caught':'fled');
  assert.equal(v.manualTracker.waitingPairs.length,0);
  assert.deepEqual(v.manualTracker.routes,{});
  if(third!=null){
   v=f.emit(third,f.mon(120,12,'rock'));
   assert.equal(v.manualTracker.pending[f.ids[third]].id,a[third].id);
   const other=f.mon(99,99,types[third]);
   v=f.emit(bad[0],other);assert(!v.manualTracker.rerollRequired[f.ids[third]]);
   f.emit(bad[0],{...other,hp:0},'ko');
  }
  for(const i of bad){a[i]=f.mon(i+30,i+30,types[i]);v=f.emit(i,a[i]);}
  assert.equal(v.manualTracker.status,'valid');
  for(const i of [...bad].reverse())v=f.emit(i,a[i],'caught');
  const q=v.manualTracker.waitingPairs[0];assert(q?.ready);
  const d={revision:v.manualTracker.revision,pairId:q.id,method:'grass'};
  for(const g of [1,2])assert.throws(()=>f.cmd(g,'confirmWaiting',d));
  v=f.cmd(0,'confirmWaiting',d);assert.throws(()=>f.cmd(0,'confirmWaiting',d));
  for(const i of trainers)assert.equal(v.manualTracker.pairs[0].members[f.ids[i]].species,a[i].species);
 });
 for(const owner of trainers)test(title+' · Shiny '+owner,()=>{
  const f=open(game,zx);f.enable();const a=set(f),[x,y]=trainers.filter(i=>i!==owner);
  f.emit(owner,a[owner]);const clash=f.mon(80,80,types[x]);
  f.emit(x,a[x]);f.emit(y,clash);
  let v=f.cmd(owner,'markShiny',{encounterId:a[owner].id});
  const pairId=v.shinyBonus.current.id;
  assert.deepEqual(v.shinyBonus.current.reroll.players.sort(),[f.ids[x],f.ids[y]].sort());
  f.emit(owner,a[owner],'caught');f.emit(x,a[x],'fled');f.emit(y,clash,'ko');
  assert.throws(()=>f.cmd(x,'markShiny',{encounterId:a[x].id}));
  a[x]=f.mon(120,120,types[x]);
  for(const i of [y,x]){f.emit(i,a[i]);v=f.emit(i,a[i],'caught');}
  assert(v.shinyBonus.ready);assert.deepEqual(v.manualTracker.pending,{});
  for(const i of [1,2])assert.throws(()=>f.cmd(i,'confirmShiny',{pairId}));
  v=f.cmd(0,'confirmShiny',{pairId});assert.deepEqual(v.manualTracker.routes,{});
  assert.equal(v.manualTracker.pairs[0].shinyOwner,f.ids[owner]);
 });
 for(const size of [2,3])test(title+' · '+size+' players, lobby, cap, candy, quota, restart',()=>{
  const f=open(game,zx,null,size,true);let v=f.enable();
  assert.equal(v.allowSharedPrimary,size===3);
  assert.equal(v.capacity,size);assert.equal(v.rareCandyEnabled,true);assert.equal(v.levelCap.limit,12);
  if(zx)assert.equal(new Set(f.seeds).size,size);
  const a=set(f).slice(0,size);
  for(let i=0;i<size;i++){v=f.emit(i,a[i]);assert.equal(v.manualTracker.status,i===size-1?'valid':'waiting');}
  for(let i=size-1;i>=0;i--)v=f.emit(i,a[i],'caught');
  const q=v.manualTracker.waitingPairs[0];assert(q?.ready);
  v=f.cmd(0,'confirmWaiting',{revision:v.manualTracker.revision,pairId:q.id,method:'grass'});
  assert.equal(v.manualTracker.routes['z:177'].grass,true);
  v=f.emit(0,f.mon(222,22,'rock'));assert.deepEqual(v.manualTracker.pending,{});
  v=f.sync(size-1,{consoleOpen:true,wipe:{confirmed:true,count:1,epoch:null,runId:v.runId,sha:f.shas[size-1]}});
  assert.equal(v.defeat.loser,f.ids[size-1]);
  for(let i=0;i<size;i++){
   assert.throws(()=>f.call(0,'run',{command:'restart'}));
   f.call(i,'run',{command:'finish',closed:true});
  }
  v=f.call(0,'run',{command:'restart'});assert.notEqual(v.runId,f.start.runId);
  assert(v.rareCandyEnabled);assert.equal(v.levelCap.limit,12);
  if(zx)assert(!f.seeds.includes(v.playerSeed));
  assert.throws(()=>f.cmd(size-1,'enableWild',{enabled:true}));
 });
}
