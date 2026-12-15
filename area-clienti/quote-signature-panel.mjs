const root='/api/quote-signature/';
const h=(tag,value)=>Object.assign(document.createElement(tag),value===undefined?{}:{textContent:value});
const action=(text,handler)=>{const a=h('button',text);a.type='button';a.addEventListener('click',handler);return a;};
function pad(label){
 const box=h('fieldset'),legend=h('legend',label),canvas=h('canvas'),points=[];let s=null, pen;
 canvas.width=660;canvas.height=170;canvas.tabIndex=0;canvas.setAttribute('aria-label',label);
 Object.assign(canvas.style,{width:'100%',maxWidth:'660px',background:'#fff9f0',border:'1px solid #a87a51',borderRadius:'8px',touchAction:'none',display:'block'});
 const c=canvas.getContext('2d');c.strokeStyle='#291e17';c.lineWidth=2;c.lineCap='round';
 const sample=e=>{const r=canvas.getBoundingClientRect();return [Math.max(0,Math.min(1000,Math.round((e.clientX-r.left)*1000/r.width))),Math.max(0,Math.min(1000,Math.round((e.clientY-r.top)*1000/r.height)))];};
 const draw=(prev,next)=>{c.beginPath();c.moveTo(prev[0]*.66,prev[1]*.17);c.lineTo(next[0]*.66,next[1]*.17);c.stroke();};
 canvas.onpointerdown=e=>{if(pen!==undefined||points.length>=12||e.button!==0)return;canvas.setPointerCapture(e.pointerId);pen=e.pointerId;s=[sample(e)];points.push(s);};
 canvas.onpointermove=e=>{if(e.pointerId!==pen||!s||points.reduce((n,x)=>n+x.length,0)>=1150)return;const next=sample(e),prev=s.at(-1);if(Math.abs(prev[0]-next[0])+Math.abs(prev[1]-next[1])<3)return;draw(prev,next);s.push(next);};
 canvas.onlostpointercapture=()=>{s=null;pen=undefined;};
 box.append(legend,canvas,action('Cancella firma',()=>{s=null;pen=undefined;points.length=0;c.clearRect(0,0,660,170);}));
 return {box,ink:()=>points.filter(s=>s.length>=2)};
}
export async function renderQuoteSignatures(host,{apiOrigin='https://accesso.ggproduzioni.it',clientId}={}){
 async function request(op,body){const r=await fetch(apiOrigin+root+op,{method:'POST',credentials:'include',headers:{'content-type':'application/json'},body:JSON.stringify(body)});if(!r.ok)throw Error(String(r.status));return r;}
 function update(node,text){node.textContent=text;}
 const section=h('section'),status=h('p');section.className='gg-signatures';status.setAttribute('role','status');
 section.append(h('h2','Firma preventivi'),status);host.replaceChildren(section);
 const rows=h('div');section.append(rows);
 async function openPDF(item,signed,btn){
  btn.disabled=true;
  try{
   const blob=await(await request(signed?'signed-pdf':'pdf',{id:item.id})).blob(),url=URL.createObjectURL(blob),link=h('a');
   link.href=url;link.download=signed?'Preventivo-firmato.pdf':'Preventivo-da-firmare.pdf';section.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),20000);
   update(status,signed?'Copia firmata scaricata.':'Apri il PDF scaricato e leggi tutte le condizioni prima di firmare.');
  }catch{update(status,'PDF non disponibile. Ricarica e riprova.');}finally{btn.disabled=false;}
 }
 try{
  const {items}=await(await request('list',clientId?{clientId}:{})).json();
  if(!items.length){update(status,'Nessun preventivo disponibile per la firma.');return;}
  for(const item of items){
   const article=h('article');article.append(h('h3',item.title));
   if(item.signedAt){article.append(h('p','Firmato'),action('Scarica copia firmata',e=>void openPDF(item,true,e.currentTarget)));}
   else if(clientId)article.append(h('p','In attesa della firma del cliente'));
   else{
    article.append(action('Scarica e leggi il PDF da firmare',e=>void openPDF(item,false,e.currentTarget)));
    const accept=h('label'),check=h('input');check.type='checkbox';accept.append(check,' Ho letto il preventivo e accetto le condizioni.');const ink=pad('Firma per accettazione'),clauses=pad('Firma per approvazione delle clausole indicate nel PDF');
    const info=h('p');info.setAttribute('role','status');const sign=action('Firma e salva',async e=>{
     const btn=e.currentTarget;
     if(!check.checked||!ink.ink().length||!clauses.ink().length){update(info,'Conferma la lettura e traccia entrambe le firme.');return;}
     btn.disabled=true;update(info,'Salvataggio della copia firmata…');
     try{await request('sign',{id:item.id,revision:item.revision,digest:item.digest,accept:true,ink:ink.ink(),clauses:clauses.ink()});await renderQuoteSignatures(host,{apiOrigin});}
     catch(err){update(info,err.message==='409'?'Firma non registrata. Ricarica e controlla che il documento sia ancora quello che hai letto.':'Salvataggio non confermato. Ricarica per verificare lo stato prima di riprovare.');btn.disabled=false;}
    });
    article.append(accept,ink.box,clauses.box,sign,info);
   }
   rows.append(article);
  }
 }catch{update(status,'Firma preventivi al momento non disponibile.');}
}
