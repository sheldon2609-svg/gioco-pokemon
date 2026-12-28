import test from 'node:test';
import assert from 'node:assert/strict';
import {createRelay} from '../multiplayer/relay.mjs';
import {expandedConfig,PROFILE} from '../multiplayer/expanded-room-profile.mjs';
test('Expanded candy: negotiated host-only after ROM ready; sync and start reject old clients',()=>{
 const H='a'.repeat(64),relay=createRelay({expandedRoomTrial:true,now:()=>1000}),caps={runClient:1,sharedTracker226:1,routeClient:1,expandedCapClient:1,expandedCandyClient:1,rareCandyClient:1};
 assert.equal(relay.execute('ping',{}).expandedRareCandy237,1);assert.equal(createRelay().execute('ping',{}).expandedRareCandy237,undefined);
 const h=relay.execute('create',{pending:true,manualTracker:true,wildTracking:true,protocol:'rc12',engineHash:H,name:'H',capacity:2,rules:{sharedFaint:true,onePerRoute:true,duplicates:true,typeClause:true}});
 const code=h.room.code,g=relay.execute('join',{code,name:'G',protocol:'rc12',engineHash:H});
 const call=(i,op,extra={})=>relay.execute(op,{code,token:[h,g][i].token,...caps,...extra});
 call(0,'sync');call(1,'sync');call(0,'expanded',{game:'Smeraldo',enabled:true});
 call(0,'configure',{config:expandedConfig({starter:true,wild:true},H)});
 const candy=enabled=>({action:'rareCandy',enabled});
 assert.throws(()=>call(0,'tracker',candy(true)),/prepara/i);
 const shas=['c'.repeat(64),'d'.repeat(64)];
 for(let i=0;i<2;i++){let r=call(i,'sync').room;if(!r.generationId)r=call(i,'reseed',{engineHash:H}).room;
  call(i,'ready',{sha:shas[i],crc:null,baseSha:r.baseRom,engineHash:H,seed:r.playerSeed,presetHash:r.config.presetHash,generationId:r.generationId,fingerprint:r.config.fingerprint,expandedProfile:PROFILE});}
 assert.throws(()=>call(1,'tracker',candy(true)),/Solo l’host/);
 call(0,'sync',{expandedCandyClient:0});assert.throws(()=>call(0,'tracker',candy(true)),/23.7/);call(0,'sync');
 for(const enabled of [true,false,true]){assert.equal(call(0,'tracker',candy(enabled)).room.rareCandyEnabled,enabled);assert.equal(call(1,'sync').room.rareCandyEnabled,enabled);}
 call(1,'sync',{expandedCandyClient:0});assert.throws(()=>call(0,'start'),/entrambi i client 23.7/);call(1,'sync');
 assert.equal(call(0,'start').room.rareCandyEnabled,true);
 assert.throws(()=>call(0,'tracker',candy(false)),/non disponibile/);
 assert.throws(()=>call(1,'sync',{expandedCandyClient:0}),/23.7/);
 assert.equal(call(1,'sync').room.rareCandyEnabled,true);
});
