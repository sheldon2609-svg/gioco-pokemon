import test from 'node:test';
import assert from 'node:assert/strict';
import {createRelay} from '../multiplayer/relay.mjs';
import {fixedRules} from '../multiplayer/manual-rules.mjs';
const H='a'.repeat(64),B='b'.repeat(64),protocol='rc12',z={id:2,zone:11,name:'Percorso 1'};
const m=(id,species,type,hp=15)=>({id:id.repeat(64),species,types:[type],level:5,maxHp:20,hp,egg:false});
const a=m('1',620,'fighting'),b=m('2',609,'ghost'),c=m('3',25,'electric'),d=m('4',7,'water'),e=m('5',8,'water'),f=m('6',635,'dark');
export function neroRoom(random=false,game='Nero'){
 let clock=1000;const r=createRelay({now:()=>clock}),cap={blackBootClient:1,blackTrackerClient:1,black2BootClient:1,black2TrackerClient:1,classicSoulLinkClient:1};
 const h=r.execute('create',{pending:true,manualTracker:true,wildTracking:true,protocol,engineHash:H,name:'A',capacity:2,rules:fixedRules()});
 const g=r.execute('join',{code:h.room.code,name:'B',protocol,engineHash:H});
 const clients=[h,g],shas=random?['c'.repeat(64),'d'.repeat(64)]:[B,B];
 const call=(i,op,data={})=>r.execute(op,{code:h.room.code,token:clients[i].token,...data}).room;
 for(let i=0;i<2;i++)call(i,'sync',cap);
 const cfg=call(0,'configure',{config:{game,baseSha:B,protocol,engineHash:H,...(random?{engine:'zx',seedMode:'independent',presetName:'selftest.rnqs',preset:'YQ==',extras:{}}:{mode:'classic'})}}).config;
 for(let i=0;i<2;i++){
  const gen=random?call(i,'reseed',{engineHash:H}):null;
  call(i,'ready',{sha:shas[i],baseSha:B,crc:random?null:'732bc6dc',engineHash:H,fingerprint:cfg.fingerprint,...(gen?{seed:gen.playerSeed,generationId:gen.generationId,presetHash:gen.config.presetHash}:{})});
 }
 const [x,y]=call(0,'start').players.map(p=>p.id);let room=call(0,'tracker',{action:'enableWild',enabled:true});
 const send=(i,context={},party=[])=>room=call(i,'sync',{...cap,teamLive:{version:1,game,captureFlow:1,romSha:shas[i],frame:++clock,sampleAge:0,party,context:{location:z,battle:false,records:[],...context}}});
 const cmd=(op217,data={})=>room=call(0,'tracker',{action:'ssRound',op217,round:room.ssRound?.id??null,revision:room.ssRevision,...data});
 send(0);send(1);return {x,y,send,cmd,call};
}
const enc=(foe,result='active',rest={})=>({encounters:[{foe,location:z,result,...rest}],battle:result==='active',wild:result==='active',opponents:[foe]});
const cap=(mon,source)=>({records:[{...mon,source,kind:'caught',location:z}]});
for(const random of [false,true]){
 test('22.3 Nero '+(random?'random':'classic')+' · delayed native single capture, paired KO and route quota',()=>{
  const {x,y,send,cmd}=neroRoom(random);
  const x1=send(0,enc(b,'active',{terrainHint:'tallGrass'})).ssRound;
  send(1,enc(c,'active',{terrainHint:'tallGrass'}));const waiting=send(0,enc(b,'active',{terrainHint:'tallGrass',capturePending:true})).ssRound;
  assert.equal(waiting.slots[x].state,'capture-pending');assert.equal(waiting.id,x1.id);
  const caught=m('7',609,'ghost');
  assert.equal(send(0,cap(caught,b.id),[caught]).ssRound.slots[x].caught.id,caught.id);
  assert.equal(send(0,enc(d),[caught]).ssRound.id,x1.id);
  const v=send(1,cap(m('8',25,'electric'),c.id),[m('8',25,'electric')]);
  assert.equal(v.ssRound.slots[y].state,'caught');
  const paired=cmd('link',{method:'tallGrass'});assert.equal(paired.ssPairs[0].members[x].species,609);
  const dead=send(0,{},[{...caught,hp:0,faintConfirmed:true}]);assert.equal(dead.ssPairs[0].fainted[x],true);
  assert.equal(send(0,{},[caught]).ssPairs[0].fainted[x],true);
  assert.equal(send(1,enc(f,'active',{terrainHint:'tallGrass'})).ssRound,null);const next=send(1,enc(m('a',635,'dark'),'active',{terrainHint:'water'}));assert.deepEqual(next.ssRound.methods,['water']);
 });
 test('22.3 Nero '+(random?'random':'classic')+' · confirmed unspecified loss, late capture correction and irreversible confirmation',()=>{
  const {x,y,send,cmd}=neroRoom(random);
  send(0,enc(a));send(1,enc(b));const m1=m('7',620,'fighting');
  send(0,cap(m1,a.id),[m1]);assert.equal(send(1,enc(b,'lost')).ssRound.slots[y].loss,'lost');
  const m2=m('8',609,'ghost');
  assert.equal(send(1,cap(m2,b.id),[m2]).ssRound.slots[y].caught.id,m2.id);
  assert.equal(cmd('link',{method:'grass'}).ssPairs.length,1);
  send(0,enc(d,'active',{terrainHint:'water'}));send(1,enc(f,'active',{terrainHint:'water'}));assert.equal(send(0,enc(d,'lost',{terrainHint:'water'})).ssRound.slots[x].loss,'lost');
  assert.equal(cmd('loss',{method:'water'}).ssLosses.length,1);assert.equal(send(0,cap(m('9',7,'water'),d.id),[m('9',7,'water')]).ssRound,null);
 });
 test('22.3 Nero '+(random?'random':'classic')+' · single encounter compatibility, malformed alternatives rejected, pending round protected',()=>{
  const {x,y,send,cmd}=neroRoom(random);
  send(0,enc(d));assert.equal(send(1,enc(e)).ssRound.problem,'Stesso tipo primario');
  assert.equal(send(0,cap(m('7',7,'water'),d.id),[m('7',7,'water')]).ssRound.problem,'Stesso tipo primario');
  const key=send(0,enc(f)).ssRound.id;assert.equal(send(0,enc(b)).ssRound.id,key);
  cmd('reroll');const bad=send(0,enc(c,'active',{alternates:[c,c]})).ssRound;
  assert.equal(bad.slots[x].alternates,undefined);
 });
}

