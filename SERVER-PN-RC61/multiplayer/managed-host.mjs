// Run only behind an administrator-managed HTTPS ingress. No public raw HTTP.
import {createRelay} from './relay.mjs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {cleanTeam} from './manual-team.mjs';
import {cleanPartnerTeam} from './partner-live.mjs';
import {expandedConfig,PROFILE as EXPANDED_PROFILE} from './expanded-room-profile.mjs';
const release='26.4-expanded';
const expandedRoomTrial=process.env.POKENEXUS_EXPANDED_TRIAL==='1';
// Validate both wire projections before declaring readiness.
const detailProbe={nature:3,stats:{attack:12,defense:13,spAttack:14,spDefense:15,speed:16},ability:{id:42,description:'Effetto di prova.'},moves:[{id:33,pp:10,maxPp:35},null,null,null]};
const gbaProbe=cleanTeam([{identity:'a'.repeat(16),species:25,primary:'electric',level:5,hp:10,maxHp:12,details:detailProbe}]);
const dsProbe=cleanPartnerTeam({version:1,romSha:'b'.repeat(64),frame:1,sampleAge:0,party:[{id:'a'.repeat(64),species:25,egg:false,level:5,hp:10,maxHp:12,details:detailProbe,nickname:'private'}]});
if(gbaProbe?.[0]?.details?.stats.attack!==12||gbaProbe[0].details.nature!==3||gbaProbe[0].details.ability.description!==detailProbe.ability.description||dsProbe?.party[0]?.details?.moves[0]?.pp!==10||dsProbe.party[0].details.nature!==3||dsProbe.party[0].details.ability.description!==detailProbe.ability.description||dsProbe.party[0].nickname!==undefined)throw Error('23.1.1: scheda Pokémon wire self-test failed');
const hgProbe=cleanPartnerTeam({version:1,romSha:'b'.repeat(64),frame:1,sampleAge:0,party:[{id:'a'.repeat(64),species:1025,egg:false,level:5,hp:10,maxHp:12,details:{ability:{id:300},moves:[{id:900,pp:5},null,null,null]}}]},true);
if(hgProbe?.party[0]?.species!==1025||hgProbe.party[0].details?.ability.id!==300||hgProbe.party[0].details?.moves[0]?.id!==900)throw Error('HeartGold Expanded 26.4: wire self-test failed');
const key=process.env.POKENEXUS_RELAY_KEY;
if(!/^[a-f0-9]{64}$/i.test(key||''))throw Error('Missing private POKENEXUS_RELAY_KEY (64 hex characters)');
const port=Number(process.env.PORT||18768);
if(!Number.isInteger(port)||port<1||port>65535)throw Error('Invalid PORT');

