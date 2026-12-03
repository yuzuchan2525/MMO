import {World,makeWalls} from './engine.mjs';
import {LocalPrediction} from './prediction.mjs';

export function accountCode(value){
 const code=typeof value==='string'?value.trim().toLowerCase():'';
 return /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(code)?code:null;
}

export class OnlineSession{
 static async join(name,job,profile,realtime=true){
  const result=await OnlineSession.request('join',{name,job,profile});
  const session=new OnlineSession(result);
  if(realtime)session.connectRealtime();
  return session;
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
  this.input={x:0,y:0};this.sentInput=this.input;this.prediction=new LocalPrediction();
  this.world=new World();this.world.walls=makeWalls();this.world.onlineReplica=true;
  this.accept(state);
 }
 accept(state,sentAt=performance.now()){
  const {events:received,sequence,...world}=state;
  const events=received.filter(event=>!Number.isSafeInteger(event.sequence)||event.sequence>(this.sequence??-1));
  this.events.push(...events);this.sequence=sequence;
  const transition=this.world.zone!==world.zone||events.some(event=>event.type==='zone'||event.type==='revive');
  if(transition){this.displayPositions?.clear();this.world.walls=makeWalls(world.zone);this.displayTime=0;}
  const now=performance.now();
  this.prediction.reconcile(world.p,(sentAt+now)/2,now,transition);
  Object.assign(this.world,world);
 }
 connectRealtime(){
  if(typeof WebSocket!=='function')return;
  try{
   const address=new URL('./api/realm/socket',window.location.href);
   address.protocol=address.protocol==='https:'?'wss:':'ws:';
   const socket=new WebSocket(address);
   this.socket=socket;
   socket.onmessage=event=>{
    try{
     const {state,sentAt}=JSON.parse(event.data);
     if(!this.closed&&state&&Number.isFinite(sentAt)){
      this.accept(state,sentAt);this.status='';
     }
    }catch{socket.close();}
   };
   socket.onclose=()=>{if(this.socket===socket)this.socket=null;};
  }catch{}
 }
 send(type,value){
  if(this.closed||this.queue.length>=8)return;
  this.prediction.preview(this.world,type,value,performance.now());
  this.queue.push({type,value});
  this.transmit();
 }
 social(op,args={}){return OnlineSession.request('social',{token:this.token,op,...args});}
 tick(dt,input){
  if(this.closed)return;
  this.elapsed+=dt;
  this.input={x:Math.max(-1,Math.min(1,input.x||0)),y:Math.max(-1,Math.min(1,input.y||0))};
  this.prediction.step(this.world,this.input,dt,performance.now());
  const directionChanged=Math.hypot(this.input.x-this.sentInput.x,this.input.y-this.sentInput.y)>.16;
  if(this.elapsed>=.067||directionChanged||this.queue.length)this.transmit();
 }
 transmit(){
  if(this.closed||this.elapsed<.05)return;
  const realtime=this.socket?.readyState===1;
  if(realtime?this.socket.bufferedAmount>8192:this.busy)return;
  this.elapsed=0;
  this.sentInput=this.input;
  const sentAt=performance.now();
  const packet={token:this.token,from:this.sequence,...this.sentInput,commands:this.queue.splice(0)};
  if(realtime){this.socket.send(JSON.stringify({...packet,sentAt}));return;}
  this.busy=true;
  OnlineSession.request('tick',packet)
   .then(state=>{if(!this.closed&&this.socket?.readyState!==1){this.accept(state,sentAt);this.status='';}})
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
  const p=this.prediction.actor(world.p,performance.now());
  const allies=world.allies.map(actor=>drawPosition(actor,actor.partyId));
  const enemies=world.enemies.map(actor=>drawPosition(actor,actor.id));
  this.displayPositions=next;
  this.displayTime=Math.min(world.time+.09,Math.max(world.time,this.displayTime||0)+dt);
  return {...world,p,allies,enemies,time:this.displayTime};
 }
 drain(){return this.events.splice(0);}
 leave(){
  this.closed=true;
  this.socket?.close();
  fetch('./api/realm/leave',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:this.token}),keepalive:true}).catch(()=>{});
 }
}
