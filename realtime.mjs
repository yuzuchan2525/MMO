export function attachRealmSocket(server,WebSocketServer,route){
 const sockets=new WebSocketServer({noServer:true,maxPayload:4096,perMessageDeflate:false});
 server.on('upgrade',(request,socket,head)=>{
  let sameOrigin=false;
  try{sameOrigin=new URL(request.headers.origin).host===request.headers.host;}catch{}
  if(request.url!=='/api/realm/socket'||!sameOrigin||sockets.clients.size>=32){
   socket.destroy();return;
  }
  sockets.handleUpgrade(request,socket,head,peer=>sockets.emit('connection',peer));
 });
 sockets.on('connection',peer=>{
  let token=null,last=Date.now();
  const idle=setInterval(()=>{if(Date.now()-last>15_000)peer.terminate();},5000);
  idle.unref();
  peer.on('close',()=>clearInterval(idle));
  peer.on('error',()=>peer.terminate());
  peer.on('message',(bytes,binary)=>{
   if(binary||peer.bufferedAmount>65536){peer.terminate();return;}
   try{
    const {sentAt,...input}=JSON.parse(bytes.toString('utf8'));
    if(typeof input.token!=='string'||token&&input.token!==token||!Number.isFinite(sentAt)){
     peer.close(1008);return;
    }
    const result=route('tick',input);
    if(result.status===404){peer.close(1008);return;}
    if(result.status!==200)return;
    token=input.token;last=Date.now();
    peer.send(JSON.stringify({sentAt,state:result.body}));
   }catch{peer.close(1003);}
  });
 });
 return ()=>{
  for(const peer of sockets.clients)peer.terminate();
  sockets.close();
 };
}
