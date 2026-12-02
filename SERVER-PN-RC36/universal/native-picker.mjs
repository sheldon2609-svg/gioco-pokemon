import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {readFile} from 'node:fs/promises';
const script=new URL('./pick-windows.ps1',import.meta.url);
let busy=false;
export async function nativePick(kind,{platform=process.platform,run=promisify(execFile),fallback}={}){if(!['rom','output','preset-open','preset-save'].includes(kind))throw Error('Tipo file sconosciuto');if(platform!=='win32')return fallback();if(busy)throw Error('Finestra di selezione già aperta');busy=true;try{const code='& {\n'+await readFile(script,'utf8')+'\n} '+kind;const {stdout}=await run('powershell.exe',['-NoProfile','-STA','-EncodedCommand',Buffer.from(code,'utf16le').toString('base64')],{windowsHide:true,timeout:600000,encoding:'utf8'});return {picked:stdout.replace(/\r?\n$/,'')||null};}catch(e){throw Error('Impossibile aprire Esplora file. Usa il caricamento manuale oppure la modalità desktop. '+e.message);}finally{busy=false;}}
