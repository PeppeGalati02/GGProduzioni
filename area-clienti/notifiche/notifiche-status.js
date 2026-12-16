'use strict';
const base='https://accesso.ggproduzioni.it';
const byId=id=>document.getElementById(id);
const buttons=['connect','test','enable','pause'].map(byId);
let busy=false;
async function api(path,post=false){
 const r=await fetch(base+path,{method:post?'POST':'GET',credentials:'include',mode:'cors',cache:'no-store',redirect:'error',headers:post?{'Content-Type':'application/json'}:undefined,body:post?'{}':undefined});
 const x=await r.json().catch(()=>({}));if(!r.ok)throw Error((r.status===401||r.status===403)?'Accedi come titolare nell’area privata, poi riapri questa pagina.':x.error||'Configurazione non disponibile. Riprova tra poco.');
 return x;
}
async function render(){
 const x=await api('/api/portal-mail/status');
 byId('status').textContent=x.enabled?'Notifiche attive da '+x.sender+'.':x.connected?'Mittente collegato: '+x.sender+'. Le notifiche sono ancora disattivate.':'Collega g.galati@ggproduzioni.it. Il portale chiederà solo il permesso di inviare, non di leggere le email.';
 if(x.diagnostic&&!x.testOK&&!byId('notice').textContent){
  const messages={'403:accessNotConfigured':'L’API Gmail non è attiva nel progetto Google del portale.','403:serviceDisabled':'L’API Gmail non è attiva nel progetto Google del portale.','403:insufficientPermissions':'Google non ha confermato il permesso di invio.','401:authError':'Google non ha accettato il collegamento.','timeout':'Gmail non ha risposto in tempo.','connection':'Non è stato possibile contattare Gmail.','token':'Non è stato possibile rinnovare il collegamento.'};
  byId('notice').textContent=messages[x.diagnostic]||(/^400(?::|$)/.test(x.diagnostic)?'Collegamento Gmail verificato. Nessuna email inviata dal controllo.':'Verifica di Gmail: '+x.diagnostic+'.');
 }
 byId('actions').hidden=false;
 byId('connect').hidden=x.connected;
 byId('test').hidden=!x.connected||x.testOK;
 byId('enable').hidden=x.enabled||!x.testOK||!x.scheduled;
 byId('pause').hidden=!x.enabled;
 if(x.testOK&&!x.enabled&&!x.scheduled&&!byId('notice').textContent)byId('notice').textContent='Invio di prova confermato. L’attivazione automatica è in preparazione.';
}
function action(id,op){
 byId(id).onclick=async()=>{if(busy)return;busy=true;buttons.forEach(b=>b.disabled=true);byId('notice').textContent='';try{await op();}catch(e){byId('notice').textContent=e.message;}finally{busy=false;buttons.forEach(b=>b.disabled=false);}};
}
action('connect',async()=>{const {url}=await api('/api/drive/owner/mail-start',true);const u=new URL(url);if(u.origin!=='https://accounts.google.com'||u.pathname!=='/o/oauth2/v2/auth')throw Error('Indirizzo Google non verificato.');location.assign(u.href);});
action('test',async()=>{byId('notice').textContent='Invio della prova al solo mittente…';await api('/api/portal-mail/test',true);byId('notice').textContent='Gmail ha accettato l’email di prova diretta solo a te.';await render();});
action('enable',async()=>{await api('/api/portal-mail/enable',true);await render();byId('notice').textContent='Da ora le azioni confermate potranno generare notifiche. Nessuna email retroattiva.';});
action('pause',async()=>{await api('/api/portal-mail/pause',true);await render();byId('notice').textContent='Notifiche sospese.';});
render().catch(e=>{byId('status').textContent=e.message;});
