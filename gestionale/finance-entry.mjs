import {createFinanceController,validManifest} from './finance-security.mjs';
import {mountOwner} from './finance-owner.mjs?v=53';
const gate=document.querySelector('#finance-gate'),workspace=document.querySelector('#finance-secure-workspace'),status=document.querySelector('.gate-status'),signIn=document.querySelector('#finance-signin'),signOut=document.querySelector('#finance-signout');
function notify(message,state){status.textContent=message;signIn.disabled=!['signed-out','error'].includes(state);signOut.hidden=!['checking','loading','ready'].includes(state)}
try{
 const {firebaseAuth,ownerAdapter}=await import('./finance-firebase.mjs?v=53');
 const controller=createFinanceController({auth:firebaseAuth,gate,workspace,notify,onReady:async(bound,logout)=>mountOwner(workspace,ownerAdapter(bound,{checkManifest:validManifest}),bound,logout)});
 signIn.addEventListener('click',()=>controller.signIn());signOut.addEventListener('click',()=>controller.logout());controller.start();
 window.addEventListener('pagehide',()=>{controller.destroy();void firebaseAuth.signOut()});
 window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
}catch{status.textContent='L’accesso Google non è disponibile. Nessun dato finanziario è caricato. Riprova ricaricando la pagina.';signIn.disabled=true;signOut.hidden=true}
