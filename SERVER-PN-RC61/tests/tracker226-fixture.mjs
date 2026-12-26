import {createRelay} from '../multiplayer/relay.mjs';
import {fixedRules} from '../multiplayer/manual-rules.mjs';
const engineHash='a'.repeat(64),baseSha='b'.repeat(64),protocol='rc12';
const caps={sharedTracker226:1,soulSilverCapClient:1,platinumCapClient:1,blackCapClient:1,classicSoulLinkClient:1,soulSilverTrialClient:1,soulSilverRandomClient:1,platinumBootClient:1,blackBootClient:1,blackTrackerClient:1,black2BootClient:1,black2TrackerClient:1,black2CapClient:1,black2CandyClient:1,rareCandyClient:1};
const location={id:177,zone:33,name:'Percorso 29'};
const mon=(key,species=25,type='electric')=>({id:key.repeat(64),species,level:5,egg:false,types:[type],hp:10,maxHp:12});
const x=mon('1'),y=mon('2',7,'water'),other=mon('3',1,'grass'),foe=mon('4',7,'water');
function ds(game,randomized=false,file=null,proof=false){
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
 if(proof)for(const i of [0,1])call(i,'sync',{...caps,ssRomProof:{sha:shas[i],cap:'ss-ipge10-exp-v1'},
  blackRomProof:{sha:shas[i],cap:'black-irbi-exp-v1'},black2RomProof:{sha:shas[i],cap:'black2-irei-exp-v1'}});
 const [a,b]=call(0,'start').players.map(p=>p.id);
 let view=call(0,'tracker',{action:'enableWild',enabled:true});
 function send(i,party=[],context={}){
  return view=call(i,'sync',{...caps,teamLive:{version:1,game,captureFlow:1,romSha:shas[i],frame:++clock,sampleAge:0,party,context:{location,battle:false,records:[],...context}}});
 }
 const caught=(i,m,source)=>send(i,[m],{records:[{...m,kind:'caught',location,source}]});
 const command=(i,action,data={})=>view=call(i,'tracker',{action,revision:view.manualTracker.revision,...data});
 const confirm=(result='caught',method='grass',i=0)=>command(i,'confirmWaiting',{result,pairId:view.manualTracker.waitingPairs[0].id,method});
 const peek=(i=0)=>({...view,me:[a,b][i]});
 send(0);send(1);
 return {a,b,send,caught,command,confirm,peek,call,server:r.server,auth:i=>({code,token:all[i].token})};
}
function event(foe,result='active',z=location){
 const m=result==='ko'?{...foe,hp:0}:foe;
 return {location:z,wild:result==='active',battle:result==='active',opponents:result==='active'?[m]:[],encounters:[{foe:m,location:z,result,terrainHint:'grass'}]};
}
export {caps,mon,x,y,foe,other,location,ds,event};
