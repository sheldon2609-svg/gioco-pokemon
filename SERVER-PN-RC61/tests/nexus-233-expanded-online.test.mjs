import test from 'node:test';
import assert from 'node:assert/strict';
import {createRelay} from '../multiplayer/relay.mjs';
import {expandedConfig,PROFILE} from '../multiplayer/expanded-room-profile.mjs';
const engineHash='a'.repeat(64),rules={sharedFaint:true,onePerRoute:true,duplicates:true,typeClause:true}, key='b'.repeat(64);
const config=expandedConfig({starter:true,wild:true},engineHash);
test('authenticated Expanded opt-in and 2-player generation, high species and Fairy wire',async t=>{
 const {server}=createRelay({accessKey:key,expandedRoomTrial:true});await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>server.close());
 const url=`http://127.0.0.1:${server.address().port}/v1`;
 const req=async(op,data,auth=key)=>{const r=await fetch(url,{method:'POST',headers:{'content-type':'application/json','x-pokenexus-relay':'1','x-pokenexus-access':auth},body:JSON.stringify({op,data})});const j=await r.json();if(!r.ok)throw Error(j.error);return j;};
 await assert.rejects(req('ping',{},'c'.repeat(64)));assert.equal((await req('ping',{})).expandedRoomTrial,1);
 const create={pending:true,manualTracker:true,wildTracking:true,protocol:'rc12',engineHash,name:'A',capacity:2,rules};
 const h=await req('create',create),g=await req('join',{code:h.room.code,name:'B',protocol:'rc12',engineHash});const call=(p,op,x={})=>req(op,{code:h.room.code,token:p.token,...x});
 const caps={runClient:1,sharedTracker226:1,shinyClient:1};await call(h,'sync',caps);await call(g,'sync',caps);
 await assert.rejects(call(g,'expanded',{game:'Smeraldo',enabled:true}));await call(h,'expanded',{game:'Smeraldo',enabled:true});await assert.rejects(call(h,'configure',{config:{game:'Smeraldo'}}));
 await call(h,'configure',{config});const rooms=await Promise.all([h,g].map(p=>call(p,'sync',caps).then(x=>x.room)));assert.notEqual(rooms[0].playerSeed,rooms[1].playerSeed);
 // No ROMs in server tests: simulate each client's local verified generation receipt.
 for(let i=0;i<2;i++){const p=[h,g][i],r=rooms[i].generationId?rooms[i]:(await call(p,'reseed',{engineHash})).room,sha=String(i+3).repeat(64);const ready={sha,crc:null,baseSha:r.baseRom,engineHash,seed:r.playerSeed,presetHash:r.config.presetHash,generationId:r.generationId,fingerprint:r.config.fingerprint,expandedProfile:PROFILE};await assert.rejects(call(p,'ready',{...ready,expandedProfile:undefined}));await call(p,'ready',ready);}
 const started=(await call(h,'start')).room;assert.ok(started.started);assert.equal(started.config.expandedProfile,PROFILE);
 for(let i=0;i<2;i++){const p=[h,g][i],m={species:i?1000:1025,primary:i?'steel':'fairy',identity:String(i+1).repeat(16),id:String(i+1).repeat(32),level:5,hp:10,maxHp:10,kind:'starter',result:'selected',zone:{id:16,name:'Test'}};await call(p,'sync',{...caps,manualConnected:true,manualState:{romSha:String(i+3).repeat(64),zone:m.zone,active:m,ended:m,team:[m]}});}
 const v=(await call(h,'sync',{...caps,manualConnected:true})).room.manualTracker;assert.equal(v.pairs.length,1);assert.equal(v.pairs[0].result,'caught');assert.ok(v.team.rows.some(row=>Object.values(row.members).some(m=>m.mon?.species===1025)));
 await req('close',{code:h.room.code,token:h.token}).catch(()=>{});
});
test('default relay does not advertise online Expanded',()=>{assert.equal(createRelay().execute('ping',{}).expandedRoomTrial,undefined);});
