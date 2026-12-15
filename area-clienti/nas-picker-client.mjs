// Optional browser portal section. Mount after the same-site gateway session
// exchange; its API independently checks live owners and tenant membership.
const id=s=>typeof s==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(s);
const create=(name,text)=>{const e=document.createElement(name);if(text)e.textContent=text;return e};
const btn=(label,action)=>{const e=create('button',label);e.type='button';e.addEventListener('click',action);return e;};
const lnk=(label,href)=>{const e=create('a',label);e.href=href;e.referrerPolicy='origin';e.rel='noopener';return e;};
const fmt=new Intl.NumberFormat('it-IT',{notation:'compact',maximumFractionDigits:1});
export function mountNasPicker({container,gatewayOrigin,role,transport=fetch}){
 const base=new URL(gatewayOrigin);
 if(base.origin!==gatewayOrigin||base.protocol!=='https:'||!container||!['owner','client'].includes(role))throw Error('Missing private catalogue setup');
 let active=true,controller=new AbortController(),busy=false,chosen='',stack=[],grantsOffset=0,filesOffset=0,catalogOffset=0,selectedGrant='';
 const label=create('h3',role==='owner'?'Condividi una cartella NAS':'Cartelle condivise'),status=create('p'),section=create('section');
 status.setAttribute('role','status');container.replaceChildren(label,status,section);
 const request=async(path,body)=>{
  const r=await transport(new URL(path,base),{method:body===undefined?'GET':'POST',credentials:'include',cache:'no-store',redirect:'error',
   signal:controller.signal,...(body===undefined?{}:{headers:{'content-type':'application/json'},body:JSON.stringify(body)})});
  if(!r.ok||!r.headers.get('content-type')?.startsWith('application/json')){const e=new Error('Operazione non disponibile');e.status=r.status;throw e;}return r.json();
 };
 async function run(f){
  if(busy||!active)return;
  busy=true;status.textContent='Caricamento…';
  try{const msg=await f();if(active)status.textContent=msg||'';}
  catch(e){if(active)status.textContent=e.status===401?'La sessione non è più attiva. Accedi di nuovo.':e.status===409?'Questa cartella è già assegnata.':'Operazione non disponibile. Riprova o contatta GG Produzioni.';}
  finally{busy=false;}
 }
 const drawPage=(parent,data,offset,set,redraw)=>{
  if(offset>0)parent.append(btn('Pagina precedente',()=>run(async()=>{set(Math.max(0,offset-20));await redraw();})));
  if(Number.isSafeInteger(data.nextOffset)&&data.nextOffset>offset)parent.append(btn('Pagina successiva',()=>run(async()=>{set(data.nextOffset);await redraw();})));
 };
 let clients=null;
 async function ownerView(){
  clients??=(await request('/api/nas/clients')).items;
  const catalog=await request('/api/nas/catalog',{parent:stack.at(-1)?.id??null,offset:catalogOffset,limit:20});
  const assigned=chosen?await request('/api/nas/grants/list',{clientId:chosen,offset:grantsOffset,limit:20}):{items:[]};
  if(!active)return;
  const form=create('div'),select=create('select'),clientLabel=create('label','Cliente ');
  const empty=create('option','Seleziona un cliente');empty.value='';select.append(empty);
  for(const x of clients){if(!id(x.id))continue;const opt=create('option',x.label);opt.value=x.id;select.append(opt);}
  select.value=chosen;select.addEventListener('change',()=>run(async()=>{if(select.value&&!clients.some(x=>x.id===select.value))return;chosen=select.value;grantsOffset=0;await ownerView();}));
  clientLabel.append(select);form.append(clientLabel);
  form.append(create('h4',stack.length?'Cartella: '+stack.at(-1).label:'Cartelle NAS disponibili'));
  if(stack.length)form.append(btn('Torna indietro',()=>run(async()=>{stack.pop();catalogOffset=0;await ownerView();})));
  if(!catalog.items.length)form.append(create('p','Nessuna sottocartella.'));
  for(const f of catalog.items){
   if(!id(f.id))continue;const row=create('p');row.append(btn('Apri '+f.label,()=>run(async()=>{stack.push(f);catalogOffset=0;await ownerView();})));form.append(row);
  }
  drawPage(form,catalog,catalogOffset,n=>{catalogOffset=n;},ownerView);
  if(stack.length&&chosen){
   const f=stack.at(-1);const assign=btn('Assegna questa cartella',()=>run(async()=>{
    await request('/api/nas/grants',{clientId:chosen,folderId:f.id});grantsOffset=0;await ownerView();return 'Cartella assegnata.';
   }));form.append(assign);
  }
  if(chosen){
   form.append(create('h4','Cartelle assegnate'));
   if(!assigned.items.length)form.append(create('p','Nessuna cartella assegnata.'));
   for(const g of assigned.items){
    if(!id(g.id))continue;const row=create('p',g.label+' · '+g.fileCount+' file ');
    const revoke=btn('Revoca accesso',()=>{if(!active)return;const d=create('div');d.append(create('p','Revocare l’accesso a '+g.label+'?'),btn('Conferma revoca',()=>run(async()=>{
     await request('/api/nas/grants/revoke',{clientId:chosen,grantId:g.id});grantsOffset=0;await ownerView();return 'Accesso revocato.';
    })),btn('Annulla',()=>d.remove()));revoke.disabled=true;d.lastChild.addEventListener('click',()=>{revoke.disabled=false;});row.append(d);});
    row.append(revoke);form.append(row);
   }
   drawPage(form,assigned,grantsOffset,n=>{grantsOffset=n;},ownerView);
  }
  section.replaceChildren(form);
 }
 async function clientView(){
  const files=!!selectedGrant;
  const data=await request(files?'/api/nas/shared/files':'/api/nas/shared',files?{grantId:selectedGrant,offset:filesOffset,limit:20}:{offset:grantsOffset,limit:20});
  if(!active)return;
  const list=create('ul');
  if(files)section.replaceChildren(btn('Tutte le cartelle',()=>run(async()=>{selectedGrant='';filesOffset=0;await clientView();})));
  else section.replaceChildren();
  if(!data.items.length)section.append(create('p',files?'Nessun file in questa cartella.':'Nessuna cartella condivisa.'));
  for(const x of data.items){
   if(!id(x.id))continue;
   const row=create('li');
   if(files){
    row.append(lnk('Scarica '+x.label,new URL('/api/nas/files/'+selectedGrant+'/'+x.id,base)));
    if(Number.isSafeInteger(x.size)&&x.size>=0)row.append(create('span',' · '+fmt.format(x.size)+' B'));
   }else row.append(btn(x.label+' · '+x.fileCount+' file',()=>run(async()=>{selectedGrant=x.id;filesOffset=0;await clientView();})));
   list.append(row);
  }
  section.append(list);
  drawPage(section,data,files?filesOffset:grantsOffset,n=>{if(files)filesOffset=n;else grantsOffset=n;},clientView);
 }
 const ready=run(role==='owner'?ownerView:clientView);
 return Object.freeze({ready,destroy(){active=false;controller.abort();container.replaceChildren();}});
}
