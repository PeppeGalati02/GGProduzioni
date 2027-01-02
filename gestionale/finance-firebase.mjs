import {createLunaSnapshotReader} from './luna-snapshot.mjs?v=1';
/* Official modular Firebase v13.5.1; dedicated public web project config, no private keys. */
import {initializeApp} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js';
import {initializeAuth,inMemoryPersistence,browserPopupRedirectResolver,setPersistence,GoogleAuthProvider,signInWithPopup,signOut,onAuthStateChanged,getIdTokenResult} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js';
import {initializeFirestore,memoryLocalCache,doc,collection,query,orderBy,documentId,limit,startAfter,getDocFromServer,getDocsFromServer,setDoc,serverTimestamp} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js';
const config={apiKey:'AIzaSyAIf9UezSB5PHIFnmu-eaGgy_IoaKJpzbw',authDomain:'gg-produzioni---gestionale.firebaseapp.com',projectId:'gg-produzioni---gestionale',storageBucket:'gg-produzioni---gestionale.firebasestorage.app',messagingSenderId:'830030315647',appId:'1:830030315647:web:5188359a117286557abf4a'};
const app=initializeApp(config,'gg-finance-owner-v1');
const auth=initializeAuth(app,{persistence:inMemoryPersistence});
const db=initializeFirestore(app,{localCache:memoryLocalCache()});
await setPersistence(auth,inMemoryPersistence);
const allowed=new Set(['accounts','balanceObservations','transactions','allocations','transferMatches','recurringObligations','expenseInstances','debtAccounts','debtInstallments','taxObligations','projectsQuotes','receivables','documentRefs','checkins','dashboardSnapshots','sources']);
const root=['financeV1','owner'];
const currentUid=()=>auth.currentUser?.uid||null;
const assertIdentity=uid=>{if(!uid||currentUid()!==uid){const e=new Error('Sessione non verificata.');e.code='unauthenticated';throw e}};
async function manifest(uid){assertIdentity(uid);const result=await getDocFromServer(doc(db,...root,'meta','manifest'));assertIdentity(uid);return result.exists()?result.data():null}
export const firebaseAuth={currentUid,manifest,observe:fn=>onAuthStateChanged(auth,fn),signIn:()=>{const provider=new GoogleAuthProvider();provider.setCustomParameters({prompt:'select_account'});return signInWithPopup(auth,provider,browserPopupRedirectResolver)},signOut:()=>signOut(auth),async identity(user){const result=await getIdTokenResult(user);return {uid:user.uid,verified:user.emailVerified===true&&result.claims.email_verified===true,provider:result.signInProvider,email:user.email||''}}};
// Exact owner-only document. No collection scan, client writes, or offline cache.
export function ownerLunaSnapshot(bound,{signal}={}){
 const reader=createLunaSnapshotReader({bound,currentUid,getDocument:async()=>{
  const snap=await getDocFromServer(doc(db,'lunaV1','owner','meta','dashboard'));
  return snap.exists()?snap.data():null;
 }});
 return reader({signal});
}
export function ownerAdapter(bound,{checkManifest}={}){
 const check=async()=>{if(!bound.stillCurrent())assertIdentity(null);const m=await manifest(bound.uid);if(!checkManifest(m)){let e=new Error('Abilitazione non disponibile.');e.code='permission-denied';throw e}return m};
 return {async page(name,cursor=null,sort=null){if(!allowed.has(name))throw Error('Raccolta non valida.');await check();const ref=collection(db,...root,name);const sortField=sort==='recent'&&name==='transactions'?'bookedOn':sort==='due'&&name==='taxObligations'?'dueOn':null;const args=[sortField?orderBy(sortField,sort==='recent'?'desc':'asc'):orderBy(documentId()),limit(100)];if(cursor)args.splice(1,0,startAfter(cursor));const snap=await getDocsFromServer(query(ref,...args));assertIdentity(bound.uid);return {records:snap.docs.map(d=>({...d.data(),id:d.id})),cursor:snap.size===100?snap.docs.at(-1):null}},
 async sheetSync(){await check();const snap=await getDocFromServer(doc(db,...root,'dashboardSnapshots','sheet-sync-current'));assertIdentity(bound.uid);return snap.exists()?snap.data():null},
 async snapshot(){await check();const snap=await getDocsFromServer(query(collection(db,...root,'dashboardSnapshots'),orderBy('asOf','desc'),limit(1)));assertIdentity(bound.uid);return snap.empty?null:{...snap.docs[0].data(),id:snap.docs[0].id}},
 async bankRefreshRequest(id,ua,language){await check();if(!/^[a-f0-9-]{36}$/.test(id)||typeof ua!=='string'||ua.length<10||ua.length>512||!/^[A-Za-z0-9,;-]{1,80}$/.test(language))throw Error('Richiesta non valida.');await setDoc(doc(db,...root,'bankRefresh','request'),{schemaVersion:1,requestId:id,ownerUid:bound.uid,requestedAt:serverTimestamp(),userAgent:ua,language});assertIdentity(bound.uid);return true},
 async bankRefreshStatus(){await check();const d=await getDocFromServer(doc(db,...root,'bankRefresh','result'));assertIdentity(bound.uid);return d.exists()?d.data():null},
 async bankRefreshSnapshot(){await check();const d=await getDocFromServer(doc(db,...root,'bankRefresh','snapshot'));assertIdentity(bound.uid);return d.exists()?d.data():null},
 async reviewStatuses(ids){await check();if(!Array.isArray(ids)||ids.length>250||ids.some(id=>!(/^[a-f0-9-]{36}$/.test(id))))throw Error('Identificatori non validi.');const rows=await Promise.all(ids.map(async id=>{const snap=await getDocFromServer(doc(db,...root,'manualRequests',id));assertIdentity(bound.uid);if(!snap.exists())return [id,null];const d=snap.data();return [id,d?.schemaVersion===1&&d.ownerUid===bound.uid&&d.requestId===id&&d.payload?.kind==='subscriptionReview'?d.payload:null]}));assertIdentity(bound.uid);return Object.fromEntries(rows)},
 async request(payload,id,retry=false){await check();if(!/^[a-f0-9-]{36}$/.test(id))throw Error('Identificatore non valido.');const ref=doc(db,...root,'manualRequests',id);const data={schemaVersion:1,requestId:id,ownerUid:bound.uid,currency:'EUR',createdAt:serverTimestamp(),payload};const verify=async()=>{const existing=await getDocFromServer(ref);assertIdentity(bound.uid);if(!existing.exists())return {confirmed:false,missing:true};const d=existing.data();const same=d.schemaVersion===1&&d.ownerUid===bound.uid&&d.requestId===id&&d.currency==='EUR'&&Object.keys(payload).length===Object.keys(d.payload||{}).length&&Object.entries(payload).every(([k,v])=>d.payload[k]===v);return {confirmed:same,missing:false}};if(retry){try{const prior=await verify();if(!prior.missing)return prior}catch{return {confirmed:false,missing:false}}}try{await setDoc(ref,data);assertIdentity(bound.uid);return {confirmed:true}}catch(err){assertIdentity(bound.uid);try{return await verify()}catch{return {confirmed:false,missing:false}}}}

 };
}

