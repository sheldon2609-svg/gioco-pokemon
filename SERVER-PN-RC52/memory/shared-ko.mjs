import {createHmac} from 'node:crypto';
import {CRC} from './emerald.mjs';
// Only the exact original ENG profile; no blind writes to custom layouts.
export function sharedKoTargets(room,token,local){
 if(!room?.started||room.config?.game!=='Smeraldo'||room.config?.rules?.sharedFaint!==true||local?.crc!==CRC||local.battle||!local.map||!Array.isArray(local.party)||!/^[a-f0-9]{64}$/.test(token||''))return [];
 const self=room.players?.find(p=>p.id===room.me);if(!self?.online||self.snapshot?.crc!==CRC||self.snapshotAge>=2200)return [];
 const ids=new Set((room.soul?.groups||[]).flatMap(g=>{const m=g.members?.[room.me];return m?.dead&&!m.failed&&typeof m.monId==='string'&&/^KO condiviso/.test(m.reason||'')?[m.monId]:[];}));
 const live=local.party.filter(m=>!m.egg&&m.hp>0);const targets=live.filter(m=>/^[a-f0-9]{16}$/.test(m.id)&&ids.has(createHmac('sha256',token).update(m.id).digest('hex')));
 // Do not force a full party wipe outside battle: manual handling required.
 return targets.length<live.length?targets.map(m=>m.id):[];
}
export function createSharedKo({now=Date.now,ttl=1800}={}){let room=null,token=null,at=0;return {clear(){room=null;token=null;},update(r,t,enabled){room=enabled?r:null;token=enabled?t:null;at=now();},line(local){const ids=now()-at<ttl?sharedKoTargets(room,token,local):[];return 'KO|'+local.frame+(ids.length?'|'+ids.join('|'):'')+'\n';}};}
