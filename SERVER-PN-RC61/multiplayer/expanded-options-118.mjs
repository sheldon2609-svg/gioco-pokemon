// Shared client/relay schema. V1 canonical JSON is immutable for old rooms.
const legacy=['starter','wild','legendary','regional'];
export const defaultsV2=Object.freeze({
 v:2,starter:true,wild:true,legendary:false,regional:false,generations:511,starterMode:'any',starter1:252,starter2:255,starter3:258,wildMode:'slot',wildMethods:15,wildLevels:0,similarStrength:false,
 stats:'none',statsFamily:false,growth:'none',types:'none',dualType:false,abilities:false,abilitiesFamily:false,hiddenAbilities:false,catchRate:0,
 evolution:'none',easierEvolutions:false,trainers:false,trainerLevels:0,trainerMoves:false,trainerItems:false,
 static:false,staticLevels:0,gifts:false,trades:false,tradeRequests:false,movePower:false,moveAccuracy:false,movePP:false,moveType:false,moveCategory:false,
 learnsets:false,eggMoves:false,tmMoves:false,tutorMoves:false,compatibility:'none',ground:false,hidden:false,groundTM:false,hiddenTM:false,giftItems:false,giftTM:false,shops:false,wildItems:false,pickup:false
});
export const boolKeys=Object.keys(defaultsV2).filter(k=>typeof defaultsV2[k]==='boolean');
const enums={starterMode:['any','basic','threeStage','custom'],wildMode:['slot','area','global'],stats:['none','shuffle','random'],growth:['none','medium','slowLegendary','slowStrong'],types:['none','random','family'],evolution:['none','random'],compatibility:['none','random','full']};
const integers={generations:[1,511],wildMethods:[1,15],starter1:[1,1025],starter2:[1,1025],starter3:[1,1025],wildLevels:[-50,100],staticLevels:[-50,100],catchRate:[0,255],trainerLevels:[-50,100]};
const work=['starter','wild','abilities','hiddenAbilities','easierEvolutions','trainers','trainerMoves','trainerItems','static','gifts','trades','tradeRequests','movePower','moveAccuracy','movePP','moveType','moveCategory','learnsets','eggMoves','tmMoves','tutorMoves','ground','hidden','groundTM','hiddenTM','giftItems','giftTM','shops','wildItems','pickup'];
export function hasRandomization(o){return o.v===2?work.some(k=>o[k])||['stats','growth','types','evolution','compatibility'].some(k=>o[k]!=='none')||o.catchRate>0||o.trainerLevels!==0||o.wildLevels!==0||o.staticLevels!==0:!!(o.starter||o.wild);}
export function normalizeRunPreset(input){
 if(!input||typeof input!=='object'||Array.isArray(input)||Object.getPrototypeOf(input)!==Object.prototype||typeof input.seed!=='string'||! /^-?\d{1,20}$/.test(input.seed))throw Error('Preset Expanded non valido');
 if(input.v===undefined){const p={seed:input.seed,starter:false,wild:false,legendary:false,regional:false};if(Object.keys(input).some(k=>k!=='seed'&&!legacy.includes(k)))throw Error('Opzione Expanded non supportata');for(const k of legacy){if(input[k]!==undefined&&typeof input[k]!=='boolean')throw Error('Opzione Expanded non valida');p[k]=input[k]??false;}if(!hasRandomization(p))throw Error('Seleziona almeno starter o incontri selvatici');return p;}
 if(input.v!==2||Object.keys(input).some(k=>k!=='seed'&&!Object.hasOwn(defaultsV2,k)))throw Error('Versione/opzione Expanded non supportata');
 const p={seed:input.seed,...defaultsV2};
 for(const k of Object.keys(defaultsV2)){if(k==='v'||input[k]===undefined)continue;const x=input[k];
  if(boolKeys.includes(k)?typeof x!=='boolean':enums[k]?!enums[k].includes(x):integers[k]?!Number.isInteger(x)||x<integers[k][0]||x>integers[k][1]:true)throw Error('Opzione Expanded non valida: '+k);p[k]=x;}
 if(p.starter&&p.starterMode==='custom'&&new Set([p.starter1,p.starter2,p.starter3]).size!==3)throw Error('Scegli tre starter diversi');
 if(!hasRandomization(p))throw Error('Seleziona almeno una randomizzazione');
 return p;
}
