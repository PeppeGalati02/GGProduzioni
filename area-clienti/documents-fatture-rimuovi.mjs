const website='https://ggproduzioni.it', api='https://accesso.ggproduzioni.it/api/drive/documents/';
const okId=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const tag=(name,text)=>{const x=document.createElement(name);if(text)x.textContent=text;return x;};
const btn=(label,fn)=>{const b=tag('button',label);b.type='button';b.onclick=fn;return b;};
async function call(action,params,signal){
 if(location.origin!==website||!['list','publish','hide','pdf','remove-invoice'].includes(action))throw Error('Indisponibile');
 const r=await fetch(api+action,{method:'POST',credentials:'include',mode:'cors',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',headers:{'content-type':'application/json'},body:JSON.stringify(params),signal});
 if(!r.ok){
  if(action==='remove-invoice'){const e=await r.json().catch(()=>null);throw Error(typeof e?.error==='string'?e.error:'Non riesco a confermare la cancellazione.');}
  throw Error('Indisponibile');
 }
 if(r.headers.get('content-type')?.split(';')[0]!==(action==='pdf'?'application/pdf':'application/json'))throw Error('Indisponibile');
 return action==='pdf'?r.blob():r.json();
}
function paymentBox(row){
 if(row.payment!=='paid'&&row.payment!=='unpaid')return null;
 const box=tag('section');box.className='gg-payment-card';
 const title=tag('strong',row.payment==='paid'?'Saldata':'Da saldare');title.className='gg-payment-status';box.dataset.payment=row.payment;box.append(title);
 if(row.payment==='paid')return box;
 const b=row.bank;
 if(!b||b.currency!=='EUR'||!Number.isSafeInteger(b.cents)||b.cents<=0||![b.iban,b.beneficiary,b.reference,b.number,b.date].every(x=>typeof x==='string'&&x.length>0))return box;
 box.append(tag('h4','Paga con bonifico'));
 const facts=tag('dl');
 const format=s=>s.split('-').reverse().join('/');
 const show=tag('p');show.setAttribute('role','status');
 const item=(label,val,copy)=>{
  const div=tag('div'),dd=tag('dd',val);div.append(tag('dt',label),dd);facts.append(div);
  if(copy){const button=btn(copy,async()=>{
   try{await navigator.clipboard.writeText(val);show.textContent=label+' copiato.';}
   catch{const selection=window.getSelection();if(selection&&dd.firstChild){const range=document.createRange();range.selectNode(dd.firstChild);selection.removeAllRanges();selection.addRange(range);}show.textContent='Copia '+label+' dal testo.';}
  });dd.append(button);}
 };
 item('Importo',Intl.NumberFormat('it-IT',{style:'currency',currency:'EUR'}).format(b.cents/100));
 if(b.due)item('Scadenza',format(b.due));
 item('Intestatario',b.beneficiary);item('IBAN',b.iban,'Copia IBAN');item('Causale',b.reference,'Copia causale');
 if(typeof b.bic==='string'&&b.bic)item('BIC/SWIFT',b.bic);
 if(typeof b.bank==='string'&&b.bank)item('Banca e sede',b.bank);
 if(typeof b.intermediary==='string'&&b.intermediary)item('BIC banca corrispondente (se richiesto)',b.intermediary);
 box.append(facts,show);return box;
}
export function mountDocuments({container,owner,target,signal,onStatus,deleteMode=false,onRemoved}){
 const section=tag('section');section.className='documents-list';
 const heading=tag('h3',deleteMode?'Fatture del cliente':owner?'PDF associati':'I tuoi PDF'),status=tag('p'), list=tag('ul');
 status.setAttribute('role','status');section.append(heading,status,list);container.append(section);
 let current=0,abort;
 const valid=()=>!signal?.aborted&&section.isConnected;
 const say=text=>{if(valid()){status.textContent=text;onStatus?.(text);}};
 const clientPayload=t=>owner?{clientId:t.clientId,category:t.category}:{category:t.category};
 async function refresh(){
  abort?.abort();abort=new AbortController();const version=++current;
  const t=target();list.replaceChildren();
  if(!['quote','invoice'].includes(t?.category)||owner&&!okId(t?.clientId)){say(deleteMode?'Scegli il cliente di cui vuoi gestire le fatture.':'Seleziona un cliente e una categoria.');return;}
  say('Caricamento…');
  try{
   const result=await call('list',clientPayload(t),abort.signal);
   if(version!==current||!valid())return;
   const page=Array.isArray(result?.items)?result.items.filter(x=>okId(x?.id)&&typeof x.name==='string').slice(0,200):[];
   say(page.length?'':owner?'Nessun PDF associato a questa scheda. Puoi aggiungerlo da Drive.':'Non ci sono ancora documenti.');
   for(const row of page){
    const li=tag('li'), name=tag('strong',row.name), flag=tag('span',row.state==='visible'?'Visibile al cliente':'Bozza privata');
    const actions=tag('div');li.append(name);if(owner)li.append(flag);li.append(actions);if(t.category==='invoice'&&row.state==='visible'){const payment=paymentBox(row);if(payment)li.append(payment);}list.append(li);
    const p={...clientPayload(t),fileId:row.id};
    const run=fn=>async()=>{
     if(version!==current||!valid())return;
     const controls=Array.from(actions.querySelectorAll('button'));controls.forEach(b=>b.disabled=true);
     try{await fn();}catch(e){if(version===current)say(deleteMode?e.message:'Operazione non riuscita. Il PDF potrebbe essere stato spostato o modificato su Drive.');}
     finally{controls.forEach(b=>b.disabled=false);}
    };
    actions.append(btn('Scarica PDF',run(async()=>{
     const blob=await call('pdf',p,abort.signal);if(version!==current||!valid())return;
     const u=URL.createObjectURL(blob),a=tag('a');a.href=u;a.download=row.name;a.hidden=true;li.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),60000);
    })));
    if(owner&&deleteMode&&t.category==='invoice'){
     const remove=btn('Elimina fattura',run(async()=>{
      if(!window.confirm('Eliminare questa copia di cortesia dal portale e spostare il PDF nel Cestino di Drive? La fattura elettronica già trasmessa non cambia.'))return;
      const r=await call('remove-invoice',p,abort.signal);
      if(r.state!=='removed'||r.drive!=='trashed')throw Error('Eliminazione non confermata.');
      if(version!==current||!valid())return;
      await refresh();say('Copia eliminata dal portale. PDF spostato nel Cestino di Drive.');onRemoved?.();
     }));
     remove.className='ghost';actions.append(remove);
    }else if(owner){
     const visible=row.state==='visible';
     actions.append(btn(visible?'Nascondi al cliente':'Rendi visibile al cliente',run(async()=>{
      if(!visible&&!window.confirm('Rendere questo PDF visibile solo al cliente selezionato?'))return;
      await call(visible?'hide':'publish',p,abort.signal);if(version!==current||!valid())return;
      await refresh();say(visible?'PDF nascosto al cliente.':'PDF visibile solo al cliente selezionato.');
     })));
    }
   }
  }catch{if(version===current)say('Non riesco a caricare i documenti.');}
 }
 function destroy(){current++;abort?.abort();section.remove();}
 signal?.addEventListener('abort',destroy,{once:true});
 return {refresh,destroy};
}
