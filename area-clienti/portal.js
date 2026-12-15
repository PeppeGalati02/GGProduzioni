'use strict';
(() => {
  const $ = (id) => document.getElementById(id);
  const defs = {
    delivery: ['Consegne NAS', 'File e consegne condivise con questo profilo.'],
    revision: ['Revisioni', 'Anteprime disponibili per questo profilo.'],
    quote: ['Preventivi', 'Preventivi condivisi con questo profilo.'],
    invoice: ['Fatture', 'Documenti di fatturazione condivisi con questo profilo.']
  };
  const idOk = (v) => typeof v === 'string' && /^[A-Za-z0-9_-]{1,100}$/.test(v);
  const textOk = (v) => typeof v === 'string' && v.trim().length && v.length <= 160;
  const on = (v) => v === 1 || v === true;
  const node = (tag, text, cls) => {
    const n = document.createElement(tag); if (text) n.textContent = text; if (cls) n.className = cls; return n;
  };
  const portalBase=location.pathname.startsWith('/area-clienti/')?'/area-clienti':'';
  const where = /^\/imposta-password\/?$/.test(location.pathname.slice(portalBase.length));
  const resetDetected = where ? new URLSearchParams(location.search).get('token') : null;
  let resetToken = resetDetected && /^[A-Za-z0-9._~-]{16,4096}$/.test(resetDetected) ? resetDetected : null;
  const fragment = where ? new URLSearchParams(location.hash.slice(1)).get('invito') : null;
  let inviteToken = fragment && /^[A-Za-z0-9_-]{16,256}$/.test(fragment) ? fragment : null;
  if (where && (location.hash || location.search)) history.replaceState(null, '', location.pathname);
  const allowedOrigin = location.protocol === 'https:' || (location.protocol === 'http:' && ['localhost','127.0.0.1','[::1]'].includes(location.hostname));
  let config = null, account = null, clients = [], resources = [], selected = '', tab = 'delivery';
  let generation = 0, pendingVisit = false, resourceStatus = 'idle', resourceAbort = null, checking = false, signingOut = false;
  const secure = {credentials:'same-origin',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer'};
  class ApiError extends Error { constructor(status){super('API unavailable');this.status=status;} }
  async function api(path, {body, signal} = {}) {
    if (!allowedOrigin || !path.startsWith('/api/') || path.startsWith('//')) throw new ApiError(503);
    const init = {...secure, signal};
    if (body !== undefined) {init.method='POST';init.headers={'content-type':'application/json'};init.body=JSON.stringify(body);}
    const res = await fetch(path,init);
    if (!res.ok) throw new ApiError(res.status);
    if (!res.headers.get('content-type')?.toLowerCase().includes('application/json')) throw new ApiError(503);
    return res.json();
  }
  function accessStatus(msg, error = false) { $('access-status').textContent=msg; $('access-status').classList.toggle('error',error); }
  function areaStatus(msg, error = false) { $('area-status').textContent=msg; $('area-status').classList.toggle('error',error); }
  function busy(form, state) { for(const el of form.elements) el.disabled=state; form.setAttribute('aria-busy',String(state)); }
  function clearPrivate() {
    generation++; resourceAbort?.abort(); resourceAbort=null;
    account=null; clients=[]; resources=[]; pendingVisit=false; resourceStatus='idle'; selected=''; tab='delivery';
    $('area').hidden=true; $('selettore').hidden=true;
    $('cliente').replaceChildren(); $('gestione').replaceChildren(); $('gestione').hidden=true;
    $('dettaglio').replaceChildren(); $('profile').textContent='Area clienti'; areaStatus('');
    $('login').reset(); $('request-reset').reset(); $('save-password').reset();
  }
  function showLogin(msg='', error=false) {
    $('entra').hidden = !config?.enabled;
    $('set-password').hidden = true;
    $('recovery').hidden = !config?.reset;
    accessStatus(msg,error);
  }
  function deny(msg) { clearPrivate(); showLogin(msg,true); }
  function owner() { return account?.role === 'owner'; }
  function maySeeFiles() { return config?.delivery === true; }
  function validAccount(v) { return v && (v.role==='owner'||(v.role==='client'&&idOk(v.clientId))); }
  function itemUrl(r, type) {
    const search=owner() ? '?client='+encodeURIComponent(selected) : '';
    return '/api/resources/'+encodeURIComponent(r.id)+'/'+type+search;
  }
  function openLink(text, href) {
    const a=node('a',text);a.href=href;a.rel='noopener noreferrer';a.target='_blank';return a;
  }
  function detailResource(parent,r) {
    const entry=node('section',null,'record');
    entry.append(node('h4',r.label));
    if (owner()) entry.append(node('span',r.state==='shared'?'Condiviso':'Bozza', 'tag'));
    if (maySeeFiles() && on(r.preview_available)) {
      if (r.preview_kind==='video') {
        const play=node('button','Guarda l’anteprima','ghost'); play.type='button';
        play.addEventListener('click',() => {
          if (!account || !entry.isConnected) return;
          const v=node('video');v.controls=true;v.playsInline=true;v.preload='metadata';
          v.setAttribute('aria-label','Anteprima di '+r.label);v.src=itemUrl(r,'preview');
          v.addEventListener('error',()=>entry.append(node('p','Anteprima non disponibile.','muted')),{once:true});
          play.remove();entry.append(v);
        },{once:true});
        entry.append(play);
      } else {
        entry.append(openLink(r.preview_kind==='pdf'?'Apri PDF':'Apri anteprima',itemUrl(r,'preview')));
      }
    }
    if (maySeeFiles() && on(r.original_available) && (owner() || on(r.original_allowed))) {
      const a=node('a','Scarica file');a.href=itemUrl(r,'original');a.download='';a.rel='noreferrer';entry.append(a);
    } else if (r.kind==='delivery' && r.state==='shared' && !owner() && !on(r.original_allowed)) {
      entry.append(node('p','Il download non è abilitato per questa consegna.','muted'));
    }
    if (owner() && idOk(selected) && config?.share!==false) {
      const controls=node('details');
      controls.append(node('summary','Visibilità e download'));
      const f=node('form'); f.method='post';
      const share=check(f,'Condividi con il cliente',r.state==='shared');
      const original=check(f,'Consenti download del file originale',on(r.original_allowed));
      original.disabled=!share.checked || !on(r.original_available);
      share.addEventListener('change',()=> { original.disabled=!share.checked || !on(r.original_available); if(!share.checked) original.checked=false; });
      f.append(submit('Salva permessi'));
      f.addEventListener('submit',async ev=>{
        ev.preventDefault();const clientId=selected;
        await mutate(f,'/api/admin/share',{resourceId:r.id,clientId,shared:share.checked,originalAllowed:share.checked&&!original.disabled&&original.checked},'Permessi aggiornati.',async()=>{if(selected===clientId)await loadResources();});
        if(f.isConnected) original.disabled=!share.checked||!on(r.original_available);
      });
      controls.append(f);entry.append(controls);
    }
    parent.append(entry);
  }
  function renderTab() {
    const p=$('dettaglio');p.replaceChildren();
    for(const button of document.querySelectorAll('nav [data-tab]'))button.setAttribute('aria-pressed',String(button.dataset.tab===tab));
    p.append(node('h3',defs[tab][0]),node('p',defs[tab][1],'muted'));
    p.setAttribute('aria-busy',String(resourceStatus==='loading'));
    if (!account) return;
    if (owner()&&!selected) {p.append(node('p','Scegli un profilo cliente per vedere i documenti.','muted'));return;}
    if (resourceStatus==='loading') {p.append(node('p','Caricamento…','muted'));return;}
    if (resourceStatus==='error') {p.append(node('p','Non riesco a caricare questa sezione.','error'));const b=node('button','Riprova','ghost');b.type='button';b.onclick=loadResources;p.append(b);return;}
    const seen=resources.filter((r)=>r.kind===tab);
    if (!seen.length) p.append(node('p',owner()?'Nessun documento in questa sezione.':'Non ci sono ancora elementi condivisi.','muted'));
    else for(const r of seen) detailResource(p,r);
  }
  function cleanResources(data) {
    if(!Array.isArray(data?.resources)) throw new ApiError(503);
    return data.resources.slice(0,500).filter(r=>r&&idOk(r.id)&&Object.hasOwn(defs,r.kind)&&textOk(r.label)&&['draft','shared'].includes(r.state)&&(owner()||r.state==='shared'));
  }
  async function loadResources() {
    generation++;const turn=generation,client=selected;
    resourceAbort?.abort();const ctrl=new AbortController();resourceAbort=ctrl;
    resources=[];resourceStatus=(!account||(owner()&&!client))?'idle':'loading';renderTab();
    if(resourceStatus==='idle')return;
    try {
      const r=await api('/api/resources'+(owner()?'?client='+encodeURIComponent(client):''),{signal:ctrl.signal});
      if(turn!==generation || !account)return;
      resources=cleanResources(r);resourceStatus='ready';renderTab();
    } catch (e) {
      if(turn!==generation||!account)return;
      if(e.status===401||e.status===403){deny('La sessione non è più attiva. Accedi di nuovo.');return;}
      resources=[];resourceStatus='error';renderTab();
    }
  }
  function resetClientPicker() {
    const select=$('cliente');select.replaceChildren();
    const p=node('option','Scegli un cliente');p.value='';select.append(p);
    for(const v of clients) { const opt=node('option',v.label);opt.value=v.id;select.append(opt);}
    select.value=selected;
  }
  async function loadClients() {
    const who=account;
    const r=await api('/api/admin/clients');
    if(account!==who||!owner())return;
    if(!Array.isArray(r?.clients))throw new ApiError(503);
    clients=r.clients.slice(0,500).filter(v=>v&&idOk(v.id)&&textOk(v.label)&&on(v.active));
    if(!clients.some(v=>v.id===selected)){selected='';loadResources();}
    resetClientPicker();renderOwner();
  }
  function input(f,label,type,opts={}) {
    const l=node('label',label);const i=node('input');i.type=type;
    Object.assign(i,{required:true,maxLength:160,autocomplete:'off'},opts);l.append(i);f.append(l);return i;
  }
  function check(f,label,value) {
    const l=node('label',null,'check'),i=node('input');i.type='checkbox';i.checked=value;
    l.append(i,document.createTextNode(label));f.append(l);return i;
  }
  function submit(text){const b=node('button',text);b.type='submit';return b;}
  function disclosure(parent,title) {const d=node('details'), f=node('form'); f.method='post';d.append(node('summary',title),f); parent.append(d);return f;}
  async function mutate(form,path,body,msg,after) {
    if (!account || !owner()||!form.isConnected) return;
    const who=account;
    busy(form,true);areaStatus('');
    try {
      const r=await api(path,{body});
      if(account!==who)return;
      if(after)await after(r);
      if(account===who)areaStatus(msg);
    } catch(e) {
      if(account!==who)return;
      if(e.status===401||e.status===403){deny('La sessione non è più attiva. Accedi di nuovo.');return;}
      areaStatus('Operazione non completata. Controlla i dati e riprova.',true);
    } finally { if(form.isConnected)busy(form,false); }
  }
  function renderOwner() {
    const section=$('gestione');section.replaceChildren();section.hidden=!owner();if(!owner())return;
    section.append(node('small','03 / STRUMENTI TITOLARE'),node('h3','Gestione clienti'));
    const f=disclosure(section,'Nuovo profilo');
    const label=input(f,'Nome cliente','text');
    f.append(submit('Crea profilo'));
    f.addEventListener('submit',ev=>{ev.preventDefault();if(!textOk(label.value))return;mutate(f,'/api/admin/clients',{id:crypto.randomUUID(),label:label.value.trim()},'Profilo creato.',loadClients);});
    if (config?.invites===true && selected) {
      const f=disclosure(section,'Prepara invito per il profilo selezionato');
      const email=input(f,'Email cliente','email',{maxLength:254}), name=input(f,'Nome','text');
      f.append(submit('Genera link di invito'));
      f.addEventListener('submit',ev=>{
        ev.preventDefault();const clientId=selected;
        mutate(f,'/api/admin/invites',{clientId,email:email.value.trim(),name:name.value.trim()},'Link creato. Non è stato inviato.',(r)=>{
          if(selected!==clientId||!f.isConnected||typeof r?.token!=='string'||!/^[A-Za-z0-9_-]{16,256}$/.test(r.token))return;
          f.parentElement.querySelector('.invite-result')?.remove();
          const block=node('div',null,'invite-result');
          const panel=node('label','Link personale da copiare');
          const safe=node('input');safe.readOnly=true;
          safe.value=location.origin+portalBase+'/imposta-password/#invito='+encodeURIComponent(r.token);
          safe.addEventListener('focus',()=>safe.select());
          panel.append(safe);block.append(panel,node('p','Condividilo solo con la persona invitata. Il link è utilizzabile una sola volta.','muted'));f.parentElement.append(block);f.reset();
        });
      });
    }
    if (selected) {
      const f=disclosure(section,'Collega un account già attivato');
      const subject=input(f,'ID account','text',{maxLength:100,pattern:'[A-Za-z0-9_\\-]{1,100}'});
      f.append(submit('Collega account'));
      f.addEventListener('submit',ev=>{ev.preventDefault();const clientId=selected;if(!clientId||!idOk(subject.value))return;mutate(f,'/api/admin/memberships',{clientId,subject:subject.value},'Account collegato.',()=>f.reset());});
    }
    const rev=disclosure(section,'Revoca accesso');
    const subj=input(rev,'ID account da disattivare','text',{maxLength:100,pattern:'[A-Za-z0-9_\\-]{1,100}'});
    const confirm=check(rev,'Confermo di voler disattivare questo account',false);confirm.required=true;
    rev.append(submit('Revoca accesso'));
    rev.addEventListener('submit',ev=>{ev.preventDefault();if(!confirm.checked||!idOk(subj.value))return;mutate(rev,'/api/admin/revoke',{subject:subj.value},'Accesso revocato.',()=>rev.reset());});
  }
  async function enter(me, fromLogin) {
    if(!validAccount(me))throw new ApiError(401);
    account=me;tab='delivery';$('area').hidden=false;$('entra').hidden=true;$('set-password').hidden=true;
    $('selettore').hidden=!owner();$('profile').textContent=owner()?'Pannello titolare':(textOk(me.clientLabel)?me.clientLabel:'Il tuo profilo');
    $('role-label').textContent=owner()?'02 / TITOLARE':'02 / SPAZIO DI LAVORO';
    areaStatus('');accessStatus('');
    if(fromLogin)$('profile').focus();
    renderTab();
    if(owner()){await loadClients();}else{await loadResources();}
  }
  $('cliente').addEventListener('change',()=>{
    if(!owner())return;
    selected=clients.some(v=>v.id===$('cliente').value)?$('cliente').value:'';
    $('profile').textContent=clients.find(v=>v.id===selected)?.label||'Pannello titolare';
    areaStatus('');renderOwner();loadResources();
  });
  for (const b of document.querySelectorAll('nav [data-tab]')) b.addEventListener('click',()=> {if(!account)return;tab=b.dataset.tab;renderTab();});
  $('chiudi').addEventListener('click',async()=>{
    if(signingOut)return;signingOut=true;clearPrivate();showLogin('Disconnessione…');
    busy($('login'),true);
    try {await api('/api/auth/sign-out',{body:{}});showLogin('Sei uscito dall’area clienti.');}
    catch {showLogin('Ho chiuso la vista riservata, ma non ho potuto confermare la disconnessione. Chiudi il browser se condividi il dispositivo.',true);}
    finally{busy($('login'),false);signingOut=false;}
  });
  $('login').addEventListener('submit',async(ev)=>{
    ev.preventDefault();const f=ev.currentTarget;if(!config?.enabled||pendingVisit||signingOut)return;
    pendingVisit=true;
    const email=f.elements.email.value.trim(),password=f.elements.password.value;
    busy(f,true);accessStatus('Accesso in corso…');
    try {
      await api('/api/auth/sign-in/email',{body:{email,password}});
      f.reset();const me=await api('/api/me');await enter(me,true);
    } catch(e) {
      clearPrivate();
      if([400,401,403].includes(e.status))showLogin('Non riesco ad accedere. Controlla le credenziali o chiedi a GG Produzioni di verificare il profilo.',true);
      else showLogin('L’accesso non è disponibile al momento. Riprova tra poco.',true);
    } finally{busy(f,false);pendingVisit=false;}
  });
  $('request-reset').addEventListener('submit', async(ev)=>{
    ev.preventDefault();if(!config?.reset)return;
    const f=ev.currentTarget;const email=f.elements.email.value.trim();busy(f,true);
    try {await api('/api/auth/request-password-reset',{body:{email,redirectTo:location.origin+portalBase+'/imposta-password/'}});accessStatus('Se l’indirizzo è associato a un profilo, riceverai le istruzioni.');f.reset();}
    catch{accessStatus('Non riesco a richiedere il recupero al momento.',true);}
    finally{busy(f,false);}
  });
  $('save-password').addEventListener('submit', async(ev)=>{
    ev.preventDefault();
    if ((!inviteToken||config?.invites!==true)&&(!resetToken||config?.reset!==true))return;
    const f=ev.currentTarget,pw=f.elements.password.value;
    if(pw!==f.elements.confirm.value){accessStatus('Le due password non coincidono.',true);return;}
    busy(f,true);
    try{
      if(inviteToken&&config?.invites===true)await api('/api/invites/redeem',{body:{token:inviteToken,password:pw}});
      else await api('/api/auth/reset-password',{body:{token:resetToken,newPassword:pw}});
      resetToken=null;inviteToken=null;f.reset();history.replaceState(null,'','/');showLogin('Password impostata. Ora puoi accedere.');
    }catch{accessStatus('Il link non è utilizzabile o la password non è stata accettata. Richiedi un nuovo link a GG Produzioni.',true);}
    finally{busy(f,false);}
  });
  async function checkSession() {
    if(!account||checking||signingOut)return;checking=true;const who=account;
    try{const me=await api('/api/me');if(account===who&&(!validAccount(me)||me.role!==who.role||me.clientId!==who.clientId))deny('Il profilo è cambiato. Accedi di nuovo.');}
    catch{if(account===who)deny('Non riesco a verificare la sessione. Accedi di nuovo.');}
    finally{checking=false;}
  }
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')checkSession();});
  window.addEventListener('pagehide',clearPrivate);
  window.addEventListener('pageshow',ev=>{if(ev.persisted){clearPrivate();showLogin('Accedi di nuovo per continuare.');}});
  setInterval(checkSession,60000);
  (async()=>{
    try {
      if(!allowedOrigin)throw new ApiError(503);
      config=await api('/api/config');
      if(config?.enabled!==true)throw new ApiError(503);
      if(where) {
        if((inviteToken&&config.invites===true)||(resetToken&&config.reset===true)){$('set-password').hidden=false;accessStatus('');return;}
        showLogin('Link non disponibile. Chiedi un nuovo invito a GG Produzioni.',true);return;
      }
      try {const me=await api('/api/me');await enter(me,false);}
      catch(e){clearPrivate();if(e.status===401)showLogin();else showLogin('Non riesco a verificare l’accesso al momento.',true);}
    }catch{config=null;clearPrivate();showLogin('L’area clienti è in fase di attivazione. L’accesso non è ancora disponibile.',true);}
  })();
})();
