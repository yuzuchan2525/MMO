import {WIDTH,HEIGHT,TILE,COLS,ROWS,JOBS,START,GATE,TOWN,ZONES,RECALL,DUEL} from './data.mjs';
import {masteryTier} from './mastery.mjs';
import {BOSS_MECHANICS} from './boss-mechanics.mjs';
const TAU=Math.PI*2;
const sealArt=new Map([
 ['bell',3],['oath',4],['flame',5],
 ['tide-low',4],['tide-high',4],
 ['orbit-north',4],['orbit-south',4],['orbit-eye',5],
 ['ash-north',4],['ash-south',4],['maze-east',5],['maze-north',5],['maze-south',5],
 ['keep-moon',5],['keep-sword',4],['keep-crown',3],
 ['crown-east',3],['crown-west',3],['dome-north',5],['dome-south',5],['dome-center',4]
]);
export class Renderer{
 constructor(canvas,mini){this.c=canvas;this.g=canvas.getContext('2d',{alpha:false});this.m=mini;this.mg=mini.getContext('2d');this.images={};this.fx=[];this.particles=[];this.texts=[];this.shake=0;this.wide=true;this.lite=matchMedia('(prefers-reduced-motion: reduce), (pointer: coarse)').matches;this.resize();}
 async load(){await Promise.all(['heroes','enemies','court','icons','blind','dungeon-props','town','crypt','coast','spire','story-atlas','chapter-bosses'].map(async key=>{const im=new Image();im.src='assets/'+key+'.webp';await im.decode();this.images[key]=['dungeon-props','story-atlas','chapter-bosses'].includes(key)?this.cleanProps(im):im;}));}
 resize(){this.w=innerWidth;this.h=innerHeight;this.dpr=Math.min(devicePixelRatio||1,matchMedia('(pointer: coarse)').matches?1.5:2);this.c.width=this.w*this.dpr;this.c.height=this.h*this.dpr;this.zoom=this.w<600?.85:1;}
 event(e){
  if(e.type==='float'){this.texts.push({...e,life:1});return;}
  if(e.type!=='fx')return;
  this.fx.push({...e,life:e.duration||.65,max:e.duration||.65});
  if(!this.lite){
   if(e.kind==='ultimate')this.shake=Math.max(this.shake,e.ascended?13:6);
   else if(['hurt','nova','level','mechanic'].includes(e.kind))this.shake=Math.max(this.shake,e.kind==='nova'?10:e.kind==='mechanic'?7:5);
  }
  const count=this.lite?5:e.ascended?116:e.kind==='nova'||e.kind==='ultimate'?65:24;
  for(let i=0;i<count;i++){
   const angle=Math.random()*TAU,speed=30+Math.random()*(e.ascended?540:180);
   this.particles.push({x:e.x,y:e.y,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed,
    life:.4+Math.random()*(e.ascended?1.3:.6),color:e.color});
  }
  if(this.particles.length>300)this.particles.splice(0,this.particles.length-300);
 }
 circle(x,y,r,color,width=1){const g=this.g;g.strokeStyle=color;g.lineWidth=width;g.beginPath();g.arc(x,y,Math.max(0,r),0,TAU);g.stroke();}
 light(x,y,r,color,alpha=.35){const g=this.g;g.save();g.globalCompositeOperation='screen';g.globalAlpha=alpha;const gr=g.createRadialGradient(x,y,0,x,y,r);gr.addColorStop(0,color);gr.addColorStop(1,'transparent');g.fillStyle=gr;g.fillRect(x-r,y-r,2*r,2*r);g.restore();}
 mechanicZones(zones,color,progress,impact=false){
  const g=this.g;
  g.save();
  g.fillStyle=color+(impact?'55':'45');
  g.strokeStyle=color;
  g.lineWidth=3;
  for(const shape of zones){
   const {x,y,r}=shape;
   if(shape.kind==='collapse'){
    g.save();
    for(const safe of shape.safes){
     g.beginPath();
     g.rect(0,0,WIDTH,HEIGHT);
     g.moveTo(safe.x+r,safe.y);
     g.arc(safe.x,safe.y,r,0,TAU);
     g.clip('evenodd');
    }
    g.fillRect(0,0,WIDTH,HEIGHT);
    g.restore();
    for(const safe of shape.safes){
     this.circle(safe.x,safe.y,r,'#a6fff2',4);
     this.circle(safe.x,safe.y,r*(.66+progress*.27),'#a6fff2',2);
    }
    g.strokeStyle=color;
    continue;
   }
   if(shape.kind==='beam'){
    g.lineCap='round';
    g.lineWidth=r*2;
    g.strokeStyle=g.fillStyle;
    g.beginPath();g.moveTo(x,y);g.lineTo(shape.x2,shape.y2);g.stroke();
    g.lineWidth=2;
    g.strokeStyle=color;
    const angle=Math.atan2(shape.y2-y,shape.x2-x),nx=-Math.sin(angle)*r,ny=Math.cos(angle)*r;
    g.beginPath();
    g.moveTo(x+nx,y+ny);g.lineTo(shape.x2+nx,shape.y2+ny);
    g.arc(shape.x2,shape.y2,r,angle+Math.PI/2,angle-Math.PI/2,true);
    g.lineTo(x-nx,y-ny);
    g.arc(x,y,r,angle-Math.PI/2,angle+Math.PI/2,true);
    g.stroke();
    continue;
   }
   g.beginPath();
   if(shape.kind==='sector'){
    g.moveTo(x,y);g.arc(x,y,r,shape.angle-shape.arc,shape.angle+shape.arc);g.closePath();
   }else{
    g.arc(x,y,r,0,TAU);
    if(shape.inner){g.moveTo(x+shape.inner,y);g.arc(x,y,shape.inner,0,TAU);}
   }
   g.fill('evenodd');g.stroke();
   if((shape.kind==='circle'||shape.kind==='stack')&&!impact)this.circle(x,y,r*(.25+progress*.65),color,2);
  }
  g.restore();
 }
 sigil(x,y,r,color,t){const g=this.g;g.save();g.translate(x,y);g.scale(1,.6);g.rotate(t);this.circle(0,0,r,color,2);this.circle(0,0,r*.8,color);g.beginPath();for(let i=0;i<=6;i++){const a=i*TAU/6;g.lineTo(Math.cos(a*2)*r*.8,Math.sin(a*2)*r*.8);}g.stroke();for(let i=0;i<12;i++){g.save();g.rotate(i*TAU/12);g.fillStyle=color;g.fillRect(r*.88,-2,6,4);g.restore();}g.restore();}
 ultimate(f,progress){
  const g=this.g,r=f.r*Math.min(1,.18+progress*3.1),color=f.color;
  const radiant=f.pattern==='astral'||f.pattern==='sanctuary'||f.pattern==='bastion';
  this.light(f.x,f.y-50,r,color,this.lite?.23:f.ascended?.64:.4);
  this.sigil(f.x,f.y,r,color,progress*(f.pattern==='bastion'?-1:1));
  if(this.lite)return;
  if(f.ascended){
   this.sigil(f.x,f.y,r*.65,'#ffe9bb',-progress*2);
   for(let i=0;i<3;i++){
    const wave=Math.max(0,Math.min(1,progress*2.6-i*.29));
    if(wave>0&&wave<1)this.circle(f.x,f.y,r*wave,color,2+5*(1-wave));
   }
  }
  const rays=f.legend?18:f.ascended?12:5;
  for(let i=0;i<rays;i++){
   const angle=TAU*i/rays+progress*.9;
   const x=f.x+Math.cos(angle)*r*.72,y=f.y+Math.sin(angle)*r*.52;
   if(radiant){
    const height=(f.ascended?420:175)*(1-progress*.65);
    const halo=g.createLinearGradient(x-17,0,x+17,0);
    halo.addColorStop(0,'transparent');halo.addColorStop(.5,color);halo.addColorStop(1,'transparent');
    g.fillStyle=halo;
    g.fillRect(x-17,y-height,34,height);
    this.light(x,y,80,color,.45);
   }else{
    g.save();g.translate(x,y);g.rotate(angle+progress);
    g.strokeStyle=color;g.shadowColor=color;g.shadowBlur=f.ascended?16:7;
    g.lineWidth=f.ascended?6:3;g.beginPath();
    g.ellipse(0,0,r*.46,r*(f.pattern==='petals'?.15:.26),0,0,Math.PI*.78);g.stroke();
    if(f.pattern==='petals'){
     g.fillStyle='#ffdeeb';g.beginPath();g.ellipse(r*.2,-10,5,12,.4,0,TAU);g.fill();
    }
    g.restore();
   }
  }
 }
 legendOverlay(f){
  const g=this.g,progress=1-f.life/f.max,alpha=Math.sin(Math.PI*progress);
  const x=this.w/2,y=this.h/2,r=Math.hypot(x,y);
  g.save();g.globalCompositeOperation='screen';g.globalAlpha=alpha*.28;
  const gradient=g.createRadialGradient(x,y,r*.28,x,y,r);
  gradient.addColorStop(0,'transparent');gradient.addColorStop(1,f.color);
  g.fillStyle=gradient;g.fillRect(0,0,this.w,this.h);
  g.translate(x,y);g.rotate(progress*.45);g.scale(1,.7);
  g.globalAlpha=alpha*.34;
  this.circle(0,0,r*.81,'#ffe4b4',2);this.circle(0,0,r*.77,f.color,1);
  for(let i=0;i<24;i++){
   g.rotate(TAU/24);g.fillStyle=i%3===0?'#fff1d8':f.color;
   g.fillRect(r*.76,-1,i%3===0?17:7,2);
  }
  g.restore();
 }
 cleanProps(image){
  const canvas=document.createElement('canvas');
  canvas.width=image.width;canvas.height=image.height;
  const context=canvas.getContext('2d');
  context.drawImage(image,0,0);
  const pixels=context.getImageData(0,0,canvas.width,canvas.height);
  // Suppress the atlas's translucent background haze. Flame glow is painted in-world.
  for(let i=3;i<pixels.data.length;i+=4){
   pixels.data[i]=Math.round(Math.max(0,Math.min(1,(pixels.data[i]-145)/91))*255);
  }
  context.putImageData(pixels,0,0);
  return canvas;
 }
 prop(index,x,y,width,height){
  const clips=[[8,77,496,368],[517,122,504,276],[1172,3,220,493],[7,496,493,517],[604,497,334,513]];
  this.g.drawImage(this.images['dungeon-props'],...clips[index],x-width/2,y-height,width,height);
 }
 actor(o,player,t,ally=false){
  const g=this.g,blind=player&&o.job==='blind';
  const uniqueBoss=!player&&Number.isInteger(o.variant);
  const im=this.images[uniqueBoss?'chapter-bosses':blind?'blind':player?'heroes':'enemies'];
  const rows=player?4:3,row=player?JOBS[o.job].row:o.row;
  let frame=o.pose||0;
  if(frame===1)frame=Math.floor(t*9)%2;
  const sw=im.width/4,sh=im.height/rows,h=player?100:o.boss?160:96;
  // Irregular cuts use transparent gaps between the silhouettes, independent of the previous Samurai atlas.
  const blindFrames=[[11,0,500,710],[550,0,490,710],[1050,0,620,710],[1685,0,467,710]];
  const bossFrames=[[[165,0,478,477],[815,0,548,477]],[[218,481,374,543],[840,481,580,543]]];
  const source=uniqueBoss?bossFrames[o.variant][o.pose>=2?1:0]:blind?blindFrames[frame]:[frame*sw+sw*.013,row*sh+sh*.022,sw*.974,sh*.936];
  const w=h*source[2]/source[3],face=player?(o.fx<0?-1:1):o.face;
  if(player&&JOBS[o.job].tier===3){
   if(this.lite)this.circle(o.x,o.y,31,JOBS[o.job].color,2);
   else this.sigil(o.x,o.y,39,JOBS[o.job].color,t*.45);
  }
  g.save();g.translate(o.x,o.y);
  g.fillStyle='#0009';g.beginPath();g.ellipse(0,0,player?20:w*.22,8,0,0,TAU);g.fill();
  if(player){
   this.circle(0,0,20,ally?'#8ed7c0':JOBS[o.job].color);
   if((o.tier??masteryTier(o))===3)this.sigil(0,0,32,'#e9c17d',this.lite?0:t*.5);
   if(o.guard>0)this.sigil(0,-20,45,'#b8d9ff',t);
  }
  g.save();if(player&&o.downUntil>0){g.globalAlpha=.48;g.filter='grayscale(1)';}g.scale(face,1);g.translate(0,o.pose===1?-Math.abs(Math.sin(t*9))*3:0);
  if(player&&o.inv>0)g.globalAlpha=.57+Math.abs(Math.sin(t*20))*.43;
  if(o.flash>0)g.filter='brightness(2)';
  g.drawImage(im,...source,-w*.5,-h+3,w,h);g.restore();
  if(!player||ally){
   g.fillStyle='#181218';g.fillRect(-25,-h-9,50,4);
   g.fillStyle=ally?'#8ed7c0':o.boss?'#d9ac68':'#bb5757';
   g.fillRect(-25,-h-9,50*Math.max(0,o.hp)/(o.max??o.maxhp),4);
   if(ally){g.textAlign='center';g.font='12px system-ui';g.fillText(o.name,0,-h-15);}
  }
  g.restore();
 }
 ground(w){
  const g=this.g;
  g.drawImage(this.images[w.zone===-1?'town':ZONES[w.zone].art],0,0,WIDTH,HEIGHT);
  if(w.zone===-1)return;
  g.fillStyle=ZONES[w.zone].tint||(w.zone===1?'#22101a24':'#06151d20');g.fillRect(0,0,WIDTH,HEIGHT);
  if(this.wallZone!==w.zone){this.wallZone=w.zone;this.wallTiles=[...w.walls].map(key=>key.split(',').map(Number));}
  for(const [x,y] of this.wallTiles){
   const a=x*TILE,b=y*TILE;
   if(a<this.cx-80||a>this.cx+this.w/this.zoom+80||b<this.cy-80||b>this.cy+this.h/this.zoom+80)continue;
   g.save();g.translate(a+TILE/2,b+TILE*.8);
   if((x+y)%2)g.scale(-1,1);
   this.prop(w.zone===1||w.zone===3?1:0,0,0,59,57);g.restore();
  }
 }
 storySprite(index,x,y,height){
  const clips=[[146,3,254,504],[633,3,252,503],[1172,3,244,503],[63,520,392,496],[636,522,260,495],[1135,518,287,501]];
  const source=clips[index],width=height*source[2]/source[3];
  this.g.drawImage(this.images['story-atlas'],...source,x-width/2,y-height,width,height);
 }
 label(place,text,offset=-92,color='#f3dbad'){
  const g=this.g;g.save();g.font='bold 14px system-ui';g.textAlign='center';
  g.lineWidth=4;g.strokeStyle='#0b1016';g.strokeText(text,place.x,place.y+offset);
  g.fillStyle=color;g.fillText(text,place.x,place.y+offset);g.restore();
 }
 landmarks(w,t){
  const g=this.g;
  if(w.zone===-1){
   for(const place of TOWN.places){
    const color=place.id==='warden'?'#f1ce82':'#94d3bd';
    if(place.id==='gate'){this.prop(3,place.x,place.y+10,100,115);this.sigil(place.x,place.y,50,color,t*.4);}
    else if(place.id==='guild'){this.prop(4,place.x,place.y+6,60,85);this.sigil(place.x,place.y,35,color,t*.35);}
    else{
     this.storySprite(place.art,place.x,place.y+2,102);
     this.circle(place.x,place.y,21,color,1.5);
    }
    this.label(place,place.name,place.id==='gate'?-118:-104,color);
    this.light(place.x,place.y-20,110,color,.24);
   }
   return;
  }
  const progress=w.progress[w.zone];
  this.sigil(START.x,START.y,55,'#c7eac6',t*.3);
  this.light(START.x,START.y-20,160,'#99dcbf',.3);
  this.prop(4,START.x,START.y+8,66,102);
  this.sigil(RECALL.x,RECALL.y,32,'#8ccece',t*.4);
  this.label(START,'祈りの灯火 · E',55);
  this.label(RECALL,'町へ帰還 · E',42);
  this.prop(3,GATE.x,GATE.y+12,116,125);
  this.sigil(GATE.x,GATE.y,60,progress.clear?'#ffda98':'#9e8bc6',t*.36);
  if(!w.freshRuns&&progress.clear){this.sigil(DUEL.x,DUEL.y,32,'#d3a1dd',-t*.35);this.label(DUEL,'守護者と再戦 · E',48,'#e7bcec');}
  this.label(GATE,!w.freshRuns&&progress.clear?(w.zone===0?'地下聖堂へ · E':w.zone===2?'観測塔へ · E':'町へ帰還 · E'):'東の祭壇',66);
  for(const seal of ZONES[w.zone].seals){
   const done=progress.seals.includes(seal.id),color=done?'#94cdb5':'#f2b96d';
   const art=sealArt.get(seal.id);
   if(art!==undefined)this.storySprite(art,seal.x,seal.y+5,88);
   this.sigil(seal.x,seal.y,37,color,t*.5);
   this.label(seal,seal.name,51,color);
   this.light(seal.x,seal.y,86,color,.3);
  }
 }
 draw(w,dt){if(!this.images.court)return;const g=this.g,p=w.p,t=w.time,partner=w.localParty?w.allies[0]:null;const handheld=this.w<650||(this.h<530&&this.w<1100);this.zoom=partner?Math.min(1,this.w/610,this.h/580):handheld?(this.wide?(this.w<this.h?.61:.69):.85):1;const center=partner?{x:(p.x+partner.x)/2,y:(p.y+partner.y)/2}:p;this.cx=Math.max(0,Math.min(WIDTH-this.w/this.zoom,center.x-this.w/this.zoom/2));this.cy=Math.max(0,Math.min(HEIGHT-this.h/this.zoom,center.y-this.h/this.zoom/2));this.shake=Math.max(0,this.shake-dt*25);g.setTransform(this.dpr,0,0,this.dpr,0,0);g.fillStyle='#080d11';g.fillRect(0,0,this.w,this.h);g.save();g.scale(this.zoom,this.zoom);g.translate(-this.cx+Math.sin(t*80)*this.shake,-this.cy+Math.cos(t*92)*this.shake);
 this.ground(w);this.landmarks(w,t);
 for(let i=0;w.zone!==-1&&i<(this.lite?5:10);i++){
  const x=(i%5)*384+250,y=i<5?530:1025;
  if(x<this.cx-150||x>this.cx+this.w/this.zoom+150||y<this.cy-150||y>this.cy+this.h/this.zoom+150)continue;
  this.prop(2,x,y,34,78);
  this.light(x,y-69,100,w.zone?'#d2a1ee':'#ffb76a',.36+Math.sin(t*7+i)*.045);
 }
 for(const f of w.fields){this.sigil(f.x,f.y,f.r,f.color,t);this.light(f.x,f.y,f.r,f.color,.3);}
 for(const e of w.enemies)if(e.mechanic){
  const wave=e.mechanic.waves[e.mechanic.index];
  this.mechanicZones(wave.zones,BOSS_MECHANICS[w.zone].color,1-Math.min(1,e.mechanic.remaining/wave.delay));
 }
 for(const e of w.enemies)if(e.tell>0){g.fillStyle='#e2453545';g.strokeStyle='#ff9676';g.lineWidth=3;g.beginPath();if(e.attackType==='charge'){g.save();g.lineWidth=70;g.strokeStyle='#d53a3644';g.moveTo(e.x,e.y);g.lineTo(e.tx,e.ty);g.stroke();g.lineWidth=2;g.strokeStyle='#ff9e7b';g.stroke();g.restore();}else if(e.attackType==='cross'){
  g.save();g.beginPath();g.arc(e.tx,e.ty,e.radius,0,TAU);g.clip();
  g.fillRect(e.tx-e.radius,e.ty-37,e.radius*2,74);g.strokeRect(e.tx-e.radius,e.ty-37,e.radius*2,74);
  g.fillRect(e.tx-37,e.ty-e.radius,74,e.radius*2);g.strokeRect(e.tx-37,e.ty-e.radius,74,e.radius*2);g.restore();
 }else{g.arc(e.tx,e.ty,e.radius,0,TAU);if(e.attackType==='ring'){g.moveTo(e.tx+65,e.ty);g.arc(e.tx,e.ty,65,0,TAU,true);}g.fill('evenodd');g.stroke();if(e.attackType!=='ring')this.circle(e.tx,e.ty,e.radius*(1-e.tell/(e.tellMax||1)),'#ffc08d');}}
 for(const o of [...w.enemies,...(w.allies||[]),p].sort((a,b)=>a.y-b.y))if(o.x>this.cx-160&&o.x<this.cx+this.w/this.zoom+160&&o.y>this.cy-30&&o.y<this.cy+this.h/this.zoom+180)this.actor(o,o===p||Boolean(o.partyId),t,o!==p&&Boolean(o.partyId));
 for(const s of w.shots){this.light(s.x,s.y-35,45,s.color,.8);g.strokeStyle=s.color;g.lineWidth=7;g.beginPath();g.moveTo(s.x,s.y-35);g.lineTo(s.x-s.vx*.07,s.y-35-s.vy*.07);g.stroke();g.fillStyle='#fff3d5';g.beginPath();g.arc(s.x,s.y-35,5,0,TAU);g.fill();}
 for(const l of w.loot){g.globalAlpha=Math.min(1,l.life);g.fillStyle='#f7ce7b';g.save();g.translate(l.x,l.y-14);g.rotate(t);g.fillRect(-3,-3,6,6);g.restore();}g.globalAlpha=1;
 this.fx=this.fx.filter(f=>(f.life-=dt)>0);for(const f of this.fx){const q=1-f.life/f.max;g.save();g.globalCompositeOperation='screen';g.globalAlpha=Math.min(1,f.life/f.max*2);if(f.kind==='ultimate')this.ultimate(f,q);else if(f.kind==='mechanic')this.mechanicZones(f.zones,f.color,q,true);else if(f.kind==='cast'||f.kind==='level'||f.kind==='nova'){this.sigil(f.x,f.y,f.r*(.7+q*.3),f.color,t);if(f.kind==='nova'){this.light(f.x,f.y,f.r,f.color,.7);for(let i=0;i<5;i++){g.strokeStyle=f.color;g.lineWidth=3;g.beginPath();g.moveTo(f.x+(i-2)*50,f.y-250*(1-q));g.lineTo(f.x+(i-2)*38,f.y);g.stroke();}}}else if(f.kind==='slash'){g.translate(f.x,f.y-24);g.rotate(f.angle||0);g.scale(1,.7);g.strokeStyle=f.color;g.lineWidth=8*(1-q)+1;g.beginPath();g.arc(0,0,f.r*(.65+q*.35),-.9+q,1.5+q);g.stroke();}else if(f.kind==='beam'||f.kind==='dash'){g.strokeStyle=f.color;g.lineWidth=(f.kind==='beam'?18:8)*(1-q)+1;g.shadowColor=f.color;g.shadowBlur=18;g.beginPath();g.moveTo(f.x,f.y-30);g.lineTo(f.x2,f.y2-30);g.stroke();}else this.circle(f.x,f.y,f.r*q,f.color,4*(1-q)+1);g.restore();}
 this.particles=this.particles.filter(a=>(a.life-=dt)>0);g.save();g.globalCompositeOperation='screen';for(const a of this.particles){a.x+=a.vx*dt;a.y+=a.vy*dt;g.globalAlpha=a.life;g.fillStyle=a.color;g.beginPath();g.arc(a.x,a.y-20,2,0,TAU);g.fill();}g.restore();
 this.texts=this.texts.filter(a=>(a.life-=dt)>0);for(const a of this.texts){a.y-=25*dt;g.globalAlpha=Math.min(1,a.life*2);g.font='bold 20px Georgia';g.textAlign='center';g.strokeStyle='#11151b';g.lineWidth=3;g.strokeText(a.text,a.x,a.y);g.fillStyle=a.color;g.fillText(a.text,a.x,a.y);}g.globalAlpha=1;this.light(p.x,p.y-30,190,JOBS[p.job].color,.16);g.restore();
 const blind=!w.localParty&&w.zone!==-1&&p.job==='blind'&&!p.talents.sight&&p.focus<=0,cx=blind?(p.x-this.cx)*this.zoom:this.w/2,cy=blind?(p.y-this.cy)*this.zoom:this.h/2,r=blind?180:Math.max(this.w,this.h)*.7;const vignette=g.createRadialGradient(cx,cy,blind?45:100,cx,cy,r);vignette.addColorStop(0,'transparent');vignette.addColorStop(1,blind?'#03060a':'#03080bb8');g.fillStyle=vignette;g.fillRect(0,0,this.w,this.h);
 this.minimap(w);
 if(!this.lite){
  const legend=this.fx.findLast(f=>f.legend&&Math.hypot(f.x-p.x,f.y-p.y)<1050);
  if(legend)this.legendOverlay(legend);
 }
 }
 minimap(w){const g=this.mg,a=this.m.width/COLS,b=this.m.height/ROWS;g.fillStyle='#10191e';g.fillRect(0,0,this.m.width,this.m.height);g.fillStyle='#5e6259';for(const key of w.walls){const [x,y]=key.split(',').map(Number);g.fillRect(x*a,y*b,a,b);}const dot=(o,c,r)=>{g.fillStyle=c;g.beginPath();g.arc(o.x/WIDTH*this.m.width,o.y/HEIGHT*this.m.height,r,0,TAU);g.fill();};for(const e of w.enemies)dot(e,e.boss?'#ff8a6e':'#ba7373',e.boss?4:1.5);if(w.zone===-1){for(const place of TOWN.places)dot(place,'#e5bf83',3);}else{dot(GATE,'#e5bf83',3);if(!w.freshRuns&&w.progress[w.zone].clear)dot(DUEL,'#d3a1dd',2);dot(START,'#a3d6b5',2);dot(RECALL,'#8ccece',2);for(const seal of ZONES[w.zone].seals)dot(seal,w.progress[w.zone].seals.includes(seal.id)?'#94cdb5':'#f2b96d',2.5);}for(const ally of w.allies||[])dot(ally,'#7bcdb4',2.5);dot(w.p,'#c8f4ed',3);}
}
