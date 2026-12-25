/* Owner-only document controls. No document data is bundled with the public code. */
const origin='https://accesso.ggproduzioni.it';
const validId=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const node=(tag,cls,t)=>{const a=document.createElement(tag);if(cls)a.className=cls;if(t!==undefined)a.textContent=t;return a};
const button=(t,cls,f)=>{const b=node('button',cls,t);b.type='button';b.addEventListener('click',f);return b};
const label=(s)=>typeof s==='string'&&s.trim()?s.trim().slice(0,200):'';
const boolValid=(valid,signal)=>valid()&&!signal?.aborted&&location.origin==='https://ggproduzioni.it'&&location.pathname.startsWith('/gestionale');
async function api(path,{body,signal,pdf=false}={}){
 const r=await fetch(origin+path,{credentials:'include',mode:'cors',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal,...(body===undefined?{}:{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)})});
 if(!r.ok)throw Error('Registro non disponibile');
 if(r.status===204&&!pdf)return null;
 const type=r.headers.get('content-type')?.split(';')[0]?.toLowerCase();
 if(type!==(pdf?'application/pdf':'application/json'))throw Error('Formato non disponibile');
 return pdf?r.blob():r.json();
}
async function owner(valid,signal){if(!boolValid(valid,signal))throw Error();const me=await api('/api/me',{signal});if(!boolValid(valid,signal)||me?.role!=='owner'||me.clientId!==null)throw Error('Accesso titolare necessario')}
export async function fetchPortalWorkflow(valid,signal,details=false){
 try{await owner(valid,signal)}catch{return null}
 const [q,i,c]=await Promise.all([api('/api/document-workflow?category=quote',{signal}),api('/api/document-workflow?category=invoice',{signal}),details?api('/api/admin/clients',{signal}).catch(()=>null):null]);
 if(!boolValid(valid,signal))return null;
 const clients=new Map((Array.isArray(c?.clients)?c.clients:[]).filter(x=>validId(x.id)&&label(x.label)).map(x=>[x.id,label(x.label)]));
 const clean=(rows,category)=>Array.isArray(rows)?rows.slice(0,300).filter(r=>r&&validId(r.id)&&label(r.title)&&r.title.length<=180&&['draft','awaiting_signature','signed','to_send','sent'].includes(r.lifecycle)).map(r=>({id:r.id,title:r.title,category,lifecycle:r.lifecycle,payment:['paid','unpaid'].includes(r.payment)?r.payment:null,clientId:validId(r.client_id)?r.client_id:null,client:clients.get(r.client_id)||null,attachmentId:validId(r.attachment_id)?r.attachment_id:null,revision:Number.isSafeInteger(r.revision)&&r.revision>=0?r.revision:null,createdAt:typeof r.created_at==='string'&&Number.isFinite(Date.parse(r.created_at))?r.created_at:null,updatedAt:typeof r.updated_at==='string'&&Number.isFinite(Date.parse(r.updated_at))?r.updated_at:null})):null;
 const quotes=clean(q?.items,'quote'),invoices=clean(i?.items,'invoice');if(!quotes||!invoices)throw Error('Registro incompleto');return [...quotes,...invoices];
}
const dateLabel=v=>{try{return new Intl.DateTimeFormat('it-IT',{dateStyle:'medium',timeZone:'Europe/Rome'}).format(new Date(v))}catch{return 'Non indicata'}};
function link(text,url,cls='secondary'){const a=node('a',cls,text);a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a}
export function workflowControls(s,data,{valid=()=>true,signal}={}){
 const toolbar=node('div','portal-doc-actions'),login=link('Apri area clienti','/area-clienti/'),reload=button('Aggiorna elenco','secondary',()=>void refresh()); toolbar.append(login,reload);
 const feedback=node('p','intuitive-note portal-doc-feedback');feedback.setAttribute('role','status');
 const container=node('div','portal-doc-list');s.append(toolbar,feedback,container);
 let rows=data,busy=false;
 const alive=()=>boolValid(valid,signal)&&s.isConnected;
 const say=t=>{if(alive())feedback.textContent=t};
 async function refresh(expectRemoved=null){
  if(busy||!alive())return;busy=true;reload.disabled=true;s.dataset.portalBusy='true';
  try{const fresh=await fetchPortalWorkflow(valid,signal,true);if(!alive())return;if(!Array.isArray(fresh)){rows=null;draw();say('Accedi all’area clienti come titolare, poi aggiorna questo elenco.');return}rows=fresh;draw();say(expectRemoved?rows.some(r=>r.id===expectRemoved.id&&r.category===expectRemoved.category)?'Eliminazione non confermata: la scheda è ancora presente.':'Bozza eliminata dal registro. Nessun PDF è stato rimosso.':'Elenco aggiornato.')}catch{say('Impossibile aggiornare il registro. Riprova.')}finally{busy=false;reload.disabled=false;delete s.dataset.portalBusy}
 }
 function draw(){
  container.replaceChildren();if(!Array.isArray(rows)){container.append(node('p','intuitive-note','Per caricare le bozze e aprire i PDF, accedi all’area clienti con il profilo titolare in una nuova scheda, poi premi Aggiorna elenco.'));return}
  const labels={draft:['Bozza','yellow'],awaiting_signature:['Da firmare','yellow'],signed:['Firmato','green'],to_send:['Da inviare','red'],sent:['Invio registrato','green']};
  for(const [category,title] of [['quote','Preventivi'],['invoice','Fatture e bozze del portale']]){
   const section=node('section','intuitive-section portal-doc-section'),group=rows.filter(r=>r.category===category);section.append(node('h2','intuitive-title',title),node('p','intuitive-note',group.length+' schede · '+group.filter(r=>r.lifecycle==='draft').length+' bozze'));
   if(!group.length)section.append(node('p','owner-empty','Nessuna scheda disponibile.'));
   for(const r of group){
    const [state,tone]=r.lifecycle==='sent'&&r.payment==='unpaid'?['Da saldare','red']:r.lifecycle==='sent'&&r.payment==='paid'?['Saldo registrato','green']:labels[r.lifecycle];
    const record=node('article','record-card portal-doc-card'),header=node('div','record-top'),info=node('div');info.append(node('h3','',r.title),node('small','',r.client||'Cliente non disponibile'));header.append(info,node('span','semantic-pill tone-'+tone,state));record.append(header);
    const meta=node('p','intuitive-note',r.attachmentId?'PDF collegato':'Nessun PDF collegato: solo scheda di gestione.');record.append(meta);
    const controls=node('div','portal-doc-actions'),detail=node('div','portal-doc-detail');detail.hidden=true;detail.append(node('p','', 'Cliente: '+(r.client||'non disponibile')),node('p','','Stato: '+state),node('p','',r.createdAt?'Creata: '+dateLabel(r.createdAt):r.updatedAt?'Aggiornata: '+dateLabel(r.updatedAt):'Data non indicata'),node('p','',r.attachmentId?'Documento collegato: PDF privato':'Non esiste un PDF associato alla scheda.'));
    const view=button('Vedi','secondary',()=>{detail.hidden=!detail.hidden;view.setAttribute('aria-expanded',String(!detail.hidden));view.textContent=detail.hidden?'Vedi':'Chiudi dettagli'});view.setAttribute('aria-expanded','false');controls.append(view);
    if(r.attachmentId&&r.clientId){
     const pdfAction=button('Apri PDF','secondary',()=>void pdf(false)),download=button('Scarica PDF','secondary',()=>void pdf(true));controls.append(pdfAction,download);
     async function pdf(save){
      if(busy||!alive())return;busy=true;s.dataset.portalBusy='true';pdfAction.disabled=download.disabled=true;
      let popup=null;if(!save){try{popup=window.open('about:blank','_blank');if(popup)popup.opener=null}catch{}}
      try{await owner(valid,signal);const blob=await api('/api/drive/documents/pdf',{body:{clientId:r.clientId,category:r.category,fileId:r.attachmentId},signal,pdf:true});if(!alive()){popup?.close();return}const url=URL.createObjectURL(blob),a=link(save?'Scarica PDF pronto':'Apri PDF pronto',url);const filename=(r.title.replace(/[\\/:*?"<>|]/g,'_').replace(/\.pdf$/i,'')||'documento')+'.pdf';if(save)a.download=filename;controls.append(a);if(save)a.click();else if(popup&&!popup.closed)popup.location.replace(url);else say('PDF pronto: premi Apri PDF pronto.');setTimeout(()=>{URL.revokeObjectURL(url);a.remove()},300000)}
      catch{popup?.close();say('PDF non disponibile: verifica che il file sia ancora collegato e accessibile nell’area clienti.')}finally{busy=false;pdfAction.disabled=download.disabled=false;delete s.dataset.portalBusy}
     }
    }
    if(r.lifecycle==='draft'&&r.revision!==null&&r.clientId){
     const discard=button('Elimina bozza','secondary portal-doc-delete',async()=>{
      if(busy||!alive()||!window.confirm('Eliminare la scheda in bozza «'+r.title+'»? Il PDF su Drive, se collegato, non sarà toccato. Nessuna fattura elettronica viene cancellata.'))return;
      busy=true;s.dataset.portalBusy='true';discard.disabled=true;
      try{await owner(valid,signal);await api('/api/document-workflow/discard',{body:{id:r.id,revision:r.revision},signal});busy=false;if(alive())await refresh(r)}
      catch{say('Bozza non eliminata: potrebbe essere cambiata. Aggiorna l’elenco.')}finally{busy=false;discard.disabled=false;delete s.dataset.portalBusy}
     });controls.append(discard);
    }
    record.append(controls,detail);section.append(record);
   }container.append(section);
  }
 }
 draw();
}
function driveURL(raw){try{const u=new URL(raw);return u.protocol==='https:'&&u.hostname==='drive.google.com'&&!u.username&&!u.password&&!u.port&&/^\/file\/d\/[A-Za-z0-9_-]+\/view$/.test(u.pathname)?u.origin+u.pathname:null}catch{return null}}
const normalize=v=>String(v||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
export function fiscalDocumentControls(sheet,r,allowed=new Set()){
 const box=node('div','portal-doc-actions'),m=String(r.number).match(/^(\d{4})\/(\d{1,5})$/);
 if(!m)return box;
 const year=m[1],number=Number(m[2]),customer=normalize(r.customer);
 const docs=(sheet?.documents||[]).filter(x=>allowed.has(x.id)&&driveURL(x.url)&&customer.length>=5&&customer!=='daconfermare'&&new RegExp('^'+year+'\\s*[-–—]\\s*Fattura(?: emessa)? n\\.\\s*0*'+number+'\\s*[-–—]','i').test(x.title)&&normalize(x.title.split(/[-–—]/).slice(2).join('')).includes(customer));
 if(docs.length===1){const d=docs[0],url=driveURL(d.url);box.append(link('Apri PDF di cortesia',url));const fileId=new URL(url).pathname.split('/')[3];try{const dl=new URL(d.downloadUrl);if(dl.origin==='https://drive.google.com'&&dl.pathname==='/uc'&&dl.searchParams.get('export')==='download'&&dl.searchParams.get('id')===fileId)box.append(link('Scarica PDF', 'https://drive.google.com/uc?export=download&id='+encodeURIComponent(fileId)))}catch{}}
 const month=Number(String(r.date).slice(5,7)),quarter=month>=1&&month<=12?Math.ceil(month/3):0;
 const arc=(sheet?.archiveFiles||[]).find(x=>x.id==='archive_q'+quarter+'_'+year&&driveURL(x.url));if(arc)box.append(link('Apri archivio XML · T'+quarter,driveURL(arc.url)));
 if(!docs.length)box.append(node('small','intuitive-note',arc?'PDF individuale non verificato; l’originale è nell’archivio trimestrale.':'PDF individuale non disponibile nell’archivio collegato.'));
 return box;
}
