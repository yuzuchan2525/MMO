import {ITEMS,ZONES,TOWN,STORY_COUNT,ABYSS_COUNT,completed} from './data.mjs';

export const MAX_RANK=7;
const currencyCap=999999;
const count=value=>Number.isSafeInteger(value)&&value>0?Math.min(value,currencyCap):0;
const emptyRecord=()=>({clears:0,trialClears:0,best:0,bestTrial:0});
export const newForge=()=>({embers:0,ranks:{},records:ZONES.map(emptyRecord)});

export function readForge(data,owned){
 const forge=newForge();
 forge.embers=count(data?.embers);
 for(const item of ITEMS){
  const rank=Math.min(MAX_RANK,count(data?.ranks?.[item.id]));
  if(rank&&owned.includes(item.id))forge.ranks[item.id]=rank;
 }
 for(const [index,record] of forge.records.entries()){
  const source=data?.records?.[index];
  for(const key of Object.keys(record))record[key]=count(source?.[key]);
 }
 return forge;
}

export const canEnterTrial=(world,index)=>Boolean(ZONES[index]&&!ZONES[index].cores&&completed(world.progress[index]));
export const emberReward=(zone,trial)=>(3+zone*2)*(trial?3:1);

export function recordClear(player,zone,trial,seconds){
 const forge=player.forge,record=forge.records[zone];
 const countKey=trial?'trialClears':'clears',bestKey=trial?'bestTrial':'best';
 record[countKey]=Math.min(currencyCap,record[countKey]+1);
 record[bestKey]=Math.min(seconds,record[bestKey]||seconds);
 const embers=Math.min(currencyCap-forge.embers,emberReward(zone,trial));
 forge.embers+=embers;
 return embers;
}

export function equipmentStat(item,rank,stat){
 if(!item)return 0;
 const base=item[stat]||0;
 if(stat==='def')return base+(item.slot==='armor'?.012*rank:0);
 if(item.slot!=='weapon'||!base&&item.id!=='rust')return base;
 return base+Math.round(rank*1.6+Math.max(0,rank-3)*1.4);
}

export function forgeOffer(player,item){
 const rank=player.forge.ranks[item.id]||0,next=rank+1;
 return {rank,next,embers:3+next*2+(next>=5?next:0),gold:25*next,
  trials:next>=7?3:next>=5?1:0};
}

export const trialRegions=player=>player.forge.records.filter(record=>record.trialClears>0).length;
export const atSmith=(player,zone)=>zone===-1&&Math.hypot(player.x-TOWN.places[1].x,player.y-TOWN.places[1].y)<115;

export function upgradeEquipment(player,zone,id){
 const item=ITEMS.find(entry=>entry.id===id);
 if(!item||!player.owned.includes(id)||!atSmith(player,zone))return false;
 const quote=forgeOffer(player,item);
 if(quote.rank>=MAX_RANK||player.forge.embers<quote.embers||player.gold<quote.gold||
    trialRegions(player)<quote.trials)return false;
 player.forge.embers-=quote.embers;
 player.gold-=quote.gold;
 player.forge.ranks[id]=quote.next;
 return true;
}

export const RUNE_MAX=10;
export const RUNE_SLOTS=[
 {id:'edge',name:'刃の刻印',gate:STORY_COUNT-1},
 {id:'ward',name:'護りの刻印',gate:STORY_COUNT},
 {id:'spirit',name:'魂の刻印',gate:STORY_COUNT+1}
];
export const RUNES={
 fang:{name:'裂刃のルーン',slot:'edge',stat:'damage',rate:.0125,label:'与ダメージ',icon:4},
 crown:{name:'王狩りのルーン',slot:'edge',stat:'bossDamage',rate:.025,label:'ボスへの与ダメージ',icon:7},
 shell:{name:'鉄脈のルーン',slot:'ward',stat:'def',rate:.011,label:'被ダメージ軽減',icon:10},
 aegis:{name:'虚蝕のルーン',slot:'ward',stat:'bossDef',rate:.019,label:'ボスからの被ダメージ軽減',icon:11},
 flow:{name:'星脈のルーン',slot:'spirit',stat:'mp',rate:.15,label:'毎秒のMP自然回復',icon:5},
 chalice:{name:'聖杯のルーン',slot:'spirit',stat:'recovery',rate:.03,label:'回復薬の回復量',icon:9}
};
export const newRunes=()=>({fragments:0,cores:0,lastEmergency:-1,ranks:{},equipped:{}});
export function readRunes(data){
 const runes=newRunes();
 runes.fragments=count(data?.fragments);
 runes.cores=count(data?.cores);
 if(Number.isSafeInteger(data?.lastEmergency)&&data.lastEmergency>=0)runes.lastEmergency=data.lastEmergency;
 for(const [id,rune] of Object.entries(RUNES)){
  const rank=Math.min(RUNE_MAX,count(data?.ranks?.[id]));
  if(!rank)continue;
  runes.ranks[id]=rank;
  if(data?.equipped?.[rune.slot]===id)runes.equipped[rune.slot]=id;
 }
 return runes;
}

export function runeOffer(player,id){
 const rank=player.runes.ranks[id]||0,next=rank+1;
 const tier=next>=8?3:next>=6?2:next>=4?1:0;
 const gate=Math.max(RUNE_SLOTS.find(slot=>slot.id===RUNES[id].slot).gate,STORY_COUNT-1+tier);
 return {rank,next,gate,fragments:5+2*next*next,cores:next>=7?(next-6):0};
}

export function changeRune(player,world,id,upgrade){
 if(world.zone!==-1||!Object.hasOwn(RUNES,id))return false;
 const rune=RUNES[id],offer=runeOffer(player,id),state=player.runes;
 if(!upgrade){
  const slot=RUNE_SLOTS.find(slot=>slot.id===rune.slot);
  if(!offer.rank||!completed(world.progress[slot.gate]))return false;
  state.equipped[rune.slot]=id;
  return true;
 }
 if(offer.rank>=RUNE_MAX||!completed(world.progress[offer.gate])||
   state.fragments<offer.fragments||state.cores<offer.cores)return false;
 state.fragments-=offer.fragments;
 state.cores-=offer.cores;
 state.ranks[id]=offer.next;
 return true;
}

export function runeBonus(player,slot,stat){
 const id=player.runes?.equipped[slot],rune=RUNES[id];
 return rune?.stat===stat?rune.rate*player.runes.ranks[id]:0;
}

export function awardRunes(player,zone,trial,emergencyCycle){
 const fragments=(zone.fragments||0)*(trial?2:1),cores=zone.cores||0;
 if(cores)player.runes.lastEmergency=emergencyCycle;
 player.runes.fragments=Math.min(currencyCap,player.runes.fragments+fragments);
 player.runes.cores=Math.min(currencyCap,player.runes.cores+cores);
 return {fragments,cores};
}
