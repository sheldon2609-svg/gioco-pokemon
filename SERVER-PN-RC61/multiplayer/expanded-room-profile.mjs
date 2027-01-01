const FRLG_SHA='3e66dd77cb1afa6d676f05a2f4914ccef2ea1cc5e7da4db67ae7f0cc835ab04d';
const SHA='583d23dd3a6d11f49e4d0506eefc61115c411e271c89fd74041a46c3cb507496';
import {normalizeRunPreset} from './expanded-options-118.mjs';
export {normalizeRunPreset};
export const PROFILE='expanded-118-room-v1';
export const isExpandedRoom=r=>r?.config?.expandedProfile===PROFILE;
export function roomOptions(value){
 const normalized=normalizeRunPreset({seed:'0',...value});
 if(normalized.seed!=='0')throw Error('Il seed è assegnato dalla lobby');
 const {seed,...opts}=normalized;return opts;
}
export function encodeRoomOptions(value){const opts=roomOptions(value);if(opts.trainerBossExtra===0)delete opts.trainerBossExtra;return Buffer.from(JSON.stringify(opts)).toString('base64');}
export function decodeRoomOptions(encoded){
 if(typeof encoded!=='string'||encoded.length>8192)throw Error('Preset Expanded non valido');
 const opts=roomOptions(JSON.parse(Buffer.from(encoded,'base64').toString('utf8')));
 if(encodeRoomOptions(opts)!==encoded)throw Error('Preset Expanded non canonico');
 return opts;
}
export function expandedConfig(opts,engineHash,game='Smeraldo'){
 if(!['Smeraldo','Rosso Fuoco'].includes(game)||game==='Rosso Fuoco'&&opts?.v!==3)throw Error('Profilo Expanded non valido');
 return {game,engine:'expansion',expandedProfile:PROFILE,protocol:'rc12',seedMode:'independent',baseSha:game==='Rosso Fuoco'?FRLG_SHA:SHA,engineHash,presetName:'Expanded.json',preset:encodeRoomOptions(opts)};
}
