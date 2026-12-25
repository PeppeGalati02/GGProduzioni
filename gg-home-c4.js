(() => {
  'use strict';
  const $ = (s, root=document) => root.querySelector(s);
  const $$ = (s, root=document) => [...root.querySelectorAll(s)];
  const asset = '/public/assets/redesign/';
  const web = '/public/assets/video/web/';
  const root = document.body;
  if(!root.classList.contains('gg-c4'))return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const photos={events:asset+'hero-events.jpg',drone:asset+'hero-drone.jpg',brand:asset+'hero-brand.jpg',social:asset+'hero-social.jpg',molendini:asset+'molendini.jpg',elite:asset+'elite.jpg',guerimba:asset+'guerimba.jpg',ferrari:asset+'ferrari.jpg',events1:asset+'service-events-1.jpg',events2:asset+'service-events-2.jpg',events3:asset+'service-events-3.jpg'};
  const fallbackPhotos={
    [photos.events]:web+'brand-film.jpg',[photos.drone]:web+'storia-eventi.jpg',[photos.brand]:web+'produzione-live.jpg',[photos.social]:web+'natale-camigliatello.jpg',
    [photos.events1]:web+'storia-eventi.jpg',[photos.events2]:web+'storia-eventi.jpg',[photos.events3]:web+'storia-eventi.jpg',
    [photos.molendini]:'/public/assets/logo-bianco.png',[photos.elite]:'/public/assets/logo-bianco.png',[photos.guerimba]:'/public/assets/logo-bianco.png',[photos.ferrari]:web+'video-social.jpg',
    [asset+'maps-cover.png']:'/public/assets/giuseppe-manifesto.jpg'
  };
  const setImage=(img,src,alt='')=>{if(!img)return;img.alt=alt;img.src=src;};
  const fallbackImage=(e)=>{const img=e.target;if(!(img instanceof HTMLImageElement))return;const old=new URL(img.src,location.href).pathname,fallback=fallbackPhotos[old];if(fallback&&new URL(fallback,location.href).pathname!==old)img.src=fallback;};
  document.addEventListener('error',fallbackImage,true);
  // Some static images can have failed before this script executed. Retry the known local fallback once.
  $$('img').forEach(img=>{if(img.complete&&!img.naturalWidth)fallbackImage({target:img})});
  const film={
    presentation:{title:'Film di presentazione · GG Produzioni',src:'/public/film/gg.mp4',poster:'/public/film/gg.jpg',route:'#studio'},
    events:{title:'Notte della Matricola · UNICAL',src:web+'brand-film.mp4',poster:photos.events,route:'/videomaker-eventi.html'},
    drone:{title:'Motta Filocastro dall’alto',src:asset+'hero-drone.mp4',poster:photos.drone,route:'/riprese-drone-fotografia.html'},
    brand:{title:'Woodmaster Gaming · Brand film',src:web+'produzione-live.mp4',poster:photos.brand,route:'/video-aziendali.html'},
    social:{title:'Natale a Camigliatello',src:web+'natale-camigliatello.mp4',poster:photos.social,route:'/video-social.html'},
    molendini:{title:'Molendini · Vagabonda',src:asset+'molendini.mp4',poster:photos.molendini,route:'/video-social.html'},
    ferrari:{title:'Ferrari a Cosenza',src:web+'video-social.mp4',poster:photos.ferrari,route:'/riprese-drone-fotografia.html'},
    elite:{title:'Elite Fitness Montalto',src:asset+'elite.mp4',poster:photos.elite,route:'/video-social.html'},
    guerimba:{title:'Guerimba',src:asset+'guerimba.mp4',poster:photos.guerimba,route:'/videomaker-eventi.html'}
  };
  const slides=[
    {key:'events',title:'Notte della Matricola · UNICAL',kind:'EVENTI E AFTERMOVIE',caption:'Eventi e aftermovie',photo:photos.events,alt:'Performance musicale e pubblico durante la Notte della Matricola'},
    {key:'drone',title:'Motta Filocastro dall’alto',kind:'RIPRESE AEREE',caption:'Riprese aeree',photo:photos.drone,alt:'Ripresa aerea di Motta Filocastro'},
    {key:'brand',title:'Woodmaster Gaming · Spot',kind:'BRAND FILM',caption:'Video aziendali e brand film',photo:photos.brand,alt:'Film per Woodmaster Gaming'},
    {key:'social',title:'Natale a Camigliatello',kind:'CONTENUTI SOCIAL',caption:'Contenuti social',photo:photos.social,alt:'Il villaggio natalizio a Camigliatello'}
  ];
  let active=1;const gallery=$('.gallery'),main=$('.frame-main'),tabs=$$('[data-hero-index]'),prev=$('[data-carousel-side=prev]'),next=$('[data-carousel-side=next]'),play=$('[data-hero-play]');
  function fade(node){if(reduced.matches||!node)return;node.classList.remove('c4-fade');void node.offsetWidth;node.classList.add('c4-fade');}
  function side(button,index){if(!button)return;const value=slides[index];button.setAttribute('aria-label','Mostra '+value.caption);setImage($('img',button),value.photo,'');$('.frame-label',button).textContent=value.caption;}
  function choose(index,animate=true){active=(index+slides.length)%slides.length;const slide=slides[active];setImage($('img',main),slide.photo,slide.alt);$('[data-hero-kind]',main).textContent=slide.kind;$('[data-hero-title]',main).textContent=slide.title;play.setAttribute('aria-label','Guarda il progetto '+slide.title);side(prev,(active+slides.length-1)%slides.length);side(next,(active+1)%slides.length);tabs.forEach((tab,i)=>{tab.classList.toggle('active',i===active);tab.setAttribute('aria-pressed',String(i===active))});if(animate)fade(main);}
  prev.addEventListener('click',()=>choose(active-1));next.addEventListener('click',()=>choose(active+1));tabs.forEach((tab,i)=>{tab.addEventListener('click',()=>choose(i));tab.addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();choose(e.key==='Home'?0:e.key==='End'?slides.length-1:active+(e.key==='ArrowRight'?1:-1));tabs[active].focus()})});
  let swipe=null;gallery.addEventListener('touchstart',e=>{if(e.touches.length!==1)return;swipe={x:e.touches[0].clientX,y:e.touches[0].clientY}},{passive:true});gallery.addEventListener('touchend',e=>{if(!swipe)return;const point=e.changedTouches[0];if(point){const dx=point.clientX-swipe.x,dy=point.clientY-swipe.y;if(Math.abs(dx)>45&&Math.abs(dx)>Math.abs(dy)*1.3)choose(active+(dx<0?1:-1))}swipe=null},{passive:true});gallery.addEventListener('touchcancel',()=>swipe=null,{passive:true});
  const services=[
    {title:'Ogni momento.\nUna storia da rivivere.',label:'EVENTI E AFTERMOVIE',desc:'Festival, concerti, spettacoli e feste: riprese e montaggio per raccontare l’energia dell’evento.',caption:'FACÌMU ROTA · MOTTA FILOCASTRO',images:[photos.events1,photos.events2,photos.events3],alt:['Facìmu Rota dall’alto','Spettacolo durante Facìmu Rota','Performance durante Facìmu Rota'],route:'/videomaker-eventi.html'},
    {title:'Il tuo suono.\nUna nuova immagine.',label:'VIDEOCLIP MUSICALI',desc:'Ideazione, riprese e montaggio di videoclip, performance e contenuti visuali per artisti e musicisti.',caption:'PERFORMANCE MUSICALE · PORTFOLIO',images:[photos.events,photos.events2,photos.events3],alt:['Performance musicale','Spettacolo dal vivo','Musica durante un evento'],route:'/videoclip-musicali.html'},
    {title:'Il valore del brand.\nIn ogni inquadratura.',label:'SPOT E VIDEO AZIENDALI',desc:'Spot, brand film, presentazioni e video di prodotto per raccontare la tua attività con una direzione visuale riconoscibile.',caption:'WOODMASTER GAMING · BRAND FILM',images:[photos.brand,photos.molendini,photos.elite],alt:['Video Woodmaster Gaming','Spot per Molendini','Contenuti fitness'],route:'/video-aziendali.html'},
    {title:'Contenuti che\nsi fanno notare.',label:'SOCIAL E MARKETING',desc:'Video verticali, reel, contenuti fotografici e strategia creativa per accompagnare la comunicazione del tuo brand sui canali digitali.',caption:'VIDEO SOCIAL · PORTFOLIO',images:[asset+'service-social-1.jpg',asset+'service-social-2.jpg',asset+'service-social-3.jpg'],alt:['Contenuti social di portfolio','Contenuti social di portfolio','Contenuti social di portfolio'],route:'/video-social.html'},
    {title:'Cambia punto\ndi vista.',label:'DRONE E FOTOGRAFIA',desc:'Riprese aeree, fotografia di eventi, attività, strutture e prodotti: uno sguardo preciso su luoghi e dettagli.',caption:'MOTTA FILOCASTRO · RIPRESE AEREE',images:[photos.drone,photos.events1,photos.ferrari],alt:['Ripresa aerea Motta Filocastro','Ripresa aerea del borgo durante un evento','Ferrari a Cosenza'],route:'/riprese-drone-fotografia.html'},
    {title:'La tua presenza\nprende forma online.',label:'SITI WEB',desc:'Siti web e presenza digitale, con struttura chiara, design coerente e contenuti visivi pensati per farti trovare.',caption:'IL TOCCO · SITO WEB',images:[asset+'service-web-1.png',asset+'service-web-2.png',asset+'service-web-3.png'],alt:['Sito web Il Tocco: homepage','Sito web Il Tocco: contenuti','Sito web Il Tocco: interfaccia'],route:'/siti-web.html'}
  ];
  const serviceButtons=$$('[data-service]'),servicePanel=$('.service-display'),serviceLink=$('[data-service-link]'),serviceContact=$('[data-service-contact]');
  function service(index){const s=services[index];if(!s)return;serviceButtons.forEach((button,i)=>{button.classList.toggle('selected',i===index);button.setAttribute('aria-pressed',String(i===index))});$$('.collage-image img',servicePanel).forEach((img,i)=>setImage(img,s.images[i],s.alt[i]));const caption=$('.case-caption',servicePanel);caption.replaceChildren(document.createElement('i'),document.createTextNode(' '+s.caption));$('.display-info .eyebrow',servicePanel).textContent=s.label;const heading=$('.display-info h3',servicePanel);heading.replaceChildren(...s.title.split('\n').flatMap((t,i)=>i?[document.createElement('br'),document.createTextNode(t)]:[document.createTextNode(t)]));$('.display-info p:not(.eyebrow)',servicePanel).textContent=s.desc;serviceLink.href=s.route;const messages=['un video per un evento','un videoclip musicale','uno spot o video aziendale','contenuti social','riprese aeree o fotografiche','un sito web'];serviceContact.href='https://wa.me/393791627645?text='+encodeURIComponent('Ciao Giuseppe! Vorrei informazioni e un preventivo per '+messages[index]+'.');fade(servicePanel);}
  serviceButtons.forEach((button,i)=>{button.addEventListener('click',()=>service(i));button.addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(e.key))return;e.preventDefault();const n=e.key==='Home'?0:e.key==='End'?services.length-1:(i+services.length+(['ArrowRight','ArrowDown'].includes(e.key)?1:-1))%services.length;service(n);serviceButtons[n].focus()})});
  const dialog=$('#c4-film-dialog'),video=$('[data-film-video]',dialog),title=$('#c4-film-title'),error=$('[data-film-error]',dialog),fallback=$('[data-film-fallback]',dialog);let trigger=null,filmToken=0;
  function openFilm(key,button){const data=film[key];if(!data)return;const token=++filmToken;trigger=button;title.textContent=data.title;error.hidden=true;fallback.hidden=true;fallback.href=data.route;video.hidden=false;video.poster=data.poster;video.removeAttribute('src');video.load();video.muted=true;video.src=data.src;video.preload='metadata';dialog.showModal();root.classList.add('c4-modal-open');$('[data-film-close]',dialog).focus();video.play().catch(()=>{if(token===filmToken&&video.error){error.hidden=false;fallback.hidden=false;video.hidden=true}});}
  function closeFilm(){if(dialog.open)dialog.close();}
  play.addEventListener('click',()=>openFilm(slides[active].key,play));$$('[data-film]').forEach(button=>button.addEventListener('click',()=>openFilm(button.dataset.film,button)));
  $('[data-film-close]',dialog).addEventListener('click',closeFilm);dialog.addEventListener('click',e=>{if(e.target===dialog)closeFilm()});dialog.addEventListener('close',()=>{++filmToken;video.pause();video.removeAttribute('src');video.removeAttribute('poster');video.load();video.preload='none';root.classList.remove('c4-modal-open');if(trigger?.isConnected)trigger.focus();trigger=null});video.addEventListener('error',()=>{if(dialog.open&&video.getAttribute('src')){error.hidden=false;fallback.hidden=false;video.hidden=true}});
  // Keep the existing collaboration slider behavior even in a source-only local preview.
  const strip=$('#gg-marks'),arrows=$$('.gg-slider-buttons button');if(strip&&arrows.length===2&&!document.querySelector('script[src*="collaborazioni.js"]')){const holder=arrows[0].parentElement;holder.hidden=false;const sync=()=>{arrows[0].disabled=strip.scrollLeft<2;arrows[1].disabled=strip.scrollLeft+strip.clientWidth>=strip.scrollWidth-2};arrows.forEach((b,i)=>b.addEventListener('click',()=>strip.scrollBy({left:(i?1:-1)*Math.max(120,strip.clientWidth*.8),behavior:reduced.matches?'auto':'smooth'})));strip.addEventListener('scroll',sync,{passive:true});window.addEventListener('resize',sync);sync()}
  if('IntersectionObserver'in window&&!reduced.matches){const observer=new IntersectionObserver(entries=>{for(const entry of entries)if(entry.isIntersecting){entry.target.classList.add('c4-reveal');observer.unobserve(entry.target)}},{rootMargin:'0px 0px -8% 0px',threshold:.05});$$('.next-title,.service-display,.projects-new,.profile-feature,.gearline,.gg-client-heading,.gg-event-support,.google-reviews,.close-content').forEach(e=>observer.observe(e));}
})();
