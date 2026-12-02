// Emerald English original battle structure, pret/pokeemerald symbols and pokemon.h.
const names=['normal','fighting','flying','poison','ground','rock','bug','ghost','steel',null,'fire','water','grass','electric','psychic','ice','dragon','dark'];
const speciesOk=n=>n>=1&&n<=251||n>=277&&n<=411;
export function decodeCombat(raw,battle){
 if(!battle||!raw||![2,4].includes(raw.count)||!Number.isInteger(raw.absent)||raw.absent<0||raw.absent>15||typeof raw.positions!=='string'||!/^[a-f0-9]{8}$/i.test(raw.positions)||typeof raw.mons!=='string'||raw.mons.length!==raw.count*176||!/^[a-f0-9]+$/i.test(raw.mons))return null;
 const positions=Buffer.from(raw.positions,'hex'),b=Buffer.from(raw.mons,'hex'),out=[],seen=new Set();
 for(let i=0;i<raw.count;i++){
  if(raw.absent&(1<<i))continue;
  const pos=positions[i];if(pos>=raw.count||seen.has(pos))return null;seen.add(pos);
  const o=i*88,species=b.readUInt16LE(o),level=b[o+42],hp=b.readUInt16LE(o+40),maxHp=b.readUInt16LE(o+44),types=[names[b[o+33]],names[b[o+34]]];
  if(!speciesOk(species)||!level||level>100||!maxHp||hp>maxHp||types.some(t=>!t)||(b[o+23]&64))continue;
  out.push({position:pos,side:pos%2?'enemy':'own',species,level,hp,maxHp,types:[...new Set(types)]});
 }
 return out.some(m=>m.side==='own')&&out.some(m=>m.side==='enemy')?out:null;
}
