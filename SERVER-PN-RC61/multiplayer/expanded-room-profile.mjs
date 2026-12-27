const SHA='583d23dd3a6d11f49e4d0506eefc61115c411e271c89fd74041a46c3cb507496';
export function normalizeRunPreset(input){
 if(!input||typeof input!=='object'||Array.isArray(input)||Object.getPrototypeOf(input)!==Object.prototype)throw Error('Preset Expanded non valido');
 const allowed=['seed','starter','wild','legendary','regional'];
 if(Object.keys(input).some(k=>!allowed.includes(k)))throw Error('Opzione Expanded non supportata');
 if(typeof input.seed!=='string'||! /^-?\d{1,20}$/.test(input.seed))throw Error('Seed Expanded non valido');
 const preset={seed:input.seed,starter:false,wild:false,legendary:false,regional:false};
 for(const k of allowed.slice(1)){if(input[k]!==undefined&&typeof input[k]!=='boolean')throw Error('Opzione Expanded non valida');preset[k]=input[k]??false;}
 if(!preset.starter&&!preset.wild)throw Error('Seleziona almeno starter o incontri selvatici');
 return preset;
}
export const PROFILE='expanded-118-room-v1';
export const isExpandedRoom=r=>r?.config?.expandedProfile===PROFILE;
export function roomOptions(value){
 const normalized=normalizeRunPreset({seed:'0',...value});
 if(normalized.seed!=='0')throw Error('Il seed è assegnato dalla lobby');
 const {seed,...opts}=normalized;return opts;
}
export function encodeRoomOptions(value){return Buffer.from(JSON.stringify(roomOptions(value))).toString('base64');}
export function decodeRoomOptions(encoded){
 if(typeof encoded!=='string'||encoded.length>512)throw Error('Preset Expanded non valido');
 const opts=roomOptions(JSON.parse(Buffer.from(encoded,'base64').toString('utf8')));
 if(encodeRoomOptions(opts)!==encoded)throw Error('Preset Expanded non canonico');
 return opts;
}
export function expandedConfig(opts,engineHash){
 return {game:'Smeraldo',engine:'expansion',expandedProfile:PROFILE,protocol:'rc12',seedMode:'independent',baseSha:SHA,engineHash,presetName:'Expanded.json',preset:encodeRoomOptions(opts)};
}
