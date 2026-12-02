import {validBossFlag} from '../memory/bossflags.mjs';
// A shared ordered boss plan, with each participant advancing independently.
// Advisory level cap with optional flag-based victory detection; never patches the game.
const kinds=new Set(['gym','rival','team','elite','champion','other']);
const fail=message=>{throw Object.assign(Error(message),{status:400});};
const validText=(v,max)=>typeof v==='string'&&v.trim().length>0&&v.length<=max&&!/[\x00-\x1f\x7f]/.test(v);
const int=(n,a,b)=>Number.isInteger(n)&&n>=a&&n<=b;
export const emptyBossCap=()=>({mode:'fixed',plan:[],progress:{},romHash:null});
const playerPlan=(s,player)=>s.playerBossCaps?.[player]??s.bossCap??emptyBossCap();
export function capFor(s,player){const b=playerPlan(s,player);if(b.mode==='fixed')return {mode:'fixed',cap:s.cap||0,boss:null,index:0,total:0};const index=b.progress[player]??0,boss=b.plan[index]??null;return {mode:'boss',cap:boss&&b.enforcement!=='off'?Math.max(...boss.levels):null,boss,index,total:b.plan.length};}
export function configureBossCap(r,d){const s=r.soul,b=s.bossCap??emptyBossCap();if(!Array.isArray(d.plan)||d.plan.length<1||d.plan.length>100)fail('Inserisci da 1 a 100 boss in ordine di incontro.');if(d.romHash!=null&&(!/^[a-f0-9]{64}$/.test(d.romHash)||d.romHash!==r.rom))fail('Il catalogo allenatori non corrisponde alla ROM della stanza.');if(d.auto!==undefined&&typeof d.auto!=='boolean')fail('Modalità automatica non valida.');if(d.auto===true&&(r.config.game!=='Smeraldo'||d.romHash!==r.rom||!d.romHash))fail('Rilevamento automatico solo per profilo Smeraldo associato alla ROM.');if(d.enforcement!==undefined&&!['off','soft'].includes(d.enforcement))fail('Hard Cap non disponibile: serve una patch EXP specifica.');const plan=d.plan.map(x=>{if(!x||!validText(x.id,80)||!validText(x.name,100)||!kinds.has(x.kind)||!Array.isArray(x.levels)||x.levels.length<1||x.levels.length>6||!x.levels.every(n=>int(n,1,100)))fail('Boss non valido: nome, categoria e 1–6 livelli interi da 1 a 100.');if(x.flag!=null&&!validBossFlag(x.flag))fail('Indicatore boss non valido.');return {id:x.id.trim(),name:x.name.trim(),kind:x.kind,levels:[...x.levels],...(x.flag!=null?{flag:x.flag}:{})};});if(new Set(plan.map(x=>x.id)).size!==plan.length)fail('Identificativi boss duplicati.');const flags=plan.map(x=>x.flag).filter(Boolean);if(new Set(flags).size!==flags.length)fail('Indicatori vittoria duplicati.');const prefix=b.mode==='boss'?Math.max(0,...Object.values(b.progress)):0;for(let i=0;i<prefix;i++)if(JSON.stringify(plan[i])!==JSON.stringify(b.plan[i]))fail('Non puoi modificare i boss già superati.');s.bossCap={mode:'boss',plan,progress:b.mode==='boss'?{...b.progress}:{},romHash:d.romHash??null,auto:d.auto===true,enforcement:d.enforcement??'soft'};}
export function advanceBoss(r,p,d){const s=r.soul,b=playerPlan(s,p.id),cur=capFor(s,p.id);if(b?.mode!=='boss'||!cur.boss)fail('Nessun prossimo boss configurato.');if(d.index!==cur.index||d.bossId!==cur.boss.id)fail('Boss già confermato o non corrispondente al prossimo.');b.progress[p.id]=cur.index+1;return cur.boss.name;}

// Two distinct, fresh, out-of-battle frames with the current boss flag set.
// Never infer a victory from HP or the disappearance of a battle. No game writes.
export function observeBossVictory(r,p,s,prior,at){
 const b=playerPlan(r.soul,p.id),romHash=r.config.seedMode==='independent'?p.ready?.sha:r.rom,cur=capFor(r.soul,p.id),flag=cur.boss?.flag;
 if(!s||s.battle||r.config.game!=='Smeraldo'||b?.auto!==true||b.romHash!==romHash||!flag||!s.bossFlags?.includes(flag))return {sample:null};
 const identity=JSON.stringify([romHash,cur.index,cur.boss.id,flag,s.crc]);
 if(prior?.identity===identity&&s.frame===prior.frame&&at-prior.at<3000)return {sample:prior};
 if(prior?.identity===identity&&s.frame>prior.frame&&at-prior.at<3000){return {sample:null,name:advanceBoss(r,p,{index:cur.index,bossId:cur.boss.id})};}
 return {sample:{identity,frame:s.frame,at}};
}
