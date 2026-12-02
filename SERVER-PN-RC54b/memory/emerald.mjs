import {decodeCombat} from './combat.mjs';
import {decodeBossFlags} from './bossflags.mjs';
// Read-only decoder of the original English Emerald party structure (100 bytes per entry).
// Layout: pret/pokeemerald include/pokemon.h; symbols: gPlayerParty, gSaveBlock1Ptr.
export const PROFILE='emerald-en-original';
export const CRC='1f1c08fb';
const orders=['GAEM','GAME','GEAM','GEMA','GMAE','GMEA','AGEM','AGME','AEGM','AEMG','AMGE','AMEG','EGAM','EGMA','EAGM','EAMG','EMGA','EMAG','MGAE','MGEA','MAGE','MAEG','MEGA','MEAG'];
export function decodeBoxMon(bytes){
 if(!(bytes instanceof Uint8Array)||bytes.length!==80)throw Error('Dimensione Pokémon errata');
 const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),pid=d.getUint32(0,true),ot=d.getUint32(4,true),key=(pid^ot)>>>0;
 if((bytes[19]&1)||!(bytes[19]&2))throw Error('Slot senza specie o Bad Egg');
 const dec=new Uint8Array(48),v=new DataView(dec.buffer);for(let i=0;i<48;i+=4)v.setUint32(i,(d.getUint32(32+i,true)^key)>>>0,true);
 let checksum=0;for(let i=0;i<48;i+=2)checksum=(checksum+v.getUint16(i,true))&65535;
 if(checksum!==d.getUint16(28,true))throw Error('Checksum Pokémon non valido');
 const order=orders[pid%24],g=order.indexOf('G')*12,m=order.indexOf('M')*12;
 const species=v.getUint16(g,true),egg=!!(v.getUint32(m+4,true)&0x40000000)||!!(bytes[19]&4);
 if(!((species>=1&&species<=251)||(species>=277&&species<=411)))throw Error('Valori Pokémon non plausibili');
 return {id:pid.toString(16).padStart(8,'0')+ot.toString(16).padStart(8,'0'),species,egg,metLocation:dec[m+1],heldItem:v.getUint16(g+2,true)};
}
export function decodeMon(bytes){
 if(!(bytes instanceof Uint8Array)||bytes.length!==100)throw Error('Dimensione Pokémon errata');
 const m=decodeBoxMon(bytes.subarray(0,80)),d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),level=bytes[84],hp=d.getUint16(86,true),maxHp=d.getUint16(88,true);
 if(level<1||level>100||maxHp<1||hp>maxHp)throw Error('Valori Pokémon non plausibili');
 return {...m,level,hp,maxHp,status:d.getUint32(80,true)};
}
const integer=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max;
export function decodeSnapshot(p,allowedCrc=CRC){
 if(!p||p.profile!==PROFILE||p.crc!==allowedCrc||!integer(p.frame,0,0xffffffff)||!integer(p.count,0,6)||typeof p.party!=='string'||p.party.length!==p.count*200||!/^[a-f0-9]*$/i.test(p.party)||typeof p.battle!=='boolean')throw Error('Pacchetto incompatibile');
 let map=null;if(p.map!==null){const m=p.map;if(!m||!integer(m.group,0,127)||!integer(m.num,0,127)||!integer(m.x,-32768,32767)||!integer(m.y,-32768,32767)||!(m.direction===null||integer(m.direction,1,4))||!(m.moving===null||typeof m.moving==='boolean'))throw Error('Mappa non valida');map={group:m.group,num:m.num,x:m.x,y:m.y,direction:m.direction,moving:m.moving};}
 const party=[];for(let i=0;i<p.count;i++)party.push({...decodeMon(Buffer.from(p.party.slice(i*200,(i+1)*200),'hex')),slot:i+1});
 if(new Set(party.map(m=>m.id)).size!==party.length)throw Error('Identità Pokémon duplicate: campione ambiguo');
 let boxes=null, captures=null;
 if(p.storage!==undefined&&p.storage!==null){
  if(typeof p.storage!=='string'||p.storage.length!==420*160||!/^[a-f0-9]+$/i.test(p.storage))throw Error('PC non valido');
  const b=Buffer.from(p.storage,'hex');boxes=[];
  for(let i=0;i<420;i++){const slot=b.subarray(i*80,i*80+80);if(slot[19]&1)throw Error('Bad Egg nel PC');if(!(slot[19]&2))continue;boxes.push({...decodeBoxMon(slot),box:Math.floor(i/30)+1,slot:i%30+1});}
  if(new Set([...party,...boxes].map(m=>m.id)).size!==party.length+boxes.length)throw Error('Identità duplicate fra squadra e PC');
 }
 if(p.captureRaw!==undefined&&p.captureRaw!==null){if(!integer(p.captureRaw,0,0xffffffff)||!integer(p.key,0,0xffffffff))throw Error('Contatore non valido');captures=(p.captureRaw^p.key)>>>0;if(captures>0xffffff)throw Error('Contatore non plausibile');}
 let wild=null;
 if(p.wild!=null&&p.battle&&map&&integer(p.wild.section,0,254)&&typeof p.wild.enemy==='string'&&/^[a-f0-9]{200}$/i.test(p.wild.enemy)){
  try{const m=decodeMon(Buffer.from(p.wild.enemy,'hex'));if(!m.egg)wild={section:p.wild.section,species:m.species,id:m.id};}catch{}
 }
 return {...(Object.hasOwn(p,'combat')?{combat:decodeCombat(p.combat,p.battle)}:{}),...(Object.hasOwn(p,'wild')?{wild}:{}),profile:allowedCrc===CRC?PROFILE:'emerald-en-custom-experimental',crc:allowedCrc,frame:p.frame,battle:p.battle,map,party,boxes,captures,...(p.storyFlags!=null?{bossFlags:decodeBossFlags(p.storyFlags)}:{})};
}
// Diagnostics only: not confirmed captures or enforceable SoulLink events.
export function compareSnapshots(prev,next){
 if(!prev||next.frame<=prev.frame)return [];
 const old=new Map(prev.party.map(m=>[m.id,m])),events=[];
 for(const m of next.party){const a=old.get(m.id);if(!a){events.push({type:'party-added',species:m.species});continue;}if(!a.egg&&!m.egg&&a.hp>0&&m.hp===0)events.push({type:'ko-observed',species:m.species});if(a.species!==m.species&&!a.egg&&!m.egg)events.push({type:'species-changed',species:m.species,previous:a.species});}
 return events;
}
