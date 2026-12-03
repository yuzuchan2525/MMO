export const VERSION='0.10.0';
export const TILE=48, COLS=46, ROWS=36, WIDTH=TILE*COLS, HEIGHT=TILE*ROWS;
export const PROMOTION_LEVEL=50;
export const TANK_LEVEL=10, REVIVE_SECONDS=60;
export const HP_PER_POINT=10;
export function xpGoal(level){
 const advancedLevels=Math.max(0,level-10);
 return 55+(level-1)*48+advancedLevels*(advancedLevels-1)/2;
}
export const START={x:7*TILE,y:17*TILE}, GATE={x:39*TILE,y:17*TILE};
const point=(x,y)=>({x:x*TILE,y:y*TILE});
export const TOWN={
 name:'宵鐘の町',spawn:point(21,13.5),
 places:[
  {id:'warden',...point(22,12),name:'鐘守イリス',art:0},
  {id:'smith',...point(9,12),name:'鍛冶師ガロン',art:1},
  {id:'inn',...point(35,12),name:'宿屋のミラ',art:2},
  {id:'gate',...point(41,17),name:'巡礼門'},
  {id:'guild',...point(27,20),name:'職業の祭壇'}
 ]
};
export const RECALL=point(5,19), DUEL=point(39,21);
export const isCaster=job=>job==='mage'||job==='healer';
export const JOBS={
 warrior:{name:'戦士',row:0,hp:120,hpGrowth:5,atk:14,magic:8,speed:156,color:'#d4b27c',skills:['quake','guard','cleave','rally'],desc:'安定した前衛。震地撃で敵を払い、鉄壁で猛攻を受け止める。'},
 mage:{name:'魔法使い',row:2,hp:90,hpGrowth:3,atk:8,magic:16,speed:156,color:'#bb9aef',skills:['fire','light','gravity','nova'],desc:'遠距離から戦場を制圧する魔法職。詠唱とMP管理が勝負を分ける。'},
 healer:{name:'ヒーラー',row:1,hp:100,hpGrowth:3,atk:8,magic:13,speed:156,color:'#e4d2a1',skills:['judgment','heal','grace','blessing'],desc:'回復と聖域で粘り強く戦う。天罰で敵を撃ち抜く支援職。'},
 tank:{name:'タンク',tier:2,row:0,hp:250,hpGrowth:7,atk:15,magic:6,speed:142,def:.20,strike:1.4,color:'#a7c9d9',skills:['quake','guard','taunt','rally'],desc:'常時20%軽減。長い鉄壁と挑発で仲間を守る。'},
 spellsword:{name:'魔剣士',row:3,hp:105,hpGrowth:4,atk:12,magic:12,speed:162,color:'#efaaa5',skills:['cleave','sakura','lunge','guard'],desc:'敵に踏み込み、剣技を連ねる機動型。攻撃はすべて物理。'},
 blind:{name:'心眼',row:3,hp:1,hpGrowth:0,atk:25,magic:10,speed:128,dodgeCd:1.65,dodgeInv:.52,color:'#f2a8c4',skills:['sakura','focus','parry','lunge'],desc:'HP1・狭い視界の高難度職。開眼と桜舞を磨き、Lv50・二章踏破でサムライへ。'},
 samurai:{name:'サムライ',tier:2,row:3,hp:10,hpGrowth:0,atk:35,magic:15,speed:174,strike:3.1,dodgeCd:1.6,dodgeInv:.54,color:'#ffb1cb',skills:['oni','sakura','parry','lunge'],desc:'心眼から覚醒した剣士。短い間隔で回避し、HP5を消費する鬼紅桜を放つ。'},
 sentinel:{name:'聖塞騎士',tier:3,row:0,hp:330,hpGrowth:9,atk:25,magic:6,speed:152,def:.29,strike:1.6,color:'#9af3f2',skills:['quake','bulwark','taunt','rally'],desc:'常時29%軽減。聖塞の誓いで味方を守り、敵の攻撃を引き受ける。'},
 bladeSaint:{name:'剣聖',tier:3,row:3,hp:24,hpGrowth:0,atk:55,magic:15,speed:184,strike:3.55,dodgeCd:1.3,dodgeInv:.64,color:'#ffe1a7',skills:['heavenslash','oni','parry','lunge'],desc:'短い間隔で回避をつなぎ、HP7を消費する天裂きで敵の列を断つ。'}
};
export const THIRD_JOBS={sentinel:{from:'tank',level:45,zone:6},bladeSaint:{from:'samurai',level:60,zone:6}};
export const isStartingJob=job=>Object.hasOwn(JOBS,job)&&!JOBS[job].tier;
export const SKILLS={
 cleave:{name:'薙ぎ払い',cost:14,cd:3,cast:.2,icon:0,color:'#e7bd88',range:125,kind:'area'},
 lunge:{name:'踏み込み',cost:10,cd:4,cast:.15,icon:0,color:'#efbba1',range:220,kind:'lunge'},
 parry:{name:'見切り',cost:15,cd:8,cast:.1,icon:10,color:'#dcb6c4',range:55,kind:'parry'},
 rally:{name:'息を整える',cost:20,cd:18,cast:.55,icon:10,color:'#d8c89a',range:60,kind:'rally'},
 taunt:{name:'挑発',cost:14,cd:9,cast:.25,icon:10,color:'#ffbf82',range:380,kind:'taunt'},
 blessing:{name:'蘇生の祈り',cost:50,cd:35,cast:1.5,icon:9,color:'#f8dfa3',range:260,kind:'revive'},
 fire:{name:'火球',cost:10,cd:1.8,cast:.22,icon:4,color:'#ffa154',range:540,kind:'shot',magicPower:[18,.85]},
 light:{name:'雷閃',cost:23,cd:5,cast:.45,icon:5,color:'#8bdcff',range:680,kind:'beam',magicPower:[30,2.35]},
 gravity:{name:'グラヴィティ',cost:33,cd:9.5,cast:.65,icon:6,color:'#b68aff',range:250,kind:'well',magicPower:[48,3.15]},
 nova:{name:'アストラルノヴァ',cost:48,cd:15,cast:1.2,icon:7,color:'#ffdb9f',range:350,kind:'area',magicPower:[85,4.75]},
 sakura:{name:'桜舞・紅桜',cost:0,cd:10,cast:.32,icon:8,color:'#ffa6cc',range:210,kind:'area'},
 oni:{name:'桜舞・鬼紅桜',cost:0,hp:5,cd:5,cast:.3,icon:8,color:'#ff7ea9',range:270,kind:'area'},
 heavenslash:{name:'天裂き',cost:0,hp:7,cd:7,cast:.36,icon:8,color:'#ffe0a0',range:520,kind:'beam'},
 bulwark:{name:'聖塞の誓い',cost:30,cd:20,cast:.28,icon:10,color:'#98e8e4',range:260,kind:'bulwark'},
 quake:{name:'震地撃',cost:20,cd:8,cast:.3,icon:11,color:'#b6e6ef',range:150,kind:'area'},
 guard:{name:'鉄壁',cost:18,cd:15,cast:.2,icon:10,color:'#b8d9ff',range:80,kind:'guard'},
 judgment:{name:'天罰',cost:8,cd:2,cast:.25,icon:7,color:'#fff0a8',range:520,kind:'shot',magicPower:[15,.82]},
 heal:{name:'エリアヒール',cost:40,cd:5,cast:.45,icon:9,color:'#acffbe',range:180,kind:'heal'},
 grace:{name:'聖域',cost:60,cd:20,cast:.6,icon:9,color:'#c6ffba',range:170,kind:'grace'},
 focus:{name:'開眼',cost:20,cd:18,cast:.2,icon:5,color:'#ffd7e4',range:100,kind:'focus'}
};
const ultimates={
 warrior:['暁断の大剣','斬撃の衝撃波で周囲を薙ぎ払う。',0,'#ffb771','blade'],
 mage:['星蝕降臨','星の奔流で周囲の敵を討つ。',7,'#aa9dff','astral'],
 healer:['白夜の福音','範囲内の仲間を回復し、被ダメージを軽減する。',9,'#c8ffd6','sanctuary'],
 tank:['不落の城塞','大地を打ち、敵を引きつけ、仲間を守る。',11,'#a3d9f5','bastion'],
 spellsword:['月裂き','月弧の連撃で周囲の敵を討つ。',6,'#c6b4ff','blade'],
 blind:['無音の桜嵐','桜刃で周囲を払い、短い無敵時間を得る。',8,'#ffb2e4','petals'],
 samurai:['終ノ太刀・紅月','広範囲を一太刀で斬り裂く。',8,'#ff777e','petals'],
 sentinel:['万象の聖塞','周囲の味方を守り、敵の攻撃を引き受ける。',11,'#9af3f2','bastion'],
 bladeSaint:['無明天断','金色の刃で広範囲を断ち、短い無敵時間を得る。',8,'#ffe6a2','petals']
};
for(const [job,[name,description,icon,color,pattern]] of Object.entries(ultimates)){
 SKILLS['ultimate-'+job]={name,description,icon,color,pattern,kind:'ultimate',
  cost:job==='blind'||job==='samurai'||job==='bladeSaint'?0:job==='mage'?70:50,cd:38,cast:.85,range:320};
}
SKILLS['ultimate-mage'].magicPower=[105,5.35];
export const ITEMS=[
 {id:'rust',name:'旅人の剣',slot:'weapon',atk:0,magic:0,price:0,icon:0},
 {id:'iron',name:'黒鉄の長剣',slot:'weapon',atk:12,magic:0,price:60,icon:0},
 {id:'staff',name:'黄昏の魔導杖',slot:'weapon',atk:2,magic:18,price:75,icon:1},
 {id:'abyss',name:'蝕の魔剣',slot:'weapon',atk:25,magic:15,price:180,icon:0},
 {id:'armor',name:'灰騎士の胸甲',slot:'armor',def:.16,price:80,icon:2},
 {id:'tideblade',name:'潮騎士の長剣',slot:'weapon',atk:34,magic:0,price:235,icon:0,relics:3},
 {id:'astral',name:'星盤の杖',slot:'weapon',atk:4,magic:30,price:235,icon:1,relics:3},
 {id:'eclipse-plate',name:'蝕紋の胸甲',slot:'armor',def:.23,price:320,icon:2,relics:6}
];
export const STORY_COUNT=4;
export const ABYSS_COUNT=3;
export const CROWN_START=STORY_COUNT+ABYSS_COUNT+2;
export const ZONES=[
 {name:'蝕日の廃修道院',subtitle:'第一章 — 消えた鐘の音',hp:48,bossHP:540,mobDamage:10,bossDamage:24,mobXp:35,bossXp:400,boss:'鐘楼の守護者',row:0,quota:5,level:'Lv.1–5',art:'court',
  description:'鐘が止んだ夜、巡礼者たちはここで姿を消した。回廊を抜け、鐘楼の守護者を倒す。',
  rewards:[{id:'abbey-key',name:'鐘楼の合鍵'},{id:'abbey-script',name:'巡礼者の手記'}],
  seals:[{id:'bell',...point(21,13),name:'ひび割れた鐘',clue:'鐘の内側に、宵鐘の町から消えた巡礼者の名が刻まれている。'}]},
 {name:'灰燼の地下聖堂',subtitle:'第二章 — 黒き灯火',hp:84,bossHP:1350,mobDamage:17,bossDamage:35,mobXp:95,bossXp:575,boss:'灰燼の巨像',row:1,quota:7,level:'Lv.5–10',art:'crypt',
  description:'誓約の碑と黒き灯火を調べ、灰燼の巨像が守る巡礼者の行方を突き止める。',
  rewards:[{id:'crypt-chain',name:'灰被りの鎖'},{id:'crypt-oath',name:'破れた誓約書'}],
  seals:[{id:'oath',...point(17,23),name:'誓約の碑',clue:'「鐘が鳴り止むとき、次の鐘守が灰を引き受ける」'},
   {id:'flame',...point(29,10),name:'黒き灯火',clue:'灯火に触れると、失踪した巡礼者たちの声が響く。全員まだ生きている。'}]},
 {name:'潮蝕の回廊',subtitle:'第三章 — 潮が運ぶ灯',hp:126,bossHP:2130,mobDamage:25,bossDamage:49,mobXp:130,bossXp:825,boss:'潮喰らいの司祭',row:1,quota:7,level:'Lv.10–16',art:'coast',
  description:'鐘の音が海へ届く晩、沖に消えた灯台が姿を現す。二つの潮標から失われた航路をたどる。',
  rewards:[{id:'coast-compass',name:'沈まぬ羅針盤'},{id:'coast-token',name:'船団の銅章'}],
  seals:[{id:'tide-low',...point(16,10),name:'引き潮の標',clue:'標の文字は船の進路ではなく、鐘の音が消える時刻を示していた。'},
   {id:'tide-high',...point(28,25),name:'満ち潮の標',clue:'灯台から山頂へ細い光が伸びる。星の並びが、あの夜の鐘と一致している。'}]},
 {name:'星蝕の観測塔',subtitle:'第四章 — 誰が鐘を鳴らす',hp:168,bossHP:3150,mobDamage:34,bossDamage:65,mobXp:165,bossXp:1050,boss:'星蝕の番人',row:1,quota:9,level:'Lv.16–24',art:'spire',
  description:'潮の標が示した山頂。星盤の三つの歯車を読み解き、鐘を止め続けてきたものに対面する。',
  rewards:[{id:'spire-lens',name:'宵星のレンズ'},{id:'spire-brass',name:'欠けた星盤歯車'}],
  seals:[{id:'orbit-north',...point(17,9),name:'北天の星盤',clue:'灰も潮も、蝕を記録する同じ装置から流れ出していた。'},
   {id:'orbit-south',...point(23,24),name:'南天の星盤',clue:'番人が人々をさらったのは、蝕のたびに新しい鐘守を探すためだった。'},
   {id:'orbit-eye',...point(34,12),name:'観測のレンズ',clue:'番人を止めれば、次の鐘の音は町の人々が選べる。'}]},
 {name:'灰冠の地下王墓',subtitle:'深淵 I — 灰の王座',level:'Lv.18+',minLevel:18,art:'crypt',tint:'#a937282a',row:0,
  hp:300,bossHP:9200,mobDamage:45,bossDamage:85,mobXp:205,bossXp:1700,boss:'灰冠王アルゴル',quota:10,fragments:7,rewards:[],
  description:'二つの墓標の封印を解く。灰冠王の突進をかわした直後が反撃の機会。',
  seals:[{id:'ash-north',...point(20,8),name:'王の墓標',clue:'灰冠王は直線に長く突進する。進路から横に外れよう。'},
   {id:'ash-south',...point(31,27),name:'騎士の墓標',clue:'灰の王は瀕死になると攻撃の間隔が短くなる。'}],
  encounter:{variant:0,patterns:['charge','circle','charge','cross','ring']}},
 {name:'星喰らいの迷宮',subtitle:'深淵 II — 失われた星図',level:'Lv.28+',minLevel:28,art:'spire',tint:'#6630a139',row:1,
  hp:430,bossHP:17500,mobDamage:60,bossDamage:105,mobXp:260,bossXp:2450,boss:'星喰らいネブラ',quota:12,fragments:9,rewards:[],
  description:'三つの星図を復元する。星喰らいは広い輪状攻撃と中心を焼く攻撃を交互に放つ。',
  seals:[{id:'maze-east',...point(35,8),name:'東の星図',clue:'輪が現れたら中心の空白に入れる。'},
   {id:'maze-north',...point(16,6),name:'北の星図',clue:'次の中心攻撃からは距離を取ろう。'},
   {id:'maze-south',...point(30,29),name:'南の星図',clue:'三枚の星図がそろい、東の祭壇に星喰らいが現れる。'}],
  encounter:{variant:1,patterns:['ring','circle','cross','ring','circle']}},
 {name:'無月の黒城',subtitle:'深淵 III — 月蝕の玉座',level:'Lv.40+',minLevel:40,art:'court',tint:'#315b8b39',row:0,
  hp:610,bossHP:29500,mobDamage:79,bossDamage:130,mobXp:310,bossXp:3550,boss:'無月帝ヴェルド',quota:14,fragments:14,rewards:[],
  description:'黒城の三つの紋章を破る。無月帝は十字と突進で陣形を崩し、最後は素早い連撃に移る。',
  seals:[{id:'keep-moon',...point(19,7),name:'月の紋章',clue:'十字の予兆を見たら斜めへ。'},
   {id:'keep-sword',...point(24,27),name:'剣の紋章',clue:'突進の直線に味方が集まらないように。'},
   {id:'keep-crown',...point(36,23),name:'冠の紋章',clue:'残り体力がわずかになると無月帝は暴走する。'}],
  encounter:{variant:0,patterns:['cross','charge','cross','ring','circle']}},
 {name:'落星の祭壇',subtitle:'緊急 — 宵鐘を裂く星火',level:'Lv.30+',minLevel:30,requiresZone:4,art:'coast',tint:'#b545233c',row:1,
  hp:380,bossHP:23000,mobDamage:0,bossDamage:118,mobXp:0,bossXp:3600,boss:'落星竜イグニス',quota:0,fragments:12,cores:2,rewards:[],seals:[],
  description:'灰冠王を突破した旅人に向けた緊急討伐。突進と落星の輪が短い間隔で迫る。',
  encounter:{variant:1,patterns:['charge','ring','charge','cross','circle']}},
 {name:'虚蝕の大聖殿',subtitle:'緊急 — 虚蝕の鐘鳴り',level:'Lv.45+',minLevel:45,requiresZone:5,art:'crypt',tint:'#5425a14d',row:0,
  hp:520,bossHP:39500,mobDamage:0,bossDamage:155,mobXp:0,bossXp:5200,boss:'虚蝕神モルティス',quota:0,fragments:20,cores:3,rewards:[],seals:[],
  description:'星喰らいを突破した旅人向け。十字、輪、足元への詠唱を素早く見分ける。',
  encounter:{variant:0,patterns:['cross','ring','circle','cross','charge']}},
 {name:'双冠の竜砦',subtitle:'冠位 I — 双竜の誓約',level:'Lv.50+',minLevel:50,requiresZone:6,needsThird:true,art:'coast',tint:'#05777652',row:1,
  hp:920,bossHP:56000,mobDamage:104,bossDamage:178,mobXp:480,bossXp:6400,boss:'双冠竜アストラ',quota:14,fragments:24,rewards:[],
  description:'三次職と挑む竜砦。金色の印に集まると、双冠竜の大技のダメージを分担できる。',
  seals:[{id:'crown-east',...point(32,9),name:'東竜の冠',clue:'金色の円はダメージを分担する印。耐久の高い仲間と集まろう。'},
   {id:'crown-west',...point(18,25),name:'西竜の冠',clue:'分担した直後の追撃は離れて避けよう。'}],
  encounter:{variant:1,patterns:['charge','ring','cross','circle','charge']}},
 {name:'断星の天蓋',subtitle:'冠位 II — 崩れる天穹',level:'Lv.65+',minLevel:65,needsThird:true,art:'spire',tint:'#8427465a',row:0,
  hp:1240,bossHP:88000,mobDamage:145,bossDamage:235,mobXp:670,bossXp:9400,boss:'天蓋の執行者アザラ',quota:16,fragments:38,rewards:[],
  description:'竜砦の先にある断星の祭壇。足場を横切る刃と、内外が切り替わる断層を見切る。',
  seals:[{id:'dome-north',...point(20,7),name:'天穹の楔',clue:'重なる斬線の外に立ち、足元の光を見逃さないこと。'},
   {id:'dome-south',...point(27,27),name:'星底の楔',clue:'断層は内側と外側を交互に焼く。狭い帯状の安全地帯を見つけよう。'},
   {id:'dome-center',...point(35,20),name:'断星の楔',clue:'執行者は抵抗が弱まると、攻撃の間隔を短くする。'}],
  encounter:{variant:0,patterns:['cross','ring','charge','ring','cross']}}
];

