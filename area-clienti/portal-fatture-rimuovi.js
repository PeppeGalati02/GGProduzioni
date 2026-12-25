import {mountDriveVideoReviews} from './drive-video-reviews.mjs?v=consegne1';
import {renderQuoteSignatures} from './quote-signature-panel.mjs?v=1';
import {mountReviews} from './reviews-panel.mjs?v=4';
import {mountDocumentWorkflow} from './document-workflow-bonifico.mjs?v=fatture-pdf-originale-20261217';
import {mountDocuments} from './documents-fatture-rimuovi.mjs';
import {mountNativeDelivery} from './native-delivery.mjs?v=gg-studio-3';
import {mountNasPicker} from './nas-picker-client.mjs';

const origin='https://ggproduzioni.it';
const auth='https://accesso.ggproduzioni.it';
const gateway='https://consegne.ggproduzioni.it';
const base='/area-clienti/';
const invitePage=base+'imposta-password/';
const $=id=>document.getElementById(id);
const el=(tag,text,klass)=>{const a=document.createElement(tag);if(text)a.textContent=text;if(klass)a.className=klass;return a;};
const goodId=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(x);
const canUse=location.origin===origin&&location.pathname.startsWith(base);
const passwordPage=location.pathname===invitePage||location.pathname===invitePage.slice(0,-1);
const url=new URL(location.href);
const one=(source,key,re)=>{const v=source.get(key);return v&&re.test(v)?v:null;};
let invite=passwordPage?one(new URLSearchParams(url.hash.slice(1)),'invito',/^[a-f0-9]{64}$/):null;
let reset=passwordPage?one(url.searchParams,'token',/^[A-Za-z0-9._~-]{16,512}$/):null;
if(passwordPage&&(url.hash||url.search))history.replaceState(null,'',location.pathname);
let caps,account,tab='summary',moduleMount,depth=0,controller,pending=false,liveCheck=false;
const descriptions={
 revision:['Revisioni','Le revisioni non sono ancora collegate a quest’area.'],
 quote:['Preventivi','L’archivio dei preventivi non è ancora collegato a quest’area.'],
 invoice:['Fatture','L’archivio delle fatture non è ancora collegato a quest’area.']
};
class ApiError extends Error{constructor(status){super('Servizio non disponibile');this.status=status;}}
const allowed=new Map([[auth,new Set(['/api/config','/api/me','/api/auth/sign-in/email','/api/auth/sign-out','/api/admin/clients','/api/admin/clients/remove','/api/admin/invites','/api/auth/request-password-reset','/api/auth/reset-password','/api/invites/redeem','/api/gateway/assertion','/api/drive/owner/status','/api/drive/owner/start','/api/drive/owner/catalog-start','/api/drive/owner/catalog-status','/api/drive/owner/catalog-disconnect','/api/drive/owner/delivery-start','/api/drive/owner/delivery-status','/api/document-workflow','/api/document-workflow/attachments','/api/document-workflow/create','/api/document-workflow/update','/api/document-workflow/attach','/api/document-workflow/discard','/api/nas/assignments','/api/nas/admin/catalog','/api/nas/admin/browse','/api/nas/admin/draft','/api/nas/admin/draft/remove','/api/nas/admin/assignments','/api/nas/admin/assign','/api/nas/admin/revoke','/api/nas/admin/reconcile'])],[gateway,new Set(['/api/session','/api/session/challenge','/api/session/exchange','/api/session/logout'])]]);
async function call(host,path,{body,signal,query}={}){
 const reviewRoute=host===auth&&/^\/api\/reviews(?:\/(?:create|feedback|approve|final|preview-download|revoke|preparation|[A-Za-z0-9_-]{1,100}\/feedback))?$/.test(path);
 const driveReviewRoute=host===auth&&/^\/api\/reviews-drive(?:\/(?:browse|inspect|assign|play|note|notes|note-status|note-reply|final|download|withdraw))?$/.test(path);
 if(!canUse||(!allowed.get(host)?.has(path)&&!reviewRoute&&!driveReviewRoute))throw new ApiError(503);
 const target=new URL(path,host);
 if(query!==undefined){
  const fields={'/api/document-workflow':['category','clientId'],'/api/document-workflow/attachments':['category','clientId'],'/api/nas/assignments':['after'],'/api/nas/admin/catalog':['after'],'/api/nas/admin/browse':['after','folder'],'/api/nas/admin/assignments':['clientId','after'],'/api/nas/onboarding':['clientId']}[path];
  if(!fields||body!==undefined||Object.entries(query).some(([k,v])=>!fields.includes(k)||!goodId(v)))throw new ApiError(400);
  target.search=new URLSearchParams(query).toString();
 }
 const r=await fetch(target,{credentials:'include',mode:'cors',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal,
   ...(body===undefined?{}:{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)})});
 if(!r.ok){const e=new ApiError(r.status);if(driveReviewRoute&&r.headers.get('content-type')?.includes('application/json'))try{e.reason=(await r.json()).reason;}catch{}throw e;}
 if(r.status===204)return null;
 if(!r.headers.get('content-type')?.toLowerCase().startsWith('application/json'))throw new ApiError(503);
 return r.json();
}
const send=(path,body)=>call(auth,path,{body});
const validMe=x=>x&&(x.role==='owner'&&x.clientId===null||x.role==='client'&&goodId(x.clientId));
const status=(id,msg,error=false)=>{$(id).textContent=msg;$(id).classList.toggle('error',error);};
function login(msg='',error=false){
 $('entra').hidden=caps?.enabled!==true;$('set-password').hidden=true;$('recovery').hidden=caps?.reset!==true;
 status('access-status',msg,error);
}
function clear(){
 depth++;controller?.abort();controller=null;moduleMount?.destroy();moduleMount=null;
 document.body.classList.remove('gg-signed-in');delete document.body.dataset.portalRole;delete document.body.dataset.portalTab;account=null;tab='summary';generalClient='';finalClient='';$('portal-private-return').hidden=true;$('area').hidden=true;closeAdminPanels();$('strumenti').hidden=true;$('gestione').replaceChildren();$('drive-impostazioni').replaceChildren();$('dettaglio').replaceChildren();
 $('login').reset();$('request-reset').reset();$('save-password').reset();
}
function disable(form,flag){for(const x of form.elements)x.disabled=flag;form.setAttribute('aria-busy',String(flag));}
async function withForm(f,work){
 if(pending)return;pending=true;disable(f,true);
 try{await work();}finally{pending=false;disable(f,false);}
}
async function exchange(signal){
 const {nonce}=await call(gateway,'/api/session/challenge',{body:{},signal});
 if(typeof nonce!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(nonce))throw new ApiError(503);
 const {assertion}=await call(auth,'/api/gateway/assertion',{body:{nonce},signal});
 if(typeof assertion!=='string'||assertion.length>2400||!/^[A-Za-z0-9_.-]+$/.test(assertion))throw new ApiError(503);
 const x=await call(gateway,'/api/session/exchange',{body:{assertion},signal});
 if(x?.ok!==true)throw new ApiError(503);
}

