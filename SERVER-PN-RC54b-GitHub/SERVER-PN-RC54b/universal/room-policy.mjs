import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {presetTransfer} from './presets.mjs';
import {validateExtras} from './extra-items.mjs';
export const ROOM_PROTOCOL='rc12';
export const sha256=b=>createHash('sha256').update(b).digest('hex');
export const presetDigest=preset=>sha256(Buffer.from(preset,'base64'));
export const engineFiles=['universal/engine/PokeRandoZX.jar','universal/java/NexusControls.class','universal/java/NexusZX.class','universal/java/NexusZX$1.class','universal/room-rom.mjs','universal/room-policy.mjs','universal/extra-items.mjs','universal/emerald-engine.mjs','universal/presets.mjs','universal/controls.mjs'];
export async function engineDigest(root){const h=createHash('sha256');for(const file of engineFiles){h.update(file+'\0');h.update(sha256(await fs.readFile(path.join(root,file))));}return h.digest('hex');}
const names=[['black 2','Nero 2'],['white 2','Bianco 2'],['fire red','Rosso Fuoco'],['leaf green','Verde Foglia'],['heart gold','HeartGold'],['soul silver','SoulSilver'],['emerald','Smeraldo'],['ruby','Rubino'],['sapphire','Zaffiro'],['diamond','Diamante'],['pearl','Perla'],['platinum','Platino'],['black','Nero'],['white','Bianco'],['crystal','Cristallo'],['gold','Oro'],['silver','Argento'],['yellow','Giallo'],['red','Rosso'],['blue','Blu']];
export function gameName(name){const n=String(name||'').toLowerCase().replace(/pok[eé]mon\s*/g,'').replace(/firered/g,'fire red').replace(/leafgreen/g,'leaf green').replace(/heartgold/g,'heart gold').replace(/soulsilver/g,'soul silver').trim();return names.find(([key])=>n===key||n.startsWith(key+' ' )||n.startsWith(key+'('))?.[1]??null;}
export async function makeDraft({input,command,extras,engineHash}){if(!input)throw Error('Carica la ROM originale nel Randomizer.');const state=await command('state');const game=gameName(state.rom);if(!game)throw Error('Gioco non supportato nelle stanze coordinate.');const {encoded}=await presetTransfer(command,'save');return {game,engine:'zx',seedMode:'independent',protocol:ROOM_PROTOCOL,engineHash,baseSha:sha256(await fs.readFile(input)),presetName:'pokenexus.rnqs',preset:encoded,extras:validateExtras(extras||{})};}
export async function verifyAppliedPreset(command,preset){const {encoded}=await presetTransfer(command,'save');if(encoded!==preset)throw Error('Il motore ha modificato le impostazioni del preset: generazione bloccata. Ricrea la stanza con una configurazione compatibile.');return presetDigest(encoded);}
