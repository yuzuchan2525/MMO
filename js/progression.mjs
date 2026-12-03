import {ITEMS,ZONES,TOWN,completed} from './data.mjs';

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

export const canEnterTrial=(world,index)=>completed(world.progress[index]);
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
