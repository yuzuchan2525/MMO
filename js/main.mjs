import {JOBS,THIRD_JOBS,SKILLS,ITEMS,ZONES,STORY_COUNT,ABYSS_COUNT,CROWN_START,PROMOTION_LEVEL,HP_PER_POINT,xpGoal,TOWN,objective,isCaster,VERSION,canEnterZone,GATE,START,RECALL,completed,isStartingJob,TANK_LEVEL,emergencyAt} from './data.mjs';
import {MAX_RANK,atSmith,canEnterTrial,emberReward,equipmentStat,forgeOffer,trialRegions,RUNES,RUNE_SLOTS,RUNE_MAX,runeOffer} from './progression.mjs';
import {TREE,canUnlock,hasMastery,mastery,skillsFor} from './mastery.mjs';
import {SPELLBOOK,spellLearned,canBecomeTank,atGuild,jobLevel} from './spells.mjs';
import {World,LocalSession,dist,downed} from './engine.mjs';
import {Renderer} from './render.mjs';
import {OnlineSession,accountCode} from './online.mjs';
import {Sound} from './sound.mjs';
import {BOSS_MECHANICS} from './boss-mechanics.mjs';
const $=id=>document.getElementById(id),SAVE='eclipse-v002-local',PREF='eclipse-v002-settings',ONLINE_PROFILE='eclipse-online-character';
const read=k=>{try{return JSON.parse(localStorage.getItem(k));}catch{return null;}};
const write=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));return true;}catch{return false;}};
const view=new Renderer($('world'),$('mini')),sound=new Sound();let session=null,chosen='warrior',screen='title',paused=false,keys=new Set(),joy={x:0,y:0},pointer=null,last=0,debt=0,saveClock=0,hudClock=0,modalKind='',assetReady=false,noticeTimer;
const prefs=read(PREF)||{};sound.enabled=prefs.audio!==false;sound.volume=typeof prefs.volume==='number'?Math.max(0,Math.min(1,prefs.volume)):.35;view.lite=prefs.lite??view.lite;view.wide=prefs.wide!==false;
const icon=(n,cls='icon')=>`<span class="${cls}" style="background-position:${n%4*100/3}% ${Math.floor(n/4)*50}%" aria-hidden="true"></span>`;
const hero=(row,cls='hero-art')=>`<span class="${cls}" style="background-position:0% ${row*100/3}%" aria-hidden="true"></span>`;
function note(text){$('notice').textContent=text;clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>$('notice').textContent='',3800);}
function resetInput(){keys.clear();joy={x:0,y:0};pointer=null;$('knob').style.transform='';}
function show(id){screen=id;for(const s of ['title','create','game'])$(s).classList.toggle('hidden',s!==id);resetInput();}
function save(){if(session&&!session.online&&!write(SAVE,session.save()))note('保存できませんでした。設定からセーブを書き出してください。');}
function validSave(){try{const s=read(SAVE);if(!s)return null;const world=World.load(s);world.storedGuest=s.localGuest;return world;}catch{return null;}}
function updateContinue(){$('continue').disabled=!assetReady||!validSave();}
function select(job){chosen=job;for(const b of $('classes').children){b.classList.toggle('selected',b.dataset.job===job);b.setAttribute('aria-pressed',String(b.dataset.job===job));}const j=JOBS[job];$('classInfo').textContent=j.desc;$('classMeta').textContent=`HP ${j.hp}　/　MP 100　/　${j.skills.filter(id=>!SPELLBOOK[job]?.[id]).map(s=>SKILLS[s].name).join(' · ')}`;}
for(const [id,j] of Object.entries(JOBS).filter(([id])=>isStartingJob(id))){const b=document.createElement('button');b.type='button';b.dataset.job=id;b.innerHTML=hero(j.row,id==='blind'?'hero-art blind-art':'hero-art')+`<strong>${j.name}</strong>`;b.onclick=()=>select(id);$('classes').append(b);}select(chosen);
let boundJob,rosterKey,gamepadButtons=[];
const skillSignature=player=>player.job+':'+mastery(player).nodes.join(',')+':'+(player.learnedSpells||[]).join(',');
function bindSkills(){const p=session.world.p;boundJob=skillSignature(p);$('portrait').innerHTML=hero(JOBS[p.job].row,p.job==='blind'?'portrait-art blind-art':'portrait-art');$('skills').innerHTML='';skillsFor(p).forEach((id,i)=>{const s=SKILLS[id],b=document.createElement('button');b.className=i===4?'action ultimate-action'+(hasMastery(p,'legend')?' legend':hasMastery(p,'ascended')?' ascended':''):'action';b.classList.toggle('locked-skill',!spellLearned(p,id));b.setAttribute('aria-label',s.name);b.title=`${s.name} / ${s.hp?'HP '+s.hp:'MP '+s.cost} / CT ${s.cd}秒`;b.innerHTML=icon(s.icon)+`<small>${i+1} ${s.name}</small><span class="cool hidden"></span>`;bindAction(b,()=>command('skill',i));$('skills').append(b);});}
function beginSession(next){if(!assetReady)return;session=next;next.world.freshRuns=true;gamepadButtons=[];rosterKey=null;$('logLines').replaceChildren();$('chatLines').replaceChildren();$('chatText').value='';clearChatUnread();setChatOpen(false);$('game').classList.toggle('online-world',Boolean(next.online));$('combatLog').classList.add('hidden');$('game').classList.toggle('local-party',Boolean(next.guest));view.resize();view.fx=[];view.particles=[];view.texts=[];view.shake=0;paused=false;debt=0;show('game');bindSkills();sound.start(musicTrack());note(objective(session.world));updateHUD();save();}
function musicTrack(){return screen==='game'&&session?.world.zone>=0?'battle':'home';}
function begin(world){beginSession(new LocalSession(world));}
$('new').onclick=()=>{sound.start('home');if(read(SAVE)){openModal('新しい冒険', '<p>現在の冒険は新しいキャラクターで開始すると上書きされます。必要なら先に設定からセーブを書き出してください。</p><button id="confirmNew" class="primary">キャラクターを作成する</button>');$('confirmNew').onclick=()=>{closeModal();show('create');};}else show('create');};
$('start').onclick=()=>begin(new World($('name').value,chosen,Date.now()));$('back').onclick=()=>show('title');$('continue').onclick=()=>{const w=validSave();if(w)begin(w);};
function command(type,value,seat=1){sound.enabled&&sound.unlock();if(screen!=='game'||paused||downed(session.world.p)&&seat===1)return;
 if(type==='skill'&&!spellLearned(actorFor(seat),skillsFor(actorFor(seat))[value])){
  note('未習得です。町の職業の祭壇で魔導書を入手できます。');return;
 }
 session.send(type,value,seat);}
