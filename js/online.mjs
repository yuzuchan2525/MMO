import {World,makeWalls} from './engine.mjs';

export class OnlineSession{
 static async join(name,job,profile){
  const result=await OnlineSession.request('join',{name,job,profile});
  return new OnlineSession(result);
 }
 static async request(route,body){
  const response=await fetch('./api/realm/'+route,{
   method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),
   signal:AbortSignal.timeout(5000)
  });
  const result=await response.json();
  if(!response.ok)throw Error(result.error||'接続できませんでした');
  return result;
 }
 constructor({token,profile,state}){
  this.online=true;this.token=token;this.profile=profile;this.queue=[];this.events=[];
  this.elapsed=0;this.busy=false;this.closed=false;this.status='';
  this.world=new World();this.world.walls=makeWalls();this.world.onlineReplica=true;
  this.accept(state);
 }
 accept(state){
  const {events,sequence,...world}=state;
  this.events.push(...events);this.sequence=sequence;
  if(this.world.zone!==world.zone){this.displayPositions?.clear();this.world.walls=makeWalls(world.zone);this.displayTime=0;}
  Object.assign(this.world,world);
 }
 send(type,value){if(!this.closed&&this.queue.length<8)this.queue.push({type,value});}
 social(op,args={}){return OnlineSession.request('social',{token:this.token,op,...args});}
 tick(dt,input){
  this.elapsed+=dt;
  if(this.closed||this.busy||this.elapsed<.067)return;
  this.elapsed=0;this.busy=true;
  OnlineSession.request('tick',{token:this.token,from:this.sequence,...input,commands:this.queue.splice(0)})
   .then(state=>{if(!this.closed){this.accept(state);this.status='';}})
   .catch(error=>{this.status=error.message;})
   .finally(()=>{this.busy=false;});
 }
 display(dt){
  const world=this.world;
  this.displayPositions??=new Map();
  const next=new Map();
  const drawPosition=(actor,key)=>{
   const previous=this.displayPositions.get(key);
   const delta=previous?Math.hypot(previous.x-actor.x,previous.y-actor.y):Infinity;
   const blend=delta>95?1:1-Math.exp(-dt*22);
   const x=previous?previous.x+(actor.x-previous.x)*blend:actor.x;
   const y=previous?previous.y+(actor.y-previous.y)*blend:actor.y;
   next.set(key,{x,y});
   return {...actor,x,y};
  };
  const p=drawPosition(world.p,'local');
  const allies=world.allies.map(actor=>drawPosition(actor,actor.partyId));
  const enemies=world.enemies.map(actor=>drawPosition(actor,actor.id));
  this.displayPositions=next;
  this.displayTime=Math.min(world.time+.09,Math.max(world.time,this.displayTime||0)+dt);
  return {...world,p,allies,enemies,time:this.displayTime};
 }
 drain(){return this.events.splice(0);}
 leave(){
  this.closed=true;
  fetch('./api/realm/leave',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:this.token}),keepalive:true}).catch(()=>{});
 }
}
