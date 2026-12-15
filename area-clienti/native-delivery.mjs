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
  msg.textContent='Verifica dei profili…';
  try{
   const {clients}=await load('/api/admin/clients');if(gone())return;
   if(!Array.isArray(clients))throw Error();
   const form=make('form'),target=make('select'),resource=make('select'),assign=make('button','Assegna in sola lettura');
   assign.type='submit';assign.disabled=true;target.setAttribute('aria-label','Profilo cliente');resource.setAttribute('aria-label','Elemento del catalogo');
   const ph=(select,text)=>{const p=make('option',text);p.value='';select.replaceChildren(p);};
   ph(target,'Seleziona un cliente');ph(resource,'Seleziona file o cartella');
   for(const c of clients){if(!id(c?.id)||!label(c.label)||!c.active)continue;const a=make('option',c.label);a.value=c.id;target.append(a);}
   const grants=make('div'),catalogMore=button('Altri elementi',()=>void catalog(true).catch(fail));catalogMore.hidden=true;
   const pathLabel=make('p','Cartella NAS','muted');pathLabel.hidden=!browseEnabled;
   const updateCatalog=button('Aggiorna elenco',()=>void catalog().catch(fail));
   const openFolder=button('Apri cartella selezionata',()=>{if(catalogBusy||resource.selectedOptions[0]?.dataset.kind!=='folder')return;folder=resource.value;hasMoreLoaded=false;void catalog().catch(fail);});
   const goBack=button('Cartella precedente',()=>{if(catalogBusy||!folder)return;folder=above??'';hasMoreLoaded=false;void catalog().catch(fail);});
   for(const action of [updateCatalog,openFolder,goBack])action.hidden=!browseEnabled;
   openFolder.disabled=true;goBack.disabled=true;
   form.append(target,pathLabel,resource,catalogMore,updateCatalog,openFolder,goBack,assign);data.append(form,grants);
   let action=false,eligible=false;
   const update=()=>{assign.textContent=eligible?'Assegna in sola lettura':draftsEnabled?'Prepara consegna':'Assegna in sola lettura';assign.disabled=action||(!eligible&&!draftsEnabled)||!id(target.value)||!id(resource.value);openFolder.disabled=catalogBusy||resource.selectedOptions[0]?.dataset.kind!=='folder';goBack.disabled=catalogBusy||!folder;};
   resource.addEventListener('change',update);
   async function catalog(append=false){
    if(catalogBusy)return;
    catalogBusy=true;catalogMore.disabled=true;update();updateCatalog.disabled=true;
    try{
     const q={...(folder&&browseEnabled?{folder}:{}),...(append&&catalogCursor?{after:catalogCursor}:{})};
     const c=await load(browseEnabled?'/api/nas/admin/browse':'/api/nas/admin/catalog',undefined,Object.keys(q).length?q:undefined);if(gone())return;
     if(!list(c)||!c.items.every(item)||browseEnabled&&(!label(c.label)||c.parent!==null&&!id(c.parent)))throw Error();
     const choice=resource.value;
     if(!append)ph(resource,c.items.length?'Seleziona file o cartella':'Questa cartella è vuota');
     for(const r of c.items){const o=make('option',(r.kind==='folder'?'Cartella: ':'File: ')+r.label);o.value=r.id;o.dataset.kind=r.kind;resource.append(o);}
     if(!append&&Array.from(resource.options).some(o=>o.value===choice))resource.value=choice;
     if(browseEnabled){above=c.parent;pathLabel.textContent=folder?'Cartella: '+c.label:c.label;}
     hasMoreLoaded=append;catalogCursor=c.next;catalogMore.hidden=!catalogCursor;
    }finally{catalogBusy=false;catalogMore.disabled=false;updateCatalog.disabled=false;update();}
   }
   async function assignments(append=false){
    const turn=++version,chosen=target.value;selected=chosen;
    if(!append){grants.replaceChildren();eligible=false;ownerCursor=null;update();}
    if(!id(chosen)){msg.textContent='Scegli un cliente per vedere o assegnare le consegne.';return;}
    try{
     const x=await load('/api/nas/admin/assignments',undefined,{clientId:chosen,...(ownerCursor&&append?{after:ownerCursor}:{})});
     if(gone()||version!==turn)return;
     if(!list(x)||typeof x.eligible!=='boolean'||!x.items.every(y=>item(y)&&Object.hasOwn(status,y.status))||draftsEnabled&&(!Array.isArray(x.drafts)||!x.drafts.every(item)))throw Error();
     eligible=x.eligible;ownerCursor=x.next;update();
     msg.textContent=eligible?(x.items.length?'Consegne del cliente.':'Nessuna consegna per questo cliente.'):draftsEnabled?'Puoi preparare le consegne. Il cliente non ha ancora attivato l’accesso.':'Questo profilo non è abilitato all’archivio riservato.';
     const l=make('ul');
     for(const d of x.drafts??[]){
      const row=make('li',d.label+' · Bozza privata');
      if(eligible)row.append(' ',button('Attiva consegna',async()=>{
       if(action||selected!==chosen||!window.confirm('Attivare questa consegna in sola lettura? Il cliente non riceverà notifiche.'))return;
       action=true;target.disabled=true;update();
       try{await load('/api/nas/admin/assign',{clientId:chosen,itemId:d.id});if(!gone())await assignments();}
       catch(e){if(!gone())fail(e);}finally{action=false;target.disabled=false;update();}
      }));
      row.append(' ',button('Rimuovi bozza',async()=>{
       if(action||selected!==chosen)return;action=true;target.disabled=true;update();
       try{await load('/api/nas/admin/draft/remove',{clientId:chosen,itemId:d.id});if(!gone())await assignments();}
       catch(e){if(!gone())fail(e);}finally{action=false;target.disabled=false;update();}
      }));
      l.append(row);
     }
     for(const r of x.items){
      const row=make('li',r.label+' · '+status[r.status]);
      if(r.status!=='revoked'){const revoke=r.status==='active',label=revoke?'Revoca':'Verifica',path=revoke?'revoke':'reconcile';
       row.append(' ',button(label,async ev=>{
        if(action||selected!==chosen)return;
        if(revoke&&!window.confirm('Revocare l’accesso a «'+r.label+'» per questo cliente?'))return;
        action=true;target.disabled=true;ev.currentTarget.disabled=true;update();
        try{await load('/api/nas/admin/'+path,{clientId:chosen,assignmentId:r.id});if(!gone())await assignments();}
        catch(e){if(!gone()){await assignments();fail(e);}}
        finally{action=false;target.disabled=false;update();}
       }));
      }
      l.append(row);
     }
     grants.append(l);
     if(ownerCursor){const more=button('Altre assegnazioni',()=>{more.remove();void assignments(true);});grants.append(more);}
    }catch(e){if(!gone()&&turn===version){eligible=false;update();fail(e);}}
   }
   target.addEventListener('change',()=>void assignments());
   form.addEventListener('submit',async e=>{
    e.preventDefault();const clientId=target.value,itemId=resource.value;if(action||(!eligible&&!draftsEnabled)||!id(clientId)||!id(itemId))return;
    const entry=resource.selectedOptions[0]?.textContent,clientName=target.selectedOptions[0]?.textContent;
    const folderNotice=resource.selectedOptions[0]?.dataset.kind==='folder'?' Il cliente vedrà anche i file che aggiungerai dentro questa cartella.':'';
    if(!entry||!clientName||eligible&&!window.confirm('Assegnare «'+entry+'» in sola lettura a '+clientName+'?'+folderNotice+' Nessuna notifica verrà inviata.'))return;
    action=true;target.disabled=true;update();
    try{await load(eligible?'/api/nas/admin/assign':'/api/nas/admin/draft',{clientId,itemId});if(!gone())await assignments();}
    catch(e){if(!gone()){await assignments();fail(e);}}
    finally{action=false;target.disabled=false;update();}
   });
   await catalog();if(!gone())await assignments();
   if(browseEnabled&&!gone())timer=setInterval(()=>{if(!document.hidden&&!action&&!hasMoreLoaded&&!gone())void catalog().catch(()=>{});},30000);
  }catch(e){if(!gone())fail(e);}
 }
 if(role==='owner')void owner();else if(role==='client')void clientPage();
 return {destroy(){controller.abort();clearInterval(timer);version++;}};
}