allowed.get(auth).add('/api/drive/documents/list');
allowed.get(auth).add('/api/document-workflow/offer');
for(const p of ['/api/nas/folder','/api/nas/onboarding','/api/nas/onboarding/publish','/api/nas/onboarding/cancel','/api/nas/onboarding/mine','/api/nas/onboarding/activate'])allowed.get(auth).add(p);
const clientIcons={
 finished:'M4 5h16v13H4zM12 7v7m-3-3 3 3 3-3m-7 5h8',
 summary:'M4 4h7v7H4zm9 0h7v7h-7zM4 13h7v7H4zm9 0h7v7h-7z',
 delivery:'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z',
 revision:'M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Zm6 4 5 3-5 3Z',
 quote:'M6 3h8l4 4v13a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Zm7 0v5h5m-9 7 2 2 4-4',
 invoice:'M6 3h12v18l-3-2-3 2-3-2-3 2Zm3 5h6m-6 4h6m-6 4h3'
};
function overviewIcon(kind){
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');
 for(const [k,v] of Object.entries({viewBox:'0 0 24 24',width:'24',height:'24',fill:'none',stroke:'currentColor','stroke-width':'1.55','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true',focusable:'false'}))svg.setAttribute(k,v);
 path.setAttribute('d',clientIcons[kind==='general'?'quote':kind]);svg.append(path);return svg;
}
function clientOverview(container,signal){
 const grid=el('div',null,'gg-client-overview');
 const docs=category=>caps?.drivePicker?call(auth,'/api/drive/documents/list',{body:{category},signal}):null;
 const owner=account?.role==='owner';
 const cards=[
  ['delivery','File originali','File e cartelle NAS',()=>caps?.nas?call(auth,'/api/nas/assignments',{signal}):null,'Nessuna consegna','consegna','consegne'],
  ['finished','Consegne finali','Video e file pronti',()=>caps?.driveDeliveries?deliveryRequest('list',{},signal):null,'Nessuna consegna','consegna','consegne'],
  ['revision','Revisioni video','Versioni e richieste di modifica',()=>caps?.reviewsDrive?call(auth,'/api/reviews-drive',{signal}):caps?.reviews?call(auth,'/api/reviews',{signal}):null,'Nessun video','video','video'],
  ['general','Documenti','Generali, preventivi e fatture',async()=>{
   const all=await Promise.allSettled([caps?.generalDocuments?generalRequest('list',{},signal):null,docs('quote'),docs('invoice')]);
   const loaded=all.filter(x=>x.status==='fulfilled'&&Array.isArray(x.value?.items));
   if(!loaded.length)return null;return {items:loaded.flatMap(x=>x.value.items),next:loaded.length<all.length||loaded.some(x=>x.value.next)};
  },'Nessun documento','documento','documenti']
 ];
 container.append(el('p',owner?'GESTIONE CLIENTI':'IL TUO PROGETTO','portal-eyebrow'),el('h3',owner?'Tutto sotto controllo.':'Tutto a portata di mano.'),el('p',owner?'Scegli una sezione per organizzare i lavori, le consegne e i documenti dei clienti.':'Scarica i file, controlla le revisioni e consulta i documenti del tuo progetto.','portal-lead'),grid);
 for(const [id,title,copy,load,zero,one,many] of cards){
  const card=el('article',null,'gg-overview-card gg-overview-'+id),head=el('span',null,'gg-overview-top'),symbol=el('span',null,'gg-overview-icon'),count=el('span','Caricamento…','gg-client-count'),b=el('button',null,'gg-overview-link');
  symbol.append(overviewIcon(id));const arrow=el('span','→','gg-overview-arrow');arrow.setAttribute('aria-hidden','true');head.append(symbol,arrow);
  count.setAttribute('role','status');b.type='button';
  b.onclick=()=>{if(!account)return;tab=id;void render();$('dettaglio').focus({preventScroll:true});};
  b.append(head,el('strong',title),el('span',copy,'gg-overview-copy'),count);card.append(b);grid.append(card);
  if(owner){count.textContent='Apri sezione';continue;}
  void Promise.resolve().then(load).then(r=>{
   if(signal.aborted||!card.isConnected)return;if(!Array.isArray(r?.items)){count.textContent='Non disponibile';return;}
   const n=r.items.length,open=id==='revision'?r.items.filter(x=>x?.state==='review'&&x?.isLatest!==false).length:0,more=r.next||['quote','invoice','revision'].includes(id)&&n===200;
   card.classList.toggle('has-review',open>0);count.textContent=open?open+' da rivedere':n===0?(more?'Dati parziali':zero):(more?'Almeno ':'')+n+' '+(n===1?one:many);
  }).catch(()=>{if(!signal.aborted&&card.isConnected)count.textContent='Riprova più tardi';});
 }
}
let generalClient='';
function appendDocumentTabs(container){
 const n=el('nav',null,'gg-document-tabs');n.setAttribute('aria-label','Sezioni documenti');
 for(const [key,title] of [['general','Generali'],['quote','Preventivi'],['invoice','Fatture']]){
  const b=el('button',title);b.type='button';b.setAttribute('aria-pressed',String(tab===key));b.setAttribute('aria-controls','dettaglio');
  b.onclick=()=>{if(account&&tab!==key){tab=key;void render();}};n.append(b);
 }
 container.append(n);
}
async function generalRequest(action,body,signal){
 if(!canUse||!['list','browse','add','publish','hide','download'].includes(action))throw new ApiError(403);
 const r=await fetch(auth+'/api/general-documents/'+action,{method:'POST',credentials:'include',mode:'cors',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',headers:{'content-type':'application/json'},body:JSON.stringify(body),signal});
 if(!r.ok){const e=new ApiError(r.status);try{const d=await r.json();if(typeof d.error==='string'&&d.error.length<220)e.message=d.error;}catch{}throw e;}
 return action==='download'?r.blob():r.json();
}
async function renderGeneralDocuments(container,signal){
 const me=account;if(!me)return;const owner=me.role==='owner';
 container.append(el('h3','Documenti generali'));
 if(caps?.generalDocuments!==true){container.append(el('p','Documenti generali non disponibili al momento.','muted'));return;}
 const feedback=el('p',null,'muted'),list=el('div',null,'gg-doc-tool');feedback.setAttribute('role','status');
 const tired=()=>signal.aborted||account!==me;
 const msg=(v,err=false)=>{feedback.textContent=v;feedback.classList.toggle('error',err);};
 let select=null,serial=0;
 if(owner){
  const row=el('label','Cliente ');select=el('select');row.append(select);container.append(row);
  const empty=el('option','Seleziona un cliente');empty.value='';select.append(empty);
  try{const x=await call(auth,'/api/admin/clients',{signal});if(tired())return;
   for(const c of x.clients||[]){if(!c.active||!goodId(c.id)||typeof c.label!=='string')continue;const o=el('option',c.label);o.value=c.id;select.append(o);}
   select.value=Array.from(select.options).some(o=>o.value===generalClient)?generalClient:'';
  }catch{if(!tired())container.append(el('p','Non riesco a caricare i clienti.','error'));return;}
  const explorer=el('section',null,'gg-browser'),bar=el('div',null,'gg-top-actions'),rows=el('div',null,'gg-doc-tool');
  const crumb=el('p','Il mio Drive','muted');let stack=[],next=null,needle='',revision=0,opened=false,saving=false;
  const btn=(label,fn)=>{const e=el('button',label,'ghost');e.type='button';e.onclick=fn;return e;};
  const browseToggle=btn('Scegli da Google Drive',()=>{opened=!opened;explorer.hidden=!opened;browseToggle.textContent=opened?'Chiudi Google Drive':'Scegli da Google Drive';if(opened)void browse();});
  browseToggle.hidden=!select.value;explorer.hidden=true;
  const findForm=el('form'),search=el('input');search.type='search';search.placeholder='Cerca un documento per nome';search.setAttribute('aria-label','Cerca in Google Drive');search.maxLength=120;
  const submit=el('button','Cerca');submit.type='submit';findForm.append(search,submit);
  findForm.onsubmit=e=>{e.preventDefault();needle=search.value.trim();stack=[];void browse();};
  const back=btn('‹ Indietro',()=>{if(needle){needle='';search.value='';stack=[];}else stack.pop();void browse();});
  const more=btn('Carica altri risultati',()=>void browse(true));more.hidden=true;
  bar.append(back);explorer.append(findForm,crumb,bar,rows,more);container.append(browseToggle,explorer);
  select.onchange=()=>{generalClient=select.value;opened=false;explorer.hidden=true;stack=[];needle='';search.value='';++revision;browseToggle.textContent='Scegli da Google Drive';browseToggle.hidden=!generalClient;msg('');void refresh();};
  async function browse(append=false){
   const rev=++revision;if(!opened||tired())return;
   const folder=stack.at(-1),after=append?next:null;
   if(!append){next=null;rows.replaceChildren(el('p','Caricamento…','muted'));}more.hidden=true;
   back.hidden=!folder&&!needle;crumb.textContent=needle?'Risultati: '+needle:folder?stack.map(x=>x.name).join(' / '):'Il mio Drive';
   try{
    const x=await generalRequest('browse',{...(folder?{folder:folder.id}:{}),...(after?{after}:{}),...(needle?{search:needle}:{})},signal);
    if(tired()||rev!==revision)return;
    if(!append)rows.replaceChildren();
    next=x.next;more.hidden=!next;
    if(!x.items?.length&&!append)rows.append(el('p','Nessun documento o cartella.','muted'));
    for(const f of x.items||[]){
     if(!goodId(f.id)||typeof f.name!=='string')continue;
     if(f.kind==='folder'){rows.append(btn('Apri cartella: '+f.name,()=>{needle='';search.value='';stack.push(f);void browse();}));continue;}
     if(f.kind!=='file')continue;
     const operation=crypto.randomUUID();
     const choice=btn('Aggiungi: '+f.name+(f.native?' (PDF)':''),async()=>{
      const clientId=select.value;if(saving||!goodId(clientId))return;
      saving=true;choice.disabled=true;select.disabled=true;
      try{
       msg('Aggiungo il documento da Drive…');
       await generalRequest('add',{clientId,operation,fileId:f.id},signal);
       if(tired())return;
       opened=false;explorer.hidden=true;browseToggle.textContent='Scegli da Google Drive';
       msg('Bozza aggiunta. Il cliente non la vede ancora.');await refresh();
      }catch(e){if(!tired())msg(e.message||'Il documento non è stato aggiunto.',true);}
      finally{saving=false;choice.disabled=false;select.disabled=false;}
     });rows.append(choice);
    }
   }catch(e){if(!tired()&&rev===revision)rows.replaceChildren(el('p',e.message||'Non riesco a sfogliare Drive.','error'));}
  }
 }
 container.append(feedback,list);
 const payload=()=>owner?{clientId:select.value}:{};
 async function refresh(){
  const rev=++serial,context=payload();
  if(owner&&!context.clientId){list.replaceChildren(el('p','Scegli un cliente per vedere o aggiungere i suoi documenti.','muted'));return;}
  list.replaceChildren(el('p','Caricamento…','muted'));
  try{
   const r=await generalRequest('list',context,signal);if(tired()||rev!==serial)return;
   list.replaceChildren();if(!Array.isArray(r.items)||!r.items.length){list.append(el('p',owner?'Nessun documento per questo cliente.':'Non ci sono ancora documenti condivisi.','muted'));return;}
   for(const item of r.items){
    if(!goodId(item.id)||typeof item.name!=='string')continue;
    const entry=el('article',null,'card gg-doc-tool'),buttons=el('div',null,'gg-top-actions'),desc=el('p',item.name);
    entry.append(desc);
    if(owner)entry.append(el('small',{draft:'Bozza',visible:'Condiviso',hidden:'Non visibile'}[item.state]||'','muted'));
    const action=(title,run)=>{const b=el('button',title,'ghost');b.type='button';b.onclick=async()=>{b.disabled=true;try{await run();}catch(e){if(!tired())msg(e.message||'Operazione non riuscita.',true);}finally{b.disabled=false;}};buttons.append(b);};
    action('Scarica',async()=>{const blob=await generalRequest('download',{...context,id:item.id},signal);if(tired()||rev!==serial)return;
     const link=el('a'),object=URL.createObjectURL(blob);link.href=object;link.download=item.name;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(object),30000);});
    if(owner)action(item.state==='visible'?'Revoca condivisione':'Condividi col cliente',async()=>{
     const hide=item.state==='visible',target=select.selectedOptions[0]?.textContent;
     if(!window.confirm((hide?'Togliere l’accesso a ':'Condividere con ')+target+'?\n\n'+item.name))return;
     await generalRequest(hide?'hide':'publish',{...context,id:item.id},signal);if(tired())return;
     msg(hide?'Condivisione revocata. Il file resta su Drive.':'Documento visibile nella sezione Documenti del cliente.');await refresh();
    });
    entry.append(buttons);list.append(entry);
   }
  }catch(e){if(!tired()&&rev===serial)list.replaceChildren(el('p','Non riesco a leggere i documenti.','error'));}
 }
 await refresh();
}


let finalClient='';
async function deliveryRequest(action,body,signal){
 if(!canUse||!['list','inspect','add','open','revoke'].includes(action))throw Error('Servizio non disponibile');
 const r=await fetch(auth+'/api/drive-deliveries/'+action,{method:'POST',credentials:'include',mode:'cors',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',headers:{'content-type':'application/json'},body:JSON.stringify(body),signal});
 const result=await r.json();if(!r.ok){const e=new ApiError(r.status);e.reason=result.reason;throw e;}return result;
}
async function renderFinalDeliveries(container,signal){
 const me=account;if(!me)return;const owner=me.role==='owner',gone=()=>signal.aborted||account!==me;
 container.append(el('h3','Consegne'),el('p',owner?'Consegna un file o una cartella di Google Drive, oppure sposta qui un video finale da Revisioni video.':'Qui trovi i file e le cartelle finali che GG Produzioni ti ha consegnato.','muted'));
 if(caps?.driveDeliveries!==true){container.append(el('p','Consegne Drive non disponibili al momento.','muted'));return;}
 const feedback=el('p',null,'muted'),list=el('div',null,'gg-doc-tool');feedback.setAttribute('role','status');
 const messages={'needs-authorization':'La cartella è privata. Premi «Autorizza elemento» per dare al portale accesso soltanto a questo elemento.','public-link':'Su Drive è attivo «Chiunque abbia il link»: scegli un elemento privato oppure disattiva il link su Drive.','drive-denied':'Autorizza il file o la cartella selezionata in Google Drive.','external-permissions':'Non posso verificare i permessi di questo elemento. Per le cartelle sono ammessi account e gruppi specifici, non i link pubblici.','not-deliverable':'Scegli un file scaricabile o una cartella privata di cui sei proprietario.','client-account':'Il cliente deve prima attivare il suo profilo con un indirizzo verificato.','link-drive':'Collega Google Drive dal pannello del titolare.','already-assigned':'Questo elemento è già in una consegna o revisione attiva.','drive-check':'Google Drive non ha confermato i permessi. Controlla prima di riprovare.'};
 const msg=(t,bad=false)=>{feedback.textContent=t;feedback.classList.toggle('error',bad);};
 const error=e=>messages[e?.reason]||'Operazione non riuscita. Riprova tra poco.';
 let clients=new Map(),select;
 const button=(label,fn)=>{const b=el('button',label,'ghost');b.type='button';b.onclick=fn;return b;};
 if(owner){
  const area=el('div',null,'gg-browser'),bar=el('div',null,'gg-top-actions'),rows=el('div',null,'gg-doc-tool');container.append(area);
  const title=el('input');title.type='text';title.maxLength=140;title.placeholder='Titolo della consegna';title.setAttribute('aria-label','Titolo della consegna');
  const label=el('label','Cliente ');select=el('select');const empty=el('option','Seleziona un cliente');empty.value='';select.append(empty);label.append(select);
  const picked=el('p','Nessun elemento selezionato.','muted'),crumb=el('p','Il mio Drive','muted');
  let chosen=null,need=null,folder=[],page=null,turn=0,frame=null,busy=false;
  const deliver=button('Consegna al cliente',async()=>{
   if(!chosen||!select.value||!title.value.trim()||busy)return;
   const clientId=select.value, item=chosen, label=clients.get(clientId);
   if(!window.confirm('Consegnare a '+label+'?\n\n'+item.name+(item.kind==='folder'?'\n\nIl cliente vedrà il contenuto della cartella, anche i file che aggiungerai in futuro.'+(item.alreadyShared?' Gli accessi già dati ai colleghi restano invariati.':''):'')))return;
   busy=true;update();select.disabled=true;
   try{await deliveryRequest('add',{clientId,fileId:item.id,title:title.value.trim(),confirm:true},signal);if(gone())return;chosen=null;need=null;title.value='';msg('Consegna visibile al cliente.');await refresh();}
   catch(e){if(!gone())msg(error(e),true);}finally{busy=false;select.disabled=false;update();}
  });
  const choose=button('Aggiungi da Google Drive',()=>picker());
  const authorize=button('Autorizza elemento',()=>{if(need)picker(need);});authorize.hidden=true;
  const close=button('Chiudi selettore',()=>{frame?.remove();frame=null;close.hidden=true;});close.hidden=true;
  const pickSpace=el('div',null,'gg-drive-picker-wrap');
  const more=button('Altri elementi',()=>void browse(true));more.hidden=true;
  const back=button('‹ Indietro',()=>{if(folder.length){folder.pop();void browse();}});
  const here=button('Seleziona questa cartella',()=>{if(folder.length)void inspect(folder.at(-1));});
  function update(){deliver.disabled=!chosen||!select.value||!title.value.trim()||busy;authorize.hidden=!need;picked.textContent=chosen?(chosen.kind==='folder'?'Cartella: ':'File: ')+chosen.name:'Nessun elemento selezionato.';}
  select.onchange=()=>{finalClient=select.value;update();void refresh();};title.oninput=update;
  async function inspect(item){
   chosen=null;need=null;update();msg('Verifico i permessi su Drive…');
   try{const r=await deliveryRequest('inspect',{fileId:item.id},signal);if(gone())return;chosen=r.item;title.value=chosen.name.slice(0,140);msg(chosen.alreadyShared?'Cartella pronta da consegnare. Gli accessi dei colleghi restano invariati.':'Elemento pronto da consegnare.');}
   catch(e){if(!gone()){if(['drive-denied','needs-authorization'].includes(e.reason))need=item;msg(error(e),true);}}finally{if(!gone())update();}
  }
  function picker(item){
   frame?.remove();frame=el('iframe');frame.title='Scegli un file o una cartella su Drive';frame.referrerPolicy='strict-origin-when-cross-origin';frame.className='gg-drive-picker-frame';
   frame.src='/area-clienti/revisione-drive/?ui=dark&mode=delivery'+(item?'&video='+encodeURIComponent(item.id):'');pickSpace.replaceChildren(frame);close.hidden=false;
  }
  window.addEventListener('message',e=>{
   if(gone()||e.origin!==origin||e.source!==frame?.contentWindow)return;
   if(e.data?.kind==='gg-drive-video-picker-dialog'&&typeof e.data.open==='boolean'){frame.classList.toggle('gg-drive-picker-expanded',e.data.open);return;}
   if(e.data?.kind==='gg-drive-video-picker-status'&&typeof e.data.text==='string'&&e.data.text.length<160){msg(e.data.text);return;}
   if(e.data?.kind!=='gg-drive-video-picker'||!goodId(e.data.fileId))return;
   close.click();void inspect({id:e.data.fileId});
  },{signal});
  async function browse(append=false){
   const rev=++turn,cur=folder.at(-1);if(!append){page=null;rows.replaceChildren();}back.disabled=!cur;here.hidden=!cur;
   crumb.textContent=cur?folder.map(x=>x.label).join(' / '):'Il mio Drive';
   try{const r=await call(auth,'/api/reviews-drive/browse',{body:{...(cur?{folder:cur.id}:{}),...(append&&page?{after:page}:{})},signal});
    if(gone()||rev!==turn)return;page=r.next;more.hidden=!page;
    if(!append&&!r.items?.length)rows.append(el('p','Nessun elemento qui. Puoi usare Aggiungi da Google Drive.','muted'));
    for(const z of r.items||[]){if(!goodId(z.id)||typeof z.label!=='string')continue;
     rows.append(button((z.kind==='folder'?'Apri cartella: ':'Seleziona: ')+z.label,()=>{if(z.kind==='folder'){folder.push(z);void browse();}else void inspect(z);}));
    }
   }catch(e){if(!gone()&&rev===turn)rows.append(el('p',error(e),'muted'));}
  }
  const wholeDrive=button('Collega tutto Drive per le consegne',async()=>{
   if(wholeDrive.disabled)return;wholeDrive.disabled=true;
   msg('Apertura dell’autorizzazione Google…');
   try{
    const x=await call(auth,'/api/drive/owner/delivery-start',{body:{},signal});
    if(gone())return;
    const target=driveAuthorizationURL(x?.url);
    if(!target||!new URL(target).searchParams.get('scope')?.split(' ').includes('https://www.googleapis.com/auth/drive'))throw new ApiError(503);
    location.assign(target);
   }catch{if(!gone()){msg('Non riesco ad aprire l’autorizzazione Google. Riprova.',true);wholeDrive.disabled=false;}}
  });
  wholeDrive.hidden=true;
  bar.append(back,here,choose,authorize,close,wholeDrive);area.append(label,title,picked,deliver,crumb,bar,rows,more,pickSpace);
  void call(auth,'/api/drive/owner/delivery-status',{signal}).then(r=>{if(!gone()&&r?.enabled===true&&r.connected===false)wholeDrive.hidden=false;}).catch(()=>{});
  try{const data=await call(auth,'/api/admin/clients',{signal});if(gone())return;
   for(const c of data.clients||[]){if(!c.active||!goodId(c.id)||typeof c.label!=='string')continue;clients.set(c.id,c.label);const o=el('option',c.label);o.value=c.id;select.append(o);}
   select.value=clients.has(finalClient)?finalClient:'';
  }catch(e){if(!gone())msg('Non riesco a caricare i clienti.',true);}
  update();void browse();
 }
 container.append(feedback,list);
 let painting=0;
 async function refresh(){
  const stamp=++painting;list.replaceChildren(el('p','Caricamento…','muted'));
  try{
   const r=await deliveryRequest('list',{},signal);if(gone()||stamp!==painting)return;
   list.replaceChildren();const visible=(r.items||[]).filter(i=>!owner||!select.value||i.clientId===select.value);
   if(!visible.length){list.append(el('p','Nessuna consegna.','muted'));return;}
   for(const i of visible){
    if(!goodId(i.id)||!['drive','review'].includes(i.source)||typeof i.title!=='string')continue;
    const c=el('article',null,'card gg-doc-tool'), actions=el('div',null,'gg-top-actions');
    const desc=(i.kind==='folder'?'Cartella Drive':i.source==='review'?'Finale da revisione':'File Drive')+(owner&&clients.has(i.clientId)?' · '+clients.get(i.clientId):'');
    c.append(el('h4',i.title),el('p',desc,'muted'));
    if(i.state!=='check'){
     actions.append(button(i.kind==='folder'?'Apri cartella su Drive':'Apri e scarica su Drive',async()=>{
      try{const r=await deliveryRequest('open',{id:i.id,source:i.source},signal);if(gone()||stamp!==painting)return;
       const u=new URL(r.url);if(u.origin!=='https://drive.google.com'||u.search||u.hash||u.username||u.password||!/^\/(?:drive\/folders\/[A-Za-z0-9_-]+|file\/d\/[A-Za-z0-9_-]+\/view)$/.test(u.pathname))throw Error('link');
       const a=el('a',i.kind==='folder'?'Apri la cartella':'Vai al file finale');a.href=u.href;a.target='_blank';a.rel='noopener noreferrer';actions.replaceChildren(a);a.focus();
      }catch(e){if(!gone())msg(error(e),true);}
     }));
    }else c.append(el('p','Permessi da verificare.','error'));
    if(owner&&i.source==='drive')actions.append(button('Ritira consegna',async()=>{
     if(!window.confirm('Ritirare dal portale '+i.title+'? Viene tolto solo il permesso creato dal portale. Le altre condivisioni su Drive restano attive.'))return;
     try{const r=await deliveryRequest('revoke',{id:i.id,confirm:true},signal);if(!gone()){msg(r.keptExternal?'Consegna ritirata dal portale. L’accesso preesistente su Drive resta attivo.':'Consegna ritirata. Le altre condivisioni su Drive non sono state modificate.');await refresh();}}catch(e){if(!gone())msg(error(e),true);}
    }));
    if(owner&&i.source==='review')actions.append(button('Riporta in revisione',async()=>{
     if(!window.confirm('Togliere questo video da Consegne e bloccare nuovamente il download in Drive?'))return;
     try{await call(auth,'/api/reviews-drive/download',{body:{id:i.id,enabled:false,confirm:true},signal});if(!gone()){msg('Video rimosso dalle consegne.');await refresh();}}catch(e){if(!gone())msg(error(e),true);}
    }));
    c.append(actions);list.append(c);
   }
  }catch(e){if(!gone()&&stamp===painting)list.replaceChildren(el('p',error(e),'error'));}
 }
 await refresh();
}

async function render(){
 const p=$('dettaglio');closeAdminPanels();depth++;const turn=depth;controller?.abort();moduleMount?.destroy();moduleMount=null;controller=null;p.replaceChildren();
 for(const x of document.querySelectorAll('nav [data-tab]')){const active=x.dataset.tab===tab||x.dataset.tab==='general'&&['quote','invoice'].includes(tab);x.setAttribute('aria-pressed',String(active));if(active)x.setAttribute('aria-current','page');else x.removeAttribute('aria-current');}
 if(!account)return;
 document.body.dataset.portalTab=tab;
 if(tab==='summary'){const a=new AbortController();controller=a;clientOverview(p,a.signal);return;}
 if(['general','quote','invoice'].includes(tab))appendDocumentTabs(p);
 if(tab==='finished'){const a=new AbortController();controller=a;void renderFinalDeliveries(p,a.signal);return;}
 if(tab==='general'){const a=new AbortController();controller=a;void renderGeneralDocuments(p,a.signal);return;}
 if(['quote','invoice'].includes(tab)){
  const category=tab;
  p.append(el('h3',category==='quote'?'Preventivi':'Fatture'));
  if(account.role==='owner'){
   const abort=new AbortController();controller=abort;
   const frameFor=(title,src)=>{
    const f=el('iframe',null,'gg-drive-frame');f.title=title;f.src=src;f.referrerPolicy='strict-origin-when-cross-origin';
    window.addEventListener('message',e=>{
     if(e.origin!==origin||e.source!==f.contentWindow)return;
     if(e.data?.type==='gg-quote-choice'&&category==='quote'&&src.includes('/crea-documento/')&&goodId(e.data.workflowId)&&['draft','awaiting_signature'].includes(e.data.state)){
      editor.open=false;void moduleMount?.refresh?.(e.data.workflowId);return;
     }
     if(e.data?.type==='gg-docs-saved'&&src.includes('/crea-documento/')){void moduleMount?.refresh?.();return;}
     if(e.data?.type!=='gg-docs-height'||!Number.isInteger(e.data.height))return;
     f.height=String(Math.max(320,Math.min(7500,e.data.height)));
    },{signal:abort.signal});
    return f;
   };
   const editor=el('details',null,'gg-doc-tool'),summary=el('summary',category==='quote'?'Nuovo preventivo':'Carica PDF dell’Agenzia delle Entrate');
   editor.append(summary);
   editor.addEventListener('toggle',()=>{
    if(editor.open&&!editor.querySelector('iframe'))editor.append(frameFor(category==='quote'?'Compilatore preventivo':'Caricamento PDF della fattura',base+'crea-documento/?tipo='+category+(category==='invoice'?'&versione=pdf-originale-20261217':'')));
   });
   p.append(editor);
   if(category==='invoice'&&caps?.drivePicker===true){
    const live=el('details',null,'gg-doc-tool');live.append(el('summary','Gestisci ed elimina fatture'));
    const box=el('div');live.append(box);p.append(live);
    live.addEventListener('toggle',async()=>{
     if(!live.open||box.childElementCount)return;
     const status=el('p','Carico i clienti…','muted');status.setAttribute('role','status');box.append(status);
     try{
      const data=await call(auth,'/api/admin/clients',{signal:abort.signal});
      if(abort.signal.aborted)return;
      const label=el('label','Cliente');const choose=el('select');const empty=el('option','Scegli un cliente');empty.value='';choose.append(empty);
      const clients=(data.clients??[]).filter(row=>row.active&&goodId(row.id)&&typeof row.label==='string');
      for(const row of clients){const option=el('option',row.label);option.value=row.id;choose.append(option);}
      if(clients.length===1)choose.value=clients[0].id;
      const list=el('div');label.append(choose);box.replaceChildren(label,list);
      const docs=mountDocuments({container:list,owner:true,deleteMode:true,target:()=>({category:'invoice',clientId:choose.value}),signal:abort.signal,onRemoved:()=>void moduleMount?.refresh?.(null)});
      choose.addEventListener('change',()=>void docs.refresh(),{signal:abort.signal});
      window.addEventListener('message',e=>{
       const frame=editor.querySelector('iframe');
       if(e.origin===origin&&frame&&e.source===frame.contentWindow&&e.data?.type==='gg-docs-saved'&&goodId(choose.value))void docs.refresh();
      },{signal:abort.signal});
      if(goodId(choose.value))void docs.refresh();
     }catch{if(!abort.signal.aborted){status.textContent='Elenco clienti non disponibile. Chiudi e riapri la sezione per riprovare.';live.addEventListener('toggle',()=>{if(!live.open&&box.firstChild===status)status.remove();},{once:true,signal:abort.signal});}}
    },{signal:abort.signal});
   }

   const compact=category==='quote',extras=el('details',null,'gg-doc-tool gg-doc-extras');
   if(compact)extras.append(el('summary','Altre opzioni'));
   if(compact&&caps?.quoteSignature===true){
    const overview=el('details',null,'gg-doc-tool');overview.append(el('summary','Firme dei clienti'));
    const body=el('div');overview.append(body);extras.append(overview);
    overview.addEventListener('toggle',async()=>{
     if(!overview.open||body.childElementCount)return;
     const status=el('p','Carico i clienti…','muted');body.append(status);
     try{const r=await call(auth,'/api/admin/clients',{signal:abort.signal});if(abort.signal.aborted)return;
      const label=el('label','Cliente');const choose=el('select');const empty=el('option','Scegli un cliente');empty.value='';choose.append(empty);
      for(const row of r.clients??[])if(row.active&&goodId(row.id)&&typeof row.label==='string'){const o=el('option',row.label);o.value=row.id;choose.append(o);}
      const signatures=el('section');label.append(choose);body.replaceChildren(label,signatures);
      choose.onchange=()=>{signatures.replaceChildren();if(goodId(choose.value)){const view=el('div');signatures.append(view);void renderQuoteSignatures(view,{apiOrigin:auth,clientId:choose.value});}};
     }catch{if(!abort.signal.aborted){status.textContent='Elenco clienti non disponibile.';}}
    });
   }
   const register=el('div'),drive=el('details',null,'gg-doc-tool');
   drive.append(el('summary',compact?'Importa PDF da Drive':'PDF su Drive'));
   const showDrive=()=>{if(!drive.querySelector('iframe'))drive.append(frameFor(compact?'Documenti Drive · Preventivi':'Documenti Drive · Fatture',base+'archivio-drive/?categoria='+category+'&pannello=1&versione=bozza-fatture-20261216'));};
   drive.ontoggle=()=>{if(drive.open)showDrive();};
   if(compact){p.append(register,extras);extras.append(drive);}
   else{const archive=el('details',null,'gg-doc-tool');archive.append(el('summary','Archivio e stato dei documenti'),register);p.append(archive);if(caps?.directPDF!==true)archive.open=true;}
   const openDrive=()=>{if(compact)extras.open=true;else drive.parentElement.open=true;drive.open=true;showDrive();drive.scrollIntoView({block:'start'});};
   if(caps?.documentWorkflow===true){
    moduleMount=mountDocumentWorkflow({container:register,category,role:'owner',request:(path,opts)=>call(auth,path,opts),offerEnabled:caps?.quoteOffer===true,openDrive:compact?openDrive:undefined,compact});
    if(compact){const makeDraft=el('button','Crea scheda per PDF esistente','ghost');makeDraft.type='button';makeDraft.onclick=()=>moduleMount?.startDraft?.();extras.append(makeDraft);}
   }
  }else{
   const abort=new AbortController();controller=abort;
   const docs=mountDocuments({container:p,owner:false,target:()=>({category}),signal:abort.signal});
   void docs.refresh();
   if(category==='quote'&&caps?.quoteSignature===true){const signing=el('section');p.append(signing);void renderQuoteSignatures(signing,{apiOrigin:auth});}
  }
  return;
 }
 if(tab==='revision'&&caps?.reviewsDrive===true){
  const fresh=el('section');p.append(fresh);
  const closeNew=mountDriveVideoReviews({container:fresh,role:account.role,request:(path,opts)=>call(auth,path,opts)});
  moduleMount={destroy(){closeNew?.();}};return;
 }
 if(tab==='revision'&&caps?.reviews===true){moduleMount=mountReviews({container:p,role:account.role,preparationEnabled:caps?.reviewPreparation===true,request:(path,opts)=>call(auth,path,opts)});return;}
 if(tab!=='delivery'){const [heading,message]=descriptions[tab];p.append(el('h3',heading),el('p',message,'muted'));return;}
 if(caps?.nas===true){moduleMount=mountNativeDelivery({container:p,role:account.role,browseEnabled:caps?.nasBrowse===true,draftsEnabled:caps?.nasDrafts===true,onboardingEnabled:caps?.nasOnboarding===true,request:(path,opts)=>call(auth,path,opts)});return;}
 p.append(el('h3','NAS file grezzi'),el('p','Verifica dell’accesso alle cartelle…','muted'));
 const abort=new AbortController();controller=abort;const current=()=>turn===depth&&account&&!abort.signal.aborted;
 try{
  try{const x=await call(gateway,'/api/session',{signal:abort.signal});if(x?.ok!==true)throw new ApiError(503);}
  catch(e){if(e.status!==401)throw e;await exchange(abort.signal);}
  if(current())moduleMount=mountNasPicker({container:p,gatewayOrigin:gateway,role:account.role});
 }catch(e){if(!current())return;const retry=el('button','Riprova','ghost');retry.type='button';retry.onclick=render;
  p.replaceChildren(el('h3','NAS file grezzi'),el('p','Il servizio consegne non è disponibile al momento. Nessun file è mostrato.','muted'),retry);}
}
function driveAuthorizationURL(input){
 if(typeof input!=='string'||input.length>4096)return null;
 try{
  const u=new URL(input);
  if(u.origin!=='https://accounts.google.com'||u.pathname!=='/o/oauth2/v2/auth'||u.username||u.password||u.hash)return null;
  if(u.searchParams.getAll('redirect_uri').length!==1||u.searchParams.get('redirect_uri')!==auth+'/api/drive/owner/callback')return null;
  return u.href;
 }catch{return null;}
}
async function ownerDrivePanel(who,container){
 if(who?.role!=='owner'||account!==who)return;
 const panel=el('section'),message=el('p','Verifica del collegamento a Google Drive…','muted');
 message.setAttribute('role','status');
 panel.append(el('h3','Google Drive'),message);container.append(panel);
 const current=()=>account===who&&panel.isConnected;
 try{
  const result=await call(auth,'/api/drive/owner/status');if(!current())return;
  if(result?.enabled!==true||typeof result.connected!=='boolean')throw new ApiError(503);
  if(result.connected){message.textContent='Collegato al portale.';const link=el('a','Apri Google Drive','gg-admin-link');link.href='https://drive.google.com/drive/my-drive';link.target='_blank';link.rel='noopener noreferrer';panel.append(link);return;}
  message.textContent='Collega l’account Google del titolare per autorizzare l’archivio.';
  const button=el('button','Collega Google Drive');button.type='button';panel.append(button);
  button.onclick=async()=>{
   if(!current()||button.disabled)return;
   button.disabled=true;message.textContent='Apertura dell’autorizzazione Google…';
   try{
    const x=await send('/api/drive/owner/start',{});
    if(!current())return;
    const target=driveAuthorizationURL(x?.url);
    if(!target)throw new ApiError(503);
    window.location.assign(target);
   }catch{if(current()){message.textContent='Non riesco ad aprire l’autorizzazione Google. Riprova.';button.disabled=false;}}
  };
 }catch{if(current())message.textContent='Collegamento a Google Drive non disponibile al momento.';}
}
async function ownerTools(){
 const who=account,container=$('gestione');if(who?.role!=='owner')return;
 container.replaceChildren(el('h3','Accessi clienti'));
 try{
  const {clients}=await call(auth,'/api/admin/clients');if(account!==who)return;
  if(!Array.isArray(clients))throw new ApiError(503);
  const picker=el('select');picker.name='client';picker.required=true;
  const empty=el('option','Seleziona un cliente');empty.value='';picker.append(empty);
  for(const x of clients.slice(0,200)){if(!x||!goodId(x.id)||typeof x.label!=='string'||!x.active)continue;const option=el('option',x.label);option.value=x.id;picker.append(option);}
  function field(f,name,label,type='text'){const l=el('label',label),i=el('input');i.name=name;i.maxLength=160;i.type=type;i.required=true;l.append(i);f.append(l);return i;}
  function form(title){const f=el('form');f.method='post';const d=el('details');d.append(el('summary',title),f);container.append(d);return f;}
  function submit(f,text){const b=el('button',text);b.type='submit';f.append(b);}
  const create=form('Aggiungi un profilo cliente');const label=field(create,'label','Nome del cliente');submit(create,'Crea profilo');
  create.onsubmit=(e)=>{e.preventDefault();const title=label.value.trim();if(!title)return;void withForm(create,async()=>{
   try{await send('/api/admin/clients',{id:crypto.randomUUID(),label:title});if(account===who)await ownerTools();}
   catch{if(account===who)status('area-status','Non riesco a creare il profilo.',true);}
  });};
  if(caps?.invites===true){
   const f=form('Prepara invito di accesso'),l=el('label','Cliente ');l.append(picker);f.append(l);
   const name=field(f,'name','Nome'),email=field(f,'email','Email','email');email.maxLength=254;submit(f,'Genera link di invito');
   const result=el('div');f.append(result);
   f.onsubmit=(e)=>{e.preventDefault();const clientId=picker.value,v=email.value.trim(),n=name.value.trim();if(!goodId(clientId))return;void withForm(f,async()=>{
    result.replaceChildren();
    try{
     const r=await send('/api/admin/invites',{clientId,email:v,name:n});if(account!==who)return;
     if(!/^[a-f0-9]{64}$/.test(r?.token||''))throw new ApiError(503);
     const link=el('input');link.type='text';link.readOnly=true;link.value=origin+invitePage+'#invito='+r.token;link.setAttribute('aria-label','Link di invito riservato');
     result.append(el('p','Condividi il link privatamente con il cliente. Nessun invito è stato inviato.'),link);
    }catch{if(account===who)result.append(el('p','Non riesco a generare un invito.','error'));}
   });};
  }
  if(caps?.clientRemoval===true){
   const active=new Map(clients.filter(x=>x?.active&&goodId(x.id)&&typeof x.label==='string').map(x=>[x.id,x.label]));
   if(active.size){
    const f=form('Elimina cliente e profilo'),l=el('label','Cliente '),select=el('select');select.required=true;
    const hint=el('option','Seleziona un cliente');hint.value='';select.append(hint);
    for(const [id,title] of active){const opt=el('option',title);opt.value=id;select.append(opt);}
    l.append(select);f.append(l,el('p','L’accesso e gli inviti saranno revocati. I file e lo storico restano intatti.','muted'));
    submit(f,'Elimina cliente');const result=el('p');result.setAttribute('role','status');f.append(result);
    f.onsubmit=e=>{e.preventDefault();const id=select.value,title=active.get(id);if(!title||!window.confirm('Eliminare il cliente e tutti i suoi profili di accesso?\n\n'+title+'\n\nI file e lo storico non saranno cancellati.'))return;
     void withForm(f,async()=>{try{await send('/api/admin/clients/remove',{id,label:title});if(account===who){await ownerTools();if(account===who){await render();status('area-status','Cliente eliminato e accessi revocati.');}}}
     catch(e){if(account===who)result.textContent=e.status===409?'Revoca prima le condivisioni attive in NAS file grezzi, Consegne e Revisioni video, poi riprova.':'Non riesco a eliminare il cliente. Aggiorna la pagina e riprova.';}});
    };
   }
  }
 }catch{if(account===who)container.append(el('p','Gestione accessi non disponibile.','muted'));}
}
function closeAdminPanels(){
 for(const [button,panel] of [['toggle-accessi','gestione'],['toggle-drive','drive-impostazioni']]){
  $(panel).hidden=true;$(button).setAttribute('aria-expanded','false');
 }
}
for(const [button,panel] of [['toggle-accessi','gestione'],['toggle-drive','drive-impostazioni']]){
 $(button).onclick=()=>{
  if(account?.role!=='owner')return;
  const container=$(panel),opening=container.hidden;closeAdminPanels();if(!opening)return;
  container.hidden=false;$(button).setAttribute('aria-expanded','true');
  if(!container.childElementCount){
   if(panel==='gestione')void ownerTools();
   else void ownerDrivePanel(account,container);
  }
 };
}
async function enter(me){
 if(!validMe(me))throw new ApiError(403);
 document.body.classList.add('gg-signed-in');document.body.dataset.portalRole=me.role;account=me;tab=url.searchParams.get('revisioni')==='drive'?'revision':url.searchParams.get('documenti')==='generali'?'general':url.searchParams.get('consegne')==='drive'?'finished':'summary';$('portal-private-return').hidden=me.role!=='owner';$('entra').hidden=true;$('set-password').hidden=true;$('area').hidden=false;
 $('profile').textContent=me.role==='owner'?'Pannello titolare':'Area clienti';
 status('access-status','');status('area-status','');$('strumenti').hidden=me.role!=='owner';if(document.activeElement!==document.body) $('profile').focus({preventScroll:true});void render();
}
$('login').addEventListener('submit',e=>{e.preventDefault();if(caps?.enabled!==true)return;
 const f=e.currentTarget,email=f.elements.email.value.trim(),password=f.elements.password.value;
 void withForm(f,async()=>{status('access-status','Accesso in corso…');
  try{await send('/api/auth/sign-in/email',{email,password});f.reset();await enter(await call(auth,'/api/me'));}
  catch(e){clear();login([400,401,403].includes(e.status)?'Accesso non riuscito. Controlla le credenziali o chiedi a GG Produzioni.':'L’accesso non è disponibile al momento.',true);}
 });
});
$('save-password').addEventListener('submit',e=>{e.preventDefault();
 const f=e.currentTarget,password=f.elements.password.value;if(password!==f.elements.confirm.value){status('access-status','Le due password non coincidono.',true);return;}
 const route=invite&&caps?.invites===true?['/api/invites/redeem',{token:invite,password}]:reset&&caps?.reset===true?['/api/auth/reset-password',{token:reset,newPassword:password}]:null;if(!route)return;
 void withForm(f,async()=>{try{await send(...route);invite=null;reset=null;f.reset();history.replaceState(null,'',base);login('Password impostata. Ora puoi accedere.');}
 catch{status('access-status','Il link non è utilizzabile o la password non è stata accettata.',true);}});
});
$('request-reset').addEventListener('submit',e=>{e.preventDefault();if(caps?.reset!==true)return;
 const f=e.currentTarget,email=f.elements.email.value.trim();void withForm(f,async()=>{
  try{await send('/api/auth/request-password-reset',{email,redirectTo:origin+invitePage});f.reset();status('access-status','Se il profilo esiste, riceverai le istruzioni.');}
  catch{status('access-status','Recupero non disponibile al momento.',true);}
 });
});
$('chiudi').addEventListener('click',async()=>{
 if(!account)return;clear();login('Disconnessione in corso…');$('login').hidden=true;
 const [a]=await Promise.allSettled([send('/api/auth/sign-out',{}),call(gateway,'/api/session/logout',{body:{}})]);
 $('login').hidden=false;
 if(a.status==='fulfilled')login('Sei uscito dall’area clienti.');
 else {caps=null;login('Non ho potuto confermare la disconnessione. Chiudi il browser se condividi il dispositivo.',true);}
});
for(const button of document.querySelectorAll('nav [data-tab]')){const label=el('span',button.textContent);button.replaceChildren(overviewIcon(button.dataset.tab),label);button.addEventListener('click',()=>{if(!account||tab===button.dataset.tab)return;tab=button.dataset.tab;void render();$('dettaglio').focus({preventScroll:true});});}
async function check(){
 if(!account||liveCheck)return;
 const who=account;liveCheck=true;
 try{const m=await call(auth,'/api/me');if(account===who&&(!validMe(m)||m.role!==who.role||m.clientId!==who.clientId))throw new ApiError(401);}
 catch{if(account===who){clear();login('Non riesco a verificare la sessione. Accedi di nuovo.',true);}}
 finally{liveCheck=false;}
}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')void check();});
window.addEventListener('pagehide',clear);
window.addEventListener('pageshow',e=>{if(e.persisted){clear();login('Accedi di nuovo per continuare.');}});
setInterval(check,60000);
(async()=>{
 if(location.origin==='https://www.ggproduzioni.it'){
  caps=null;clear();login();
  const link=el('a','Apri l’area clienti su ggproduzioni.it');link.href=origin+base;
  $('access-status').replaceChildren(document.createTextNode('Per accedere, apri il sito principale. '),link);
  return;
 }
 try{
  caps=await call(auth,'/api/config');
  if(caps?.enabled!==true)throw new ApiError(503);
  if(passwordPage){
   if((invite&&caps.invites===true)||(reset&&caps.reset===true)){
    $('entra').hidden=true;$('set-password').hidden=false;status('access-status','');return;
   }
   login('Link non disponibile. Chiedi un nuovo invito a GG Produzioni.',true);return;
  }
  try{await enter(await call(auth,'/api/me'));}
  catch(e){if(e.status!==401)throw e;login();}
 }catch{caps=null;clear();login('L’area clienti non è ancora attiva. Le consegne e i documenti non sono disponibili.',true);}
})();
