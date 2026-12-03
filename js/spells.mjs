import {JOBS,TANK_LEVEL,TOWN,isCaster} from './data.mjs';

export const SPELLBOOK={
 mage:{light:{level:4,gold:65},gravity:{level:9,gold:150},nova:{level:15,gold:280}},
 healer:{grace:{level:5,gold:80},blessing:{level:8,gold:120}}
};
export const jobLevel=(player,job)=>player.job===job?player.lv:player.jobBuilds?.[job]?.lv||0;
export const canBecomeTank=player=>player.tankUnlocked||
 jobLevel(player,'warrior')>=TANK_LEVEL&&jobLevel(player,'healer')>=TANK_LEVEL;
export const spellLearned=(player,id)=>!SPELLBOOK[player.job]?.[id]||Boolean(player.learnedSpells?.includes(id));
export const atGuild=(player,zone)=>zone===-1&&Math.hypot(
 player.x-TOWN.places[4].x,player.y-TOWN.places[4].y)<110;

export function readSpells(player){
 const known=Object.values(SPELLBOOK).flatMap(Object.keys);
 if(Array.isArray(player.learnedSpells))return known.filter(id=>player.learnedSpells.includes(id));
 return Object.entries(SPELLBOOK).flatMap(([job,offers])=>Object.entries(offers)
  .filter(([id,offer])=>id!=='blessing'&&jobLevel(player,job)>=offer.level)
  .map(([id])=>id));
}

export function learnSpell(player,zone,id){
 if(!isCaster(player.job)||!atGuild(player,zone))return false;
 const offers=SPELLBOOK[player.job];
 if(!Object.hasOwn(offers,id))return false;
 const offer=offers[id];
 if(spellLearned(player,id)||player.lv<offer.level||player.gold<offer.gold)return false;
 player.gold-=offer.gold;
 player.learnedSpells.push(id);
 return true;
}
