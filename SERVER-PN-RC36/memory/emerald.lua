-- PokeNexus 0.7.5: native mGBA 0.10+ read-only telemetry. No writes to game memory.
-- Download the configured script from the local monitor. It is valid for this server session.
local TOKEN = "__TOKEN__"
local PORT = 18767
local CRC = "1f1c08fb"
local ENABLE_OVERLAY = false
local ENABLE_SHARED_KO = false
local peer, ticks = nil, 0
local function hex(s) return (s:gsub('.',function(c) return string.format('%02x',string.byte(c)) end)) end
local function close() if peer then pcall(function() peer:close() end) end peer=nil; if ENABLE_OVERLAY then Ghosts:clear() end; if ENABLE_SHARED_KO then SharedKO:clear() end end
local function s16(x) if x>=32768 then return x-65536 end return x end
local function sample()
 if not emu or emu:platform()~=0 or hex(emu:checksum(C.CHECKSUM.CRC32))~=CRC then close(); return end
 local count=emu:read8(0x020244e9); if count>6 then return end
 local party=count==0 and "" or hex(emu:readRange(0x020244ec,count*100))
 local battle=emu:read8(0x030026f9)%4>=2
 local ptr=emu:read32(0x03005d8c)
 local map='null'
 if ptr>=0x02000000 and ptr<=0x0203fff8 and ptr%4==0 then
  local group,num=emu:read8(ptr+4),emu:read8(ptr+5)
  if group<128 and num<128 then
   local x,y=s16(emu:read16(ptr)),s16(emu:read16(ptr+2))
   local direction,moving='null','null'
   local obj=emu:read8(0x02037595)
   if not battle and obj<16 then
    local a=0x02037350+obj*36
    if emu:read8(a)%2==1 and emu:read8(a+2)%2==1 then
     local dir=emu:read8(a+24)%16
     if dir>=1 and dir<=4 then direction=tostring(dir) end
     local state=emu:read8(0x02037592)
     if state<=2 then moving=state==2 and 'true' or 'false' end
    end
   end
   map=string.format('{"group":%d,"num":%d,"x":%d,"y":%d,"direction":%s,"moving":%s}',group,num,x,y,direction,moving)
  end
 end
 -- gBattleTypeFlags, gEnemyParty, gMapHeader.regionMapSectionId (pret/pokeemerald symbols).
 local wild='null'
 if battle and map~='null' then
  local flags=emu:read32(0x02022fec)
  if flags==0 or flags==4 then
   local section=emu:read8(0x0203732c)
   local raw=emu:readRange(0x02024744,100)
   if section<255 and raw and #raw==100 then wild=string.format('{"section":%d,"enemy":"%s"}',section,hex(raw)) end
  end
 end
 -- Actual battlers (including switching and trainers); no RAM writes.
 local combat='null'
 if battle and emu:read8(0x0202433a)==0 then
  local n=emu:read8(0x0202406c)
  if n==2 or n==4 then
   local positions=emu:readRange(0x02024076,4)
   local mons=emu:readRange(0x02024084,n*88)
   if positions and #positions==4 and mons and #mons==n*88 then
    combat=string.format('{"count":%d,"absent":%d,"positions":"%s","mons":"%s"}',n,emu:read8(0x02024210),hex(positions),hex(mons))
   end
  end
 end
 local storage,captureRaw,key,storyFlags='null','null','null','null'
 if ptr>=0x02000000 and ptr<=0x02040000-0x139c and ptr%4==0 then
  local raw=emu:readRange(ptr+0x1270,300)
  if raw and #raw==300 then storyFlags='"'..hex(raw)..'"' end
 end
 local pc=emu:read32(0x03005d94)
 if pc>=0x02000000 and pc<=0x02040000-33604 and pc%4==0 and emu:read8(pc)<14 then
  local raw=emu:readRange(pc+4,33600)
  if raw and #raw==33600 then storage='"'..hex(raw)..'"' end
 end
 local ptr2=emu:read32(0x03005d90)
 if ptr>=0x02000000 and ptr<=0x02040000-0x169c and ptr%4==0 and ptr2>=0x02000000 and ptr2<=0x02040000-0xb0 and ptr2%4==0 then
  captureRaw=tostring(emu:read32(ptr+0x159c+11*4));key=tostring(emu:read32(ptr2+0xac))
 end
 if ENABLE_SHARED_KO then SharedKO:remember(emu:currentFrame(),party,battle,map~='null') end
 local msg=string.format('{"token":"%s","profile":"emerald-en-original","crc":"%s","frame":%d,"count":%d,"party":"%s","battle":%s,"map":%s,"storage":%s,"captureRaw":%s,"key":%s,"storyFlags":%s,"overlay":%s,"sharedKo":%s,"wild":%s,"combat":%s}\n',TOKEN,CRC,emu:currentFrame(),count,party,tostring(battle),map,storage,captureRaw,key,storyFlags,tostring(ENABLE_OVERLAY and Ghosts:setup() or false),tostring(ENABLE_SHARED_KO),wild,combat)
 if not peer then peer=socket.connect('127.0.0.1',PORT); if not peer then return end end
 local offset=1
 while offset<=#msg do
  local chunk=msg:sub(offset,offset+8191)
  local sent=peer:send(chunk)
  if type(sent)~="number" or sent<=0 or sent>#chunk then close(); return end
  offset=offset+sent
 end
end
callbacks:add('frame',function()
 ticks=ticks+1
 if ENABLE_SHARED_KO and peer then local ok=pcall(function() SharedKO:receive(peer) end);if not ok then close() end end
 if ENABLE_OVERLAY then local ok=pcall(function() if peer then Ghosts:receive(peer) end; Ghosts:draw() end);if not ok then pcall(function() Ghosts:clear() end);ENABLE_OVERLAY=false;console:log("Overlay non compatibile: resta attiva la telemetria.") end end
 if ticks%15~=0 then return end
 -- Local connection retries at most once per 60 frames; close on error.
 if not peer and ticks%60~=0 then return end
 local ok=pcall(sample); if not ok then close() end
end)
console:log(ENABLE_SHARED_KO and 'PokeNexus: KO condiviso sperimentale abilitato, solo Smeraldo ENG originale.' or 'PokeNexus: telemetria sola lettura. Layout Emerald inglese; apri la pagina Monitor locale.')
