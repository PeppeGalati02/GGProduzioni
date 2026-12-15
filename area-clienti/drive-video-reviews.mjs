const origin='https://ggproduzioni.it';
const wasId=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(x);
export function videoUrl(url,format='view'){
 try{
  const u=new URL(url),m=/^\/file\/d\/([a-zA-Z0-9_-]{1,128})\/view$/.exec(u.pathname);
  return u.origin==='https://drive.google.com'&&m&&!u.username&&!u.password&&!u.search&&!u.hash?
   'https://drive.google.com/file/d/'+m[1]+'/'+(format==='embed'?'preview':'view'):null;
 }catch{return null;}
}
export function parseMinute(s){
 if(typeof s!=='string')return null;const p=/^(\d{1,4}):([0-5]\d)$/.exec(s.trim());
 return p?Number(p[1])*60+Number(p[2]):null;
}
export function parseReviewTiming(value){
 const s=value.trim();if(!s)return {};
 const points=s.split(/\s*[-–—]\s*/);if(points.length>2)return null;
 const atSeconds=parseMinute(points[0]);if(atSeconds===null)return null;
 if(points.length===1)return {atSeconds};
 const endSeconds=parseMinute(points[1]);return endSeconds===null||endSeconds<=atSeconds?null:{atSeconds,endSeconds};
}
const showTime=n=>Math.floor(n/60)+':'+String(n%60).padStart(2,'0');
const el=(tag,txt,c)=>{const a=document.createElement(tag);if(txt)a.textContent=txt;if(c)a.className=c;return a;};
const btn=(txt,f,c='ghost')=>{const b=el('button',txt,c);b.type='button';b.onclick=f;return b;};
const aLink=(txt,url)=>{const a=el('a',txt,'ghost');a.href=url;a.rel='noopener noreferrer';a.target='_blank';return a;};
const titleFor={assigning:'In preparazione',review:'In revisione',final:'Finale · scaricamento bloccato',released:'Consegnato · download abilitato',check:'Accesso da verificare'};
const problems={
 'client-account':'Il cliente deve avere un profilo attivo con email verificata.',
 'drive-denied':'Drive non ha concesso l’operazione. Controlla che l’email del cliente abbia un account Google e che la condivisione esterna sia consentita.',
 'unexpected-permissions':'Il video ha già altri accessi su Drive. Scegli un file privato riservato a questo cliente.',
 'link-drive':'Collega prima Google Drive dal pannello del titolare.',
 'different-video':'Il contenuto del video su Drive è cambiato.',
 'restriction-not-verified':'Drive non ha confermato il permesso di download.',
 'not-owned-video':'Scegli un video privato di cui il tuo account Drive è proprietario.',
 'reserved':'Questo file è già in uso in una revisione.',
 'verify-assignment':'Non ho potuto verificare l’accesso. Nessuna consegna è stata segnata come riuscita.'
};
export function mountDriveVideoReviews({container,role,request}){
 const owner=role==='owner',ac=new AbortController(),gone=()=>ac.signal.aborted;
 let file=null,clients=[],pick=null,pickId='',previous=null,busy=false;
 let folders=[],all=false,folderIndex=false,next=null,navTurn=0,listing=false,rows=[],pendingFile='',hasCatalog=false;
 const msg=el('p',null,'muted'),list=el('section',null,'gg-review-cards'),work=el('div',null,'gg-delivery-layout'),compose=el('details',null,'gg-review-compose');
 msg.setAttribute('role','status');
 container.classList.add('gg-reviews-clean');container.replaceChildren(el('h3','Revisioni'),msg);if(owner){compose.append(el('summary','Nuova revisione'),work);container.append(compose);}container.append(list);
 const call=(tail,body)=>request('/api/reviews-drive'+tail,{body,signal:ac.signal});
 const say=x=>{if(!gone())msg.textContent=x;};
 const fail=e=>say(problems[e?.reason||e?.message]||'Operazione non confermata da Drive. Nessuna nuova consegna segnata come riuscita.');
 const pickerBox=el('div',null,'gg-browser'),side=el('aside',null,'gg-delivery-control');
 const recipient=el('select');recipient.setAttribute('aria-label','Seleziona il cliente');
 const summary=el('p','Nessun video selezionato','gg-review-selected'),context=el('p',null,'muted');
 const draft=el('textarea');draft.maxLength=1000;draft.rows=3;draft.placeholder='Messaggio per il cliente (facoltativo)';draft.setAttribute('aria-label','Messaggio per il cliente');
 const pickerWrap=el('section',null,'gg-drive-picker-wrap');pickerWrap.hidden=true;
 const pickerLoading=el('p','Apertura del selettore…','gg-drive-picker-loading');pickerLoading.setAttribute('role','status');
 const openPicker=(fileId='')=>{
  if(pick||busy)return;
  pickId=wasId(fileId)?fileId:'';pickerWrap.classList.toggle('gg-drive-picker-compact',!!pickId);
  pick=el('iframe');pick.title=wasId(fileId)?'Autorizza il video scelto':'Scegli un video in Google Drive';pick.src='/area-clienti/revisione-drive/?ui=mobile-fit'+(wasId(fileId)?'&video='+encodeURIComponent(fileId):'');pick.referrerPolicy='strict-origin-when-cross-origin';pick.className='gg-drive-picker-frame';pick.hidden=true;
  pickerLoading.hidden=false;pickerWrap.replaceChildren(pickerLoading,pick);pickerWrap.hidden=false;choose.hidden=true;close.hidden=!!pickId;
 };
 const choose=btn('Aggiungi da Google Drive',()=>openPicker());
 const resetPicker=()=>{
  pick?.remove();pick=null;pickId='';pickerWrap.hidden=true;choose.hidden=false;close.hidden=true;
 };
 const close=btn('Chiudi selettore',resetPicker);
 close.hidden=true;
 const currentFolder=()=>folders.at(-1)??null;
 const path=el('p','Il mio Drive','gg-review-path'),browseInfo=el('p',null,'muted');
 browseInfo.setAttribute('role','status');
 const files=el('ul',null,'gg-assets'),toolbar=el('div',null,'gg-drive-toolbar');
 const back=btn('← Indietro',()=>{if(!folders.length)return;folders.pop();void browse();});
 const reload=btn('Aggiorna elenco',()=>void browse());
 const allFiles=btn('Video già autorizzati',()=>{folders=[];folderIndex=false;all=!all;allFiles.textContent=all?'Torna alle cartelle':'Video già autorizzati';void browse();});
 const more=btn('Altri file',()=>void browse(true));more.hidden=true;
 const everyFolder=btn('Tutte le cartelle',()=>{folders=[];all=false;folderIndex=!folderIndex;everyFolder.textContent=folderIndex?'Torna alla radice':'Tutte le cartelle';allFiles.textContent='Video già autorizzati';void browse();});everyFolder.hidden=true;
 const linkCatalog=btn('Mostra tutte le cartelle di Drive',async()=>{
  if(linkCatalog.disabled)return;linkCatalog.disabled=true;
  try{
   const r=await request('/api/drive/owner/catalog-start',{body:{},signal:ac.signal}),u=new URL(r.url);
   const scopes=new Set((u.searchParams.get('scope')||'').split(' '));
   if(u.origin!=='https://accounts.google.com'||u.pathname!=='/o/oauth2/v2/auth'||u.searchParams.get('redirect_uri')!=='https://accesso.ggproduzioni.it/api/drive/owner/callback'||!scopes.has('https://www.googleapis.com/auth/drive.metadata.readonly')||[...scopes].some(x=>!['openid','email','https://www.googleapis.com/auth/userinfo.email','https://www.googleapis.com/auth/drive.metadata.readonly'].includes(x)))throw Error('catalog');
   location.assign(u.href);
  }catch(e){fail(e);linkCatalog.disabled=false;}
 });linkCatalog.hidden=true;
 const disconnect=btn('Scollega elenco completo',async()=>{
  if(disconnect.disabled||!confirm('Tornare alla vista dei soli file già autorizzati? Non modifica i video condivisi.'))return;
  disconnect.disabled=true;
  try{await request('/api/drive/owner/catalog-disconnect',{body:{},signal:ac.signal});hasCatalog=false;folders=[];folderIndex=false;all=false;await browse();}
  catch(e){fail(e);}finally{disconnect.disabled=false;}
 });disconnect.hidden=true;
 const driveOptions=el('details',null,'gg-review-options'),extraDrive=el('div',null,'gg-drive-toolbar');
 driveOptions.append(el('summary','Opzioni Drive'),extraDrive);extraDrive.append(reload,everyFolder,allFiles,linkCatalog,disconnect,choose);
 toolbar.append(back,driveOptions);back.disabled=true;
 async function chooseFile(id){
  if(gone()||busy)return;resetPicker();busy=true;file=null;pendingFile='';say('');update();
  try{
   const r=await call('/inspect',{fileId:id});
   if(r?.file?.id!==id||typeof r.file.name!=='string')throw Error('inspect');
   file=r.file;say('Video selezionato. Nessun accesso ancora assegnato.');
  }catch(e){file=null;if(hasCatalog&&e?.reason==='drive-denied'){pendingFile=id;say('');}else fail(e);}finally{busy=false;update();if(!gone()){drawFiles();if(pendingFile)openPicker(pendingFile);}}
 }
 function drawFiles(){
  files.replaceChildren();back.disabled=listing||!folders.length;more.hidden=!next;more.disabled=listing;
  for(const x of rows){
   const li=el('li',null,'gg-asset');
   const b=btn(x.label,()=>{
    if(listing||busy)return;
    if(x.kind==='folder'){folderIndex=false;folders.push(x);void browse();}
    else void chooseFile(x.id);
   },'gg-asset-name');
   if(x.kind==='file')b.setAttribute('aria-pressed',String(file?.id===x.id||pendingFile===x.id));
   b.prepend(el('span',x.kind==='folder'?'▰':'▸','gg-file-icon'));li.append(b);files.append(li);
  }
  path.textContent=all?'Video già autorizzati':folderIndex?'Tutte le cartelle':currentFolder()?.label??'Il mio Drive';
 }
 async function browse(append=false){
  if(gone()||!owner||append&&!next)return;
  const my=++navTurn;listing=true;more.disabled=true;back.disabled=true;
  const curr=currentFolder(),after=append?next:null;
  if(!append){rows=[];next=null;drawFiles();}
  browseInfo.textContent='Caricamento…';
  try{
   const r=await call('/browse',{...(curr?{folder:curr.id}:{}),...(all?{all:true}:{}),...(after?{after}:{}),...(folderIndex?{folderIndex:true}:{})});
   if(gone()||my!==navTurn)return;
   hasCatalog=r.catalog===true;linkCatalog.hidden=hasCatalog||r.catalogAvailable!==true;disconnect.hidden=!hasCatalog;everyFolder.hidden=!hasCatalog;
   const safe=(Array.isArray(r?.items)?r.items:[]).filter(x=>wasId(x?.id)&&typeof x.label==='string'&&['folder','file'].includes(x.kind));
   rows=[...new Map([...rows,...safe].map(x=>[x.id,x])).values()];
   next=typeof r.next==='string'&&/^[!-~]{1,1024}$/.test(r.next)?r.next:null;
   browseInfo.textContent=rows.length?'':'Qui non ci sono video o sottocartelle.';
  }catch(e){if(!gone()&&my===navTurn)browseInfo.textContent=e?.reason==='link-drive'?'Collega Google Drive dal pannello del titolare.':'Elenco non disponibile. Puoi scegliere un video con «Aggiungi da Google Drive».';}
  finally{if(!gone()&&my===navTurn){listing=false;drawFiles();}}
 }

 const cancelVersion=btn('Annulla nuova versione',()=>{previous=null;recipient.disabled=false;update();});cancelVersion.hidden=true;
 const send=btn('Metti in revisione',async()=>{
  if(!file||!wasId(recipient.value)||busy||!confirm('Assegnare questo video al cliente selezionato? Su Drive il download resterà bloccato.'))return;
  busy=true;update();
  try{
   await call('/assign',{fileId:file.id,clientId:recipient.value,title:(previous?.title||file.name.replace(/\.[^.]{1,8}$/,'')).slice(0,140),intro:draft.value.trim(),confirm:true,...(previous?{previousId:previous.id}:{})});
   file=null;previous=null;draft.value='';recipient.disabled=false;recipient.value='';compose.open=false;say('Video disponibile in Revisioni per il cliente. Download bloccato.');await refresh();
  }catch(e){fail(e);}finally{busy=false;update();}
 },'gg-submit');
 function update(){
  summary.textContent=file?.name||'Nessun video selezionato';context.textContent=previous?'Nuova versione di '+previous.title:'';
  cancelVersion.hidden=!previous;send.disabled=busy||!file||!wasId(recipient.value);
 }
 recipient.onchange=update;
 if(owner){
  pickerBox.append(el('h4','1. Scegli il video'),path,toolbar,browseInfo,files,more,close,pickerWrap);
  const clientLabel=el('label','Cliente');clientLabel.append(recipient);
  side.append(el('h4','2. Assegna la revisione'),summary,context,cancelVersion,clientLabel,draft,send);
  work.append(pickerBox,side);update();
 }
 const handle=async(e)=>{
  if(gone()||!owner||e.origin!==origin||!pick||e.source!==pick.contentWindow)return;
  if(e.data?.kind==='gg-drive-video-picker-ready'){pick.hidden=false;pickerLoading.hidden=true;return;}
  if(e.data?.kind==='gg-drive-video-picker-dialog'&&typeof e.data.open==='boolean'){
   pick.classList.toggle('gg-drive-picker-expanded',e.data.open);close.hidden=!!pickId&&!e.data.open;if(e.data.open)pickerWrap.scrollIntoView({block:'start'});return;
  }
  if(e.data?.kind==='gg-drive-video-picker-status'&&pickId&&typeof e.data.text==='string'&&e.data.text.length<160){say(e.data.text);return;}
  if(e.data?.kind!=='gg-drive-video-picker'||!wasId(e.data.fileId)||busy||(pickId&&e.data.fileId!==pickId))return;
  pendingFile='';await chooseFile(e.data.fileId);
  if(!hasCatalog){folders=[];all=true;allFiles.textContent='Torna alle cartelle';void browse();}
 };
 window.addEventListener('message',handle,{signal:ac.signal});
 async function refresh(){
  try{
   const result=await call('');if(gone())return;
   list.replaceChildren();
   const items=Array.isArray(result?.items)?result.items:[];
   if(!items.length){if(owner)compose.open=true;list.append(el('p','Nessun video in revisione.','muted'));return;}
   for(const i of items){
    if(!wasId(i.id)||typeof i.title!=='string'||!titleFor[i.state])continue;
    const row=el('article',null,'gg-browser gg-review-card');
    const info=el('section');info.append(el('h4',i.title+' · V'+i.version),el('span',i.isLatest===false&&i.state==='review'?'Versione precedente':titleFor[i.state],'gg-badge'));
    if(owner){const c=clients.find(c=>c.id===i.clientId);if(c)info.append(el('p',c.label,'muted'));}
    if(i.intro)info.append(el('p',i.intro,'gg-owner-note'));
    row.append(info);
    const viewer=el('section');
    if(['review','final','released'].includes(i.state)){
     viewer.className='gg-drive-watch';
     const loading=el('p','Verifica accesso al video…','muted');loading.setAttribute('role','status');
     viewer.append(loading);
     let requesting=false;
     const loadLink=async()=>{
      if(requesting||gone()||!viewer.isConnected)return;
      requesting=true;viewer.replaceChildren(loading);
      try{
       const r=await call('/play',{id:i.id}),u=videoUrl(r?.url);
       if(gone()||!viewer.isConnected)return;
       if(!u)throw Error('bad-url');
       const open=aLink('Guarda il video',u);open.classList.add('gg-drive-watch-link');
       const hint=el('p','Si apre su Google Drive.','muted');
       viewer.replaceChildren(open,hint);
       if(!owner&&i.originalEnabled&&r.downloadEnabled)viewer.append(aLink('Scarica originale su Drive',u));
      }catch(e){if(!gone()&&viewer.isConnected){fail(e);viewer.replaceChildren(btn('Riprova accesso al video',loadLink));}}
      finally{requesting=false;}
     };
     if(typeof IntersectionObserver==='function'){
      const ob=new IntersectionObserver(events=>{if(events.some(e=>e.isIntersecting)){ob.disconnect();void loadLink();}},{rootMargin:'240px'});
      ac.signal.addEventListener('abort',()=>ob.disconnect(),{once:true});
      ob.observe(viewer);
     }else queueMicrotask(()=>void loadLink());
     row.append(viewer);
    }
    const noteTitle=(count,open,replies)=>!count?'Note e modifiche':owner?'Note e modifiche · '+(open?open+' da fare':'tutte fatte'):'Note e modifiche · '+count+(replies?' · '+replies+(replies===1?' risposta':' risposte'):'');
    const notes=el('details',null,'gg-review-notes'),noteSummary=el('summary',noteTitle(i.noteCount,i.openNoteCount,i.replyCount)),entries=el('ul',null,'gg-review-note-list');
    const noteStatus=el('p',null,'muted');noteStatus.setAttribute('role','status');
    async function readNotes(){
     const p=await call('/notes',{id:i.id});if(gone())return;
     const results=Array.isArray(p?.items)?p.items:[];
     entries.replaceChildren();
     const openCount=results.filter(n=>!n.done).length;
     noteSummary.textContent=noteTitle(results.length,openCount,results.filter(n=>n.replyBody).length);
     for(const n of results){
      const li=el('li',null,'gg-review-note'+(n.done?' gg-note-done':''));
      const label=Number.isInteger(n.atSeconds)&&n.atSeconds>=0?showTime(n.atSeconds)+(Number.isInteger(n.endSeconds)&&n.endSeconds>n.atSeconds?'–'+showTime(n.endSeconds):''):'Tutto il video';
      const top=el('div',null,'gg-note-meta');top.append(el('strong',label),el('span',n.done?'Fatta':'Da fare','gg-badge'));li.append(top,el('p',n.body));
      if(wasId(n.screenshotFileId))li.append(aLink('Apri screenshot','https://drive.google.com/file/d/'+encodeURIComponent(n.screenshotFileId)+'/view'));
      if(typeof n.replyBody==='string'&&n.replyBody.trim()){
       const answer=el('section',null,'gg-note-reply');answer.append(el('strong','Risposta di GG Produzioni'),el('p',n.replyBody));li.append(answer);
      }
      if(owner&&wasId(n.id)&&['review','final','released'].includes(i.state)){
       const actions=el('div',null,'gg-note-actions');
       const reply=el('details',null,'gg-reply-box'),f=el('form'),label=el('label','Risposta al cliente'),body=el('textarea');
       body.rows=3;body.maxLength=1000;body.required=true;body.value=n.replyBody||'';label.append(body);
       const sendReply=el('button','Pubblica risposta','gg-submit'),feedback=el('p',null,'muted');sendReply.type='submit';feedback.setAttribute('role','status');
       f.append(label,sendReply,feedback);reply.append(el('summary',n.replyBody?'Modifica risposta':'Rispondi'),f);actions.append(reply);
       f.onsubmit=async ev=>{ev.preventDefault();if(sendReply.disabled||!body.value.trim())return;
        feedback.textContent='';sendReply.disabled=true;
        try{await call('/note-reply',{id:i.id,noteId:n.id,body:body.value.trim()});reply.open=false;noteStatus.textContent='Risposta pubblicata in Revisioni.';await readNotes();}
        catch(e){feedback.textContent='Risposta non confermata. Riprova.';fail(e);}finally{sendReply.disabled=false;}
       };
       const toggle=btn(n.done?'Riapri':'Segna come fatta',async()=>{
        if(toggle.disabled)return;toggle.disabled=true;
        try{await call('/note-status',{id:i.id,noteId:n.id,done:!n.done});await readNotes();}
        catch(e){fail(e);toggle.disabled=false;}
       });actions.append(toggle);li.append(actions);
      }
      entries.append(li);
     }
     if(!entries.childNodes.length)entries.append(el('li','Nessuna nota per questa versione.','muted'));
    }
    notes.append(noteSummary,entries,noteStatus);
    if(!owner&&i.state==='review'&&i.isLatest!==false){
     const f=el('form',null,'gg-note-form'),when=el('label','Minutaggio'),time=el('input');time.placeholder='00:42 o 00:42–00:46';time.maxLength=21;when.append(time,el('small','Lascia vuoto per tutto il video.','muted'));
     const what=el('label','Cosa vuoi cambiare?'),body=el('textarea');body.maxLength=1000;body.required=true;body.rows=3;body.placeholder='Es. Taglia la pausa prima del parlato';what.append(body);
     const shot=el('details',null,'gg-review-options'),shotLabel=el('label','Link privato da Google Drive'),shotUrl=el('input');shotUrl.type='url';shotUrl.maxLength=320;shotUrl.placeholder='https://drive.google.com/…';shotLabel.append(shotUrl,el('small','Su Drive dai accesso a GG Produzioni, senza rendere lo screenshot pubblico.','muted'));shot.append(el('summary','Aggiungi uno screenshot (facoltativo)'),shotLabel);
     const save=el('button','Invia modifica','gg-submit');save.type='submit';f.append(when,what,shot,save);
     f.onsubmit=async ev=>{
      ev.preventDefault();if(save.disabled||!body.value.trim())return;
      const timing=parseReviewTiming(time.value),screenshot=shotUrl.value.trim();
      if(!timing){noteStatus.textContent='Scrivi un minuto come 00:42 o un intervallo come 00:42–00:46.';return;}
      if(screenshot){
       let u;try{u=new URL(screenshot);}catch{}
       if(!u||u.origin!=='https://drive.google.com'||u.username||u.password||u.hash||!/^\/file\/d\/[A-Za-z0-9_-]{1,128}\/view\/?$/.test(u.pathname)||Array.from(u.searchParams.keys()).some(k=>k!=='usp')){noteStatus.textContent='Incolla il link al file dello screenshot su Google Drive.';return;}
      }
      noteStatus.textContent='';save.disabled=true;
      try{await call('/note',{id:i.id,body:body.value.trim(),...timing,...(screenshot?{screenshot}:{})});f.reset();shot.open=false;noteStatus.textContent='Modifica inviata.';await readNotes();}
      catch(e){noteStatus.textContent='La modifica non è stata salvata. Riprova.';fail(e);}finally{save.disabled=false;}
     };
     notes.append(f);
    }
    notes.ontoggle=()=>{if(notes.open)void readNotes().catch(fail);};
    row.append(notes);
    if(owner&&['review','final','released'].includes(i.state)){
     const controls=el('div',null,'gg-review-actions');
     const action=(path,body,message)=>async()=>{
      if(busy||!confirm(message))return;busy=true;update();
      try{await call(path,{id:i.id,confirm:true,...body});await refresh();say('Modifica confermata da Drive.');}catch(e){fail(e);}finally{busy=false;update();}
     };
     if(i.isLatest!==false&&i.state==='review'){
      controls.append(btn('Aggiungi nuova versione',()=>{previous=i;file=null;recipient.value=i.clientId;recipient.disabled=true;compose.open=true;update();compose.scrollIntoView({block:'start'});},'gg-submit'),btn('Segna come finale',action('/final',{enabled:true},'Segnare questa versione come finale? Il download resterà bloccato.')));
     }
     if(i.isLatest!==false&&i.state==='final')controls.append(btn('Sblocca originale',action('/download',{enabled:true},'Consentire al cliente di scaricare questo file?')));
     if(i.isLatest!==false&&i.state==='released')controls.append(btn('Blocca download',action('/download',{enabled:false},'Bloccare i download futuri di questo file?')));
     const more=el('details',null,'gg-review-options');more.append(el('summary','Altre azioni'),btn('Ritira revisione',action('/withdraw',{},'Revocare l’accesso Drive assegnato a questo cliente?')));controls.append(more);row.append(controls);
    }
    list.append(row);
   }
  }catch(e){fail(e);}
 }
 void (async()=>{
  if(owner){
   try{
    const p=await request('/api/admin/clients',{signal:ac.signal});
    clients=(p?.clients??[]).filter(c=>c.active&&wasId(c.id)&&typeof c.label==='string');
    const empty=el('option','Scegli un cliente');empty.value='';recipient.replaceChildren(empty);
    for(const c of clients){const opt=el('option',c.label);opt.value=c.id;recipient.append(opt);}
   }catch(e){fail(e);}
  }
  if(owner)void browse();
  await refresh();
 })();
 return ()=>{ac.abort();pick?.remove();container.replaceChildren();};
}
