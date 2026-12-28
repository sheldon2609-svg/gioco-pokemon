import test from 'node:test';
import assert from 'node:assert/strict';
import {createRelay} from '../multiplayer/relay.mjs';
import {expandedConfig,PROFILE} from '../multiplayer/expanded-room-profile.mjs';
test('Expanded 23.6: negotiated, host-only, ready first, updated guests, live policy and telemetry',()=>{
 const H='a'.repeat(64),relay=createRelay({expandedRoomTrial:true,now:()=>1000}),caps={runClient:1,sharedTracker226:1,routeClient:1,expandedCapClient:1};
 assert.equal(relay.execute('ping',{}).expandedLevelCap236,1);assert.equal(createRelay().execute('ping',{}).expandedLevelCap236,undefined);
 const h=relay.execute('create',{pending:true,manualTracker:true,wildTracking:true,protocol:'rc12',engineHash:H,name:'H',capacity:2,rules:{sharedFaint:true,onePerRoute:true,duplicates:true,typeClause:true}});
 const code=h.room.code,g=relay.execute('join',{code,name:'G',protocol:'rc12',engineHash:H});
 const call=(i,op,extra={})=>relay.execute(op,{code,token:[h,g][i].token,...caps,...extra});
 call(0,'sync');call(1,'sync',{expandedCapClient:0});call(0,'expanded',{game:'Smeraldo',enabled:true});
 call(0,'configure',{config:expandedConfig({starter:true,wild:true},H)});
 const cap=(limit,revision=0)=>({action:'levelCap',enabled:true,limit,revision});
 assert.throws(()=>call(0,'tracker',cap(5)),/prepara/);
 const shas=['c'.repeat(64),'d'.repeat(64)];
 for(let i=0;i<2;i++){let r=call(i,'sync',{expandedCapClient:i?0:1}).room;if(!r.generationId)r=call(i,'reseed',{engineHash:H}).room;
  call(i,'ready',{sha:shas[i],crc:null,baseSha:r.baseRom,engineHash:H,seed:r.playerSeed,presetHash:r.config.presetHash,generationId:r.generationId,fingerprint:r.config.fingerprint,expandedProfile:PROFILE});}
 assert.throws(()=>call(1,'tracker',cap(5)),/aggiorna/);call(1,'sync');
 assert.throws(()=>call(1,'tracker',cap(5)),/Solo l’host/);
 const pre=call(0,'tracker',cap(5)).room;assert.equal(pre.levelCap.limit,5);assert.equal(pre.expandedLevelCap236,1);
 call(1,'sync',{expandedCapClient:0});assert.throws(()=>call(0,'start'),/entrambi i client/);call(1,'sync');
 assert.equal(call(0,'start').room.levelCap.limit,5);
 for(let i=0;i<2;i++)call(i,'sync',{capStatus:{romSha:shas[i],ready:true,version:4,limit:5,pending:null}});
 let v=call(0,'sync',{capStatus:{romSha:shas[0],ready:true,version:4,limit:5,pending:null}}).room;assert.ok(v.players.every(p=>p.capStatus?.limit===5));
 assert.equal(call(0,'tracker',cap(6,1)).room.levelCap.limit,6);assert.throws(()=>call(0,'tracker',cap(7,1)),/aggiornato/);
 assert.throws(()=>call(0,'tracker',{action:'rareCandy',enabled:true}),/non disponibile/);
 assert.throws(()=>call(1,'sync',{expandedCapClient:0}),/23.6/);
});
