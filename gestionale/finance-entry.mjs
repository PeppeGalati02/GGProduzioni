import {createFinanceController,validManifest} from './finance-security.mjs';
import {mountOwner} from './finance-owner.mjs?v=70';
import {mountOwnerWorkspace} from './luna-workspace.mjs?v=2';
import {mountCommandCenter} from './command-center.mjs?v=2';
const gate=document.querySelector('#finance-gate'),workspace=document.querySelector('#finance-secure-workspace'),status=document.querySelector('.gate-status'),signIn=document.querySelector('#finance-signin'),signOut=document.querySelector('#finance-signout');
function notify(message,state){status.textContent=message;signIn.disabled=!['signed-out','error'].includes(state);signOut.hidden=!['checking','loading','ready'].includes(state)}
try{
 const {firebaseAuth,ownerAdapter,ownerLunaSnapshot}=await import('./finance-firebase.mjs?v=70');
 const controller=createFinanceController({auth:firebaseAuth,gate,workspace,notify,onReady:async(bound,logout)=>mountOwnerWorkspace(workspace,{bound,logout,mountFinance:container=>mountOwner(container,ownerAdapter(bound,{checkManifest:validManifest}),bound,logout),mountLuna:mountCommandCenter,loadSnapshot:options=>ownerLunaSnapshot(bound,options)})});
 signIn.addEventListener('click',()=>controller.signIn());signOut.addEventListener('click',()=>controller.logout());controller.start();
 window.addEventListener('pagehide',()=>{controller.destroy();void firebaseAuth.signOut()});
 window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
}catch{status.textContent='L’accesso Google non è disponibile. Nessun dato finanziario è caricato. Riprova ricaricando la pagina.';signIn.disabled=true;signOut.hidden=true}

