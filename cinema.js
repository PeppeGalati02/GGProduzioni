(() => {
  const film = document.querySelector('.cinema');
  const stage = film.querySelector('.cine-stage');
  const video = film.querySelector('video');
  const button = film.querySelector('.cine-play');
  const audio = film.querySelector('.cine-audio');
  const input = film.querySelector('input');
  const title = film.querySelector('.cine-intro');
  const line = film.querySelector('.cine-line');
  const number = film.querySelector('.cine-index');
  const name = film.querySelector('.cine-name');
  const time = film.querySelector('.cine-time');
  const story = film.querySelector('.cine-story');
  const storyLabel = story.querySelector('.cine-story-label');
  const storyLines = [...story.querySelectorAll('.cine-story-title span')];
  const storyDetail = story.querySelector('.cine-story-detail');
  const error = film.querySelector('.cine-error');
  const portrait = matchMedia('(max-aspect-ratio: 1/1)');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const chapters = [
    [0.0, "La chiamata"],
    [0.0833333, "In partenza"],
    [0.2269231, "In città"],
    [0.4397436, "Sul set"],
    [0.6141026, "Il rientro"],
    [0.8025641, "Il montaggio"],
    [0.8910256, "La consegna"]
  ];
  const delivery=chapters[6][0];
  const storyCopy = [
    {label:"IL PRIMO CONTATTO",lines:["Tutto nasce", "da un’idea."],detail:"Ascoltare, capire, immaginare.",align:"left",position:"low"},
    {label:"LA PREPARAZIONE",lines:["Pronti a", "partire."],detail:"Ogni dettaglio, prima del primo ciak.",align:"left",position:"low"},
    {label:"LA RICERCA",lines:["Il luogo fa", "la storia."],detail:"La luce giusta. Il punto di vista giusto.",align:"right",position:"high"},
    {label:"SUL SET",lines:["L’attimo diventa", "cinema."],detail:"Riprese, movimento e luce.",align:"left",position:"low"},
    {label:"IL RIENTRO",lines:["Dai girati", "alla visione."],detail:"Raccogliamo ciò che abbiamo vissuto.",align:"right",position:"low"},
    {label:"LA POST-PRODUZIONE",lines:["Ogni frame", "ha un perché."],detail:"Il montaggio dà forma all’emozione.",align:"left",position:"low"},
    {label:"LA CONSEGNA",lines:["La tua storia.", "Pronta a vivere."],detail:"Dalla chiamata alla consegna.",align:"left",position:"low"}
  ];
  const offsets = {'come-lavoro':0.0333333,servizi:0.0333333,riprese:chapters[3][0],montaggio:chapters[5][0],consegna:delivery};
  for (const [id,p] of Object.entries(offsets)) {
    document.getElementById(id).style.setProperty('--position',p);
  }
  for (const [p] of chapters.slice(1)) {
    const tick = document.createElement('i');
    tick.style.left = (p*100)+'%';
    line.append(tick);
  }
  const clamp = x => Math.max(0,Math.min(1,x));
  const pad = x => String(x).padStart(2,'0');
  const clock = seconds => pad(Math.floor(seconds/60))+':'+pad(Math.floor(seconds%60));
  let duration=0,travel=0,origin=0,goal=0,progress=0,requested=0;
  let playing=false,frame=0,last=0,active=-1,lastName="",storyActive=-1;

  function layout(){
    const previousTravel=travel;
    const wasScrubbing=previousTravel>0 && scrollY>=origin && scrollY<=origin+previousTravel+1;
    travel = Math.max(0,film.offsetHeight-stage.offsetHeight);
    origin = film.getBoundingClientRect().top + scrollY;
    // Keep the frame under the viewer's finger when the phone turns.
    if (wasScrubbing && Math.abs(travel-previousTravel)>3 && !document.body.classList.contains('cookie-consent-pending')) {
      scrollTo({top:origin+goal*travel,behavior:'instant'});
    }
    onScroll();
  }
  function sound(on) {
    // All manual seeks stay silent, in either direction.
    video.muted=!on;
    audio.setAttribute('aria-pressed',String(on));
    audio.title=on ? 'Disattiva l’audio' : playing ? 'Attiva l’audio' : 'Riproduci con audio';
    audio.setAttribute('aria-label',audio.title);
  }
  function draw(){
    // Keep the performer's face in the crop on wide screens.
    const filmTime=progress*duration;
    const headroom=clamp(Math.min((filmTime-12.4)/.88,(16.15-filmTime)/.4));
    const sent=clamp((filmTime-23.64)/.9)*clamp((innerWidth/innerHeight-2)/.68);
    const y=50*(1-headroom*headroom*(3-2*headroom))+18*sent;
    const framing='50% '+Math.round(y*100)/100+'%';
    if (video.style.objectPosition!==framing) video.style.objectPosition=framing;
    const intro = clamp(1 - progress/0.024359);
    stage.style.setProperty('--intro',intro.toFixed(3));
    if (title.inert !== (intro < .1)) title.inert= intro < .1;
    stage.style.setProperty('--played',(progress*100).toFixed(3)+'%');
    const chapter = chapters.reduce((n,[p],i)=>progress >= p ? i : n,0);
    const caption = chapters[chapter][1];
    // Narrative captions use the same timeline as the film, including reverse scroll.
    // Fade to zero on chapter boundaries so no line cuts across the previous action.
    const cue=storyCopy[chapter];
    const start=chapter===0 ? .031 : chapters[chapter][0];
    const finish=chapters[chapter+1]?.[0] ?? 1;
    const fade=Math.min(.012,(finish-start)*.18);
    const ease=x=>{x=clamp(x);return x*x*(3-2*x)};
    const opacity=duration ? ease((progress-start)/fade)*(chapter===chapters.length-1 ? 1 : ease((finish-progress)/fade)) : 0;
    story.style.setProperty('--story-opacity',opacity.toFixed(3));
    story.style.setProperty('--story-rise',reduced.matches?'0px':(11*(1-opacity)).toFixed(2)+'px');
    if(storyActive!==chapter){
      story.dataset.align=cue.align;story.dataset.position=cue.position;
      storyLabel.textContent=cue.label;
      cue.lines.forEach((v,i)=>storyLines[i].textContent=v);
      storyDetail.textContent=cue.detail;
      storyActive=chapter;
    }
    if (active !== chapter || lastName!==caption) {
      number.textContent=pad(chapter+1);
      name.textContent=lastName=caption;
      active=chapter;
    }
    const label=clock(progress*duration);
    if (time.textContent !== label) time.textContent=label;
    input.value=Math.round(progress*1000);
    const description=caption+' · '+label;
    if (input.getAttribute('aria-valuetext')!==description) input.setAttribute('aria-valuetext',description);
    const state = playing ? 'playing' : progress>.999 ? 'ended' : '';
    if ((button.dataset.state || '') !== state) {
      if (state) button.dataset.state=state;
      else delete button.dataset.state;
      button.title=playing?'Pausa':state==='ended'?'Rivedi il film':'Riproduci il film';
      button.setAttribute('aria-label', button.title);
    }
  }

  // Coalesce requests while the decoder is busy, keeping only the latest target.
  function seek(){
    if (playing || video.seeking || !duration || !video.readyState) return;
    if (Math.floor(video.currentTime*30)===Math.floor(requested*30) && requested>0 && progress<1) return;
    if (Math.abs(video.currentTime-requested)>.009) video.currentTime=requested;
  }
  function alignPage(){
    if (travel) scrollTo({top:origin+progress*travel,behavior:'instant'});
  }
  function step(now){
    frame=0;
    if (playing) {
      if (duration) progress=goal=clamp(video.currentTime/duration);
      alignPage();
      draw();
      schedule();
    } else {
      const dt = last ? Math.min(64,now-last) : 17;
      progress+=(goal-progress)*(1-Math.exp(-dt/48));
      if (Math.abs(progress-goal)<.0006) progress=goal;
      requested=Math.min(progress*duration,Math.max(0,duration-.012));
      draw(); seek();
      if (goal!==progress) schedule();
    }
    last=frame?now:0;
  }
  function schedule(){
    if (!frame) frame=requestAnimationFrame(step);
  }
  function onScroll(){
    if (playing && !travel && scrollY>origin+stage.offsetHeight*.8) pause();
    if (playing || !travel || reduced.matches || document.body.classList.contains('cookie-consent-pending')) return;
    const next=clamp((scrollY-origin)/travel);
    if (next===goal && goal===progress) return;
    goal=next;
    if (Math.abs(goal-progress)>.15) progress=goal;
    schedule();
  }
  function pause(){
    if (!playing) return;
    playing=false;
    video.pause();
    sound(false);
    progress=goal=duration?clamp(video.currentTime/duration):progress;
    draw();
    schedule();
  }
  function jump(p){
    pause();
    goal=progress=clamp(p);
    alignPage();
    schedule();
  }
  function play(withSound=false){
    if (playing) {pause();return}
    if (progress>.999) jump(0);
    playing=true;
    sound(withSound);
    if (duration) video.currentTime=progress*duration;
    video.play().then(()=>{if(playing) schedule()}).catch(pause);
    draw();
  }
  function source(){
    pause();
    layout();
    duration=0;
    error.hidden=true;
    stage.classList.remove('unavailable');
    film.style.removeProperty('--travel');
    const base='public/film/gg'+(portrait.matches?'-mobile':'');
    video.poster=base+'.jpg';
    video.src=base+'.mp4?v=quality-2';
    video.load();
  }

  button.addEventListener('click',()=>play());
  audio.addEventListener('click',()=>{
    if (!playing) play(true);
    else sound(video.muted);
  });
  input.addEventListener('input',()=>jump(+input.value/1000));
  video.addEventListener('loadedmetadata',()=>{
    if (!Number.isFinite(video.duration)) return;
    duration=video.duration;
    layout();
    schedule();
  });
  video.addEventListener('loadeddata',seek);
  video.addEventListener('canplay',seek);
  video.addEventListener('pause',()=>{if (playing && !video.ended && video.paused) pause()});
  video.addEventListener('seeked',seek);
  video.addEventListener('ended',()=>jump(1));
  video.addEventListener('error',()=>{
    pause();
    if (new URL(video.src).pathname.endsWith('-mobile.mp4')) {
      video.src='public/film/gg.mp4?v=quality-2';
      video.load();
      return;
    }
    error.hidden=false;
    stage.classList.add('unavailable');
    film.style.setProperty('--travel','0px');
    layout();
  });
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
  for (const event of ['touchstart','pointerdown','wheel','keydown']) {
    window.addEventListener(event,e=>{
      if (event==='keydown' && ['Tab','Shift','Meta','Control','Alt'].includes(e.key)) return;
      const control=button.contains(e.target)||audio.contains(e.target);
      if (event==='wheel' || !control || (event==='keydown' && ![' ','Enter'].includes(e.key))) pause();
    },{passive:true,capture:true});
  }
  window.addEventListener('scroll',onScroll,{passive:true});
  window.addEventListener('resize',layout);
  window.addEventListener('pageshow',layout);
  portrait.addEventListener('change',source);
  reduced.addEventListener('change',layout);
  new ResizeObserver(layout).observe(stage);
  layout();draw();source();
})();
