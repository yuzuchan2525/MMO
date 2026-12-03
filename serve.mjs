import {createServer} from 'node:http';
import {randomBytes,randomUUID} from 'node:crypto';
import {stat} from 'node:fs/promises';
import {createReadStream,readFileSync,writeFileSync,renameSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import {fileURLToPath} from 'node:url';
import {dirname,extname,relative,resolve,sep} from 'node:path';
import {World} from './js/engine.mjs';
import {START,TOWN,isStartingJob} from './js/data.mjs';
import {createRealm} from './realm.mjs';
import {attachRealmSocket} from './realtime.mjs';

const root=dirname(fileURLToPath(import.meta.url));
const MAX_ROOMS=32, MAX_PARTY=4, IDLE_LIMIT=60_000;
const commands=new Set(['attack','dash','skill','potion','interact','travel','trial','stat','buy','equip','forge','mastery','talent','promote','advance-job','job','learn','rune-upgrade','rune-equip']);
const contentTypes={'.html':'text/html; charset=utf-8','.css':'text/css','.mjs':'text/javascript','.png':'image/png','.webp':'image/webp','.mp3':'audio/mpeg','.wav':'audio/wav','.json':'application/json'};
const playableTypes=new Set(Object.keys(contentTypes));
const allowedCommand=c=>c&&commands.has(c.type)&&(c.value==null||typeof c.value==='string'&&c.value.length<=24||Number.isInteger(c.value)&&c.value>=0&&c.value<5);
const axis=n=>Number.isFinite(n)?Math.max(-1,Math.min(1,n)):0;
const json=(res,status,body)=>{
 const payload=JSON.stringify(body);
 const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','Vary':'Accept-Encoding'};
 if(payload.length>1024&&/(?:^|,)\s*gzip\s*(?:,|$)/i.test(res.req.headers['accept-encoding']||'')){
  return res.writeHead(status,{...headers,'Content-Encoding':'gzip'}).end(gzipSync(payload,{level:1}));
 }
 return res.writeHead(status,headers).end(payload);
};

async function parse(req){
 const chunks=[];let size=0;
 for await(const chunk of req){
  size+=chunk.length;
  if(size>4096){const error=Error('送信データが大きすぎます');error.status=413;throw error;}
  chunks.push(chunk);
 }
 try{return JSON.parse(Buffer.concat(chunks));}catch{const error=Error('リクエストを読み取れません');error.status=400;throw error;}
}

function snapshot(room,player,from){
 const {world}=room;
 return {
  time:world.time,zone:world.zone,storyAccepted:world.storyAccepted,progress:world.progress,p:player,
  enemies:world.enemies.map(({taunt,...enemy})=>enemy),
  shots:world.shots.map(({owner,...shot})=>shot),
  fields:world.fields.map(({owner,...field})=>field),loot:world.loot,
  allies:[...world.players.values()].filter(member=>member!==player),
  events:room.events.filter(event=>event.sequence>from&&(!event.audience||event.audience===player.partyId)),
  sequence:room.sequence
 };
}

export function createGameServer({saveFile,store,WebSocketServer}={}){
 const rooms=new Map(),clients=new Map();
 const profiles=store?.profiles??new Map();
 if(saveFile){
  try{
   for(const [key,save] of JSON.parse(readFileSync(saveFile,'utf8')))profiles.set(key,save);
  }catch(error){if(error.code!=='ENOENT')throw error;}
 }
 const legacyProfileInUse=profile=>[...clients.values()].some(client=>client.profile===profile);
 const realm=createRealm(profiles,{profileInUse:legacyProfileInUse,onClear:()=>{if(store)checkpoint();}});
 function remember(client){
  const {world}=client.room;
  const next=world.as(client.player,()=>world.save());
  const previous=profiles.get(client.profile);
  if(previous){
   next.storyAccepted=next.storyAccepted||previous.storyAccepted;
   next.progress=next.progress.map((current,index)=>{
    const earlier=previous.progress[index]??{kills:0,clear:false,seals:[]};
    return {
     kills:Math.max(current.kills,earlier.kills),
     clear:current.clear||earlier.clear,
     ...(current.completed||earlier.completed?{completed:true}:{}),
     seals:[...new Set([...current.seals,...(earlier.seals||[])])]
    };
   });
  }
  profiles.set(client.profile,next);
 }
 function checkpoint(){
  realm.flush();
  for(const client of clients.values())remember(client);
  if(store)return store.flush().catch(()=>console.error('Database character checkpoint failed'));
  if(saveFile){
   try{writeFileSync(saveFile+'.tmp',JSON.stringify([...profiles]),{mode:0o600});renameSync(saveFile+'.tmp',saveFile);}
   catch(error){console.error('Character checkpoint failed:',error.message);}
  }
 }
 const autosave=setInterval(checkpoint,10_000);autosave.unref();
 const tick=setInterval(()=>{
  const now=Date.now();
  for(const [token,client] of clients)if(now-client.last>IDLE_LIMIT){
   remember(client);
   client.room.world.players.delete(token);clients.delete(token);
  }
  for(const [code,room] of rooms){
   const {world}=room;
   if(!world.players.size){rooms.delete(code);continue;}
   world.p=world.players.values().next().value;
   world.time+=1/30;
   for(const [token,player] of world.players){
    const client=clients.get(token);
    world.as(player,()=>{
     for(const command of client.queue.splice(0))world.action(command.type,command.value);
     world.stepPlayer(1/30,now-client.last<350?client.input:undefined);
    });
   }
   world.stepEnemies(1/30);
   if(world.wiped){world.emit('wipe',{zone:world.zone});world.travel(-1);}
   for(const event of world.events.splice(0))room.events.push({...event,sequence:++room.sequence});
   if(room.events.length>120)room.events.splice(0,room.events.length-120);
  }
 },1000/30);
 tick.unref();
 const server=createServer(async(req,res)=>{
  try{
   const path=new URL(req.url,'http://localhost').pathname;
   if(path==='/api/realm/status'&&req.method==='GET')return json(res,200,{online:true,persistent:Boolean(store),realtime:Boolean(WebSocketServer)});
   if(req.method==='POST'&&/^\/api\/realm\/(join|tick|social|leave)$/.test(path)){
    const operation=path.split('/').at(-1);
    const {status,body}=realm.route(operation,await parse(req)??{});
    if(store&&status===200&&(operation==='join'||operation==='leave')){
     try{await store.flush();}
     catch{
      if(operation==='join')realm.route('leave',{token:body.token});
      return json(res,503,{error:'セーブに接続できません。少し待ってからもう一度お試しください。'});
     }
    }
    return json(res,status,body);
   }
   if(path==='/api/party/join'&&req.method==='POST'){
    const {name,job,code:requested,profile:existing}=await parse(req)??{};
    if(!isStartingJob(job)||typeof name!=='string'||typeof requested!=='string')return json(res,400,{error:'名前・職業・部屋コードを確認してください'});
    let code=requested.trim().toUpperCase(),room=rooms.get(code);
    if(existing&&(!profiles.has(existing)||typeof existing!=='string'))return json(res,404,{error:'保存したオンラインキャラクターが見つかりません'});
    if(existing&&(legacyProfileInUse(existing)||realm.activeProfile(existing)))return json(res,409,{error:'このキャラクターはすでに入室しています'});
    if(!existing&&profiles.size>=2000)return json(res,503,{error:'新規キャラクターを作成できません'});
    if(code&&!room)return json(res,404,{error:'その部屋は見つかりません'});
    const restored=existing?World.load(profiles.get(existing)):null;
    if(!room){
     if(rooms.size>=MAX_ROOMS)return json(res,503,{error:'部屋が混み合っています'});
     do{code=randomBytes(4).toString('hex').toUpperCase();}while(rooms.has(code));
     const world=new World(name,job,randomBytes(4).readUInt32LE());world.players=new Map();
     if(restored){world.storyAccepted=restored.storyAccepted;world.progress=restored.progress;}
     room={world,sequence:0,events:[]};rooms.set(code,room);
    }
    if(room.world.players.size>=MAX_PARTY)return json(res,409,{error:'この部屋は満員です（最大4人）'});
    const token=randomUUID(),profile=existing||randomUUID();
    const player=restored?restored.p:new World(name,job).p;
    Object.assign(player,room.world.zone===-1?TOWN.spawn:START,{cast:null});
    player.partyId=randomUUID();player.inv=3;
    room.world.players.set(token,player);
    const client={room,player,profile,last:Date.now(),input:{x:0,y:0},queue:[]};
    clients.set(token,client);remember(client);
    return json(res,200,{code,token,profile,state:snapshot(room,player,room.sequence)});
   }
   if(path==='/api/party/tick'&&req.method==='POST'){
    const body=await parse(req);
    const client=clients.get(body?.token);
    if(!client)return json(res,404,{error:'接続が終了しました。タイトルから入り直してください'});
    if(body.leave){
     checkpoint();
     client.room.world.players.delete(body.token);clients.delete(body.token);
     return json(res,200,{});
    }
    const now=Date.now();
    if(now-client.last<35)return json(res,429,{error:'送信間隔が短すぎます'});
    client.last=now;client.input={x:axis(body.x),y:axis(body.y)};
    if(Array.isArray(body.commands))client.queue.push(...body.commands.slice(0,Math.max(0,8-client.queue.length)).filter(allowedCommand));
    return json(res,200,snapshot(client.room,client.player,Number.isSafeInteger(body.from)?body.from:0));
   }
   if(path==='/api/party/status'&&req.method==='GET')return json(res,200,{online:true});
   if(req.method!=='GET'&&req.method!=='HEAD')return json(res,405,{error:'許可されていない操作です'});
   const file=resolve(root,'.'+(path==='/'?'/index.html':decodeURIComponent(path)));
   const extension=extname(file);
   const publicPath=relative(root,file).split(sep).join('/');
   if(!file.startsWith(root+sep)||!playableTypes.has(extension)||!/^(?:index\.html$|game-manifest\.json$|[^/]+\.css$|(?:js|assets)\/)/.test(publicPath))return json(res,404,{error:'見つかりません'});
   const info=await stat(file);
   if(!info.isFile())return json(res,404,{error:'見つかりません'});
   const etag=`W/"${info.size.toString(16)}-${Math.trunc(info.mtimeMs).toString(16)}"`;
   const headers={'Content-Type':contentTypes[extension],'X-Content-Type-Options':'nosniff',
    'Cache-Control':publicPath.startsWith('assets/')?'public, max-age=3600':'no-cache','ETag':etag};
   if(req.headers['if-none-match']===etag)return res.writeHead(304,headers).end();
   if(req.method==='HEAD')return res.writeHead(200,{...headers,'Content-Length':info.size}).end();
   const stream=createReadStream(file);
   stream.on('error',()=>res.destroy());
   res.on('close',()=>stream.destroy());
   res.writeHead(200,{...headers,'Content-Length':info.size});
   stream.pipe(res);
  }catch(error){if(!res.headersSent)json(res,error.status||(error.code==='ENOENT'?404:400),{error:error.status?error.message:'ページまたはリクエストを読み取れません'});}
 });
 const closeRealtime=WebSocketServer?attachRealmSocket(server,WebSocketServer,realm.route):null;
 if(closeRealtime){
  const close=server.close.bind(server);
  server.close=callback=>{closeRealtime();return close(callback);};
 }
 server.on('close',()=>{clearInterval(tick);clearInterval(autosave);realm.close();checkpoint();});
 return server;
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const port=Number(process.env.PORT||8124),host=process.env.HOST||'127.0.0.1';
 let store;
 if(process.env.ECLIPSE_REQUIRE_DATABASE==='1'&&!process.env.DATABASE_URL){
  console.error('Database storage is required but DATABASE_URL is missing.');
  process.exit(1);
 }
 if(process.env.DATABASE_URL){
  try{
   const {openProfileStore}=await import('./profile-store.mjs');
   store=await openProfileStore(process.env.DATABASE_URL,{importFile:process.env.ECLIPSE_IMPORT_SAVE_FILE});
  }catch{
   console.error('Could not open the character database. Check the database URL and access permissions.');
   process.exit(1);
  }
 }
 const {WebSocketServer}=await import('ws').catch(()=>({}));
 const server=createGameServer(store?{store,WebSocketServer}:{WebSocketServer,saveFile:resolve(process.env.ECLIPSE_SAVE_FILE||'.eclipse-characters.json')});
 server.listen(port,host,()=>console.log(`ECLIPSE: http://${host}:${port}`));
 for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>server.close(async()=>{
  if(!store)return;
  try{await store.flush();}
  catch{console.error('Final character checkpoint failed');process.exitCode=1;}
  finally{await store.close();}
 }));
}
