import test from 'node:test';
import assert from 'node:assert/strict';
import {createRelay} from '../multiplayer/relay.mjs';
import {expandedConfig,PROFILE} from '../multiplayer/expanded-room-profile.mjs';
test('24.7 Expanded trio HTTP: host-only resume with candy and cap intact, recovery capsule and personal checkpoint',async t=>{
 const H='a'.repeat(64),key='b'.repeat(64),recoveryKey='c'.repeat(64);
 const relay=createRelay({expandedRoomTrial:true,accessKey:key,recoveryKey});
 await new Promise(r=>relay.server.listen(0,'127.0.0.1',r));t.after(()=>{relay.server.closeAllConnections();relay.server.close()});
 let url='http://127.0.0.1:'+relay.server.address().port+'/v1';
 const request=async(op,data)=>{const res=await fetch(url,{method:'POST',headers:{'content-type':'application/json','x-pokenexus-relay':'1','x-pokenexus-access':key},body:JSON.stringify({op,data})});const j=await res.json();if(!res.ok)throw Error(j.error);return j;};
 const h=await request('create',{pending:true,manualTracker:true,wildTracking:true,protocol:'rc12',engineHash:H,name:'H',capacity:3,trioClient:1,rules:{sharedFaint:true,onePerRoute:true,duplicates:true,typeClause:true}});
 const code=h.room.code,g=await request('join',{code,name:'G',protocol:'rc12',engineHash:H,trioClient:1}),k=await request('join',{code,name:'K',protocol:'rc12',engineHash:H,trioClient:1});
 let runId;const caps={trioClient:1,expandedTrio247:1,shinyClient:1,runClient:1,sharedTracker226:1,routeClient:1,expandedCapClient:1,expandedCandyClient:1,rareCandyClient:1,recoveryClient:1};
 const call=(i,op,extra={})=>request(op,{code,runId,token:[h,g,k][i].token,...caps,...extra});
 const cp=(i,command,data={})=>call(i,'checkpoint',{command,...data});
 await call(0,'sync');await call(1,'sync');await call(2,'sync');await call(0,'expanded',{game:'Smeraldo',enabled:true});await call(0,'configure',{config:expandedConfig({starter:true,wild:true},H)});
 const shas=['d'.repeat(64),'e'.repeat(64),'f'.repeat(64)],proof=i=>({sha:shas[i],digest:String(i+1).repeat(64)});
 for(let i=0;i<3;i++){let r=(await call(i,'sync')).room;if(!r.generationId)r=(await call(i,'reseed',{engineHash:H})).room;
 await call(i,'ready',{sha:shas[i],crc:null,baseSha:r.baseRom,engineHash:H,seed:r.playerSeed,presetHash:r.config.presetHash,generationId:r.generationId,fingerprint:r.config.fingerprint,expandedProfile:PROFILE});}
 await call(0,'tracker',{action:'levelCap',enabled:true,limit:10,revision:0});
 await call(0,'tracker',{action:'rareCandy',enabled:true});
 const started=(await call(0,'start')).room;runId=started.runId;assert.ok(started.allowSharedPrimary);
 for(const i of [0,1,2])await call(i,'sync',{consoleOpen:true,checkpointReady:true});
 const id=(await cp(0,'request')).room.checkpoints.pending.id;
 await cp(0,'ack',{id,...proof(0)});await cp(1,'ack',{id,...proof(1)});const saved=await cp(2,'ack',{id,...proof(2)});
 assert.ok(saved.recoveryCapsule?.capsule);
 // Recreate relay from user-side recovery token, simulating a lost room.
 const other=createRelay({expandedRoomTrial:true,accessKey:key,recoveryKey});
 await new Promise(r=>other.server.listen(0,'127.0.0.1',r));t.after(()=>{other.server.closeAllConnections();other.server.close()});
 url='http://127.0.0.1:'+other.server.address().port+'/v1';
 await request('recover',{code,token:h.token,capsule:saved.recoveryCapsule.capsule});
 const visit=i=>String(i+1).repeat(32);
 const first=(await call(1,'sync',{consoleOpen:false,resumeVisit:visit(1)})).room;assert.equal(first.resumeLobby.waiting,true);
 await assert.rejects(cp(1,'resume-request'),/Solo l’host/);
 await assert.rejects(cp(0,'resume-request'),/Attendi tutti/);
 await call(0,'sync',{consoleOpen:false,resumeVisit:visit(0)});
 await assert.rejects(cp(0,'resume-request'),/Attendi tutti/);
 await call(2,'sync',{consoleOpen:false,resumeVisit:visit(2)});
 const reopened=(await cp(0,'resume-request')).room;
 assert.equal(reopened.resumeLobby.waiting,false);assert.equal(reopened.checkpoints.restore.checkpoint,id);assert.equal(reopened.runId,started.runId);assert.equal(reopened.rom,shas[0]);assert.equal(reopened.rareCandyEnabled,true);assert.equal(reopened.levelCap.limit,10);
 const tx=reopened.checkpoints.restore.id;
 for(const i of [0,1,2])assert.equal((await call(i,'sync',{consoleOpen:false,resumeVisit:visit(i)})).room.rom,shas[i]);
 for(const command of ['restore-prepared','restore-applied'])for(const i of [0,1,2])await cp(i,command,{id:tx,...proof(i)});
 for(const i of [0,1,2])await call(i,'sync',{consoleOpen:true,restoreReady:tx});
 const done=(await cp(0,'restore-release',{id:tx})).room;assert.equal(done.checkpoints.restore.phase,'released');assert.equal(done.rareCandyEnabled,true);assert.equal(done.levelCap.limit,10);
});

