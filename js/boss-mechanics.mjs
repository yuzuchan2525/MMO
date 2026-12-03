import {START,ZONES} from './data.mjs';

const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const point=(x,y)=>({x,y});
const at=(origin,angle,length)=>point(origin.x+Math.cos(angle)*length,origin.y+Math.sin(angle)*length);
const aim=(origin,target)=>Math.atan2(target.y-origin.y,target.x-origin.x);
const circle=(origin,r)=>({kind:'circle',x:origin.x,y:origin.y,r});
const ring=(origin,inner,r)=>({...circle(origin,r),kind:'ring',inner});
const beam=(from,to,r)=>({kind:'beam',x:from.x,y:from.y,x2:to.x,y2:to.y,r});
const sector=(origin,angle,arc,r)=>({...circle(origin,r),kind:'sector',angle,arc});
const wave=(delay,zones,properties={})=>({delay,zones,...properties});
const across=(origin,angle,r)=>beam(at(origin,angle,-390),at(origin,angle,390),r);

function charge(world,from,angle,length){
 let end=point(from.x,from.y);
 for(let traveled=5;traveled<=length;traveled+=5){
  const next=at(from,angle,traveled);
  if(world.blocked(next.x,next.y,22))break;
  end=next;
 }
 return end;
}

function sanctuary(world,player){
 const angles=[0,Math.PI/2,Math.PI,-Math.PI/2,Math.PI/4,-Math.PI/4,3*Math.PI/4,-3*Math.PI/4];
 for(const radius of [115,85,55]){
  for(const angle of angles){
   const spot=at(player,angle,radius);
   if(distance(spot,START)>110&&!world.blocked(spot.x,spot.y,20)&&world.los(player,spot))return spot;
  }
 }
 return point(player.x,player.y);
}

export const BOSS_MECHANICS=[
 {name:'残響する三連鐘',hint:'鐘が落ちた場所から離れ、次の円を見て動く',color:'#ffc17e',
  build:(world,boss,target)=>[0,1,-1].map((offset,i)=>wave(i===0?1.35:.82,[
   circle(point(target.x+offset*132,target.y),104)
  ]))},
 {name:'灰柱の挟撃',hint:'光る列のすき間へ。次は列の位置がずれる',color:'#ff9866',
  build:(world,boss,target)=>[[-156,0,156],[-78,78]].map((offsets,i)=>wave(i===0?1.55:1.05,
   offsets.map(offset=>across(point(target.x+offset,target.y),Math.PI/2,35))))},
 {name:'逆潮の大浸水',hint:'外周の波は内側へ。引き波は外へ',color:'#71ccff',
  build:(world,boss)=>[wave(1.65,[ring(boss,115,360)]),wave(1.35,[circle(boss,146)])]},
 {name:'廻天の星条',hint:'十字の光線を避け、回転に合わせて移動',color:'#b9adff',
  build:(world,boss,target)=>[0,Math.PI/6,Math.PI/3].map((offset,i)=>{
   const angle=aim(boss,target)+offset;
   return wave(i===0?1.65:.92,[across(boss,angle,33),across(boss,angle+Math.PI/2,33)]);
  })},
 {name:'灰冠の二段突進',hint:'突進線の横へ。着地点から折り返す',color:'#ff9b7e',
  build:(world,boss,target)=>{
   const angle=aim(boss,target),first=charge(world,boss,angle,Math.min(distance(boss,target)+95,355));
   const second=charge(world,first,angle+Math.PI*.78,280);
   return [wave(1.45,[beam(boss,first,54)],{destination:first}),wave(1.05,[beam(first,second,54)],{destination:second})];
  }},
 {name:'飢えた双星',hint:'吸い込まれる前に、二つの星から離れる',color:'#dd8bff',
  build:(world,boss,target)=>{
   const angle=aim(boss,target)+Math.PI/2;
   return [wave(2.45,[-100,100].map(offset=>circle(at(target,angle,offset),125)),{pull:75,scale:1.17})];
  }},
 {name:'無月・返し斬り',hint:'斬撃の背後へ回り、返し斬りに備える',color:'#a3dfff',
  build:(world,boss,target)=>{
   const angle=aim(boss,target);
   return [wave(1.5,[sector(boss,angle,Math.PI*.62,365)]),
    wave(1.28,[sector(boss,angle+Math.PI,Math.PI*.58,365)]),
    wave(1,[sector(boss,angle+Math.PI*.5,Math.PI*.39,410)])];
  }},
 {name:'天墜の烙印',hint:'仲間と散開し、落星地点から離れる',color:'#ff8351',
  build:(world,boss,target,targets)=>{
   const marks=targets.filter(player=>distance(player,boss)<590);
   return [wave(1.85,marks.map(player=>circle(player,105)),{overlap:true,scale:1.16}),
    wave(1.2,marks.map(player=>ring(player,64,163)))];
  }},
 {name:'虚蝕の終鐘',hint:'青い円へ退避。終鐘のあとは円の外へ',color:'#e79dff',
  build:(world,boss,target,targets)=>{
   const safes=[];
   for(const player of targets){
    if(!safes.some(spot=>distance(spot,player)<140))safes.push(sanctuary(world,player));
   }
   return [wave(2.65,[{kind:'collapse',safes,r:53}],{scale:1.2}),
    wave(1.32,safes.map(spot=>circle(spot,65)))];
  }},
 {name:'双冠の受難',hint:'金色の印に集まって受け、直後は外へ',color:'#ffe097',
  build:(world,boss,target)=>{
   const first={...circle(target,95),kind:'stack'};
   const after=ring(target,0,145);
   return [wave(2.1,[first],{share:true,follow:target.partyId??null,scale:1.48}),wave(1.28,[after])];
  }},
 {name:'天穹裂断',hint:'斬線を避け、内外の断層の間へ',color:'#ff89af',
  build:(world,boss,target)=>{
   const angle=aim(boss,target);
   return [wave(1.75,[across(boss,angle,49),across(boss,angle+Math.PI/2,49)]),
    wave(1.2,[circle(boss,102),ring(boss,208,500)]),
    wave(1.25,[ring(boss,105,207)],{scale:1.25})];
  }}
];

