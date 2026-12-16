async function mountDirectPDF({paper,category,container}){
 const api='https://accesso.ggproduzioni.it';
 const make=(tag,copy)=>{const a=document.createElement(tag);if(copy)a.textContent=copy;return a;};
 const call=async(path,data)=>{
  const r=await fetch(api+path,{method:data?'POST':'GET',credentials:'include',mode:'cors',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',headers:data?{'Content-Type':'application/json'}:undefined,body:data?JSON.stringify(data):undefined});
  const j=await r.json();if(!r.ok)throw Error(j.error||'Salvataggio non confermato.');return j;
 };
 const quote=category==='quote';
 const form=make('section'), label=make('label',quote?'Cliente e cartella Drive':'Cliente per il salvataggio'), select=make('select'), placeholder=make('option','Scegli un cliente'), submit=make('button',quote?'Archivia il preventivo':'Salva PDF su Drive'), note=make('p');
 placeholder.value='';select.append(placeholder);label.append(select);note.setAttribute('role','status');submit.type='button';submit.disabled=true;
 const deliver=make('button',quote?'Invia per la firma':'Consegna al cliente');deliver.type='button';
 const keep=make('button','Lascia in bozza');keep.type='button';keep.className='ghost';keep.hidden=!quote;
 const choices=make('div');choices.className='gg-quote-choices';choices.hidden=true;choices.append(deliver,keep);
 form.className='gg-editor-delivery';form.append(label,submit,note,choices);container.prepend(form);
 const tellParent=(state,workflowId)=>window.parent.postMessage({type:'gg-quote-choice',state,workflowId},location.origin);
 const operations=new Map();
 async function operation(clientId,lines){
  const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify([category,clientId,lines])));
  const key='gg-pdf-draft-'+Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join('');
  let prev=operations.get(key);
  try{prev=prev??sessionStorage.getItem(key);}catch{}
  if(!prev){prev=crypto.randomUUID();operations.set(key,prev);try{sessionStorage.setItem(key,prev);}catch{}}
  return prev;
 }
 const selection=()=>/^[A-Za-z0-9_-]{1,100}$/.test(select.value);
 try{const r=await call('/api/admin/clients');if(!form.isConnected)return;for(const c of r.clients??[])if(c.active&&/^[A-Za-z0-9_-]{1,100}$/.test(c.id)&&typeof c.label==='string'){const o=make('option',c.label);o.value=c.id;select.append(o);}}
 catch{note.textContent='Elenco clienti non disponibile.';return;}
 let last=null;
 select.onchange=()=>{last=null;choices.hidden=true;submit.hidden=false;note.textContent='';submit.disabled=!selection();};
 keep.onclick=()=>{if(!last||deliver.disabled||!quote)return;choices.hidden=true;note.textContent='Bozza salvata. Puoi inviarla più tardi da Preventivi.';tellParent('draft',last.workflowId);};
 deliver.onclick=async()=>{
  if(!last||deliver.disabled||select.value!==last.clientId)return;
  const name=select.options[select.selectedIndex]?.textContent??'il cliente selezionato';
  if(!confirm((category==='quote'?'Consegnare il PDF da firmare a ':'Rendere la copia di cortesia visibile a ')+name+'? Nessuna email sarà inviata.'))return;
  deliver.disabled=true;keep.disabled=true;select.disabled=true;
  try{
   const r=category==='quote'?await call('/api/document-workflow/offer',{id:last.workflowId,revision:last.revision}):await call('/api/drive/documents/publish',{clientId:last.clientId,category,fileId:last.fileId});
   if(category==='quote'?r.ok!==true:r.state!=='visible')throw Error('Consegna non confermata.');
   choices.hidden=true;note.textContent=quote?'Disponibile per la firma nella dashboard del cliente.':'Fattura di cortesia consegnata. Nessuna email inviata.';
   if(quote)tellParent('awaiting_signature',last.workflowId);else window.parent.postMessage({type:'gg-docs-saved'},location.origin);
  }catch{note.textContent='Consegna non confermata. La bozza resta nel registro: aprila per verificare lo stato.';}finally{deliver.disabled=false;keep.disabled=false;select.disabled=false;}
 };
 function extract(){
  function visit(n){
   if(n.nodeType===3)return n.textContent;
   if(n.nodeType!==1||n.matches('button,input,select,textarea,canvas,.gg-owner-signature-preview'))return null;
   const tag=n.tagName.toLowerCase(), node={tag};
   if(n.classList.length)node.cls=Array.from(n.classList).join(' ');
   if(tag==='img')return node;
   if(['td','th'].includes(tag)&&n.colSpan>1)node.colSpan=n.colSpan;
   const children=Array.from(n.childNodes,visit).filter(v=>v!==null);
   if(children.length)node.children=children;
   return node;
  }
  return visit(paper);
 }
 submit.onclick=async()=>{
  if(!selection()||submit.disabled)return; const clientId=select.value;
  select.disabled=true;submit.disabled=true;note.textContent='Creo il PDF e lo salvo come bozza privata…';
  try{const layout=extract();const r=await call('/api/drive/owner/generated-pdf',{category,clientId,operation:await operation(clientId,layout),layout});if(r.state!=='draft')throw Error('Salvataggio non confermato.');if(!form.isConnected)return;if(!/^[A-Za-z0-9_-]{1,128}$/.test(r.fileId)||!/^[A-Za-z0-9_-]{1,100}$/.test(r.workflowId))throw Error('Bozza non confermata.');
   const lifecycle=r.lifecycle||'draft';
   last={clientId,fileId:r.fileId,workflowId:r.workflowId,revision:Number.isSafeInteger(r.workflowRevision)?r.workflowRevision:1};
   if(quote&&lifecycle!=='draft'){submit.hidden=true;note.textContent=lifecycle==='signed'?'Questo preventivo risulta già firmato.':'Questo preventivo è già disponibile per la firma.';window.parent.postMessage({type:'gg-docs-saved'},location.origin);return;}
   choices.hidden=false;submit.hidden=quote;
   note.textContent=quote?'Archiviato nella cartella Preventivi del cliente. Come vuoi procedere?':'Salvato su Drive: '+r.name+'. Non visibile al cliente.';
   window.parent.postMessage({type:'gg-docs-saved'},location.origin);}
  catch(e){note.textContent=e.message;}finally{select.disabled=false;submit.disabled=!selection();}
 };
}
