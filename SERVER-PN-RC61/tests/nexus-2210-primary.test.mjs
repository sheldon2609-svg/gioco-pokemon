import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createRelay} from '../multiplayer/relay.mjs';
import {fixedRules} from '../multiplayer/manual-rules.mjs';
const engineHash='a'.repeat(64),baseSha='b'.repeat(64),protocol='rc12';
const flags={shinyClient:1,sharedTracker226:1,runClient:1,soulSilverCapClient:1,platinumCapClient:1,blackCapClient:1,classicSoulLinkClient:1,soulSilverTrialClient:1,soulSilverRandomClient:1,platinumBootClient:1,blackBootClient:1,blackTrackerClient:1,black2BootClient:1,black2TrackerClient:1,black2CapClient:1,black2CandyClient:1,rareCandyClient:1};
const games=['Smeraldo','Rosso Fuoco','SoulSilver','Platino','Nero','Nero 2'];
function open(game,zx=false,file=null,allow=false){
 let clock=1000,runId,epoch;
 const gba=games.indexOf(game)<2;
 let r=createRelay({file,now:()=>clock});const h=r.execute('create',{pending:true,manualTracker:true,wildTracking:true,protocol,engineHash,name:'A',capacity:2,rules:fixedRules()});
 const all=[h],code=h.room.code,shas=zx?['c'.repeat(64),'d'.repeat(64)]:[baseSha,baseSha];
 const auth=i=>({code,token:all[i].token,runId});
 const call=(i,op,data={})=>r.execute(op,{...auth(i),epoch,...data}).room;
 const sync=(i,d={})=>call(i,'sync',{...flags,restoreEpoch:epoch,...d});
 sync(0);
 const c=call(0,'configure',{config:{game,baseSha,protocol,engineHash,...(zx?{engine:'zx',seedMode:'independent',presetName:'test.rnqs',preset:'YQ==',extras:{}}:{mode:'classic'})}}).config;
 all.push(r.execute('join',{code,name:'B',protocol,engineHash,...flags}));sync(1);
 for(let i=0;i<2;i++){
  const d=zx?call(i,'reseed',{engineHash}):null;
  call(i,'ready',{sha:shas[i],baseSha,crc:zx?null:({'Smeraldo':'a0aec80a','Rosso Fuoco':'73a72167','SoulSilver':'0041ae66'}[game]||'732bc6dc'),engineHash,fingerprint:c.fingerprint,...(d?{seed:d.playerSeed,generationId:d.generationId,presetHash:d.config.presetHash}:{})});
 }
 const set=(i,enabled)=>call(i,"tracker",{action:"sharedPrimary",enabled});
 assert.equal(h.room.allowSharedPrimary,false);
 assert.throws(()=>set(1,true),/host/);assert.throws(()=>set(0,"true"),/valido/);
 if(allow)set(0,true);
 assert.equal(sync(1).allowSharedPrimary,allow);
 const start=call(0,'start');runId=start.runId;
 assert.throws(()=>set(0,!allow),/prima/);
 const ids=start.players.map(p=>p.id),zone={id:177,zone:33,name:'Percorso 29'};
 const mon=(n,species=25,type='electric',z=zone)=>({id:n.toString(16).padStart(gba?32:64,'0'),species,primary:type,level:5,kind:'wild',types:[type],zone:z,method:'grass',hp:12,maxHp:12,egg:false});
 function emit(i,m,result='active',options={}){
  const active=result==='active',caught=result==='caught',identity=m&&('f'+m.id.slice(1)).slice(gba?-16:-64);
  if(gba)return sync(i,{manualConnected:true,manualState:{romSha:shas[i],zone:m?.zone||zone,active:active?m:null,ended:!active&&m?{...m,identity,result}:null,team:[],...options}});
  const location=m?.zone||zone;
  const context={location,wild:active&&!!m,battle:active&&!!m,opponents:active&&m?[m]:[],encounters:m?[{foe:m,location,terrainHint:'grass',result}]:[],records:caught?[{...m,id:identity,source:m.id,location,kind:'caught',terrainHint:'grass'}]:[],...options};
  return sync(i,{teamLive:{version:1,game,captureFlow:1,romSha:shas[i],frame:++clock,sampleAge:0,party:[],context}});
 }
 const cmd=(i,action,data={})=>call(i,'tracker',{action,...data});
 const enable=()=>cmd(0,'enableWild',{enabled:true});
 return {r,reload:()=>{r=createRelay({file,now:()=>clock})},auth,ids,zone,call,sync,mon,emit,enable,cmd,gba,shas,tick:n=>clock+=n,restore:id=>{epoch=id}};
}

