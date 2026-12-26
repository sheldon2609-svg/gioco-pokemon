import {createRelay} from '../multiplayer/relay.mjs';
import {fixedRules} from '../multiplayer/manual-rules.mjs';
const engineHash='a'.repeat(64),baseSha='b'.repeat(64),protocol='rc12';
const flags={shinyClient:1,sharedTracker226:1,runClient:1,soulSilverCapClient:1,platinumCapClient:1,blackCapClient:1,classicSoulLinkClient:1,soulSilverTrialClient:1,soulSilverRandomClient:1,platinumBootClient:1,blackBootClient:1,blackTrackerClient:1,black2BootClient:1,black2TrackerClient:1,black2CapClient:1,black2CandyClient:1,rareCandyClient:1};
const games=['Smeraldo','Rosso Fuoco','SoulSilver','Platino','Nero','Nero 2'];
function open(game,zx=false,file=null){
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
 const start=call(0,'start');runId=start.runId;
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
export {open,games};
