async function mountDirectPDF({paper,category,container}){
 const api='https://accesso.ggproduzioni.it';
 const make=(tag,copy)=>{const a=document.createElement(tag);if(copy)a.textContent=copy;return a;};
 const call=async(path,data)=>{
  const r=await fetch(api+path,{method:data?'POST':'GET',credentials:'include',mode:'cors',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',headers:data?{'Content-Type':'application/json'}:undefined,body:data?JSON.stringify(data):undefined});
  const j=await r.json();if(!r.ok)throw Error(j.error||'Salvataggio non confermato.');return j;
 };
 const form=make('section'), label=make('label','Cliente per il salvataggio'), select=make('select'), placeholder=make('option','Scegli un cliente'), submit=make('button','Salva PDF su Drive'), note=make('p');
 placeholder.value='';select.append(placeholder);label.append(select);note.setAttribute('role','status');submit.type='button';submit.disabled=true;
 const deliver=make('button',category==='quote'?'Consegna per la firma':'Consegna al cliente');deliver.type='button';deliver.hidden=true;
 form.className='gg-editor-delivery';form.append(label,submit,deliver,note);container.prepend(form);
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
 select.onchange=()=>{last=null;deliver.hidden=true;note.textContent='';submit.disabled=!selection();};
 deliver.onclick=async()=>{
  if(!last||deliver.disabled||select.value!==last.clientId)return;
  const name=select.options[select.selectedIndex]?.textContent??'il cliente selezionato';
  if(!confirm((category==='quote'?'Consegnare il PDF da firmare a ':'Rendere la copia di cortesia visibile a ')+name+'? Nessuna email sarà inviata.'))return;
  deliver.disabled=true;
  try{
   const r=category==='quote'?await call('/api/document-workflow/offer',{id:last.workflowId,revision:1}):await call('/api/drive/documents/publish',{clientId:last.clientId,category,fileId:last.fileId});
   if(category==='quote'?r.ok!==true:r.state!=='visible')throw Error('Consegna non confermata.');
   deliver.hidden=true;note.textContent=category==='quote'?'Consegnato per la firma. Nessuna email inviata.':'Fattura di cortesia consegnata. Nessuna email inviata.';
   window.parent.postMessage({type:'gg-docs-saved'},location.origin);
  }catch{note.textContent='Consegna non confermata. La bozza resta nel registro: aprila per verificare lo stato.';}finally{deliver.disabled=false;}
 };
 function extract(){
  const lines=[];function add(text,heading=false){for(const line of text.split(/\r?\n/)){const value=line.replace(/\s+/gu,' ').trim();if(value)lines.push({text:value,heading});}}
  function visit(e){
   if(e.matches('button, input, select, canvas, img, .muted, .gg-doc-banner'))return;
   if(e.matches('tr')){add(Array.from(e.cells,c=>c.textContent.trim()).join('  |  '),!!e.querySelector('th'));return;}
   if(e.matches('h1,h2,h3,h4,h5,h6,p,b,strong,li')&&!e.querySelector('tr,p,ul,ol')){add(e.textContent,e.matches('h1,h2,h3,h4,h5,h6,b,strong'));return;}
   let pending='';const flush=()=>{add(pending);pending='';};
   for(const c of e.childNodes){if(c.nodeType===3)pending+=c.textContent;else if(c.nodeType===1){flush();visit(c);}}flush();
  }visit(paper);return lines;
 }
 submit.onclick=async()=>{
  if(!selection()||submit.disabled)return; const clientId=select.value;
  select.disabled=true;submit.disabled=true;note.textContent='Creo il PDF e lo salvo come bozza privata…';
  try{const lines=extract();const r=await call('/api/drive/owner/generated-pdf',{category,clientId,operation:await operation(clientId,lines),lines});if(r.state!=='draft')throw Error('Salvataggio non confermato.');if(!form.isConnected)return;if(!/^[A-Za-z0-9_-]{1,128}$/.test(r.fileId)||!/^[A-Za-z0-9_-]{1,100}$/.test(r.workflowId))throw Error('Bozza non confermata.');
   last={clientId,fileId:r.fileId,workflowId:r.workflowId};deliver.hidden=false;note.textContent='Salvato su Drive: '+r.name+'. Non visibile al cliente.';window.parent.postMessage({type:'gg-docs-saved'},location.origin);}
  catch(e){note.textContent=e.message;}finally{select.disabled=false;submit.disabled=!selection();}
 };
}
