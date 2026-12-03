export class Sound{
 constructor(){
  this.enabled=true;this.volume=.35;this.track=null;this.music=null;this.pool=[];this.errors=new Set();
  this.context=null;this.source=null;this.buffer=null;this.loadBattle=null;this.gain=null;
  this.revision=0;this.playing=false;
 }
 stopMusic(){
  this.revision++;this.playing=false;this.music?.pause();
  if(this.source){this.source.stop();this.source.disconnect();this.source=null;}
 }
 unlock(){
  const AudioContextClass=window.AudioContext||window.webkitAudioContext;
  if(!AudioContextClass)return;
  if(!this.context){
   this.context=new AudioContextClass();
   this.gain=this.context.createGain();this.gain.connect(this.context.destination);
  }
  this.context.resume().catch(()=>{});
 }
 async battle(revision){
  try{
   this.unlock();
   if(!this.context)throw Error('Web Audio unavailable');
   this.loadBattle??=fetch('assets/audio/battle-loop.wav').then(response=>{
    if(!response.ok)throw Error('BGM unavailable');
    return response.arrayBuffer();
   }).then(bytes=>this.context.decodeAudioData(bytes)).catch(error=>{this.loadBattle=null;throw error;});
   this.buffer??=await this.loadBattle;
   if(revision!==this.revision||!this.enabled)return;
   this.source=this.context.createBufferSource();
   this.source.buffer=this.buffer;this.source.loop=true;
   this.source.loopEnd=this.buffer.duration;
   this.gain.gain.value=this.volume*.65;
   this.source.connect(this.gain);this.source.start();
  }catch{
   if(revision===this.revision&&this.enabled)this.element('battle');
  }
 }
 element(track){
  const file=track==='battle'?'battle-loop.wav':'home.mp3';
  if(!this.music||this.music.dataset.track!==track){
   this.music=new Audio('assets/audio/'+file);this.music.dataset.track=track;this.music.loop=true;
  }
  this.music.volume=this.volume*.65;
  this.music.play().catch(()=>{});
 }
 start(track='home'){
  if(!this.enabled)return;
  if(this.track===track&&this.playing)return;
  this.stopMusic();this.track=track;this.playing=true;
  if(track==='battle')this.battle(this.revision);
  else this.element(track);
 }
 cue(name){
  if(!this.enabled)return;
  const effect=new Audio('assets/audio/'+name+'.mp3');effect.volume=this.volume;this.pool.push(effect);
  if(this.pool.length>8)this.pool.shift().pause();
  effect.play().catch(()=>this.errors.add(name));
 }
 set(enabled,volume=this.volume){
  this.enabled=enabled;this.volume=volume;
  if(this.music)this.music.volume=volume*.65;
  if(this.gain)this.gain.gain.value=volume*.65;
  if(enabled)this.start(this.track||'home');else this.pause();
 }
 pause(){this.stopMusic();for(const effect of this.pool)effect.pause();}
}
