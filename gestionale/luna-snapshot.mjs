/* Strict read-only contract for one owner snapshot. This module has no credentials, persistence or network of its own. */
const MAX=64*1024, MAX_AGENTS=80, CLOCK_SKEW=5*60*1000;
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const exact=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>own(o,k));
function invalid(){return Object.assign(new Error('Snapshot non valido o non disponibile.'),{code:'invalid-luna-snapshot'})}
const text=(v,max,allowEmpty=false)=>typeof v==='string'&&v.length<=max&&(allowEmpty||v.trim().length>0)&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(v);
function stamp(x,now){if(typeof x!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(x))throw invalid();const n=Date.parse(x);if(!Number.isFinite(n)||n>now+CLOCK_SKEW||new Date(n).toISOString().slice(0,19)!==x.slice(0,19))throw invalid();return n}
export function parseLunaSnapshot(doc,now=Date.now()){
 if(!doc||doc.schemaVersion!==1||typeof doc.snapshotJson!=='string'||new TextEncoder().encode(doc.snapshotJson).length>MAX)throw invalid();
 let value;try{value=JSON.parse(doc.snapshotJson)}catch{throw invalid()}
 if(!exact(value,['verifiedAt','agents'])||!Array.isArray(value.agents)||value.agents.length>MAX_AGENTS)throw invalid();
 const verified=stamp(value.verifiedAt,now),seen=new Set();
 const agents=value.agents.map(a=>{
  if(!exact(a,['id','name','role','status','task','lastCompleted','next','verifiedAt'])||typeof a.id!=='string'||!/^[A-Za-z0-9_-]{1,64}$/.test(a.id)||seen.has(a.id)||!text(a.name,80)||!text(a.role,160)||!['active','standby','completed'].includes(a.status)||!text(a.task,1200,true)||!text(a.lastCompleted,1200,true)||!text(a.next,1200,true)||stamp(a.verifiedAt,now)>verified+CLOCK_SKEW)throw invalid();
  seen.add(a.id);return {id:a.id,name:a.name,role:a.role,status:a.status,task:a.task,lastCompleted:a.lastCompleted,next:a.next,verifiedAt:a.verifiedAt};
 });
 return {verifiedAt:value.verifiedAt,agents};
}
export function createLunaSnapshotReader({bound,currentUid,getDocument,now=Date.now}){
 const ensure=signal=>{if(signal?.aborted)throw Object.assign(new Error('Lettura annullata.'),{code:'aborted'});if(!bound?.uid||!bound.stillCurrent()||currentUid()!==bound.uid)throw Object.assign(new Error('Sessione non verificata.'),{code:'unauthenticated'})};
 return async({signal}={})=>{ensure(signal);const doc=await getDocument();ensure(signal);return parseLunaSnapshot(doc,now())};
}
