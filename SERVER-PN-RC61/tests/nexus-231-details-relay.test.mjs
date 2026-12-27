import test from 'node:test';
import assert from 'node:assert/strict';
import {fullTeam,games} from './tracker230-fixture.mjs';
import {cleanPartnerTeam} from '../multiplayer/partner-live.mjs';
import {cleanTeam} from '../multiplayer/manual-team.mjs';
const details={nature:3,stats:{attack:12,defense:13,spAttack:14,spDefense:15,speed:16},ability:{id:42,name:'Test',description:'Effetto di prova.'},moves:[{id:33,pp:10,maxPp:35},null,null,null]};
for(const game of games)for(const zx of [false,true])for(const size of [2,3])test(game+' ZX='+zx+' seats='+size+' preserves safe details and team rules',()=>{
 const {f,party,update,room}=fullTeam(game,zx,size);
 const rev=room.manualTracker.revision,rows=room.manualTracker.team.rows.map(r=>[r.id,r.status,r.reasons]);
 let r;for(let p=size-1;p>=0;p--)r=update(p,party[p].map((m,k)=>({...m,nickname:'private',details:{...details,stats:{...details.stats,attack:30+p*10+k},secret:'private'}})));
 assert.equal(r.manualTracker.revision,rev);
 assert.deepEqual(r.manualTracker.team.rows.map(x=>[x.id,x.status,x.reasons]),rows);
 const serialized=JSON.stringify(r);assert(serialized.includes('"nature":3'));assert(serialized.includes('"description":"Effetto di prova."'));assert(!serialized.includes('"nickname":"private"'));assert(!serialized.includes('"secret":"private"'));
 for(let p=0;p<size;p++)for(let k=0;k<6;k++){
  const attack=30+p*10+k;assert(serialized.includes('"attack":'+attack+',')); 
 }
 const ko=update(0,party[0].map((m,k)=>k===0?{...m,hp:0,faintConfirmed:true,details}:m));
 assert(ko.manualTracker.team.rows[0].reasons.some(x=>x.code==='sharedFaint'));
});
test('optional invalid detail never rejects a valid team, legacy format stays unchanged',()=>{
 const m={id:'a'.repeat(64),species:25,egg:false,level:5,hp:10,maxHp:12};const v={version:1,romSha:'b'.repeat(64),frame:1,sampleAge:0,party:[m]};
 assert.deepEqual(cleanPartnerTeam({...v,party:[{...m,details:{moves:[1]}}]}),cleanPartnerTeam(v));
 const g={identity:'a'.repeat(16),species:25,primary:'electric',level:5,hp:10,maxHp:12};
 assert.deepEqual(cleanTeam([{...g,details:{moves:[1]}}]),cleanTeam([g]));
});

test('23.1.1 nature and description are optional, validated, shared; bad fields do not invalidate either team',()=>{
 const m={id:'a'.repeat(64),species:25,egg:false,level:5,hp:10,maxHp:12};const v={version:1,romSha:'b'.repeat(64),frame:1,sampleAge:0,party:[m]};
 const g={identity:'a'.repeat(16),species:25,primary:'electric',level:5,hp:10,maxHp:12};
 for(let nature=0;nature<25;nature++){
  const d={nature,ability:{id:42,description:'Effetto di prova.'}};
  assert.deepEqual(cleanTeam([{...g,details:d}])[0].details,d);
  assert.deepEqual(cleanPartnerTeam({...v,party:[{...m,details:d}]}).party[0].details,d);
 }
 const malformed={nature:255,ability:{id:42,description:'<img>'}};
 assert.deepEqual(cleanTeam([{...g,details:malformed}])[0].details,{ability:{id:42}});
 assert.deepEqual(cleanPartnerTeam({...v,party:[{...m,details:malformed}]}).party[0].details,{ability:{id:42}});
});
