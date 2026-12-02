-- Experimental opt-in, exact original English Emerald only. No ROM/save-file writes.
local SharedKO={buffer='',samples={}}
local function kohex(s)return (s:gsub('.',function(c)return string.format('%02x',string.byte(c))end))end
function SharedKO:clear() self.buffer='';self.samples={} end
function SharedKO:remember(frame,party,battle,hasMap)
 self.samples={};if not battle and hasMap then self.samples[frame]=party end
end
function SharedKO:apply(line)
 local f,ids=line:match('^KO|(%d+)(.*)$');f=tonumber(f);if not f or not self.samples[f] or ids=='' then return end
 if not emu or emu:platform()~=0 or kohex(emu:checksum(C.CHECKSUM.CRC32))~='1f1c08fb' or emu:read8(0x030026f9)%4>=2 then return end
 local age=emu:currentFrame()-f;if age<0 or age>45 then return end
 local wanted={};for id in ids:gmatch('|(%x+)') do if #id~=16 then return end;wanted[id]=true end
 local count=emu:read8(0x020244e9);if count<2 or count>6 then return end
 local ptr=emu:read32(0x03005d8c);if ptr<0x02000000 or ptr>0x0203fff8 or ptr%4~=0 then return end
 if kohex(emu:readRange(0x020244ec,count*100))~=self.samples[f] then return end
 local targets,healthy={},0
 for i=0,count-1 do
  local a=0x020244ec+i*100;local flags=emu:read8(a+19);local hp=emu:read16(a+86);local max=emu:read16(a+88)
  if flags%8==2 and max>0 and hp>0 and hp<=max then
   healthy=healthy+1;local id=string.format('%08x%08x',emu:read32(a),emu:read32(a+4));if wanted[id] then targets[#targets+1]=a+86 end
  end
 end
 if #targets==0 or #targets>=healthy then return end
 self.samples={};for _,a in ipairs(targets) do emu:write16(a,0) end
 console:log('PokeNexus: KO condiviso applicato alla squadra. Verifica prima di salvare.')
end
function SharedKO:receive(peer)
 for i=1,8 do if not peer:hasdata() then break end;local chunk=peer:receive(2048);if type(chunk)~='string' or #chunk==0 then break end
  self.buffer=self.buffer..chunk;if #self.buffer>8192 then self:clear();return end
  while true do local at=self.buffer:find('\n',1,true);if not at then break end;local line=self.buffer:sub(1,at-1);self.buffer=self.buffer:sub(at+1);self:apply(line) end
 end
end
