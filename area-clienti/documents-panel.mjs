const website='https://ggproduzioni.it', api='https://accesso.ggproduzioni.it/api/drive/documents/';
const okId=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const tag=(name,text)=>{const x=document.createElement(name);if(text)x.textContent=text;return x;};
const btn=(label,fn)=>{const b=tag('button',label);b.type='button';b.onclick=fn;return b;};
async function call(action,params,signal){
 if(location.origin!==website||!['list','publish','hide','pdf'].includes(action))throw Error('Indisponibile');
 const r=await fetch(api+action,{method:'POST',credentials:'include',mode:'cors',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',headers:{'content-type':'application/json'},body:JSON.stringify(params),signal});
 if(!r.ok||r.headers.get('content-type')?.split(';')[0]!==(action==='pdf'?'application/pdf':'application/json'))throw Error('Indisponibile');
 return action==='pdf'?r.blob():r.json();
}
export function mountDocuments({container,owner,target,signal,onStatus}){
 const section=tag('section');section.className='documents-list';
 const heading=tag('h3',owner?'PDF associati':'I tuoi PDF'),status=tag('p'), list=tag('ul');
 status.setAttribute('role','status');section.append(heading,status,list);container.append(section);
 let current=0,abort;
 const valid=()=>!signal?.aborted&&section.isConnected;
 const say=text=>{if(valid()){status.textContent=text;onStatus?.(text);}};
 const clientPayload=t=>owner?{clientId:t.clientId,category:t.category}:{category:t.category};
 async function refresh(){
  abort?.abort();abort=new AbortController();const version=++current;
  const t=target();list.replaceChildren();
  if(!['quote','invoice'].includes(t?.category)||owner&&!okId(t?.clientId)){say('Seleziona un cliente e una categoria.');return;}
  say('Caricamento…');
  try{
   const result=await call('list',clientPayload(t),abort.signal);
   if(version!==current||!valid())return;
   const page=Array.isArray(result?.items)?result.items.filter(x=>okId(x?.id)&&typeof x.name==='string').slice(0,200):[];
   say(page.length?'':owner?'Nessun PDF associato a questa scheda. Puoi aggiungerlo da Drive.':'Non ci sono ancora documenti.');
   for(const row of page){
    const li=tag('li'), name=tag('strong',row.name), flag=tag('span',row.state==='visible'?'Visibile al cliente':'Bozza privata');
    const actions=tag('div');li.append(name);if(owner)li.append(flag);li.append(actions);list.append(li);
    const p={...clientPayload(t),fileId:row.id};
    const run=fn=>async()=>{
     if(version!==current||!valid())return;
     const controls=Array.from(actions.querySelectorAll('button'));controls.forEach(b=>b.disabled=true);
     try{await fn();}catch{if(version===current)say('Operazione non riuscita. Il PDF potrebbe essere stato spostato o modificato su Drive.');}
     finally{controls.forEach(b=>b.disabled=false);}
    };
    actions.append(btn('Scarica PDF',run(async()=>{
     const blob=await call('pdf',p,abort.signal);if(version!==current||!valid())return;
     const u=URL.createObjectURL(blob),a=tag('a');a.href=u;a.download=row.name;a.hidden=true;li.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),60000);
    })));
    if(owner){
     const visible=row.state==='visible';
     actions.append(btn(visible?'Nascondi al cliente':'Rendi visibile al cliente',run(async()=>{
      if(!visible&&!window.confirm('Rendere questo PDF visibile solo al cliente selezionato? Non sarà inviata alcuna notifica.'))return;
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
