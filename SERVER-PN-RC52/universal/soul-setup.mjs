import fs from 'node:fs/promises';
import path from 'node:path';
import {makeDraft} from './room-policy.mjs';
import {readRandomizer} from './randomizer-file.mjs';
import {presetTransfer} from './presets.mjs';

// Local-only setup: the relay receives a validated canonical preset and hash, never a path or ROM.
export async function prepareSoulFiles({input,preset,command,engineHash,extras={}}){
 if(typeof input!=='string'||!path.isAbsolute(input)||!/^\.(gb|gbc|gba|nds)$/i.test(path.extname(input)))throw Error('Scegli una ROM originale valida.');
 if(typeof preset!=='string'||!path.isAbsolute(preset)||!['.rnqs','.pnr'].includes(path.extname(preset).toLowerCase()))throw Error('Scegli un file Randomizer .pnr o preset .rnqs.');
 const [romInfo,presetInfo]=await Promise.all([fs.stat(input),fs.stat(preset)]);
 if(!romInfo.isFile()||romInfo.size<192||romInfo.size>512*1024*1024)throw Error('Dimensione ROM non valida.');
 if(!presetInfo.isFile()||presetInfo.size<1||presetInfo.size>(path.extname(preset).toLowerCase()==='.pnr'?64000:36000))throw Error('File Randomizer non valido o troppo grande.');
 const complete=path.extname(preset).toLowerCase()==='.pnr'?await readRandomizer(preset,input):null;
 const encoded=complete?complete.preset:(await fs.readFile(preset)).toString('base64');
 const state=await command('open',[input]);
 if(!state.rom||!state.extension)throw Error('ROM non riconosciuta.');
 await presetTransfer(command,'load',encoded);
 const config=await makeDraft({input,command,engineHash,extras:complete?complete.extras:extras});
 if(complete&&(config.game!==complete.game||config.preset!==complete.preset))throw Error('File Randomizer incompatibile con il motore o il gioco.');
 if(config.preset.length>48000)throw Error('Preset troppo grande per la stanza.');
 const filename=complete?path.basename(preset,path.extname(preset))+'.rnqs':path.basename(preset);
 return {...config,presetName:filename.length<=120?filename:'pokenexus.rnqs'};
}
