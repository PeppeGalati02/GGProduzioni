const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(x);
const label=x=>typeof x==='string'&&x.length>0&&x.length<=180;
const item=x=>x&&id(x.id)&&label(x.label)&&['file','folder'].includes(x.kind);
const list=x=>x&&Array.isArray(x.items)&&x.items.length<=25&&(x.next===null||id(x.next));
const make=(tag,text,klass)=>{const a=document.createElement(tag);if(text)a.textContent=text;if(klass)a.className=klass;return a;};
const button=(txt,fn)=>{const a=make('button',txt,'ghost');a.type='button';a.addEventListener('click',fn);return a;};
const status={pending:'In verifica',active:'Accesso attivo',needs_review:'Da verificare',revoking:'Revoca da verificare',revoked:'Revocato'};
const nav=(txt,url)=>{const a=make('a',txt);a.href=url.href;a.rel='noopener noreferrer';a.target='_blank';return a;};
function allowedNextcloud(raw){
 if(typeof raw!=='string'||raw.length>2048)return null;
 try{const u=new URL(raw);return u.protocol==='https:'&&/^nx[0-9]+\.your-storageshare\.de$/.test(u.hostname)&&!u.port&&!u.username&&!u.password&&!u.hash?u:null;}catch{return null;}
}
export function nativeLogin(raw){
 const u=allowedNextcloud(raw);if(!u||!/^\/(?:index\.php\/)?apps\/user_oidc\/login\/[1-9][0-9]{0,8}$/.test(u.pathname)||
    u.searchParams.size!==1||u.searchParams.get('redirectUrl')!=='/apps/files/')return null;
 return u;
}
export function nativeFolderLink(raw){
 const u=allowedNextcloud(raw);
 if(!u||u.origin!=='https://nx116794.your-storageshare.de'||u.pathname!=='/apps/user_oidc/login/5'||u.searchParams.size!==1)return null;
 const redirect=u.searchParams.get('redirectUrl');
 if(typeof redirect!=='string'||!redirect.startsWith('/apps/files/files?dir='))return null;
 const inner=new URL(redirect,u.origin),dir=inner.searchParams.get('dir');
 if(inner.origin!==u.origin||inner.pathname!=='/apps/files/files'||inner.searchParams.size!==1||inner.hash||!dir?.startsWith('/'))return null;
 const name=dir.slice(1);
 if(!/^[^.%\\/\u0000-\u001F\u007F][^%\\/\u0000-\u001F\u007F]{0,179}$/.test(name)||
    name.trim()!==name||name.normalize('NFC')!==name||redirect!=='/apps/files/files?dir='+encodeURIComponent(dir))return null;
 return u;
}
export function nativeDownload(raw,login){
 const u=allowedNextcloud(raw);if(!u||!login||u.origin!==login.origin||u.search)return null;
 const seg=u.pathname.split('/');
 if(seg.length!==6||seg.slice(0,4).join('/')!=='/remote.php/dav/files')return null;
 try{
  const actor=decodeURIComponent(seg[4]),name=decodeURIComponent(seg[5]);
  if(!/^[A-Za-z0-9_.@-]{1,128}$/.test(actor)||['.','..'].includes(actor)||!/^[^.%\\/\u0000-\u001F\u007F][^%\\/\u0000-\u001F\u007F]{0,179}$/.test(name)||
    name.trim()!==name||name.normalize('NFC')!==name||encodeURIComponent(actor)!==seg[4]||encodeURIComponent(name)!==seg[5])return null;
  return u;
 }catch{return null;}
}
export function mountNativeDelivery({container,role,request,browseEnabled=false,draftsEnabled=false,onboardingEnabled=false}){
 const controller=new AbortController(),gone=()=>controller.signal.aborted;
 let version=0,selected='',ownerCursor=null,catalogCursor=null,catalogBusy=false,timer=null,folder='',above=null,hasMoreLoaded=false;
 const load=(path,body,query)=>request(path,{body,query,signal:controller.signal});
 const heading=make('h3','Consegne NAS'),msg=make('p','','muted'),data=make('div');
 msg.setAttribute('role','status');
 container.replaceChildren(heading,msg,data);
 function fail(e){msg.textContent=e?.status===409?'Operazione da verificare: aggiorna la lista e usa Verifica. Non serve duplicarla.':e?.status===404?'Il file o il profilo non è più disponibile.':'Il servizio consegne non è disponibile al momento.';}
 async function clientPage(after='',append=false){
  const turn=++version;msg.textContent='Verifica delle consegne…';if(!append)data.replaceChildren();
  try{
   let queued=[];
   if(onboardingEnabled&&!append){
    const pending=await load('/api/nas/onboarding/mine');
    if(gone()||turn!==version)return;
    const queueItems=q=>Array.isArray(q?.items)?q.items.filter(y=>item({id:y.itemId,label:y.label,kind:y.kind})&&['queued','working','check'].includes(y.state)):[];
    queued=queueItems(pending);const raw=nativeLogin(pending.nativeAccess);
    if(queued.length){
     if(!raw||raw.origin!=='https://nx116794.your-storageshare.de'||raw.pathname!=='/apps/user_oidc/login/5')throw Error();
     try{if(queued.some(i=>i.state==='queued'))queued=queueItems(await load('/api/nas/onboarding/activate',{}));}catch{/* keep provisional indication if archive is unavailable */}
     if(gone()||turn!==version)return;
     if(queued.length){
      const section=make('section',null,'gg-browser gg-grants');section.append(make('h4','Consegne ricevute'));
      const rows=make('ul');for(const i of queued)rows.append(make('li',i.label+' · '+(i.state==='check'?'Da verificare':'Disponibile dopo il primo accesso all’archivio')));
      section.append(rows,nav('Accedi una volta all’archivio',raw),button('Aggiorna consegne',()=>void clientPage()));data.append(section);
     }
    }
   }
   const x=await load('/api/nas/assignments',undefined,after?{after}:undefined);
   if(gone()||turn!==version)return;
   if(!list(x)||!x.items.every(item))throw Error();
   const native=x.items.length?nativeLogin(x.nativeAccess):null;
   if(x.items.length&&!native)throw Error();
   msg.textContent=x.items.length?'Apri il file o la cartella che ti è stata consegnata.':queued.length?'Apri l’archivio per accedere alle consegne ricevute.':'Nessuna consegna disponibile.';
   if(x.items.length){
    const l=make('ul');for(const row of x.items){const s=make('li',(row.kind==='folder'?'Cartella: ':'File: ')+row.label);
     const d=nativeDownload(row.download,native);if(d)s.append(' ',nav('Apri file',d));
     if(row.kind==='folder'){
      const open=button('Apri cartella',async()=>{if(open.disabled)return;open.disabled=true;
       try{const r=await load('/api/nas/folder',{assignmentId:row.id});const link=nativeFolderLink(r?.href);
        if(!link)throw Error();if(!gone()&&turn===version)window.location.assign(link.href);
       }catch{if(!gone()&&turn===version)msg.textContent='Questa cartella non è disponibile. Aggiorna le consegne e riprova.';}
       finally{if(!gone())open.disabled=false;}
      });s.append(' ',open);
     }
     l.append(s);}data.append(l);
   }
   if(x.next){const more=button('Altre consegne',()=>{more.remove();void clientPage(x.next,true);});data.append(more);}
  }catch(e){if(!gone()&&turn===version)fail(e);}
 }
 async function owner(){
  msg.textContent='Caricamento…';
  let action=false,eligible=false,registration='',allQueued=[],asset=null,client='',currentFolder=null,trail=[],moreFolder=null,loaded=[];
  let catalogTurn=0,catalogLock=false,customerTurn=0,allDrafts=[],allGrants=[],clients=[];
  const browseSide=make('section',null,'gg-browser'),control=make('aside',null,'gg-delivery-control');
  data.className='gg-delivery-layout';data.replaceChildren(browseSide,control);
  const crumbs=make('div',null,'gg-browse-head'),where=make('h4','NAS GG Produzioni');
  const back=button('← Indietro',()=>{if(!trail.length||catalogLock)return;currentFolder=trail.pop();asset=null;void catalog();drawAction();});
  const refresh=button('↻ Aggiorna',()=>void catalog());
  const files=make('ul',null,'gg-assets'),more=button('Mostra altri',()=>void catalog(true));more.hidden=true;
  const empty=make('p','Caricamento cartella…','muted');empty.setAttribute('role','status');
  crumbs.append(where,back,refresh);browseSide.append(crumbs,files,empty,more);
  const box=make('div',null,'gg-send-box'),recipients=make('div',null,'gg-recipients'),grants=make('div',null,'gg-grants');
  control.append(make('p','CONSEGNA','gg-kicker'),box,make('h4','A chi?'),recipients,grants);
  function openFolder(row){
   if(!browseEnabled||catalogLock)return;trail.push(currentFolder);currentFolder=row;asset=null;drawAction();void catalog();
  }
  function drawFiles(){
   files.replaceChildren();
   for(const row of loaded){
    const li=make('li',null,'gg-asset'+(asset?.id===row.id?' gg-asset-selected':''));
    const folder=row.kind==='folder';
    const primary=button(row.label,()=>{if(folder&&browseEnabled){openFolder(row);return;}asset=asset?.id===row.id?null:row;drawFiles();drawAction();});
    primary.className='gg-asset-name';primary.prepend(make('span',folder?'▰':'▸','gg-file-icon'));
    primary.setAttribute('aria-label',(folder&&browseEnabled?'Apri ':'Seleziona ')+row.label);
    li.append(primary);
    const choose=button(asset?.id===row.id?'Scelto':'Scegli',()=>{asset=asset?.id===row.id?null:row;drawFiles();drawAction();});
    choose.className='gg-asset-pick';choose.setAttribute('aria-label','Scegli '+row.label);choose.setAttribute('aria-pressed',String(asset?.id===row.id));
    li.append(choose);files.append(li);
   }
  }
  async function catalog(append=false){
   if(catalogLock||gone())return;
   const now=++catalogTurn;catalogLock=true;refresh.disabled=true;back.disabled=true;more.disabled=true;
   if(!append){empty.textContent='Aggiornamento…';empty.hidden=false;}
   try{
    const q={...(currentFolder&&browseEnabled?{folder:currentFolder.id}:{}),...(append&&moreFolder?{after:moreFolder}:{})};
    const c=await load(browseEnabled?'/api/nas/admin/browse':'/api/nas/admin/catalog',undefined,Object.keys(q).length?q:undefined);
    if(now!==catalogTurn||gone())return;
    if(!list(c)||!c.items.every(item)||browseEnabled&&(!label(c.label)||c.parent!==null&&!id(c.parent)))throw Error();
    loaded=append?[...loaded,...c.items]:c.items;
    if(asset&&!loaded.some(x=>x.id===asset.id))asset=null;
    moreFolder=c.next;more.hidden=!moreFolder;
    where.textContent=browseEnabled?c.label:'Catalogo NAS';
    empty.textContent=loaded.length?'':'Questa cartella è vuota.';
    empty.hidden=!!loaded.length;
    drawFiles();drawAction();
   }catch(e){if(!gone()){if(!append){loaded=[];asset=null;drawFiles();drawAction();}empty.hidden=false;empty.textContent='Impossibile leggere questa cartella. Usa Indietro o Aggiorna.';}}
   finally{catalogLock=false;refresh.disabled=false;back.disabled=!trail.length;more.disabled=false;}
  }
  function drawPeople(){
   recipients.replaceChildren();
   for(const c of clients){
    const b=button(c.label,()=>{if(action)return;client=c.id;eligible=false;registration='';allQueued=[];allDrafts=[];allGrants=[];drawPeople();drawAction();void customer();});
    b.className='gg-recipient';b.setAttribute('aria-pressed',String(client===c.id));recipients.append(b);
   }
  }
  function drawAction(){
   box.replaceChildren(make('h4',asset?.label||'Scegli un file o una cartella'));
   if(!asset||!client){box.append(make('p',!asset?'Per aprire una cartella, tocca il nome. Per consegnarla intera, tocca Scegli.':'Scegli il cliente qui sotto.','muted'));return;}
   const person=clients.find(c=>c.id===client)?.label;
   box.append(make('p',person||'','muted'));
   const canSend=eligible||onboardingEnabled&&['linked','ready','pending_archive'].includes(registration);
   const submit=button(canSend?'Consegna':'Prepara consegna',()=>void save(asset,canSend));
   submit.disabled=action||!canSend&&!draftsEnabled||onboardingEnabled&&!registration;submit.className='gg-submit';
   box.append(submit);
   if(!canSend&&draftsEnabled)box.append(make('p','Resta una bozza privata: il cliente non ha ancora attivato l’accesso.','muted'));
  }
  async function save(entry,publish,remove=false){
   if(!entry||!client||action||gone())return;
   const chosen=client;
   const warning=entry.kind==='folder'?' Vedrà anche i file che aggiungerai al suo interno.':'';
   if(publish&&!window.confirm('Assegnare «'+entry.label+'» al cliente selezionato?'+warning+' Non sarà inviata alcuna notifica.'))return;
   action=true;drawAction();
   try{
    const queued=publish&&onboardingEnabled&&!eligible;
    const result=await load(queued?'/api/nas/onboarding/publish':publish?'/api/nas/admin/assign':remove?'/api/nas/admin/draft/remove':'/api/nas/admin/draft',{clientId:chosen,itemId:entry.id});
    if(queued&&result?.state!=='queued')throw Error();
    if(queued&&allDrafts.some(d=>d.id===entry.id))await load('/api/nas/admin/draft/remove',{clientId:chosen,itemId:entry.id}).catch(()=>{});
    if(gone())return;
    msg.textContent=queued?'Consegna pubblicata nel profilo. Il cliente apre l’archivio per scaricarla.':publish?'Consegna assegnata.':remove?'Bozza rimossa.':'Bozza privata salvata.';
    await customer();
   }catch(e){if(!gone())fail(e);}finally{action=false;drawAction();}
  }
  async function manage(row,verb){
   if(action||!client)return;
   if(verb==='revoke'&&!window.confirm('Revocare l’accesso a «'+row.label+'»?'))return;
   action=true;drawAction();
   try{await load('/api/nas/admin/'+verb,{clientId:client,assignmentId:row.id});if(!gone())await customer();}
   catch(e){if(!gone())fail(e);}finally{action=false;drawAction();}
  }
  function drawGrants(){
   grants.replaceChildren();
   if(!client)return;
   const list=make('ul'),total=allDrafts.length+allGrants.length+allQueued.length;
   grants.append(make('h4','Consegne del cliente'));
   if(!total){grants.append(make('p','Nessuna consegna preparata.','muted'));return;}
   for(const draft of allDrafts.filter(d=>!allQueued.some(q=>q.itemId===d.id))){
    const r=make('li');r.append(make('strong',draft.label),make('span','Bozza privata','gg-badge'));
    const q=make('div',null,'gg-inline');
    if(eligible||onboardingEnabled&&['linked','ready','pending_archive'].includes(registration))q.append(button('Consegna',()=>void save(draft,true)));
    q.append(button('Rimuovi bozza',()=>void save(draft,false,true)));r.append(q);list.append(r);
   }
   for(const row of allQueued){
    const r=make('li');r.append(make('strong',row.label),make('span',row.state==='check'?'Da verificare':'Pubblicata nel profilo','gg-badge'));
    if(row.state==='queued')r.append(button('Annulla consegna',async()=>{if(action||!confirm('Annullare questa consegna prima che venga aperta?'))return;action=true;try{await load('/api/nas/onboarding/cancel',{clientId:client,itemId:row.itemId});await customer();}catch(e){if(!gone())fail(e);}finally{action=false;drawAction();}}));list.append(r);
   }
   for(const row of allGrants){
    const r=make('li');r.append(make('strong',row.label),make('span',status[row.status],'gg-badge'));
    if(row.status!=='revoked')r.append(button(row.status==='active'?'Revoca':'Verifica',()=>void manage(row,row.status==='active'?'revoke':'reconcile')));
    list.append(r);
   }
   grants.append(list);
   if(ownerCursor)grants.append(button('Altre consegne',()=>void customer(true)));
  }
  async function customer(append=false){
   const now=++customerTurn,chosen=client;
   if(!chosen||gone())return;
   if(!append)ownerCursor=null;
   try{
    const x=await load('/api/nas/admin/assignments',undefined,{clientId:chosen,...(ownerCursor&&append?{after:ownerCursor}:{})});
    if(gone()||now!==customerTurn)return;
    if(!list(x)||typeof x.eligible!=='boolean'||!x.items.every(y=>item(y)&&Object.hasOwn(status,y.status))||draftsEnabled&&(!Array.isArray(x.drafts)||!x.drafts.every(item)))throw Error();
    eligible=x.eligible;ownerCursor=x.next;
    if(onboardingEnabled&&!append){
     const visible=await load('/api/nas/onboarding',undefined,{clientId:chosen});if(gone()||now!==customerTurn)return;
     registration=visible.state;
     allQueued=(visible.items??[]).filter(row=>item({id:row.itemId,kind:row.kind,label:row.label})&&['queued','working','check'].includes(row.state));
    }
    allGrants=append?[...allGrants,...x.items]:x.items;allDrafts=x.drafts??[];
    drawAction();drawGrants();
   }catch(e){if(!gone()&&now===customerTurn)fail(e);}
  }
  drawAction();drawGrants();back.disabled=true;
  try{
   const r=await load('/api/admin/clients');if(gone())return;
   if(!Array.isArray(r.clients))throw Error();
   clients=r.clients.filter(c=>c.active&&id(c?.id)&&label(c?.label));
   drawPeople();await catalog();if(!gone())msg.textContent='';
   if(browseEnabled&&!gone())timer=setInterval(()=>{if(!document.hidden&&!action&&!asset&&!gone())void catalog();},30000);
  }catch(e){if(!gone())fail(e);}
 }
 if(role==='owner')void owner();else if(role==='client'){
  void clientPage();
  if(onboardingEnabled)document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!gone())void clientPage();},{signal:controller.signal});
 }
 return {destroy(){controller.abort();clearInterval(timer);version++;}};
}

