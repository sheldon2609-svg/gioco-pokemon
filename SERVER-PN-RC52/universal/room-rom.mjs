import fs from 'node:fs/promises';import path from 'node:path';import {createHash,randomBytes} from 'node:crypto';import {crc32} from './emerald-engine.mjs';import {presetTransfer} from './presets.mjs';import {ROOM_PROTOCOL,verifyAppliedPreset,gameName} from './room-policy.mjs';import {runWithExtras} from './extra-items.mjs';
export const freshSeed=()=>randomBytes(8).readBigInt64BE().toString();
const sha=b=>createHash('sha256').update(b).digest('hex');
export async function generateRoomRom({room,input,command,engineHash,outputDir=null}){
 const locked=room.config.protocol===ROOM_PROTOCOL;if(locked&&(engineHash!==room.config.engineHash||!room.generationId))throw Error('Motore o tentativo di generazione non valido');
 if(room.started||room.config.seedMode!=='independent'||room.config.engine!=='zx'||typeof room.playerSeed!=='string')throw Error('Stanza non disponibile per la generazione personale');
 if(typeof input!=='string'||!path.isAbsolute(input)||!/^\.(gb|gbc|gba|nds)$/i.test(path.extname(input)))throw Error('Scegli una ROM originale');
 const info=await fs.stat(input);if(!info.isFile()||info.size<192||info.size>512*1024*1024)throw Error('Dimensione ROM non valida');
 const original=await fs.readFile(input),baseSha=sha(original);if(room.baseRom&&room.baseRom!==baseSha)throw Error('Serve la stessa versione originale della ROM usata dagli altri partecipanti');
 const state=await command('open',[input]);if(!state.rom||!state.extension)throw Error('ROM non riconosciuta');
 if(locked&&gameName(state.rom)!==room.config.game)throw Error('Gioco differente da quello della stanza');
 await presetTransfer(command,'load',room.config.preset);
 const presetHash=locked?await verifyAppliedPreset(command,room.config.preset):null;
 if(outputDir)await fs.mkdir(outputDir,{recursive:true});
 const output=outputDir?path.join(outputDir,'SoulLink-'+room.code+'-'+room.playerSeed+state.extension):input.slice(0,-path.extname(input).length)+'-SoulLink-'+room.code+'-'+room.playerSeed+state.extension;
 // A retry never overwrites a file; create a fresh name in the same folder.
 const unique=await fs.access(output).then(()=>output.slice(0,-state.extension.length)+'-'+randomBytes(4).toString('hex')+state.extension,()=>output);
 const result=await runWithExtras({input,output:unique,seed:room.playerSeed,extras:room.config.extras||{},command});
 const bytes=await fs.readFile(unique);const digest=sha(bytes);if(digest===baseSha)throw Error('La randomizzazione non ha cambiato la ROM. Attiva le opzioni Pokémon casuali.');
 const crc=room.config.game==='Smeraldo'&&bytes.length===16777216&&bytes.toString('ascii',0xac,0xb0)==='BPEE'?crc32(bytes).toString(16).padStart(8,'0'):null;
 if(locked&&sha(await fs.readFile(input))!==baseSha)throw Error('La ROM originale è cambiata durante la generazione');
 return {path:unique,...(locked?{presetHash,engineHash,generationId:room.generationId}:{}),seed:room.playerSeed,baseSha,sha:digest,crc,fingerprint:room.config.fingerprint,message:result.message};
}
