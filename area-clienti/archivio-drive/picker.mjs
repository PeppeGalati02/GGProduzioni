import {mountDocuments} from '../documents-panel.mjs?v=1';
const portal='https://ggproduzioni.it', auth='https://accesso.ggproduzioni.it';
const scope='https://www.googleapis.com/auth/drive.file';
const routes=new Set(['/api/general-documents/browse','/api/drive/owner/import-invoice','/api/me','/api/admin/clients','/api/drive/owner/picker/config','/api/drive/owner/picker/draft']);
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
async function request(path,body){
 if(location.origin!==portal||!routes.has(path))throw Error('Unavailable');
 const r=await fetch(auth+path,{credentials:'include',mode:'cors',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',
  ...(body?{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}:{})});
 if(!r.headers.get('content-type')?.startsWith('application/json'))throw Error('Servizio non disponibile.');
 const d=await r.json();if(!r.ok)throw Error(typeof d.error==='string'?d.error:'Servizio non disponibile.');return d;
}
export function normalizeSelection(docs){
 if(!Array.isArray(docs)||docs.length!==1)return null;
 const d=docs[0];return id(d?.id)&&d.mimeType==='application/pdf'?d.id:null;
}
export async function connectPicker({request,loadGoogle,ui,apiWindow,activeOrigin}){
 if(activeOrigin!==portal)return;
 try{
  const me=await request('/api/me');
  if(me?.role!=='owner'||me.clientId!==null){ui.status('Questa pagina è riservata al titolare.');return;}
  const list=await request('/api/admin/clients');
  const clients=(Array.isArray(list?.clients)?list.clients:[]).filter(c=>c?.active&&id(c.id)&&typeof c.label==='string').slice(0,200);
  if(!clients.length){ui.status('Non ci sono schede cliente attive.');return;}
  ui.clients(clients);
  let current=0;let config;
  async function loadTarget(){
   const turn=++current;
   ui.ready(false);config=null;ui.closeInvoiceBrowser?.();
   const target=ui.target();
   void ui.documents?.();
   if(!clients.some(c=>c.id===target.clientId)||!['quote','invoice'].includes(target.category)){ui.status('Scegli un cliente per aggiungere un PDF.');return;}
   if(target.category==='invoice'&&ui.invoiceBrowser){ui.ready(true);ui.status('Sfoglia tutto il tuo Drive o cerca un PDF. L’originale resta dov’è.');return;}
   try{
    const c=await request('/api/drive/owner/picker/config',target);
    if(turn!==current)return;
    if(c?.clientId!==target.clientId||c.category!==target.category||!id(c.folderId)||!/^\d{6,25}$/.test(c.projectNumber)||!/^[\w.-]{10,250}$/.test(c.clientIdOAuth)||!/^[\w-]{10,100}$/.test(c.apiKey))throw Error('Unavailable');
    await loadGoogle();if(turn!==current)return;
    config=c;ui.ready(true);ui.status('Scegli un PDF. Google può chiederti di confermare l’accesso al file.');
   }catch{if(turn===current)ui.status('L’archivio di questa scheda non è ancora disponibile.');}
  }
  ui.change(loadTarget);
  ui.click(()=>{
   if(ui.target().category==='invoice'&&ui.isReady()&&ui.invoiceBrowser){ui.invoiceBrowser();return;}
   const c=config,turn=current;
   if(!c||!ui.isReady())return;
   ui.ready(false);
   const live=()=>turn===current;
   const finish=msg=>{if(live()){ui.ready(true);ui.status(msg);}};
   try{
    const g=apiWindow.google, p=g.picker;
    const tokenClient=g.accounts.oauth2.initTokenClient({client_id:c.clientIdOAuth,scope,include_granted_scopes:false,error_callback:()=>finish('Autorizzazione Google non completata.'),callback:(r)=>{
     if(!live())return;
     if(r.error||!r.access_token||r.scope!==scope){finish('Google non ha concesso solo l’accesso richiesto.');return;}
     try{
      const view=new p.DocsView(p.ViewId.DOCS).setMode(p.DocsViewMode.LIST).setParent(c.folderId).setMimeTypes('application/pdf');
      let picker,handled=false;
      picker=new p.PickerBuilder().addView(view).setAppId(c.projectNumber).setDeveloperKey(c.apiKey).setOAuthToken(r.access_token)
       .setOrigin(portal).setSelectableMimeTypes('application/pdf').setCallback(async d=>{
        if(!live()||handled)return;
        if(d.action!==p.Action.PICKED&&d.action!==p.Action.CANCEL)return;
        handled=true;picker?.setVisible(false);picker?.dispose?.();
        if(d.action===p.Action.CANCEL){finish('Nessun PDF selezionato.');return;}
        const fileId=normalizeSelection(d.docs);
        if(!fileId){finish('Seleziona un solo PDF.');return;}
        try{
         const result=await request('/api/drive/owner/picker/draft',{clientId:c.clientId,category:c.category,fileId});
         if(result?.state!=='draft')throw Error('Unavailable');
         finish('PDF aggiunto alla bozza. Non è stato condiviso con il cliente.');
         void ui.documents?.();
        }catch{finish('Il sito non ha potuto verificare il PDF in questa cartella. Nessuna condivisione.');}
       }).build();
      picker.setVisible(true);
     }catch{finish('Selettore Google non disponibile.');}
    }});
    tokenClient.requestAccessToken({prompt:'select_account'});
   }catch{finish('Autorizzazione Google non disponibile.');}
  });
  await loadTarget();
 }catch{ui.status('Impossibile verificare l’accesso. Torna al pannello e accedi di nuovo.');}
}
function mountInvoiceBrowser({request,container,target,status,changed,filed}){
 const node=(tag,t,cls)=>{const e=document.createElement(tag);if(t)e.textContent=t;if(cls)e.className=cls;return e;};
 const btn=(title,fn)=>{const b=node('button',title,'gg-recipient');b.type='button';b.onclick=fn;return b;};
 const bar=node('div',null,'gg-recipients'),row=node('div',null,'gg-recipients'),trail=node('p','Il mio Drive'),list=node('div'),selection=node('p');
 const q=node('input');q.type='search';q.placeholder='Cerca per nome in tutto Drive';q.maxLength=120;q.setAttribute('aria-label','Cerca PDF in tutto Google Drive');
 let stack=[],search='',after=null,turn=0,current=null,busy=false;
 const clear=()=>{current=null;selection.textContent='';save.disabled=true;};
 const home=btn('Il mio Drive',()=>{stack=[];search='';q.value='';void load();});
 const back=btn('Su di una cartella',()=>{stack.pop();search='';q.value='';void load();});
 const find=btn('Cerca',()=>{search=q.value.trim();void load();});
 q.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();find.click();}};
 const save=btn('Salva come bozza',async()=>{
  if(!current||busy)return;
  const {clientId,category}=target(),picked=current;
  if(category!=='invoice'||!id(clientId)||!window.confirm('Salvare una copia privata come bozza per '+changed()+'?\n\n'+picked.name+'\n\nIl PDF sarà in Fatture → Bozze. L’originale non cambia e il cliente non riceve nulla.'))return;
  busy=true;save.disabled=true;
  try{
   const r=await request('/api/drive/owner/import-invoice',{clientId,fileId:picked.id,confirm:true});
   const now=target();if(now.clientId!==clientId||now.category!==category)return;
   if(r.state==='draft'){status('PDF importato come bozza. Nulla è stato inviato.');filed(r.workflowId);}
   else if(r.state==='existing'){status('Questo PDF è già presente per il cliente.');filed(r.workflowId);}
   else throw Error('Importazione non confermata.');
   clear();
  }catch(e){if(target().clientId===clientId&&target().category==='invoice')status(e.message||'Importazione non riuscita.');}
  finally{busy=false;save.disabled=!current;}
 });
 const more=btn('Carica altri risultati',()=>void load(true));more.hidden=true;
 bar.append(q,find);row.append(home,back);container.append(bar,row,trail,list,more,selection,save);clear();
 async function load(append=false){
  if(append&&!after)return;
  const tick=++turn,key=target().clientId;
  const still=()=>tick===turn&&target().clientId===key&&target().category==='invoice';
  if(!append){clear();list.replaceChildren(node('p','Carico i PDF e le cartelle…'));after=null;}
  const base=stack.at(-1)?.id??'root';back.disabled=!stack.length||!!search;
  trail.textContent=search?'Risultati in tutto Drive: '+search:['Il mio Drive',...stack.map(f=>f.name)].join(' / ');
  more.disabled=true;
  try{
   const r=await request('/api/general-documents/browse',{folder:base,pdfOnly:true,...(search?{search}:{}),...(append?{after}:{})});if(!still())return;
   if(!append)list.replaceChildren();
   after=typeof r.next==='string'?r.next:null;more.hidden=!after;
   const items=Array.isArray(r.items)?r.items:[];
   if(!append&&!items.length)list.append(node('p','Nessun PDF o cartella. Prova a cercare per nome.'));
   for(const f of items){
    if(!id(f.id)||typeof f.name!=='string')continue;
    const li=node('div',null,'gg-recipients');
    const folder=f.kind==='folder';
    li.append(btn((folder?'Apri cartella: ':'Seleziona PDF: ')+f.name,()=>{
     if(folder){stack=search?[f]:[...stack,f];search='';q.value='';void load();return;}
     current=f;selection.textContent='PDF selezionato: '+f.name;save.disabled=busy;save.scrollIntoView({block:'nearest'});
    }));list.append(li);
   }
  }catch(e){if(still())list.replaceChildren(node('p',e.message||'Non riesco a sfogliare Drive.'));}
  finally{if(still())more.disabled=false;}
 }
 void load();return {destroy(){turn++;container.replaceChildren();}};
}

