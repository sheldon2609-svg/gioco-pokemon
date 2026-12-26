import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createRelay} from '../multiplayer/relay.mjs';
import {caps,mon,x,y,foe,other,location,ds,event} from './tracker226-fixture.mjs';

const terrain=(m,hint,result='active')=>{
 const c=event(m,result);c.encounters[0].terrainHint=hint;return c;
};
const games=['SoulSilver','Platino','Nero','Nero 2'];
for(const game of games){
 const gen5=game.startsWith('Nero');
 for(const random of [false,true])for(const result of ['caught','ko','fled','lost','missing']){
  test(game+(random?' ZX':' classic')+' · shared tracker, locked side, '+result,()=>{
   const {a,b,send,caught,command,confirm,peek}=ds(game,random);
   send(0,[],event(foe));
   const initial=send(1,[],event(x)).manualTracker;
   assert.equal(initial.ds,true);assert.equal(initial.status,'valid');assert(!initial.failedAttempt);
   assert.throws(()=>command(1,'loseLive'));assert.throws(()=>command(0,'loseLive',{resolveMissing:true}));
   if(result==='lost')assert.equal(command(0,'loseLive').manualTracker.failedAttempt,true);
   const one=caught(0,y,foe.id).manualTracker;
   assert.equal(one.finished[a],'caught');assert.equal(one.pending[a].identity,y.id);
   assert.equal(send(0,[y],event(other)).manualTracker.pending[a].id,foe.id);
   assert.throws(()=>command(0,'repairLink',{members:{[a]:y.id,[b]:x.id}}));
   if(result==='caught'||result==='lost')caught(1,mon('8'),x.id);
   else if(result==='missing'){
    assert.equal(send(1,[],{encounters:[]}).manualTracker.waitingPairs.length,0);
    command(0,'loseLive',{resolveMissing:true});
   }else send(1,[],event(x,result));
   const waiting=peek().manualTracker.waitingPairs;assert.equal(waiting.length,1);
   const q=waiting[0],ok=result==='caught',outcome=ok?'caught':'lost';
   assert.equal(q.ready,ok);assert.equal(q.readyLost,!ok);assert.equal(q.members[a].identity,y.id);
   assert.deepEqual(q.availableMethods,['grass']);
   assert.throws(()=>confirm(outcome,'water'));assert.throws(()=>confirm(outcome,'grass',1));
   assert.throws(()=>confirm(ok?'lost':'caught'));
   assert.throws(()=>command(0,'confirmWaiting',{result:outcome,method:'grass',pairId:q.id,revision:initial.revision}));
   const t=confirm(outcome).manualTracker;
   assert.equal(t.pairs.length,+ok);assert.equal(t.lostAttempts.length,+!ok);
   assert.equal(t.routes['z:177'].grass,true);assert(!t.routes['z:177'].water);
   assert.throws(()=>command(0,'confirmWaiting',{result:outcome,method:'grass',pairId:q.id}));
   assert.deepEqual(send(0,[y],event(mon('9',35,'normal'))).manualTracker.pending,{});
   assert.equal(send(0,[y],terrain(mon('a',12,'bug'),'water')).manualTracker.pending[a].method,'water');
  });
 }
 test(game+' · trainers, uncertain telemetry, single loss, unknown method',()=>{
  const {a,send,confirm}=ds(game);
  assert.deepEqual(send(0,[],{battle:true,wild:false,encounters:[],opponents:[x]}).manualTracker.pending,{});
  send(0,[],terrain(foe,undefined));
  const unknown=send(0,[],{battle:null}).manualTracker;assert.equal(unknown.pending[a].id,foe.id);assert(!unknown.failedAttempt);
  const t=send(0,[],terrain(foe,undefined,'fled')).manualTracker;
  assert.equal(t.waitingPairs[0].singleFailure,true);assert(t.waitingPairs[0].readyLost);
  assert.deepEqual(t.waitingPairs[0].availableMethods,gen5?['grass','tallGrass','water']:['grass','water']);
  assert.throws(()=>confirm('lost',null));assert.equal(confirm('lost','water').manualTracker.lostAttempts.length,1);
  assert.deepEqual(send(0,[],terrain(x,undefined)).manualTracker.pending,{});
 });
 test(game+' · type and species conflict, skip, reroll and stale events',()=>{
  const {a,b,send,command}=ds(game),bad=mon('5',9,'water');
  send(0,[],event(foe));const invalid=send(1,[],event(bad)).manualTracker;
  assert(invalid.reasons.includes('Stesso tipo primario'));assert.equal(Object.keys(invalid.rerollRequired).length,2);
  assert.equal(command(0,'skip').manualTracker.skipRequested,true);
  send(1,[],event(bad,'ko'));const skipped=send(0,[],event(foe,'fled')).manualTracker;
  assert.deepEqual(skipped.routes,{});assert.equal(skipped.lostAttempts.length,0);
  assert.deepEqual(send(0,[],event(foe)).manualTracker.pending,{});
  const first=send(0,[],event(x)).manualTracker;assert(!first.rerollRequired[a]);assert(first.rerollRequired[b]);
  const again=send(1,[],event(mon('8'))).manualTracker;
  assert(again.reasons.includes('Stessa specie nella coppia'));assert.equal(again.status,'invalid');
 });
 test(game+' · delayed PC ownership, evolution, shared KO remains after healing',()=>{
  const {a,b,send,caught,confirm}=ds(game);
  send(0,[],event(foe));send(1,[],event(x));
  assert(send(0,[],event(foe,'fled')).manualTracker.failedAttempt);
  send(0,[],{records:[{...y,kind:'caught',location,source:foe.id}]});caught(1,mon('8'),x.id);
  const t=confirm().manualTracker;assert.equal(t.pairs[0].members[a].identity,y.id);
  assert.equal(t.team.rows[0].members[a].state,'absent');
  const evo={...y,species:8};
  assert.equal(send(0,[evo],{encounters:[]}).manualTracker.pairs[0].members[a].species,8);
  if(gen5)assert(!send(0,[{...evo,hp:0}]).manualTracker.pairs[0].fainted);
  send(0,[{...evo,hp:0,faintConfirmed:true}]);
  const healed=send(0,[evo]).manualTracker;assert(healed.pairs[0].fainted[a]);assert(!healed.pairs[0].fainted[b]);
  assert(healed.team.rows[0].reasons.some(r=>r.code==='sharedFaint'));
 });
 test(game+' · selected starters, retained gifts, hatch and static failure do not consume terrain',()=>{
  const {a,send,confirm}=ds(game);
  const special=(i,m,kind)=>send(i,[m],{encounters:[],records:[{...m,location,kind}]}).manualTracker;
  assert.equal(special(0,x,'starter').finished[a],'selected');
  assert.equal(special(1,y,'starter').pairs[0].method,'starter');
  for(const [kind,method,l,r] of [['obtained','gift',mon('6',20),mon('7',21)],['hatched','egg',mon('8',27),mon('9',28)]]){
   if(method==='egg'){assert.equal(special(0,{...l,egg:true},'egg').eggs[a],1);special(1,{...r,egg:true},'egg');}
   assert.equal(special(0,l,kind).specialPending[a][0].kind,method);
   const q=special(1,r,kind).waitingPairs[0];assert(q.ready);assert(q.reasons.length);
   assert.throws(()=>confirm('caught','grass'));
   assert.equal(confirm('caught',null).manualTracker.pairs.at(-1).method,method);
  }
  const first=send(1,[],terrain(other,'static','ko')).manualTracker;
  assert.equal(first.waitingPairs.length,0);assert.equal(Object.values(first.specialPending).flat()[0].result,'ko');
  const stat=send(0,[],terrain(mon('b',14,'bug'),'static','fled')).manualTracker;
  assert.equal(stat.waitingPairs[0].specialKind,'static');assert(stat.waitingPairs[0].readyLost);
  const t=confirm('lost',null).manualTracker;
  assert.deepEqual(t.routes,{});assert.equal(t.specialAttempts.length,3);assert.equal(t.eggs[a],0);
 });
 test(game+' · manual repair requires two present, alive, unassigned members',()=>{
  const {a,b,send,command}=ds(game),members={[a]:y.id,[b]:x.id};
  send(0,[y]);assert.throws(()=>command(0,'repairLink',{members}));
  send(1,[{...x,egg:true}]);assert.throws(()=>command(0,'repairLink',{members}));
  send(1,[x]);assert.throws(()=>command(1,'repairLink',{members}));
  assert.equal(command(0,'repairLink',{members}).manualTracker.pairs.length,1);
  assert.throws(()=>command(0,'repairLink',{members}));
 });
 test(game+' · relay restart preserves pending identity',t=>{
  const dir=mkdtempSync(join(tmpdir(),'pn226-'));t.after(()=>rmSync(dir,{force:true,recursive:true}));
  const file=join(dir,'rooms.json'),f=ds(game,false,file);
  f.send(0,[],event(foe));f.send(1,[],event(x));f.caught(0,y,foe.id);
  const relay=createRelay({file,now:()=>1010}),v=relay.execute('sync',{...caps,...f.auth(0)}).room;
  assert.equal(v.manualTracker.pending[f.a].identity,y.id);assert.equal(v.manualTracker.pending[f.b].id,x.id);
 });
 test(game+' · checkpoint lock and full restore keep the reserved encounter',()=>{
  const {a,b,send,caught,call,command,confirm}=ds(game),sha='b'.repeat(64);
  const cp=(i,command,data={})=>call(i,'checkpoint',{command,...data});
  const sync=(i,data={})=>call(i,'sync',{...caps,checkpointReady:true,...data});
  send(0,[],event(foe));send(1,[],event(x));caught(0,y,foe.id);
  sync(0);sync(1);
  const id=cp(0,'request').checkpoints.pending.id;
  assert.throws(()=>command(0,'loseLive'),/checkpoint/);
  const proof=i=>({sha,digest:(i?'2':'1').repeat(64)});
  for(const i of [0,1])cp(i,'ack',{id,...proof(i)});
  send(1,[],event(x,'ko'));assert.equal(confirm('lost').manualTracker.lostAttempts.length,1);
  const token=cp(0,'restore-request',{id}).checkpoints.restore.id;
  assert.throws(()=>command(0,'loseLive'),/ipristino/);
  for(const stage of ['restore-prepared','restore-applied'])for(const i of [0,1])cp(i,stage,{id:token,...proof(i)});
  for(const i of [0,1])sync(i,{restoreReady:token});
  const t=cp(0,'restore-release',{id:token}).manualTracker;
  assert.equal(t.lostAttempts.length,0);assert.equal(t.pending[a].identity,y.id);assert.equal(t.pending[b].id,x.id);
  assert.equal(send(0,[y],event(other)).manualTracker.pending[a].identity,y.id);
 });
 test(game+' · a lone duplicate does not force the partner to reroll',()=>{
  const {a,b,send}=ds(game);
  send(0,[y],{records:[{...y,kind:'starter',location}]});send(1,[x],{records:[{...x,kind:'starter',location}]});
  const duplicate=send(0,[y],event(foe)).manualTracker;
  assert(duplicate.duplicateByPlayer[a]);assert(!duplicate.rerollRequired[b]);
  const next=send(0,[y],event(foe,'fled')).manualTracker;
  assert.deepEqual(next.rerollRequired,{});assert.deepEqual(next.routes,{});assert(!next.waitingPairs.length);
 });
 test(game+' · no live level cap without engine confirmation',()=>{
  const {call}=ds(game);
  assert.throws(()=>call(0,'tracker',{action:'levelCap',enabled:true,limit:10,revision:0}));
 });
 if(gen5)for(const i of [0,1])test(game+' · individual double skip for player '+i+' with partner reserved in tall grass',()=>{
  const {a,b,send,caught,confirm}=ds(game),ids=[a,b],j=1-i;
  send(j,[],terrain(x,'tallGrass'));
  const d=terrain(foe,'tallGrass');d.doubleBattle=true;d.opponents=[foe,other];d.encounters[0].doubleBattle=true;
  const t=send(i,[],d).manualTracker;
  assert.deepEqual(Object.keys(t.pending),[ids[j]]);assert.deepEqual(t.rerollRequired,{});
  const bad=send(i,[y],{encounters:[],records:[{...y,kind:'caught',source:foe.id,location,doubleBattle:true}]}).manualTracker;
  assert(!bad.pending[ids[i]]);assert.equal(bad.pending[ids[j]].id,x.id);
  assert(bad.team.rows.some(r=>r.reasons.some(v=>v.code==='lostPair')));
  const single=mon('6',9,'water');send(i,[],terrain(single,'tallGrass'));caught(i,mon('7',9,'water'),single.id);
  const ready=caught(j,mon('8'),x.id).manualTracker.waitingPairs[0];
  assert(ready.ready);assert.deepEqual(ready.availableMethods,['tallGrass']);assert.equal(ready.members[ids[j]].id,x.id);
  const row=confirm('caught','tallGrass').manualTracker.routes['z:177'];assert(row.tallGrass&&!row.grass&&!row.water);
 });
}
for(const game of games)for(const random of [false,true])test(game+(random?' ZX':' classic')+' · live Level Cap only after both verified engines report OFF',()=>{
 const {call}=ds(game,random,null,true);
 const report=(i,limit=0,pending=null)=>call(i,'sync',{...caps,capStatus:{romSha:(random?i?'d':'c':'b').repeat(64),version:4,ready:true,limit,pending}});
 const set=(i,revision=0,limit=13)=>call(i,'tracker',{action:'levelCap',enabled:!!limit,limit,revision});
 report(0);assert.throws(()=>set(0));report(1,0,9);assert.throws(()=>set(0));
 report(1);assert.throws(()=>set(1));assert.equal(set(0).levelCap.limit,13);
 assert.throws(()=>set(0,0,14));report(0,13);report(1,13);assert.equal(set(0,1,14).levelCap.limit,14);
 assert.throws(()=>set(0,2,null));
});
for(const game of games){
 test(game+' · a manual loss can be completed when terminal telemetry is missing',()=>{
  const {send,command,confirm}=ds(game);
  send(0,[],event(foe));send(1,[],event(x));command(0,'loseLive');
  send(0,[],{encounters:[]});send(1,[],{encounters:[]});
  const t=command(0,'loseLive',{resolveMissing:true}).manualTracker;
  assert(t.waitingPairs[0].readyLost);assert.equal(confirm('lost').manualTracker.lostAttempts.length,1);
 });
 test(game+' · a gift remains independent when only one terrain is available',()=>{
  const {send,confirm}=ds(game);
  send(0,[],event(foe,'ko'));confirm('lost');
  if(game.startsWith('Nero')){send(0,[],terrain(x,'tallGrass','ko'));confirm('lost','tallGrass');}
  const give=(i,m)=>send(i,[m],{encounters:[],records:[{...m,location,kind:'obtained'}]});
  give(0,y);const q=give(1,x).manualTracker.waitingPairs[0];assert.deepEqual(q.availableMethods,['water']);
  assert.throws(()=>confirm('caught','water'));
  const t=confirm('caught',null).manualTracker;assert(!t.routes['z:177'].water);assert.equal(t.specialAttempts[0].kind,'gift');
 });
}
