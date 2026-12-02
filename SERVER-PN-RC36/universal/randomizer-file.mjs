import fs from 'node:fs/promises';
import path from 'node:path';
import {validateExtras} from './extra-items.mjs';
import {sha256,gameName} from './room-policy.mjs';
import {presetTransfer} from './presets.mjs';
export const FORMAT='pokenexus-randomizer-v1';
export function parseRandomizer(text){
 const o=JSON.parse(text);
 if(o?.format!==FORMAT||typeof o.game!=='string'||!o.game||!/^[a-f0-9]{64}$/.test(o.baseSha||'')||typeof o.preset!=='string'||o.preset.length>48000||!/^[A-Za-z0-9+/]+={0,2}$/.test(o.preset)||Buffer.from(o.preset,'base64').toString('base64')!==o.preset||!Buffer.from(o.preset,'base64').length)throw Error('File Randomizer non valido');
 return {format:FORMAT,game:o.game,baseSha:o.baseSha,preset:o.preset,extras:validateExtras(o.extras)};
}
export async function exportRandomizer({input,command,extras}){
 const state=await command('state'),game=gameName(state.rom);
 if(!game)throw Error('Gioco non supportato');
 const {encoded}=await presetTransfer(command,'save');
 return parseRandomizer(JSON.stringify({format:FORMAT,game,baseSha:sha256(await fs.readFile(input)),preset:encoded,extras:validateExtras(extras||{})}));
}
export async function readRandomizer(file,input){
 if(!path.isAbsolute(file)||path.extname(file).toLowerCase()!=='.pnr')throw Error('Scegli un file Randomizer .pnr');
 const st=await fs.stat(file);
 if(!st.isFile()||st.size>64000)throw Error('File Randomizer troppo grande');
 const config=parseRandomizer(await fs.readFile(file,'utf8'));
 if(sha256(await fs.readFile(input))!==config.baseSha)throw Error('La ROM originale non corrisponde al file Randomizer (lingua o revisione diversa).');
 return config;
}
