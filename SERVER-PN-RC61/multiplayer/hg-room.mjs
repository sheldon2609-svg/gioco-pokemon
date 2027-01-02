import {normalizeRunPreset} from "./expanded-options-118.mjs";
// Independent boot-only identity; no DS memory layout or randomizer.
export const HG_PROFILE='hg-expanded-boot-v1';
export const HG_SHA='8ca9e587ae7070d0497fe61132e8e0366e1890d80e6820ad5c096aaa13a3bc96';
export const isHgRoom=r=>r?.config?.expandedProfile===HG_PROFILE;
export const hgRequested=r=>r?.expandedRequested===true&&r.expandedGame==='SoulSilver';
export const HG_RANDOM_REVISION='nx-hg-2631-v2';
export const hgRandomRoom=r=>isHgRoom(r)&&r.config.seedMode==='independent';
// Pure configuration validation; safe for the relay, no local ROM required.
export function hgRandomConfig(encoded,engineHash){
 if(typeof encoded!=='string'||encoded.length>8192)throw Error('Preset HeartGold Expanded non valido');
 const raw=JSON.parse(Buffer.from(encoded,'base64').toString('utf8'));
 const opts=normalizeRunPreset({seed:'0',...raw});
 if(opts.v!==3||opts.seed!=='0'||opts.pcItem)throw Error('Preset HeartGold Expanded non compatibile');
 const {seed,...value}=opts;
 if(Buffer.from(JSON.stringify(value)).toString('base64')!==encoded)throw Error('Preset non canonico');
 return {mode:'randomized',game:'SoulSilver',engine:'expansion',protocol:'rc12',engineHash,baseSha:HG_SHA,expandedProfile:HG_PROFILE,seedMode:'independent',presetName:'HeartGold-Expanded.json',preset:encoded,hgRevision:HG_RANDOM_REVISION};
}