// Verify the *loaded* relay, not just its advertised capability or source
// commit. All test rooms are isolated in memory; no user rooms, saves or
// credentials are touched. Fail readiness if the older command filter returns.
function verifyBlack2Candy(){
 const H='a'.repeat(64),B='b'.repeat(64),protocol='rc12';
 const caps={runClient:1,classicSoulLinkClient:1,black2BootClient:1,black2TrackerClient:1,black2CapClient:1,black2CandyClient:1,rareCandyClient:1};
 for(const randomized of [false,true]){
  const r=createRelay(),ping=r.execute('ping',{});
  if(ping.black2RareCandy!==1||ping.rareCandySupported!==1)throw Error('Nero 2: capability Caramelle Rare assente');
  const h=r.execute('create',{pending:true,manualTracker:true,wildTracking:true,protocol,engineHash:H,name:'Health host',capacity:2,rules:{sharedFaint:true,onePerRoute:true,duplicates:true,typeClause:true}});
  const call=(who,op,data={})=>r.execute(op,{code:h.room.code,token:who.token,...data});
  call(h,'sync',caps);
  const c=call(h,'configure',{config:{game:'Nero 2',baseSha:B,protocol,engineHash:H,...(randomized?{engine:'zx',seedMode:'independent',presetName:'selftest.rnqs',preset:'YQ==',extras:{}}:{mode:'classic'})}}).room.config;
  const ready=(who,sha)=>{
   const d=randomized?call(who,'reseed',{engineHash:H}).room:null;
   return call(who,'ready',{sha,baseSha:B,crc:randomized?null:'732bc6dc',engineHash:H,fingerprint:c.fingerprint,...(d?{seed:d.playerSeed,generationId:d.generationId,presetHash:d.config.presetHash}:{})});
  };
  const hostSha=randomized?'c'.repeat(64):B,guestSha=randomized?'d'.repeat(64):B;
  ready(h,hostSha);
  for(const enabled of [true,false,true]){
   const v=call(h,'tracker',{action:'rareCandy',enabled}).room;
   if(v.black2RareCandy!==1||v.rareCandyEnabled!==enabled)throw Error('Nero 2: attivazione Caramelle Rare non confermata');
  }
  const g=r.execute('join',{code:h.room.code,name:'Health guest',protocol,engineHash:H});
  if(call(g,'sync',caps).room.rareCandyEnabled!==true)throw Error('Nero 2: Caramelle Rare non sincronizzate');
  ready(g,guestSha);
  for(const [who,sha] of [[h,hostSha],[g,guestSha]])call(who,'sync',{...caps,black2RomProof:{sha,cap:'black2-irei-exp-v1',candy:'black2-irei-candy-v1'}});
  if(call(h,'start').room.rareCandyEnabled!==true)throw Error('Nero 2: Caramelle Rare non conservate all’avvio');
  // Exercise a complete wild loss in the same disposable room in both modes.
  call(h,'tracker',{action:'enableWild',enabled:true});
  const location={id:2,zone:11,name:'Percorso 1'};
  const sync=(who,romSha,id,species,kind)=>call(who,'sync',{...caps,teamLive:{
   version:1,captureFlow:1,game:'Nero 2',frame:1,sampleAge:0,romSha,
   party:[{id,species,hp:8,maxHp:12,level:5,egg:false,types:['water']}],
   context:{location,battle:false,encounters:[],records:kind?[{id,species,kind,location,types:['water']}]:[]}
  }}).room;
  const wild=(who,romSha,id,species)=>{
   const foe={id:id.repeat(64),species,level:5,hp:8,maxHp:12,types:['water']};
   return call(who,'sync',{...caps,teamLive:{version:1,captureFlow:1,game:'Nero 2',
    frame:1,sampleAge:0,romSha,party:[],context:{location,battle:true,wild:true,
     opponents:[foe],encounters:[{foe,location,result:'active'}],records:[]}}}).room;
  };
  wild(h,hostSha,'4',7);
  const conflict=wild(g,guestSha,'5',8);
  if(!conflict.ssAuto||conflict.ssRound?.problem!=='Stesso tipo primario')throw Error('Conflitto live non rilevato');
  const skipped=call(h,'tracker',{action:'ssRound',op217:'reroll',revision:conflict.ssRevision,round:conflict.ssRound.id}).room;
  if(skipped.ssRound||skipped.ssLosses.length||skipped.ssReroll?.waiting.length!==2)throw Error('Skip non sincronizzato');
  const first=sync(h,hostSha,'1'.repeat(64),7,'caught');
  const held=sync(h,hostSha,'2'.repeat(64),8,'caught');
  const guest=sync(g,guestSha,'3'.repeat(64),9,null);
  if(!first.ssAuto||!first.ssRound||first.ssRound.id!==held.ssRound?.id||held.ssRound.slots[held.me].caught.species!==7)throw Error('Prenotazione cattura fallita');
  const cmd=(who,v,op217)=>call(who,'tracker',{action:'ssRound',op217,method:'grass',revision:v.ssRevision,round:v.ssRound.id}).room;
  const lost=cmd(h,cmd(g,guest,'fled'),'loss');
  if(lost.ssRound||lost.ssPairs.length||lost.ssLosses.length!==1)throw Error('Esito fuga non confermato');
  let locked=false;try{call(h,'tracker',{action:'rareCandy',enabled:false});}catch(e){locked=e.status===409;}
  if(!locked)throw Error('Nero 2: scelta non bloccata dopo il primo avvio');
  const {runId}=call(h,'sync',caps).room;
  if(!runId)throw Error('Game Over non attivo');
  const loss=call(g,'sync',{...caps,runId,consoleOpen:true,wipe:{confirmed:true,count:1,sha:guestSha,epoch:null,runId}}).room;
  if(loss.defeat?.loser!==loss.me)throw Error('Sconfitta non confermata');
  for(const u of [h,g])call(u,'run',{command:'finish',closed:true,runId});
  const next=call(h,'run',{command:'restart',runId}).room;
  if(!next.restart||next.started||next.defeat||next.runId===runId||next.runSlot!==next.runId||
     next.ssLosses.length||next.ssPairs.length||next.checkpoints.history.length||!next.rareCandyEnabled||
     (randomized?!!next.rom:next.rom!==B))throw Error('Riavvio della run non riuscito');

 }
}
verifyBlack2Candy();
// Test exactly the deployed Expanded lobby and old-client fence in isolated memory.
function verifyExpandedCandy(size,game='Smeraldo'){
 const H='a'.repeat(64),r=createRelay({expandedRoomTrial:true}),caps={trioClient:1,expandedTrio247:1,frlg253:1,frlgCap254:1,frlgTrio256:1,shinyClient:1,runClient:1,sharedTracker226:1,routeClient:1,expandedCapClient:1,expandedCandyClient:1,rareCandyClient:1};
 const h=r.execute('create',{pending:true,manualTracker:true,wildTracking:true,protocol:'rc12',engineHash:H,name:'Health host',capacity:size,trioClient:1,rules:{sharedFaint:true,onePerRoute:true,duplicates:true,typeClause:true}}),code=h.room.code,members=[h];
 for(let i=1;i<size;i++)members.push(r.execute('join',{code,name:'Health guest '+i,protocol:'rc12',engineHash:H,...caps}));
 const call=(i,op,data={})=>r.execute(op,{code,token:members[i].token,...caps,...data});
 for(let i=0;i<size;i++)call(i,'sync');call(0,'expanded',{game,enabled:true});call(0,'configure',{config:expandedConfig(game==='Rosso Fuoco'?{v:3,starter:true,wild:true}:{starter:true,wild:true},H,game)});
 for(let i=0;i<size;i++){let v=call(i,'sync').room;if(!v.generationId)v=call(i,'reseed',{engineHash:H}).room;call(i,'ready',{sha:'cde'[i].repeat(64),crc:null,baseSha:v.baseRom,engineHash:H,seed:v.playerSeed,presetHash:v.config.presetHash,generationId:v.generationId,fingerprint:v.config.fingerprint,expandedProfile:EXPANDED_PROFILE});}
 if(call(0,'tracker',{action:'rareCandy',enabled:true}).room.rareCandyEnabled!==true||call(size-1,'sync').room.rareCandyEnabled!==true)throw Error('Expanded candy lobby test');
 call(size-1,'sync',game==='Rosso Fuoco'?{frlgCap254:0}:{expandedCandyClient:0});let blocked=false;try{call(0,'start');}catch(e){blocked=game==='Rosso Fuoco'?/25.4/.test(e.message):/23.7/.test(e.message);}if(!blocked)throw Error('Expanded candy old-client fence');
 call(size-1,'sync');const started=call(0,'start').room;if(!started.started||started.players.length!==size||started.rareCandyEnabled!==true)throw Error('Expanded candy boot test');
}
if(expandedRoomTrial){verifyExpandedCandy(2);verifyExpandedCandy(3);verifyExpandedCandy(3,'Rosso Fuoco');}
// Exercise the new Nero wire format in isolated rooms before readiness.
function verifyBlack225(game){
 const H='a'.repeat(64),B='b'.repeat(64),protocol='rc12';
 const caps={classicSoulLinkClient:1,blackBootClient:1,blackTrackerClient:1,black2BootClient:1,black2TrackerClient:1};
 const r=createRelay(),h=r.execute('create',{pending:true,manualTracker:true,wildTracking:true,protocol,engineHash:H,name:'Health host',capacity:2,rules:{sharedFaint:true,onePerRoute:true,duplicates:true,typeClause:true}});
 const g=r.execute('join',{code:h.room.code,name:'Health guest',protocol,engineHash:H});
 const call=(who,op,data={})=>r.execute(op,{code:h.room.code,token:who.token,...data}).room;
 for(const u of [h,g])call(u,'sync',caps);
 const cfg=call(h,'configure',{config:{game,baseSha:B,protocol,engineHash:H,mode:'classic'}}).config;
 for(const u of [h,g])call(u,'ready',{sha:B,baseSha:B,crc:'732bc6dc',engineHash:H,fingerprint:cfg.fingerprint});
 const [a,b]=call(h,'start').players.map(p=>p.id);call(h,'tracker',{action:'enableWild',enabled:true});
 const location={id:2,zone:11,name:'Percorso 1'},mon=(key,species,type)=>({id:key.repeat(64),species,types:[type],level:5,hp:15,maxHp:20,egg:false});
 const x=mon('1',620,'fighting'),y=mon('2',609,'ghost'),z=mon('3',25,'electric'),c=mon('4',609,'ghost');let frame=10;
 const send=(u,context,party=[])=>call(u,'sync',{...caps,teamLive:{version:1,game,captureFlow:1,romSha:B,frame:++frame,sampleAge:0,party,context:{location,battle:false,records:[],...context}}});
 const enc=(foe,result='active',rest={})=>({encounters:[{foe,location,result,...rest}],battle:result==='active',wild:result==='active',opponents:[foe]});
 const double={battle:true,wild:true,doubleBattle:true,opponents:[x,y],encounters:[{foe:x,location,result:'active',terrainHint:'tallGrass',doubleBattle:true},{foe:y,location,result:'active',terrainHint:'tallGrass',doubleBattle:true}]};
 if(send(h,double).ssRound)throw Error(game+': incontro doppio aperto');
 const initial=send(g,enc(z,'active',{terrainHint:'tallGrass'})).ssRound;
 const guest=mon('8',25,'electric');
 const held=send(g,{records:[{...guest,kind:'caught',source:z.id,location,terrainHint:'tallGrass'}]},[guest]);
 if(held.ssRound?.slots[b]?.caught?.id!==guest.id)throw Error(game+': cattura del compagno non riservata');
 const caught=send(h,{records:[{...c,kind:'caught',source:y.id,location,doubleBattle:true}]},[c]);
 if(caught.ssRound?.id!==initial.id||caught.ssRound.slots[a]||caught.ssRound.slots[b]?.caught?.id!==guest.id||caught.ssReroll||!caught.ssExcluded[a]?.includes(c.id)||caught.ssLosses.length)throw Error(game+': skip individuale non rispettato');
 const next=mon('5',7,'water');
 const fresh=send(h,enc(next,'active',{terrainHint:'tallGrass'}));
 if(fresh.ssRound?.id!==initial.id||fresh.ssRound.slots[a]?.foe?.id!==next.id)throw Error(game+': erba alta consumata dallo skip');
 const lost=send(h,enc({...next,hp:0},'ko',{terrainHint:'tallGrass'}));
 if(lost.ssRound?.slots[a]?.loss!=='ko')throw Error(game+': KO singolo non riconosciuto');
 const done=call(h,'tracker',{action:'ssRound',op217:'loss',method:'tallGrass',round:lost.ssRound.id,revision:lost.ssRevision});
 if(done.ssRound||done.ssPairs.length||done.ssLosses.length!==1||!done.ssExcluded[b]?.includes(guest.id))throw Error(game+': perdita condivisa non registrata');
 if(game==='Nero'){
  const other=mon('6',1,'grass');
  if(send(g,enc(other,'active',{terrainHint:'tallGrass'})).ssRound)throw Error('Nero: metodo esaurito riaperto dal compagno');
  const wet=send(h,enc(mon('7',8,'water'),'active',{terrainHint:'water'}));
  if(wet.ssRound?.methods?.join()!=='water')throw Error('Nero: metodo effettivo non rispettato');
 }
}
verifyBlack225('Nero');verifyBlack225('Nero 2');

