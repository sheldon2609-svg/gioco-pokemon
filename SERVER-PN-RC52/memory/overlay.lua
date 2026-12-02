-- Experimental mGBA development canvas overlay, read-only. Relative tile projection.
-- The local player is assumed near (120,80); change these values if needed.
local Ghosts = {anchorX=120, anchorY=80, tick=0, last=-999, actors={}, buffer=''}
local colors={0xff5fe1ae,0xff81aaff,0xffffbf63,0xffe98fdb}
local font={A=0x5bed,B=0x6bae,C=0x7927,D=0x6b6e,E=0x79e7,F=0x79e4,G=0x796f,H=0x5bed,I=0x7497,J=0x124e,K=0x5bad,L=0x4927,M=0x5fed,N=0x5ffd,O=0x7b6f,P=0x7be4,Q=0x7b7b,R=0x7bed,S=0x79cf,T=0x7492,U=0x5b6f,V=0x5b6a,W=0x5bfd,X=0x5aad,Y=0x5a92,Z=0x72a7,['0']=0x7b6f,['1']=0x3497,['2']=0x73e7,['3']=0x73cf,['4']=0x5bc9,['5']=0x79cf,['6']=0x79ef,['7']=0x7249,['8']=0x7bef,['9']=0x7bcf,['-']=0x01c0,['_']=0x0007}
function Ghosts:setup()
 if self.layer then return true end
 if not canvas or not image or canvas:screenWidth()~=240 or canvas:screenHeight()~=160 then return false end
 self.layer=canvas:newLayer(240,160);if not self.layer then return false end
 self.layer:setPosition(0,0);self.painter=image.newPainter(self.layer.image);self.painter:setBlend(false);self.painter:setFill(true);self.painter:setStrokeWidth(0);return true
end
function Ghosts:clear()
 self.actors={};self.buffer='';self.last=-999
 if self.layer then self.painter:setFillColor(0);self.painter:drawRectangle(0,0,240,160);self.layer:update() end
end
function Ghosts:parse(line)
 if line~='PNX' and line:sub(1,4)~='PNX|' then return end
 local nextActors={};for record in line:gmatch('|([^|]+)') do
  local id,dx,dy,d,m,c,name=record:match('^(%x+),(-?%d+),(-?%d+),(%d),([01]),([0-3]),([%w _-]+)$')
  dx,dy,d,c=tonumber(dx),tonumber(dy),tonumber(d),tonumber(c)
  if id and #id==16 and dx and dy and d and d>=1 and d<=4 and math.abs(dx)<=8 and math.abs(dy)<=6 and #name<=12 then
   local x,y=self.anchorX+dx*16,self.anchorY+dy*16;local old=self.actors[id]
   if not old or math.abs(old.x-x)>48 or math.abs(old.y-y)>48 then old={x=x,y=y} end
   old.tx,old.ty,old.d,old.m,old.c,old.name=x,y,d,m=='1',c,name;nextActors[id]=old
  end
 end
 self.actors=nextActors;self.last=self.tick
end
function Ghosts:receive(peer)
 if not self:setup() then return end
 for i=1,8 do if not peer:hasdata() then break end;local chunk=peer:receive(2048);if type(chunk)~='string' or #chunk==0 then break end
  self.buffer=self.buffer..chunk;if #self.buffer>8192 then self:clear();break end
  while true do local at=self.buffer:find('\n',1,true);if not at then break end;local line=self.buffer:sub(1,at-1);self.buffer=self.buffer:sub(at+1);self:parse(line) end
 end
end
function Ghosts:rect(x,y,w,h,color)
 x,y=math.floor(x),math.floor(y);local right,bottom=math.min(240,x+w),math.min(160,y+h);x,y=math.max(0,x),math.max(0,y)
 if right>x and bottom>y then self.painter:setFillColor(color);self.painter:drawRectangle(x,y,right-x,bottom-y) end
end
function Ghosts:draw()
 self.tick=self.tick+1;if not self.layer then return end
 self.painter:setFillColor(0);self.painter:drawRectangle(0,0,240,160)
 if self.tick-self.last<75 then
  for _,a in pairs(self.actors) do
   a.x=a.x+(a.tx-a.x)*0.18;a.y=a.y+(a.ty-a.y)*0.18
   local x,y=math.floor(a.x),math.floor(a.y);local c=colors[a.c+1];local step=a.m and math.floor(self.tick/8)%2 or 0
   -- original tiny pixel avatar, not a copied Pokémon sprite
   self:rect(x-5,y-14,10,9,0xff20293c);self:rect(x-4,y-13,8,4,c);self:rect(x-3,y-9,6,4,0xffffd6aa)
   self:rect(x-5,y-5,10,6,c);self:rect(x-4,y+1,3,3+step,0xff20293c);self:rect(x+1,y+1,3,4-step,0xff20293c)
   if a.d==1 then self:rect(x-2,y-8,1,1,0xff20293c);self:rect(x+1,y-8,1,1,0xff20293c) elseif a.d==2 then self:rect(x-4,y-9,8,4,0xff20293c) elseif a.d==3 then self:rect(x-3,y-8,1,1,0xff20293c) else self:rect(x+2,y-8,1,1,0xff20293c) end
   local label=a.name:upper();local lx=x-math.floor(#label*4/2);self:rect(lx-1,y-22,#label*4+1,7,0xdd152033)
   for i=1,#label do local bits=font[label:sub(i,i)] or 0;for row=0,4 do for col=0,2 do if math.floor(bits/2^(14-row*3-col))%2==1 then self:rect(lx+(i-1)*4+col,y-21+row,1,1,0xffffffff) end end end end
  end
 end
 self.layer:update()
end