test('24.7 Expanded trio • host gates, third trainer, route methods and shiny bonus',()=>{
 const H='1'.repeat(64),relay=createRelay({expandedRoomTrial:true}),caps={trioClient:1,expandedTrio247:1,shinyClient:1,runClient:1,sharedTracker226:1,routeClient:1,expandedCapClient:1,expandedCandyClient:1,rareCandyClient:1};
 assert.equal(relay.execute('ping',{}).expandedTrio247,1);
 assert.equal(createRelay().execute('ping',{}).expandedTrio247,undefined);
 const core={protocol:'rc12',engineHash:H,...caps};
 const h=relay.execute('create',{pending:true,manualTracker:true,wildTracking:true,...core,name:'Host',capacity:3,rules:{sharedFaint:true,onePerRoute:true,duplicates:true,typeClause:true}});
 const code=h.room.code,players=[h],ids=[0,1,2],shas=['a','b','c'].map(x=>x.repeat(64));let runId;
 const call=(i,op,extra={})=>relay.execute(op,{code,token:players[i].token,...caps,runId,...extra}).room;
 const cmd=(i,action,data={})=>call(i,'tracker',{action,...data});
 call(0,'sync');
 assert.throws(()=>call(0,'expanded',{game:'Smeraldo',enabled:true,expandedTrio247:0}),/24.7/);
 call(0,'expanded',{game:'Smeraldo',enabled:true});
 assert.throws(()=>relay.execute('join',{code,name:'Old',...core,expandedTrio247:0}),/24.7/);
 call(0,'configure',{config:expandedConfig({starter:true,wild:true},H)});
 for(const i of ids){
  if(i)players.push(relay.execute('join',{code,name:'Guest '+i,...core}));
  const r=call(i,'sync');if(i)assert.throws(()=>cmd(i,'rareCandy',{enabled:true}));
  const v=r.generationId?r:call(i,'reseed',{engineHash:H});
  if(i===2)assert.throws(()=>call(0,'start'));
  call(i,'ready',{sha:shas[i],crc:null,baseSha:v.baseRom,engineHash:H,seed:v.playerSeed,presetHash:v.config.presetHash,generationId:v.generationId,fingerprint:v.config.fingerprint,expandedProfile:PROFILE});
  if(!i){cmd(0,'rareCandy',{enabled:true});cmd(0,'levelCap',{enabled:true,limit:12,revision:0})}
 }
 assert.throws(()=>cmd(0,'sharedPrimary',{enabled:false}),/fissa/);
 call(2,'sync',{expandedCandyClient:0});assert.throws(()=>call(0,'start'));call(2,'sync');
 const start=call(0,'start');runId=start.runId;
 assert.ok(start.started&&start.allowSharedPrimary&&start.rareCandyEnabled);assert.equal(start.levelCap.limit,12);
 const zone={id:177,name:'Route 101'},types=['fire','water','grass'];
 function emit(i,n=0,caught=false){
  const m=n?{id:String(n+i).padStart(32,'0'),zone,level:5,species:n+i,kind:'wild',primary:types[i],method:'grass'}:null;
  return call(i,'sync',{manualConnected:true,manualState:{zone,romSha:shas[i],team:[],active:caught?null:m,ended:caught?{...m,identity:m.id.slice(-16),result:'caught'}:null}});
 }
 let v;for(const i of ids)v=emit(i);
 for(const [j,method] of ['grass','water'].entries()){
  const n=900+10*j,gate=v.manualTracker.routeCapture;
  assert.throws(()=>cmd(2,'armRoute',{zoneId:177,serial:gate.serial}));
  cmd(0,'armRoute',{zoneId:177,serial:gate.serial});
  for(const i of ids)v=emit(i,n);
  assert.equal(v.manualTracker.status,'valid');
  for(const i of ids){v=emit(i,n,true);if(i<2)assert.ok(!v.manualTracker.waitingPairs.some(q=>q.ready))}
  const t=v.manualTracker,q=t.waitingPairs[0];assert.ok(q.ready);
  v=cmd(0,'confirmWaiting',{revision:t.revision,pairId:q.id,method,result:'caught'});
  assert.equal(v.manualTracker.wildEnabled,false);assert.equal(v.manualTracker.routes['z:177'][method],true);
 }
 const before=v.manualTracker.routes;
 v=emit(2,980);v=cmd(2,'markShiny',{encounterId:String(982).padStart(32,'0')});const pairId=v.shinyBonus.current.id;
 emit(0,980);emit(1,980);for(const i of ids)v=emit(i,980,true);
 assert.ok(v.shinyBonus.ready);v=cmd(0,'confirmShiny',{pairId});assert.deepEqual(v.manualTracker.routes,before);
 assert.equal(v.manualTracker.pairs.length,3);
});
