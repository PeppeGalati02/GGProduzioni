/* Owner workspace switch. Authentication remains in createFinanceController; this module never grants access. */
export function mountOwnerWorkspace(root,{bound,logout,mountFinance,mountLuna,loadSnapshot=null}){
 if(!bound?.stillCurrent())throw Error('Sessione non verificata.');
 const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n};
 const shell=el('div','luna-owner-shell'),nav=el('nav','luna-owner-nav'),views=el('div','luna-owner-views');
 nav.setAttribute('aria-label','Aree riservate del titolare');
 const title=el('span','luna-owner-wordmark','GG PRODUZIONI'),finance=el('button','luna-owner-tab','Gestionale'),luna=el('button','luna-owner-tab','Luna · Command Center'),exit=el('button','luna-owner-exit','Esci');
 for(const b of [finance,luna,exit])b.type='button';
 const panel=el('section','luna-owner-panel');panel.setAttribute('aria-label','Area riservata');
 views.append(finance,luna);nav.append(title,views,exit);shell.append(nav,panel);root.replaceChildren(shell);
 let selected=null,active=null,closed=false,viewEpoch=0,refreshTimer=null,visibilityListener=null;
 function clean(){viewEpoch++;if(refreshTimer!==null)clearInterval(refreshTimer);refreshTimer=null;if(visibilityListener)document.removeEventListener("visibilitychange",visibilityListener);visibilityListener=null;active?.destroy?.();active=null;panel.replaceChildren()}
 function current(){return !closed&&bound.stillCurrent()}
 async function leave(){if(closed)return;destroy();await logout()}
 function choose(mode,reflect=true){
  if(!current()){void leave();return}
  if(mode===selected)return;
  clean();selected=mode;const epoch=viewEpoch;
  finance.setAttribute('aria-pressed',String(mode==='finance'));luna.setAttribute('aria-pressed',String(mode==='luna'));
  shell.dataset.view=mode;
  if(reflect){const url=new URL(location.href);if(mode==='luna')url.searchParams.set('vista','luna');else url.searchParams.delete('vista');history.replaceState(null,'',url.pathname+url.search+url.hash)}
  try{
   if(mode==='finance')active=mountFinance(panel);
   else {
    if(typeof loadSnapshot!=='function'){
     const notice=el('p','luna-feed-pending','Feed non ancora disponibile. L’accesso è verificato; lo stato operativo non è ancora collegato.');notice.setAttribute('role','status');panel.append(notice);
    }
    const host=el('div','luna-module-host');panel.append(host);let lastAttempt=-Infinity,lastVerified=-Infinity;
    active=mountLuna(host,{loadSnapshot:async({signal})=>{
     if(!current()||selected!=='luna'||epoch!==viewEpoch||signal.aborted)throw Error('Sessione non verificata');
     if(typeof loadSnapshot!=='function')throw Error('Feed non ancora disponibile');
     if(document.visibilityState==='hidden')throw Error('Scheda non visibile');
     lastAttempt=Date.now();
     let data;try{data=await loadSnapshot({signal})}catch(error){if(current()&&selected==='luna'&&epoch===viewEpoch&&/permission-denied|unauthenticated/.test(String(error?.code||'')))void leave();throw error}
     if(!current()||selected!=='luna'||epoch!==viewEpoch||signal.aborted)throw Error('Sessione non verificata');
     const verified=Date.parse(data.verifiedAt);if(!Number.isFinite(verified)||verified<lastVerified)throw Error('Snapshot non aggiornato');lastVerified=verified;
     return data;
    }});
    if(typeof loadSnapshot==='function'){const refresh=()=>{if(current()&&selected==='luna'&&epoch===viewEpoch&&document.visibilityState!=='hidden'&&Date.now()-lastAttempt>=60000)void active?.refresh?.()};refreshTimer=setInterval(refresh,60000);visibilityListener=refresh;document.addEventListener('visibilitychange',refresh)}
   }
  }catch(error){clean();if(!current()||/permission-denied|unauthenticated/.test(String(error?.code||''))){void leave();return}const note=el('p','luna-feed-pending','Area non disponibile. Riprova riaprendo questa scheda.');note.setAttribute('role','status');panel.append(note)}
 }
 function destroy(){if(closed)return;closed=true;clean();shell.remove()}
 finance.addEventListener('click',()=>choose('finance'));luna.addEventListener('click',()=>choose('luna'));exit.addEventListener('click',()=>void leave());
 choose(new URL(location.href).searchParams.get('vista')==='luna'?'luna':'finance',false);
 return {destroy};
}
