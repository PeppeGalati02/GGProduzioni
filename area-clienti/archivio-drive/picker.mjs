import {mountDocuments} from '../documents-panel.mjs?v=1';
const portal='https://ggproduzioni.it', auth='https://accesso.ggproduzioni.it';
const scope='https://www.googleapis.com/auth/drive.file';
const routes=new Set(['/api/me','/api/admin/clients','/api/drive/owner/picker/config','/api/drive/owner/picker/draft']);
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
async function request(path,body){
 if(location.origin!==portal||!routes.has(path))throw Error('Unavailable');
 const r=await fetch(auth+path,{credentials:'include',mode:'cors',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',
  ...(body?{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}:{})});
 if(!r.ok||!r.headers.get('content-type')?.startsWith('application/json'))throw Error('Unavailable');
 return r.json();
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
   ui.ready(false);config=null;
   const target=ui.target();
   void ui.documents?.();
   if(target.category==='invoice'){ui.status('Per aggiungere una fattura, usa «Importa XML e crea copia di cortesia» nel pannello Fatture.');return;}
   if(!clients.some(c=>c.id===target.clientId)||target.category!=='quote')return;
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
 if(initial==='invoice')pick.hidden=true;
 for(const b of $('drive-kind').querySelectorAll('button'))b.onclick=()=>{category.value=b.dataset.value;mark();category.onchange?.();};
 const documents=mountDocuments({container:$('controls'),owner:true,target:ui.target});
 ui.documents=()=>documents.refresh();
 let loading;
 const loadScript=url=>new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=url;s.onload=resolve;s.onerror=reject;document.head.append(s);});
 const loadGoogle=()=>loading??=(Promise.all([loadScript('https://apis.google.com/js/api.js'),loadScript('https://accounts.google.com/gsi/client')]).then(()=>new Promise((ok,no)=>window.gapi.load('picker',{callback:ok,onerror:no,timeout:10000,ontimeout:no}))).catch(e=>{loading=null;throw e;}));
 void connectPicker({request,loadGoogle,ui,apiWindow:window,activeOrigin:location.origin});
}
