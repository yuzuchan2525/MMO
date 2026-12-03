import {JOBS} from './data.mjs';
import {trialRegions} from './progression.mjs';

export const TREE=[
 {id:'force',name:'研ぎ澄まされた技',description:'与えるダメージが10%上昇。',cost:8,level:6},
 {id:'flow',name:'巡る星脈',description:'自然MP回復が毎秒1.4増加。',cost:12,level:10},
 {id:'ultimate',name:'奥義の継承',description:'職業固有の奥義を解放。',cost:35,level:20,regions:1,requires:['force','flow']},
 {id:'ascended',name:'星蝕の極致',description:'奥義を強化。広範囲の光柱、陣、斬撃の専用演出が発生。',cost:110,level:40,regions:3,requires:['ultimate']},
 {id:'legend',name:'伝承の頂',description:'奥義で戦場全体に紋章を展開。足元に伝承の紋章が灯る。',cost:360,level:65,regions:4,jobTrials:36,requires:['ascended']}
];
const empty=()=>({points:0,trialClears:0,nodes:[]});
export const mastery=player=>player.masteries?.[player.job]||empty();
export const hasMastery=(player,node)=>mastery(player).nodes.includes(node);
export const masteryTier=player=>hasMastery(player,'legend')?3:hasMastery(player,'ascended')?2:hasMastery(player,'ultimate')?1:0;
export const skillsFor=player=>hasMastery(player,'ultimate')?
 [...JOBS[player.job].skills,'ultimate-'+player.job]:JOBS[player.job].skills;
export const masteryReward=(zone,trial)=>(zone+1)*(trial?3:1);

export function readMasteries(source){
 const masteries={};
 for(const job of Object.keys(JOBS)){
  const saved=source?.[job];
  if(!saved)continue;
  const points=Number.isSafeInteger(saved.points)?Math.max(0,Math.min(saved.points,999999)):0;
  const nodes=[];
  for(const node of TREE)if(Array.isArray(saved.nodes)&&saved.nodes.includes(node.id)&&
    (node.requires||[]).every(id=>nodes.includes(id)))nodes.push(node.id);
  const trialClears=Number.isSafeInteger(saved.trialClears)?Math.max(0,Math.min(saved.trialClears,999999)):0;
  masteries[job]={points,trialClears,nodes};
 }
 return masteries;
}

export function grantMastery(player,amount,trial){
 const path=player.masteries[player.job]??=empty();
 path.points=Math.min(999999,path.points+amount);
 if(trial)path.trialClears=Math.min(999999,(path.trialClears||0)+1);
}

export function canUnlock(player,node){
 if(!node)return false;
 const path=mastery(player);
 return !path.nodes.includes(node.id)&&path.points>=node.cost&&player.lv>=node.level&&
  trialRegions(player)>=(node.regions||0)&&(path.trialClears||0)>=(node.jobTrials||0)&&
  (node.requires||[]).every(id=>path.nodes.includes(id));
}

export function unlockMastery(player,id){
 const node=TREE.find(node=>node.id===id);
 if(!canUnlock(player,node))return false;
 const path=mastery(player);
 path.points-=node.cost;path.nodes.push(id);
 return true;
}
