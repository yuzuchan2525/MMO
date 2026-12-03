import {readFileSync} from 'node:fs';

const upsert=`
 INSERT INTO eclipse_profiles (profile_id, save, saved_at)
 SELECT profile_id, save, saved_at
 FROM jsonb_to_recordset($1::jsonb) AS entries(profile_id text, save jsonb, saved_at bigint)
 ON CONFLICT (profile_id) DO UPDATE SET save=EXCLUDED.save, saved_at=EXCLUDED.saved_at
 WHERE EXCLUDED.saved_at >= eclipse_profiles.saved_at
`;

export async function createProfileStore(database,{importFile}={}){
 await database.query(`CREATE TABLE IF NOT EXISTS eclipse_profiles (
  profile_id text PRIMARY KEY, save jsonb NOT NULL, saved_at bigint NOT NULL
 )`);
 if(importFile){
  const entries=JSON.parse(readFileSync(importFile,'utf8'));
  if(!Array.isArray(entries)||entries.some(entry=>!Array.isArray(entry)||typeof entry[0]!=='string'||!entry[1]?.p)){
   throw Error('Invalid profile export');
  }
  const rows=entries.map(([profile_id,save])=>({profile_id,save,saved_at:Date.now()}));
  await database.query(upsert.split('ON CONFLICT')[0]+'ON CONFLICT DO NOTHING',[JSON.stringify(rows)]);
 }
 const {rows}=await database.query('SELECT profile_id, save, saved_at FROM eclipse_profiles');
 const profiles=new Map(rows.map(row=>[row.profile_id,row.save]));
 const written=new Map(rows.map(row=>[row.profile_id,JSON.stringify(row.save)]));
 let pending=Promise.resolve();
 function flush(){
  const operation=pending.then(async()=>{
   const changed=[];
   for(const [profile_id,save] of profiles){
    const json=JSON.stringify(save);
    if(written.get(profile_id)!==json)changed.push({profile_id,save:JSON.parse(json),saved_at:Date.now(),json});
   }
   if(!changed.length)return;
   await database.query(upsert,[JSON.stringify(changed.map(({json,...row})=>row))]);
   for(const row of changed)written.set(row.profile_id,row.json);
  });
  pending=operation.catch(()=>{});
  return operation;
 }
 return {profiles,flush,close:()=>database.end()};
}

export async function openProfileStore(connectionString,options){
 const {default:pg}=await import('pg');
 const database=new pg.Pool({connectionString,max:2,connectionTimeoutMillis:12000,idleTimeoutMillis:15000});
 database.on('error',()=>console.error('Idle database connection interrupted'));
 try{return await createProfileStore(database,options);}
 catch(error){await database.end().catch(()=>{});throw error;}
}
