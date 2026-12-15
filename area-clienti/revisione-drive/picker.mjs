const portal='https://ggproduzioni.it',auth='https://accesso.ggproduzioni.it',scope='https://www.googleapis.com/auth/drive.file';
const fileParam=new URL(location.href).searchParams.get('video'),only=/^[a-zA-Z0-9_-]{1,128}$/.test(fileParam||'')?fileParam:null;
const b=document.getElementById('choose'),status=document.getElementById('status');
const notify=(kind,data={})=>window.parent.postMessage({kind,...data},portal);
const say=x=>{if(only)notify('gg-drive-video-picker-status',{text:x});else status.textContent=x;};
if(only){document.body.classList.add('single-file');document.getElementById('picker-title').hidden=true;status.hidden=true;b.textContent='Autorizza video';}
const load=u=>new Promise((yes,no)=>{const s=document.createElement('script');s.src=u;s.onload=yes;s.onerror=no;document.head.append(s);});
let cfg,attempt=0,frame=null,timer=null;
const label=b.textContent;
const main=document.querySelector('main');
async function setup(){
 if(location.origin!==portal||window.parent===window)return;
 try{
  const res=await fetch(auth+'/api/reviews-drive/picker',{credentials:'include',cache:'no-store',mode:'cors',redirect:'error'});
  if(!res.ok){const j=await res.json();throw Error(j.reason);}
  cfg=await res.json();
  await Promise.all([load('https://apis.google.com/js/api.js'),load('https://accounts.google.com/gsi/client')]);
  await new Promise((ok,no)=>window.gapi.load('picker',{callback:ok,onerror:no,timeout:10000,ontimeout:no}));
  b.disabled=false;say(only?'':'Scegli un video dal tuo Drive.');
 }catch(e){say(e.message==='link-drive'?'Collega prima Google Drive dal pannello titolare.':'Selettore Drive non disponibile.');}
}
b.onclick=()=>{
 if(!cfg||b.disabled)return;
 const current=++attempt;
 b.disabled=true;b.textContent='Apertura Google…';say('');
 const active=()=>current===attempt;
 function done(s){if(!active())return;attempt++;clearTimeout(timer);frame?.remove();frame=null;main.hidden=false;b.disabled=false;b.textContent=label;notify('gg-drive-video-picker-dialog',{open:false});say(s);}
 timer=setTimeout(()=>done('Google non ha risposto. Premi di nuovo Autorizza video per riprovare.'),20000);
 try{
  const p=google.picker;
  const token=google.accounts.oauth2.initTokenClient({client_id:cfg.clientIdOAuth,scope,include_granted_scopes:false,error_callback:()=>done('Accesso Google non completato.'),callback:r=>{
   if(!active())return;
   if(r.error||!r.access_token||r.scope!==scope){done('Google non ha concesso l’accesso al file selezionato.');return;}
   try{
    const mime='video/mp4,video/quicktime,video/x-m4v,video/webm';
    let selected=false;
    const view=new p.DocsView(p.ViewId.DOCS).setMode(p.DocsViewMode.LIST).setIncludeFolders(true).setSelectFolderEnabled(false).setMimeTypes(mime);
    if(only)view.setIncludeFolders(false).setFileIds(only);
    const picker=new p.PickerBuilder().setLocale('it').addView(view).setAppId(cfg.projectNumber).setDeveloperKey(cfg.apiKey).setOAuthToken(r.access_token).setOrigin(portal).setSelectableMimeTypes(mime).setCallback(j=>{
     if(!active()||selected||![p.Action.PICKED,p.Action.CANCEL].includes(j.action))return;
     selected=true;
     if(j.action===p.Action.CANCEL){done(only?'Nessun permesso concesso. Puoi riprovare.':'Nessun video selezionato.');return;}
     const item=j.docs?.length===1?j.docs[0]:null;
     if(!/^[a-zA-Z0-9_-]{1,128}$/.test(item?.id||'')||!mime.split(',').includes(item?.mimeType)||only&&item.id!==only){done('Scegli un solo file video.');return;}
     clearTimeout(timer);window.parent.postMessage({kind:'gg-drive-video-picker',fileId:item.id},portal);
    });
    const uri=new URL(picker.toUri().toString());
    if(!['https://docs.google.com','https://drive.google.com'].includes(uri.origin)||uri.username||uri.password)throw Error('picker-origin');
    frame=document.createElement('iframe');frame.title='Conferma del video su Google Drive';frame.className='google-video-confirm';
    frame.addEventListener('load',()=>{if(active()){clearTimeout(timer);say('');}},{once:true});
    frame.addEventListener('error',()=>done('La conferma di Google non si è aperta. Riprova.'),{once:true});
    frame.src=uri.href;main.hidden=true;document.body.append(frame);notify('gg-drive-video-picker-dialog',{open:true});
   }catch{done('Selettore Google non disponibile.');}
  }});
  token.requestAccessToken({prompt:''});
 }catch{done('Accesso Google non disponibile.');}
};
window.addEventListener('securitypolicyviolation',e=>{
 if(frame&&e.effectiveDirective==='frame-src'&&e.blockedURI){frame.dispatchEvent(new Event('error'));}
});
if(location.origin===portal&&window.parent!==window){
 window.parent.postMessage({kind:'gg-drive-video-picker-ready'},portal);
 void setup();
}