for(const random of [false,true])for(const result of ['caught','ko','fled','lost']){
 test('22.4 Nero '+(random?'random':'classic')+' · '+result+' consumes only actual grass; repeats and alternate captures cannot create phantom rounds',()=>{
  const {x,y,send,cmd}=neroRoom(random);
  const event=(foe,method='grass',outcome='active',rest={})=>enc(outcome==='ko'?{...foe,hp:0}:foe,outcome,{terrainHint:method,...rest});
  send(0,event(a));send(1,event(b));
  const owned=m('7',620,'fighting'),guest=m('8',609,'ghost');
  send(0,cap(owned,a.id),[owned]);
  const pending=send(0,event(c),[owned]);assert.equal(pending.ssRound.slots[x].caught.id,owned.id);
  if(result==='caught'){
   send(1,cap(guest,b.id),[guest]);
   assert.throws(()=>cmd('link',{method:'water'}),/metodo/i);
   assert.throws(()=>cmd('link',{method:'static'}),/metodo/i);
   cmd('link',{method:'grass'});
  }else{
   send(1,event(b,'grass',result));
   assert.throws(()=>cmd('loss',{method:'tallGrass'}),/metodo/i);
   cmd('loss',{method:'grass'});
  }
  const check=v=>{assert.equal(v.ssRound,null);assert.equal(v.ssPairs.length,result==='caught'?1:0);assert.equal(v.ssLosses.length,result==='caught'?0:1);};
  check(send(0,event(d)));
  check(send(1,event(e)));
  check(send(0,event(c))); // same ID that appeared while capture was reserved
  check(send(1,event(f,'grass','active',{alternates:[f,m('9',1,'grass')]})));
  const extra=m('a',1,'grass');
  const caught=send(1,{records:[{...extra,kind:'caught',source:'9'.repeat(64),location:z,terrainHint:'grass'}]},[extra]);
  check(caught);assert(caught.ssExcluded[y].includes(extra.id));
  check(send(0,enc(m('b',14,'bug')))); // unknown after grass is consumed
  check(send(0,{battle:true,wild:true,opponents:[m('c',17,'normal')],encounters:[]}));
  assert.throws(()=>cmd('open',{zone:z.id}),/metodi/);
  const water=m('d',19,'normal'),wrong=m('e',21,'flying'),right=m('f',23,'poison');
  const q=send(0,event(water,'water')).ssRound;assert.deepEqual(q.methods,['water']);
  assert.equal(send(1,event(wrong,'grass')).ssRound.slots[y],undefined);
  assert.equal(send(1,event(right,'tallGrass')).ssRound.slots[y],undefined);
  // A new encounter by the partner on the reserved method is valid.
  const final=m('0',30,'ground');assert.equal(send(1,event(final,'water')).ssRound.slots[y].foe.id,final.id);
  cmd('ko');const v=cmd('loss',{method:'water'});assert.equal(v.ssLosses.at(-1).method,'water');
  const tall=send(0,event(m('c',31,'ground'),'tallGrass'));assert.deepEqual(tall.ssRound.methods,['tallGrass']);
  assert.equal(tall.ssRound.slots[x].terrainHint,'tallGrass');
 });
}
test('22.4 Nero · already consumed grass is ignored even on first terminal-only sample; fresh route works',()=>{
 const {send,cmd}=neroRoom();
 send(0,enc(a,'fled',{terrainHint:'grass'}));cmd('loss',{method:'grass'});
 const v=send(0,enc({...b,hp:0},'ko',{terrainHint:'grass'}));assert.equal(v.ssRound,null);
 const next={...z,id:3,name:'Percorso 2'};
 const w=send(0,{...enc(c,'active',{terrainHint:'grass'}),location:next,encounters:[{foe:c,location:next,result:'active',terrainHint:'grass'}]});
 assert.equal(w.ssRound.location.id,next.id);assert.deepEqual(w.ssRound.methods,['grass']);
});