if(typeof document!=='undefined'){
 const $=id=>document.getElementById(id);
 const client=$('client'),category=$('category'),pick=$('pick');
 const ui={status:s=>$('status').textContent=s,
 clients:c=>{
 for(const t of c){const o=document.createElement('option');o.value=t.id;o.textContent=t.label;client.append(o);}
 const chips=$('drive-clients');
 for(const t of c){const b=document.createElement('button');b.type='button';b.className='gg-recipient';b.textContent=t.label;b.dataset.value=t.id;
 b.onclick=()=>{client.value=t.id;mark();client.onchange?.();};chips.append(b);}
 mark();$('controls').hidden=false;
 },
 target:()=>({clientId:client.value,category:category.value}),
 ready:x=>pick.disabled=!x,isReady:()=>!pick.disabled,change:f=>{client.onchange=f;category.onchange=f;},click:f=>pick.onclick=f};
 const mark=()=>{
  for(const b of $('drive-clients').querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.value===client.value));
  for(const b of $('drive-kind').querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.value===category.value));
 };
 const params=new URLSearchParams(location.search);
 const initial=params.get('categoria');
 if(params.get('pannello')==='1'&&window.parent!==window&&location.origin===portal){
  document.documentElement.classList.add('gg-embedded');
  const main=document.querySelector('main');
  const suggestHeight=()=>window.parent.postMessage({type:'gg-docs-height',height:Math.ceil(main.getBoundingClientRect().height+5)},portal);
  new ResizeObserver(suggestHeight).observe(main);
  suggestHeight();
 }
 if(['quote','invoice'].includes(initial))category.value=initial;
 for(const b of $('drive-kind').querySelectorAll('button'))b.onclick=()=>{category.value=b.dataset.value;mark();category.onchange?.();};
 const documents=mountDocuments({container:$('controls'),owner:true,target:ui.target});
 ui.documents=()=>documents.refresh();
 let loading,browser;
 const browserBox=document.createElement('section');browserBox.className='gg-drive-controls';browserBox.hidden=true;pick.after(browserBox);
 ui.invoiceBrowser=()=>{browser?.destroy();browserBox.hidden=false;browser=mountInvoiceBrowser({request,container:browserBox,target:ui.target,status:ui.status,changed:()=>client.selectedOptions[0]?.textContent??'questo cliente',filed:workflowId=>{void ui.documents();if(window.parent!==window)window.parent.postMessage({type:'gg-invoice-imported',workflowId},portal);}});};
 ui.closeInvoiceBrowser=()=>{browser?.destroy();browser=null;browserBox.hidden=true;};
 const loadScript=url=>new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=url;s.onload=resolve;s.onerror=reject;document.head.append(s);});
 const loadGoogle=()=>loading??=(Promise.all([loadScript('https://apis.google.com/js/api.js'),loadScript('https://accounts.google.com/gsi/client')]).then(()=>new Promise((ok,no)=>window.gapi.load('picker',{callback:ok,onerror:no,timeout:10000,ontimeout:no}))).catch(e=>{loading=null;throw e;}));
 void connectPicker({request,loadGoogle,ui,apiWindow:window,activeOrigin:location.origin});
}