function contains(world,shape,player){
 if(shape.kind==='collapse')return !shape.safes.some(spot=>distance(player,spot)<=shape.r);
 if(shape.kind==='beam')return world.lineHit(player,shape,point(shape.x2,shape.y2),shape.r);
 const d=distance(player,shape);
 if(d>shape.r)return false;
 if(shape.kind==='sector')return Math.cos(aim(shape,player)-shape.angle)>=Math.cos(shape.arc);
 return shape.kind!=='ring'||d>=shape.inner;
}

export function startBossMechanic(world,boss,target,targets){
 const data=BOSS_MECHANICS[world.zone];
 const waves=data.build(world,boss,target,targets);
 boss.mechanic={waves,remaining:waves[0].delay,index:0};
 boss.pose=3;
 world.notice(data.name+' · '+data.hint,true);
 world.emit('sound',{name:'gravity'});
}

export function stepBossMechanic(world,boss,party,dt){
 const cast=boss.mechanic,wave=cast.waves[cast.index];
 if(wave.share){
  const target=party.find(player=>(player.partyId??null)===wave.follow);
  if(target){
   const {x,y}=target;
   Object.assign(wave.zones[0],{x,y});
   Object.assign(cast.waves[cast.index+1].zones[0],{x,y});
  }
 }
 cast.remaining-=dt;
 if(wave.pull){
  for(const player of party){
   if(player.downUntil>0||player.inv>0||distance(player,START)<95)continue;
   const center=wave.zones.reduce((closest,spot)=>distance(player,spot)<distance(player,closest)?spot:closest);
   const d=distance(player,center);
   if(d>1&&d<center.r+90)world.move(player,(center.x-player.x)/d*wave.pull*dt,(center.y-player.y)/d*wave.pull*dt);
  }
 }
 if(cast.remaining>0)return;
 const absorbers=wave.share?party.filter(player=>!(player.downUntil>0)&&distance(player,START)>=95&&
  contains(world,wave.zones[0],player)).length:1;
 const base=ZONES[world.zone].bossDamage*(wave.scale||1.07)/Math.max(1,absorbers);
 const phase=boss.phase===3?1.4:boss.phase===2?1.17:1;
 for(const player of party){
  const hits=wave.zones.filter(shape=>contains(world,shape,player)).length;
  if(hits)world.as(player,()=>world.hurt(base*phase*(world.trial?1.4:1)*(wave.overlap&&hits>1?1.55:1),true));
 }
 if(wave.destination){
  const angle=aim(boss,wave.destination),d=distance(boss,wave.destination);
  for(let traveled=0;traveled<d;traveled+=5){
   const step=Math.min(5,d-traveled);
   world.move(boss,Math.cos(angle)*step,Math.sin(angle)*step,22);
  }
 }
 world.emit('fx',{kind:'mechanic',x:boss.x,y:boss.y,r:130,duration:.4,color:BOSS_MECHANICS[world.zone].color,zones:wave.zones});
 cast.index++;
 if(cast.waves[cast.index]){
  cast.remaining+=cast.waves[cast.index].delay;
 }else{
  boss.mechanic=null;
  boss.pose=2;
  boss.cd=1.1;
  boss.specialCd=boss.phase===3?7:boss.phase===2?9.5:12;
 }
}
