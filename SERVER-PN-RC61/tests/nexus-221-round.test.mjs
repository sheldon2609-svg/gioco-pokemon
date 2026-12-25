import test from 'node:test';
import assert from 'node:assert/strict';
import {createRelay} from '../multiplayer/relay.mjs';
import {fixedRules} from '../multiplayer/manual-rules.mjs';
const engineHash='a'.repeat(64),baseSha='b'.repeat(64),protocol='rc12';
const caps={classicSoulLinkClient:1,soulSilverTrialClient:1,soulSilverRandomClient:1,platinumBootClient:1,blackBootClient:1,blackTrackerClient:1,black2BootClient:1,black2TrackerClient:1,black2CapClient:1,black2CandyClient:1,rareCandyClient:1};
const location={id:177,zone:33,name:'Percorso 29'};
const mon=(key,species=25,type='electric')=>({id:key.repeat(64),species,level:5,egg:false,types:[type],hp:10,maxHp:12});
const x=mon('1'),y=mon('2',7,'water'),other=mon('3',1,'grass'),foe=mon('4',7,'water');
function ds(game,randomized=false,file=null){
 let clock=1000;
 const r=createRelay({file,now:()=>clock}),h=r.execute('create',{pending:true,manualTracker:true,wildTracking:true,protocol,engineHash,name:'A',capacity:2,rules:fixedRules()});
 const all=[h],code=h.room.code,shas=randomized?['c'.repeat(64),'d'.repeat(64)]:[baseSha,baseSha];
 const call=(i,op,data={})=>r.execute(op,{code,token:all[i].token,...data}).room;
 call(0,'sync',caps);
 const c=call(0,'configure',{config:{game,baseSha,protocol,engineHash,...(randomized?{engine:'zx',seedMode:'independent',presetName:'test.rnqs',preset:'YQ==',extras:{}}:{mode:'classic'})}}).config;
 all.push(r.execute('join',{code,name:'B',protocol,engineHash,...caps}));call(1,'sync',caps);
 for(let i=0;i<2;i++){
  const d=randomized?call(i,'reseed',{engineHash}):null;
  call(i,'ready',{sha:shas[i],baseSha,crc:randomized?null:game==='SoulSilver'?'0041ae66':'732bc6dc',engineHash,fingerprint:c.fingerprint,...(d?{seed:d.playerSeed,generationId:d.generationId,presetHash:d.config.presetHash}:{})});
 }
 const [a,b]=call(0,'start').players.map(p=>p.id);
 let view=call(0,'tracker',{action:'enableWild',enabled:true});
 function send(i,party=[],context={}){
  return view=call(i,'sync',{...caps,teamLive:{version:1,game,captureFlow:1,romSha:shas[i],frame:++clock,sampleAge:0,party,context:{location,battle:false,records:[],...context}}});
 }
 const caught=(i,m,source)=>send(i,[m],{records:[{...m,kind:'caught',location,source}]});
 const command=(i,op217,data={})=>view=call(i,'tracker',{action:'ssRound',op217,revision:view.ssRevision,round:view.ssRound?.id??null,...data});
 send(0);send(1);
 return {a,b,send,caught,command,call,server:r.server,auth:i=>({code,token:all[i].token})};
}
function event(foe,result='active',z=location){
 const m=result==='ko'?{...foe,hp:0}:foe;
 return {location:z,wild:result==='active',battle:result==='active',opponents:result==='active'?[m]:[],encounters:[{foe:m,location:z,result,terrainHint:'grass'}]};
}
for(const game of ['Nero','Nero 2','SoulSilver','Platino'])for(const random of [false,true]){
 const label=game+(random?' ZX':' classic');
 test(label+' · live primary type conflict, automatic skip and two new opponents',()=>{
  const {a,b,send}=ds(game,random),bad=mon('5',9,'water');
  const start=send(0,[],event(foe));
  assert.equal(start.ssAuto,true);assert.equal(start.ssRound.slots[a].state,'active');
  assert.equal(start.ssRound.methods.includes('tallGrass'),game==='Nero 2');
  assert.equal(send(1,[],event(bad)).ssRound.problem,'Stesso tipo primario');
  assert.equal(send(0,[],event(foe,'fled')).ssRound.problem,'Stesso tipo primario');
  const end=send(1,[],event(bad,'ko'));
  assert.equal(end.ssRound,null);assert.deepEqual(end.ssReroll.waiting,[a,b]);
  assert.equal(end.ssLosses.length,0);assert.equal(send(0,[],event(foe)).ssRound,null);
  assert.deepEqual(send(0,[],event(other)).ssReroll.waiting,[b]);
  const next=send(1,[],event(x));
  assert.equal(next.ssReroll,null);assert.equal(next.ssRound.problem,null);
  assert.notEqual(next.ssRound.id,start.ssRound.id);
 });
 test(label+' · locked catch, second encounter ignored, partner caught, evolution, KO, duplicate',()=>{
  const {a,b,send,caught,command}=ds(game,random);
  send(0,[],event(foe));caught(0,y,foe.id);
  const old=send(1,[],event(x)).ssRound;
  assert.equal(send(0,[y],event(other)).ssRound.id,old.id);
  assert.equal(caught(0,other,other.id).ssRound.slots[a].caught.id,y.id);
  caught(1,mon('8'),x.id);const v=command(0,'link',{method:'grass'});
  assert.equal(v.ssPairs[0].members[a].id,y.id);assert.equal(v.ssRound,null);
  assert.equal(send(0,[{...y,species:8}],{encounters:[]}).ssPairs[0].members[a].species,8);
  assert.equal(send(1,[{...mon('8'),hp:0,faintConfirmed:true}]).ssPairs[0].fainted[b],true);
  const duplicate=event(mon('9',7,'water'));
  // Nero must ignore depleted grass; duplicate detection still applies
  // on a genuinely different, available method.
  if(game==='Nero'){assert.equal(send(0,[],duplicate).ssRound,null);duplicate.encounters[0]={...duplicate.encounters[0],foe:mon('a',7,'water'),terrainHint:'water'};duplicate.opponents=[duplicate.encounters[0].foe];}
  const next=send(0,[],duplicate);
  assert.equal(next.ssRound.problem,'Specie duplicata');assert(!next.ssRound.methods.includes('grass'));
  assert.equal(command(0,'reroll').ssRound,null);
 });
 for(const result of ['ko','fled'])test(label+' · short '+result+' ends both sides, no extra pair',()=>{
  const {a,b,send,caught,command}=ds(game,random);
  send(0,[],event(x));caught(0,mon('7'),x.id);
  const done=send(1,[],event(foe,result));
  assert.equal(done.ssRound.slots[b].loss,result);assert.throws(()=>command(0,'link',{method:'grass'}));
  const lost=command(0,'loss',{method:'grass'});
  assert.equal(lost.ssLosses[0].outcomes[b],result);assert.equal(lost.ssExcluded[a][0],mon('7').id);
  assert.equal(send(1,[],event(foe,result)).ssRound,null);assert.equal(lost.ssPairs.length,0);
 });
 test(label+' · trainers, missing telemetry, different route and replay after skip',()=>{
  const {a,b,send,command}=ds(game,random);
  assert.equal(send(0,[],{encounters:[],battle:true,wild:false,opponents:[foe]}).ssRound,null);
  send(0,[],event(x));assert.equal(send(0,[],{battle:null}).ssRound.slots[a].loss,undefined);
  assert.equal(send(1,[],event(foe,'active',{...location,id:178})).ssRound.slots[b],undefined);
  const same=mon('8');assert.equal(send(1,[],event(same)).ssRound.problem,'Specie duplicata');
  const skip=command(0,'reroll');assert.equal(skip.ssLosses.length,0);
  assert.equal(send(0,[],event(x)).ssRound,null);
 });
 test(label+' · egg, hatch, gift, starter, special pairs retained on conflict',()=>{
  const {a,b,send,call}=ds(game,random);
  const special=(i,m,kind)=>send(i,[m],{encounters:[],records:[{...m,location,kind}]});
  special(0,x,'starter');assert.equal(special(1,y,'starter').ssPairs[0].method,'starter');
  for(const [kind,method,l,r] of [['obtained','gift',mon('6',20),mon('7',21)],['hatched','egg',mon('8',27),mon('9',28)]]){
   if(method==='egg'){special(0,{...l,egg:true},'egg');special(1,{...r,egg:true},'egg')}
   special(0,l,kind);assert.equal(special(1,r,kind).ssRound,null);
   const v=call(0,'tracker',{action:'ssLink',method,members:{[a]:l.id,[b]:r.id}});
   assert.equal(v.ssPairs.at(-1).method,method);
  }
 });
}
for(const game of ['Nero','Nero 2','SoulSilver','Platino']){
 test(game+' · delayed PC ownership supersedes only an inferred escape',()=>{
  const {a,send,caught}=ds(game);
  assert.equal(send(0,[],event(foe,'fled')).ssRound.slots[a].loss,'fled');
  const corrected=caught(0,y,foe.id).ssRound.slots[a];
  assert.equal(corrected.loss,undefined);assert.equal(corrected.caught.id,y.id);
 });
 test(game+' · static encounter and loss use no grass or water quota',()=>{
  const {send,command}=ds(game);
  const c=event(foe,'ko');c.encounters[0].terrainHint='static';
  assert.equal(send(1,[],c).ssRound.staticHint,true);
  const v=command(0,'loss',{method:'static'});
  assert.equal(v.ssLosses[0].method,'static');
  const next=send(0,[],event(x)).ssRound;assert(next.methods.includes('grass'));assert.equal(next.methods.includes('water'),game!=='Nero');
  assert.equal(next.staticUsed,true);
 });
}