// Disposable in-memory rooms. Exercise the same shared view and confirmation
// path that updated desktop clients use before publishing readiness.
function verifySharedTracker226(game){
 const protocol='rc12',engineHash='a'.repeat(64),baseSha='b'.repeat(64);
 const caps={sharedTracker226:1,classicSoulLinkClient:1,soulSilverTrialClient:1,soulSilverRandomClient:1,
  platinumBootClient:1,blackBootClient:1,blackTrackerClient:1,black2BootClient:1,black2TrackerClient:1};
 const r=createRelay(),h=r.execute('create',{pending:true,manualTracker:true,wildTracking:true,protocol,engineHash,
  name:'Health host',capacity:2,rules:{sharedFaint:true,onePerRoute:true,duplicates:true,typeClause:true}});
 const call=(who,op,data={})=>r.execute(op,{code:h.room.code,token:who.token,...data}).room;
 call(h,'sync',caps);
 const cfg=call(h,'configure',{config:{game,baseSha,protocol,engineHash,mode:'classic'}}).config;
 const g=r.execute('join',{code:h.room.code,name:'Health guest',protocol,engineHash,...caps});
 call(g,'sync',caps);
 for(const u of [h,g])call(u,'ready',{sha:baseSha,baseSha,crc:game==='SoulSilver'?'0041ae66':'732bc6dc',engineHash,fingerprint:cfg.fingerprint});
 const [a,b]=call(h,'start').players.map(p=>p.id);
 call(h,'tracker',{action:'enableWild',enabled:true});
 const location={id:177,zone:33,name:'Percorso 29'},mon=(id,species,type)=>({id:id.repeat(64),species,level:5,types:[type],hp:10,maxHp:12,egg:false});
 const x=mon('1',7,'water'),y=mon('2',25,'electric'),c=mon('3',7,'water');
 let frame=0;
 const send=(u,context,party=[])=>call(u,'sync',{...caps,teamLive:{version:1,game,captureFlow:1,romSha:baseSha,
  frame:++frame,sampleAge:0,party,context:{location,battle:false,records:[],...context}}}).manualTracker;
 const enc=(foe,result='active')=>({battle:result==='active',wild:result==='active',opponents:[foe],encounters:[{foe,location,result,terrainHint:'grass'}]});
 send(h,enc(x));const live=send(g,enc(y));
 if(!live?.ds||live.status!=='valid')throw Error(game+' shared tracker not available');
 if(game==='Nero 2'){
  const pending=send(h,{encounters:[{foe:x,location,result:'active',terrainHint:'grass',capturePending:true}]});
  if(pending.active[a]?.id!==x.id||pending.waitingPairs.length)throw Error('IREI pending capture lost');
 }
 send(h,{records:[{...c,kind:'caught',location,source:x.id}]},[c]);
 const held=send(h,enc(mon('4',1,'grass')),[c]);
 if(held.pending[a]?.identity!==c.id||held.pending[b]?.id!==y.id)throw Error(game+' lost pending capture');
 const done=send(g,enc({...y,hp:0},'ko')),pair=done.waitingPairs[0];
 if(!pair?.readyLost||pair.ready)throw Error(game+' missing shared loss');
 const t=call(h,'tracker',{action:'confirmWaiting',pairId:pair.id,revision:done.revision,method:'grass',result:'lost'}).manualTracker;
 if(t.pairs.length||t.lostAttempts.length!==1||!t.routes['z:177']?.grass||t.routes['z:177'].water)throw Error(game+' incorrect route ledger');
}
for(const game of ['SoulSilver','Platino','Nero','Nero 2'])verifySharedTracker226(game);

