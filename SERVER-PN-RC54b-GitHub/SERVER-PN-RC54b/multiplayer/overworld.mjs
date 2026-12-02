// Ephemeral view: only data returned by the authenticated relay, never credentials or saves.
export function nearby(room){
 if(!room?.started||!Array.isArray(room.players))return [];
 const me=room.players.find(p=>p.id===room.me),s=me?.snapshot,m=s?.map;
 if(!me?.online||me.snapshotAge>=2200||!m||s.battle||m.direction==null)return [];
 return room.players.flatMap((p,i)=>{const a=p.snapshot,b=a?.map;if(p.id===room.me||!p.online||p.snapshotAge>=2200||!b||a.battle||b.direction==null||s.crc!==a.crc||b.group!==m.group||b.num!==m.num)return [];
 const dx=b.x-m.x,dy=b.y-m.y;if(!Number.isInteger(dx)||!Number.isInteger(dy)||Math.abs(dx)>64||Math.abs(dy)>64)return [];
 return [{id:p.id,name:p.name,dx,dy,x:b.x,y:b.y,direction:b.direction,moving:b.moving===true,color:i%4}];});
}
export function createOverlay({now=Date.now,ttl=1800}={}){
 let room=null,at=0,enabled=false;
 return {clear(){room=null;enabled=false;},update(r,allow){room=allow?r:null;enabled=allow===true;at=now();},line(local){
 if(!enabled||now()-at>=ttl||!room||!local?.map||local.battle||local.map.direction==null)return 'PNX\n';
 const me=room.players.find(p=>p.id===room.me)?.snapshot;
 if(!me||local.crc!==me.crc||local.map.group!==me.map?.group||local.map.num!==me.map?.num)return 'PNX\n';
 // Re-anchor to the newest LOCAL coordinates instead of the last relay poll.
 const elapsed=Math.max(0,now()-at);
 const current={...room,players:room.players.map(p=>p.id===room.me?{...p,snapshotAge:0,snapshot:{...me,map:local.map,battle:local.battle}}:{...p,snapshotAge:(p.snapshotAge??0)+elapsed})};
 const records=nearby(current).filter(p=>Math.abs(p.dx)<=8&&Math.abs(p.dy)<=6).slice(0,3).map(p=>[p.id,p.dx,p.dy,p.direction,p.moving?1:0,p.color,String(p.name).normalize('NFD').replace(/[^a-zA-Z0-9 _-]/g,'').slice(0,12)||'AMICO'].join(','));
 return 'PNX'+(records.length?'|'+records.join('|'):'')+'\n';
 }};
}
