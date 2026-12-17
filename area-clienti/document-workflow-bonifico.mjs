const ident=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const text=x=>typeof x==='string'&&x.trim().length>0;
const el=(tag,copy,cls)=>{const a=document.createElement(tag);if(copy)a.textContent=copy;if(cls)a.className=cls;return a;};
const btn=(label,action,cls='ghost')=>{const b=el('button',label,cls);b.type='button';b.onclick=action;return b;};
const state={
 draft:'Bozza',awaiting_signature:'Da firmare',signed:'Firma registrata',
 to_send:'Da inviare',sent:'Invio registrato',unpaid:'Da saldare',paid:'Saldo registrato'
};
const quoteFilters=[['all','Tutti'],['draft','Bozze'],['awaiting_signature','Da firmare'],['signed','Firmati']];
const invoiceFilters=[['all','Tutte'],['draft','Bozze'],['to_send','Da inviare'],['unpaid','Da saldare'],['paid','Saldate']];
const root='/api/document-workflow';
export function mountDocumentWorkflow({container,category,request,role='owner',openDrive,offerEnabled=false,compact=false}){
 if(role!=='owner'||!['quote','invoice'].includes(category))return null;
 const ctrl=new AbortController(),gone=()=>ctrl.signal.aborted;
 const call=(path,body,query)=>request(path,{body,query,signal:ctrl.signal});
 const quotes=category==='quote',label=quotes?'preventivo':'fattura';
 const host=el('section',null,'gg-workboard'),hero=el('header',null,'gg-workboard-hero'), tools=el('div',null,'gg-inline');
 const details=el('div'),selection=el('nav',null,'gg-workboard-states'), records=el('ul',null,'gg-assets'), result=el('p',null,'muted');
 result.setAttribute('role','status');selection.setAttribute('aria-label','Filtri dello stato');
 const intro=el('div');intro.append(el('p','SCRIVANIA TITOLARE','gg-kicker'),el('h3',quotes?'I tuoi preventivi':'Le tue fatture'),el('p',quotes?'Dalla bozza alla firma, per cliente.':'Dalla copia di cortesia al saldo.','muted'));
 const create=btn('Crea scheda di gestione',showNew,'gg-submit');
 tools.append(create);if(openDrive)tools.append(btn('PDF da Drive',()=>openDrive()));
 hero.append(intro,tools);if(!compact)host.append(hero);else host.classList.add('gg-quote-register');host.append(selection,result,details,records);container.prepend(host);
 let current='all',all=[],clients=[],chosen=null,active=false,detailGeneration=0;
 function say(x){if(!gone())result.textContent=x;}
 const client=id=>clients.find(x=>x.id===id);
 const status=r=>r.lifecycle==='sent'?r.payment||'unpaid':r.lifecycle;
 async function refresh(forced,{reveal=false}={}){
  try{
   const r=await call(root,undefined,{category});
   if(gone())return;
   all=(Array.isArray(r?.items)?r.items:[]).filter(x=>ident(x.id)&&ident(x.client_id)&&text(x.title)&&typeof x.lifecycle==='string');
   if(forced===null)chosen=null;else if(forced)chosen=forced;
   if(!all.some(x=>x.id===chosen))chosen=null;
   const row=all.find(x=>x.id===chosen);if(reveal&&row)current=status(row);
   drawList();if(row){void showDetails(row);if(reveal)details.scrollIntoView({block:'start'});}
  }catch{say('Impossibile aggiornare il registro.');}
 }
 function drawList(){
  selection.replaceChildren();selection.hidden=compact&&all.length===0;
  for(const [key,caption] of quotes?quoteFilters:invoiceFilters){
   const count=key==='all'?all.length:all.filter(x=>status(x)===key).length;
   const b=btn(caption+' · '+count,()=>{current=key;drawList();},'gg-recipient');
   b.setAttribute('aria-pressed',String(key===current));selection.append(b);
  }
  records.replaceChildren();
  const shown=all.filter(x=>current==='all'||status(x)===current);
  if(!shown.length){const li=el('li','Nessun documento in questo stato.','muted');records.append(li);return;}
  for(const row of shown){
   const li=el('li',null,'gg-asset'+(row.id===chosen?' gg-asset-selected':''));
   const select=btn(row.title,()=>{chosen=row.id;drawList();void showDetails(row);},'gg-asset-name');
   li.append(select,el('span',client(row.client_id)?.label??'Cliente','gg-badge'),el('span',state[status(row)]??'Da verificare','gg-badge'));
   records.append(li);
  }
 }
 function closeDetail(){detailGeneration++;chosen=null;details.replaceChildren();drawList();}
 function showNew(){
  if(active)return;detailGeneration++;chosen=null;drawList();
  const box=el('form',null,'gg-browser gg-work-detail'),name=el('input'),pills=el('div',null,'gg-recipients');
  name.required=true;name.maxLength=180;name.placeholder=quotes?'Es. Riprese e montaggio evento':'Es. Fattura n. 12';name.setAttribute('aria-label','Titolo del documento');
  const save=el('button','Salva bozza','gg-submit');save.type='submit';save.disabled=true;
  let target='';
  for(const c of clients){const b=btn(c.label,()=>{target=c.id;save.disabled=false;for(const x of pills.querySelectorAll('button'))x.setAttribute('aria-pressed',String(x===b));},'gg-recipient');b.setAttribute('aria-pressed','false');pills.append(b);}
  box.append(el('h4','Nuova bozza'),pills,name,save,btn('Annulla',closeDetail));
  if(!quotes)box.append(el('p','Collega poi il PDF di cortesia ricavato dall’XML. Questa scheda non emette fatture.','muted'));
  box.onsubmit=async e=>{
   e.preventDefault();if(active||!ident(target)||!text(name.value))return;active=true;save.disabled=true;
   try{const r=await call(root+'/create',{clientId:target,category,title:name.value.trim()});if(gone())return;say('Bozza salvata solo nella tua area.');await refresh(r.item?.id??r.id);}
   catch{say('Bozza non salvata.');}finally{active=false;save.disabled=false;}
  };
  details.replaceChildren(box);name.focus();if(compact)details.scrollIntoView({block:'nearest'});
 }
 async function showDetails(row){
  const turn=++detailGeneration,box=el('section',null,'gg-browser gg-work-detail');
  box.append(el('h4',row.title),el('p',(client(row.client_id)?.label??'Cliente')+' · '+(state[status(row)]??'Da verificare'),'muted'),btn('Chiudi',closeDetail));
  details.replaceChildren(box);
  const control=el('div',null,'gg-inline');box.append(control);
  const update=async(lifecycle,payment=null,attest=false)=>{
   if(active||gone()||chosen!==row.id)return;
   if(attest&&!confirm(quotes?'Confermi di aver verificato il PDF già firmato dal cliente?':payment==='paid'?'Hai verificato l’accredito? Il cliente riceverà una conferma automatica se la fattura è nel suo portale.':'Confermi di aver verificato questo evento fuori dal portale?'))return;
   active=true;
   try{await call(root+'/update',{id:row.id,revision:row.revision,lifecycle,payment,confirmRecordedExternally:attest});say(payment==='paid'?'Fattura segnata come saldata.':'Registro aggiornato.');await refresh(row.id);}
   catch{say('Stato non aggiornato: controlla il PDF collegato o ricarica.');}finally{active=false;}
  };
  const attached=el('p',row.attachment_id?'PDF collegato.':'Nessun PDF collegato.','muted');box.append(attached);
  if(quotes&&offerEnabled&&['draft','awaiting_signature'].includes(row.lifecycle)){
   const offer=btn(compact?'Invia per la firma':'Consegna per la firma',async()=>{
    if(active||gone()||chosen!==row.id||!row.attachment_id||!confirm('Rendi visibile questo preventivo da firmare a '+(client(row.client_id)?.label??'questo cliente')+'?'))return;
    active=true;offer.disabled=true;
    try{const r=await call(root+'/offer',{id:row.id,revision:row.revision});if(r?.ok!==true)throw Error();say('Preventivo consegnato per la firma.');await refresh(row.id);}
    catch{say('Impossibile confermare la consegna. Controlla che il PDF associato sia ancora su Drive e che la scheda sia aggiornata.');}
    finally{active=false;offer.disabled=!row.attachment_id;}
   },'gg-submit');
   offer.disabled=!row.attachment_id;control.append(offer);
   if(!row.attachment_id)box.append(el('p','Prima della consegna, collega il PDF di questo cliente.','muted'));
  }
  if(!quotes&&['draft','to_send'].includes(row.lifecycle)&&ident(row.attachment_id)){
   const send=btn('Invia al cliente',async()=>{
    if(active||gone()||chosen!==row.id)return;
    const who=client(row.client_id)?.label??'questo cliente';
    if(!confirm('Rendere visibile «'+row.title+'» a '+who+'? Il portale invierà la notifica se attiva.'))return;
    active=true;send.disabled=true;
    try{
     const r=await call('/api/drive/documents/publish',{clientId:row.client_id,category:'invoice',fileId:row.attachment_id});
     if(r?.state!=='visible')throw Error();
     say('Fattura visibile nel portale del cliente.');await refresh(row.id,{reveal:true});
    }catch{say('Invio non confermato. La bozza resta nel registro: controlla il PDF.');}
    finally{active=false;send.disabled=false;}
   },'gg-submit');
   control.append(send);
  }
  if(row.lifecycle==='draft'){
   if(!quotes||!compact||!offerEnabled)control.append(btn(quotes?'Segna da firmare':'Segna da inviare',()=>void update(quotes?'awaiting_signature':'to_send')));
   control.append(btn('Elimina bozza',async()=>{
    if(active||chosen!==row.id||!confirm('Eliminare questa scheda in bozza? Il PDF su Drive, se collegato, non verrà toccato.'))return;
    active=true;
    try{await call(root+'/discard',{id:row.id,revision:row.revision});closeDetail();await refresh(null);say('Bozza eliminata. Nessun PDF è stato rimosso.');}
    catch{say('Bozza non eliminata.');}finally{active=false;}
   }));
  }
  if(row.lifecycle==='awaiting_signature')control.append(btn('Registra firma esterna',()=>void update('signed',null,true)),btn('Riporta in bozza',()=>void update('draft')));
  if(row.lifecycle==='to_send')control.append(btn('Registra invio esterno',()=>void update('sent','unpaid',true)),btn('Riporta in bozza',()=>void update('draft')));
  if(row.lifecycle==='sent')control.append(btn(row.payment==='paid'?'Correggi: non saldata':'Segna come saldata',()=>void update('sent',row.payment==='paid'?'unpaid':'paid',true)));
  if(['signed','sent'].includes(row.lifecycle))return;
  if(!quotes){if(!row.attachment_id)box.append(el('p','Per aggiungere una fattura con PDF, usa «Carica PDF dell’Agenzia delle Entrate».','muted'));return;}
  try{
   const r=await call(root+'/attachments',undefined,{category,clientId:row.client_id});
   if(turn!==detailGeneration||gone()||chosen!==row.id)return;
   const files=(r.items??[]).filter(x=>ident(x.id)&&text(x.name)&&/^[a-f0-9]{64}$/.test(x.sha256));
   const a=el('div',null,'gg-recipients');box.append(el('h5','PDF verificati del cliente'),a);
   for(const f of files)a.append(btn(f.name,async()=>{
    if(active||chosen!==row.id)return;active=true;
    try{await call(root+'/attach',{id:row.id,revision:row.revision,attachmentId:f.id,digest:f.sha256});say('PDF collegato in privato.');await refresh(row.id);}
    catch{say('PDF non collegato.');}finally{active=false;}
   },'gg-recipient'));
   if(!files.length&&compact)a.append(btn('Importa PDF da Drive',()=>openDrive?.()));
   if(!files.length&&!compact)a.append(el('p','Aggiungi prima un PDF da Drive, qui nella stessa scheda.','muted'));
  }catch{if(turn===detailGeneration)say('Non riesco a recuperare i PDF del cliente.');}
 }
 void (async()=>{
  try{const r=await call('/api/admin/clients');if(!gone())clients=(r.clients??[]).filter(c=>c.active&&ident(c.id)&&text(c.label));await refresh();}
  catch{say('Il registro non è disponibile.');}
 })();
 return {refresh,startDraft:showNew,destroy(){ctrl.abort();host.remove();}};
}
