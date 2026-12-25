import test from 'node:test';
import assert from 'node:assert/strict';
import {createRelay} from '../multiplayer/relay.mjs';
import {fixedRules} from '../multiplayer/manual-rules.mjs';
const H='a'.repeat(64),B='b'.repeat(64),protocol='rc12',z={id:2,zone:11,name:'Percorso 1'};
const m=(id,species,type,hp=15)=>({id:id.repeat(64),species,types:[type],level:5,maxHp:20,hp,egg:false});
const a=m('1',620,'fighting'),b=m('2',609,'ghost'),c=m('3',25,'electric'),d=m('4',7,'water'),e=m('5',8,'water'),f=m('6',635,'dark');
export function neroRoom(random=false){
 let clock=1000;const r=createRelay({now:()=>clock}),cap={blackBootClient:1,blackTrackerClient:1,classicSoulLinkClient:1};
 const h=r.execute('create',{pending:true,manualTracker:true,wildTracking:true,protocol,engineHash:H,name:'A',capacity:2,rules:fixedRules()});
 const g=r.execute('join',{code:h.room.code,name:'B',protocol,engineHash:H});
 const clients=[h,g],shas=random?['c'.repeat(64),'d'.repeat(64)]:[B,B];
 const call=(i,op,data={})=>r.execute(op,{code:h.room.code,token:clients[i].token,...data}).room;
 for(let i=0;i<2;i++)call(i,'sync',cap);
 const cfg=call(0,'configure',{config:{game:'Nero',baseSha:B,protocol,engineHash:H,...(random?{engine:'zx',seedMode:'independent',presetName:'selftest.rnqs',preset:'YQ==',extras:{}}:{mode:'classic'})}}).config;
 for(let i=0;i<2;i++){
  const gen=random?call(i,'reseed',{engineHash:H}):null;
  call(i,'ready',{sha:shas[i],baseSha:B,crc:random?null:'732bc6dc',engineHash:H,fingerprint:cfg.fingerprint,...(gen?{seed:gen.playerSeed,generationId:gen.generationId,presetHash:gen.config.presetHash}:{})});
 }
 const [x,y]=call(0,'start').players.map(p=>p.id);let room=call(0,'tracker',{action:'enableWild',enabled:true});
 const send=(i,context={},party=[])=>room=call(i,'sync',{...cap,teamLive:{version:1,game:'Nero',captureFlow:1,romSha:shas[i],frame:++clock,sampleAge:0,party,context:{location:z,battle:false,records:[],...context}}});
 const cmd=(op217,data={})=>room=call(0,'tracker',{action:'ssRound',op217,round:room.ssRound?.id??null,revision:room.ssRevision,...data});
 send(0);send(1);return {x,y,send,cmd,call};
}
const enc=(foe,result='active',rest={})=>({encounters:[{foe,location:z,result,...rest}],battle:result==='active',wild:result==='active',opponents:[foe]});
const cap=(mon,source)=>({records:[{...mon,source,kind:'caught',location:z}]});
for(const random of [false,true]){
 test('22.3 Nero '+(random?'random':'classic')+' · delayed native capture, double alternative, paired KO and route quota',()=>{
  const {x,y,send,cmd}=neroRoom(random);
  const x1=send(0,enc(a,'active',{terrainHint:'tallGrass',alternates:[a,b]})).ssRound;
  send(1,enc(c));const waiting=send(0,enc(a,'active',{alternates:[a,b],capturePending:true})).ssRound;
  assert.equal(waiting.slots[x].state,'capture-pending');assert.equal(waiting.id,x1.id);
  const caught=m('7',609,'ghost');
  assert.equal(send(0,cap(caught,b.id),[caught]).ssRound.slots[x].caught.id,caught.id);
  assert.equal(send(0,enc(d),[caught]).ssRound.id,x1.id);
  const v=send(1,cap(m('8',25,'electric'),c.id),[m('8',25,'electric')]);
  assert.equal(v.ssRound.slots[y].state,'caught');
  const paired=cmd('link',{method:'tallGrass'});assert.equal(paired.ssPairs[0].members[x].species,609);
  const dead=send(0,{},[{...caught,hp:0,faintConfirmed:true}]);assert.equal(dead.ssPairs[0].fainted[x],true);
  assert.equal(send(0,{},[caught]).ssPairs[0].fainted[x],true);
  const next=send(1,enc(f));assert(!next.ssRound.methods.includes('tallGrass'));
 });
 test('22.3 Nero '+(random?'random':'classic')+' · confirmed unspecified loss, late capture correction and irreversible confirmation',()=>{
  const {x,y,send,cmd}=neroRoom(random);
  send(0,enc(a));send(1,enc(b));const m1=m('7',620,'fighting');
  send(0,cap(m1,a.id),[m1]);assert.equal(send(1,enc(b,'lost')).ssRound.slots[y].loss,'lost');
  const m2=m('8',609,'ghost');
  assert.equal(send(1,cap(m2,b.id),[m2]).ssRound.slots[y].caught.id,m2.id);
  assert.equal(cmd('link',{method:'grass'}).ssPairs.length,1);
  send(0,enc(d));send(1,enc(f));assert.equal(send(0,enc(d,'lost')).ssRound.slots[x].loss,'lost');
  assert.equal(cmd('loss',{method:'water'}).ssLosses.length,1);assert.equal(send(0,cap(m('9',7,'water'),d.id),[m('9',7,'water')]).ssRound,null);
 });
 test('22.3 Nero '+(random?'random':'classic')+' · alternative compatibility, malformed alternatives rejected, pending round protected',()=>{
  const {x,y,send,cmd}=neroRoom(random);
  send(0,enc(d,'active',{alternates:[d,a]}));assert.equal(send(1,enc(e)).ssRound.problem,null);
  assert.equal(send(0,cap(m('7',7,'water'),d.id),[m('7',7,'water')]).ssRound.problem,'Stesso tipo primario');
  const key=send(0,enc(f)).ssRound.id;assert.equal(send(0,enc(b)).ssRound.id,key);
  cmd('reroll');const bad=send(0,enc(c,'active',{alternates:[c,c]})).ssRound;
  assert.equal(bad.slots[x].alternates,undefined);
 });
}
