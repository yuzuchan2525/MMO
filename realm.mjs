import {randomBytes,randomUUID} from 'node:crypto';
import {World,dist,downed} from './js/engine.mjs';
import {JOBS,ZONES,TOWN,START,RECALL,canEnterZone,completed,isStartingJob,emergencyAt,EMERGENCY_LIMIT} from './js/data.mjs';
import {canEnterTrial} from './js/progression.mjs';
import {masteryTier} from './js/mastery.mjs';

const POPULATION=24, PARTY_SIZE=4, IDLE=90_000;
const commands=new Set(['attack','dash','skill','potion','interact','stat','buy','equip','forge','mastery','job','learn','talent','promote','advance-job','rune-upgrade','rune-equip']);
const blankInput={x:0,y:0};
const clean=(value,limit)=>typeof value==='string'?value.replace(/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/g,'').trim().slice(0,limit):'';
const axis=n=>Number.isFinite(n)?Math.max(-1,Math.min(1,n)):0;
const actorView=player=>{
 const {partyId,name,job,lv,x,y,hp,maxhp,mp,maxmp,pose,fx,fy,inv,guard,talents,walk,cast,downUntil}=player;
 return {partyId,name,job,lv,x,y,hp,maxhp,mp,maxmp,pose,fx,fy,inv,guard,talents,walk,cast,downUntil,tier:masteryTier(player)};
};
const packet=(status,body)=>({status,body});
const failure=(status,error)=>packet(status,{error});
const createWorld=()=>new World('旅人','warrior',randomBytes(4).readUInt32LE());

