import {HG_PROFILE,HG_SHA,isHgRoom,hgRequested,hgRandomRoom,hgRandomConfig} from './hg-room.mjs';
import {enterRouteMode,armRoute,moved} from './route-capture.mjs';
import {PROFILE as EXPANDED_PROFILE,expandedConfig,decodeRoomOptions,isExpandedRoom} from './expanded-room-profile.mjs';
import {commandShiny,shinyView,clearShinyCursor} from './shiny-bonus.mjs';
import {armRun,acceptWipe,runCommand,runView} from './run-end.mjs';
import {observeRound,roundCommand,roundView} from './wild-round.mjs';
import {liveDsCapReady,levelCapView,setLevelCap} from './manual-level-cap.mjs';
import {dsModel,dsView,dsCommand} from './ds-tracker-view.mjs';
import {fixedRules} from './manual-rules.mjs';
import {createDebugLab} from './debug-lab.mjs';
import {manualView,observeManual,observeManualState,manualCommand} from './manual-tracker.mjs';
import {recoveryCodec,MAX_CAPSULE} from './recovery-capsule.mjs';
import {formFields} from './manual-team.mjs';
import {cleanPartnerTeam,GEN5_GAMES,PARTNER_LIVE_TTL} from './partner-live.mjs';
import {writeRooms} from './room-store.mjs';
import {restoreCommand,restoreView,restoreLocked} from './restore.mjs';
import {checkpointView,checkpointTick,checkpointCommand} from './checkpoints.mjs';
import {validateBossFlags} from '../memory/bossflags.mjs';
import {observeBossVictory} from './bosscap.mjs';
import {newSoul,observeSoul,observeWild,observeEmeraldCaptures,soulCommand,soulView} from './soul.mjs';
import http from 'node:http';
import {ROOM_PROTOCOL,presetDigest} from '../universal/room-policy.mjs';
import {randomBytes,createHash,timingSafeEqual} from 'node:crypto';
import fs from 'node:fs';
export const PORT=18768;
const hex=n=>randomBytes(n).toString('hex');
const newSeed=()=>randomBytes(8).readBigInt64BE().toString();
const independent=r=>r.config.seedMode==='independent';
const classic=r=>r.config.mode==='classic';
const classicCRC=game=>game==='Smeraldo'?'a0aec80a':game==='Rosso Fuoco'?'73a72167':game==='SoulSilver'?'0041ae66':null;
const black2Boot=r=>r.config.game==='Nero 2'&&r.config.black2Boot===true;
const blackBoot=r=>r.config.game==='Nero'&&r.config.blackBoot===true;
const ptBoot=r=>r.config.game==='Platino'&&r.config.platinumBoot===true;
const ssTrial=r=>r.config.game==='SoulSilver'&&r.config.trial===true;
const blackLike=r=>blackBoot(r)||black2Boot(r);
const gen5TrackerGame=game=>game==='Nero'||game==='Nero 2';
const hgTracker=r=>isHgRoom(r)&&r.hgTracker264===true;
const dsTracker=r=>ssTrial(r)||ptBoot(r)||blackLike(r)||hgTracker(r);
const maxDsSpecies=(game,hg=false)=>hg?1025:gen5TrackerGame(game)?649:493;
const ssRandom=r=>ssTrial(r)&&independent(r);
const classicCrcMatches=(game,crc)=>(['Platino','Nero','Nero 2'].includes(game)?typeof crc==='string'&&/^[a-f0-9]{8}$/.test(crc):crc===classicCRC(game))||(game==='SoulSilver'&&['498a4874','968cde08'].includes(crc));
const ssCapId='ss-ipge10-exp-v1',ssCandyId='ss-ipge10-candy-v1';
const ssCandyLobbyReady=(r,now)=>ssCapLobbyReady(r,now)&&r.players.every(p=>p.soulSilverCandyClient===1&&p.ready?.ssCandyProfile===ssCandyId&&p.rareCandyClient===true);
const ssCapLobbyReady=(r,now)=>r.players.length===r.capacity&&r.players.every(p=>p.soulSilverCapClient===1&&p.ready?.ssCapProfile===ssCapId&&p.last!==null&&now-p.last<8000);
function setSsCap(r,p,d,now){if(p.id!==r.host)fail('Solo l’host può modificare il Level Cap',403);if(r.pendingConfig||r.checkpoints?.pending||restoreLocked(r))fail('Attendi la conclusione della configurazione o del checkpoint',409);const old=levelCapView(r);if(d.revision!==old.revision)fail('Level Cap aggiornato: attendi la sincronizzazione e riprova');if(typeof d.enabled!=='boolean'||(d.enabled?!int(d.limit,1,100):d.limit!==null))fail('Inserisci un livello intero da 1 a 100',400);if(r.started&&d.enabled!==old.enabled&&!(d.enabled&&liveDsCapReady(r,now)))fail('SoulSilver: attiva il Level Cap nella lobby prima del primo avvio',409);if(r.started&&d.enabled&&!ssCapLobbyReady(r,now))fail('Level Cap: verifica la compatibilità delle ROM dei giocatori',409);if(old.enabled===d.enabled&&old.limit===d.limit)return;(r.soul??={}).manualLevelCap={enabled:d.enabled,limit:d.limit,revision:old.revision+1};}
const strict=r=>r.config.protocol===ROOM_PROTOCOL;
const checked=(r,p)=>!!p.ready&&p.ready.baseSha===r.baseRom&&p.ready.fingerprint===r.config.fingerprint&&p.ready.engineHash===r.config.engineHash&&(classic(r)?p.ready.sha===r.baseRom&&(isHgRoom(r)?p.ready.crc===null&&p.ready.sha===HG_SHA:classicCrcMatches(r.config.game,p.ready.crc)):p.ready.presetHash===r.config.presetHash&&p.ready.seed===p.seed&&p.ready.generationId===p.generationId);
function assignSeed(r,p){let seed;do{seed=newSeed();}while(r.players.some(x=>x.seed===seed));p.seed=seed;}
const hash=s=>createHash('sha256').update(s).digest('hex');
const int=(n,a,b)=>Number.isInteger(n)&&n>=a&&n<=b;
const str=(s,max)=>typeof s==='string'&&s.trim().length>0&&s.length<=max&&!/[\x00-\x1f\x7f]/.test(s);
const digest=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
const crc=s=>typeof s==='string'&&/^[a-f0-9]{8}$/.test(s);
const fail=(s,status=400)=>{throw Object.assign(Error(s),{status});};
// SoulSilver telemetry is isolated from GBA rules and cannot issue emulator writes.
const ssTypes=new Set('normal fighting flying poison ground rock bug ghost steel fire water grass electric psychic ice dragon dark'.split(' '));
function ssTypeList(x,hg=false){return Array.isArray(x)&&x.length<=2&&x.every(t=>ssTypes.has(t)||hg&&t==='fairy')?[...new Set(x)]:[];}
function ssLocation(x,game){return x&&(gen5TrackerGame(game)?int(x.id,1,255)&&int(x.zone,0,65535):game==='Platino'?int(x.id,3,595)&&int(x.zone,3,595):int(x.id,126,235)&&int(x.zone,0,539))&&str(x.name,100)?{id:x.id,zone:x.zone,name:x.name}:null;}
function ssDetails(team,raw,hg=false){
 const c=raw.context;if(!c||typeof c!=='object')return;
 const basic=m=>m&&int(m.species,1,maxDsSpecies(raw.game,hg))?{species:m.species,types:ssTypeList(m.types,hg),...(hg&&int(m.form,0,31)?{form:m.form}:{}),...(hg?formFields(m):{})}:null;
 const starters=Array.isArray(c.starters)&&(gen5TrackerGame(raw.game)?team.party.length===0&&c.starters.length===1:c.starters.length===3||raw.game==='Platino'&&team.party.length===0&&c.starters.length===1)?c.starters.map(basic).filter(Boolean):[];
 const cleanFoe=m=>{const b=basic(m);return b&&digest(m.id)&&int(m.level,1,100)&&int(m.maxHp,1,714)&&int(m.hp,0,m.maxHp)?{...b,id:m.id,level:m.level,hp:m.hp,maxHp:m.maxHp}:null;};
 const foes=Array.isArray(c.opponents)&&c.opponents.length<=(gen5TrackerGame(raw.game)?3:2)?c.opponents.map(cleanFoe).filter(Boolean):[];
 const encounters=Array.isArray(c.encounters)&&c.encounters.length<=4?c.encounters.map(e=>{
  const foe=cleanFoe(e?.foe),location=ssLocation(e?.location,raw.game);
  const nero=raw.game==='Nero',alternates=nero&&Array.isArray(e?.alternates)&&e.alternates.length>=2&&e.alternates.length<=3?e.alternates.map(cleanFoe):null;
  const validAlternates=alternates&&alternates.every(Boolean)&&new Set(alternates.map(m=>m.id)).size===alternates.length&&alternates.some(m=>m.id===foe?.id);
  return foe&&location&&(['active','caught','ko','fled'].includes(e.result)||nero&&e.result==='lost')&&
   (e.result!=='ko'||foe.hp===0)?{foe,location,result:e.result,...(validAlternates?{alternates}:{}),...(gen5TrackerGame(raw.game)&&(e.doubleBattle===true||validAlternates)?{doubleBattle:true}:{}),...(gen5TrackerGame(raw.game)&&e.capturePending===true&&e.result==='active'?{capturePending:true}:{}),...((['grass','water','static'].includes(e.terrainHint)||gen5TrackerGame(raw.game)&&e.terrainHint==='tallGrass')?{terrainHint:e.terrainHint}:{})}:null;
 }).filter(Boolean):null;
 const records=Array.isArray(c.records)&&c.records.length<=32?c.records.map(m=>{const b=basic(m);return b&&digest(m.id)&&['starter','caught','egg','hatched','obtained'].includes(m.kind)?{...b,id:m.id,kind:m.kind,...(digest(m.source)?{source:m.source}:{}),...(gen5TrackerGame(raw.game)&&m.kind==='caught'&&m.doubleBattle===true?{doubleBattle:true}:{}),location:ssLocation(m.location,raw.game),...((['grass','water','static'].includes(m.terrainHint)||gen5TrackerGame(raw.game)&&m.terrainHint==='tallGrass')?{terrainHint:m.terrainHint}:{})}:null;}).filter(Boolean):[];
 team.party=team.party.map((m,i)=>({...m,types:ssTypeList(raw.party[i]?.types,hg),...(gen5TrackerGame(raw.game)?{faintConfirmed:raw.party[i]?.faintConfirmed===true}:{})}));
 const preview=basic(c.starterPreview);
 team.context={...(encounters?{encounters}:{}),...(gen5TrackerGame(raw.game)||raw.game==='Platino'||c.wild===true?{wild:c.battle===true&&c.wild===true}:{}),...(preview&&starters.some(m=>m.species===preview.species)?{starterPreview:preview}:{}),location:ssLocation(c.location,raw.game),...(gen5TrackerGame(raw.game)&&c.battle===true&&c.wild===true&&(c.doubleBattle===true||foes.length>1)?{doubleBattle:true}:{}),battle:typeof c.battle==='boolean'?c.battle:null,starters:!gen5TrackerGame(raw.game)&&starters.length===3&&new Set(starters.map(m=>m.species)).size===3?starters:[],opponents:c.battle===true?foes:[],records};
}
// Preserve established sessions from older clients, but new sessions begin with captures off.
const ssWildEnabled=r=>r.soul.routeCapture?true:r.soul.ssWildEnabled??(r.soul.ssPairs??[]).some(q=>['grass','tallGrass','water','static'].includes(q.method));
function ssEnableWild(r,p,d,now){if(p.id!==r.host)fail('Solo l’host può attivare gli incontri selvatici',403);if(!r.started||restoreLocked(r)||r.checkpoints?.pending||r.players.length!==r.capacity||r.players.some(x=>x.last===null||now-x.last>=8000))fail('Servono tutti i giocatori online, senza checkpoint in corso',409);if(d.enabled!==true)fail('Gli incontri selvatici non possono essere disattivati durante la partita',409);if(ssWildEnabled(r))return;for(const list of Object.values(r.soul.ssRecords??{}))for(const m of list)if(m.kind==='caught')m.beforeWild=true;r.soul.ssWildEnabled=true;}
function ssRecord(r,p,team,now){if(!team?.context)return false;if(!team.context.records.length)return observeRound(r,p,team,[],ssWildEnabled(r),now);const list=(r.soul.ssRecords??={})[p.id]??=[];let changed=false;const added=[];for(const m of team.context.records){const old=list.find(v=>v.id===m.id);if(old){if(old.kind==='egg'&&m.kind==='hatched'){Object.assign(old,m);changed=true;}else if((p.sharedTracker226||r.config.game==='Nero'||r.config.game==='Nero 2'&&m.doubleBattle)&&old.kind==='obtained'&&m.kind==='caught'&&m.source&&old.species===m.species&&!old.excluded&&!(r.soul.ssPairs||[]).some(q=>q.members[p.id]?.id===m.id)){Object.assign(old,m,!ssWildEnabled(r)?{beforeWild:true}:{});added.push(old);changed=true;}continue;}if(list.length>=256)continue;if(m.kind==='starter'&&list.some(v=>v.kind==='starter'))continue;
  list.push(m.kind==='caught'&&!ssWildEnabled(r)?{...m,beforeWild:true}:m);added.push(list.at(-1));changed=true;}
  if(observeRound(r,p,team,added,ssWildEnabled(r),now))changed=true;
  return changed;}