function verifyShiny229(game,capacity=2){
 let runId;
 const protocol='rc12',engineHash='a'.repeat(64),baseSha='b'.repeat(64);
 const caps={trioClient:1,runClient:1,shinyClient:1,sharedTracker226:1,classicSoulLinkClient:1,soulSilverTrialClient:1,
  platinumBootClient:1,blackBootClient:1,blackTrackerClient:1,black2BootClient:1,black2TrackerClient:1};
 const r=createRelay(),h=r.execute('create',{pending:true,manualTracker:true,wildTracking:true,protocol,engineHash,
  name:'Health host',capacity,trioClient:1,rules:{sharedFaint:true,onePerRoute:true,duplicates:true,typeClause:true}});
 const call=(who,op,data={})=>r.execute(op,{code:h.room.code,token:who.token,runId,...data}).room;
 call(h,'sync',caps);
 const cfg=call(h,'configure',{config:{game,baseSha,protocol,engineHash,mode:'classic'}}).config;
 const g=r.execute('join',{code:h.room.code,name:'Health guest',protocol,engineHash,...caps});
 call(g,'sync',caps);
 const third=capacity===3?r.execute('join',{code:h.room.code,name:'Health third',protocol,engineHash,...caps}):null;
 if(third){
  if(call(third,'sync',caps).allowSharedPrimary!==true)throw Error(game+' three-player type policy');
 }else if(h.room.allowSharedPrimary!==false||
    !call(h,'tracker',{action:'sharedPrimary',enabled:true}).allowSharedPrimary||
    !call(g,'sync',caps).allowSharedPrimary||
    call(h,'tracker',{action:'sharedPrimary',enabled:false}).allowSharedPrimary!==false)
   throw Error(game+' shared primary lobby failed');
 const crc=({'Smeraldo':'a0aec80a','Rosso Fuoco':'73a72167','SoulSilver':'0041ae66'})[game]||'732bc6dc';
 for(const u of [h,g,third].filter(Boolean))call(u,'ready',{sha:baseSha,baseSha,crc,engineHash,fingerprint:cfg.fingerprint});
 const started=call(h,'start');runId=started.runId;
 if(!runId||started.players.length!==capacity)throw Error(game+' missing run');
 const [a,b]=started.players.map(p=>p.id);
 call(h,'tracker',{action:'enableWild',enabled:true});
 const gba=['Smeraldo','Rosso Fuoco'].includes(game),location={id:177,zone:33,name:'Percorso 29'};
 const mon=(n,species,type)=>({id:n.repeat(gba?32:64),species,level:5,types:[type],primary:type,kind:'wild',zone:location,method:'grass',hp:12,maxHp:12});
 const x=mon('1',7,'water'),y=mon('2',25,'electric'),bad=mon('3',26,'electric');
 function send(u,m,caught=false){
  const identity=(u===h?'4':u===g?'5':'9').repeat(gba?16:64);
  if(gba)return call(u,'sync',{...caps,manualConnected:true,manualState:{romSha:baseSha,zone:location,team:[],active:caught?null:m,ended:caught?{...m,identity,result:'caught'}:null}});
  const context={location,battle:!caught,wild:!caught,opponents:caught?[]:[m],
   encounters:[{foe:m,location,result:caught?'caught':'active',terrainHint:'grass'}],
   records:caught?[{...m,id:identity,location,source:m.id,kind:'caught'}]:[]};
  return call(u,'sync',{...caps,teamLive:{version:1,game,captureFlow:1,romSha:baseSha,frame:1,sampleAge:0,party:[],context}});
 }
 if(!send(g,y).shinyBonus?.candidates[b])throw Error(game+' shiny button missing');
 const q=call(g,'tracker',{action:'markShiny',encounterId:y.id}).shinyBonus.current;
 if(q.owner!==b||send(h,bad).shinyBonus.current.reroll?.player!==a)throw Error(game+' shiny reroll');
 send(g,y,true);send(h,x);send(h,x,true);
 if(third){
  const z=mon('8',4,'fire');
  if(send(third,z).shinyBonus.ready||!send(third,z,true).shinyBonus.ready)throw Error(game+' third capture');
 }
 const t=call(h,'tracker',{action:'confirmShiny',pairId:q.id}).manualTracker;
 if(t.pairs.length!==1||Object.keys(t.pairs[0].members).length!==capacity||t.pairs[0].shinyOwner!==b||Object.keys(t.routes).length||t.waitingPairs.length)throw Error(game+' shiny ledger');
 const next=mon('6',1,'grass');
 if(!send(g,next).shinyBonus?.candidates[b])throw Error(game+' guest second Shiny missing');
 const loss=call(g,'tracker',{action:'markShiny',encounterId:next.id}).shinyBonus.current;
 const closed=call(g,'tracker',{action:'loseShiny',pairId:loss.id,abandon:true});
 if(closed.shinyBonus.current||Object.keys(closed.manualTracker.routes).length||closed.manualTracker.pairs.length!==1)
  throw Error(game+' guest Shiny closure failed');

}
for(const game of ['Smeraldo','Rosso Fuoco','SoulSilver','Platino','Nero','Nero 2']){verifyShiny229(game);verifyShiny229(game,3);}