export const completed=stage=>Boolean(stage?.clear||stage?.completed);
export function canEnterZone(world,index){
 const zone=ZONES[index];
 if(!world.storyAccepted||!Number.isInteger(index)||!zone)return false;
 if(index<STORY_COUNT)return index===0||completed(world.progress[index-1]);
 return (world.p||world.player).lv>=zone.minLevel&&completed(world.progress[zone.requiresZone??index-1]);
}

export const EMERGENCY_LIMIT=8*60;
export function emergencyAt(now){
 const interval=30*60*1000,duration=15*60*1000;
 const cycle=Math.floor(now/interval),startsAt=cycle*interval;
 return {cycle,zone:STORY_COUNT+ABYSS_COUNT+cycle%2,startsAt,endsAt:startsAt+duration,
  open:now<startsAt+duration,nextAt:startsAt+interval};
}

export function objective(world,compact=false){
 const patrol=world.p.patrolKills;
 if(patrol!==null&&patrol!==undefined&&(world.zone===-1||world.zone===1)){
  if(patrol>=12)return '巡回完了 · 鐘守イリスに報告する';
  return compact?`巡回討伐 ${patrol}/12`:'巡回依頼 · 地下聖堂の魔物 '+patrol+'/12';
 }
 if(world.zone===-1){
  if(completed(world.progress[3]))return world.p.epilogueReward?'巡礼門・募集から深淵へ':'鐘守イリスに星盤の真相を報告する';
  if(completed(world.progress[2]))return '巡礼門から星蝕の観測塔へ';
  if(completed(world.progress[1])&&world.p.storyReward)return '巡礼門から潮蝕の回廊へ';
  if(completed(world.progress[1]))return '鐘守イリスに報告する';
  if(completed(world.progress[0]))return '巡礼門から灰燼の地下聖堂へ';
  return world.storyAccepted?'巡礼門から蝕日の廃修道院へ':'鐘守イリスから依頼を受ける';
 }
 const zone=ZONES[world.zone],progress=world.progress[world.zone];
 if(progress.clear)return world.zone>=STORY_COUNT?'討伐完了 · 町へ帰還':world.zone===0||world.zone===2?'東の門から'+ZONES[world.zone+1].name+'へ':'町へ戻り鐘守イリスに報告する';
 const remaining=zone.seals.filter(seal=>!progress.seals.includes(seal.id));
 if(progress.kills>=zone.quota&&!remaining.length)return compact?'ボス討伐':zone.boss+'を倒す';
 const tasks=[];
 if(progress.kills<zone.quota)tasks.push(`討伐 ${progress.kills}/${zone.quota}`);
 if(remaining.length)tasks.push(compact?`仕掛け ${zone.seals.length-remaining.length}/${zone.seals.length}`:remaining.map(seal=>seal.name).join('・')+'を調べる');
 return tasks.join('　/　');
}