function ssPairReason(r,members){const mons=Object.values(members),pairs=r.soul.ssPairs??[],used=new Set([...(r.soul.ssSpecies||[]),...pairs.flatMap(q=>Object.values(q.members).map(m=>m.species))]);if(mons.some(m=>!m.types?.length))return 'Tipi della ROM non verificati';if(mons.some(m=>used.has(m.species))||new Set(mons.map(m=>m.species)).size!==mons.length)return 'Specie duplicata';if(new Set(mons.map(m=>m.types[0])).size!==mons.length)return 'Stesso tipo primario';return null;}
// A healed Pokémon is still lost in SoulLink. Only validated owned party samples
// may add an identity; neither healing nor absence removes it.
function ssRememberFaints(r,p,team){
 if(r.config.rules.sharedFaint===false||!team)return false;
 let changed=false;
 for(const m of team.party??[]){
  if(m.egg||m.hp!==0||!int(m.maxHp,1,714)||!digest(m.id)||blackLike(r)&&m.faintConfirmed!==true)continue;
  const ledger=(r.soul.ssFainted??={})[p.id]??={};
  if(!Object.hasOwn(ledger,m.id)&&Object.keys(ledger).length<2048){ledger[m.id]=true;changed=true;}
 }
 return changed;
}
function ssPairFaints(r,q){
 const fainted={...(q.fainted??{})};
 for(const [id,m] of Object.entries(q.members??{}))if(r.soul.ssFainted?.[id]?.[m.id]===true)fainted[id]=true;
 return fainted;
}
function ssAutoStarter(r,now){if(r.players.length!==r.capacity||blackLike(r)&&!r.started||(r.soul.ssPairs??[]).some(q=>q.method==='starter'))return false;const members=Object.fromEntries(r.players.map(p=>[p.id,(r.soul.ssRecords?.[p.id]??[]).find(m=>m.kind==='starter')]));if(Object.values(members).some(m=>!m)||ssPairReason(r,members))return false;(r.soul.ssPairs??=[]).push({id:hex(12),members:structuredClone(members),method:'starter',location:null,at:now});return true;}
function ssLink(r,p,d,now,confirmed=false){if(d.method==='tallGrass'&&!blackLike(r))fail('Metodo non disponibile in questo gioco',409);if(r.soul.ssFlow&&!confirmed&&['grass','tallGrass','water','static'].includes(d.method))fail('Usa il tentativo attivo nel tracker aggiornato',409);if(p.id!==r.host||!r.started||restoreLocked(r)||r.players.length!==r.capacity||r.players.some(x=>x.last===null||now-x.last>=8000))fail('Serve l’host con entrambi i giocatori online',409);const pairs=r.soul.ssPairs??=[];if(pairs.length>=256)fail('Registro pieno',409);const method=d.method;if(!['grass','tallGrass','water','static','gift','egg'].includes(method))fail('Scegli un metodo valido',409);if(['grass','tallGrass','water','static'].includes(method)&&!ssWildEnabled(r))fail('Attiva prima gli incontri selvatici',409);const members={};for(const x of r.players){const m=(r.soul.ssRecords?.[x.id]??[]).find(y=>y.id===d.members?.[x.id]);if(!m||m.excluded||r.soul.ssExcluded?.[x.id]?.includes(m.id)||m.beforeWild===true||pairs.some(q=>q.members[x.id]?.id===m.id))fail('Incontro non confermato, precedente all’attivazione o già collegato',409);if(['grass','tallGrass','water','static'].includes(method)&&m.kind!=='caught'||method==='gift'&&m.kind!=='obtained'||method==='egg'&&m.kind!=='hatched')fail('Categoria di incontro non compatibile',409);members[x.id]=m;}
 const reason=ssPairReason(r,members);
 if(reason&&!(r.soul.ssAuto&&['gift','egg'].includes(method)&&reason!=='Tipi della ROM non verificati'))fail(reason,409);
 const mons=Object.values(members),location=mons[0].location;if(['grass','tallGrass','water','static'].includes(method)&&(!location||mons.some(m=>m.location?.id!==location.id)))fail('I due incontri devono appartenere alla stessa zona',409);if((['grass','tallGrass','water'].includes(method)||blackLike(r)&&method==='static')&&pairs.some(q=>(q.method===method||!blackLike(r)&&method==='grass'&&q.method==='tallGrass')&&q.location?.id===location.id))fail('Metodo già utilizzato in questa zona',409);pairs.push({id:hex(12),members:structuredClone(members),method,location,at:now});}
