// Level Cap A: room policy only. The actual EXP enforcement is a separate engine feature.
const valid=n=>Number.isInteger(n)&&n>=1&&n<=100;
const fail=(message,status=409)=>{throw Object.assign(Error(message),{status});};
export function levelCapView(r){
 const c=r.soul?.manualLevelCap;
 return {enabled:c?.enabled===true&&valid(c.limit),limit:c?.enabled===true&&valid(c.limit)?c.limit:null,revision:Number.isSafeInteger(c?.revision)&&c.revision>=0?c.revision:0,enforcement:'display-only'};
}
export function liveDsCapReady(r,now){
 return ['SoulSilver','Platino','Nero','Nero 2'].includes(r.config.game)&&r.players.length===(r.capacity??2)&&r.players.every(p=>
  p.sharedTracker226&&(r.config.game==='Nero'?p.blackCapClient===true&&p.ready?.blackCapProfile==='black-irbi-exp-v1':
   r.config.game==='Nero 2'?p.black2CapClient===true&&p.ready?.black2CapProfile==='black2-irei-exp-v1':
   r.config.game==='SoulSilver'?p.soulSilverCapClient===1&&p.ready?.ssCapProfile==='ss-ipge10-exp-v1':p.platinumCapClient===true)&&p.last!==null&&now-p.last<8000&&p.capStatus?.ready===true&&p.capStatus.version===4&&
  p.capStatus.limit===0&&p.capStatus.pending===null&&now-p.capStatus.at<8000);
}
export function setLevelCap(r,p,d,{lab=false,frlg=false,now=Date.now()}={}){
 if(p.id!==r.host)fail('Solo l’host può modificare il Level Cap',403);
 if(!r.fixedRules)fail('Crea una nuova stanza SoulLink per utilizzare il Level Cap');
 if(r.checkpoints?.pending||['prepare','apply','review'].includes(r.checkpoints?.restore?.phase))fail('Attendi la conclusione del checkpoint o del ripristino');
 if(!lab&&!frlg&&r.config.game==='Rosso Fuoco'&&d.enabled)fail('Level Cap non disponibile per Rosso Fuoco beta');
 const old=levelCapView(r);
 if(d.revision!==old.revision)fail('Level Cap aggiornato: attendi la sincronizzazione e riprova');
 if(typeof d.enabled!=='boolean'||(d.enabled?!valid(d.limit):d.limit!==null))fail('Inserisci un livello intero da 1 a 100',400);
 if(!lab&&r.started&&d.enabled!==old.enabled){
  if(!d.enabled)fail('Il Level Cap può essere disattivato soltanto prima della partita');
  if(!liveDsCapReady(r,now)&&((r.config.game!=='Smeraldo'&&!frlg)||r.players.length!==(r.capacity??2)||!r.players.every(x=>x.last!==null&&now-x.last<8000&&x.capStatus?.ready===true&&x.capStatus.version===4&&x.capStatus.limit===0&&x.capStatus.pending===null&&now-x.capStatus.at<8000)))fail('Per attivare il Level Cap in partita servono entrambi i motori aggiornati e pronti');
 }
 if(old.enabled===d.enabled&&old.limit===d.limit)return false;
 (r.soul??={}).manualLevelCap={enabled:d.enabled,limit:d.limit,revision:old.revision+1};
 return true;
}
