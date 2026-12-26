import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {open,games,fullTeam,flags,engineHash,protocol} from './tracker230-fixture.mjs';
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
 const key='23.0 '+game+' ZX='+zx+' seats='+size;
 const seats=Array.from({length:size},(_,i)=>i);
 test(key+' · starters, gifts, eggs, static',()=>{
  const f=open(game,zx,null,size);let v;
  for(const [j,kind,method] of [[1,'starter'],[2,'obtained','gift'],[3,'egg'],[3,'hatched','egg'],[4,'static','static']]){
   if(kind==='static')f.enable();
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
  const f=open(game,zx,join(dir,'rooms.json'),size,true);f.enable();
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
  const f=open(game,zx,null,size);f.enable();const a=seats.map(i=>({...f.mon(i+1,i+1,types[i]),method:'water'}));
  f.emit(0,a[0]);f.emit(0,a[0],'caught');
  let v=restore(f,false);assert.equal(v.manualTracker.finished[f.ids[0]],'caught');
  for(const i of seats.slice(1))f.emit(i,a[i]);
  for(const i of seats.slice(1))v=f.emit(i,a[i],i===1?'fled':'caught');
  const q=v.manualTracker.waitingPairs[0];assert(q?.readyLost);
  v=f.cmd(0,'confirmWaiting',{pairId:q.id,method:'water',result:'lost',revision:v.manualTracker.revision});
  assert.deepEqual(v.manualTracker.routes['z:177'],{water:true,name:'Percorso 29',grass:false,tallGrass:false});
 });
 if(size===3)test(key+' · eighteen members, evolution, box, shared KO even after healing',()=>{
  const {f,party,update,room}=fullTeam(game,zx);
  assert.equal(room.manualTracker.team.rows.length,6);assert(room.manualTracker.team.rows.every(r=>r.status==='valid'));
  for(const i of seats){
   const team=structuredClone(party[i]);
   team[0].species=140;team[0].primary=team[1].primary;team[0].types[0]=team[1].primary;
   const bad=update(i,team).manualTracker;
   assert.equal(bad.pairs.length,6);assert(bad.team.rows.some(r=>r.reasons.some(x=>x.code==='duplicate')));
   assert(update(i).manualTracker.team.rows.every(r=>r.status==='valid'));
   const boxed=update(i,team.slice(1)).manualTracker;
   assert.equal(boxed.pairs.length,6);assert(boxed.team.rows.some(r=>r.members[f.ids[i]].state==='absent'));
   update(i);
  }
  for(const i of seats){
   const team=structuredClone(party[i]);team[i].hp=0;team[i].faintConfirmed=true;update(i,team);
   const t=update(i).manualTracker;
   assert(t.pairs[i].fainted?.[f.ids[i]]);assert(t.team.rows[i].reasons.some(r=>r.code==='sharedFaint'));
  }
 });
}
for(const game of ['Nero','Nero 2'])for(const i of [0,1,2])test(game+' · isolated double '+i,()=>{
 const f=open(game);f.enable();const a=[0,1,2].map(j=>({...f.mon(1+j,1+j,types[j]),method:'tallGrass'}));
 for(const k of [0,1,2])if(k!==i)f.emit(k,a[k]);
 const m=f.mon(99,99,'ice');
 const v=f.emit(i,m,'active',{doubleBattle:true,opponents:[m,f.mon(98)],encounters:[{foe:m,location:f.zone,terrainHint:'tallGrass',doubleBattle:true,result:'active'}]});
 assert.equal(Object.keys(v.manualTracker.pending).length,2);assert(!v.manualTracker.pending[f.ids[i]]);
 assert.equal(f.emit(i,a[i]).manualTracker.status,'valid');
});
for(const i of [0,1,2])test('23.0 · leave and reconnect '+i,()=>{
 const f=open('Smeraldo',true);f.enable();const a=f.mon(33);f.emit(i,a);
 f.call(i,'leave');const v=f.sync((i+1)%3);assert.equal(v.players.length,3);assert(!v.players[i].online);
 assert.throws(()=>f.cmd(0,'loseLive',{revision:v.manualTracker.revision}));
 assert.throws(()=>f.r.execute('join',{code:v.code,name:'D',engineHash,protocol,...flags}));
 const w=f.sync(i);assert(w.players.every(p=>p.online));assert.equal(w.manualTracker.pending[f.ids[i]].id,a.id);
 assert.equal(w.playerSeed,f.seeds[i]);
});
for(const game of games){
 test(game+' · duplicate retries on a single player, terminal and stale observations',()=>{
  const f=open(game);f.enable();let v;
  for(const j of [0,1]){
   const zone={...f.zone,id:171+j};
   const a=[0,1,2].map(i=>f.mon(j*10+i+1,j*10+i+1,types[i],zone));
   for(const i of [1,0]){f.emit(i,a[i]);f.emit(i,a[i],'caught');}
   if(j===1){
    const repeat=f.mon(99,1,'ice',zone);
    v=f.emit(2,repeat);
    assert.deepEqual(Object.keys(v.manualTracker.rerollRequired),[f.ids[2]]);
    v=f.emit(2,repeat,'fled');
    for(const i of [0,1])assert.equal(v.manualTracker.pending[f.ids[i]].id,a[i].id);
   }
   f.emit(2,a[2]);v=f.emit(2,a[2],'caught');
   assert(v.manualTracker.waitingPairs[0].ready);
   v=f.emit(2,a[2],'fled');assert(v.manualTracker.waitingPairs[0].ready);
   v=f.cmd(0,'confirmWaiting',{pairId:v.manualTracker.waitingPairs[0].id,revision:v.manualTracker.revision,method:'grass'});
   v=f.emit(1,a[1]);assert.equal(v.manualTracker.pairs.length,j+1);assert.deepEqual(v.manualTracker.pending,{});
  }
 });
 for(const owner of [1,2])test(game+' · Shiny area, owner, loss and abandoned bonus '+owner,()=>{
  const f=open(game,true);f.enable();
  const a=f.mon(91,9,'water');f.emit(owner,a);
  const pairId=f.cmd(owner,'markShiny',{encounterId:a.id}).shinyBonus.current.id;
  const other=3-owner;
  let v=f.emit(other,f.mon(90,8,'grass',{...f.zone,id:229}));
  assert(!v.shinyBonus.current.members[f.ids[other]]);
  v=f.emit(owner,a,'fled');assert(v.shinyBonus.current.failed);
  assert.throws(()=>f.cmd(other,'loseShiny',{pairId,abandon:true}));
  v=f.cmd(owner,'loseShiny',{pairId});assert(!v.shinyBonus.current);assert.deepEqual(v.manualTracker.routes,{});
  assert.throws(()=>f.cmd(owner,'loseShiny',{pairId}));
 });
 test(game+' · manual loss of third result, duplicate operation and quota',()=>{
  const f=open(game);f.enable();let v;
  for(const i of [2,0]){
   const a=f.mon(101+i,101+i,types[i]);f.emit(i,a);v=f.emit(i,a,'caught');
  }
  v=f.cmd(0,'loseLive',{resolveMissing:true,revision:v.manualTracker.revision});
  const q=v.manualTracker.waitingPairs[0];assert(q?.readyLost);
  v=f.cmd(0,'confirmWaiting',{pairId:q.id,revision:v.manualTracker.revision,result:'lost',method:'grass'});
  assert.equal(v.manualTracker.routes['z:177'].grass,true);
  assert.equal(v.manualTracker.pairs.length,0);
 });
 test(game+' · lobby, new seeds, change ROM, prior generation rejected',()=>{
  const f=open(game,true);
  const old=f.start.runId;
  f.sync(1,{consoleOpen:true,wipe:{confirmed:true,count:1,epoch:null,runId:old,sha:f.shas[1]}});
  for(const i of [2,0,1])f.call(i,'run',{command:'finish',closed:true});
  const next=f.call(0,'run',{command:'lobby'});assert.notEqual(next.runId,old);
  const seeds=f.ids.map((_,i)=>f.sync(i,{runId:next.runId}).playerSeed);assert.equal(new Set(seeds).size,3);
  assert(seeds.every(x=>!f.seeds.includes(x)));
  assert.throws(()=>f.call(1,'run',{command:'change-game',runId:next.runId}));
  const v=f.call(0,'run',{command:'change-game',runId:next.runId});
  assert(!v.started&&!v.configured&&v.allowSharedPrimary);assert.equal(v.players.length,3);
  assert.throws(()=>f.call(0,'run',{command:'restart',runId:old}));
  assert.throws(()=>f.call(2,'leave',{runId:old}));
 });
}
