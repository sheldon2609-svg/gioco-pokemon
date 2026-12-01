// English Emerald v1.0 layout. Reference: pret/pokeemerald include/constants/flags.h
// SaveBlock1 + 0x1270, 0x12c bytes. Read only. Named flags are not a complete story plan.
export const BOSS_FLAGS=Object.freeze({rival103:0x82,rival104:0x7d,rivalRustboro:0xd3,wallyMauville:0xbe,mtChimney:0x8b,spaceCenter:0x75,wallyVictoryRoad:0x7e,gym1:0x4f0,gym2:0x4f1,gym3:0x4f2,gym4:0x4f3,gym5:0x4f4,gym6:0x4f5,gym7:0x4f6,gym8:0x4f7,elite1:0x4fb,elite2:0x4fc,elite3:0x4fd,elite4:0x4fe,champion:0x864});
export const validBossFlag=k=>typeof k==='string'&&Object.hasOwn(BOSS_FLAGS,k);
export function decodeBossFlags(raw){if(raw==null)return null;if(typeof raw!=='string'||! /^[a-f0-9]{600}$/i.test(raw))throw Error('Flag storia non validi');const b=Buffer.from(raw,'hex');return Object.keys(BOSS_FLAGS).filter(k=>{const f=BOSS_FLAGS[k];return !!(b[f>>3]&(1<<(f&7)));});}
export function validateBossFlags(flags){if(flags==null)return null;if(!Array.isArray(flags)||flags.length>Object.keys(BOSS_FLAGS).length||!flags.every(validBossFlag)||new Set(flags).size!==flags.length)throw Error('Indicatori boss non validi');return [...flags];}
