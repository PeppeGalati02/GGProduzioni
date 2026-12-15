const api='https://accesso.ggproduzioni.it';
const id=s=>typeof s==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(s);
const valid=(s,max=180)=>typeof s==='string'&&s.trim().length>0&&s.length<=max;
const el=(h,t,c)=>{const a=document.createElement(h);if(t)a.textContent=t;if(c)a.className=c;return a;};
const button=(s,f,c='ghost')=>{const b=el('button',s,c);b.type='button';b.onclick=f;return b;};
const exact=(raw,reviewId,part)=>{try {const u=new URL(raw);return u.href===api+'/api/reviews/'+reviewId+'/'+part?u.href:null;}catch{return null;}};
const link=(text,url)=>{const a=el('a',text,'ghost');a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a;};
const nextcloud=raw=>{try{const u=new URL(raw);return u.origin==='https://nx116794.your-storageshare.de'&&u.pathname==='/apps/user_oidc/login/5'&&u.search==='?redirectUrl=%2Fapps%2Ffiles%2F'&&!u.hash?u.href:null;}catch{return null;}};
const isClip=x=>x?.kind==='file'&&id(x.id)&&valid(x.label)&&/\.mp4$/i.test(x.label)&&!/\.review\.mp4$/i.test(x.label);
export function siblingPreview(original,items){
 if(!isClip(original)||!Array.isArray(items))return null;
 const n=original.label.replace(/\.mp4$/i,'')+'.review.mp4';
 const matches=items.filter(x=>x.kind==='file'&&id(x.id)&&x.id!==original.id&&x.label===n);
 return matches.length===1?matches[0]:null;
}
export function mountReviews({container,role,request,preparationEnabled=false,existingOnly=false}){
 const controller=new AbortController(),gone=()=>controller.signal.aborted;
 const call=(path,data,query)=>request(path,{body:data,query,signal:controller.signal});
 let running=false,folder=null,trail=[],assets=[],choice=null,recipient='',people=[],more=null,previous=null,preparationTimer=null,prepared=null;
 const headline=el('h3','Revisioni video'),msg=el('p',null,'muted');
 msg.setAttribute('role','status');
 const cards=el('section',null,'gg-review-cards'),work=el('div',null,'gg-delivery-layout'),inbox=el('section',null,'gg-review-inbox gg-browser');
 container.replaceChildren(headline,msg,work,cards);
 if(role==='owner')container.append(inbox);
 const say=s=>{if(!gone())msg.textContent=s;};
 const fail=()=>say('Operazione non riuscita. Nessun accesso nuovo è stato confermato.');
 const marker=(n)=>Number.isInteger(n)&&n>=0?Math.floor(n/60)+':'+String(n%60).padStart(2,'0'):'';
 async function loadInbox(){
  if(role!=='owner'||gone())return;
  try{
   const r=await call('/api/reviews/feedback');if(gone())return;
   const notes=(r.items??[]).filter(n=>textNote(n?.body)&&id(n.reviewId)&&valid(n.title,140));
   inbox.replaceChildren(el('h4','Richieste di modifica'));
   if(!notes.length){inbox.append(el('p','Non hai ancora ricevuto richieste.','muted'));return;}
   const l=el('ul',null,'gg-assets');inbox.append(l);
   for(const n of notes){const e=el('li',null,'gg-browser');const name=people.find(c=>c.id===n.clientId)?.label??'Cliente';
   e.append(el('strong',n.title+' · V'+(n.version??1)),el('p',name+(marker(n.atSeconds)?' · '+marker(n.atSeconds):''),'muted'),el('p',n.body));l.append(e);}
  }catch{if(!gone())inbox.replaceChildren(el('p','Richieste temporaneamente non disponibili.','muted'));}
 }
 const textNote=x=>typeof x==='string'&&x.trim().length>0&&x.length<=1000;
 async function loadCards(){
  try{
   const r=await call('/api/reviews');if(gone())return;
   if(!Array.isArray(r?.items))throw Error();
   const out=r.items.filter(i=>id(i?.id)&&valid(i.title,140)&&exact(i.previewUrl,i.id,'preview'));
   cards.replaceChildren();
   if(!out.length){cards.append(el('p','Nessun video in revisione.','muted'));return;}
   for(const i of out){
    const row=el('article',null,'gg-browser gg-review-card');
    const info=el('section');
    info.append(el('h4',i.title+' · V'+(i.version??1)),el('span',i.accessState==='check'?'Da verificare':i.originalEnabled?'Originale sbloccato':i.final?'Finale · scaricamento bloccato':i.isLatest===false?'Versione precedente':'In revisione','gg-badge'));
    if(textNote(i.intro))info.append(el('p',i.intro,'gg-owner-note'));
    if(role==='owner'){
     const p=people.find(c=>c.id===i.clientId);
     if(p)info.append(el('p',p.label,'muted'));
    }
    let video;
    const play=button('Guarda anteprima',()=>{
     const v=el('video');video=v;v.crossOrigin='use-credentials';v.controls=true;v.playsInline=true;v.preload='metadata';v.controlsList?.add('nodownload');v.src=exact(i.previewUrl,i.id,'preview');v.setAttribute('aria-label','Anteprima di '+i.title);play.replaceWith(v);
    });
    row.append(info,play);
    const notes=el('section',null,'gg-review-notes'),list=el('ul',null,'gg-assets');
    const sync=async()=>{
     try{const r=await call('/api/reviews/'+i.id+'/feedback');if(gone()||!notes.isConnected)return;
      list.replaceChildren();const lines=(r.items??[]).filter(n=>textNote(n.body));if(!lines.length)list.append(el('li','Nessuna nota per questa versione.','muted'));
      for(const n of lines){const line=el('li',null,'gg-review-note');const mark=marker(n.atSeconds);
       if(mark)line.append(button(mark,()=>{if(!video)play.click();if(video){if(video.readyState)video.currentTime=n.atSeconds;else video.addEventListener('loadedmetadata',()=>{video.currentTime=n.atSeconds;},{once:true});}}));
       line.append(el('p',n.body));list.append(line);}
     }catch{if(!gone())list.replaceChildren(el('li','Note non disponibili.','muted'));}
    };
    notes.hidden=true;notes.append(el('h5','Note su questa versione'),list);row.append(button('Apri note',async e=>{notes.hidden=!notes.hidden;e.currentTarget.textContent=notes.hidden?'Apri note':'Chiudi note';if(!notes.hidden)await sync();}),notes);
    if(role==='client'&&i.isLatest!==false&&!i.final){
     const area=el('textarea');area.placeholder='Scrivi cosa vorresti cambiare…';area.maxLength=1000;area.rows=3;area.setAttribute('aria-label','Richiesta di modifica');
     let sec;
     const at=button('Usa il momento del video',()=>{if(!video||!Number.isFinite(video.currentTime)){say('Apri il video e porta il cursore sulla scena.');return;}sec=Math.floor(video.currentTime);at.textContent='Minutaggio: '+marker(sec);});
     const send=button('Salva richiesta',async()=>{if(!textNote(area.value)||send.disabled)return;send.disabled=true;
      try{await call('/api/reviews/'+i.id+'/feedback',{body:area.value.trim(),...(sec!==undefined?{atSeconds:sec}:{})});if(gone())return;area.value='';sec=undefined;at.textContent='Usa il momento del video';await sync();}
      catch{fail();}finally{send.disabled=false;}
     },'gg-submit');
     notes.append(area,at,send);
    }
    const dp=exact(i.previewDownloadUrl,i.id,'preview-download');
    if(role==='client'&&i.previewDownloadEnabled&&dp)row.append(link('Scarica questa anteprima',dp));
    const dl=exact(i.downloadUrl,i.id,'original'),native=nextcloud(i.nativeLoginUrl);
    if(role==='client'&&i.originalEnabled&&dl&&native)row.append(link('Accedi al NAS',native),link('Scarica originale',dl));
    if(role==='owner'){
     const set=async(path,data)=>{
      if(running||gone())return;running=true;
      try{await call(path,data);if(!gone()){await loadCards();await loadInbox();}}
      catch{fail();}finally{running=false;drawAction();}
     };
     row.append(button(i.previewDownloadEnabled?'Rimuovi download anteprima':'Consenti download anteprima',()=>void set('/api/reviews/preview-download',{id:i.id,enabled:!i.previewDownloadEnabled})));
     if(i.isLatest!==false){
      if(!i.final&&!existingOnly)row.append(button('Aggiungi versione',()=>{previous=i;recipient=i.clientId;choice=null;drawPeople();drawAction();look.scrollIntoView({block:'start'});}));
      row.append(button(i.final?'Riapri revisione':'Segna come finale',()=>void set('/api/reviews/final',{id:i.id,enabled:!i.final})));
      if(i.final)row.append(button(i.originalEnabled?'Blocca download originale':'Sblocca originale',()=>{if(!i.originalEnabled&&!confirm('Consenti al cliente di scaricare il file originale?'))return;void set('/api/reviews/approve',{id:i.id,enabled:!i.originalEnabled});}));
     }
     row.append(button('Ritira revisione',()=>{if(confirm('Ritira l’anteprima e revoca il download dell’originale?'))void set('/api/reviews/revoke',{id:i.id});}));
    }
    cards.append(row);
   }
  }catch{fail();}
 }
 const look=el('section',null,'gg-browser'),side=el('aside',null,'gg-delivery-control');
 const dirName=el('h4','Scegli un video nel NAS'),kids=el('ul',null,'gg-assets'),pills=el('div',null,'gg-recipients');
 const order=el('div'),introDraft=el('textarea'),paging=button('Altri file',()=>void browse(true));paging.hidden=true;
 const again=button('Aggiorna elenco',()=>void browse());
 const back=button('← Indietro',()=>{if(running||!trail.length)return;folder=trail.pop();choice=null;void browse();});
 back.disabled=true;introDraft.placeholder='Messaggio per il cliente (facoltativo)';introDraft.maxLength=1000;introDraft.rows=3;introDraft.setAttribute('aria-label','Messaggio per il cliente');
 look.append(dirName,back,again,kids,paging);side.append(el('p','NUOVA REVISIONE','gg-kicker'),order,el('h4','Cliente'),pills);
 function drawPeople(){
  pills.replaceChildren();
  for(const p of people){
   const b=button(p.label,()=>{recipient=p.id;drawPeople();drawAction();},'gg-recipient');b.disabled=!!previous&&previous.clientId!==p.id;
   b.setAttribute('aria-pressed',String(recipient===p.id));pills.append(b);
  }
 }
 function preparationMeter(pre){
  const phase=pre?.phase??(pre?.state==='stale'?'stale':'queued');
  const copy={queued:'In coda: attendo che il Mac prenda in carico il video.','waiting-backup':'In coda: il backup Drive ha la precedenza.','waiting-storage':'In attesa: NAS, disco esterno o spazio non disponibili.','worker-offline':'In attesa: il Mac non ha risposto di recente.','preflight':'Controllo il file originale.','encoding':'Creo l’anteprima video.','uploading':'Carico l’anteprima sul NAS.','verifying':'Verifico l’anteprima sul NAS.','interrupted':'Il Mac non ha inviato aggiornamenti di recente.','error':'Preparazione non riuscita.','stale':'L’originale è cambiato: prepara una nuova anteprima.','ready':'Anteprima pronta.'}[phase];
  const box=el('section',null,'gg-prep-meter');box.setAttribute('role','status');
  box.append(el('strong',copy??'In coda: verifico lo stato.'));
  if(['preflight','encoding','uploading','verifying'].includes(phase)){
   const bar=el('progress');bar.max=100;bar.setAttribute('aria-label','Avanzamento della fase corrente');
   const pct=pre?.percent;
   if(typeof pct==='number'&&Number.isFinite(pct)&&pct>=0&&pct<=100){bar.value=pct;box.append(el('span',Math.round(pct)+'% di questa fase'));}
   box.append(bar);
   const eta=pre?.etaSeconds;
   if(typeof eta==='number'&&Number.isFinite(eta)&&eta>0){
    const sec=Math.ceil(eta),h=Math.floor(sec/3600),m=Math.floor(sec%3600/60),r=sec%60;
    const label=h?h+' h '+m+' min':m?m+' min '+r+' s':r+' s';
    box.append(el('small','Tempo stimato per questa fase: '+label));
   }else if(phase==='encoding'||phase==='uploading')box.append(el('small','Tempo stimato: in calcolo.'));
  }
  return box;
 }
 function drawAction(){
  order.replaceChildren(el('h4',choice?.label??'Scegli un video'));if(previous)order.append(el('p','Nuova versione di '+previous.title,'muted'),button('Annulla nuova versione',()=>{previous=null;drawPeople();drawAction();}));
  if(!choice)return;
  const pre=prepared?.originalId===choice.id?prepared:null;
  const proxy=pre?.state==='ready'&&id(pre.previewId)?{id:pre.previewId}:!preparationEnabled?siblingPreview(choice,assets):null;
  if(preparationEnabled&&!proxy){
   if(pre)order.append(preparationMeter(pre));
   const prepare=button(pre?.state==='queued'?(pre.phase==='error'?'Preparazione non riuscita':'Anteprima richiesta'):'Prepara anteprima',async()=>{
    if(!choice||running)return;const selected=choice.id;running=true;drawAction();
    try{const r=await call('/api/reviews/preparation',{originalId:selected});if(gone()||choice?.id!==selected)return;prepared=r;drawAction();if(r?.state==='queued')schedulePreparation();say('Preparazione richiesta. Nessun accesso è stato dato al cliente.');}
    catch{fail();}finally{running=false;drawAction();}
   },'gg-submit');
   prepare.disabled=running||pre?.state==='queued';order.append(prepare);
  }
  const submit=button('Metti in revisione',async()=>{
   if(!proxy||running||!id(recipient)||!confirm('Rendere l’anteprima visibile al cliente selezionato? L’originale resta bloccato.'))return;
   running=true;drawAction();
   try{await call('/api/reviews/create',{clientId:recipient,originalId:choice.id,previewId:proxy.id,title:(previous?.title??choice.label.replace(/\.mp4$/i,'')).slice(0,140),intro:introDraft.value.trim(),...(previous?{previousId:previous.id}:{})});if(!gone()){previous=null;introDraft.value='';drawPeople();await loadCards();await loadInbox();}say('Anteprima assegnata. Download originale bloccato.');}
   catch{fail();}finally{running=false;drawAction();}
  },'gg-submit');
  order.append(el('p',proxy?'Pronto: al cliente sarà mostrata solo l’anteprima.':pre?.state==='queued'?'Quando è pronta, puoi metterla in revisione.':preparationEnabled?'L’originale non sarà condiviso.':'Questo video è selezionato. Nessun accesso è stato dato. Per mandarlo in revisione serve la sua copia di anteprima.','muted'));
  submit.disabled=!proxy||!id(recipient)||running;order.append(introDraft,submit);
 }
 function schedulePreparation(){
  clearTimeout(preparationTimer);
  if(!gone()&&choice&&prepared?.state==='queued')preparationTimer=setTimeout(()=>void refreshPreparation(),['preflight','encoding','uploading','verifying'].includes(prepared?.phase)?9000:20000);
 }
 async function refreshPreparation(){
  if(!preparationEnabled||gone()||!choice)return;
  const selected=choice.id;
  try{const r=await call('/api/reviews/preparation');if(gone()||choice?.id!==selected)return;
   prepared=(r.items??[]).find(x=>x.originalId===selected)??null;drawAction();schedulePreparation();}
  catch{if(!gone()&&choice?.id===selected)schedulePreparation();}
 }
 async function browse(append=false){
  if(gone()||running)return;running=true;back.disabled=true;drawAction();
  try{
   const q={...(folder?{folder:folder.id}:{}),...(append&&more?{after:more}:{})};
   const r=await call('/api/nas/admin/browse',undefined,Object.keys(q).length?q:undefined);
   if(!Array.isArray(r?.items)||gone())return;
   assets=append?[...assets,...r.items]:r.items;more=id(r.next)?r.next:null;paging.hidden=!more;
   dirName.textContent=valid(r.label)?r.label:'NAS';
   kids.replaceChildren();
   if(choice&&!assets.some(x=>x.id===choice.id))choice=null;
   for(const row of assets.filter(x=>id(x?.id)&&valid(x.label)&&(x.kind==='folder'||isClip(x)))){
    const li=el('li',null,'gg-asset');
    const b=button(row.label,()=>{
     if(running)return;
     if(row.kind==='folder'){trail.push(folder);folder=row;choice=null;void browse();}
     else {choice=row;drawAction();void refreshPreparation();for(const btn of kids.querySelectorAll('button[aria-pressed]'))btn.setAttribute('aria-pressed',String(btn===b));}
    },'gg-asset-name');
    if(row.kind==='file')b.setAttribute('aria-pressed',String(choice?.id===row.id));
    b.prepend(el('span',row.kind==='folder'?'▰':'▸','gg-file-icon'));li.append(b);kids.append(li);
   }
  }catch{fail();}finally{running=false;back.disabled=!trail.length;drawAction();}
 }
 (async()=>{
  if(role==='owner'){
   if(!existingOnly){work.append(look,side);drawAction();}else work.remove();
   try{const r=await call('/api/admin/clients');if(gone())return;people=(r.clients??[]).filter(c=>c.active&&id(c?.id)&&valid(c.label));drawPeople();if(!existingOnly)await browse();}
   catch{fail();}
  }else work.remove();
  if(!gone()){await loadCards();await loadInbox();}
 })();
 return {destroy(){controller.abort();clearTimeout(preparationTimer);}};
}
