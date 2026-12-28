import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultsV3} from '../multiplayer/expanded-options-118.mjs';
import {expandedConfig,roomOptions,encodeRoomOptions,decodeRoomOptions} from '../multiplayer/expanded-room-profile.mjs';
import {createRelay} from '../multiplayer/relay.mjs';
test('Expanded V3 canonical options and unchanged legacy round-trip',()=>{
 const opts={...defaultsV3,types:'family',stats:'random',trainers:true,trainerLevels:12,hiddenTM:true,tmMoves:true,compatibility:'full'};
 assert.deepEqual(decodeRoomOptions(encodeRoomOptions(opts)),opts);
 const legacy={starter:true,wild:true,legendary:false,regional:false};
 assert.deepEqual(decodeRoomOptions(encodeRoomOptions(legacy)),legacy);
 assert.throws(()=>roomOptions({...opts,unknown:true}));
 assert.throws(()=>roomOptions({...opts,seed:'23'}));
 assert.throws(()=>roomOptions({...opts,generations:0}));
});
test('V3 in dedicated relay only; identical preset and separate seeds; old V1 still accepted',()=>{
 const engineHash='a'.repeat(64),relay=createRelay({expandedRoomTrial:true});assert.equal(relay.execute('ping',{}).expandedRandomizer235,1);
 assert.equal(createRelay().execute('ping',{}).expandedRandomizer235,undefined);
 const h=relay.execute('create',{pending:true,manualTracker:true,wildTracking:true,protocol:'rc12',engineHash,name:'A',capacity:2,rules:{sharedFaint:true,onePerRoute:true,duplicates:true,typeClause:true}}),code=h.room.code,g=relay.execute('join',{code,name:'B',protocol:'rc12',engineHash});
 const call=(i,op,extra={})=>relay.execute(op,{code,token:[h,g][i].token,...extra});for(let i=0;i<2;i++)call(i,'sync',{runClient:1,sharedTracker226:1,routeClient:1});
 call(0,'expanded',{game:'Smeraldo',enabled:true});
 const opts={...defaultsV3,frontier:true,rival:true,trainerStyle:"theme",tmGood:30,starterMode:'threeStage',trainers:true,types:'family'};
 call(0,'configure',{config:expandedConfig(opts,engineHash)});
 const rooms=[0,1].map(i=>{let room=call(i,'sync',{runClient:1,sharedTracker226:1,routeClient:1}).room;if(!room.generationId)room=call(i,'reseed',{engineHash}).room;return room;});
 assert.deepEqual(rooms.map(r=>decodeRoomOptions(r.config.preset)),[opts,opts]);assert.equal(rooms[0].config.fingerprint,rooms[1].config.fingerprint);assert.notEqual(rooms[0].playerSeed,rooms[1].playerSeed);
});
