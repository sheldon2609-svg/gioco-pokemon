import {createRelay} from '../multiplayer/relay.mjs';
import {fixedRules} from '../multiplayer/manual-rules.mjs';
const engineHash='a'.repeat(64),baseSha='b'.repeat(64),protocol='rc12';
const flags={trioClient:1,fireRedManualCapClient:1,fireRedRareCandyClient:1,platinumCandyClient:1,soulSilverCandyClient:1,blackCandyClient:1,shinyClient:1,sharedTracker226:1,runClient:1,soulSilverCapClient:1,platinumCapClient:1,blackCapClient:1,classicSoulLinkClient:1,soulSilverTrialClient:1,soulSilverRandomClient:1,platinumBootClient:1,blackBootClient:1,blackTrackerClient:1,black2BootClient:1,black2TrackerClient:1,black2CapClient:1,black2CandyClient:1,rareCandyClient:1};
const games=['Smeraldo','Rosso Fuoco','SoulSilver','Platino','Nero','Nero 2'];
function open(game,zx=false,file=null,capacity=3,features=false){
 let clock=1000,runId,epoch;
 const gba=games.indexOf(game)<2;
 let r=createRelay({file,now:()=>clock});const h=r.execute('create',{pending:true,manualTracker:true,wildTracking:true,protocol,engineHash,name:'A',capacity,trioClient:1,rules:fixedRules()});
 const all=[h],code=h.room.code,shas=zx?['c','d','e'].slice(0,capacity).map(x=>x.repeat(64)):Array(capacity).fill(baseSha);
 const auth=i=>({code,token:all[i].token,runId});
 const call=(i,op,data={})=>r.execute(op,{...auth(i),epoch,...data}).room;
 const sync=(i,d={})=>call(i,'sync',{...flags,restoreEpoch:epoch,...d});
 sync(0);
 const c=call(0,'configure',{config:{game,baseSha,protocol,engineHash,...(zx?{engine:'zx',seedMode:'independent',presetName:'test.rnqs',preset:'YQ==',extras:{}}:{mode:'classic'})}}).config;
 for(let i=1;i<capacity;i++){
  all.push(r.execute('join',{code,name:'ABC'[i],protocol,engineHash,...flags}));sync(i);
 }
 const seeds=[];

 for(let i=0;i<capacity;i++){
  const d=zx?call(i,'reseed',{engineHash}):null;
  if(zx)seeds.push(d.playerSeed);
  call(i,'ready',{ssCapProfile:'ss-ipge10-exp-v1',ssCandyProfile:'ss-ipge10-candy-v1',sha:shas[i],baseSha,crc:zx?null:({'Smeraldo':'a0aec80a','Rosso Fuoco':'73a72167','SoulSilver':'0041ae66'}[game]||'732bc6dc'),engineHash,fingerprint:c.fingerprint,...(d?{seed:d.playerSeed,generationId:d.generationId,presetHash:d.config.presetHash}:{})});
 }
 for(let i=0;i<capacity;i++)sync(i,{
  blackRomProof:{sha:shas[i],cap:'black-irbi-exp-v1',candy:'black-irbi-candy-v1'},
  black2RomProof:{sha:shas[i],cap:'black2-irei-exp-v1',candy:'black2-irei-candy-v1'}
 });
 if(features){
  call(0,'tracker',{action:'levelCap',enabled:true,revision:0,limit:12});
  call(0,'tracker',{action:'rareCandy',enabled:true});
 }
 const start=call(0,'start');runId=start.runId;
 const ids=start.players.map(p=>p.id),zone={id:177,zone:33,name:'Percorso 29'};
 const mon=(n,species=25,type='electric',z=zone)=>({id:n.toString(16).padStart(gba?32:64,'0'),species,primary:type,level:5,kind:'wild',types:[type],zone:z,method:'grass',hp:12,maxHp:12,egg:false});
 function emit(i,m,result='active',options={}){
  const active=result==='active',caught=result==='caught',identity=m&&('f'+m.id.slice(1)).slice(gba?-16:-64);
  if(gba)return sync(i,{manualConnected:true,manualState:{romSha:shas[i],zone:m?.zone||zone,active:active?m:null,ended:!active&&m?{...m,identity,result}:null,team:[],...options}});
  const location=m?.zone||zone;
  const context={location,wild:active&&!!m,battle:active&&!!m,opponents:active&&m?[m]:[],encounters:m?[{foe:m,location,terrainHint:m.method||'grass',result}]:[],records:caught?[{...m,id:identity,source:m.id,location,kind:'caught',terrainHint:m.method||'grass'}]:[],...options};
  return sync(i,{teamLive:{version:1,game,captureFlow:1,romSha:shas[i],frame:++clock,sampleAge:0,party:[],context}});
 }
 const cmd=(i,action,data={})=>call(i,'tracker',{action,...data});
 const enable=()=>cmd(0,'enableWild',{enabled:true});
 return {r,flags,start,seeds,reload:()=>{r=createRelay({file,now:()=>clock})},auth,ids,zone,call,sync,mon,emit,enable,cmd,gba,shas,tick:n=>clock+=n,restore:id=>{epoch=id}};
}
export {open,games,flags,engineHash,baseSha,protocol};

export function fullTeam(game,zx=false,size=3){
 const f=open(game,zx,null,size,true),players=f.ids.map((_,i)=>i);
 const types=['fire','water','grass','ice','rock','ground','ghost','electric'];
 const party=players.map(()=>[]);
 let v=f.enable(),frame=10000;
 for(let j=0;j<6;j++){
  const z={...f.zone,id:177+j,name:'Percorso '+(29+j)};
  const mons=players.map(i=>f.mon(1+j*3+i,1+j*3+i,types[j+i],z));
  for(const i of players)f.emit(i,mons[i]);
  for(const i of [...players].reverse())v=f.emit(i,mons[i],'caught');
  const q=v.manualTracker.waitingPairs[0];
  v=f.cmd(0,'confirmWaiting',{revision:v.manualTracker.revision,pairId:q.id,method:'grass'});
  for(const i of players){
   const identity=q.members[f.ids[i]].identity;
   party[i].push({...mons[i],id:identity,identity,secondary:'dragon',types:[mons[i].primary,'dragon'],hp:137,maxHp:205,level:j?10:12});
  }
 }
 function update(i,team=party[i]){
  return f.sync(i,f.gba?{manualConnected:true,manualState:{romSha:f.shas[i],zone:f.zone,team}}:
   {teamLive:{version:1,game,captureFlow:1,romSha:f.shas[i],frame:++frame,sampleAge:0,party:team,context:{location:f.zone,battle:false,wild:false,encounters:[],records:[]}}});
 }
 for(const i of players)v=update(i);
 return {f,party,update,room:v};
}