// FIX20D.1: FireRed has its own display-only policy until its native EXP hook is verified.
// A recent sync from the new client is required, never a claim of native patch readiness.
const fireRedCapReady=(r,now)=>r.players.length===r.capacity&&r.players.every(p=>p.fireRedManualCapClient===1&&Number.isFinite(p.fireRedManualCapAt)&&now-p.fireRedManualCapAt<8000&&p.last!==null&&now-p.last<8000);
function setFireRedManualCap(r,p,d,now){
 if(p.id!==r.host)fail('Solo l’host può modificare il Level Cap',403);
 if(!r.fixedRules||r.pendingConfig)fail('Configura prima Rosso Fuoco nella lobby SoulLink',409);
 if(p.fireRedManualCapClient!==1||now-p.fireRedManualCapAt>=8000)fail('Rosso Fuoco: aggiorna il client al FIX 20D.1',409);
 if(r.checkpoints?.pending||restoreLocked(r))fail('Attendi la conclusione del checkpoint o del ripristino',409);
 const old=levelCapView(r);
 if(d.revision!==old.revision)fail('Level Cap aggiornato: attendi la sincronizzazione e riprova',409);
 if(typeof d.enabled!=='boolean'||(d.enabled?!int(d.limit,1,100):d.limit!==null))fail('Inserisci un livello intero da 1 a 100',400);
 if(r.started&&d.enabled!==old.enabled){if(!d.enabled)fail('Il Level Cap può essere disattivato soltanto prima della partita',409);if(!fireRedCapReady(r,now))fail('Entrambi devono usare il FIX 20D.1 prima di attivare il limite manuale',409);}
 if(old.enabled===d.enabled&&old.limit===d.limit)return;
 (r.soul??={}).manualLevelCap={enabled:d.enabled,limit:d.limit,revision:old.revision+1};
}
const types=new Set(['ko-observed','species-changed','pc-withdraw','pc-deposit','egg-hatched','acquisition-observed','capture-probable','capture-unresolved']);
const games=new Set(['Rosso','Blu','Giallo','Oro','Argento','Cristallo','Rubino','Zaffiro','Smeraldo','Rosso Fuoco','Verde Foglia','Diamante','Perla','Platino','HeartGold','SoulSilver','Nero','Bianco','Nero 2','Bianco 2','Smeraldo Expansion']);
const same=(a,b)=>typeof a==='string'&&typeof b==='string'&&a.length===b.length&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
// Only the terrain quota is mandatory in the RC36 lobby. Legacy rooms keep their policy.
function lobbyRules(r){
 if(!r||!['sharedFaint','duplicates','typeClause','sharedReroll'].every(k=>typeof r[k]==='boolean'))fail('Regole non valide');
 return {sharedFaint:r.sharedFaint,duplicates:r.duplicates,typeClause:r.typeClause,sharedReroll:r.sharedReroll,onePerRoute:true,captureByTerrain:true,autoReroll:false};
}
function config(x,editableRules=false){
 if(!x||!games.has(x.game)||!str(x.seed,128)||!['zx','nexus','expansion'].includes(x.engine)||!str(x.presetName,120)||typeof x.preset!=='string'||x.preset.length>48000||!/^[A-Za-z0-9+/]+={0,2}$/.test(x.preset))fail('Configurazione o preset non valido');
 const bytes=Buffer.from(x.preset,'base64');if(!bytes.length||bytes.toString('base64')!==x.preset)fail('Preset non valido');
 if(x.engine!=='zx'){let parsed;try{parsed=JSON.parse(bytes.toString('utf8'));}catch{fail('Preset JSON non valido');}if(!parsed||typeof parsed!=='object'||Array.isArray(parsed)||parsed.seed!==undefined&&parsed.seed!==x.seed.trim())fail('Il seed nel preset non coincide');}
 if(x.engine==='zx'&&!x.presetName.toLowerCase().endsWith('.rnqs')||x.engine!=='zx'&&!x.presetName.toLowerCase().endsWith('.json'))fail('Estensione preset incompatibile');
 if((x.game==='Smeraldo Expansion')!==(x.engine==='expansion')||x.engine==='nexus'&&x.game!=='Smeraldo')fail('Motore non compatibile con il gioco');
 const r=x.rules;if(!r||!['sharedFaint','onePerRoute','duplicates','typeClause'].every(k=>typeof r[k]==='boolean'))fail('Regole non valide');
 if(r.captureByTerrain!==undefined&&typeof r.captureByTerrain!=='boolean')fail('Regola terreno non valida');
 if(r.autoReroll!==undefined&&typeof r.autoReroll!=='boolean')fail('Regola rilevamento automatico non valida');
 if(r.sharedReroll!==undefined&&typeof r.sharedReroll!=='boolean')fail('Regola reroll non valida');
 const distinct=x.seedMode==='independent';
 const locked=x.protocol===ROOM_PROTOCOL;if(x.protocol!==undefined&&!locked)fail('Versione della stanza incompatibile');if(locked&&(!distinct||x.engine!=='zx'||!digest(x.baseSha)||!digest(x.engineHash)))fail('Configurazione coordinata non valida');
 if(distinct&&x.engine!=='zx')fail('Generazione indipendente disponibile per ZX');
 const extras=x.extras??{};if(distinct&&(!extras||typeof extras!=='object'||Array.isArray(extras)||Object.entries(extras).some(([k,v])=>!['groundItems','hiddenItems','groundTMs','npcItems','npcTMs'].includes(k)||typeof v!=='boolean')))fail('Opzioni aggiuntive non valide');
 const clean={...(locked?{protocol:ROOM_PROTOCOL,baseSha:x.baseSha,engineHash:x.engineHash,presetHash:presetDigest(x.preset)}:{}),...(distinct?{seedMode:'independent',extras}:{}),game:x.game,seed:x.seed.trim(),engine:x.engine,presetName:x.presetName,preset:x.preset,rules:{sharedFaint:r.sharedFaint,onePerRoute:r.onePerRoute,duplicates:r.duplicates,typeClause:r.typeClause,...(r.sharedReroll!==undefined?{sharedReroll:r.sharedReroll&&r.duplicates}:{}),...(r.autoReroll!==undefined?{autoReroll:r.autoReroll===true&&r.sharedReroll===true&&r.duplicates&&r.onePerRoute&&x.game==='Smeraldo'}:{})}};
 if(distinct){clean.rules.duplicates=true;clean.rules.sharedReroll=true;clean.rules.autoReroll=r.autoReroll===true&&r.onePerRoute&&x.game==='Smeraldo';}
 if(r.captureByTerrain===true){clean.rules.captureByTerrain=true;clean.rules.onePerRoute=true;clean.rules.autoReroll=false;if(editableRules)Object.assign(clean.rules,lobbyRules(r));}
 return {...clean,fingerprint:hash(JSON.stringify({...clean,presetName:undefined}))};
}
function snapshot(s){
 if(s===null)return null;
 if(!s||!crc(s.crc)||!int(s.frame,0,0xffffffff)||typeof s.battle!=='boolean'||!Array.isArray(s.party)||s.party.length>6)fail('Telemetria non valida');
 const party=s.party.map(m=>{if(!m||!digest(m.id)||!int(m.species,1,411)||!int(m.level,1,100)||!int(m.maxHp,1,65535)||!int(m.hp,0,m.maxHp)||typeof m.egg!=='boolean')fail('Squadra non valida');return {id:m.id,species:m.species,level:m.level,hp:m.hp,maxHp:m.maxHp,egg:m.egg};});
 if(new Set(party.map(m=>m.id)).size!==party.length)fail('Identità duplicate');
 let map=null;if(s.map!==null){const m=s.map;if(!m||!int(m.group,0,127)||!int(m.num,0,127)||!int(m.x,-32768,32767)||!int(m.y,-32768,32767)||!(m.direction===null||int(m.direction,1,4))||!(m.moving===null||typeof m.moving==='boolean'))fail('Coordinate non valide');map={group:m.group,num:m.num,x:m.x,y:m.y,direction:m.direction,moving:m.moving};}
 let wild=null;if(s.wild!=null){const w=s.wild;if(!s.battle||!map||!digest(w.id)||!int(w.section,0,254)||!int(w.species,1,411))fail('Incontro selvatico non valido');wild={id:w.id,section:w.section,species:w.species};}
 return {crc:s.crc,frame:s.frame,battle:s.battle,map,party,...(Object.hasOwn(s,'wild')?{wild}:{}),...(s.bossFlags!=null?{bossFlags:validateBossFlags(s.bossFlags)}:{})};
}
function event(e){if(!e||!types.has(e.type)||!digest(e.key)||!int(e.frame,0,0xffffffff)||e.id!=null&&!digest(e.id)||e.species!=null&&!int(e.species,1,411)||e.metLocation!=null&&!int(e.metLocation,0,255)||e.previous!=null&&!int(e.previous,1,411))fail('Evento non valido');return {key:e.key,type:e.type,frame:e.frame,id:e.id??null,species:e.species??null,metLocation:e.metLocation??null,previous:e.previous??null};}
export function createRelay({file=null,now=Date.now,maxRooms=64,accessKey=null,recoveryKey=null,expandedRoomTrial=false}={}){
 if(accessKey!==null&&!/^[a-f0-9]{64}$/i.test(accessKey))throw Error("Chiave relay non valida");
 const debugLab=createDebugLab({now});
 const recovery=recoveryCodec(recoveryKey,accessKey);const recoveryCache=new Map();
 const bossSamples=new Map(),liveTeams=new Map();const rooms=new Map();if(file&&fs.existsSync(file)){const loaded=JSON.parse(fs.readFileSync(file,'utf8'));if(loaded.version!==1||!Array.isArray(loaded.rooms))throw Error('Archivio multiplayer incompatibile');for(const r of loaded.rooms){for(const p of r.players){p.last=null;p.snapshot=null;p.capStatus=null;p.checkpointReady=false;p.restoreReady=null;p.resumeLobby=false;}if(r.checkpoints){r.checkpoints.pending=null;if(r.recoveryRequired&&r.checkpoints.restore){const t=r.checkpoints.restore;r.checkpoints.restore={id:hex(16),checkpoint:t.checkpoint,phase:'prepare',prepared:{},applied:{}};}}r.soul??=newSoul();rooms.set(r.code,r);}}
 function save(){if(!file)return;writeRooms(file,[...rooms.values()].map(r=>({...r,players:r.players.map(p=>({...p,last:null,snapshot:null,capStatus:null,checkpointReady:false}))})));}
 function member(name){if(!str(name,24))fail('Inserisci un soprannome da 1 a 24 caratteri');const token=hex(32);return {token,p:{id:hex(8),auth:hash(token),name:name.trim(),ready:null,last:now(),snapshot:null}};}
 function visibleTeam(r,x){const t=liveTeams.get(r.code+':'+x.id);if(!t||restoreLocked(r)||x.last===null||now()-x.last>=8000||t.epoch!==(r.checkpoints?.restore?.id??null))return null;const age=Math.max(0,now()-t.at)+t.team.sampleAge;if(age>=PARTNER_LIVE_TTL)return null;return {version:1,age,party:t.team.party,...(dsTracker(r)&&t.team.context?{context:t.team.context}:{})};}
 function resumeCapabilities(r,cap,candy){
  const game=r.config.game;
  if(!cap&&!candy)return true;
  if(isHgRoom(r))return false;
  return r.players.every(x=>{
   if(!x.ready||!checked(r,x)||candy&&!x.rareCandyClient)return false;
   if(isExpandedRoom(r)&&r.config.game==='Rosso Fuoco')return expandedRoomTrial&&(r.capacity===2||r.capacity===3&&x.frlgTrio256===true)&&x.frlg253===true&&x.frlgCap254===true;
   if(isExpandedRoom(r))return expandedRoomTrial&&(r.capacity===2||r.capacity===3&&x.expandedTrio247===true)&&x.expandedCapClient===true&&(!candy||x.expandedCandyClient===true);
   switch(game){
    case 'Smeraldo': return true;
    case 'Rosso Fuoco': return (!cap||x.fireRedManualCapClient===1)&&(!candy||x.fireRedRareCandyClient===true);
    case 'SoulSilver': return x.soulSilverCapClient===1&&x.ready.ssCapProfile===ssCapId&&(!candy||x.soulSilverCandyClient===1&&x.ready.ssCandyProfile===ssCandyId);
    case 'Platino': return (!cap||x.platinumCapClient===true)&&(!candy||x.platinumCandyClient===true);
    case 'Nero': return x.blackCapClient===true&&x.ready.blackCapProfile==='black-irbi-exp-v1'&&(!candy||x.blackCandyClient===true&&x.ready.blackCandyProfile==='black-irbi-candy-v1');
    case 'Nero 2': return x.black2CapClient===true&&x.ready.black2CapProfile==='black2-irei-exp-v1'&&(!candy||x.black2CandyClient===true&&x.ready.black2CandyProfile==='black2-irei-candy-v1');
    default:return false;
   }
  });
 }
 function resumeLobbyView(r,p){return {options:r.fixedRules&&r.started?1:0,revision:r.resumeRevision??0,waiting:r.resumeWaiting===true||!!r.suspended,visit:p.resumeVisit??null,ready:r.players.filter(x=>x.resumeLobby===true&&x.last!==null&&now()-x.last<8000&&x.ready).length};}
 function view(r,p){return {resumeLobby:resumeLobbyView(r,p),...runView(r),...(hgTracker(r)?{hgTrackerActive:true}:{}),...(r.fixedRules?{expandedPilot:1,...(expandedRoomTrial?{hgBoot262:1,hgRandom263:2,hgTracker264:1,frlg253:1,frlgCap254:1,frlgTrio256:1,expandedRoomTrial:1,expandedTrio247:1,expandedRandomizer234:1,expandedRandomizer235:1,expandedLevelCap236:1,expandedRareCandy237:1}:{}),expandedRequested:r.expandedRequested===true,...(r.expandedRequested?{expandedGame:r.expandedGame||'Smeraldo'}:{})}:{}),...(r.fixedRules?{allowSharedPrimary:r.allowSharedPrimary??!!r.started}:{}),...(p.shinyClient?{shinyClause:1,shinyBonus:shinyView(r,now())}:{}),soulSilverCap:1,soulSilverRareCandy:1,soulSilverTracker:1,...(dsTracker(r)?{...roundView(r),ssRecords:r.soul.ssRecords??{},ssPairs:(r.soul.ssPairs??[]).map(q=>({...q,fainted:ssPairFaints(r,q)})),ssFainted:r.soul.ssFainted??{},ssWildEnabled:r.soul.routeCapture?!!r.soul.routeCapture.zone:ssWildEnabled(r)}:{}),soulSilverRandom:1,soulSilverTrial:1,platinumBoot:1,blackBoot:1,black2Boot:1,black2Tracker:1,black2LevelCap:1,black2RareCandy:1,blackTracker:1,blackLevelCap:1,blackRareCandy:1,platinumRareCandy:1,classicSoulLink:1,...(r.config.game==='Rosso Fuoco'?{fireRedManualCap:1,fireRedRareCandy:1}:{}),rareCandySupported:1,rareCandyEnabled:r.rareCandyEnabled===true,partnerLive:1,levelCapManual:1,levelCapLive:1,suspendSupported:1,suspended:r.suspended??null,levelCap:levelCapView(r),...(dsTracker(r)&&r.started&&r.players.length===r.capacity&&r.players.every(x=>x.sharedTracker226)?{sharedTracker226:1}:{}),manualTrackerSupported:12,fixedRules:r.fixedRules===true,...(dsTracker(r)&&p.sharedTracker226?{manualTracker:dsView(r,visibleTeam,ssWildEnabled(r),now())}:r.manualTracker?{manualTracker:manualView(r,now())}:{}),...(r.recoveryRequired?{recoveryRequired:true}:{}),...(r.emeraldAuto===true?{emeraldAutoCaptures:1}:{}),code:r.code,configured:!r.pendingConfig,editableRules:r.editableRules===true,host:r.host,me:p.id,capacity:r.capacity,config:r.config,started:r.started,rom:independent(r)||classic(r)?p.ready?.sha??null:r.rom,...(classic(r)?{baseRom:r.baseRom}:{}),...(independent(r)?{playerSeed:p.seed,baseRom:r.baseRom??null,...(strict(r)?{generationId:p.generationId??null}:{})}:{}),players:r.players.map(x=>({id:x.id,name:x.name,...(black2Boot(r)?{black2CapReady:x.black2CapClient===true&&x.ready?.black2CapProfile==='black2-irei-exp-v1',black2CandyReady:x.black2CandyClient===true&&x.ready?.black2CandyProfile==='black2-irei-candy-v1'}:{}),...(blackBoot(r)?{blackCapReady:x.blackCapClient===true&&x.ready?.blackCapProfile==='black-irbi-exp-v1',blackCandyReady:x.blackCandyClient===true&&x.ready?.blackCandyProfile==='black-irbi-candy-v1'}:{}),...(ssTrial(r)?{soulSilverCapReady:x.soulSilverCapClient===1&&x.ready?.ssCapProfile===ssCapId,soulSilverCandyReady:x.soulSilverCandyClient===1&&x.ready?.ssCandyProfile===ssCandyId&&x.ready?.ssCapProfile===ssCapId}:{}),...(r.config.game==='Rosso Fuoco'?{fireRedManualCapReady:x.fireRedManualCapClient===1&&Number.isFinite(x.fireRedManualCapAt)&&now()-x.fireRedManualCapAt<8000&&x.last!==null&&now()-x.last<8000}:{}),capStatus:x.capStatus&&x.last!==null&&now()-x.last<8000&&now()-x.capStatus.at<8000?{ready:x.capStatus.ready,limit:x.capStatus.limit,pending:x.capStatus.pending,version:x.capStatus.version}:null,manualConnected:x.manualConnected===true&&x.last!==null&&now()-x.last<8000,online:x.last!==null&&now()-x.last<8000,ready:strict(r)?checked(r,x):!!x.ready,...(strict(r)?{checks:{engine:x.engineHash===r.config.engineHash,original:x.ready?.baseSha===r.baseRom,preset:checked(r,x),personal:checked(r,x)&&(classic(r)||!r.players.some(y=>y!==x&&y.ready?.sha===x.ready.sha))}}:{}),romMatches:!!x.ready&&(independent(r)?x.ready.baseSha===r.baseRom:(!r.rom||x.ready.sha===r.rom)),snapshotAge:x.snapshot&&x.last!==null?Math.max(0,now()-x.last):null,snapshot:x.last!==null&&now()-x.last<8000?x.snapshot:null,teamLive:visibleTeam(r,x)})),events:r.events,soul:soulView(r,now(),p.id),checkpoints:{...checkpointView(r),restoreSupported:true,restore:restoreView(r,p)}};}
 function executeCore(op,d){
  if(!d||typeof d!=='object')fail('Richiesta non valida');
  if(op==='tracker'&&d.debugLab===1)return debugLab(d);
  if(op==='ping')return {routeCapture233:1,expandedPilot:1,...(expandedRoomTrial?{hgBoot262:1,hgRandom263:2,hgTracker264:1,frlg253:1,frlgCap254:1,frlgTrio256:1,expandedRoomTrial:1,expandedTrio247:1,expandedRandomizer234:1,expandedRandomizer235:1,expandedLevelCap236:1,expandedRareCandy237:1}:{}),trio:1,shinyClause:1,sharedTracker226:1,blackTracker225:1,blackTracker224:1,blackTracker223:1,dsTracker221:1,runProtocol:1,soulSilverCap:1,soulSilverRareCandy:1,soulSilverRandom:1,soulSilverTrial:1,platinumBoot:1,blackBoot:1,black2Boot:1,black2Tracker:1,black2LevelCap:1,black2RareCandy:1,blackTracker:1,blackLevelCap:1,blackRareCandy:1,platinumRareCandy:1,classicSoulLink:1,fireRedManualCap:1,fireRedRareCandy:1,rareCandySupported:1,service:'pokenexus-relay',protocol:ROOM_PROTOCOL,levelCapManual:1,levelCapLive:1,suspendSupported:1,fireRedClassic:1,wildTrackingControl:1,manualTracker:12,checkpoints:1,lobbySetup:1,captureByTerrain:1,editableRules:1,partnerLive:1,emeraldAutoCaptures:1,...(recovery?{roomRecovery:1}:{})};
  if(op==='recover'){
   if(!recovery)fail('Recupero stanza non abilitato sul relay',409);
   if(rooms.has(d.code))fail('Stanza già presente: usa la riconnessione',409);
   if(rooms.size>=maxRooms)fail('Archivio pieno: chiudi una stanza',409);
   const {room:r,host:p}=recovery.open(d.capsule,d.code,d.token,now());if(r.capacity===3&&isExpandedRoom(r)&&r.config.game==='Rosso Fuoco'&&(!expandedRoomTrial||d.frlgTrio256!==1))fail('Rosso Fuoco Expanded a tre richiede PokéNexus 25.6',409);rooms.set(r.code,r);try{save();}catch(e){rooms.delete(r.code);throw e;}return {room:view(r,p)};
  }
  if(op==='create'&&d.pending===true){
   if(rooms.size>=maxRooms)fail('Archivio pieno: chiudi una stanza',409);
   if(d.capacity!==2&&!(d.capacity===3&&d.manualTracker===true&&d.wildTracking===true&&d.trioClient===1))fail('Questo client supporta soltanto 2 giocatori');
   if(d.protocol!==ROOM_PROTOCOL||!digest(d.engineHash))fail('Configurazione lobby non valida');
   const rules=d.rules;if(!rules||!['sharedFaint','onePerRoute','duplicates','typeClause'].every(k=>typeof rules[k]==='boolean'))fail('Regole non valide');
   const {token,p}=member(d.name);let code;do{code=hex(6).toUpperCase();}while(rooms.has(code));
   const r={code,host:p.id,capacity:d.capacity,pendingConfig:true,wildTracking:d.manualTracker===true&&d.wildTracking===true,manualTracker:d.manualTracker===true,...(d.emeraldAuto===true&&d.manualTracker!==true?{emeraldAuto:true}:{}),fixedRules:d.manualTracker===true,editableRules:d.manualTracker!==true&&d.editableRules===true,config:{game:'Da configurare',engine:'zx',seedMode:'independent',protocol:ROOM_PROTOCOL,engineHash:d.engineHash,rules:d.manualTracker===true?fixedRules():d.editableRules===true?lobbyRules(rules):{...rules,duplicates:true,sharedReroll:true,onePerRoute:true,captureByTerrain:true,autoReroll:false}},started:false,rom:null,baseRom:null,players:[p],events:[],seen:[],soul:newSoul(),created:now()};
   if(r.fixedRules)r.allowSharedPrimary=r.capacity===3;
   p.engineHash=d.engineHash;assignSeed(r,p);rooms.set(code,r);save();return {token,room:view(r,p)};
  }
  if(op==='create'){if(d.config?.expanded===true||d.expanded===true)fail('Expanded: profilo non ancora collaudato',409);if(rooms.size>=maxRooms)fail('Archivio pieno: chiudi una stanza',409);if(d.capacity!==2)fail('SoulLink supporta soltanto 2 giocatori');const c=config(d.config?.seedMode==='independent'?{...d.config,seed:newSeed()}:d.config),{token,p}=member(d.name);let code;do{code=hex(6).toUpperCase();}while(rooms.has(code));const r={code,host:p.id,capacity:d.capacity,config:c,started:false,rom:null,players:[p],events:[],seen:[],soul:newSoul(),created:now()};if(independent(r)){r.baseRom=c.baseSha??null;p.seed=newSeed();if(strict(r))p.engineHash=c.engineHash;}rooms.set(code,r);save();return {token,room:view(r,p)};}
  if(typeof d.code!=='string'||!/^[A-F0-9]{12}$/.test(d.code))fail('Codice stanza non valido');const r=rooms.get(d.code);if(!r)fail('Stanza non trovata',404);
  const hg=hgRequested(r)||isHgRoom(r);
  if(hgRandomRoom(r)&&!["leave","close"].includes(op)&&d.hgRandom263!==2)fail("HeartGold Expanded: aggiorna entrambi i client alla 26.3.1",409);
  if(hg&&!["leave","close"].includes(op)&&(!expandedRoomTrial||r.capacity!==2||d.hgBoot262!==1))fail("HeartGold Expanded richiede entrambi i client 26.2 e il relay Expanded",409);
  if(hgTracker(r)&&!["leave","close"].includes(op)&&d.hgTracker264!==1)fail("HeartGold Expanded: aggiorna entrambi i client alla 26.4",409);
  if(hg&&["tracker","soul","rules"].includes(op)&&!(op==="tracker"&&d.action==="sharedPrimary"&&!r.started&&d.hgTracker264===1)&&(!hgTracker(r)||op!=='tracker'||!['armRoute','loseLive','skip','confirmWaiting','repairLink','ssRound','ssRepairStarter','ssLink','enableWild','sharedPrimary','markShiny','confirmShiny','loseShiny'].includes(d.action)))fail("Tracker HeartGold Expanded non ancora attivo o comando non disponibile",409);
  if(hg&&op==="sync")d={...d,snapshot:null,events:[],teamLive:hgTracker(r)?d.teamLive:null,manualState:null,manualConnected:false,capStatus:null,wipe:hgTracker(r)?d.wipe:null};
  const kanto=r.expandedRequested&&r.expandedGame==='Rosso Fuoco'||isExpandedRoom(r)&&r.config.game==='Rosso Fuoco';
  if(kanto&&['join','sync','ready','start','configure','reseed'].includes(op)&&(!expandedRoomTrial||![2,3].includes(r.capacity)||d.frlg253!==1))fail('Rosso Fuoco Expanded richiede client e relay 25.3',409);
  if(kanto&&r.capacity===3&&op==='join'&&d.frlgTrio256!==1)fail('Rosso Fuoco Expanded a tre richiede PokéNexus 25.6',409);
  if(kanto&&[d.action,d.option].some(k=>['levelCap','rareCandy'].includes(k))&&d.frlgCap254!==1)fail('Opzione non disponibile con PokéNexus 25.3: aggiorna alla 25.4 (Rosso Fuoco Expanded)',409);
  if(expandedRoomTrial&&r.capacity===3&&(r.expandedRequested||isExpandedRoom(r))&&['join','sync','ready','configure','start'].includes(op)&&d.expandedTrio247!==1)fail('Expanded a tre richiede PokéNexus 24.7 su tutti i PC',409);
  if(r.capacity===3&&['join','sync'].includes(op)&&d.trioClient!==1)fail('Questa stanza richiede PokéNexus 23.0',409);
  if(op==='join'){if(strict(r)&&(d.protocol!==ROOM_PROTOCOL||d.engineHash!==r.config.engineHash))fail('Versione del motore diversa: tutti devono usare la stessa RC12',409);if(r.started)fail('Sessione già avviata: usa la riconnessione',409);if(r.players.length>=r.capacity)fail('Stanza piena',409);const {token,p}=member(d.name);if(r.players.some(x=>x.name.toLowerCase()===p.name.toLowerCase()))fail('Soprannome già in uso');if(independent(r))assignSeed(r,p);if(strict(r))p.engineHash=d.engineHash;r.players.push(p);save();return {token,room:view(r,p)};}
  const p=typeof d.token==='string'&&/^[a-f0-9]{64}$/.test(d.token)&&r.players.find(x=>same(x.auth,hash(d.token)));if(!p)fail('Credenziali stanza non valide',403);
  if(kanto&&r.capacity===3&&d.frlgTrio256!==1&&!['leave','close'].includes(op)){if(op==='sync'){p.frlgTrio256=false;p.last=null;p.manualConnected=false;p.capStatus=null;}fail('Rosso Fuoco Expanded a tre richiede PokéNexus 25.6',409);}
  if(op==='expanded'){
   if(p.id!==r.host)fail('Solo l’host può modificare Expanded',403);
   if(!r.fixedRules||!r.pendingConfig||r.started||r.restart||r.defeat||r.suspended||r.recoveryRequired||r.checkpoints?.pending||restoreLocked(r)||(r.runSlot&&d.runId!==r.runId))fail('Expanded modificabile solo nella configurazione di una nuova run',409);
   if(d.enabled===true&&expandedRoomTrial&&r.capacity===3&&d.expandedTrio247!==1)fail('Expanded a tre richiede client e relay 24.7',409);
   if(typeof d.enabled!=='boolean'||!['Smeraldo','Rosso Fuoco','SoulSilver'].includes(d.game))fail('Expanded: selezionare Smeraldo o Rosso Fuoco',400);
   if(d.enabled&&d.game==='SoulSilver'&&(!expandedRoomTrial||r.capacity!==2||d.hgBoot262!==1))fail('HeartGold Expanded: collaudo a due giocatori con relay 26.2',409);
   if(d.enabled&&d.game==='Rosso Fuoco'&&(!expandedRoomTrial||![2,3].includes(r.capacity)||d.frlg253!==1||r.capacity===3&&d.frlgTrio256!==1))fail('Rosso Fuoco Expanded richiede relay 25.3 per due giocatori o 25.6 per tre',409);
   const next={...r,expandedRequested:d.enabled};if(d.enabled)next.expandedGame=d.game;else delete next.expandedGame;
   rooms.set(r.code,next);try{save();}catch(e){rooms.set(r.code,r);throw e;}
   return {room:view(next,p)};
  }
  if((r.expandedRequested===true&&['configure','ready','start'].includes(op)&&(!expandedRoomTrial||![2,3].includes(r.capacity)||(op==='configure'?d.config?.expandedProfile!==(hg?HG_PROFILE:EXPANDED_PROFILE):hg?!isHgRoom(r):!isExpandedRoom(r))))||(op==='configure'&&d.config?.expanded===true))fail('Expanded: profilo non ancora collaudato; disattivare per giocare in modalità originale',409);
  if(r.capacity===3){
   // A previous generation can only discover the new run through a poll.
   if(r.started&&d.runId!==r.runId&&op==='sync')return {room:view(r,p)};
   if((r.started||r.runSlot)&&d.runId!==r.runId&&op!=='sync'&&(op!=='leave'||d.runId!=null))fail('Richiesta di un’altra run',409);
   if(op==='start'&&(r.started||r.players.length!==r.capacity||!r.players.every(x=>x.runClient===1&&x.shinyClient&&x.sharedTracker226)))fail('Attendi tutti e tre i client aggiornati e pronti',409);
   if(op==='checkpoint'&&d.command==='restore-cancel'&&p.id!==r.host)fail('Solo l’host può annullare il ripristino',403);
   // Ignore observations after that console has frozen its save state.
   const pending=r.checkpoints?.pending;
   if(op==='sync'&&pending?.acks?.[p.id]&&now()-pending.time<=(pending.kind==='auto'?30000:120000)){
    p.last=now();return {room:view(r,p)};
   }
   if(op==='tracker'){
    if(['sharedPrimary','ssRepairStarter','confirm','ssRound','ssLink','skip'].includes(d.action))fail('Regola fissa per tre giocatori',409);
    if(r.started&&(r.checkpoints?.pending||restoreLocked(r)||r.recoveryRequired||r.suspended||
       (d.epoch??null)!==(r.checkpoints?.restore?.id??null)||r.players.some(x=>x.last==null||now()-x.last>=8000)))
     fail('Attendi tutti e tre i giocatori e la fine del ripristino',409);
    if(!r.started&&['levelCap','rareCandy'].includes(d.action)&&!r.players.find(x=>x.id===r.host)?.ready)fail('Prepara prima la ROM dell’host',409);
    if(!dsTracker(r)&&r.manualTracker&&['loseLive','markStatic','repairLink','confirmWaiting'].includes(d.action)&&d.revision!==r.soul.manualTracker?.revision)fail('Incontro aggiornato',409);
   }
   if(op==='soul')fail('Usa il tracker condiviso',409);
  }
  if(op==='run'){
   const next=structuredClone(r),member=next.players.find(x=>x.id===p.id);
   runCommand(next,member,d,now());
   if(d.command==='change-game')for(const x of next.players)assignSeed(next,x);
   if(next.runId!==r.runId){delete next.resumeWaiting;delete next.resumeRevision;for(const x of next.players){delete x.resumeVisit;x.resumeLobby=false;}}
   rooms.set(r.code,next);
   try{save();}catch(e){rooms.set(r.code,r);throw e;}
   if(next.runId!==r.runId){
    for(const x of r.players){const k=r.code+':'+x.id;liveTeams.delete(k);bossSamples.delete(k);}
    recoveryCache.delete(r.code);
   }
   return {room:view(next,member)};
  }
  if(op==='sync'){
   p.runClient=d.runClient===1?1:0;
   if(r.runSlot&&d.runId!==r.runId){p.last=now();return {room:view(r,p)};}
   if(r.started&&!r.runId&&armRun(r))save();
   if(r.defeat){p.last=now();return {room:view(r,p)};}
   if(d.wipe?.confirmed===true){
    const next=structuredClone(r),member=next.players.find(x=>x.id===p.id);
    if(acceptWipe(next,member,d)){
     member.last=now();rooms.set(r.code,next);
     try{save();}catch(e){rooms.set(r.code,r);throw e;}
     return {room:view(next,member)};
    }
   }
  }
  if(r.defeat&&!['leave'].includes(op))fail('Run terminata. Completa la scelta di fine partita',409);
  if(r.runSlot&&op!=='sync'&&op!=='leave'&&d.runId!==r.runId)fail('Richiesta di un’altra run',409);
  if(op==='sync'&&r.capacity===3&&r.started&&r.checkpoints?.restore?.phase==='released'&&d.restoreEpoch!==r.checkpoints.restore.id&&!(d.consoleOpen===false&&(d.resumeVisit||r.suspended||r.resumeWaiting))){
   if(!d.restoreEpoch)p.last=now();
   return {room:view(r,p)};
  }
  if(op==='sync'){p.hgBoot262=d.hgBoot262===1;p.hgTracker264=d.hgTracker264===1;p.hgRandom263=d.hgRandom263===2;p.frlgCap254=d.frlgCap254===1;p.frlg253=d.frlg253===1;p.frlgTrio256=d.frlgTrio256===1;p.expandedTrio247=d.expandedTrio247===1;p.expandedCapClient=d.expandedCapClient===1;p.expandedCandyClient=d.expandedCandyClient===1;if(isExpandedRoom(r)&&r.started&&r.rareCandyEnabled===true&&(kanto?!p.frlgCap254:(!p.expandedCandyClient||!p.expandedCapClient))){p.last=null;p.manualConnected=false;p.capStatus=null;fail('Expanded: aggiorna '+(r.capacity===3?'tutti e tre i client':'entrambi i client')+ (kanto?' alla 25.4':' alla 23.7')+' per le Caramelle Rare',409);}if(isExpandedRoom(r)&&r.started&&levelCapView(r).enabled&&(kanto?!p.frlgCap254:!p.expandedCapClient)){p.last=null;p.manualConnected=false;p.capStatus=null;fail('Expanded: aggiorna '+(r.capacity===3?'tutti e tre i client':'entrambi i client')+ (kanto?' alla 25.4':' alla 23.6')+' per il Level Cap',409);}p.routeClient=d.routeClient===1;p.sharedTracker226=d.sharedTracker226===1;p.shinyClient=p.sharedTracker226&&d.shinyClient===1;clearShinyCursor(r,p.id);p.black2BootClient=d.black2BootClient===1;p.black2TrackerClient=d.black2TrackerClient===1;p.black2CapClient=d.black2CapClient===1;p.black2CandyClient=d.black2CandyClient===1;if(black2Boot(r)&&r.started&&levelCapView(r).enabled&&!p.black2CapClient){p.last=null;fail('Nero 2: aggiorna entrambi i client per il Level Cap',409);}if(black2Boot(r)&&!p.black2BootClient){p.last=null;fail('Nero 2: aggiorna il client',409);}p.blackBootClient=d.blackBootClient===1;p.blackTrackerClient=d.blackTrackerClient===1;p.blackCapClient=d.blackCapClient===1;p.blackCandyClient=d.blackCandyClient===1;if(blackBoot(r)&&r.started&&levelCapView(r).enabled&&!p.blackCapClient){p.last=null;fail('Nero: aggiorna entrambi i client per il Level Cap',409);}if(blackBoot(r)&&!p.blackBootClient){p.last=null;fail('Aggiorna il client per Nero',409);}p.platinumManualCapClient=d.platinumManualCapClient===1;p.platinumCapClient=d.platinumCapClient===1;p.platinumCandyClient=d.platinumCandyClient===1;if(ptBoot(r)&&r.started&&levelCapView(r).enabled&&!p.platinumCapClient){p.last=null;fail('Aggiorna entrambi i client per il Level Cap di Platino',409);}p.platinumBootClient=d.platinumBootClient===1;if(ptBoot(r)&&!p.platinumBootClient){p.last=null;fail('Aggiorna il client per Platino',409);}p.soulSilverTrialClient=d.soulSilverTrialClient===1;p.soulSilverRandomClient=d.soulSilverRandomClient===1;p.soulSilverCapClient=d.soulSilverCapClient===1?1:0;p.soulSilverCandyClient=d.soulSilverCandyClient===1?1:0;if(ssTrial(r)&&r.started&&levelCapView(r).enabled&&p.soulSilverCapClient!==1){p.last=null;fail('Aggiorna entrambi i client per il Level Cap SoulSilver',409);}if(ssTrial(r)&&(!p.soulSilverTrialClient||ssRandom(r)&&!p.soulSilverRandomClient)){p.last=null;p.manualConnected=false;fail('Aggiorna entrambi i client per SoulSilver',409);}p.classicSoulLinkClient=d.classicSoulLinkClient===1;if(classic(r)&&!p.classicSoulLinkClient){p.last=null;p.manualConnected=false;fail('Aggiorna entrambi i client per SoulLink classica',409);}}
  if(op==='sync'){p.rareCandyClient=d.rareCandyClient===1;p.fireRedRareCandyClient=d.fireRedRareCandyClient===1;if(r.started&&r.rareCandyEnabled===true&&(!p.rareCandyClient||(r.config.game==='Rosso Fuoco'&&!kanto&&!p.fireRedRareCandyClient)||(ssTrial(r)&&p.soulSilverCandyClient!==1)||(ptBoot(r)&&!p.platinumCandyClient)||(blackBoot(r)&&(!p.blackCandyClient||!p.blackCapClient))||(black2Boot(r)&&(!p.black2CandyClient||!p.black2CapClient)))){if(dsTracker(r))p.last=null;fail('Aggiorna entrambi i client per le Caramelle Rare illimitate',409);}}
  if(op==='sync'&&black2Boot(r)&&!r.started&&checked(r,p)&&d.black2RomProof?.sha===p.ready.sha&&p.black2CapClient){if(d.black2RomProof.cap==='black2-irei-exp-v1')p.ready.black2CapProfile='black2-irei-exp-v1';else delete p.ready.black2CapProfile;if(p.black2CandyClient&&d.black2RomProof.cap==='black2-irei-exp-v1'&&d.black2RomProof.candy==='black2-irei-candy-v1')p.ready.black2CandyProfile='black2-irei-candy-v1';else delete p.ready.black2CandyProfile;save();}
  if(op==='sync'&&blackBoot(r)&&!r.started&&checked(r,p)&&d.blackRomProof?.sha===p.ready.sha&&p.blackCapClient){if(d.blackRomProof.cap==='black-irbi-exp-v1')p.ready.blackCapProfile='black-irbi-exp-v1';else delete p.ready.blackCapProfile;if(p.blackCandyClient&&d.blackRomProof.cap==='black-irbi-exp-v1'&&d.blackRomProof.candy==='black-irbi-candy-v1')p.ready.blackCandyProfile='black-irbi-candy-v1';else delete p.ready.blackCandyProfile;save();}
  if(op==='sync'&&ssTrial(r)&&!r.started&&checked(r,p)&&d.ssRomProof?.sha===p.ready.sha&&p.soulSilverCapClient===1){const proof=d.ssRomProof,cap=proof.cap===ssCapId,candy=cap&&p.soulSilverCandyClient===1&&proof.candy===ssCandyId;if(cap)p.ready.ssCapProfile=ssCapId;else delete p.ready.ssCapProfile;if(candy)p.ready.ssCandyProfile=ssCandyId;else delete p.ready.ssCandyProfile;save();}
  if(op==='sync'&&r.config.game==='Rosso Fuoco'){p.fireRedManualCapClient=d.fireRedManualCapClient===1?1:0;p.fireRedManualCapAt=now();if(!kanto&&r.started&&levelCapView(r).enabled&&p.fireRedManualCapClient!==1){p.last=null;p.manualConnected=false;fail('Aggiorna entrambi i client al FIX 20D.1 per il Level Cap manuale di Rosso Fuoco',409);}}
  // An archive visit is not a request to start a console. Each visit is idempotent.
  if(op==='sync'&&r.started&&!r.defeat&&d.consoleOpen===false&&d.resumeVisit!==undefined){
   if(typeof d.resumeVisit!=='string'||!/^[a-f0-9]{32}$/.test(d.resumeVisit))fail('Identità lobby non valida',400);
   if(p.resumeVisit!==d.resumeVisit){
    if(!r.resumeWaiting)for(const x of r.players)x.resumeLobby=false;
    p.resumeVisit=d.resumeVisit;r.resumeWaiting=true;p.resumeLobby=false;save();
   }
   if(r.resumeWaiting){p.resumeLobby=true;p.last=now();p.checkpointReady=false;p.restoreReady=null;
    if(checkpointTick(r,p,{checkpointReady:false,checkpointAuto:false},now()))save();
    return {room:view(r,p)};
   }
  }
  if(op==='checkpoint'&&d.command==='resume-options'){
   if(p.id!==r.host)fail('Solo l’host può modificare la ripresa',403);
   if(!r.fixedRules||!r.started||!r.resumeWaiting||r.defeat||r.pendingConfig||r.checkpoints?.pending||!p.resumeVisit||p.resumeVisit!==d.visit||r.runId!==d.runId||resumeLobbyView(r,p).ready!==r.capacity)fail('Attendi tutti in lobby con le console chiuse',409);
   if(d.revision!==(r.resumeRevision??0))fail('Opzioni aggiornate, riprova',409);
   if(!['levelCap','rareCandy'].includes(d.option)||typeof d.enabled!=='boolean')fail('Opzione non valida',400);
   const next=structuredClone(r),host=next.players.find(x=>x.id===p.id);
   if(d.option==='levelCap'){
    if(d.enabled?(!Number.isInteger(d.limit)||d.limit<1||d.limit>100):d.limit!==null)fail('Inserisci un livello intero da 1 a 100',400);
    next.soul.manualLevelCap={enabled:d.enabled,limit:d.limit,revision:levelCapView(r).revision+1};
   }else next.rareCandyEnabled=d.enabled;
   if(d.enabled&&!resumeCapabilities(next,d.option==='levelCap',d.option==='rareCandy'))fail('Verifica ROM e versioni di tutti i giocatori',409);
   next.resumeRevision=(r.resumeRevision??0)+1;
   rooms.set(r.code,next);try{save();}catch(e){rooms.set(r.code,r);throw e;}return {room:view(next,host)};
  }
  if(r.resumeWaiting&&['tracker','rules','expanded','configure','ready','start','reseed','soul'].includes(op)&&p.resumeLobby)fail('Impostazioni bloccate durante la ripresa',409);
  if(op==='checkpoint'&&d.command==='resume-request'&&r.resumeWaiting){
   if(p.id!==r.host)fail('Solo l’host può riaprire l’avventura',403);
   if(r.players.length!==r.capacity||!r.players.every(x=>x.resumeLobby===true&&x.last!==null&&now()-x.last<8000&&x.ready))fail('Attendi tutti gli allenatori nella lobby, con le console chiuse',409);
   if(r.checkpoints?.pending)fail('Attendi la conclusione del checkpoint',409);
   if(kanto&&r.capacity===3&&!r.players.every(x=>x.frlgTrio256===true&&x.frlg253===true))fail('Rosso Fuoco Expanded: attendi tre client 25.6 aggiornati',409);
   if(r.resumeRevision&&!resumeCapabilities(r,levelCapView(r).enabled,r.rareCandyEnabled===true))fail('Verifica ROM e versioni di tutti i giocatori',409);
   // All consoles are closed. Re-arm even a previously released or interrupted restore
   // using the same verified checkpoint; never regenerate a cartridge.
   const next=structuredClone(r),host=next.players.find(x=>x.id===p.id);
   const selected=next.suspended??(restoreLocked(next)?next.checkpoints.restore.checkpoint:null);
   const item=selected?next.checkpoints?.history?.find(x=>x.id===selected):next.checkpoints?.history?.at(-1);
   if(selected&&!item)fail('Checkpoint di gruppo non disponibile',409);
   if(item){delete next.checkpoints.restore;restoreCommand(next,host,{command:'restore-request',id:item.id},now());next.recoveryRequired=true;
    if(next.resumeRevision)next.checkpoints.restore.lobbyCap=structuredClone(next.soul.manualLevelCap??{enabled:false,limit:null,revision:0});}
   else if(next.recoveryRequired||next.suspended||restoreLocked(next))fail('Checkpoint di gruppo non disponibile',409);
   delete next.resumeWaiting;delete next.suspended;
   for(const x of next.players){x.resumeLobby=false;x.checkpointReady=false;x.restoreReady=null;}
   rooms.set(r.code,next);try{save();}catch(e){rooms.set(r.code,r);throw e;}return {room:view(next,host)};
  }
  if(r.resumeWaiting&&op==='sync'){
   p.resumeLobby=false;
   if(d.consoleOpen===false)fail('Aggiorna il client e apri l’avventura dalla lobby',409);
  }
  if(op==='sync'&&!r.suspended&&r.capacity===3&&r.started&&r.checkpoints?.restore?.phase==='released'&&d.restoreEpoch!==r.checkpoints.restore.id){if(!d.restoreEpoch)p.last=now();return {room:view(r,p)};}
  if(op==='leave')p.resumeLobby=false;
  if(r.suspended){
   if(op==='sync'){p.resumeLobby=d.consoleOpen===false;p.last=p.resumeLobby?now():null;return {room:view(r,p)};}
   if(op==='leave'){p.last=null;p.resumeLobby=false;return {room:null};}
   if(op==='checkpoint'&&d.command==='resume-request'){
    if(p.id!==r.host)fail('Solo l’host può riaprire l’avventura',403);
    if(!r.players.every(x=>x.resumeLobby===true&&x.last!==null&&now()-x.last<8000))fail(r.capacity===3?'Tutti e tre devono essere nella lobby con le console chiuse':'Entrambi devono essere nella lobby, con le console chiuse',409);
    restoreCommand(r,p,{command:'restore-request',id:r.suspended},now());delete r.suspended;r.recoveryRequired=true;for(const x of r.players){x.resumeLobby=false;x.checkpointReady=false;x.restoreReady=null;}save();return {room:view(r,p)};
   }
   fail('Avventura sospesa: riaprila dalla lobby con l’host',409);
  }
  if(op==='checkpoint'&&d.command==='resume-request')fail('Avventura non sospesa',409);
  if(op==='tracker'&&d.action==='sharedPrimary'){
   if(p.id!==r.host)fail('Solo l’host può modificare questa regola',403);
   if(!r.fixedRules||r.started||r.restart||r.defeat||r.suspended||r.recoveryRequired||r.checkpoints?.pending||restoreLocked(r))fail('Regola modificabile solo prima dell’avvio',409);
   if(typeof d.enabled!=='boolean')fail('Valore non valido',400);
   const next={...r,allowSharedPrimary:d.enabled};
   rooms.set(r.code,next);
   try{save();}catch(e){rooms.set(r.code,r);throw e;}
   return {room:view(next,p)};
  }
  if(op==='tracker'&&['markShiny','confirmShiny','loseShiny'].includes(d.action)){
   commandShiny(r,p,d,now());save();return {room:view(r,p)};
  }
  if(op==='tracker'&&d.action==='armRoute'){
   if(restoreLocked(r))fail('Ripristino in corso',409);
   const ds=dsTracker(r),t=ds?dsView(r,visibleTeam,true,now()):r.manualTracker?manualView(r,now()):null;
   const current=ds?visibleTeam(r,p)?.context?.location:p.manualConnected?r.soul.routeCapture?.hostZone:null;
   armRoute(r,p,d,t,now(),current);save();return {room:view(r,p)};
  }
  if(op==='tracker'&&r.soul.routeCapture&&['enableWild','ssRound','ssLink','confirm'].includes(d.action))fail('Usa il tracker 23.3 per il percorso',409);
  if(dsTracker(r)&&op==='tracker'&&p.sharedTracker226&&['loseLive','skip','confirmWaiting','repairLink'].includes(d.action)){
   if(restoreLocked(r))fail('Ripristino in corso',409);
   dsCommand(r,p,d,now(),visibleTeam,ssWildEnabled(r));save();return {room:view(r,p)};
  }
  if(black2Boot(r)&&['tracker','soul','rules'].includes(op)&&!(op==='tracker'&&['ssRound','ssRepairStarter','ssLink','enableWild','levelCap','rareCandy'].includes(d.action)))fail('Nero 2: comando non disponibile',409);
  if(black2Boot(r)&&op==='tracker'&&!r.players.every(x=>x.black2TrackerClient===true))fail('Nero 2: aggiorna entrambi i client per il tracker',409);
  if(blackBoot(r)&&['tracker','soul','rules'].includes(op)&&!(op==='tracker'&&['ssRound','ssRepairStarter','ssLink','enableWild','levelCap','rareCandy'].includes(d.action)))fail('Nero: comando non disponibile',409);
  if(blackBoot(r)&&op==='tracker'&&!r.players.every(x=>x.blackTrackerClient===true))fail('Nero: aggiorna entrambi i client per il tracker',409);
  if(ptBoot(r)&&['tracker','soul','rules'].includes(op)&&!(op==='tracker'&&['ssRound','ssRepairStarter','ssLink','enableWild','levelCap','rareCandy'].includes(d.action)))fail('Comando non disponibile per Platino',409);
  if(dsTracker(r)&&op==='tracker'&&d.action==='ssRound'){
   if(!ssWildEnabled(r)||restoreLocked(r))fail('Attiva gli incontri e attendi il ripristino',409);
   roundCommand(r,p,d,now(),visibleTeam(r,p),data=>ssLink(r,p,data,now(),true));
   save();return {room:view(r,p)};
  }
  if(dsTracker(r)&&op==='tracker'&&d.action==='ssRepairStarter'){
   if(r.soul.ssRound||p.id!==r.host||!r.started||restoreLocked(r)||r.checkpoints?.pending||r.players.length!==r.capacity||(r.soul.ssPairs??[]).some(q=>q.method==='starter'))fail('Recupero starter non disponibile',409);
   const members={};for(const x of r.players){const live=visibleTeam(r,x),m=live?.party?.length===1?live.party[0]:null,prior=(r.soul.ssRecords?.[x.id]??[]).find(v=>v.kind==='starter');if(!m||m.egg||r.soul.ssExcluded?.[x.id]?.includes(m.id)||(r.soul.ssRecords?.[x.id]??[]).some(v=>v.id===m.id&&v.kind==='caught')||m.id!==d.members?.[x.id]||prior&&prior.id!==m.id||(r.soul.ssPairs??[]).some(q=>q.members[x.id]?.id===m.id))fail('Servono entrambi gli starter in squadra e online',409);members[x.id]={id:m.id,species:m.species,types:m.types,kind:'starter',location:prior?.location??null};}
   const reason=ssPairReason(r,members);if(reason)fail(reason,409);
   for(const x of r.players){const list=(r.soul.ssRecords??={})[x.id]??=[];const previous=list.find(m=>m.id===members[x.id].id);if(previous)Object.assign(previous,members[x.id]);else list.push(members[x.id]);}
   ssAutoStarter(r,now());save();return {room:view(r,p)};
  }
  if(dsTracker(r)&&op==='tracker'&&d.action==='enableWild'){
   const first=!ssWildEnabled(r);
   ssEnableWild(r,p,d,now());
   if(first)r.soul.ssBaseline=Object.fromEntries(r.players.map(x=>[x.id,[...new Set([
    ...(visibleTeam(r,x)?.party||[]).map(m=>m.id),...(r.soul.ssRecords?.[x.id]||[]).map(m=>m.id)
   ])]]));
   save();return {room:view(r,p)};
  }
  if(dsTracker(r)&&op==='tracker'&&d.action==='ssLink'){ssLink(r,p,d,now());save();return {room:view(r,p)};}
  if(black2Boot(r)&&op==='tracker'&&d.action==='levelCap'){if(!p.black2CapClient||r.pendingConfig||!r.players.find(x=>x.id===r.host)?.ready||r.suspended)fail('Nero 2: completa il caricamento della ROM e aggiorna il client',409);if(r.started&&levelCapView(r).enabled&&!r.players.every(x=>x.black2CapClient===true&&x.ready?.black2CapProfile==='black2-irei-exp-v1'))fail('Nero 2: entrambi devono confermare il Level Cap',409);setLevelCap(r,p,d,{now:now()});p.last=now();save();return {room:view(r,p)};}
  if(blackBoot(r)&&op==='tracker'&&d.action==='levelCap'){if(!p.blackCapClient||r.pendingConfig||!r.players.find(x=>x.id===r.host)?.ready||r.suspended)fail('Nero: completa il caricamento della ROM e aggiorna il client',409);setLevelCap(r,p,d,{now:now()});p.last=now();save();return {room:view(r,p)};}
  if(ptBoot(r)&&op==='tracker'&&d.action==='levelCap'){if(!p.platinumCapClient)fail('Aggiorna il client per il Level Cap di Platino',409);setLevelCap(r,p,d,{now:now()});p.last=now();save();return {room:view(r,p)};}
  if(ssTrial(r)&&op==='tracker'&&d.action==='levelCap'){setSsCap(r,p,d,now());p.last=now();save();return {room:view(r,p)};}
  if(ssTrial(r)&&['tracker','soul','rules'].includes(op)&&!(op==='tracker'&&d.action==='rareCandy'))fail('Comando non disponibile per SoulSilver',409);
  if(isExpandedRoom(r)&&op==='tracker'&&d.action==='levelCap'){if(!expandedRoomTrial||(kanto?!p.frlgCap254:!p.expandedCapClient)||r.pendingConfig||r.suspended||r.recoveryRequired||!r.players.find(x=>x.id===r.host)?.ready)fail(kanto?'Rosso Fuoco Expanded: prepara la ROM e aggiorna alla 25.4':'Expanded: prepara la ROM e aggiorna alla 23.6',409);if(r.started&&!r.players.every(x=>(kanto?x.frlgCap254===true:x.expandedCapClient===true)&&x.last!==null&&now()-x.last<8000))fail('Expanded: attendi '+(r.capacity===3?'tutti e tre i client':'entrambi i client')+' aggiornati e online',409);setLevelCap(r,p,d,{frlg:kanto,now:now()});p.last=now();save();return {room:view(r,p)};}
  if(isExpandedRoom(r)&&op==='tracker'&&d.action==='rareCandy'){
   if(p.id!==r.host)fail('Solo l’host può modificare le Caramelle Rare',403);
   if(r.started)fail('Expanded: opzione non disponibile dopo il primo avvio',409);
   if(!expandedRoomTrial||(kanto?!p.frlgCap254:(!p.expandedCandyClient||!p.expandedCapClient))||r.pendingConfig||r.suspended||r.recoveryRequired||r.checkpoints?.pending||restoreLocked(r)||!checked(r,p))fail(kanto?'Rosso Fuoco Expanded: prepara la ROM e aggiorna alla 25.4':'Expanded: prepara la ROM e aggiorna alla 23.7',409);
   if(typeof d.enabled!=='boolean')fail('Opzione Caramelle Rare non valida');
   r.rareCandyEnabled=d.enabled;p.last=now();save();return {room:view(r,p)};
  }
  if(op==='tracker'&&d.action==='rareCandy'){if(p.id!==r.host)fail('Solo l’host può modificare le Caramelle Rare',403);if((blackBoot(r)||black2Boot(r))&&r.started)fail(r.config.game+': Caramelle Rare disponibili solo prima del primo avvio',409);if((r.started&&!ptBoot(r))||r.pendingConfig||!r.fixedRules||!['Smeraldo','Rosso Fuoco','SoulSilver','Platino','Nero','Nero 2'].includes(r.config.game))fail('Caramelle Rare: opzione disponibile prima del primo avvio',409);if(black2Boot(r)){if(!p.black2CandyClient||!p.black2CapClient||!r.players.find(x=>x.id===r.host)?.ready||r.suspended||r.checkpoints?.pending||restoreLocked(r))fail('Nero 2: completa la preparazione e aggiorna il client per le Caramelle Rare',409);}if(blackBoot(r)){if(!p.blackCandyClient||!p.blackCapClient||!r.players.find(x=>x.id===r.host)?.ready||r.suspended||r.checkpoints?.pending||restoreLocked(r))fail('Nero: completa la preparazione e aggiorna il client per le Caramelle Rare',409);}if(ptBoot(r)){if(!p.platinumCandyClient)fail('Aggiorna il client per le Caramelle Rare di Platino',409);if(r.checkpoints?.pending||restoreLocked(r)||r.suspended)fail('Attendi la conclusione del checkpoint o del ripristino',409);if(r.started&&d.enabled===true&&(r.players.length!==r.capacity||r.players.some(x=>x.last===null||now()-x.last>=8000||!x.platinumCandyClient||!x.rareCandyClient)))fail('Caramelle Rare: servono entrambi i client aggiornati e online',409);}if(r.config.game==='Rosso Fuoco'&&d.enabled===true&&!p.fireRedRareCandyClient)fail('Aggiorna il client al FIX 20D.3',409);if(typeof d.enabled!=='boolean')fail('Opzione Caramelle Rare non valida');r.rareCandyEnabled=d.enabled;p.last=now();save();return {room:view(r,p)};}
  if(op==='tracker'&&d.action==='levelCap'){if(r.config.game==='Rosso Fuoco')setFireRedManualCap(r,p,d,now());else setLevelCap(r,p,d,{now:now()});p.last=now();save();return {room:view(r,p)};}
  if(op==='rules'){
   if(p.id!==r.host)fail('Solo l’host può modificare le regole',403);
   if(r.fixedRules||!r.editableRules||!r.pendingConfig||r.started)fail('Regole bloccate: la preparazione della ROM è già iniziata',409);
   r.config.rules=lobbyRules(d.rules);p.last=now();save();return {room:view(r,p)};
  }
  if(op==='configure'){
   if(p.id!==r.host)fail('Solo l’host può configurare',403);
   if(!r.pendingConfig||r.started)fail('Configurazione già bloccata',409);
   let c;
   if(d.config?.expandedProfile===HG_PROFILE&&d.config.seedMode==='independent'){
    if(!expandedRoomTrial||!hgRequested(r)||r.capacity!==2||!r.fixedRules||d.hgRandom263!==2||!r.players.every(x=>x.hgRandom263===true)||r.soul.manualLevelCap?.enabled||r.rareCandyEnabled)fail('HeartGold Expanded: attendi due client 26.3',409);
    const canonical=hgRandomConfig(d.config.preset,r.config.engineHash);
    for(const k of Object.keys(canonical))if(d.config[k]!==canonical[k])fail('Configurazione HeartGold Expanded non valida',409);
    const clean={...canonical,presetHash:presetDigest(canonical.preset),rules:fixedRules()};
    c={...clean,fingerprint:hash(JSON.stringify(clean))};
   }else if(d.config?.expandedProfile===HG_PROFILE){
    const x=d.config;
    if(!expandedRoomTrial||!hgRequested(r)||r.capacity!==2||!r.fixedRules||x.mode!=='classic'||x.game!=='SoulSilver'||x.engine!=='original'||x.protocol!==ROOM_PROTOCOL||x.engineHash!==r.config.engineHash||x.baseSha!==HG_SHA||x.preset!=null||x.seed!=null||x.seedMode!=null)fail('HeartGold Expanded: configurazione non valida',409);
    const clean={mode:'classic',game:'SoulSilver',engine:'original',protocol:ROOM_PROTOCOL,engineHash:x.engineHash,baseSha:HG_SHA,expandedProfile:HG_PROFILE,rules:fixedRules()};
    c={...clean,fingerprint:hash(JSON.stringify(clean))};
    for(const member of r.players){delete member.seed;delete member.generationId;}
   }else if(d.config?.expandedProfile===EXPANDED_PROFILE){
    if(!expandedRoomTrial||!r.expandedRequested||!r.fixedRules||![2,3].includes(r.capacity)||d.config.engineHash!==r.config.engineHash||r.soul.manualLevelCap?.enabled||r.rareCandyEnabled)fail('Expanded: profilo o regole non compatibili',409);
    const canonical=expandedConfig(decodeRoomOptions(d.config.preset),r.config.engineHash,r.expandedGame||'Smeraldo');
    for(const k of Object.keys(canonical))if(d.config[k]!==canonical[k])fail('Configurazione Expanded non valida',409);
    const clean={...canonical,presetHash:presetDigest(canonical.preset),rules:fixedRules()};
    c={...clean,fingerprint:hash(JSON.stringify(clean))};
   }else if(d.config?.mode==='classic'){
    const x=d.config;
    if(!r.fixedRules||!p.classicSoulLinkClient||(!classicCRC(x.game)&&!['Platino','Nero','Nero 2'].includes(x.game))||x.protocol!==ROOM_PROTOCOL||!digest(x.baseSha)||x.engineHash!==r.config.engineHash)fail('Configurazione SoulLink classica non valida',409);
    if(x.preset!=null||x.presetName!=null||x.seed!=null||x.seedMode!=null)fail('La modalità classica non richiede un Randomizer');
    if(x.game==='SoulSilver'&&!p.soulSilverTrialClient)fail('SoulSilver: aggiorna il client',409);
    if(x.game==='Nero 2'&&!p.black2BootClient)fail('Nero 2: aggiorna il client',409);
    if(x.game==='Nero'&&!p.blackBootClient)fail('Nero: aggiorna il client',409);
    if(x.game==='Platino'&&!p.platinumBootClient)fail('Platino: aggiorna il client',409);
    const clean={mode:'classic',...(x.game==='SoulSilver'?{trial:true}:{}),...(x.game==='Platino'?{platinumBoot:true}:{}),...(x.game==='Nero'?{blackBoot:true}:{}),...(x.game==='Nero 2'?{black2Boot:true}:{}),game:x.game,engine:'original',protocol:ROOM_PROTOCOL,engineHash:x.engineHash,baseSha:x.baseSha,rules:fixedRules()};
    c={...clean,fingerprint:hash(JSON.stringify(clean))};
    for(const member of r.players){delete member.seed;delete member.generationId;}
   }else {c=config({...d.config,seed:newSeed(),rules:r.fixedRules?fixedRules():r.config.rules},r.editableRules===true);
    if(c.game==='Nero 2'&&r.fixedRules){if(!p.black2BootClient||c.seedMode!=='independent'||c.engine!=='zx'||Object.values(c.extras||{}).some(Boolean))fail('Nero 2: configurazione Randomizer non compatibile',409);const {fingerprint,...clean}=c;clean.black2Boot=true;c={...clean,fingerprint:hash(JSON.stringify({...clean,presetName:undefined}))};}
    if(c.game==='Nero'){if(!r.fixedRules||!p.blackBootClient||c.seedMode!=='independent'||c.engine!=='zx'||Object.values(c.extras||{}).some(Boolean))fail('Nero: configurazione Randomizer non compatibile',409);const {fingerprint,...clean}=c;clean.blackBoot=true;c={...clean,fingerprint:hash(JSON.stringify({...clean,presetName:undefined}))};}
    if(c.game==='Platino'){if(!r.fixedRules||!p.platinumBootClient||Object.values(c.extras||{}).some(Boolean))fail('Platino: configurazione Randomizer non compatibile',409);const {fingerprint,...clean}=c;clean.platinumBoot=true;c={...clean,fingerprint:hash(JSON.stringify({...clean,presetName:undefined}))};}
    if(c.game==='SoulSilver'){if(!r.fixedRules||!p.soulSilverTrialClient||!p.soulSilverRandomClient||Object.values(c.extras||{}).some(Boolean))fail('SoulSilver: configurazione Randomizer non compatibile',409);const {fingerprint,...clean}=c;clean.trial=true;c={...clean,fingerprint:hash(JSON.stringify({...clean,presetName:undefined}))};}
   }
   if(c.protocol!==ROOM_PROTOCOL||c.engineHash!==r.config.engineHash)fail('Motore incompatibile');
   if(r.fixedRules&&c.expandedProfile!==HG_PROFILE&&!['Smeraldo','Rosso Fuoco'].includes(c.game)&&!(c.game==='SoulSilver'&&c.trial===true)&&!(c.game==='Platino'&&c.platinumBoot===true)&&!(c.game==='Nero'&&c.blackBoot===true)&&!(c.game==='Nero 2'&&c.black2Boot===true))fail('Gioco non disponibile nelle nuove SoulLink');
   r.lobbyWildTracking=r.wildTracking;
   if(c.expandedProfile===HG_PROFILE){if(d.hgTracker264===1){if(!r.players.every(x=>x.hgTracker264===true))fail('HeartGold Expanded: attendi entrambi i client 26.4',409);r.hgTracker264=true;}else delete r.hgTracker264;r.manualTracker=false;r.wildTracking=false;delete r.soul.manualLevelCap;r.rareCandyEnabled=false;}
   // The pending lobby may already have a manual cap; FireRed uses it as display-only.
   if(c.game==='Platino'){if(!p.platinumManualCapClient)delete r.soul.manualLevelCap;r.rareCandyEnabled=false;r.manualTracker=false;r.wildTracking=false;}
   if(c.game==='Nero'||c.black2Boot===true){delete r.soul.manualLevelCap;r.rareCandyEnabled=false;r.manualTracker=false;r.wildTracking=false;}
   if(c.expandedProfile!==HG_PROFILE)delete r.hgTracker264;r.config=c;r.baseRom=c.baseSha;if(classic(r))r.rom=c.baseSha;r.pendingConfig=false;p.last=now();save();return {room:view(r,p)};
  }
  if(r.pendingConfig){
   if(op==='sync'){p.last=now();return {room:view(r,p)};}
   if(!['leave','close'].includes(op))fail('Attendi ROM e file Randomizer dell’host',409);
  }
  if(op==='tracker'){if(restoreLocked(r))fail('Ripristino in corso',409);manualCommand(r,p,d,now());save();return {room:view(r,p)};}
  if(op==='sync'){
   const s=snapshot(d.snapshot??null);const es=d.events??[];if(!Array.isArray(es)||es.length>30)fail('Troppi eventi');const ev=es.map(event);
   const accepted=!r.manualTracker&&!restoreLocked(r)&&(!(r.checkpoints?.restore?.phase==='released')||d.restoreEpoch===r.checkpoints.restore.id)&&r.started&&p.ready&&(independent(r)?p.ready.baseSha===r.baseRom:p.ready.sha===r.rom)&&r.config.game==='Smeraldo'&&s&&s.crc===p.ready.crc;
   // Invalid or absent optional display telemetry clears only this display channel.
   const rawTeam=d.teamLive;const team=dsTracker(r)&&rawTeam?.game===r.config.game&&rawTeam.version===1&&Array.isArray(rawTeam.party)&&rawTeam.party.length===0&&digest(rawTeam.romSha)&&int(rawTeam.frame,0,0xffffffff)&&int(rawTeam.sampleAge,0,PARTNER_LIVE_TTL-1)?{version:1,romSha:rawTeam.romSha,frame:rawTeam.frame,sampleAge:rawTeam.sampleAge,party:[]}:cleanPartnerTeam(rawTeam,hgTracker(r)),teamKey=r.code+':'+p.id;
   if(!restoreLocked(r)&&(!(r.checkpoints?.restore?.phase==='released')||d.restoreEpoch===r.checkpoints.restore.id)&&r.started&&p.ready&&team&&(dsTracker(r)?rawTeam.game===r.config.game&&(!hgTracker(r)||rawTeam.hgTracker264===1)&&team.party.every(m=>m.species<=maxDsSpecies(r.config.game,hgTracker(r)))&&(!blackBoot(r)||p.blackTrackerClient===true)&&(!black2Boot(r)||p.black2TrackerClient===true):!blackBoot(r)&&!black2Boot(r)&&GEN5_GAMES.has(r.config.game)&&!rawTeam.game)&&team.romSha===p.ready.sha&&(independent(r)?p.ready.baseSha===r.baseRom:p.ready.sha===r.rom)){if(dsTracker(r))ssDetails(team,rawTeam,hgTracker(r));liveTeams.set(teamKey,{team,at:now(),epoch:r.checkpoints?.restore?.id??null});}else liveTeams.delete(teamKey);
   p.last=now();const cap=d.capStatus,capLevel=x=>Number.isInteger(x)&&x>=0&&x<=100;p.capStatus=(!isExpandedRoom(r)||expandedRoomTrial&&(kanto?p.frlgCap254===true:p.expandedCapClient===true))&&(r.manualTracker||ptBoot(r)||blackLike(r)||ssTrial(r)&&p.sharedTracker226&&p.ready?.ssCapProfile===ssCapId)&&(!p.sharedTracker226||!blackBoot(r)||p.blackCapClient===true&&p.ready?.blackCapProfile==='black-irbi-exp-v1')&&(!black2Boot(r)||p.black2CapClient===true&&p.ready?.black2CapProfile==='black2-irei-exp-v1')&&r.started&&p.ready&&cap?.romSha===p.ready.sha&&cap.version===4&&capLevel(cap.limit)&&(cap.pending===null||capLevel(cap.pending))?{ready:cap.ready===true,limit:cap.limit,pending:cap.pending,version:4,at:now()}:null;p.manualConnected=r.manualTracker&&d.manualConnected===true;p.restoreReady=d.restoreReady===r.checkpoints?.restore?.id?d.restoreReady:null;p.snapshot=accepted?s:null;let changed=false;
   if((!isHgRoom(r)||hgTracker(r))&&p.id===r.host&&p.routeClient&&r.fixedRules&&r.started&&!restoreLocked(r)&&!r.checkpoints?.pending&&
      (r.checkpoints?.restore?.phase!=='released'||d.restoreEpoch===r.checkpoints.restore.id))
    changed=enterRouteMode(r);
   if(dsTracker(r)){const sample=liveTeams.get(teamKey)?.team;changed=ssRememberFaints(r,p,sample)||changed;
    if(p.sharedTracker226&&sample?.context?.location&&r.soul.ssZones?.[p.id]?.id!==sample.context.location.id){(r.soul.ssZones??={})[p.id]=sample.context.location;changed=true;}
    if(sample?.context&&rawTeam?.captureFlow===1&&!r.soul.ssFlow){r.soul.ssFlow=true;changed=true;}if(ssRecord(r,p,sample,now()))changed=true;if(moved(r,p,sample?.context?.location))changed=true;}if(dsTracker(r)&&!restoreLocked(r)&&ssAutoStarter(r,now()))changed=true;
   if(dsTracker(r)&&p.sharedTracker226&&!restoreLocked(r)){
    const order=dsModel(r,visibleTeam,ssWildEnabled(r),now()).soul.manualTracker.teamOrder;
    if(JSON.stringify(order)!==JSON.stringify(r.soul.ssTeamOrder||[])){r.soul.ssTeamOrder=order;changed=true;}
   }
   if(r.manualTracker&&r.started&&['Smeraldo','Rosso Fuoco'].includes(r.config.game)&&!restoreLocked(r)&&(!(r.checkpoints?.restore?.phase==='released')||d.restoreEpoch===r.checkpoints.restore.id)&&p.ready){if(d.manualState?.romSha===p.ready.sha){if(observeManualState(r,p,d.manualState,now()))changed=true;}else if(d.manualEncounter?.romSha===p.ready.sha&&observeManual(r,p,d.manualEncounter))changed=true;}
   const sampleKey=r.code+":"+p.id;const prior=bossSamples.get(sampleKey);
   const result=restoreLocked(r)?{}:observeBossVictory(r,p,accepted?s:null,prior,now());
   if(result.sample)bossSamples.set(sampleKey,result.sample);else bossSamples.delete(sampleKey);
   if(result.name){r.soul.log.push({id:r.soul.next++,at:now(),message:`${p.name}: vittoria rilevata automaticamente — ${result.name}.`});r.soul.log=r.soul.log.slice(-100);changed=true;}
   if(accepted){if(observeEmeraldCaptures(r,p,d.emeraldCaptures,now()))changed=true;if(observeWild(r,p,s,now()))changed=true;for(const e of ev){const key=p.id+':'+e.key;if(r.seen.includes(key))continue;r.seen.push(key);r.events.push({...e,player:p.id,name:p.name,at:now()});observeSoul(r,p,e,now());changed=true;}if(changed){r.events=r.events.slice(-150);r.seen=r.seen.slice(-2000);}}
   if(changed)save();
   if(checkpointTick(r,p,d,now()))save();
   return {room:view(r,p)};
  }
  if(op==='checkpoint'){if(r.recoveryRequired&&d.command==='restore-cancel')fail('Il recupero richiede il checkpoint di tutti i giocatori',409);if(typeof d.command==='string'&&d.command.startsWith('restore-')){restoreCommand(r,p,d,now());if(d.command==='restore-release'){
    const choice=r.checkpoints.restore.lobbyCap;
    if(choice){r.soul.manualLevelCap=choice;delete r.checkpoints.restore.lobbyCap;}
    delete r.recoveryRequired;
    if(r.capacity===3)for(const x of r.players){liveTeams.delete(r.code+':'+x.id);x.manualConnected=false;x.capStatus=null;}for(const k of bossSamples.keys())if(k.startsWith(r.code+':'))bossSamples.delete(k);}}else checkpointCommand(r,p,d,now());save();return {room:view(r,p)};}
  if(op==='soul'){if(restoreLocked(r))fail('Registro bloccato durante il ripristino',409);soulCommand(r,p,d,now());save();return {room:view(r,p)};}
  if(op==='reseed'){if(black2Boot(r)&&!p.black2BootClient)fail('Nero 2: aggiorna il client',409);if(blackBoot(r)&&!p.blackBootClient)fail('Aggiorna il client per Nero',409);if(ssRandom(r)&&!p.soulSilverRandomClient)fail('Aggiorna il client per SoulSilver randomizzato',409);if(!independent(r)||r.started||p.ready)fail('Non puoi rigenerare il seed di questa ROM');if(strict(r)){if(d.engineHash!==r.config.engineHash||p.engineHash!==r.config.engineHash)fail('Versione del motore diversa');p.generationId=hex(16);}assignSeed(r,p);p.last=now();save();return {room:view(r,p)};}
  if(op==='ready'){if(isHgRoom(r)&&(d.expandedProfile!==HG_PROFILE||!hgRandomRoom(r)&&d.sha!==HG_SHA||d.crc!==null))fail('HeartGold Expanded: build non verificata',409);if(isExpandedRoom(r)&&(!expandedRoomTrial||d.expandedProfile!==EXPANDED_PROFILE))fail('Client Expanded non compatibile',409);if(black2Boot(r)&&!p.black2BootClient)fail('Nero 2: aggiorna il client',409);if(blackBoot(r)&&!p.blackBootClient)fail('Aggiorna il client per Nero',409);if(ptBoot(r)&&!p.platinumBootClient)fail('Aggiorna il client per Platino',409);if(ssRandom(r)&&!p.soulSilverRandomClient)fail('Aggiorna il client per SoulSilver randomizzato',409);if(r.started)fail('Sessione già avviata');if(d.fingerprint!==r.config.fingerprint||!digest(d.sha)||!(d.crc===null||crc(d.crc)))fail('Verifica configurazione e ROM');if(classic(r)){if(!p.classicSoulLinkClient||d.sha!==r.baseRom||d.baseSha!==r.baseRom||d.engineHash!==r.config.engineHash||p.engineHash!==r.config.engineHash||!(isHgRoom(r)?d.crc===null&&d.sha===HG_SHA:classicCrcMatches(r.config.game,d.crc))||ssTrial(r)&&!p.soulSilverTrialClient)fail('Serve la stessa ROM originale verificata dell’host');p.ready={sha:d.sha,baseSha:d.baseSha,crc:d.crc,engineHash:d.engineHash,fingerprint:d.fingerprint,...(ssTrial(r)&&d.ssCapProfile===ssCapId?{ssCapProfile:ssCapId}:{}),...(ssTrial(r)&&d.ssCandyProfile===ssCandyId?{ssCandyProfile:ssCandyId}:{})};p.last=now();save();return {room:view(r,p)};}if(independent(r)){if(strict(r)){if(p.ready)fail('ROM già verificata');if(!p.generationId||d.generationId!==p.generationId||d.engineHash!==r.config.engineHash||d.presetHash!==r.config.presetHash||p.engineHash!==r.config.engineHash)fail('Generazione coordinata o preset non verificati');}if(!digest(d.baseSha)||d.seed!==p.seed||d.baseSha===d.sha)fail('Genera la ROM personale dalla copia originale con il seed assegnato');if(r.baseRom&&d.baseSha!==r.baseRom)fail('Carica la stessa versione originale degli altri giocatori');if(r.players.some(x=>x!==p&&x.ready?.sha===d.sha))fail('La ROM generata è identica a quella di un altro giocatore: cambia le opzioni di randomizzazione');r.baseRom??=d.baseSha;p.ready={sha:d.sha,crc:d.crc,baseSha:d.baseSha,...(ssTrial(r)&&d.ssCapProfile===ssCapId?{ssCapProfile:ssCapId}:{}),...(ssTrial(r)&&d.ssCandyProfile===ssCandyId?{ssCandyProfile:ssCandyId}:{}),...(strict(r)?{fingerprint:d.fingerprint,presetHash:d.presetHash,engineHash:d.engineHash,seed:d.seed,generationId:d.generationId}:{})};p.last=now();save();return {room:view(r,p)};}if(p.id===r.host){r.rom=d.sha;for(const x of r.players)if(x.ready?.sha!==r.rom||x.ready?.crc!==d.crc)x.ready=null;}else if(!r.rom||d.sha!==r.rom||d.crc!==r.players.find(x=>x.id===r.host)?.ready?.crc)fail('La ROM non coincide con quella verificata dall’host');p.ready={sha:d.sha,crc:d.crc};p.last=now();save();return {room:view(r,p)};}
  if(op==='start'){if(isHgRoom(r)&&(!r.players.every(x=>x.hgBoot262===true&&(!hgTracker(r)||x.hgTracker264===true)&&(!hgRandomRoom(r)||x.hgRandom263===true))||r.rareCandyEnabled||levelCapView(r).enabled))fail('HeartGold Expanded: attendi entrambi i client 26.2',409);if(kanto&&r.capacity===3&&!r.players.every(x=>x.frlgTrio256===true&&x.frlg253===true))fail('Rosso Fuoco Expanded: attendi tre client 25.6 aggiornati',409);if(kanto&&(levelCapView(r).enabled||r.rareCandyEnabled===true)&&(d.frlgCap254!==1||!r.players.every(x=>x.frlgCap254===true)))fail('Rosso Fuoco Expanded: aggiornare tutti i client alla 25.4',409);if(isExpandedRoom(r)&&r.capacity===3&&!r.players.every(x=>x.expandedTrio247===true&&checked(r,x)&&x.last!==null&&now()-x.last<8000))fail('Expanded: attendi tre client 24.7 online con ROM verificata',409);if(isExpandedRoom(r)&&(!expandedRoomTrial||![2,3].includes(r.capacity)))fail('Expanded: regole native non supportate',409);if(isExpandedRoom(r)&&r.rareCandyEnabled===true&&(r.players.length!==r.capacity||!r.players.every(x=>(kanto?x.frlgCap254===true:x.expandedCandyClient===true&&x.expandedCapClient===true)&&x.rareCandyClient===true&&x.last!==null&&now()-x.last<8000&&checked(r,x))))fail('Expanded: servono '+(r.capacity===3?'tutti e tre i client':'entrambi i client')+' 23.7 online con ROM verificata per le Caramelle Rare',409);if(isExpandedRoom(r)&&levelCapView(r).enabled&&!r.players.every(x=>(kanto?x.frlgCap254===true:x.expandedCapClient===true)&&x.last!==null&&now()-x.last<8000))fail('Expanded: servono '+(r.capacity===3?'tutti e tre i client':'entrambi i client')+' con il motore 23.6',409);if(r.fixedRules&&r.allowSharedPrimary===undefined&&!r.started)r.allowSharedPrimary=false;if(black2Boot(r)&&r.players.some(x=>x.black2TrackerClient===true)&&!r.players.every(x=>x.black2TrackerClient===true))fail('Nero 2: aggiorna entrambi i client per il tracker',409);if(black2Boot(r)&&!r.players.every(x=>x.black2BootClient===true))fail('Nero 2: aggiorna entrambi i client',409);if(black2Boot(r)&&r.rareCandyEnabled===true&&!r.players.every(x=>x.black2CandyClient===true&&x.black2CapClient===true&&x.ready?.black2CandyProfile==='black2-irei-candy-v1'&&x.ready?.black2CapProfile==='black2-irei-exp-v1'))fail('Nero 2: verifica locale Caramelle Rare non confermata da entrambi i giocatori',409);if(black2Boot(r)&&levelCapView(r).enabled&&!r.players.every(x=>x.black2CapClient===true&&x.ready?.black2CapProfile==='black2-irei-exp-v1'))fail('Nero 2: verifica locale del Level Cap non confermata da '+r.players.filter(x=>!x.black2CapClient||x.ready?.black2CapProfile!=='black2-irei-exp-v1').map(x=>x.name).join(', ')+'.',409);if(blackBoot(r)&&r.rareCandyEnabled===true&&!r.players.every(x=>x.blackCandyClient===true&&x.blackCapClient===true&&x.ready?.blackCandyProfile==='black-irbi-candy-v1'&&x.ready?.blackCapProfile==='black-irbi-exp-v1'))fail('Nero: verifica locale Caramelle Rare non confermata da entrambi i giocatori',409);if(blackBoot(r)&&levelCapView(r).enabled&&!r.players.every(x=>x.blackCapClient===true&&x.ready?.blackCapProfile==='black-irbi-exp-v1'))fail('Nero: verifica locale del Level Cap non confermata da '+r.players.filter(x=>!x.blackCapClient||x.ready?.blackCapProfile!=='black-irbi-exp-v1').map(x=>x.name).join(', ')+'.',409);if(blackBoot(r)&&r.players.some(x=>x.blackTrackerClient===true)&&!r.players.every(x=>x.blackTrackerClient===true))fail('Nero: aggiorna entrambi i client per il tracker',409);if(blackBoot(r)&&!r.players.every(x=>x.blackBootClient===true))fail('Nero: aggiorna entrambi i client',409);if(ptBoot(r)&&!r.players.every(x=>x.platinumBootClient===true))fail('Platino: aggiorna entrambi i client',409);if(ptBoot(r)&&r.rareCandyEnabled===true&&!r.players.every(x=>x.platinumCandyClient===true&&x.rareCandyClient===true))fail('Platino: aggiorna entrambi i client per le Caramelle Rare',409);if(ptBoot(r)&&levelCapView(r).enabled&&!r.players.every(x=>x.platinumCapClient===true))fail('Platino: aggiorna entrambi i client per il Level Cap',409);if(ssTrial(r)&&(!r.players.every(x=>x.soulSilverTrialClient===true&&(!ssRandom(r)||x.soulSilverRandomClient===true))))fail('SoulSilver: aggiorna entrambi i client',409);if(ssTrial(r)&&(levelCapView(r).enabled||r.rareCandyEnabled===true)){const label=levelCapView(r).enabled?'Level Cap':'Caramelle Rare';if(r.players.length!==r.capacity||r.players.some(x=>x.last===null||now()-x.last>=8000||!checked(r,x)))fail(label+': servono tutti i giocatori online con ROM pronta',409);const missing=r.players.filter(x=>x.soulSilverCapClient!==1||x.ready?.ssCapProfile!==ssCapId);if(missing.length)fail(label+': verifica locale non confermata da '+missing.map(x=>x.name).join(', ')+'.',409);if(r.rareCandyEnabled===true&&!ssCandyLobbyReady(r,now()))fail('Caramelle Rare: verifica locale non confermata da '+r.players.filter(x=>x.soulSilverCandyClient!==1||x.ready?.ssCandyProfile!==ssCandyId||x.rareCandyClient!==true).map(x=>x.name).join(', ')+'.',409);}if(!kanto&&r.config.game==='Rosso Fuoco'&&levelCapView(r).enabled&&!fireRedCapReady(r,now()))fail('Entrambi devono usare il FIX 20D.1 per il Level Cap manuale di Rosso Fuoco',409);if(p.id!==r.host)fail('Solo l’host può avviare',403);if(r.started)fail('Sessione già avviata');if(r.rareCandyEnabled===true&&(!['Smeraldo','Rosso Fuoco','SoulSilver','Platino','Nero','Nero 2'].includes(r.config.game)||!r.players.every(x=>x.rareCandyClient===true&&(kanto||r.config.game!=='Rosso Fuoco'||x.fireRedRareCandyClient===true))))fail('Entrambi devono usare il FIX Caramelle Rare prima di avviare',409);if(classic(r)&&!r.players.every(x=>x.classicSoulLinkClient===true))fail('Entrambi devono usare il client aggiornato per SoulLink classica',409);if(strict(r)&&(r.players.length!==r.capacity||r.players.some(x=>!checked(r,x))||(!classic(r)&&(new Set(r.players.map(x=>x.ready.sha)).size!==r.players.length||new Set(r.players.map(x=>x.seed)).size!==r.players.length))))fail('Tutti i posti devono avere una ROM personale con preset, motore e seed verificati');if(r.players.length<r.capacity||!(independent(r)?r.baseRom:r.rom)||r.players.some(x=>x.last===null||now()-x.last>=8000||!x.ready||(independent(r)?x.ready.baseSha!==r.baseRom:x.ready.sha!==r.rom)))fail(independent(r)?'Servono almeno 2 partecipanti online con ROM personali verificate':'Servono almeno 2 partecipanti online, con ROM identica verificata');if(r.runSlot&&!r.players.every(x=>x.runClient===1))fail('Aggiorna entrambi i client alla 22.0',409);
  armRun(r);r.started=true;save();return {room:view(r,p)};}
  if(op==='leave'){clearShinyCursor(r,p.id);liveTeams.delete(r.code+':'+p.id);p.checkpointReady=false;if(p.id===r.host){p.last=null;p.snapshot=null;return {room:null};}if(r.started||r.capacity===3&&r.runSlot){p.last=null;p.snapshot=null;}else{r.players=r.players.filter(x=>x!==p);save();}return {room:null};}
  if(op==='close'){if(p.id!==r.host)fail('Solo l’host può chiudere',403);if(r.started&&r.fixedRules)fail('Usa Salva e chiudi stanza: aggiornamento client richiesto',409);rooms.delete(r.code);recoveryCache.delete(r.code);for(const k of liveTeams.keys())if(k.startsWith(r.code+":"))liveTeams.delete(k);for(const k of bossSamples.keys())if(k.startsWith(r.code+":"))bossSamples.delete(k);save();return {room:null};}
  fail('Comando sconosciuto',404);
 }
 function execute(op,d){
  const result=executeCore(op,d);
  if(!recovery||!result.room||!['sync','checkpoint','recover'].includes(op)||d.recoveryClient!==1)return result;
  const r=rooms.get(result.room.code),item=r?.checkpoints?.history?.at(-1);
  if(!item||!r.started||r.defeat)return result;
  const id=item.id;let entry=recoveryCache.get(r.code);
  if(entry?.id!==id){const capsule=recovery.seal(r,item);entry={id,capsule};recoveryCache.set(r.code,entry);}
  result.room.recovery={id,available:!!entry.capsule,host:r.host===result.room.me};
  if(entry.capsule&&d.recoveryKnown!==id)result.recoveryCapsule={id,host:r.host===result.room.me,capsule:entry.capsule};
  return result;
 }
 const server=http.createServer(async(req,res)=>{const send=(status,value)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(value));};try{
  // Only the local app proxy speaks this API. Reject browser cross-site requests.
  if(req.method!=='POST'||req.url!=='/v1'||req.headers.origin||req.headers['content-type']!=='application/json'||req.headers['x-pokenexus-relay']!=='1')return send(403,{error:'Richiesta non consentita'});
  if(accessKey!==null&&(!/^[a-f0-9]{64}$/i.test(req.headers['x-pokenexus-access']||'')||!same(accessKey,req.headers['x-pokenexus-access'])))return send(403,{error:'Accesso relay negato'});
  let body='';for await(const chunk of req){body+=chunk;if(body.length>MAX_CAPSULE+10000){return send(413,{error:'Pacchetto troppo grande'});}}const {op,data}=JSON.parse(body);if(op!=='recover'&&body.length>100000)return send(413,{error:'Pacchetto troppo grande'});send(200,execute(op,data));
 }catch(e){send(e.status||400,{error:e.message});}});server.requestTimeout=10000;server.headersTimeout=5000;server.maxConnections=64;
 return {server,execute};
}