const doubleEvent=(game,foes)=>({battle:true,wild:true,doubleBattle:true,opponents:foes,encounters:game==='Nero'?[{foe:foes[0],alternates:foes,location:z,result:'active',terrainHint:'tallGrass',doubleBattle:true}]:foes.map(foe=>({foe,location:z,result:'active',terrainHint:'tallGrass',doubleBattle:true}))});
const single=foe=>enc(foe,'active',{terrainHint:'tallGrass'});
for(const game of ['Nero','Nero 2'])for(const random of [false,true])for(const skipper of [0,1]){
 test('22.5 '+game+' '+(random?'ZX':'classic')+' · only player '+skipper+' rerolls double, partner capture preserved, no quota',()=>{
  const {x,y,send,cmd}=neroRoom(random,game),ids=[x,y],other=1-skipper;
  const double=doubleEvent(game,[a,b]);
  assert.equal(send(skipper,double).ssRound,null);
  const started=send(other,single(c)).ssRound;
  const saved=m('7',25,'electric');const reserved=send(other,cap(saved,c.id),[saved]).ssRound;
  assert.equal(reserved.id,started.id);assert.equal(reserved.slots[ids[other]].caught.id,saved.id);
  // One KO leaves a single remaining foe; the original fight remains skipped.
  const surviving=send(skipper,{...enc(b,'active',{terrainHint:'tallGrass'}),doubleBattle:true});
  assert.equal(surviving.ssRound.slots[ids[skipper]],undefined);assert.equal(surviving.ssReroll,null);
  // A record from either opponent is excluded, even if a stale packet lacks marker.
  const caught=m('8',609,'ghost'),after=send(skipper,cap(caught,b.id),[caught]);
  assert.equal(after.ssRound.id,started.id);assert.equal(after.ssRound.slots[ids[skipper]],undefined);
  assert(after.ssExcluded[ids[skipper]].includes(caught.id));assert.equal(after.ssRecords[ids[skipper]].find(m=>m.id===caught.id).doubleBattle,true);
  assert.equal(after.ssPairs.length,0);assert.equal(after.ssLosses.length,0);assert.equal(after.ssReroll,null);
  assert.throws(()=>cmd('link',{method:'tallGrass'}));assert.throws(()=>cmd('loss',{method:'tallGrass'}));
  const next=send(skipper,single(f));assert.equal(next.ssRound.id,started.id);assert.equal(next.ssRound.slots[ids[other]].caught.id,saved.id);
  const own=m('9',635,'dark');send(skipper,cap(own,f.id),[caught,own]);const linked=cmd('link',{method:'tallGrass'});
  assert.equal(linked.ssPairs.length,1);assert.equal(linked.ssPairs[0].members[ids[skipper]].id,own.id);
  assert.equal(linked.ssPairs[0].members[ids[other]].id,saved.id);assert.equal(linked.ssLosses.length,0);
 });
}
for(const game of ['Nero','Nero 2'])for(const result of ['ko','fled','caught']){
 test('22.5 '+game+' · double '+result+' on both sides does not consume quota or start shared reroll',()=>{
  const {x,y,send}=neroRoom(false,game);
  send(0,doubleEvent(game,[a,b]));const v=send(1,doubleEvent(game,[c,d]));
  assert.equal(v.ssRound,null);assert.equal(v.ssReroll,null);
  const ending=foe=>({encounters:[{foe:result==='ko'?{...foe,hp:0}:foe,location:z,result,terrainHint:'tallGrass',doubleBattle:true}],battle:false});
  assert.equal(send(0,ending(a)).ssRound,null);assert.equal(send(1,ending(d)).ssRound,null);
  const w=send(0,single(f));assert.equal(w.ssRound.slots[x].foe.id,f.id);assert.equal(w.ssRound.slots[y],undefined);assert.equal(w.ssLosses.length,0);
 });
}
for(const game of ['Nero','Nero 2']){
 test('22.5 '+game+' · late proof of double removes only that slot, not partner reserved single',()=>{
  const {x,y,send}=neroRoom(false,game);
  send(0,single(a));send(1,single(c));const saved=m('7',25,'electric');const held=send(1,cap(saved,c.id),[saved]).ssRound;
  const current=send(0,doubleEvent(game,[a,b]));
  assert.equal(current.ssRound.id,held.id);assert.equal(current.ssRound.slots[x],undefined);assert.equal(current.ssRound.slots[y].caught.id,saved.id);
  const delayed=m('8',609,'ghost'),v=send(0,{records:[{...delayed,source:b.id,kind:'caught',location:z,doubleBattle:true}]},[delayed]);
  assert(v.ssExcluded[x].includes(delayed.id));assert.equal(v.ssRound.slots[x],undefined);assert.equal(v.ssReroll,null);
 });
 test('22.5 '+game+' · caught double with only terminal capture record never becomes valid pair',()=>{
  const {x,send}=neroRoom(false,game),owned=m('7',620,'fighting');
  const v=send(0,{records:[{...owned,source:a.id,kind:'caught',location:z,doubleBattle:true}]},[owned]);
  assert.equal(v.ssRound,null);assert(v.ssExcluded[x].includes(owned.id));assert.equal(v.ssLosses.length,0);
 });
}