function bindAction(button,activate){
 let lastTouch=-Infinity;
 button.onpointerdown=event=>{
  if(event.pointerType!=='touch'&&event.pointerType!=='pen')return;
  lastTouch=performance.now();
  activate();
 };
 button.onclick=event=>{
  if(event.detail&&performance.now()-lastTouch<1250)return;
  activate();
 };
}
for(const action of ['attack','dash','interact','potion'])bindAction($(action),()=>command(action));
bindAction($('interactionHint'),()=>command('interact'));
function fullscreenHelp(){
 openModal('全画面で遊ぶ','<p>端末を横向きにし、画面回転ロックを解除してください。</p><p>iPhoneのSafariで全画面ボタンが使えない場合は、共有メニューの「ホーム画面に追加」から起動すると、ブラウザーのバーがない画面で遊べます。</p>');
}
$('fullscreen').onclick=async()=>{
 try{
  if(document.fullscreenElement){await document.exitFullscreen();return;}
  if(!document.documentElement.requestFullscreen){fullscreenHelp();return;}
  await document.documentElement.requestFullscreen();
  try{await window.screen.orientation?.lock?.('landscape');}catch{}
 }catch{fullscreenHelp();}
};
document.addEventListener('fullscreenchange',()=>{
 $('fullscreen').textContent=document.fullscreenElement?'全画面を終了':'全画面';
 view.resize();
});
function openModal(title,html,kind=''){resetInput();paused=true;modalKind=kind;$('modal').dataset.section=kind;$('panelTitle').textContent=title;$('panelBody').innerHTML=html;$('modal').classList.remove('hidden');$('close').focus();}
function closeModal(){$('modal').classList.add('hidden');paused=false;modalKind='';resetInput();if(screen==='game')$('stats').focus();}
$('close').onclick=closeModal;
const helpHTML='<p>PC：WASD / 矢印で移動、SPACEで通常攻撃、1–4で技能、5で奥義、Fで技能1、SHIFTで回避、Eで調べる、Rで回復薬、ESCで一時停止。</p><p>ふたりで遊ぶ場合、2Pは矢印・Enter・U/I/O/P・右Shift・右Ctrl・Backspace、またはゲームパッドで操作します。</p><p>スマホ：左のスティックで移動、右の技能ボタンで攻撃。縦・横向きに対応しています。</p><p>赤い予兆の外へ回避しましょう。技能は近くの敵へ自動照準。詠唱中は移動が遅くなり、回避すると詠唱を中断します（MP・CTは戻りません）。</p><p>町の鐘守から依頼を受け、巡礼門からダンジョンへ。指定の魔物を討伐し、鐘や碑を調べると東の祭壇にボスが現れます。</p>';
$('localParty').onclick=()=>{
 const saved=read(SAVE),guest=LocalSession.loadGuest(saved),host=validSave();
 openModal('ふたりで遊ぶ',`<p>同じ画面でふたりが操作します。1PはWASD、2Pは矢印キーかゲームパッドです。</p>
  ${host?'<p class="coop-preserve">1Pは保存済みの冒険を続けます。</p>':
   `<label>1P 名前 <input id="localHostName" maxlength="16" value="旅人"></label>
    <label>1P 職業 <select id="localHostJob">${jobOptions()}</select></label>`}
  ${guest?'<p class="coop-preserve">2Pも保存済みのキャラクターで参加します。</p>':
   `<label>2P 名前 <input id="localGuestName" maxlength="16" value="同行者"></label>
    <label>2P 職業 <select id="localGuestJob">${jobOptions('healer')}</select></label>`}
  <p class="controls-note">2Pのキーボード操作は Enter 攻撃 / U I O P 技能 / 右Shift 回避 / 右Ctrl 調べる / Backspace 回復薬。</p>
  <button class="primary" id="beginLocal">パーティを組む</button>`,'local');
 $('beginLocal').onclick=()=>{
  const world=host||new World($('localHostName').value,$('localHostJob').value,Date.now());
  const partner=guest||new World($('localGuestName').value,$('localGuestJob').value).p;
  closeModal();beginSession(new LocalSession(world,partner));
 };
};
function jobOptions(selected='warrior'){
 return Object.entries(JOBS).filter(([key])=>isStartingJob(key)).map(([key,job])=>
  `<option value="${key}" ${key===selected?'selected':''}>${job.name}</option>`).join('');
}
function addLog(text){
 const line=document.createElement('li');line.textContent=text;
 const list=$('logLines');list.append(line);
 while(list.children.length>3)list.firstChild.remove();
 $('combatLog').classList.toggle('hidden',session?.world.zone===-1);
}
function showResult(entries){
 if(!entries.length)return;
 const receipt=entries[0].receipt,zone=ZONES[receipt.zone];
 openModal(zone.cores?'緊急討伐 完了':receipt.trial?'深蝕の試練 踏破':'討伐完了',`
  <div class="result-hero ${zone.art}"><div class="result-caption">
   <small>${zone.name}</small><h3>${zone.boss}</h3><span>討伐時間 ${receipt.seconds}秒</span>
  </div></div>
  <div class="result-rewards">${entries.map(({receipt:r},i)=>`<section class="reward-entry">
   <h4 data-reward-name="${i}"></h4>
   <div class="reward-grid"><div>${icon(1,'reward-art')}<small>経験値</small><strong>+${r.xp}</strong></div>
   <div>${icon(0,'reward-art')}<small>金貨</small><strong>+${r.gold}</strong></div>
   ${r.embers?`<div class="ember-reward">${icon(3,'reward-art')}<small>星蝕の残火</small><strong>+${r.embers}</strong></div>`:''}
   ${r.masteryPoints?`<div>${icon(1,'reward-art')}<small>職業熟練</small><strong>+${r.masteryPoints}</strong></div>`:''}
   ${r.fragments?`<div>${icon(7,'reward-art')}<small>深淵の刻片</small><strong>+${r.fragments}</strong></div>`:''}
   ${r.cores?`<div>${icon(11,'reward-art')}<small>災厄の核</small><strong>+${r.cores}</strong></div>`:''}
   ${r.potions?`<div>${icon(2,'reward-art')}<small>回復薬</small><strong>+${r.potions}</strong></div>`:''}
   ${zone.rewards.filter(reward=>r.relics.includes(reward.id)).map(reward=>`<div class="relic-card">${icon(4+r.zone*2+zone.rewards.indexOf(reward),'reward-art')}<small>新しい遺物</small><strong>${reward.name}</strong></div>`).join('')}
   </div>${r.repeat?'<p>この回の緊急討伐報酬は受取済みです。</p>':''}<p class="result-damage">ボスに与えたダメージ ${r.damage.toLocaleString('ja-JP')}</p>
  </section>`).join('')}</div><div class="result-footer"><button id="resultDone" class="primary">冒険に戻る</button></div>`,'result');
 for(const [i,entry] of entries.entries())$('panelBody').querySelector(`[data-reward-name="${i}"]`).textContent=entry.name;
 $('resultDone').textContent=session.world.zone===-1?'町に戻る':'閉じる';
 $('resultDone').onclick=closeModal;
}
$('lastResult').onclick=()=>{
 const party=session?.world.party()||[];
 const mostRecent=party.find(player=>player.lastResult)?.lastResult;
 if(mostRecent)showResult(party.filter(player=>player.lastResult?.zone===mostRecent.zone&&player.lastResult?.duel===mostRecent.duel).map(player=>({name:player.name,receipt:player.lastResult})));
};
const studioWorld=document.body.dataset.world==='studio';
$('online').onclick=()=>{
 const saved=accountCode(read(ONLINE_PROFILE));
 openModal(studioWorld?'開発ワールドへ':'共有ワールドへ',`<p>${studioWorld?'開発テスト用の宵鐘の町に入ります。':'同じ宵鐘の町に集まり、最大4人でダンジョンへ出発できます。'}</p>
 <label>入場方法 <select id="onlineMode">
  ${saved?'<option value="resume">この端末のアカウントで遊ぶ</option>':''}
  <option value="create">新しい${studioWorld?'開発':'個人'}アカウントを作る</option>
  <option value="transfer">引き継ぎコードでログイン</option>
 </select></label>
 <div id="onlineCreate">
  <label>キャラクター名 <input id="onlineName" maxlength="16" value="旅人"></label>
  <label>職業 <select id="onlineJob">${jobOptions()}</select></label>
 </div>
 <label id="onlineTransfer" hidden>引き継ぎコード
  <input type="password" id="profileCode" maxlength="40" autocomplete="off" spellcheck="false" autocapitalize="none">
 </label>
 <p id="onlineResult" role="status"></p><button id="joinParty" class="primary">宵鐘の町へ</button>`,'join');
 const mode=$('onlineMode');
 const updateAccountForm=()=>{
  $('onlineCreate').hidden=mode.value!=='create';
  $('onlineTransfer').hidden=mode.value!=='transfer';
  $('onlineResult').textContent='';
 };
 mode.onchange=updateAccountForm;
 updateAccountForm();
 $('joinParty').onclick=async()=>{
  const button=$('joinParty'),result=$('onlineResult');
  const profile=mode.value==='resume'?saved:mode.value==='transfer'?accountCode($('profileCode').value):null;
  if(mode.value==='transfer'&&!profile){result.textContent='引き継ぎコードの形式を確認してください。';return;}
  const name=$('onlineName').value,job=$('onlineJob').value;
  button.disabled=true;mode.disabled=true;result.textContent='接続中…';
  if(sound.enabled){sound.unlock();sound.start('home');}
  try{
   const status=await fetch('./api/realm/status',{signal:AbortSignal.timeout(5000)});
   const capabilities=status.ok?await status.json():null;
   if(!capabilities?.online)throw Error('共有ワールドにはゲームサーバーが必要です。タイトルからソロで遊べます。');
   sound.start('home');
   const next=await OnlineSession.join(name,job,profile,capabilities.realtime);
   if(!result.isConnected||modalKind!=='join'||!assetReady){next.leave();return;}
   write(ONLINE_PROFILE,next.profile);closeModal();beginSession(next);
  }catch(error){
   if(!result.isConnected)return;
   result.textContent=error instanceof SyntaxError?'ゲームサーバーが見つかりません。':error.message;
   button.disabled=false;mode.disabled=false;
  }
 };
};
$('help').onclick=()=>openModal('旅の手引き',helpHTML);
let boardKey;
function recruitment(){
 if(!session?.online)return;
 session.socialError='';
 openModal('巡礼の募集掲示板','<div id="realmBoard"></div>','recruitment');
 boardKey=null;refreshBoard(session.world);
}
function entryRequirement(zone,index){
 const prior=ZONES[zone.requiresZone??index-1];
 return zone.minLevel?`Lv.${zone.minLevel}・${prior.name}を踏破`:'前の章を踏破';
}
function boardArea(world,zone,index){
 const unlocked=canEnterZone(world,index);
 return `<section class="board-area ${zone.art}"><div><small>${zone.subtitle} · ${zone.level}</small>
  <h3>${zone.name}</h3>${zone.encounter?`<p>${unlocked?zone.description:entryRequirement(zone,index)}</p>`:''}
  ${zone.needsThird?'<p>出発には三次職が1人必要</p>':''}
  <button data-op="create" data-zone="${index}" ${unlocked?'':'disabled'}>${unlocked?(zone.cores?'緊急を募集':'通常を募集'):'未解放'}</button>
  ${canEnterZone(world,index)&&canEnterTrial(world,index)?`<button class="trial-button" data-op="create" data-trial="yes" data-zone="${index}">試練を募集</button>`:''}</div></section>`;
}
function refreshBoard(world){
 const {party,listings,location,emergency}=world.realm;
 const key=JSON.stringify([party&&[party.id,party.leader,party.zone,party.trial,party.members.map(member=>member.job)],listings,location,emergency,world.p.lv,world.p.runes.lastEmergency,world.storyAccepted,world.progress.map(completed),session.socialError]);
 if(boardKey===key)return;
 boardKey=key;
 const available=(zone,index)=>canEnterZone(world,index)&&(!zone.cores||emergency?.open&&emergency.zone===index);
 const emergencyZone=emergency&&ZONES[emergency.zone];
 const timeLabel=time=>new Date(time).toLocaleTimeString('ja-JP',{hour:'2-digit',minute:'2-digit'});
 const emergencyBoard=emergencyZone?`<section class="emergency-board"><h3>緊急クエスト</h3>
  ${emergency.open?`<p>${emergencyZone.boss} · ${timeLabel(emergency.endsAt)}まで受付 · 制限8分</p>
  ${world.p.runes.lastEmergency>=emergency.cycle?'<p>この回の報酬は受取済みです。</p>':''}
  ${party?'':boardArea(world,emergencyZone,emergency.zone)}`:`<p>次の発生 ${timeLabel(emergency.nextAt)} · ${ZONES[emergencyAt(emergency.nextAt).zone].boss}</p>`}</section>`:'';
 const storyAreas=`<h3>物語の巡礼</h3><div class="board-areas">${ZONES.slice(0,STORY_COUNT).map((zone,i)=>boardArea(world,zone,i)).join('')}</div>`;
 const abyssAreas=`<h3>深淵ダンジョン</h3><div class="board-areas">${ZONES.slice(STORY_COUNT,STORY_COUNT+ABYSS_COUNT).map((zone,i)=>boardArea(world,zone,i+STORY_COUNT)).join('')}</div>`;
 const crownAreas=`<h3>冠位ダンジョン</h3><div class="board-areas">${ZONES.slice(CROWN_START).map((zone,i)=>boardArea(world,zone,i+CROWN_START)).join('')}</div>`;
 const needsThird=party&&ZONES[party.zone].needsThird&&!party.members.some(member=>JOBS[member.job].tier===3);
 const controls=location==='dungeon'?'<button data-op="return">巡礼を離脱して町へ</button>':
  party?`<div class="board-active"><strong>${ZONES[party.zone].name} · ${party.trial?'深蝕の試練':'通常'}</strong><p>${party.members.length}/4人 · ${party.leader?'あなたがリーダー':'リーダーの出発を待っています'}</p>
   ${needsThird?'<p>出発には三次職が1人必要です。</p>':''}
   ${party.leader?`<button class="primary" data-op="start" ${needsThird?'disabled':''}>巡礼に出発</button> `:''}<button data-op="leave">パーティを抜ける</button>
   ${party.leader?`<label>巡礼先 <select id="partyDestination">${ZONES.map((zone,i)=>`<option value="${i}" ${i===party.zone?'selected':''} ${available(zone,i)?'':'disabled'}>${zone.name}</option>`).join('')}</select></label><label class="trial-choice"><input id="partyTrial" type="checkbox" ${party.trial?'checked':''}> 深蝕の試練</label><button data-op="destination">行き先を変更</button>`:''}</div>`:
  `${completed(world.progress[ZONES[CROWN_START].requiresZone])?crownAreas+abyssAreas+storyAreas:completed(world.progress[STORY_COUNT-1])?abyssAreas+crownAreas+storyAreas:storyAreas+abyssAreas+crownAreas}
   <h3 class="board-list-title">募集中のパーティ</h3>${listings.length?listings.map((listing,i)=>`<div class="board-list"><div><strong>${ZONES[listing.zone].name}${listing.trial?' · 試練':''}</strong><small data-leader="${i}"></small></div><button data-op="join" data-index="${i}" ${canEnterZone(world,listing.zone)&&(!listing.trial||canEnterTrial(world,listing.zone))?'':'disabled'}>参加 ${listing.count}/4</button></div>`).join(''):'<p>現在募集中のパーティはありません。</p>'}`;
 const panel=$('realmBoard');
 panel.innerHTML=(location==='town'?emergencyBoard:'')+controls+'<p id="boardStatus" role="status"></p>';
 $('boardStatus').textContent=session.socialError||(!world.storyAccepted?'鐘守イリスから巡礼の依頼を受けると募集に参加できます。':'');
 panel.querySelectorAll('[data-leader]').forEach(el=>el.textContent=listings[Number(el.dataset.leader)].leader+'の募集');
 panel.querySelectorAll('[data-op]').forEach(button=>button.onclick=async()=>{
  if(session.socialBusy)return;
  const current=session,op=button.dataset.op;
  const args=op==='create'?{zone:Number(button.dataset.zone),trial:button.dataset.trial==='yes'}:op==='join'?{id:listings[Number(button.dataset.index)].id}:
   op==='destination'?{zone:Number($('partyDestination').value),trial:!ZONES[Number($('partyDestination').value)]?.cores&&$('partyTrial').checked}:{};
  current.socialBusy=true;button.disabled=true;
  try{
   await current.social(op,args);
   current.socialError='';
   if(session===current&&modalKind==='recruitment'&&(op==='start'||op==='return'))closeModal();
  }catch(error){current.socialError=error.message;}
  finally{
   current.socialBusy=false;
   if(session===current&&modalKind==='recruitment'){boardKey=null;refreshBoard(current.world);}
  }
 });
}
$('recruit').onclick=recruitment;
function clearChatUnread(){
 const toggle=$('chatToggle');
 toggle.classList.remove('has-unread');
 toggle.removeAttribute('aria-label');
}
function setChatOpen(open){
 $('realmChat').hidden=!open;
 $('chatToggle').setAttribute('aria-expanded',String(open));
 if(open){
  clearChatUnread();
  const list=$('chatLines');
  list.scrollTop=list.scrollHeight;
 }
}
$('chatToggle').onclick=()=>setChatOpen($('realmChat').hidden);
function addChat(event){
 const row=document.createElement('li');
 row.className=event.scope;
 const label=document.createElement('b');
 label.textContent=event.scope==='party'?'［パーティ］':'［町］';
 row.append(label,document.createTextNode(event.name+'：'+event.text));
 const list=$('chatLines');list.append(row);
 while(list.children.length>40)list.firstChild.remove();
 if($('realmChat').hidden){
  $('chatToggle').classList.add('has-unread');
  $('chatToggle').setAttribute('aria-label','チャット（未読あり）');
 }else list.scrollTop=list.scrollHeight;
}
$('realmChat').onsubmit=async event=>{
 event.preventDefault();
 const input=$('chatText'),text=input.value.trim(),current=session;
 if(!current?.online||!text||input.readOnly)return;
 input.readOnly=true;
 try{await current.social('chat',{scope:$('chatScope').value,text});if(session===current)input.value='';}
 catch(error){if(session===current)note(error.message);}
 finally{input.readOnly=false;}
};
$('chatText').onfocus=resetInput;
$('realmChat').onkeydown=event=>{
 if(event.key!=='Escape')return;
 event.stopPropagation();
 setChatOpen(false);
 $('chatToggle').focus();
};
function actorFor(seat){return seat===2?session.guest:session.world.p;}
function partyTabs(seat){
 return session.guest?`<div class="player-tabs"><button data-seat="1" aria-pressed="${seat===1}">1P</button><button data-seat="2" aria-pressed="${seat===2}">2P</button></div>`:'';
}
function bindPartyTabs(render){
 $('panelBody').querySelectorAll('[data-seat]').forEach(button=>button.onclick=()=>render(Number(button.dataset.seat)));
}
function skillStats(world,player,id){
 const s=SKILLS[id];
 const damage=s.magicPower||s.hp?' / 基本威力 '+world.as(player,()=>world.damage(id)):'';
 return `${s.hp?'HP '+s.hp:'MP '+s.cost} / CT ${s.cd}秒 / 詠唱 ${s.cast}秒${damage}`;
}
function advancement(world,player){
 const next=Object.entries(THIRD_JOBS).find(([,route])=>route.from===player.job);
 if(!next)return '';
 const [job,route]=next,unlocked=Boolean(player.jobBuilds[job]);
 const ready=world.as(player,()=>world.canAdvanceJob(job));
 return `<section class="job-advance"><h3>${JOBS[job].name}への昇格</h3><p>${JOBS[job].desc}</p>
  <p>${JOBS[route.from].name} Lv.${route.level} · ${ZONES[route.zone].name}を踏破 · 職業の祭壇</p>
  <button class="primary" data-advance-job="${job}" ${ready?'':'disabled'}>${unlocked?'昇格済み':JOBS[job].name+'へ昇格'}</button></section>`;
}
function transferJob(seat){
 const button=$('panelBody').querySelector('[data-advance-job]');
 if(button)button.onclick=()=>{
  closeModal();command('advance-job',button.dataset.advanceJob,seat);
 };
}
function stats(seat=1){const w=session.world,p=actorFor(seat);openModal('育成',partyTabs(seat)+`<div class="growth-nav"><button id="openTree">スキルツリー・奥義</button> ${SPELLBOOK[p.job]?'<button id="openSpells">魔導書</button>':''}</div><div class="character-summary">${hero(JOBS[p.job].row,p.job==='blind'?'hero-art blind-art':'hero-art')}<div><p class="area-status">Lv. ${p.lv}</p><h3>${JOBS[p.job].name}${JOBS[p.job].tier===3?' · 三次職':JOBS[p.job].tier===2?' · 二次職':''}</h3><p>${JOBS[p.job].desc}</p><strong>振り分け可能 ${p.pt} pt</strong><p>最大HP ${p.maxhp}${JOBS[p.job].hpGrowth?` · Lv.アップで+${JOBS[p.job].hpGrowth} · 1ptで+${HP_PER_POINT}`:' · 職業固有の固定値'}</p></div></div>`+Object.entries(isCaster(p.job)?{magic:'魔力',maxmp:'最大MP',maxhp:'最大HP'}:{atk:'物理強化',maxhp:'最大HP',crit:'会心'}).map(([k,label])=>`<div class="statrow"><span>${label} <small>${p.alloc[k]} pt</small></span><button data-stat="${k}" ${!w.as(p,()=>w.canTrain(k))?'disabled':''}>＋</button></div>`).join('')+`<p>通常攻撃 ${w.as(p,()=>w.damage('attack'))} / 魔力 ${p.magic+w.as(p,()=>w.bonus('magic'))}<br>${isCaster(p.job)?'最大MPは1ptで+10。MPの自然回復も少し速くなります。':'物理は振るほど上昇幅が緩やかになります。会心率は最大30%。'}</p>`+(p.job==='blind'?`<p>心眼の覚醒：各10ptで修得。両方修得し、Lv${PROMOTION_LEVEL}に到達して心眼で第二章のボスを倒すと転職できます。</p><button data-talent="sight" ${p.talents.sight||p.pt<10?'disabled':''}>開眼の極意 ${p.talents.sight?'修得済':'10pt'}</button> <button data-talent="speed" ${p.talents.speed||p.pt<10?'disabled':''}>歩法の極意 ${p.talents.speed?'修得済':'10pt'}</button><p><button id="promote" ${!w.as(p,()=>w.canPromote())?'disabled':''}>サムライへ転職</button></p>`:'')+`${advancement(w,p)}<div class="skill-list">${JOBS[p.job].skills.map(id=>{const s=SKILLS[id];return `<div class="item">${icon(s.icon)}<div>${s.name}<small>${skillStats(w,p,id)}</small></div></div>`;}).join('')}</div>`,'stats');
 bindPartyTabs(stats);
 transferJob(seat);
 $('openTree').onclick=()=>skillTree(seat);
 if($('openSpells'))$('openSpells').onclick=()=>spellShop(seat);
 $('panelBody').querySelectorAll('[data-stat]').forEach(b=>b.onclick=()=>menuAction('stat',b.dataset.stat,()=>stats(seat),seat));
 $('panelBody').querySelectorAll('[data-talent]').forEach(b=>b.onclick=()=>menuAction('talent',b.dataset.talent,()=>stats(seat),seat));
 if($('promote'))$('promote').onclick=()=>menuAction('promote',undefined,()=>stats(seat),seat);
}
function skillTree(seat=1){
 const player=actorFor(seat),world=session.world,path=mastery(player),ultimate=SKILLS['ultimate-'+player.job];
 openModal('スキルツリー',partyTabs(seat)+`<div class="growth-nav"><button id="backToStats">能力振り分けへ</button></div>
  <header class="tree-summary"><div>${icon(ultimate.icon)}<section><small>${JOBS[player.job].name} · Lv.${player.lv}</small>
  <h3>${ultimate.name}</h3><p>${ultimate.description}</p></section></div><strong>熟練 ${path.points} pt<br><small>職の試練 ${path.trialClears||0}回</small></strong></header>
  <div class="tree-grid">${TREE.map(node=>{
   const learned=path.nodes.includes(node.id);
   const ready=world.zone===-1&&canUnlock(player,node);
   const required=(node.requires||[]).map(id=>TREE.find(entry=>entry.id===id).name).join('・');
   return `<article class="tree-node ${learned?'learned':ready?'ready':'locked'}" data-node="${node.id}">
    <h4>${node.name}</h4><p>${node.description}</p><small>Lv.${node.level} · ${node.cost} pt${node.regions?' · 試練 '+node.regions+'地域':''}${node.jobTrials?' · この職で試練 '+node.jobTrials+'回':''}</small>
    ${required?`<small>前提 ${required}</small>`:''}
    <button data-unlock="${node.id}" ${ready?'':'disabled'}>${learned?'修得済み':'修得する'}</button></article>`;
  }).join('')}</div><p>ボス討伐で、そのときの職業に熟練度が入ります。町で修得できます。奥義はキー5または戦闘HUDから発動します。</p>`,'tree');
 bindPartyTabs(skillTree);
 $('backToStats').onclick=()=>stats(seat);
 $('panelBody').querySelectorAll('[data-unlock]').forEach(button=>button.onclick=()=>
  menuAction('mastery',button.dataset.unlock,()=>skillTree(seat),seat));
}
function menuAction(type,value,render,seat=1){
 if(session.online){session.send(type,value);return;}
 session.world.as(actorFor(seat),()=>session.world.action(type,value));save();bindSkills();render();updateHUD();
}
$('stats').onclick=()=>stats();
let gearTab='weapon';
const formatTime=seconds=>seconds?Math.floor(seconds/60)+'分'+String(seconds%60).padStart(2,'0')+'秒':'—';
function recordLedger(player){
 return `<div class="forge-records">${ZONES.map((zone,index)=>{
  const record=player.forge.records[index];
  return `<section class="forge-record ${zone.art}"><div><h3>${zone.name}</h3>
   <div><span>${zone.cores?'緊急':'通常'}</span><b>${record.clears}回</b><small>${formatTime(record.best)}</small></div>
   ${zone.cores?'':`<div><span>深蝕の試練</span><b>${record.trialClears}回</b><small>${formatTime(record.bestTrial)}</small></div>`}</div></section>`;
 }).join('')}</div>`;
}
function equipmentCard(player,item,atShop){
 const owned=player.owned.includes(item.id),equipped=player.gear[item.slot]===item.id;
 const missingRelics=player.relics.length<(item.relics||0);
 const quote=forgeOffer(player,item),rank=quote.rank;
 const next=quote.next,atLimit=rank>=MAX_RANK;
 const stat=item.slot==='armor'?'def':isCaster(player.job)?'magic':'atk';
 const statLabel={def:'軽減率',magic:'魔力',atk:'物理'}[stat];
 const amount=(entry,level)=>equipmentStat(entry,level,stat)*(stat==='def'?100:1);
 const display=value=>stat==='def'?value.toFixed(1)+'%':String(value);
 const canForge=atShop&&player.gold>=quote.gold&&player.forge.embers>=quote.embers&&trialRegions(player)>=quote.trials;
 return `<article class="forge-item ${equipped?'is-equipped':''}"><div class="forge-item-head">${icon(item.icon)}
  <div><h3>${item.name}${rank?` <em>+${rank}</em>`:''}</h3><small>${item.slot==='armor'?'防具':'武器'}${equipped?' · 装備中':''}</small></div>
  <button data-item="${item.id}" ${equipped||!owned&&(!atShop||player.gold<item.price||missingRelics)?'disabled':''}>${equipped?'装備中':owned?'装備':missingRelics?'遺物 '+item.relics+'個':item.price+' G'}</button></div>
  <div class="forge-detail"><span>${statLabel} <b>${display(amount(item,rank))}</b>${owned&&!atLimit?` → <strong>${display(amount(item,next))}</strong>`:''}</span>
  ${owned?`<div class="forge-pips" aria-label="強化 ${rank}/${MAX_RANK}">${Array.from({length:MAX_RANK},(_,i)=>`<i class="${i<rank?'lit':''}"></i>`).join('')}</div>`:''}</div>
  ${owned?`<div class="forge-footer"><small>${atLimit?'最高段階':`残火 ${quote.embers} · ${quote.gold} G${quote.trials?' · 試練 '+quote.trials+'地域踏破':''}`}</small>
   ${atLimit?'':`<button class="primary" data-forge="${item.id}" ${canForge?'':'disabled'}>+${next} に鍛える</button>`}</div>`:''}
 </article>`;
}
function gear(seat=1,tab='weapon'){
 const world=session.world,player=actorFor(seat),atShop=atSmith(player,world.zone);
 gearTab=tab;
 openModal('鍛冶と装備',partyTabs(seat)+`<header class="forge-summary"><div>
  <h3>ガロンの工房</h3><p>${atShop?'装備の購入と強化ができます。':'強化と購入は宵鐘の町の鍛冶師ガロンへ。'}</p></div>
  <dl><div><dt>星蝕の残火</dt><dd>${player.forge.embers}</dd></div><div><dt>所持金</dt><dd>${player.gold.toLocaleString('ja-JP')} G</dd></div></dl></header>
  <nav class="forge-tabs" aria-label="鍛冶の表示">${Object.entries({weapon:'武器',armor:'防具',runes:'ルーン',records:'討伐記録'}).map(([key,label])=>
   `<button aria-pressed="${key===tab}" data-forge-tab="${key}">${label}</button>`).join('')}</nav>
  ${tab==='records'?recordLedger(player):tab==='runes'?runePanel(world,player):`<div class="forge-grid">${ITEMS.filter(item=>item.slot===tab).map(item=>equipmentCard(player,item,atShop)).join('')}</div>`}
  ${tab==='runes'?'':'<p class="forge-note">ボス討伐で残火を獲得。通常のダンジョンを踏破すると深蝕の試練を選べます。</p>'}`,'gear');
 bindPartyTabs(next=>gear(next,tab));
 $('panelBody').querySelectorAll('[data-forge-tab]').forEach(button=>button.onclick=()=>gear(seat,button.dataset.forgeTab));
 $('panelBody').querySelectorAll('[data-item]').forEach(button=>button.onclick=()=>menuAction(
  player.owned.includes(button.dataset.item)?'equip':'buy',button.dataset.item,()=>gear(seat,tab),seat));
 $('panelBody').querySelectorAll('[data-forge]').forEach(button=>button.onclick=()=>menuAction('forge',button.dataset.forge,()=>gear(seat,tab),seat));
 $('panelBody').querySelectorAll('[data-rune-action]').forEach(button=>button.onclick=()=>menuAction(
  button.dataset.runeAction,button.dataset.rune,()=>gear(seat,tab),seat));
}
function runePanel(world,player){
 const state=player.runes,atTown=world.zone===-1;
 return `<p class="rune-supplies"><strong>深淵の刻片 ${state.fragments.toLocaleString('ja-JP')}</strong><strong>災厄の核 ${state.cores.toLocaleString('ja-JP')}</strong></p>
  <p>深淵の刻片は深淵ダンジョンと緊急討伐で入手。+7以上に必要な災厄の核は緊急討伐で入手できます。刻印は町で変更できます。</p>
  ${RUNE_SLOTS.map(slot=>{
   const unlocked=completed(world.progress[slot.gate]);
   return `<section class="rune-slot"><h3>${slot.name} <small>${unlocked?'装備枠解放済み':ZONES[slot.gate].name+'を踏破で解放'}</small></h3>
    <div class="forge-grid">${Object.entries(RUNES).filter(([,rune])=>rune.slot===slot.id).map(([id,rune])=>{
     const offer=runeOffer(player,id),equipped=state.equipped[slot.id]===id,atMax=offer.rank===RUNE_MAX;
     const gate=completed(world.progress[offer.gate]);
     const affordable=state.fragments>=offer.fragments&&state.cores>=offer.cores;
     const effect=rank=>(+(rune.rate*rank*(rune.stat==='mp'?1:100)).toFixed(2))+(rune.stat==='mp'?' MP':'%');
     return `<article class="forge-item ${equipped?'is-equipped':''}"><div class="forge-item-head">${icon(rune.icon)}
      <div><h3>${rune.name} ${offer.rank?`<em>+${offer.rank}</em>`:''}</h3><small>${rune.label} +${effect(offer.rank)}${atMax?'':` → +${effect(offer.next)}`}</small></div>
      <button data-rune-action="rune-equip" data-rune="${id}" ${atTown&&unlocked&&offer.rank&&!equipped?'':'disabled'}>${equipped?'装備中':'装備'}</button></div>
      ${atMax?'<p>最高段階</p>':`<div class="forge-footer"><small>刻片 ${offer.fragments}${offer.cores?' · 核 '+offer.cores:''}${gate?'':' · '+ZONES[offer.gate].name+'を踏破'}</small>
      <button class="primary" data-rune-action="rune-upgrade" data-rune="${id}" ${atTown&&gate&&affordable?'':'disabled'}>${offer.rank?`+${offer.next} に強化`:'作成'}</button></div>`}</article>`;
    }).join('')}</div></section>`;
  }).join('')}`;
}
function spellShop(seat=1){
 const p=actorFor(seat),world=session.world,offers=SPELLBOOK[p.job]||{};
 openModal('魔導書',partyTabs(seat)+`<p>${atGuild(p,world.zone)?'所持金 '+p.gold+' G':'購入は宵鐘の町の職業の祭壇で行えます。'}</p>
 <div class="skill-list">${Object.entries(offers).map(([id,offer])=>{
  const skill=SKILLS[id],learned=spellLearned(p,id);
  return `<div class="item">${icon(skill.icon)}<div><strong>${skill.name}</strong>
   <small>Lv.${offer.level} · ${offer.gold} G</small><small>${skillStats(world,p,id)}</small>${skill.kind==='revive'?'<small>範囲内の戦闘不能者1人をHP50%で蘇生</small>':''}</div>
   <button data-learn="${id}" ${learned||!atGuild(p,world.zone)||p.lv<offer.level||p.gold<offer.gold?'disabled':''}>${learned?'習得済み':'購入・習得'}</button></div>`;
 }).join('')}</div><button id="backJobs">職業一覧へ</button>`,'spells');
 $('backJobs').onclick=()=>jobAltar(seat);
 $('panelBody').querySelectorAll('[data-learn]').forEach(button=>button.onclick=()=>
  menuAction('learn',button.dataset.learn,()=>spellShop(seat),seat));
}
function storyDialogue(event){
 const seat=event.audience==='local-two'?2:1;
 if(event.kind==='shop'){gear(seat);return;}
 if(event.kind==='jobs'){jobAltar(seat);return;}
 if(event.kind==='portal'){if(session.online)recruitment();else travelMap(true,seat);return;}
 openModal(event.title,'<p id="storySpeech"></p>','dialogue');
 $('storySpeech').textContent=event.text;
}
function jobAltar(seat=1){
 const p=actorFor(seat);
 openModal('職業の祭壇',`<p>名前・装備・遺物・物語は共有されます。各職のレベルと能力振りは個別に保存されます。</p>
  ${advancement(session.world,p)}
  ${SPELLBOOK[p.job]?'<button id="altarSpells">魔導書を見る</button>':''}
  <div class="job-list">${Object.entries(JOBS).map(([key,job])=>{
   const current=p.job===key,locked=!current&&(key==='samurai'&&!p.samuraiUnlocked||key==='tank'&&!canBecomeTank(p)||job.tier===3&&!p.jobBuilds[key]);
   const level=current?p.lv:p.jobBuilds[key]?.lv;
   return `<button data-job-change="${key}" ${current||locked?'disabled':''}>${hero(job.row,key==='blind'?'hero-art blind-art':'hero-art')}
   <div><strong>${job.name}</strong><small>${locked?(key==='tank'?`戦士 ${jobLevel(p,'warrior')}/${TANK_LEVEL} · ヒーラー ${jobLevel(p,'healer')}/${TANK_LEVEL}`:job.tier===3?JOBS[THIRD_JOBS[key].from].name+'から昇格':'心眼の修行で解放'):current?'現在の職 · Lv.'+level:level?'Lv.'+level:'未修得 · Lv.1から'}</small></div></button>`;
  }).join('')}</div>`,'jobs');
 transferJob(seat);
 if($('altarSpells'))$('altarSpells').onclick=()=>spellShop(seat);
 $('panelBody').querySelectorAll('[data-job-change]').forEach(button=>button.onclick=()=>{
  closeModal();command('job',button.dataset.jobChange,seat);
 });
}
const mapPins=[
 {name:TOWN.name,x:14,y:69},
 {name:ZONES[0].name,x:31,y:36},
 {name:ZONES[1].name,x:54,y:78},
 {name:ZONES[2].name,x:80,y:56},
 {name:ZONES[3].name,x:83,y:16},
 ...ZONES.slice(STORY_COUNT).map(zone=>({name:zone.name}))
];
function travelMap(atGate=false,seat=1){
 const world=session.world;
 let selected=world.zone+1;
 if(atGate){
  const next=ZONES.findIndex((zone,i)=>!zone.cores&&canEnterZone(world,i)&&!completed(world.progress[i]));
  selected=next>=0?next+1:Math.max(1,world.progress.slice(0,STORY_COUNT+ABYSS_COUNT).filter(completed).length);
 }
 openModal(atGate?'巡礼門':'旅の地図',`<div class="travel-layout">
  <div><div class="map-scene" aria-label="巡礼路の世界地図">${mapPins.slice(0,STORY_COUNT+1).map((pin,i)=>`<button class="map-pin" data-pin="${i}" style="left:${pin.x}%;top:${pin.y}%" aria-label="${pin.name}"><span></span><b>${pin.name}</b></button>`).join('')}</div>
  <nav class="endgame-map" aria-label="深淵と緊急の行き先">${mapPins.slice(STORY_COUNT+1).map((pin,i)=>`<button data-pin="${STORY_COUNT+1+i}">${pin.name}</button>`).join('')}</nav></div>
  <div id="mapDetails" class="map-details"></div></div>`,'map');
 function select(index){
  selected=index;const zone=ZONES[index-1],progress=world.progress[index-1];
  const hasThird=!zone?.needsThird||world.party().some(actor=>JOBS[actor.job].tier===3);
  const status=index===world.zone+1?'現在地':completed(progress)?'踏破済み':index===0||canEnterZone(world,index-1)?'探索可能':'未解放';
  const found=zone?.rewards.filter(cache=>world.p.relics.includes(cache.id)).length;
  const image=zone?.art||'town';
  const text=zone?.description||'鐘守イリス、鍛冶師ガロン、宿屋のミラが暮らす巡礼路の拠点。';
  $('mapDetails').innerHTML=`<div class="area-preview ${image}"></div><p class="area-status">${status}</p>
   <h3>${mapPins[index].name}</h3><p>${text}</p>
   ${zone?`<dl><div><dt>目安</dt><dd>${zone.level}</dd></div>${zone.rewards.length?`<div><dt>遺物</dt><dd>${found}/${zone.rewards.length}</dd></div>`:''}</dl>`:''}
   ${zone?.encounter&&!canEnterZone(world,index-1)?`<p>解放条件 ${entryRequirement(zone,index-1)}</p>`:''}
   ${zone?.needsThird?'<p>出発には三次職が1人必要です。</p>':''}
   ${zone?.cores?'<p>緊急クエストは共有ワールドの募集掲示板から参加できます。</p>':atGate&&index>0?`<button id="enterLocation" class="primary" ${canEnterZone(world,index-1)&&hasThird?'':'disabled'}>通常の巡礼</button>
    <button id="enterTrial" class="trial-button" ${canEnterTrial(world,index-1)&&canEnterZone(world,index-1)&&hasThird?'':'disabled'}>深蝕の試練</button>
    <p class="trial-copy">残火 ${emberReward(index-1,false)} / 試練 ${emberReward(index-1,true)}。通常を踏破すると試練が解放されます。</p>`:''}`;
  const enter=$('enterLocation');
  if(enter)enter.onclick=()=>{closeModal();command('travel',selected-1,seat);};
  if($('enterTrial'))$('enterTrial').onclick=()=>{closeModal();command('trial',selected-1,seat);};
  $('panelBody').querySelectorAll('[data-pin]').forEach(pin=>{
   const i=Number(pin.dataset.pin);
   pin.classList.toggle('selected',i===index);
   pin.classList.toggle('locked',i>0&&!canEnterZone(world,i-1));
   pin.setAttribute('aria-pressed',String(i===index));
  });
 }
 $('panelBody').querySelectorAll('[data-pin]').forEach(pin=>pin.onclick=()=>select(Number(pin.dataset.pin)));
 select(selected);
}
$('mapButton').onclick=()=>travelMap();
function journal(){
 const world=session.world;
 openModal('巡礼の記録',`<div class="journal-layout"><nav aria-label="章を選ぶ">
  <button data-chapter="-1" class="selected">現在の任務</button>
  ${ZONES.map((zone,i)=>`<button data-chapter="${i}">${zone.subtitle}</button>`).join('')}
  </nav><div id="chapterDetails"></div></div>`,'journal');
 function select(index){
  $('panelBody').querySelectorAll('[data-chapter]').forEach(button=>button.classList.toggle('selected',Number(button.dataset.chapter)===index));
  if(index===-1){
   $('chapterDetails').innerHTML=`<p class="area-status">${world.zone===-1?TOWN.name:ZONES[world.zone].name}</p>
    <h3>${objective(world)}</h3><p>章ボスの討伐報酬で手に入る遺物は、鍛冶師ガロンの装備解放につながります。</p>
    <div class="journal-count"><span>章の踏破</span><strong>${world.progress.slice(0,STORY_COUNT).filter(completed).length} / ${STORY_COUNT}</strong></div>
    <div class="journal-count"><span>深淵の踏破</span><strong>${world.progress.slice(STORY_COUNT,STORY_COUNT+ABYSS_COUNT).filter(completed).length} / ${ABYSS_COUNT}</strong></div>
    <div class="journal-count"><span>冠位の踏破</span><strong>${world.progress.slice(CROWN_START).filter(completed).length} / ${ZONES.length-CROWN_START}</strong></div>
    <div class="journal-count"><span>発見した遺物</span><strong>${world.p.relics.length} / ${ZONES.flatMap(zone=>zone.rewards).length}</strong></div>`;
   return;
  }
  const zone=ZONES[index],stage=world.progress[index],available=canEnterZone(world,index);
  $('chapterDetails').innerHTML=`<p class="area-status">${completed(stage)?'踏破済み':available?'探索可能':'未解放'}</p><h3>${zone.name}</h3>
   <p>${zone.description}</p>${completed(stage)?`<p><strong>${BOSS_MECHANICS[index].name}</strong> · ${BOSS_MECHANICS[index].hint}</p>`:''}${available?`<div class="journal-count"><span>討伐</span><strong>${Math.min(stage.kills,zone.quota)} / ${zone.quota}</strong></div>
    ${zone.seals.map(seal=>`<div class="journal-clue"><b>${stage.seals.includes(seal.id)?'発見済み':'未調査'} · ${seal.name}</b>
    ${stage.seals.includes(seal.id)?`<p>${seal.clue}</p>`:''}</div>`).join('')}`:''}`;
 }
 $('panelBody').querySelectorAll('[data-chapter]').forEach(button=>button.onclick=()=>select(Number(button.dataset.chapter)));
 select(-1);
}
$('journal').onclick=journal;$('quest').onclick=journal;

