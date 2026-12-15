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
export function mountNativeDelivery({container,role,request,browseEnabled=false,draftsEnabled=false}){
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
   const x=await load('/api/nas/assignments',undefined,after?{after}:undefined);
   if(gone()||turn!==version)return;
   if(!list(x)||!x.items.every(item))throw Error();
   const native=x.items.length?nativeLogin(x.nativeAccess):null;
   if(x.items.length&&!native)throw Error();
   msg.textContent=x.items.length?'Apri prima l’archivio con lo stesso accesso GG. Poi puoi aprire i file direttamente.':'Nessuna consegna disponibile.';
   if(native&&!append)data.append(nav('Apri l’archivio riservato',native));
   if(x.items.length){
    const l=make('ul');for(const row of x.items){const s=make('li',(row.kind==='folder'?'Cartella: ':'File: ')+row.label);
     const d=nativeDownload(row.download,native);if(d)s.append(' ',nav('Apri file',d));
     l.append(s);}data.append(l);
   }
   if(x.next){const more=button('Altre consegne',()=>{more.remove();void clientPage(x.next,true);});data.append(more);}
  }catch(e){if(!gone()&&turn===version)fail(e);}
 }
 async function owner(){
  msg.textContent='Caricamento…';
  let action=false,eligible=false,asset=null,client='',currentFolder=null,trail=[],moreFolder=null,loaded=[];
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
    const b=button(c.label,()=>{if(action)return;client=c.id;eligible=false;allDrafts=[];allGrants=[];drawPeople();drawAction();void customer();});
    b.className='gg-recipient';b.setAttribute('aria-pressed',String(client===c.id));recipients.append(b);
   }
  }
  function drawAction(){
   box.replaceChildren(make('h4',asset?.label||'Scegli un file o una cartella'));
   if(!asset||!client){box.append(make('p',!asset?'Per aprire una cartella, tocca il nome. Per consegnarla intera, tocca Scegli.':'Scegli il cliente qui sotto.','muted'));return;}
   const person=clients.find(c=>c.id===client)?.label;
   box.append(make('p',person||'','muted'));
   const submit=button(eligible?'Assegna in sola lettura':'Prepara consegna',()=>void save(asset,eligible));
   submit.disabled=action||!eligible&&!draftsEnabled;submit.className='gg-submit';
   box.append(submit);
   if(!eligible&&draftsEnabled)box.append(make('p','Resta una bozza privata: il cliente non ha ancora attivato l’accesso.','muted'));
  }
  async function save(entry,publish,remove=false){
   if(!entry||!client||action||gone())return;
   const chosen=client;
   const warning=entry.kind==='folder'?' Vedrà anche i file che aggiungerai al suo interno.':'';
   if(publish&&!window.confirm('Assegnare «'+entry.label+'» al cliente selezionato?'+warning+' Non sarà inviata alcuna notifica.'))return;
   action=true;drawAction();
   try{
    await load(publish?'/api/nas/admin/assign':remove?'/api/nas/admin/draft/remove':'/api/nas/admin/draft',{clientId:chosen,itemId:entry.id});
    if(gone())return;
    msg.textContent=publish?'Consegna assegnata.':remove?'Bozza rimossa.':'Bozza privata salvata.';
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
   const list=make('ul'),total=allDrafts.length+allGrants.length;
   grants.append(make('h4','Consegne del cliente'));
   if(!total){grants.append(make('p','Nessuna consegna preparata.','muted'));return;}
   for(const draft of allDrafts){
    const r=make('li');r.append(make('strong',draft.label),make('span','Bozza privata','gg-badge'));
    const q=make('div',null,'gg-inline');
    if(eligible)q.append(button('Attiva',()=>void save(draft,true)));
    q.append(button('Rimuovi bozza',()=>void save(draft,false,true)));r.append(q);list.append(r);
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
 if(role==='owner')void owner();else if(role==='client')void clientPage();
 return {destroy(){controller.abort();clearInterval(timer);version++;}};
}
