import {randomBytes} from 'node:crypto';
// Only report encounters after a known field -> battle transition and two consistent reads.
export function createWildTracker({makeId=()=>randomBytes(16).toString('hex')}={}){
 let armed=false, current=null, previous=null, count=0;
 function reset(){armed=false;current=null;previous=null;count=0;}
 function update(s){
  if(!Object.hasOwn(s,'wild')){reset();return undefined;}
  if(!s.battle){armed=!!s.map;current=null;previous=null;count=0;return null;}
  if(!armed||!s.wild){if(!current){previous=null;count=0;}return null;}
  const w=s.wild,key=`${w.section}:${w.species}:${w.id}`;
  if(current)return current.key===key?current.value:null;
  if(key!==previous){previous=key;count=1;return null;}
  if(++count<2)return null;
  const value={section:w.section,species:w.species,id:makeId()};current={key,value};return value;
 }
 return {update,reset};
}
