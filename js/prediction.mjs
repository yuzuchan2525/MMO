import {JOBS} from './data.mjs';
import {dashActor,walkActor,downed} from './engine.mjs';
import {SKILLS} from './data.mjs';
import {skillsFor} from './mastery.mjs';
import {spellLearned} from './spells.mjs';

export class LocalPrediction{
 constructor(){this.history=[];this.offset={x:0,y:0};}
 reset(player,time){
  this.position={x:player.x,y:player.y,fx:player.fx,fy:player.fy,walk:false};
  this.offset={x:0,y:0};this.history=[{...this.position,time}];
  this.pose=0;this.poseUntil=0;this.castUntil=0;this.dashUntil=0;
 }
 step(world,input,dt,time){
  if(downed(world.p))return;
  const p=this.position;
  const body={...world.p,...p};
  walkActor(world,body,input,dt,Boolean(world.p.cast)||time<this.castUntil);
  const blend=1-Math.exp(-dt*11);
  const correctionX=this.offset.x*blend,correctionY=this.offset.y*blend;
  if(!world.blocked(body.x+correctionX,body.y+correctionY))world.move(body,correctionX,correctionY);
  this.offset.x-=correctionX;this.offset.y-=correctionY;
  Object.assign(p,{x:body.x,y:body.y,fx:body.fx,fy:body.fy,walk:body.walk});
  this.history.push({...p,time});
  while(this.history.length>120)this.history.shift();
 }
 reconcile(player,time,received,transition){
  if(!this.position||transition||downed(player)||Math.hypot(this.position.x-player.x,this.position.y-player.y)>165){
   this.reset(player,received);return;
  }
  const reference=this.history.find(sample=>sample.time>=time)??this.position;
  this.offset={x:player.x-reference.x,y:player.y-reference.y};
 }
 preview(world,command,value,now){
  const p=world.p;
  if(!this.position||downed(p))return;
  if(command==='dash'&&now>=this.dashUntil&&p.dash<=.1){
   dashActor(world,this.position);
   this.pose=1;this.poseUntil=now+300;this.castUntil=0;
   this.dashUntil=now+(JOBS[p.job].dodgeCd??2)*1000;
  }else if(command==='attack'&&world.zone!==-1&&!p.cast&&p.cd<=.1&&now>=this.poseUntil){
   this.pose=2;this.poseUntil=now+300;
  }else if(command==='skill'&&world.zone!==-1&&!p.cast&&now>=this.castUntil){
   const id=skillsFor(p)[value],skill=SKILLS[id];
   if(!skill||!spellLearned(p,id)||p.mp<skill.cost||(p.cool[id]||0)>.1||skill.hp&&p.hp<=skill.hp)return;
   this.pose=3;this.castUntil=now+skill.cast*1000;this.poseUntil=this.castUntil+180;
  }
 }
 actor(player,now){
  if(!this.position)return player;
  const pose=now<this.poseUntil?this.pose:
   player.pose>=2?player.pose:this.position.walk?1:0;
  return {...player,...this.position,pose};
 }
}
