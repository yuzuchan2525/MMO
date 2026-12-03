import {TILE,COLS,ROWS,WIDTH,HEIGHT,START,GATE,JOBS,THIRD_JOBS,SKILLS,ITEMS,ZONES,STORY_COUNT,CROWN_START,PROMOTION_LEVEL,REVIVE_SECONDS,HP_PER_POINT,xpGoal,TOWN,RECALL,DUEL,isCaster,canEnterZone,completed} from './data.mjs';
import {newForge,readForge,equipmentStat,recordClear,emberReward,upgradeEquipment,canEnterTrial,newRunes,readRunes,changeRune,runeBonus,awardRunes} from './progression.mjs';
import {hasMastery,skillsFor,masteryReward,masteryTier,readMasteries,grantMastery,unlockMastery} from './mastery.mjs';
import {atGuild,canBecomeTank,learnSpell,readSpells,spellLearned} from './spells.mjs';
import {startBossMechanic,stepBossMechanic} from './boss-mechanics.mjs';
export const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
export const downed=player=>(player.downUntil||0)>0;
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export function walkActor(world,player,input,dt,casting=Boolean(player.cast)){
 const length=Math.hypot(input.x,input.y);
 player.walk=length>.05;
 if(!player.walk)return;
 player.fx=input.x/length;player.fy=input.y/length;
 const speed=JOBS[player.job].speed*(casting?.4:1)*(player.job==='blind'&&player.talents.speed?1.22:1);
 world.move(player,player.fx*speed*dt,player.fy*speed*dt);
}
export function dashActor(world,player){
 for(let i=0;i<16;i++)world.move(player,player.fx*5,player.fy*5);
}
export function makeWalls(zone=0){
 const walls=new Set();
 for(let y=0;y<ROWS;y++)for(let x=0;x<COLS;x++){
  const edge=x===0||y===0||x===COLS-1||y===ROWS-1;
  const abbey=((x===13||x===31)&&y>3&&y<32&&!(y>=15&&y<=19))||
   ((y===8||y===27)&&x>15&&x<29&&!(x>=21&&x<=24));
  const crypt=(x===12&&y>=5&&y<=26&&!(y>=15&&y<=19))||
   (y===15&&x>=15&&x<=32&&!(x>=21&&x<=24))||
   (x===33&&y>=11&&y<=29&&!(y>=16&&y<=20))||
   (y===28&&x>=13&&x<=27&&!(x>=17&&x<=20));
  const coast=(y===13&&x>=11&&x<=34&&!(x>=17&&x<=20)&&!(x>=27&&x<=29))||
   (x===25&&y>=14&&y<=30&&!(y>=18&&y<=22))||(y===21&&x>=5&&x<=19&&!(x>=8&&x<=12));
  const spire=(x===14&&y>=5&&y<=29&&!(y>=13&&y<=18))||
   (y===19&&x>=15&&x<=36&&!(x>=21&&x<=25)&&!(x>=32&&x<=34))||
   (x===30&&y>=5&&y<=16&&!(y>=9&&y<=12));
  const tomb=(x===13&&y>=4&&y<=30&&!(y>=15&&y<=19))||
   (y===11&&x>=17&&x<=32&&!(x>=23&&x<=26))||(y===24&&x>=22&&x<=34&&!(x>=28&&x<=31));
  const maze=(x===12&&y>=4&&y<=31&&!(y>=9&&y<=12)&&!(y>=21&&y<=25))||
   (x===25&&y>=4&&y<=27&&!(y>=8&&y<=10)&&!(y>=19&&y<=22))||
   (y===25&&x>=29&&x<=36&&!(x>=32&&x<=34));
  const keep=(x===11&&y>=8&&y<=29&&!(y>=15&&y<=19))||
   (y===14&&x>=15&&x<=36&&!(x>=19&&x<=21)&&!(x>=29&&x<=32))||
   (x===29&&y>=19&&y<=31&&!(y>=23&&y<=26));
  const altar=(y===10||y===26)&&x>=19&&x<=36&&!(x>=24&&x<=28);
  const shrine=(x===16||x===23)&&y>=6&&y<=30&&!(y>=13&&y<=22);
  const fortress=(x===14&&y>=7&&y<=26&&!(y>=15&&y<=19))||
   (y===12&&x>=17&&x<=34&&!(x>=23&&x<=27))||(y===23&&x>=23&&x<=36&&!(x>=29&&x<=32));
  const dome=(x===11&&y>=6&&y<=30&&!(y>=15&&y<=19))||
   (y===12&&x>=16&&x<=33&&!(x>=19&&x<=22)&&!(x>=28&&x<=31))||
   (x===29&&y>=21&&y<=30&&!(y>=25&&y<=28));
  const town=y<=5||y>=31||x<=2||x>=43;
  if(edge||(zone===-1?town:[abbey,crypt,coast,spire,tomb,maze,keep,altar,shrine,fortress,dome][zone]))walls.add(x+','+y);
 }
 return walls;
}
const emptyProgress=()=>({kills:0,clear:false,seals:[]});
const buildValues=['lv','xp','pt','maxhp','maxmp','atk','magic'];
function newBuild(job){
 const base=JOBS[job];
 return {lv:1,xp:0,pt:0,maxhp:base.hp,maxmp:100,atk:base.atk,magic:base.magic,
  alloc:{atk:0,magic:0,maxhp:0,maxmp:0,crit:0},talents:{sight:false,speed:false}};
}
function copyBuild(player){
 return {...Object.fromEntries(buildValues.map(key=>[key,player[key]])),
  alloc:{...player.alloc},talents:{...player.talents}};
}
function restoredMaxHp(job,build,legacy){
 const {hp,hpGrowth}=JOBS[job];
 if(!hpGrowth)return hp;
 return legacy?build.maxhp+(build.lv-1)*hpGrowth+build.alloc.maxhp*(HP_PER_POINT-6):build.maxhp;
}
function readBuild(job,build,legacy=false){
 if(!build||!buildValues.every(key=>Number.isFinite(build[key])&&build[key]>=0)||
   build.lv<1||build.lv>9999||build.maxhp<1||build.maxmp<1)return null;
 const checked=newBuild(job);
 if(!Object.keys(checked.alloc).every(key=>Number.isInteger(build.alloc?.[key])&&build.alloc[key]>=0))return null;
 Object.assign(checked,copyBuild(build));
 checked.talents={sight:Boolean(build.talents?.sight),speed:Boolean(build.talents?.speed)};
 checked.maxhp=restoredMaxHp(job,checked,legacy);
 return checked;
}
export class World{
 constructor(name='旅人',job='warrior',seed=12345,zone=-1){
  const j=JOBS[job];if(!j)throw Error('職業が不正です');this.seed=seed>>>0;this.time=0;this.seq=0;this.zone=zone;this.walls=makeWalls(zone);this.storyAccepted=false;this.trial=false;this.wiped=false;this.events=[];this.enemies=[];this.shots=[];this.fields=[];this.loot=[];this.progress=ZONES.map(emptyProgress);this.spawnTime=0;
  this.p={...(zone===-1?TOWN.spawn:START),name:String(name).trim().slice(0,16)||'旅人',job,hp:j.hp,maxhp:j.hp,mp:100,maxmp:100,lv:1,xp:0,pt:0,atk:j.atk,magic:j.magic,gold:0,fx:1,fy:0,cd:0,dash:0,inv:0,guard:0,focus:0,pose:0,poseTime:0,walk:false,cool:{},alloc:{atk:0,magic:0,maxhp:0,maxmp:0,crit:0},gear:{weapon:'rust',armor:null},owned:['rust'],potions:3,talents:{sight:false,speed:false},trialCleared:false,storyReward:false,epilogueReward:false,samuraiUnlocked:job==='samurai',tankUnlocked:false,downUntil:0,learnedSpells:[],jobBuilds:{},forge:newForge(),runes:newRunes(),masteries:{},relics:[],duelBest:{},patrolKills:null,cast:null};this.populate();
 }
 random(){this.seed=(Math.imul(1664525,this.seed)+1013904223)>>>0;return this.seed/4294967296;}
 emit(type,data={}){this.events.push({type,...data});}
 notice(text,shared=false){this.emit('notice',{text,audience:shared?undefined:this.p.partyId});}
 blocked(x,y,r=13){return [[-r,-r],[r,-r],[-r,r],[r,r]].some(([a,b])=>x+a<0||y+b<0||x+a>=WIDTH||y+b>=HEIGHT||this.walls.has(Math.floor((x+a)/TILE)+','+Math.floor((y+b)/TILE)));}
 move(o,dx,dy,r=13){if(!this.blocked(o.x+dx,o.y,r))o.x+=dx;if(!this.blocked(o.x,o.y+dy,r))o.y+=dy;}
 los(a,b){const d=dist(a,b),steps=Math.ceil(d/12);for(let i=1;i<steps;i++)if(this.blocked(a.x+(b.x-a.x)*i/steps,a.y+(b.y-a.y)*i/steps,1))return false;return true;}
 bonus(stat){return Object.values(this.p.gear).reduce((v,id)=>v+(equipmentStat(ITEMS.find(x=>x.id===id),this.p.forge.ranks[id]||0,stat)),0);}
 damage(id){
  const p=this.p, magicPower=SKILLS[id]?.magicPower;
  if(magicPower){
   const [base,scale]=magicPower;
   return Math.round(base+(p.magic+this.bonus('magic'))*scale);
  }
  const blade=p.atk+this.bonus('atk')+Math.floor(15*Math.log2(1+p.alloc.atk/3));
  switch(id){
   case 'sakura': return Math.round((p.job==='blind'?24:55)+blade*1.8);
   case 'oni': return Math.round(1020+blade*4.3+Math.max(0,p.lv-PROMOTION_LEVEL)*18);
   case 'heavenslash': return 1750+blade*6+Math.max(0,p.lv-THIRD_JOBS.bladeSaint.level)*22;
   case 'quake': return Math.round((32+blade*2)*(JOBS[p.job].def?JOBS[p.job].strike:1));
   case 'cleave': return 16+Math.round(blade*1.6);
   case 'lunge': return 8+Math.round(blade*1.3);
   default: return Math.round(blade*(JOBS[p.job].strike||1));
  }
 }
 party(){return this.players?.size?[...this.players.values()]:[this.p];}
 as(player,run){const last=this.p;this.p=player;try{return run();}finally{this.p=last;}}
 canPromote(){const p=this.p;return p.job==='blind'&&p.lv>=PROMOTION_LEVEL&&p.talents.sight&&p.talents.speed&&p.trialCleared;}
 canAdvanceJob(job){
  const p=this.p,route=Object.hasOwn(THIRD_JOBS,job)?THIRD_JOBS[job]:null;
  return Boolean(route&&p.job===route.from&&p.lv>=route.level&&atGuild(p,this.zone)&&
   completed(this.progress[route.zone])&&!p.jobBuilds[job]);
 }
 advanceJob(job){
  if(!this.canAdvanceJob(job))return false;
  const p=this.p,base=JOBS[job],prior=JOBS[p.job];
  p.jobBuilds[p.job]=copyBuild(p);
  if(p.masteries[p.job])p.masteries[job]=structuredClone(p.masteries[p.job]);
  p.maxhp=base.hpGrowth?p.maxhp+base.hp-prior.hp+(p.lv-1)*(base.hpGrowth-prior.hpGrowth):base.hp;
  Object.assign(p,{job,hp:p.maxhp,mp:p.maxmp,atk:p.atk+base.atk-prior.atk,magic:p.magic+base.magic-prior.magic,
   cool:{},cast:null,cd:0,dash:0,guard:0,focus:0,pose:0,poseTime:0});
  this.notice(JOBS[job].name+'へ昇格しました');this.emit('clear');return true;
 }
 changeJob(job){
  const p=this.p;
  if(!atGuild(p,this.zone)||!Object.hasOwn(JOBS,job)||job===p.job||
    job==='samurai'&&!p.samuraiUnlocked||job==='tank'&&!canBecomeTank(p)||THIRD_JOBS[job]&&!p.jobBuilds[job])return false;
  if(job==='tank')p.tankUnlocked=true;
  p.jobBuilds[p.job]=copyBuild(p);
  const build=readBuild(job,p.jobBuilds[job])||newBuild(job);
  Object.assign(p,build,{job,hp:build.maxhp,mp:build.maxmp,cool:{},cast:null,cd:0,dash:0,guard:0,focus:0,pose:0,poseTime:0});
  this.notice(JOBS[job].name+'へ転職しました');this.emit('clear');return true;
 }
 canTrain(stat){
  const p=this.p;
  if(!Object.hasOwn(p.alloc,stat)||p.pt<1)return false;
  if(stat==='maxhp'&&!JOBS[p.job].hpGrowth)return false;
  if((stat==='magic'||stat==='maxmp')&&!isCaster(p.job))return false;
  if((stat==='atk'||stat==='crit')&&isCaster(p.job))return false;
  return p.alloc[stat]<({atk:40,magic:60,maxhp:20,maxmp:20,crit:25}[stat]);
 }
 target(range){return this.enemies.filter(e=>e.hp>0&&dist(e,this.p)<range&&this.los(this.p,e)).sort((a,b)=>dist(a,this.p)-dist(b,this.p))[0];}
 spawn(boss=false,at){
  const zone=ZONES[this.zone];
  if(!zone)return;
  let position=at||GATE;
  if(!boss&&!at){
   for(let i=0;i<100;i++){
    const sample={x:(2+this.random()*(COLS-4))*TILE,y:(2+this.random()*(ROWS-4))*TILE};
    if(!this.blocked(sample.x,sample.y,24)&&dist(sample,START)>225&&
     dist(sample,GATE)>210&&this.party().every(player=>dist(sample,player)>210)){
     position=sample;break;
    }
   }
  }
  const group=this.party().length;
  const hp=Math.round(boss?zone.bossHP*(1+.48*(group-1))*(this.trial?1.65:1):zone.hp*(this.trial?1.4:1));
  const row=boss?2:this.zone===1&&this.random()<.27?0:zone.row;
  this.enemies.push({id:++this.seq,...position,hp,max:hp,boss,row,cd:1,
   tell:0,flash:0,pose:0,face:1,phase:1,rotation:0,specialCd:boss?(zone.encounter?5:8):0,tx:position.x,ty:position.y,variant:boss?(zone.encounter?.variant??(this.zone>=2?this.zone-2:null)):null,radius:0,attackType:'circle'});
  if(boss)this.notice(zone.boss+'が東の祭壇に現れた',true);
 }
 unlockBoss(){
  const zone=ZONES[this.zone],progress=this.progress[this.zone];
  if(zone&&!progress.clear&&progress.kills>=zone.quota&&
    zone.seals.every(seal=>progress.seals.includes(seal.id))&&
    !this.enemies.some(enemy=>enemy.boss&&enemy.hp>0))this.spawn(true);
 }
 populate(){
  this.enemies=[];this.shots=[];this.fields=[];this.loot=[];this.spawnTime=0;
  if(this.zone===-1)return;
  if(!ZONES[this.zone].cores){
   const first={x:START.x+255,y:START.y+55};
   this.spawn(false,this.blocked(first.x,first.y,24)?undefined:first);
   for(let i=0;i<9;i++)this.spawn();
  }
  this.unlockBoss();
 }
 travel(zone,trial=false){
  this.trial=zone>=0&&trial;this.wiped=false;
  if(this.freshRuns&&zone>=0)this.progress[zone]={...emptyProgress(),completed:completed(this.progress[zone])};
  this.zone=zone;this.walls=makeWalls(zone);
  for(const member of this.party()){
   if(downed(member))this.revive(member,zone===-1?TOWN.spawn:START,1,false);
   Object.assign(member,zone===-1?TOWN.spawn:START,{inv:3,cast:null});
  }
  this.populate();this.emit('zone');
  this.notice(zone===-1?TOWN.name:ZONES[zone].subtitle,true);
 }
 rest(){
  const p=this.p;p.hp=p.maxhp;p.mp=p.maxmp;
  this.notice('HPとMPが回復した');return true;
 }
 dialogue(title,text,kind='story'){
  this.emit('dialogue',{title,text,kind,audience:this.p.partyId});return true;
 }
 interact(){
  const p=this.p;
  if(this.zone===-1){
   const place=TOWN.places.find(location=>dist(p,location)<110);
   if(!place){this.notice('名前の表示された住民や巡礼門の近くで調べてください');return false;}
   if(place.id==='guild')return this.dialogue(place.name,'これまでの旅を持ったまま、別の職を修めることができます。','jobs');
   if(place.id==='smith')return this.dialogue(place.name,'巡礼に行くなら、武器と胸甲を見ていくといい。','shop');
   if(place.id==='inn'){this.rest();return this.dialogue(place.name,'ここでは明日の心配は後回し。暖炉のそばで休んでいきなさい。');}
   if(place.id==='gate'){
    if(!this.storyAccepted)return this.dialogue('巡礼門','まずは鐘守イリスから、巡礼路の話を聞こう。');
    return this.dialogue('巡礼門','巡礼先を選んでください。','portal');
   }
   if(completed(this.progress[3])&&!p.epilogueReward){
    p.epilogueReward=true;p.gold+=330;this.gain(850);this.emit('clear');
    return this.dialogue(place.name,'今朝の鐘は、誰にも命じられず、町の子が鳴らしました。これからは私たちが、夜を越える時刻を決めます。星盤の話も忘れません。');
   }
   if(completed(this.progress[2])&&!completed(this.progress[3]))return this.dialogue(place.name,'潮標が示したのは山頂の観測塔です。あの塔の星盤で、この町がずっと繰り返してきたことを確かめてください。');
   if(completed(this.progress[1])){
    if(!p.storyReward){
     p.storyReward=true;p.gold+=180;this.gain(420);this.emit('clear');
     return this.dialogue(place.name,'巡礼者が全員、町へ戻りました。あの誓いは私たちの代で終わりです。でも今夜、海の向こうで同じ鐘が鳴りました。巡礼門から海へ向かえます。');
    }
    if(p.patrolKills===null){
     p.patrolKills=0;this.emit('clear');
     return this.dialogue(place.name,'地下聖堂にはまだ魔物が残っています。12体を倒して巡礼路の安全を確かめてください。');
    }
    if(p.patrolKills<12)return this.dialogue(place.name,`巡回は ${p.patrolKills}/12 体。無事に戻ってきてください。`);
    p.patrolKills=null;p.gold+=95;this.gain(310);this.emit('clear');
    return this.dialogue(place.name,'おかげで巡礼者は安心して通れます。報酬は95Gと経験値310です。必要になったらまた頼みます。');
   }
   if(completed(this.progress[0]))return this.dialogue(place.name,'鐘から人の名が見つかったのですね。東の地下聖堂に残された誓いを調べてください。失踪した人たちは、まだあそこにいるかもしれません。');
   this.storyAccepted=true;this.emit('clear');
   return this.dialogue(place.name,'昨日、最後の鐘と同時に巡礼者が消えました。修道院でひび割れた鐘を調べ、鐘楼の守護者を倒してください。東の巡礼門を開けます。');
  }
  const zone=ZONES[this.zone],progress=this.progress[this.zone];
  const seal=zone.seals.find(location=>dist(p,location)<105);
  if(seal){
   if(!progress.seals.includes(seal.id)){progress.seals.push(seal.id);this.unlockBoss();this.emit('clear');}
   return this.dialogue(seal.name,seal.clue);
  }
  if(dist(p,RECALL)<85){this.travel(-1);return true;}
  if(dist(p,START)<95){
   if(zone.encounter&&this.enemies.some(enemy=>enemy.boss&&enemy.hp>0&&Number.isFinite(enemy.startedAt))){
    this.notice('ボスとの戦闘中は灯火で休めません');return false;
   }
   return this.rest();
  }
  if(!this.freshRuns&&!zone.cores&&progress.clear&&dist(p,DUEL)<94){
   if(this.enemies.some(enemy=>enemy.boss&&enemy.hp>0))return false;
   this.spawn(true);
   const boss=this.enemies.at(-1);boss.duelAt=this.time;
   boss.max=Math.round(boss.max*1.18);boss.hp=boss.max;
   this.notice('再戦を開始。東の祭壇へ',true);return true;
  }
  if(!this.freshRuns&&dist(p,GATE)<110&&progress.clear){this.travel(this.zone===0||this.zone===2?this.zone+1:-1);return true;}
  this.notice('碑・門・灯火の近くで調べてください');return false;
 }
 gain(n){
  const p=this.p,growth=JOBS[p.job].hpGrowth;
  p.xp+=n;
  while(p.xp>=xpGoal(p.lv)){
   p.xp-=xpGoal(p.lv);p.lv++;p.pt++;p.maxhp+=growth;
   if(!downed(p)){p.hp=p.maxhp;p.mp=p.maxmp;}
   this.emit('fx',{kind:'level',x:p.x,y:p.y,r:120,color:'#ffe1a4'});
   this.notice('LEVEL UP · Lv.'+p.lv+' / 能力ポイント +1'+(growth?' / 最大HP +'+growth:''));
  }
 }
 hit(enemy,damage){
  if(enemy.hp<=0||this.wiped)return;
  const zone=ZONES[this.zone];
  if(zone.encounter&&enemy.boss&&dist(this.p,START)<95)return;
  const rune=runeBonus(this.p,'edge','damage')+(enemy.boss?runeBonus(this.p,'edge','bossDamage'):0);
  const amount=Math.round(damage*(1+rune)*(hasMastery(this.p,'force')?1.1:1));
  if(enemy.boss){
   enemy.startedAt??=this.time;enemy.damageBy??={};
   const id=this.p.partyId||'solo';
   enemy.damageBy[id]=(enemy.damageBy[id]||0)+Math.min(enemy.hp,amount);
  }
  enemy.hp-=amount;enemy.flash=.15;
  this.emit('float',{x:enemy.x,y:enemy.y-65,text:String(amount),color:'#ffe3a4'});
  if(enemy.hp>0)return;
  const duel=Number.isFinite(enemy.duelAt);
  const seconds=Math.max(1,Math.ceil(this.time-(duel?enemy.duelAt:enemy.startedAt??this.time)));
  const results=[];
  const xpFactor=this.trial?1.5:1;
  const baseXp=Math.round((enemy.boss?zone.bossXp:zone.mobXp)*xpFactor);
  const xp=duel?Math.round(baseXp*.45):baseXp;
  const bossGold=this.trial?180:100;
  for(const member of this.party()){
   if(!enemy.boss&&dist(member,enemy)>=800&&member!==this.p)continue;
   this.as(member,()=>{
    const eligible=!zone.cores||Number.isSafeInteger(this.emergencyCycle)&&member.runes.lastEmergency<this.emergencyCycle;
    const earnedXp=eligible?xp:0,earnedGold=eligible?(duel?55:enemy.boss?bossGold:8):0;
    if(earnedXp)this.gain(earnedXp);
    member.gold+=earnedGold;
    if(this.zone===1&&!enemy.boss&&member.patrolKills!==null)member.patrolKills=Math.min(12,member.patrolKills+1);
    if(enemy.boss&&this.zone===1&&member.job==='blind')member.trialCleared=true;
    if(enemy.boss){
     const relics=zone.rewards.filter(reward=>!member.relics.includes(reward.id)).map(reward=>reward.id);
     member.relics.push(...relics);
     if(!duel&&eligible)member.potions+=2;
     const embers=duel||!eligible?0:recordClear(member,this.zone,this.trial,seconds);
     const masteryPoints=duel||!eligible?0:masteryReward(this.zone,this.trial);
     if(masteryPoints)grantMastery(member,masteryPoints,this.trial);
     const materials=duel||!eligible?{fragments:0,cores:0}:awardRunes(member,zone,this.trial,this.emergencyCycle);
     const receipt={zone:this.zone,duel,trial:this.trial,embers,masteryPoints,seconds,xp:earnedXp,
      gold:earnedGold,potions:duel||!eligible?0:2,relics,...materials,repeat:!eligible,damage:enemy.damageBy[member.partyId||'solo']||0};
     member.lastResult=receipt;
     results.push({name:member.name,job:member.job,partyId:member.partyId,receipt});
    }
    if(duel&&dist(member,enemy)<800){
     member.duelBest[this.zone]=Math.min(member.duelBest[this.zone]??Infinity,seconds);
    }
   });
  }
  const progress=this.progress[this.zone];
  if(!duel)progress.kills++;
  this.loot.push({x:enemy.x,y:enemy.y,life:8});
  this.emit('fx',{kind:'burst',x:enemy.x,y:enemy.y,r:enemy.boss?200:45,color:'#e8bb6b'});
  if(!enemy.boss){this.unlockBoss();return;}
  if(duel)this.notice('再戦クリア · '+seconds+'秒',true);
  else{
   progress.clear=true;
   if(this.freshRuns)progress.completed=true;
   this.notice(this.freshRuns||this.zone>=STORY_COUNT?'討伐完了 · 宵鐘の町へ帰還します':['東の門から地下聖堂へ','巡礼者を解放した。町の鐘守に報告しよう','潮標が共鳴した。東の門から観測塔へ','番人が倒れた。町の鐘守に星盤の真相を報告しよう'][this.zone],true);
  }
  this.emit('clear');
  if(this.localParty)this.emit('result',{results});
  else for(const result of results)this.emit('result',{results:[result],audience:result.partyId});
 }
 revive(player,position,health=.55,announce=true){
  Object.assign(player,position,{hp:Math.max(1,Math.ceil(player.maxhp*health)),
   mp:Math.max(player.mp,Math.ceil(player.maxmp*.5)),inv:3,cast:null,downUntil:0,pose:0});
  if(announce){
   this.emit('fx',{kind:'level',x:player.x,y:player.y,r:102,color:'#f8dfa3'});
   this.emit('sound',{name:'heal'});
   this.emit('revive',{audience:player.partyId});
  }
 }
 wipeIfEmpty(){
  if(this.zone>=0&&this.party().every(downed))this.wiped=true;
  return this.wiped;
 }
 revivalTarget(){
  return this.party().filter(member=>downed(member)&&dist(this.p,member)<=SKILLS.blessing.range&&this.los(this.p,member))
   .sort((a,b)=>dist(this.p,a)-dist(this.p,b))[0];
 }
 hurt(n,boss=false){
  const p=this.p;
  if(downed(p)||this.wiped||p.inv>0||dist(p,START)<95)return;
  const reduction=(p.guard>0?.3:0)+this.bonus('def')+(JOBS[p.job].def||0)+
   runeBonus(p,'ward','def')+(boss?runeBonus(p,'ward','bossDef'):0);
  n=Math.max(1,Math.round(n*(1-Math.min(.88,reduction))));p.hp=Math.max(0,p.hp-n);p.inv=.45;
  this.emit('float',{x:p.x,y:p.y-65,text:'−'+n,color:'#ff8d91'});
  this.emit('fx',{kind:'hurt',x:p.x,y:p.y,r:45,color:'#f87171'});
  if(p.hp===0){
   Object.assign(p,{downUntil:this.time+REVIVE_SECONDS,cast:null,pose:0,walk:false,guard:0});
   this.notice(p.name+'が戦闘不能になった',true);
   this.wipeIfEmpty();
  }
 }
 action(type,value){const p=this.p;
  if(downed(p)||this.wiped)return false;
  if(type==='attack'){if(this.zone===-1||p.cd>0||p.cast)return false;p.cd=.38;p.pose=2;p.poseTime=.3;const e=this.target(95);if(e){p.fx=(e.x-p.x)/(dist(e,p)||1);p.fy=(e.y-p.y)/(dist(e,p)||1);const crit=this.random()<Math.min(.3,.1+p.alloc.crit*.02);this.hit(e,this.damage('attack')*(crit?1.5+p.alloc.crit*.05:1));}this.emit('fx',{kind:'slash',x:p.x,y:p.y,r:78,color:'#e6d7b8',angle:Math.atan2(p.fy,p.fx)});this.emit('sound',{name:'sword'});return true;}
  if(type==='dash'){if(p.dash>0)return false;p.dash=JOBS[p.job].dodgeCd??2;p.inv=JOBS[p.job].dodgeInv??.4;p.cast=null;p.poseTime=.3;p.pose=1;const old={x:p.x,y:p.y};dashActor(this,p);this.emit('fx',{kind:'dash',...old,x2:p.x,y2:p.y,r:55,color:'#9cdde5'});this.emit('sound',{name:'dash'});return true;}
  if(type==='skill'){if(this.zone===-1)return false;const id=skillsFor(p)[value],s=SKILLS[id];if(!s||!spellLearned(p,id)||p.cast||p.cool[id]>0)return false;if(s.kind==='revive'&&!this.revivalTarget()){this.notice('範囲内に蘇生できる仲間がいません');return false;}if(p.mp<s.cost){this.notice('MPが足りません');return false;}if(s.hp&&p.hp<=s.hp){this.notice(s.name+'にはHP'+(s.hp+1)+'以上が必要です');return false;}p.mp-=s.cost;if(s.hp)p.hp-=s.hp;p.cool[id]=s.cd;p.cast={id,left:s.cast};p.pose=3;p.poseTime=s.cast+.3;this.emit('fx',{kind:'cast',x:p.x,y:p.y,r:65,color:s.color,duration:s.cast});return true;}
  if(type==='potion'){if(p.potions<=0){this.notice('回復薬がありません');return false;}if(p.hp===p.maxhp&&p.mp===p.maxmp)return false;p.potions--;const boost=1+runeBonus(p,'spirit','recovery');p.hp=Math.min(p.maxhp,p.hp+p.maxhp*.6*boost);p.mp=Math.min(p.maxmp,p.mp+45*boost);this.emit('sound',{name:'heal'});this.notice('回復薬を使用');return true;}
  if(type==='stat'){if(!this.canTrain(value))return false;p.pt--;p.alloc[value]++;if(value==='maxhp'){p.maxhp+=HP_PER_POINT;p.hp+=HP_PER_POINT;}else if(value==='maxmp'){p.maxmp+=10;p.mp+=10;}else if(value==='magic')p.magic+=p.alloc.magic<=50?2:1;return true;}
  if(type==='buy'){if(this.zone!==-1||dist(p,TOWN.places[1])>=115)return false;const i=ITEMS.find(x=>x.id===value);if(!i||p.owned.includes(value)||p.gold<i.price||p.relics.length<(i.relics||0))return false;p.gold-=i.price;p.owned.push(value);p.gear[i.slot]=value;return true;}
  if(type==='forge'){
   if(!upgradeEquipment(p,this.zone,value))return false;
   this.notice(ITEMS.find(item=>item.id===value).name+'を +'+p.forge.ranks[value]+' に強化しました');
   this.emit('clear');return true;
  }
  if(type==='equip'){const i=ITEMS.find(x=>x.id===value);if(!i||!p.owned.includes(value))return false;p.gear[i.slot]=value;return true;}
  if(type==='rune-upgrade'||type==='rune-equip'){
   if(!changeRune(p,this,value,type==='rune-upgrade'))return false;
   this.emit('clear');return true;
  }
  if(type==='mastery'){
   if(this.zone!==-1||!unlockMastery(p,value))return false;
   this.notice('スキルツリーを解放しました');this.emit('clear');return true;
  }
  if(type==='talent'){if(p.job!=='blind'||!['sight','speed'].includes(value)||p.talents[value]||p.pt<10)return false;p.pt-=10;p.talents[value]=true;return true;}
  if(type==='learn'){
   if(!learnSpell(p,this.zone,value))return false;
   this.notice(SKILLS[value].name+'を習得しました');this.emit('clear');return true;
  }
  if(type==='job')return this.changeJob(value);
  if(type==='advance-job')return this.advanceJob(value);
  if(type==='promote'){
   if(!this.canPromote())return false;
   p.jobBuilds.blind=copyBuild(p);p.samuraiUnlocked=true;
   p.job='samurai';p.maxhp=10;p.hp=10;p.atk=JOBS.samurai.atk;
   p.cool={};p.cast=null;this.notice('心眼が覚醒した — サムライ');this.emit('clear');return true;
  }
  if(type==='interact')return this.interact();
  if(type==='travel'||type==='trial'){
   const gate=TOWN.places.find(place=>place.id==='gate');
   if(this.zone!==-1||dist(p,gate)>=110||!canEnterZone(this,value)||ZONES[value].cores)return false;
   if(ZONES[value].needsThird&&!this.party().some(actor=>JOBS[actor.job].tier===3))return false;
   if(type==='trial'&&!canEnterTrial(this,value))return false;
   this.travel(value,type==='trial');return true;
  }
  return false;
 }
 resolveUltimate(skill){
  const p=this.p,tier=masteryTier(p),ascended=tier>=2,legend=tier===3;
  const range=legend?930:ascended?680:skill.range;
  this.emit('fx',{kind:'ultimate',x:p.x,y:p.y,r:range,color:skill.color,pattern:skill.pattern,
   ascended,legend,duration:legend?3.2:ascended?2.15:1.15});
  this.emit('sound',{name:skill.pattern==='sanctuary'?'heal':skill.pattern==='astral'?'gravity':'sword'});
  if(skill.pattern==='sanctuary'){
   for(const ally of this.party())if(!downed(ally)&&dist(p,ally)<=range){
    ally.hp=Math.min(ally.maxhp,ally.hp+Math.ceil(ally.maxhp*(ascended?.85:.55)+p.magic*.7));
    ally.guard=Math.max(ally.guard,legend?14:ascended?10:6);
   }
   return;
  }
  if(skill.pattern==='bastion'){
   for(const ally of this.party())if(!downed(ally)&&dist(p,ally)<=range)ally.guard=Math.max(ally.guard,legend?14:ascended?10:6);
  }
  if(p.job==='blind'||p.job==='bladeSaint')p.inv=Math.max(p.inv,ascended?1.6:.8);
  const power=skill.magicPower?this.damage('ultimate-'+p.job):50+this.damage('attack')*3;
  for(const enemy of this.enemies.slice())if(enemy.hp>0&&dist(p,enemy)<=range&&this.los(p,enemy)){
   if(skill.pattern==='bastion'){enemy.taunt=p;enemy.tauntUntil=this.time+8;}
   this.hit(enemy,power*(legend?2.3:ascended?1.8:1));
  }
 }
 resolve(id){const p=this.p,s=SKILLS[id];
  if(s.kind==='ultimate'){this.resolveUltimate(s);return;}
  if(s.kind==='revive'){const ally=this.revivalTarget();if(ally)this.revive(ally,ally,.5);return;}
  const e=this.target(s.range),pos=e||{x:p.x+p.fx*140,y:p.y+p.fy*140};this.emit('sound',{name:s.kind==='heal'||s.kind==='grace'?'heal':id==='fire'?'fire':'gravity'});
  if(s.kind==='shot'){const a=Math.atan2(pos.y-p.y,pos.x-p.x);this.shots.push({x:p.x,y:p.y,vx:Math.cos(a)*400,vy:Math.sin(a)*400,life:1.5,id,owner:p,damage:this.damage(id),color:s.color});}
  else if(s.kind==='heal'){
   for(const member of this.party())if(!downed(member)&&dist(p,member)<s.range)member.hp=Math.min(member.maxhp,member.hp+Math.max(1,Math.round(member.maxhp*.4+p.magic*.3)));
  }
  else if(s.kind==='rally')p.hp=Math.min(p.maxhp,p.hp+Math.ceil(p.maxhp*.24));
  else if(s.kind==='parry')p.inv=Math.max(p.inv,.85);
  else if(s.kind==='taunt'){
   p.guard=Math.max(p.guard,2.5);
   for(const target of this.enemies)if(dist(target,p)<s.range&&this.los(p,target)){target.taunt=p;target.tauntUntil=this.time+8;}
  }
  else if(s.kind==='bulwark'){
   for(const member of this.party())if(!downed(member)&&dist(p,member)<=s.range){
    member.guard=Math.max(member.guard,7);
    this.emit('fx',{kind:'cast',x:member.x,y:member.y,r:70,color:s.color,duration:.9});
   }
   for(const target of this.enemies)if(dist(target,p)<380&&this.los(p,target)){target.taunt=p;target.tauntUntil=this.time+9;}
  }
  else if(s.kind==='lunge'){
   const angle=Math.atan2(pos.y-p.y,pos.x-p.x);
   const travel=Math.min(115,Math.max(0,dist(p,pos)-45));
   for(let distance=0;distance<travel;distance+=5)this.move(p,Math.cos(angle)*5,Math.sin(angle)*5);
   if(e&&dist(e,p)<110&&this.los(p,e))this.hit(e,this.damage(id));
  }
  else if(s.kind==='guard')p.guard=Math.max(p.guard,p.job==='tank'?6.5:5);
  else if(s.kind==='focus')p.focus=12;
  else if(s.kind==='grace')this.fields.push({kind:'grace',x:p.x,y:p.y,r:170,life:12,tick:0,color:s.color});
  else if(s.kind==='well')this.fields.push({kind:'well',x:pos.x,y:pos.y,r:180,life:3,tick:0,owner:p,damage:this.damage(id),color:s.color});
  else if(s.kind==='beam'){const a=Math.atan2(pos.y-p.y,pos.x-p.x),end={x:p.x+Math.cos(a)*s.range,y:p.y+Math.sin(a)*s.range};for(const t of this.enemies){const dx=t.x-p.x,dy=t.y-p.y,along=dx*Math.cos(a)+dy*Math.sin(a),cross=Math.abs(dx*Math.sin(a)-dy*Math.cos(a));if(along>=0&&along<s.range&&cross<(id==='heavenslash'?74:40)&&this.los(p,t))this.hit(t,this.damage(id));}this.emit('fx',{kind:'beam',x:p.x,y:p.y,x2:end.x,y2:end.y,r:60,color:s.color});}
  else if(s.kind==='area')for(const t of this.enemies)if(dist(t,p)<s.range&&this.los(p,t))this.hit(t,this.damage(id));
  this.emit('fx',{kind:id==='sakura'||id==='oni'?'slash':id==='nova'?'nova':'burst',x:p.x,y:p.y,r:s.range>350?100:s.range,color:s.color,angle:Math.atan2(p.fy,p.fx)});
 }
 stepPlayer(dt,input={x:0,y:0}){const p=this.p;
  if(this.wiped)return;
  if(downed(p)){
   if(this.time>=p.downUntil)this.revive(p,START);
   else return;
  }
  for(const k of ['cd','dash','inv','guard','focus','poseTime'])p[k]=Math.max(0,p[k]-dt);for(const k in p.cool)p.cool[k]=Math.max(0,p.cool[k]-dt);p.mp=Math.min(p.maxmp,p.mp+((isCaster(p.job)?4.2+p.alloc.maxmp*.11:4)+(hasMastery(p,'flow')?1.4:0)+runeBonus(p,'spirit','mp'))*dt);walkActor(this,p,{x:input.x||0,y:input.y||0},dt);if(p.poseTime<=0)p.pose=p.walk?1:0;if(p.cast){p.cast.left-=dt;if(p.cast.left<=0){const id=p.cast.id;p.cast=null;this.resolve(id);}}
 }
 step(dt,input){
  dt=clamp(dt,0,.05);this.time+=dt;this.stepPlayer(dt,input);this.stepEnemies(dt);
 }
 stepEnemies(dt){
  if(this.zone===-1||this.wiped)return;
  const party=this.party();
  const targets=party.filter(member=>!downed(member)&&dist(member,START)>=95);
  const zone=ZONES[this.zone],encounter=zone.encounter;
  for(const e of this.enemies){
   if(this.wiped)return;
   if(e.hp<=0)continue;
   if(e.mechanic){stepBossMechanic(this,e,party,dt);continue;}
   if(e.boss&&e.hp<e.max*.5&&e.phase===1){
    e.phase=2;this.notice(zone.boss+' · 第二形態',true);
    this.emit('fx',{kind:'nova',x:e.x,y:e.y,r:180,color:'#ff8357'});
   }
   if(e.boss&&encounter&&e.hp<e.max*.2&&e.phase<3){
    e.phase=3;this.notice(zone.boss+' · 暴走',true);
    this.emit('fx',{kind:'nova',x:e.x,y:e.y,r:290,color:'#eb74c8'});
   }
   const anchorDistance=dist(e,START);
   if(anchorDistance<118){
    const dx=e.x-START.x,dy=e.y-START.y;
    this.move(e,(dx||1)/(anchorDistance||1)*115*dt,dy/(anchorDistance||1)*115*dt);
    e.tell=0;e.pose=1;continue;
   }
   if(!targets.length){e.tell=0;e.pose=0;continue;}
   const p=e.tauntUntil>this.time&&targets.includes(e.taunt)?e.taunt:targets.reduce((a,b)=>dist(e,a)<=dist(e,b)?a:b);
   e.cd-=dt;e.flash=Math.max(0,e.flash-dt);
   const d=dist(e,p),dx=p.x-e.x,dy=p.y-e.y;
   e.face=dx<0?-1:1;
   if(e.boss&&d<460)e.specialCd-=dt;
   if(e.tell>0){
    e.pose=3;e.tell-=dt;
    if(e.tell<=0)this.landEnemyAttack(e,party,encounter);
    continue;
   }
   e.pose=0;
   if(d<(e.boss?800:450)&&d>45){
    this.move(e,dx/d*(e.boss?75:84)*dt,dy/d*(e.boss?75:84)*dt,e.boss?22:13);e.pose=1;
   }
   if(e.cd<=0&&d<(e.boss?340:65)&&this.los(e,p)){
    if(e.boss&&e.specialCd<=0)startBossMechanic(this,e,p,targets);
    else this.telegraphEnemyAttack(e,p,encounter);
   }
  }
  for(const s of this.shots){s.life-=dt;const steps=Math.ceil(Math.hypot(s.vx,s.vy)*dt/10);for(let i=0;i<steps&&s.life>0;i++){s.x+=s.vx*dt/steps;s.y+=s.vy*dt/steps;if(this.blocked(s.x,s.y,3)){s.life=0;break;}const e=this.enemies.find(e=>e.hp>0&&dist(s,e)<(e.boss?35:22));if(e){this.as(s.owner,()=>this.hit(e,s.damage));s.life=0;this.emit('fx',{kind:'burst',x:s.x,y:s.y,r:45,color:s.color});}}}
  for(const f of this.fields){f.life-=dt;f.tick-=dt;if(f.kind==='grace'&&f.tick<=0){f.tick=1;for(const p of party)if(!downed(p)&&dist(f,p)<f.r){p.hp=Math.min(p.maxhp,p.hp+Math.max(1,p.maxhp*.06));p.guard=Math.max(p.guard,1.1);}}if(f.kind==='well'){for(const e of this.enemies)if(dist(e,f)<f.r&&!e.boss){const d=dist(e,f)||1;this.move(e,(f.x-e.x)/d*65*dt,(f.y-e.y)/d*65*dt);}if(f.life<=0){for(const e of this.enemies)if(dist(e,f)<f.r&&this.los(f,e))this.as(f.owner,()=>this.hit(e,f.damage));this.emit('fx',{kind:'nova',x:f.x,y:f.y,r:f.r,color:f.color});}}}
  this.shots=this.shots.filter(s=>s.life>0);this.fields=this.fields.filter(f=>f.life>0);this.enemies=this.enemies.filter(e=>e.hp>0);this.loot=this.loot.filter(l=>(l.life-=dt)>0);this.spawnTime+=dt;if(!zone.cores&&this.spawnTime>4){this.spawnTime=0;if(this.enemies.filter(e=>!e.boss).length<10)this.spawn();}
 }
 telegraphEnemyAttack(e,p,encounter){
  e.tell=e.tellMax=e.boss?(this.zone>0?1.05:1):.58;
  e.tx=p.x;e.ty=p.y;e.radius=e.boss?e.phase===2?135:100:55;e.attackType='circle';
  if(!e.boss)return;
  if(encounter){
   e.attackType=encounter.patterns[e.rotation++%encounter.patterns.length];
   e.tell=e.tellMax=e.phase===3?.83:e.phase===2?1.08:1.3;
   e.radius=e.attackType==='ring'?280:e.attackType==='cross'?280:e.phase===3?165:130;
   if(e.attackType==='ring'){e.tx=e.x;e.ty=e.y;}
   return;
  }
  if(this.zone===0&&this.random()<.5)e.attackType='charge';
  if(this.zone>=1&&e.phase===2&&this.random()<.65){
   e.attackType='ring';e.tx=e.x;e.ty=e.y;e.radius=this.zone===3?235:195;
  }
  if(this.zone===2&&e.attackType==='circle'&&this.random()<.65)e.attackType='charge';
  if(this.zone===3&&e.attackType==='circle'){e.attackType='cross';e.radius=245;}
 }
 landEnemyAttack(e,party,encounter){
  const zone=ZONES[this.zone];
  const phaseFactor=e.phase===3?1.45:e.phase===2?(encounter?1.2:1.35):1;
  const damage=e.boss?zone.bossDamage*phaseFactor:zone.mobDamage;
  for(const p of party){
   const distance=dist(p,{x:e.tx,y:e.ty});
   const cross=Math.abs(p.x-e.tx)<37||Math.abs(p.y-e.ty)<37;
   const near=e.attackType==='charge'?this.lineHit(p,e,{x:e.tx,y:e.ty},40):
    distance<e.radius&&(e.attackType!=='ring'||distance>65)&&(e.attackType!=='cross'||cross);
   if(near&&this.los(e,p))this.as(p,()=>this.hurt(damage*(this.trial?1.4:1),e.boss));
  }
  if(e.attackType==='charge'){
   const a=Math.atan2(e.ty-e.y,e.tx-e.x),length=encounter?Math.min(300,dist(e,{x:e.tx,y:e.ty})):150;
   for(let distance=0;distance<length;distance+=5)this.move(e,Math.cos(a)*5,Math.sin(a)*5,22);
  }
  this.emit('fx',{kind:'burst',x:e.tx,y:e.ty,r:e.radius,color:'#ff8467'});
  e.cd=e.boss?(encounter?e.phase===3?1.1:e.phase===2?1.65:2.3:e.phase===2?1.6:2.6):1.1;
  e.pose=2;
 }
 lineHit(p,a,b,r){const dx=b.x-a.x,dy=b.y-a.y,t=clamp(((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy||1),0,1);return dist(p,{x:a.x+dx*t,y:a.y+dy*t})<r;}
 save(){return {version:8,seed:this.seed,zone:this.zone,trial:this.trial,storyAccepted:this.storyAccepted,p:structuredClone(this.p),progress:structuredClone(this.progress)};}
 static load(s){if(!s||![2,3,4,5,6,7,8].includes(s.version)||!Object.hasOwn(JOBS,s.p?.job)||!Array.isArray(s.progress)||s.progress.length!==(s.version>=8?ZONES.length:s.version>=6?CROWN_START:s.version>=4?STORY_COUNT:2)||!Number.isInteger(s.zone)||s.zone< -1||s.zone>=s.progress.length)throw Error('セーブデータの形式が不正です');const w=new World(s.p.name,s.p.job,s.seed);const p=s.p;for(const k of ['hp','maxhp','mp','maxmp','lv','xp','pt','atk','magic','gold','x','y','potions'])if(!Number.isFinite(p[k])||p[k]<0)throw Error('セーブデータの数値が不正です');if(p.maxhp<1||p.maxmp<1||p.lv<1||p.lv>9999||!p.alloc||!p.gear||!p.talents||!Array.isArray(p.owned))throw Error('セーブデータが破損しています');for(const k of Object.keys(w.p.alloc))if(!Number.isFinite(p.alloc[k])||p.alloc[k]<0)throw Error('能力値が不正です');for(const id of p.owned)if(!ITEMS.some(i=>i.id===id))throw Error('装備が不正です');for(const id of Object.values(p.gear))if(id!==null&&!p.owned.includes(id))throw Error('未所持の装備です');for(const v of s.progress)if(!Number.isFinite(v.kills)||v.kills<0||typeof v.clear!=='boolean')throw Error('進行状況が不正です');for(const slot of ['weapon','armor'])if(p.gear[slot]!==null&&!ITEMS.some(i=>i.id===p.gear[slot]&&i.slot===slot))throw Error('装備スロットが不正です');for(const k of ['fx','fy','cd','dash','inv','guard','focus','poseTime'])if(!Number.isFinite(p[k]))throw Error('状態値が不正です');w.p={...w.p,...structuredClone(p),name:String(p.name).trim().slice(0,16)||'旅人',cool:{},cast:null,inv:2,pose:0,poseTime:0};
  w.p.maxhp=restoredMaxHp(p.job,p,s.version<7);
  if(s.version===2&&isCaster(p.job)){
   const moved=Math.min(p.alloc.atk,Math.max(0,20-p.alloc.maxmp));
   w.p.alloc.maxmp+=moved;w.p.pt+=p.alloc.atk-moved+p.alloc.crit;
   w.p.alloc.atk=0;w.p.alloc.crit=0;w.p.maxmp=100+w.p.alloc.maxmp*10;
  }
  w.p.learnedSpells=readSpells(p);
  w.p.tankUnlocked=Boolean(p.tankUnlocked||p.job==='tank'||p.jobBuilds?.tank);
  w.p.downUntil=0;
  w.p.samuraiUnlocked=Boolean(p.samuraiUnlocked||p.job==='samurai');
  w.p.trialCleared=Boolean(p.trialCleared||(s.version<4&&p.job==='blind'&&s.progress[1].clear));
  w.p.jobBuilds=Object.fromEntries(Object.keys(JOBS).flatMap(job=>{
   const build=readBuild(job,p.jobBuilds?.[job],s.version<7);return build?[[job,build]]:[];
  }));
  w.p.duelBest=Object.fromEntries(ZONES.flatMap((_,index)=>{
   const seconds=p.duelBest?.[index];return Number.isInteger(seconds)&&seconds>0?[[index,seconds]]:[];
  }));
  w.p.forge=readForge(p.forge,w.p.owned);
  w.p.runes=readRunes(p.runes);
  w.p.masteries=readMasteries(p.masteries);
  w.p.relics=[...new Set(Array.isArray(p.relics)?p.relics.filter(id=>ZONES.some(zone=>zone.rewards.some(cache=>cache.id===id))):[])];
  w.p.patrolKills=Number.isInteger(p.patrolKills)?clamp(p.patrolKills,0,12):null;
  w.p.hp=clamp(s.version<7&&p.maxhp!==w.p.maxhp?Math.round(p.hp/p.maxhp*w.p.maxhp):p.hp,1,w.p.maxhp);w.p.mp=clamp(p.mp,0,w.p.maxmp);
  w.zone=s.version===2||ZONES[s.zone]?.cores?-1:s.zone;
  w.walls=makeWalls(w.zone);
  w.trial=w.zone>=0&&s.trial===true&&(s.progress[w.zone]?.clear||s.progress[w.zone]?.completed===true);
  w.storyAccepted=Boolean(s.storyAccepted||s.progress.some(v=>v.kills>0||v.clear));
  w.progress=ZONES.map((_,i)=>s.progress[i]||emptyProgress()).map((entry,i)=>({
   kills:entry.kills,clear:entry.clear,...(entry.completed===true?{completed:true}:{}),
   seals:ZONES[i].seals.filter(seal=>entry.clear||Array.isArray(entry.seals)&&entry.seals.includes(seal.id)).map(seal=>seal.id)
  }));
  if(s.version<5){
   for(const [index,entry] of w.progress.entries())if(entry.clear){
    for(const relic of ZONES[index].rewards)if(!w.p.relics.includes(relic.id))w.p.relics.push(relic.id);
   }
  }
  const result=p.lastResult;
  w.p.lastResult=null;
  if(Number.isInteger(result?.zone)&&ZONES[result.zone]&&
   ['seconds','xp','gold','potions','damage'].every(key=>Number.isSafeInteger(result[key])&&result[key]>=0)){
   const zone=ZONES[result.zone];
   w.p.lastResult={zone:result.zone,duel:Boolean(result.duel),trial:result.trial===true,embers:Number.isSafeInteger(result.embers)&&result.embers>=0?Math.min(result.embers,emberReward(result.zone,true)):0,masteryPoints:Number.isSafeInteger(result.masteryPoints)&&result.masteryPoints>=0?Math.min(result.masteryPoints,masteryReward(result.zone,true)):0,
    fragments:Number.isSafeInteger(result.fragments)?clamp(result.fragments,0,(zone.fragments||0)*2):0,cores:Number.isSafeInteger(result.cores)?clamp(result.cores,0,zone.cores||0):0,repeat:result.repeat===true,seconds:result.seconds,xp:result.xp,
    gold:result.gold,potions:result.potions,damage:result.damage,
    relics:zone.rewards.filter(item=>Array.isArray(result.relics)&&result.relics.includes(item.id)).map(item=>item.id)};
  }
  if(w.zone!==s.zone||s.version===2||w.blocked(p.x,p.y))Object.assign(w.p,w.zone===-1?TOWN.spawn:START);
  w.populate();return w;}
}
// Commands and snapshots form the boundary for a future authoritative server.
export class LocalSession{
 constructor(world,guest=null){
  this.world=world;this.queue=[];
  if(guest){
   world.localParty=true;
   world.p.partyId='local-one';guest.partyId='local-two';
   if(world.blocked(guest.x,guest.y)||dist(world.p,guest)>460){
    Object.assign(guest,{x:world.p.x,y:world.p.y});
   }
   this.guest=guest;
   world.players=new Map([['local-one',world.p],['local-two',guest]]);
   world.allies=[guest];
   for(const enemy of world.enemies){
    if(enemy.boss&&enemy.max===ZONES[world.zone].bossHP){
     const fraction=enemy.hp/enemy.max;
     enemy.max=Math.round(enemy.max*1.48);enemy.hp=Math.round(enemy.max*fraction);
    }
   }
  }else delete world.p.partyId;
 }
 send(type,value,seat=1){this.queue.push({type,value,seat});}
 tick(dt,input,guestInput){
  const world=this.world,leader=world.p;
  for(const command of this.queue){
   const actor=command.seat===1?leader:this.guest;
   if(actor)world.as(actor,()=>world.action(command.type,command.value));
  }
  this.queue=[];
  if(!this.guest){world.step(dt,input);this.finishRun();return;}
  const before=[{x:leader.x,y:leader.y},{x:this.guest.x,y:this.guest.y}];
  world.time+=dt;
  world.stepPlayer(dt,input);
  world.as(this.guest,()=>world.stepPlayer(dt,guestInput));
  const gap=dist(leader,this.guest);
  if(gap>460){
   for(const [index,actor] of [leader,this.guest].entries()){
    const other=index===0?this.guest:leader;
    if(dist(before[index],other)<dist(actor,other))Object.assign(actor,before[index]);
   }
   if(dist(leader,this.guest)>540)Object.assign(this.guest,{x:leader.x,y:leader.y});
  }
  world.stepEnemies(dt);
  this.finishRun();
 }
 finishRun(){
  const w=this.world;
  if(w.wiped){
   w.emit('wipe',{zone:w.zone});w.travel(-1);
  }else if(w.freshRuns&&w.progress[w.zone]?.clear)w.travel(-1);
 }
 snapshot(){return this.world;}
 drain(){return this.world.events.splice(0);}
 save(){
  const save=this.world.save();
  save.localGuest=this.guest?structuredClone(this.guest):this.world.storedGuest||null;
  return save;
 }
 static loadGuest(save){
  if(!save?.localGuest)return null;
  try{return World.load({...save,p:save.localGuest}).p;}catch{return null;}
 }
}
