// ROM family identification is separate from permission to read game memory.
import {inspectRom} from '../emulator/rom.mjs';
import {createHash} from 'node:crypto';
const GBA={AXV:'Rubino',AXP:'Zaffiro',BPE:'Smeraldo',BPR:'Rosso Fuoco',BPG:'Verde Foglia'};
const DS={ADA:'Diamante',APA:'Perla',CPU:'Platino',IPK:'HeartGold',IPG:'SoulSilver',IRB:'Nero',IRA:'Bianco',IRE:'Nero 2',IRD:'Bianco 2'};
export function compatibility(name,bytes){const m=inspectRom(name,bytes), sha1=createHash('sha1').update(bytes).digest('hex');let game=(m.system==='GBA'?GBA:DS)[m.code.slice(0,3)]??null;
 if(['GB','GBC'].includes(m.system)){game=({'POKEMON RED':'Rosso','POKEMON BLUE':'Blu','POKEMON YELLOW':'Giallo','POKEMON GOLD':'Oro','POKEMON SILVER':'Argento','PM_CRYSTAL':'Cristallo','POKEMON CRYSTAL':'Cristallo'})[m.title]??null;}
 const exact=sha1==='f3ae088181bf583e55daf962a92bb46f4f1d07b7';
 return {...m,game,sha1,memory:exact?'emerald-en-original':'manual-only',reason:exact?'Profilo Smeraldo ENG originale (da verificare in gioco).':'Nessun profilo RAM verificato per questa impronta. Usa registro manuale; Smeraldo ENG randomizzato richiede la procedura sperimentale dedicata.'};}
