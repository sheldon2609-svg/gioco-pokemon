import test from 'node:test';
import assert from 'node:assert/strict';
import {createRelay} from '../multiplayer/relay.mjs';
import {expandedConfig,PROFILE} from '../multiplayer/expanded-room-profile.mjs';
const engineHash='a'.repeat(64),rules={sharedFaint:true,onePerRoute:true,duplicates:true,typeClause:true}, key='b'.repeat(64);
import {defaultsV3} from '../multiplayer/expanded-options-118.mjs';
const config=expandedConfig({...defaultsV3},engineHash,'Rosso Fuoco');
test('25.3 FRLG pair, live Mega, Fairy, grass, water, route locking, no cheats or three-player room',async t=>{
 const {server}=createRelay({accessKey:key,expandedRoomTrial:true});await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>server.close());
 const url=`http://127.0.0.1:${server.address().port}/v1`;
 const req=async(op,data,auth=key)=>{const r=await fetch(url,{method:'POST',headers:{'content-type':'application/json','x-pokenexus-relay':'1','x-pokenexus-access':auth},body:JSON.stringify({op,data})});const j=await r.json();if(!r.ok)throw Error(j.error);return j;};
 await assert.rejects(req('ping',{},'c'.repeat(64)));assert.equal((await req('ping',{})).expandedRoomTrial,1);
 const create={pending:true,manualTracker:true,wildTracking:true,protocol:'rc12',engineHash,name:'A',capacity:2,rules};
 const trio=await req('create',{...create,trioClient:1,capacity:3});
 await assert.rejects(req('expanded',{code:trio.room.code,token:trio.token,frlg253:1,expandedTrio247:1,game:'Rosso Fuoco',enabled:true}));
 assert.equal((await req('ping',{})).frlg253,1);
 const h=await req('create',create),g=await req('join',{code:h.room.code,name:'B',protocol:'rc12',engineHash});const call=(p,op,x={})=>req(op,{code:h.room.code,token:p.token,frlg253:1,...x});
 const caps={routeClient:1,runClient:1,sharedTracker226:1,shinyClient:1};await call(h,'sync',caps);await call(g,'sync',caps);
 await assert.rejects(call(g,'expanded',{game:'Rosso Fuoco',enabled:true}));await call(h,'expanded',{game:'Rosso Fuoco',enabled:true});await assert.rejects(call(h,'configure',{config:{game:'Rosso Fuoco'}}));
 await assert.rejects(call(h,'configure',{config:expandedConfig({...defaultsV3},engineHash)}));
 await assert.rejects(call(g,'sync',{...caps,frlg253:0}));
 await call(h,'configure',{config});const rooms=await Promise.all([h,g].map(p=>call(p,'sync',caps).then(x=>x.room)));assert.notEqual(rooms[0].playerSeed,rooms[1].playerSeed);
 // No ROMs in server tests: simulate each client's local verified generation receipt.
 for(let i=0;i<2;i++){const p=[h,g][i],r=rooms[i].generationId?rooms[i]:(await call(p,'reseed',{engineHash})).room,sha=String(i+3).repeat(64);const ready={sha,crc:null,baseSha:r.baseRom,engineHash,seed:r.playerSeed,presetHash:r.config.presetHash,generationId:r.generationId,fingerprint:r.config.fingerprint,expandedProfile:PROFILE};await assert.rejects(call(p,'ready',{...ready,expandedProfile:undefined}));await call(p,'ready',ready);}
 for(const action of ['rareCandy','levelCap'])await assert.rejects(call(h,'tracker',{action,enabled:true,revision:0,limit:10}),/non disponibile/);
 const started=(await call(h,'start')).room;assert.ok(started.started);assert.equal(started.config.expandedProfile,PROFILE);
 for(let i=0;i<2;i++){const p=[h,g][i],m={species:i?1000:6,...(!i?{spriteId:10034,gimmick:'Mega',shiny:true}:{}),primary:i?'steel':'fairy',identity:String(i+1).repeat(16),id:String(i+1).repeat(32),level:5,hp:10,maxHp:10,kind:'starter',result:'selected',zone:{id:16,name:'Test'}};await call(p,'sync',{...caps,manualConnected:true,manualState:{romSha:String(i+3).repeat(64),zone:m.zone,active:m,ended:m,team:[m]}});}
 const v=(await call(h,'sync',{...caps,manualConnected:true})).room.manualTracker;assert.equal(v.pairs.length,1);assert.equal(v.pairs[0].result,'caught');assert.ok(v.team.rows.some(row=>Object.values(row.members).some(m=>m.mon?.species===6&&m.mon.spriteId===10034&&m.mon.shiny&&m.mon.gimmick==='Mega')));
 const zone={id:16,name:'Test'},send=async(i,m,result)=>{const active=result==='active';return (await call([h,g][i],'sync',{...caps,manualConnected:true,manualState:{romSha:String(i+3).repeat(64),zone,active:active?m:null,ended:active?null:m?{...m,result}:null,team:[]}})).room};
 const arm=async v=>(await call(h,'tracker',{action:'armRoute',zoneId:16,serial:v.manualTracker.routeCapture.serial,runId:started.runId})).room;
 let room=await send(0,null);
 for(const [j,method] of ['water','grass'].entries()){
  room=await arm(room);
  const a=[0,1].map(i=>({species:990+i+j*2,primary:i?'fire':'ice',identity:String(i+j*2+3).repeat(16),id:String(i+j*2+3).repeat(32),level:5,hp:10,maxHp:10,kind:'wild',zone,method:'grass'}));
  for(const i of [0,1])room=await send(i,a[i],'active');
  for(const i of [1,0])room=await send(i,a[i],'caught');
  const q=room.manualTracker.waitingPairs[0];assert.ok(q.ready);assert(q.availableMethods.includes(method));
  room=(await call(h,'tracker',{action:'confirmWaiting',pairId:q.id,revision:room.manualTracker.revision,method})).room;
  assert.equal(room.manualTracker.routes['z:16'][method],true);assert.equal(room.manualTracker.wildEnabled,false);
  room=await send(0,{...a[0],id:String(7+j).repeat(32)},'active');assert.deepEqual(room.manualTracker.pending,{});assert.ok(room.shinyBonus.candidates[room.me]);
 }
 await assert.rejects(arm(room));
 await req('close',{code:h.room.code,token:h.token}).catch(()=>{});
});