for(const game of games)for(const zx of [false,true])for(const allow of [false,true]){
 test('22.10 '+game+' ZX='+zx+' shared='+allow+' captures, box, evolution and shiny',()=>{
  const {enable,emit,cmd,mon,ids,gba,sync,shas,zone}=open(game,zx,null,allow);
  enable();
  const first=[mon(1,7,'water'),mon(2,4,'fire')],second=[mon(3,25,'electric'),mon(4,54,'water')];
  let view;
  function capture(pair,bonus){
   emit(0,pair[0]);view=emit(1,pair[1]);
   if(bonus)cmd(1,'markShiny',{encounterId:pair[1].id});
   emit(0,pair[0],'caught');view=emit(1,pair[1],'caught');
   if(bonus)view=cmd(0,'confirmShiny',{pairId:view.shinyBonus.current.id});
   else view=cmd(0,'confirmWaiting',{pairId:view.manualTracker.waitingPairs[0].id,method:'grass',result:'caught',revision:view.manualTracker.revision});
  }
  capture(first,zx);capture(second,!zx);
  const pairs=view.manualTracker.pairs;
  assert.equal(pairs.length,2);assert.equal(pairs.filter(q=>q.shinyOwner).length,1);
  assert.ok(view.manualTracker.routes['z:177'].grass);
  const party=ids.map((id,i)=>pairs.map((q,j)=>{
   const m=[first,second].flat().find(x=>x.species===q.members[id].species);
   return {...m,id:q.members[id].identity,identity:q.members[id].identity,secondary:'fire',types:[m.primary,'fire']};
  }));
  function send(i,team=party[i]){
   view=sync(i,gba?{manualConnected:true,manualState:{romSha:shas[i],zone,team}}:
    {teamLive:{version:1,game,captureFlow:1,romSha:shas[i],frame:88,sampleAge:0,party:team,context:{location:zone,battle:false,wild:false,encounters:[],records:[]}}});
   assert.equal(view.allowSharedPrimary,allow);
   assert.equal(view.manualTracker.pairs.length,2);
   return view.manualTracker.team.rows;
  }
  send(0);
  for(const rows of [send(1),send(0,[...party[0]].reverse())]){
   assert.equal(rows[0].status,'valid');
   assert.equal(rows[1].status,allow?'valid':'invalid');
   assert.equal(rows[1].reasons.some(r=>r.code==='sharedPrimary'&&r.type==='water'),!allow);
  }
  const evolved={...party[1][1],species:55,primary:'grass',secondary:'water',types:['grass','water']};
  assert.ok(send(1,[party[1][0],evolved]).every(row=>row.status==='valid'));
  assert.equal(send(1)[1].status,allow?'valid':'invalid');
  send(0,party[0].slice(1));const rows=send(1,party[1].slice(1));
  assert.equal(rows.length,1);assert.equal(rows[0].status,'valid');
  assert.equal(view.manualTracker.lostAttempts.length,0);
 });
}
for(const allow of [false,true])test('22.10 persisted rule, restart and lobby '+allow,t=>{
 const dir=mkdtempSync(join(tmpdir(),'pn2210-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const {reload,sync,call,auth,shas}=open('Smeraldo',false,join(dir,'rooms.json'),allow);
 reload();assert.equal(sync(0).allowSharedPrimary,allow);sync(1);
 const runId=auth(0).runId;
 assert.ok(sync(0,{consoleOpen:true,wipe:{confirmed:true,count:1,sha:shas[0],epoch:null,runId}}).defeat);
 for(const i of [0,1])call(i,'run',{command:'finish',closed:true});
 const next=call(0,'run',{command:'restart'});
 assert.equal(next.allowSharedPrimary,allow);
 const set=()=>call(0,'tracker',{runId:next.runId,action:'sharedPrimary',enabled:!allow});
 assert.throws(set,/prima/);
 call(0,'run',{command:'cancel-restart',runId:next.runId});
 assert.equal(set().allowSharedPrimary,!allow);
 assert.equal(call(0,'run',{command:'change-game',runId:next.runId}).allowSharedPrimary,!allow);
});
for(const game of games)for(const allow of [false,true])test('22.10 '+game+' checkpoint and resume shared='+allow,t=>{
 const dir=mkdtempSync(join(tmpdir(),'pn2210-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const f=open(game,true,join(dir,'rooms.json'),allow),{sync,call,shas}=f;
 for(const i of [0,1])sync(i,{checkpointReady:true});
 const checkpoint=(i,command,data={})=>call(i,'checkpoint',{command,...data});
 const cp=checkpoint(0,'suspend-request').checkpoints.pending.id;
 const proof=i=>({sha:shas[i],digest:String(i+1).repeat(64)});
 for(const i of [0,1])checkpoint(i,'ack',{id:cp,...proof(i)});
 f.reload();
 for(const i of [0,1])assert.equal(sync(i,{consoleOpen:false}).allowSharedPrimary,allow);
 assert.throws(()=>f.cmd(0,'sharedPrimary',{enabled:!allow}));
 const id=checkpoint(0,'resume-request').checkpoints.restore.id;
 for(const command of ['restore-prepared','restore-applied'])for(const i of [0,1])checkpoint(i,command,{id,...proof(i)});
 for(const i of [0,1])sync(i,{restoreReady:id});
 assert.equal(checkpoint(0,'restore-release',{id}).allowSharedPrimary,allow);
 f.restore(id);assert.equal(sync(1).allowSharedPrimary,allow);
});
import {teamView} from '../multiplayer/manual-team.mjs';
function full(){
 const players=['A','B'].map(id=>({id,manualConnected:true,last:50}));
 const r={players,fixedRules:true,config:{rules:fixedRules()},allowSharedPrimary:false,soul:{}};
 const teams={},pairs=[],teamOrder=[];
 for(const [i,types] of [['water','grass','fire','normal','rock','ground'],['electric','bug','steel','ice','water','grass']].entries()){
  teams[players[i].id]=types.map((primary,j)=>({identity:String(10*i+j).padStart(16,'0'),primary,secondary:'rock',species:i*10+j+1,hp:3,maxHp:5,level:5}));
 }
 for(let i=0;i<6;i++){
  const id='id'+i;teamOrder.push(id);
  pairs.push({id,result:'caught',members:{A:{...teams.A[i]},B:{...teams.B[i]}}});
 }
 const s={teams,pairs,teamOrder,pending:{},waitingPairs:[]};
 return {s,r,rows:()=>teamView(r,s,51).rows};
}
test('22.10 full party, two independent conflicts and reordering',()=>{
 const {r,s,rows}=full(),saved=structuredClone(s);
 assert.deepEqual(rows().map(q=>q.status),['valid','valid','valid','valid','invalid','invalid']);
 assert.deepEqual(s,saved);
 s.teamOrder.reverse();
 assert.deepEqual(rows().filter(q=>q.status==='invalid').map(q=>q.id),['pair:id1','pair:id0']);
 r.players[0].manualConnected=false;
 assert.ok(rows().every(q=>q.reasons.every(x=>x.code!=='sharedPrimary')));
});
test('22.10 individual team, KO, pair and cap rules survive opt-in',()=>{
 const {r,s,rows}=full();r.allowSharedPrimary=true;
 assert.ok(rows().every(q=>q.status==='valid'));
 s.teams.B[0].primary='water';
 assert.ok(rows()[0].reasons.some(x=>x.code==='pairType'));
 assert.ok(rows()[4].reasons.some(x=>x.code==='duplicate'));
 r.soul.manualLevelCap={enabled:true,limit:4};
 s.pairs[1].fainted={A:true};
 assert.ok(rows()[1].reasons.some(x=>x.code==='sharedFaint'));
 assert.ok(rows()[1].reasons.some(x=>x.code==='levelCap'));
});
test('22.10 missing legacy flag preserves active room compatibility',()=>{
 const {r,rows}=full();delete r.allowSharedPrimary;r.started=true;
 assert.ok(rows().every(q=>q.status==='valid'));
});