$('gear').onclick=()=>gear();
function exportSave(){save();const blob=new Blob([JSON.stringify(session.save(),null,2)],{type:'application/json'}),a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='Eclipse-v008-save.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);}
function settings(){
 if(session.online){
  openModal('オンライン設定',`<p>${studioWorld?'開発ワールド':'共有ワールド'} · 宵鐘の町</p><p>キャラクターと物語の進行はサーバーに保存されます。</p>
  <label><input type="checkbox" id="audioEnabled" ${sound.enabled?'checked':''}> BGM・効果音</label><label>音量 <input type="range" id="volume" min="0" max="1" step=".05" value="${sound.volume}"></label><label><input type="checkbox" id="lite" ${view.lite?'checked':''}> 演出を軽減</label><label><input type="checkbox" id="wideView" ${view.wide?'checked':''}> スマホで視野を広げる</label><section class="account-settings"><h3>アカウントの引き継ぎ</h3>
  <p>別の端末で同じキャラを使う場合はコードを保管してください。コードを知っている人はこのキャラで入場できます。</p>
  <button id="copyAccountCode">引き継ぎコードをコピー</button>
  <button id="showAccountCode">コードを表示</button>
  <input id="accountCodeValue" aria-label="引き継ぎコード" readonly hidden>
  <p id="accountStatus" role="status"></p></section>
  <button id="leaveParty">退出してタイトルへ</button>`,'onlineSettings');
  bindAudioSettings();
  const code=session.profile;
  const reveal=()=>{
   const input=$('accountCodeValue');
   input.hidden=false;input.value=code;input.focus();input.select();
  };
  $('showAccountCode').onclick=reveal;
  $('copyAccountCode').onclick=async()=>{
   const message=$('accountStatus');
   try{await navigator.clipboard.writeText(code);message.textContent='コピーしました。';}
   catch{if(message.isConnected)reveal();}
  };
  $('leaveParty').onclick=()=>{session.leave();session=null;closeModal();show('title');sound.start('home');updateContinue();};
  return;
 }
 openModal('設定・セーブ',`<label><input type="checkbox" id="audioEnabled" ${sound.enabled?'checked':''}> BGM・効果音</label><label>音量 <input type="range" id="volume" min="0" max="1" step=".05" value="${sound.volume}"></label><label><input type="checkbox" id="lite" ${view.lite?'checked':''}> 演出を軽減（画面振動OFF・粒子を削減）</label><label><input type="checkbox" id="wideView" ${view.wide?'checked':''}> スマホで視野を広げる</label><p>冒険は10秒ごとに自動保存されます。</p><button id="export">セーブを書き出す</button> <label class="file-label">セーブを読み込む<input id="import" type="file" accept="application/json,.json"></label><p id="saveResult" role="status"></p><button id="returnTitle">保存してタイトルへ</button><p>${VERSION} · ソロプレイ</p>`,'settings');bindAudioSettings();$('export').onclick=exportSave;$('import').onchange=async e=>{try{const file=e.target.files[0];if(!file)return;if(file.size>100000)throw Error('ファイルが大きすぎます');const data=JSON.parse(await file.text()),w=World.load(data);w.storedGuest=data.localGuest;w.freshRuns=true;session=new LocalSession(w,session.guest?LocalSession.loadGuest(data):null);$('game').classList.toggle('local-party',Boolean(session.guest));save();bindSkills();$('saveResult').textContent='読み込みました';view.fx=[];view.particles=[];updateHUD();}catch(error){$('saveResult').textContent='読み込み失敗：'+error.message;}};$('returnTitle').onclick=()=>{save();closeModal();show('title');sound.start('home');updateContinue();};}
function bindAudioSettings(){
 const update=()=>{
  sound.set($('audioEnabled').checked,Number($('volume').value));
  view.lite=$('lite').checked;view.wide=$('wideView').checked;
  write(PREF,{audio:sound.enabled,volume:sound.volume,lite:view.lite,wide:view.wide});
 };
 for(const id of ['audioEnabled','volume','lite','wideView'])$(id).oninput=update;
}
$('settings').onclick=settings;
function updateInteraction(world){
 const places=world.zone===-1?TOWN.places:[
  ...ZONES[world.zone].seals,{...RECALL,name:'町への帰還印'},{...START,name:'祈りの灯火'},
  {...GATE,name:'東の祭壇'}
 ];
 const nearest=places.filter(place=>dist(place,world.p)<105).sort((a,b)=>dist(a,world.p)-dist(b,world.p))[0];
 const label=nearest?nearest.id&&['warden','smith','inn'].includes(nearest.id)?nearest.name+'に話す':nearest.name+'を調べる':'';
 const hint=$('interactionHint');
 hint.classList.toggle('hidden',!nearest||downed(world.p));
 hint.textContent=label;
}
function updateRoster(world){
 const party=world.realm?.party;
 const members=world.realm?party?.members.filter(p=>p.partyId!==world.p.partyId)||[]:world.allies||[];
 const token=JSON.stringify(members.map(p=>[p.partyId,p.name,p.job,p.lv]));
 $('partyRoster').classList.toggle('hidden',!members.length&&!party);
 $('rosterTitle').textContent=`パーティ ${members.length+1}/${session.guest?2:4}`;
 if(token!==rosterKey){
  rosterKey=token;
  $('partyMembers').innerHTML=members.map((p,i)=>`<div class="roster-member">
   ${hero(JOBS[p.job].row,p.job==='blind'?'member-art blind-art':'member-art')}
   <div><strong data-member="${i}"></strong><small>Lv.${p.lv} · ${JOBS[p.job].name}</small>
   <div class="member-bars"><i class="member-hp"></i><i class="member-mp"></i></div></div></div>`).join('');
  members.forEach((p,i)=>$('partyMembers').querySelector(`[data-member="${i}"]`).textContent=(session.guest?'2P　':'')+p.name);
 }
 members.forEach((p,i)=>{
  const row=$('partyMembers').children[i];
  row.querySelector('.member-hp').style.width=Math.max(0,Math.min(1,p.hp/p.maxhp))*100+'%';
  row.querySelector('.member-mp').style.width=Math.max(0,Math.min(1,p.mp/p.maxmp))*100+'%';
 });
 $('lastResult').disabled=!world.party().some(player=>player.lastResult);
}
function updateHUD(){if(!session)return;const w=session.world,p=w.p;updateInteraction(w);updateRoster(w);
 const remaining=Math.max(0,Math.ceil((p.downUntil||0)-w.time));
 $('downHud').classList.toggle('hidden',!downed(p));
 $('downHud').textContent=downed(p)?'戦闘不能 · 入口での復活まで '+remaining+'秒':'';
 const coreControls=['attack','dash','potion','interact'];
 for(const id of coreControls)$(id).disabled=downed(p);
 if(w.realm){const scope=$('chatScope'),input=$('chatText');scope.options[0].disabled=w.zone!==-1;scope.options[1].disabled=!w.realm.party;if(scope.selectedOptions[0]?.disabled)scope.value=w.zone===-1?'town':'party';input.disabled=w.zone!==-1&&!w.realm.party;} $('game').classList.toggle('in-town',w.zone===-1);$('playerName').title=$('playerName').textContent=`${p.name} · Lv.${p.lv} ${JOBS[p.job].name}`;for(const [key,current,max] of [['hp',p.hp,p.maxhp],['mp',p.mp,p.maxmp],['xp',p.xp,xpGoal(p.lv)]]){$(key+'bar').style.width=Math.max(0,Math.min(100,current/max*100))+'%';$(key+'text').textContent=key.toUpperCase()+' '+Math.ceil(current)+' / '+max;}$('zoneName').textContent=w.zone===-1?TOWN.name:ZONES[w.zone].name+(w.trial?' · 深蝕の試練':'');$('game').classList.toggle('trial-run',Boolean(w.trial));$('partyInfo').textContent=session.online?(session.status||`町 ${w.realm.townPopulation}人 · ワールド ${w.realm.population}人`):'';
 const emergency=w.realm?.emergency;
 $('recruit').classList.toggle('event-open',Boolean(emergency?.open));
 $('recruit').title=emergency?.open?'緊急クエスト受付中 · '+ZONES[emergency.zone].boss:'巡礼の募集掲示板';
 $('partyInfo').classList.toggle('connection-status',Boolean(session.status));
 $('questDetail').textContent=objective(w);
 $('questSummary').textContent=objective(w,true);
 const boss=w.enemies.find(e=>e.boss&&e.hp>0);$('bossHud').classList.toggle('hidden',!boss);if(boss){$('bossName').textContent=ZONES[w.zone].boss;$('bossEmblem').dataset.zone=w.zone;$('bossPhase').textContent=boss.duelAt!==undefined?'再戦':(boss.mechanic?BOSS_MECHANICS[w.zone].name+' '+Math.max(0,boss.mechanic.remaining).toFixed(1)+'秒':boss.phase===3?'暴走':boss.phase===2?'第二形態':'第一形態')+(w.realm?.raidSeconds!=null?' · 残り '+formatTime(w.realm.raidSeconds):'');$('bossbar').style.width=boss.hp/boss.max*100+'%';$('bosstext').textContent=Math.ceil(boss.hp).toLocaleString('ja-JP')+' / '+boss.max.toLocaleString('ja-JP');}$('potionCount').textContent=`回復薬 ${p.potions} · R`;$('dashCool').textContent=p.dash>0?p.dash.toFixed(1):'';$('dashCool').classList.toggle('hidden',p.dash<=0);[...$('skills').children].forEach((b,i)=>{const id=skillsFor(p)[i],s=SKILLS[id],cd=p.cool[id]||0,c=b.querySelector('.cool');b.disabled=downed(p);const locked=!spellLearned(p,id);c.textContent=locked?'未習得':cd>0?cd.toFixed(1):'MP不足';c.classList.toggle('hidden',!locked&&cd<=0&&p.mp>=s.cost);});$('castbar').classList.toggle('hidden',!p.cast);if(p.cast){$('castLabel').textContent=SKILLS[p.cast.id].name+(p.job==='mage'||p.job==='healer'?' · 詠唱':' · 構え');$('castFill').style.width=(1-p.cast.left/SKILLS[p.cast.id].cast)*100+'%';}}
window.addEventListener('keydown',e=>{if(e.target===$('chatToggle')&&['Enter','Space'].includes(e.code))return;if(['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName))return;if(e.code==='Escape'){if(!$('modal').classList.contains('hidden'))closeModal();else if(screen==='game')settings();return;}if(screen!=='game'||paused)return;if(!e.repeat&&session.online&&e.code==='Enter'){e.preventDefault();setChatOpen(true);$('chatText').focus();return;}if(!e.repeat&&e.code==='KeyM'){travelMap();return;}if(!e.repeat&&e.code==='KeyJ'){journal();return;}if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault();keys.add(e.code);if(e.repeat)return;
if(session.guest){
 const secondary={Enter:['attack'],KeyU:['skill',0],KeyI:['skill',1],KeyO:['skill',2],KeyP:['skill',3],ShiftRight:['dash'],ControlRight:['interact'],Backspace:['potion']};
 if(secondary[e.code]){e.preventDefault();const [type,value]=secondary[e.code];command(type,value,2);return;}
}
if(e.code==='Space')command('attack');else if(e.code.startsWith('Digit')&&Number(e.key)>=1&&Number(e.key)<=5)command('skill',Number(e.key)-1);else if(e.code==='KeyF')command('skill',0);else if(e.code.startsWith('Shift'))command('dash');else if(e.code==='KeyE')command('interact');else if(e.code==='KeyR')command('potion');});window.addEventListener('keyup',e=>keys.delete(e.code));
const stick=$('stick');function joystick(e){const r=stick.getBoundingClientRect(),x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height/2,max=r.width*.32,d=Math.max(max,Math.hypot(x,y));joy={x:x/d,y:y/d};$('knob').style.transform=`translate(${joy.x*max}px,${joy.y*max}px)`;}
stick.onpointerdown=e=>{if(paused||pointer!==null)return;pointer=e.pointerId;stick.setPointerCapture(pointer);joystick(e);};stick.onpointermove=e=>{if(e.pointerId===pointer)joystick(e);};stick.onpointerup=stick.onpointercancel=stick.onlostpointercapture=e=>{if(e.pointerId===pointer)resetInput();};
window.addEventListener('blur',()=>{resetInput();save();if(screen==='game'&&!paused&&!session.online)openModal('一時停止','<p>冒険を一時停止しました。閉じると再開します。</p>');sound.pause();});window.addEventListener('focus',()=>{if(sound.enabled)sound.start(musicTrack());});document.addEventListener('visibilitychange',()=>{if(document.hidden){resetInput();save();sound.pause();}else if(sound.enabled)sound.start(musicTrack());});window.addEventListener('pagehide',()=>{save();if(session?.online)session.leave();});window.addEventListener('resize',()=>view.resize());
function guestInput(){
 const arrows={x:Number(keys.has('ArrowRight'))-Number(keys.has('ArrowLeft')),
  y:Number(keys.has('ArrowDown'))-Number(keys.has('ArrowUp'))};
 const pad=Array.from(navigator.getGamepads?.()||[]).find(Boolean);
 if(!pad){gamepadButtons=[];return arrows;}
 const buttons=pad.buttons.map(button=>button.pressed);
 const binding=[[0,'attack'],[1,'dash'],[2,'skill',0],[3,'skill',1],[4,'skill',2],[5,'skill',3],[8,'potion'],[9,'interact']];
 for(const [key,type,value] of binding)if(buttons[key]&&!gamepadButtons[key])command(type,value,2);
 gamepadButtons=buttons;
 for(const [key,axis] of [['x',0],['y',1]])if(Math.abs(pad.axes[axis]||0)>.19)arrows[key]=pad.axes[axis];
 return arrows;
}
function frame(now){const dt=Math.min(.05,(now-last)/1000||0);last=now;if(session&&screen==='game'){if((!paused||session.online)&&!document.hidden){debt+=dt;const input={x:joy.x+(keys.has('KeyD')||!session.guest&&keys.has('ArrowRight')?1:0)-(keys.has('KeyA')||!session.guest&&keys.has('ArrowLeft')?1:0),y:joy.y+(keys.has('KeyS')||!session.guest&&keys.has('ArrowDown')?1:0)-(keys.has('KeyW')||!session.guest&&keys.has('ArrowUp')?1:0)};const second=session.guest?guestInput():undefined;while(debt>=1/60){session.tick(1/60,paused?{x:0,y:0}:input,second);debt-=1/60;}for(const e of session.drain()){if(e.type==='wipe'){
 openModal('挑戦終了',`<p>${e.timedOut?'緊急討伐の制限時間に達しました。':'パーティが全滅しました。'}宵鐘の町に帰還しました。</p><button id="wipeDone" class="primary">町に戻る</button>`,'wipe');
 $('wipeDone').onclick=closeModal;
 }else if(e.type==='chat')addChat(e);else if(e.type==='notice'){addLog(e.text);if(e.audience!=='local-two')note(e.text);}else if(e.type==='sound')sound.cue(e.name);else if(e.type==='dialogue')storyDialogue(e);else if(e.type==='zone'){view.fx=[];view.particles=[];view.texts=[];view.shake=0;sound.start(musicTrack());$('combatLog').classList.toggle('hidden',session.world.zone===-1);save();}else if(e.type==='result'){save();showResult(e.results);}else if(e.type==='clear')save();else view.event(e);}saveClock+=dt;if(saveClock>=10){save();saveClock=0;}}if(session.online){if(modalKind==='recruitment')refreshBoard(session.world);const p=session.world.p;const signature=JSON.stringify([p.job,p.pt,p.gold,p.owned,p.gear,p.talents,p.relics,p.forge,p.runes,p.masteries,p.learnedSpells,p.lv,session.world.zone,session.world.progress.map(completed)]);if(session.menuSignature!==signature){session.menuSignature=signature;if(modalKind==='stats')stats();if(modalKind==='tree')skillTree();if(modalKind==='spells')spellShop();if(modalKind==='gear')gear(1,gearTab);}}if(boundJob!==skillSignature(session.world.p))bindSkills();view.draw(session.online?session.display(dt):session.world,paused&&!session.online?0:dt);hudClock+=dt;if(hudClock>.1){updateHUD();hudClock=0;}}requestAnimationFrame(frame);}
view.load().then(()=>{assetReady=true;$('loading').textContent='準備完了';$('new').disabled=false;$('online').disabled=false;$('localParty').disabled=false;updateContinue();}).catch(e=>{$('loading').textContent='素材を読み込めません。HTTPサーバーから起動してください。';console.error(e);});$('new').disabled=true;$('online').disabled=true;$('localParty').disabled=true;updateContinue();requestAnimationFrame(frame);