export function createRealm(profiles,{makeWorld=createWorld,profileInUse=()=>false,onClear=()=>{},clock=Date.now}={}){
 const town=makeWorld(),clients=new Map(),parties=new Map(),instances=new Set(),events=[];
 let sequence=0,eventWindow=emergencyAt(clock());
 town.players=new Map();
 const tell=(client,text)=>record(client,{type:'notice',text});
 function record(client,event){
  events.push({...event,recipient:client.token,sequence:++sequence});
  if(events.length>1200)events.splice(0,events.length-1200);
 }
 function flush(world){
  for(const event of world.events.splice(0)){
   for(const member of world.players.keys()){
    const client=clients.get(member);
    if(client&&(!event.audience||event.audience===client.player.partyId))record(client,event);
   }
  }
 }
 function snapshot(client,from){
  const world=client.world,party=parties.get(client.party);
  return {
   time:world.time,zone:world.zone,trial:world.trial,p:client.player,
   storyAccepted:client.storyAccepted,progress:world===town?client.progress:client.progress.map((stage,index)=>
    index===world.zone?{...world.progress[index],completed:completed(stage)}:stage),
   enemies:world.enemies.map(({taunt,damageBy,...enemy})=>enemy),
   shots:world.shots.map(({owner,...shot})=>shot),
   fields:world.fields.map(({owner,...field})=>field),loot:world.loot,
   allies:[...world.players.values()].filter(p=>p!==client.player).map(actorView),
   realm:{
    population:clients.size,townPopulation:town.players.size,location:world===town?'town':'dungeon',
    emergency:eventWindow,raidSeconds:world.emergencyEndsAt===undefined?null:Math.max(0,Math.ceil(world.emergencyEndsAt-world.time)),
    party:party?{id:party.id,leader:party.leader===client.token,zone:party.zone,trial:party.trial,
     members:[...party.members].map(token=>actorView(clients.get(token).player))}:null,
    listings:[...parties.values()].filter(group=>!group.instance&&group.members.size<PARTY_SIZE&&
     (!ZONES[group.zone].cores||eventWindow.open&&eventWindow.zone===group.zone)).map(group=>({
     id:group.id,zone:group.zone,trial:group.trial,count:group.members.size,leader:clients.get(group.leader).player.name
    }))
   },
   events:events.filter(event=>event.recipient===client.token&&event.sequence>from).map(({recipient,...event})=>event),sequence
  };
 }
 function store(client){
  const save=client.world.as(client.player,()=>client.world.save());
  save.zone=-1;save.trial=false;Object.assign(save.p,TOWN.spawn);
  if(downed(save.p))Object.assign(save.p,{hp:save.p.maxhp,mp:save.p.maxmp,downUntil:0});
  save.storyAccepted=client.storyAccepted;save.progress=structuredClone(client.progress);
  profiles.set(client.profile,save);
 }
 function detach(client){
  const {world,player}=client;
  world.players.delete(client.token);
  world.shots=world.shots.filter(shot=>shot.owner!==player);
  world.fields=world.fields.filter(field=>field.owner!==player);
 }
 function townArrival(){
  if([...town.players.values()].every(player=>dist(player,TOWN.spawn)>=34))return TOWN.spawn;
  for(const radius of [42,80,119]){
   for(let i=0;i<8;i++){
    const angle=(i+.5)*Math.PI/4;
    const point={x:TOWN.spawn.x+Math.cos(angle)*radius,y:TOWN.spawn.y+Math.sin(angle)*radius};
    if(!town.blocked(point.x,point.y)&&[...town.players.values()].every(player=>dist(player,point)>=34))return point;
   }
  }
  return TOWN.spawn;
 }
 function move(client,world,position){
  detach(client);
  client.world=world;world.players.set(client.token,client.player);
  if(downed(client.player))world.revive(client.player,position,1,false);
  Object.assign(client.player,position,{cast:null,inv:3});
  client.input=blankInput;client.queue=[];
  record(client,{type:'zone'});
 }
 function dropParty(client){
  const group=parties.get(client.party);
  client.party=null;
  if(!group)return;
  group.members.delete(client.token);
  if(!group.members.size){parties.delete(group.id);return;}
  if(group.leader===client.token)group.leader=group.members.values().next().value;
 }
 function disconnect(client){
  store(client);dropParty(client);detach(client);clients.delete(client.token);
 }
 function eligible(client,zone,trial=false){
  return canEnterZone(client,zone)&&(!trial||canEnterTrial(client,zone))&&
   (!ZONES[zone].cores||eventWindow.open&&eventWindow.zone===zone);
 }
 function updateEmergency(){
  const next=emergencyAt(clock());
  if(next.open&&next.cycle!==eventWindow.cycle){
   for(const client of clients.values())tell(client,'緊急クエスト発生 · '+ZONES[next.zone].boss);
  }
  eventWindow=next;
 }
 const activeProfile=profile=>[...clients.values()].some(client=>client.profile===profile);
 function start(client,group){
  if(group.leader!==client.token)return failure(403,'出発はパーティリーダーが行います');
  const members=[...group.members].map(token=>clients.get(token));
  if(group.instance||members.some(member=>member.world!==town))return failure(409,'全員が町に戻るまで出発できません');
  if(ZONES[group.zone].cores&&(!eventWindow.open||eventWindow.zone!==group.zone))return failure(409,'緊急クエストの受付は終了しました');
  if(members.some(member=>!eligible(member,group.zone,group.trial)))return failure(409,'全員が指定した難易度を解放する必要があります');
  if(ZONES[group.zone].needsThird&&!members.some(member=>JOBS[member.player.job].tier===3))return failure(409,'冠位ダンジョンには三次職の仲間が1人必要です');
  const world=makeWorld();world.players=new Map();world.freshRuns=true;
  if(ZONES[group.zone].cores){
   world.emergencyCycle=eventWindow.cycle;
   world.emergencyEndsAt=world.time+EMERGENCY_LIMIT;
  }
  group.instance=world;instances.add(world);world.group=group;
  for(const member of members)move(member,world,START);
  world.p=client.player;world.travel(group.zone,group.trial);flush(world);
  return packet(200,{ok:true});
 }
 function social(client,body){
  updateEmergency();
  const group=parties.get(client.party);
  if(body.op==='chat'){
   const text=clean(body.text,120),now=Date.now();
   if(!text||now-client.lastChat<850)return failure(429,'少し間を空けて送信してください');
   const scope=body.scope==='party'?'party':'town';
   if(scope==='party'&&!group||scope==='town'&&client.world!==town)return failure(409,'現在地で使えるチャットを選んでください');
   client.lastChat=now;
   const members=scope==='party'?[...group.members]:[...town.players.keys()];
   for(const token of members)record(clients.get(token),{type:'chat',scope,name:client.player.name,text});
   return packet(200,{ok:true});
  }
  if(body.op==='return'){
   if(client.world!==town){store(client);move(client,town,townArrival());}
   return packet(200,{ok:true});
  }
  if(client.world!==town)return failure(409,'パーティの変更は街で行ってください');
  if(body.op==='leave'){dropParty(client);return packet(200,{ok:true});}
  if(body.op==='start')return group?start(client,group):failure(404,'パーティがありません');
  if(body.op==='destination'){
   if(!group||group.leader!==client.token)return failure(403,'行き先を変更できるのはリーダーです');
   if(group.instance)return failure(409,'全員が町に戻るまで行き先は変更できません');
   const trial=body.trial===true;
   if(![...group.members].every(token=>eligible(clients.get(token),body.zone,trial)))return failure(409,'全員が指定した難易度を解放する必要があります');
   group.zone=body.zone;group.trial=trial;return packet(200,{ok:true});
  }
  if(group)return failure(409,'先に現在のパーティを抜けてください');
  if(body.op==='create'){
   const zone=body.zone,trial=body.trial===true;
   if(!eligible(client,zone,trial))return failure(409,'指定した難易度はまだ解放されていません');
   const id=randomUUID();
   parties.set(id,{id,zone,trial,leader:client.token,members:new Set([client.token]),instance:null});
   client.party=id;return packet(200,{ok:true});
  }
  if(body.op==='join'){
   const target=parties.get(body.id);
   if(!target||target.instance||target.members.size>=PARTY_SIZE)return failure(409,'募集は終了しました');
   if(!eligible(client,target.zone,target.trial))return failure(409,'指定した難易度はまだ解放されていません');
   target.members.add(client.token);client.party=target.id;
   tell(clients.get(target.leader),client.player.name+'がパーティに参加しました');
   return packet(200,{ok:true});
  }
  return failure(400,'操作を確認してください');
 }
 function tick(){
  updateEmergency();
  const now=Date.now();
  for(const client of [...clients.values()])if(now-client.last>IDLE)disconnect(client);
  for(const world of [town,...instances]){
   const current=[...world.players.keys()];
   if(!current.length){
    if(world!==town){world.group.instance=null;instances.delete(world);}
    continue;
   }
   world.time+=1/30;
   if(world.emergencyEndsAt!==undefined&&world.time>=world.emergencyEndsAt&&!world.wiped){
    world.wiped=true;world.timedOut=true;
   }
   if(world!==town)world.wipeIfEmpty();
   world.p=clients.get(current[0]).player;
   for(const token of current){
    const client=clients.get(token),player=client.player;
    if(world===town){
     world.progress=client.progress;world.storyAccepted=client.storyAccepted;
    }
    world.as(player,()=>{
     for(const command of client.queue.splice(0)){
      if(world!==town&&!downed(player)&&command.type==='interact'&&dist(player,RECALL)<85){
       store(client);move(client,town,townArrival());return;
      }
      world.action(command.type,command.value);
      if(world!==town&&world.progress[world.zone].clear)return;
     }
     if(client.world===world)world.stepPlayer(1/30,now-client.last<350?client.input:blankInput);
    });
    if(world===town){client.progress=world.progress;client.storyAccepted=world.storyAccepted;}
    if(world!==town&&world.progress[world.zone].clear)break;
   }
   if(world!==town&&!world.wiped&&!world.progress[world.zone].clear&&world.players.size){
    world.p=world.players.values().next().value;world.stepEnemies(1/30);
   }
   flush(world);
   if(world!==town&&(world.wiped||world.progress[world.zone].clear)){
    const zone=world.zone;
    for(const token of [...world.players.keys()]){
     const client=clients.get(token);
     if(world.wiped)record(client,{type:'wipe',zone,timedOut:world.timedOut===true});
     else client.progress[zone]=structuredClone(world.progress[zone]);
     store(client);move(client,town,townArrival());
    }
    world.group.instance=null;instances.delete(world);onClear();
   }
  }
 }
 const timer=setInterval(tick,1000/30);timer.unref();
 return {
  activeProfile,
  flush(){for(const client of clients.values())store(client);},
  close(){clearInterval(timer);},
  route(route,body){
   if(route==='join'){
    if(clients.size>=POPULATION)return failure(503,'ワールドが満員です');
    if(body?.profile&&!profiles.has(body.profile))return failure(404,'このワールドにアカウントが見つかりません。入場先と引き継ぎコードを確認してください。');
    if(body?.profile&&(activeProfile(body.profile)||profileInUse(body.profile)))return failure(409,'このアカウントはすでに参加しています。別の端末で退出すると入場できます。');
    const name=clean(body?.name,16),job=body?.job;
    if(!body?.profile&&(!name||!isStartingJob(job)))return failure(400,'名前と職業を確認してください');
    if(!body?.profile&&profiles.size>=2000)return failure(503,'新規キャラクターの保存枠が満員です');
    const profile=body.profile||randomUUID(),token=randomUUID();
    const restored=body.profile?World.load(profiles.get(profile)):new World(name,job);
    const player=restored.p;
    Object.assign(player,townArrival(),{partyId:randomUUID(),cast:null});
    const client={token,profile,player,world:town,progress:restored.progress,storyAccepted:restored.storyAccepted,
     last:Date.now()-50,lastChat:0,queue:[],input:blankInput,party:null};
    clients.set(token,client);town.players.set(token,player);store(client);
    return packet(200,{token,profile,state:snapshot(client,sequence)});
   }
   const client=clients.get(body?.token);
   if(!client)return failure(404,'接続が終了しました。タイトルから入り直してください');
   if(route==='leave'){disconnect(client);return packet(200,{});}
   if(route==='social')return social(client,body);
   if(route!=='tick')return failure(404,'操作が見つかりません');
   const now=Date.now();
   if(now-client.last<35)return failure(429,'送信間隔が短すぎます');
   client.last=now;client.input={x:axis(body.x),y:axis(body.y)};
   if(Array.isArray(body.commands))client.queue.push(...body.commands.slice(0,Math.max(0,8-client.queue.length)).filter(c=>
    c&&commands.has(c.type)&&(c.value==null||typeof c.value==='string'&&c.value.length<=24||Number.isInteger(c.value)&&c.value>=0&&c.value<5)));
   return packet(200,snapshot(client,Number.isSafeInteger(body.from)?body.from:0));
  }
 };
}