const relayHash=createHash('sha256').update(readFileSync(new URL('./relay.mjs',import.meta.url))).digest('hex');
const {server}=createRelay({expandedRoomTrial,accessKey:key,recoveryKey:process.env.POKENEXUS_RECOVERY_KEY,file:path.resolve(process.env.POKENEXUS_DATA_DIR||'data','rooms.json')});
// Render must bind its assigned port on all interfaces. Keep loopback as
// the default on ordinary private systems.
const host=process.env.RENDER==='true'?'0.0.0.0':(process.env.POKENEXUS_BIND||'127.0.0.1');
if(!['127.0.0.1','0.0.0.0'].includes(host))throw Error('Invalid bind');

// Read-only readiness endpoint for verifying the live image. No room data,
// keys, or mutable API operations are exposed; /v1 retains its auth checks.
const handle=server.listeners('request')[0];
server.removeListener('request',handle);
let ready=false;
server.on('request',(req,res)=>{
 if(req.method==='GET'&&req.url==='/healthz'){
  res.writeHead(ready?200:503,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
  return res.end(JSON.stringify({service:'pokenexus-relay',release,ready,hgTracker264:ready&&expandedRoomTrial?1:0,frlg253:ready&&expandedRoomTrial?1:0,frlgTrio256:ready&&expandedRoomTrial?1:0,routeCapture233:ready?1:0,expandedTrio247:ready&&expandedRoomTrial?1:0,expandedRoomTrial:ready&&expandedRoomTrial?1:0,expandedLevelCap236:ready&&expandedRoomTrial?1:0,expandedRareCandy237:ready&&expandedRoomTrial?1:0,expandedCandyLobbyTest:ready&&expandedRoomTrial?'passed':'not enabled',expandedRandomizer235:ready&&expandedRoomTrial?1:0,expandedRandomizer234:ready&&expandedRoomTrial?1:0,monDetails:ready?1:0,monNature:ready?1:0,trio:ready?1:0,sharedPrimary:ready?1:0,shinyClause:ready?1:0,black2Pending227:ready?1:0,sharedTracker226:ready?1:0,blackTracker225:ready?1:0,blackTracker224:ready?1:0,blackTracker223:ready?1:0,dsTracker221:ready?1:0,runProtocol:ready?1:0,black2RareCandy:ready?1:0,wildRound:ready?1:0,candyLobbyTest:ready?'passed':'starting'}));
 }
 return handle(req,res);
});
server.listen(port,host,async()=>{
 try{
  // Exercise the real authenticated HTTP route on the bound instance.
  const response=await fetch('http://127.0.0.1:'+port+'/v1',{method:'POST',headers:{'Content-Type':'application/json','x-pokenexus-relay':'1','x-pokenexus-access':key},body:JSON.stringify({op:'ping',data:{}}),signal:AbortSignal.timeout(5000)});
  const pong=await response.json();
  if((expandedRoomTrial&&(pong.hgTracker264!==1||pong.expandedRoomTrial!==1||pong.frlgTrio256!==1||pong.expandedTrio247!==1||pong.expandedRandomizer234!==1||pong.expandedRandomizer235!==1||pong.expandedLevelCap236!==1||pong.expandedRareCandy237!==1))||!response.ok||pong.service!=='pokenexus-relay'||pong.protocol!=='rc12'||pong.routeCapture233!==1||pong.trio!==1||pong.shinyClause!==1||pong.sharedTracker226!==1||pong.blackTracker225!==1||pong.dsTracker221!==1||pong.runProtocol!==1||pong.black2RareCandy!==1)throw Error('Nero 2: verifica HTTP relay fallita');
  ready=true;
  console.log('PokéNexus private relay ready on '+host+':'+port+' | '+release+' | hgTracker264 wire PASS | monDetails=1 GBA/DS PASS | monNature=1 GBA/DS PASS | trio=1 six games PASS | black2RareCandy=1 | wildRound=1 | classic/randomized candy and capture self-tests PASS | Game Over + Restart Run PASS | DS tracker 22.1 + Nero/Nero 2 22.5 double skip PASS | four DS shared trackers 22.6 PASS | IREI 22.7 pending PASS | sharedPrimary 22.10 PASS | Shiny Clause 22.9 6/6 PASS | relay sha256='+relayHash);
 }catch(e){console.error('PokéNexus relay readiness failed: '+e.message);process.exit(1);}
});
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>server.close(()=>process.exit(0)));

