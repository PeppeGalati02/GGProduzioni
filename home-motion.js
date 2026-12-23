const observer = new IntersectionObserver((entries) => {
  entries.forEach((entry) => {
    if (entry.isIntersecting) {
      entry.target.classList.add('visible');
      observer.unobserve(entry.target);
    }
  });
}, { rootMargin: '0px 0px 12% 0px', threshold: 0.01 });

document.querySelectorAll('.reveal, .process-step').forEach((element) => observer.observe(element));

const menuButton = document.querySelector('.menu-toggle');
const nav = document.querySelector('.nav-links');
const header = document.querySelector('.site-header');
const mouseCursor = document.querySelector('.mouse-cursor');
menuButton.addEventListener('click', () => {
  const isOpen = menuButton.getAttribute('aria-expanded') === 'true';
  menuButton.setAttribute('aria-expanded', String(!isOpen));
  menuButton.setAttribute('aria-label', isOpen ? 'Apri il menu' : 'Chiudi il menu');
  nav.classList.toggle('open', !isOpen);
  header.classList.toggle('menu-open', !isOpen);
});
function closeNav(restoreFocus=false){
  if(menuButton.getAttribute('aria-expanded')!=='true') return;
  menuButton.setAttribute('aria-expanded','false');
  menuButton.setAttribute('aria-label','Apri il menu');
  nav.classList.remove('open');header.classList.remove('menu-open');
  if(restoreFocus)menuButton.focus();
}
nav.querySelectorAll('a').forEach(link=>link.addEventListener('click',()=>closeNav()));
document.addEventListener('pointerdown',event=>{if(!header.contains(event.target))closeNav()});
document.addEventListener('keydown',event=>{if(event.key==='Escape')closeNav(true)});

document.querySelector('#year').textContent = new Date().getFullYear();

const aura = document.querySelector('.pointer-aura');
if (aura && window.matchMedia('(pointer: fine)').matches) {
  let pointerX = window.innerWidth / 2;
  let pointerY = window.innerHeight / 2;
  let frameRequested = false;
  window.addEventListener('pointermove', (event) => {
    pointerX = event.clientX;
    pointerY = event.clientY;
    if (!frameRequested) {
      frameRequested = true;
      requestAnimationFrame(() => {
        aura.style.left = `${pointerX}px`;
        aura.style.top = `${pointerY}px`;
        aura.classList.add('visible');
        frameRequested = false;
      });
    }
  }, { passive: true });
  document.querySelectorAll('a, button, .service-item, .work-card').forEach((target) => {
    target.addEventListener('pointerenter', () => aura.classList.add('is-hot'));
    target.addEventListener('pointerleave', () => aura.classList.remove('is-hot'));
  });
  document.addEventListener('pointerleave', () => aura.classList.remove('visible'));
}


const progressBar = document.querySelector('.page-progress span');
let scrollTicking = false;
window.addEventListener('scroll', () => {
  if (!scrollTicking) {
    requestAnimationFrame(() => {
      header.classList.toggle('scrolled', document.querySelector('#home').getBoundingClientRect().bottom < innerHeight - 40);
      const scrollable = document.documentElement.scrollHeight - window.innerHeight;
      if (progressBar) progressBar.style.transform = `scaleX(${scrollable > 0 ? window.scrollY / scrollable : 0})`;
      scrollTicking = false;
    });
    scrollTicking = true;
  }
}, { passive: true });

if (mouseCursor && window.matchMedia('(pointer: fine)').matches) {
  window.addEventListener('pointermove', (event) => {
    mouseCursor.style.left = `${event.clientX}px`;
    mouseCursor.style.top = `${event.clientY}px`;
    mouseCursor.classList.add('cursor-visible');
    const underPointer = document.elementFromPoint(event.clientX, event.clientY);
      const lightSurface = underPointer?.closest('.manifesto, .process, .work, .instagram-preview');
    mouseCursor.classList.toggle('on-light', Boolean(lightSurface));
  }, { passive: true });
  document.addEventListener('pointerleave', () => mouseCursor.classList.remove('cursor-visible'));
  document.querySelectorAll('a, button, h1, h2, h3, .service-item').forEach((target) => {
    target.addEventListener('pointerenter', () => mouseCursor.classList.add('cursor-hover'));
    target.addEventListener('pointerleave', () => mouseCursor.classList.remove('cursor-hover'));
  });
  document.querySelectorAll('.ig-tile').forEach((tile) => {
    tile.addEventListener('pointerenter', () => mouseCursor.classList.add('on-video'));
    tile.addEventListener('pointerleave', () => mouseCursor.classList.remove('on-video'));
  });
}

if (window.matchMedia('(pointer: fine)').matches) {
  document.querySelectorAll('.hero h1, .section h2, .story-copy h2, .process-text h3, .service-item h3, .work-statement p, .contact h2, .text-link').forEach((text) => {
    text.addEventListener('pointerenter', () => text.classList.add('cursor-focus'));
    text.addEventListener('pointerleave', () => text.classList.remove('cursor-focus'));
  });
}

const filmScroll = document.querySelector('[data-video-scroll]');
if (filmScroll) {
  const filmStage = filmScroll.querySelector('.film-stage');
  const filmVideo = filmScroll.querySelector('.film-video');
  const filmTitle = filmScroll.querySelector('.film-chapter h3');
  const filmCopy = filmScroll.querySelector('.film-chapter p');
  const filmSoundToggles = [...filmScroll.querySelectorAll('.film-sound-toggle')];
  let soundEnabled = false;
  const mobileLayout = window.matchMedia('(max-width: 760px)');
  function updateSoundControls() {
    const label = soundEnabled ? 'Audio on' : 'Audio off';
    filmSoundToggles.forEach((button) => {
      button.setAttribute('aria-pressed', String(soundEnabled));
      button.setAttribute('aria-label', soundEnabled ? 'Disattiva l’audio dei video' : 'Attiva l’audio dei video');
      const buttonLabel = button.querySelector('span');
      if (buttonLabel) buttonLabel.textContent = label;
      button.classList.toggle('is-on', soundEnabled);
    });
  }
  function setSoundEnabled(enabled) {
    soundEnabled = enabled;
    updateSoundControls();
    filmVideo.muted = !soundEnabled;
    if (soundEnabled && filmVisible) filmVideo.play().catch(() => {});
  }
  filmSoundToggles.forEach((button) => button.addEventListener('click', () => setSoundEnabled(!soundEnabled)));
  updateSoundControls();
  const chapters = [
    { src: 'public/assets/video/web/storia-eventi.mp4', title: 'Eventi e spettacoli.', copy: 'Riprese da terra e aeree, recap e aftermovie per raccontare tutta l’esperienza.' },
    { src: 'public/assets/video/web/brand-film.mp4', title: 'Brand e spot.', copy: 'Produzioni video per aziende, prodotti e professionisti: dalla visione creativa al messaggio finale.' },
    { src: 'public/assets/video/web/video-social.mp4', title: 'Contenuti social.', copy: 'Reel, video verticali e fotografie pensate per comunicare su Instagram e sulle altre piattaforme.' },
    { src: 'public/assets/video/web/produzione-live.mp4', title: 'Produzioni live.', copy: 'Riprese di concerti, spettacoli e performance con montaggio, suono e consegna nei formati richiesti.' }
  ];
  let activeChapter = -1;
  let filmVisible = false;
  let pendingResume = null;
  function sizeFilmFrame() {
    const videoWidth = filmVideo.videoWidth || 16;
    const videoHeight = filmVideo.videoHeight || 9;
    const portrait = videoHeight > videoWidth;
    const ratio = videoWidth / videoHeight;
    const stageWidth = filmStage.clientWidth || window.innerWidth;
    const stageHeight = filmStage.clientHeight || window.innerHeight;
    const mobileCenter = portrait ? stageHeight * .47 : stageHeight * .44;
    const maxWidth = mobileLayout.matches
      ? (portrait ? Math.min(stageWidth * .54, stageHeight * .25) : Math.min(stageWidth * .88, 760))
      : (portrait ? Math.min(stageWidth * .34, 440) : Math.min(stageWidth * .6, 1060));
    const maxHeight = mobileLayout.matches
      ? (portrait ? stageHeight * .44 : Math.min(stageWidth * .495, 430))
      : (portrait ? Math.min(stageHeight * .8, 800) : Math.min(stageHeight * .76, 760));
    const short = window.matchMedia('(max-height:520px) and (orientation:landscape)').matches;
    const width = short ? Math.min(stageWidth * .48, Math.max(100,stageHeight - 92) * ratio) : Math.min(maxWidth, maxHeight * ratio);
    const height = width / ratio;
    const centerY = mobileLayout.matches ? mobileCenter : stageHeight * .5;
    filmStage.classList.toggle('is-portrait', portrait);
    filmStage.style.setProperty('--film-frame-width', `${width}px`);
    filmStage.style.setProperty('--film-frame-height', `${height}px`);
    filmStage.style.setProperty('--film-frame-center-y', `${centerY}px`);
    filmStage.style.setProperty('--film-sound-y', `${centerY + height / 2 + 14}px`);
  }
  filmVideo.addEventListener('loadedmetadata', sizeFilmFrame);
  window.addEventListener('resize', sizeFilmFrame, { passive: true });
  sizeFilmFrame();
  function updateFilmChapter() {
    if (!filmVisible) return;
    const rect = filmScroll.getBoundingClientRect();
    const travel = Math.max(1, filmScroll.offsetHeight - window.innerHeight);
    const progress = Math.max(0, Math.min(1, -rect.top / travel));
    filmStage.style.setProperty('--film-progress', progress.toFixed(3));
    const index = Math.min(chapters.length - 1, Math.floor(progress * chapters.length));
    if (index !== activeChapter) {
      activeChapter = index;
      const chapter = chapters[index];
      filmTitle.textContent = chapter.title;
      filmCopy.textContent = chapter.copy;
      filmVideo.style.opacity = '0.15';
      if (pendingResume) filmVideo.removeEventListener('canplay', pendingResume);
      if (filmVideo.getAttribute('src') !== chapter.src) {
        filmVideo.src = chapter.src;
        filmVideo.load();
      }
      pendingResume = () => {
        if (filmVideo.getAttribute('src') !== chapter.src || !filmVisible) return;
        filmVideo.muted = !soundEnabled;
        filmVideo.play().catch(() => {});
        filmVideo.style.opacity = '';
        filmScroll.classList.remove('film-video-error');
        filmVideo.removeEventListener('canplay', pendingResume);
        pendingResume = null;
      };
      filmVideo.addEventListener('canplay', pendingResume);
      if (filmVideo.readyState >= 3) pendingResume();
    }
  }
  const filmObserver = new IntersectionObserver(([entry]) => {
    filmVisible = entry.isIntersecting;
    if (filmVisible) {
      updateFilmChapter();
      filmVideo.play().catch(() => {});
    } else filmVideo.pause();
  }, { threshold: 0.01 });
  filmObserver.observe(filmScroll);
  filmVideo.addEventListener('error', () => filmScroll.classList.add('film-video-error'));
  window.addEventListener('scroll', updateFilmChapter, { passive: true });
  window.addEventListener('resize', updateFilmChapter, { passive: true });
  updateFilmChapter();
}
// The Instagram-style preview uses self-hosted portfolio clips; only the profile link leaves the site.
const previewClips = document.querySelectorAll('[data-preview-src]');
if (previewClips.length && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const previewObserver = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      const clip = entry.target;
      if (entry.isIntersecting) {
        if (!clip.src) {
          clip.src = clip.dataset.previewSrc;
          clip.load();
        }
        clip.play().catch(() => {});
      } else {
        clip.pause();
      }
    });
  }, { rootMargin: '180px 0px', threshold: 0.1 });
  previewClips.forEach((clip) => previewObserver.observe(clip));
}

// Real portfolio films: nothing downloads until the visitor chooses a card.
const works=[...document.querySelectorAll('.gg-work-media')];
for(const media of works){
  const v=media.querySelector('video'), play=media.querySelector('button');
  play.addEventListener('click',()=>{
    for(const other of works){const ov=other.querySelector('video');if(ov!==v)ov.pause();}
    if(!v.src){v.src=v.dataset.workSrc;v.load();}
    v.controls=true;v.muted=false;media.classList.add('is-playing');play.hidden=true;
    v.play().catch(()=>{play.hidden=false;media.classList.remove('is-playing');});
  });
  v.addEventListener('ended',()=>{play.hidden=false;media.classList.remove('is-playing');});
  v.addEventListener('error',()=>{play.hidden=false;media.classList.remove('is-playing');});
}
if(works.length){
  const workObserver=new IntersectionObserver(entries=>{
    for(const entry of entries)if(!entry.isIntersecting)entry.target.querySelector('video').pause();
  },{threshold:.08});
  works.forEach(w=>workObserver.observe(w));
}

// Privacy controls: optional services are never requested before affirmative consent.
// Add the real provider IDs here only when the corresponding accounts are configured.
const PRIVACY_CONFIG = {
  googleAnalyticsId: 'G-TB4VE31LE3',
  metaPixelId: '1610886030173120' // e.g. 123456789012345
};
const CONSENT_KEY = 'gg-produzioni-consent-v1';
const cookieBanner = document.querySelector('#cookie-banner');
const cookieDialog = document.querySelector('#cookie-dialog');
const consentInputs = {
  analytics: document.querySelector('#consent-analytics'),
  marketing: document.querySelector('#consent-marketing'),
  external: document.querySelector('#consent-external')
};

let consentScrollPosition = 0;
let consentInMemory = null;

function setConsentPending(pending) {
  if (pending) {
    if (document.body.classList.contains('cookie-consent-pending')) return;
    consentScrollPosition = window.scrollY || 0;
    document.body.classList.add('cookie-consent-pending');
    document.body.style.top = `-${consentScrollPosition}px`;
    return;
  }
  if (!document.body.classList.contains('cookie-consent-pending')) return;
  document.body.classList.remove('cookie-consent-pending');
  document.body.style.removeProperty('top');
  window.scrollTo(0, consentScrollPosition);
}

function readConsent() {
  try { return consentInMemory || JSON.parse(localStorage.getItem(CONSENT_KEY) || 'null'); }
  catch { return consentInMemory; }
}

function loadGoogleAnalytics() {
  if (!PRIVACY_CONFIG.googleAnalyticsId || window.__ggGaLoaded) return;
  window.__ggGaLoaded = true;
  const script = document.createElement('script');
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(PRIVACY_CONFIG.googleAnalyticsId)}`;
  document.head.append(script);
  window.dataLayer = window.dataLayer || [];
  window.gtag = function(){ window.dataLayer.push(arguments); };
  window.gtag('js', new Date());
  window.gtag('config', PRIVACY_CONFIG.googleAnalyticsId, { anonymize_ip: true });
}

function loadMetaPixel() {
  if (!PRIVACY_CONFIG.metaPixelId || window.__ggMetaLoaded) return;
  window.__ggMetaLoaded = true;
  !(function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)})(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');
  window.fbq('init', PRIVACY_CONFIG.metaPixelId);
  window.fbq('track', 'PageView');
}

function enableExternalEmbeds() {
  document.querySelectorAll('[data-youtube-id]').forEach((placeholder) => {
    if (placeholder.dataset.loaded === 'true') return;
    const id = placeholder.dataset.youtubeId;
    if (!/^[\w-]{11}$/.test(id || '')) return;
    const frame = document.createElement('iframe');
    frame.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}`;
    frame.title = placeholder.dataset.title || 'Video YouTube';
    frame.loading = 'lazy';
    frame.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
    frame.allowFullscreen = true;
    placeholder.replaceChildren(frame);
    placeholder.dataset.loaded = 'true';
  });
  document.querySelectorAll('[data-instagram-embed]').forEach((placeholder) => {
    const url = placeholder.dataset.instagramEmbed;
    if (!placeholder.dataset.loaded && url) {
      const link = document.createElement('a');
      link.href = url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = 'Apri il contenuto su Instagram ↗';
      placeholder.replaceChildren(link);
      placeholder.dataset.loaded = 'true';
    }
  });
  enableGoogleReviews();
}

// The profile ID and Places API key live in Cloudflare Pages environment variables.
// The API route stays inert until the profile is verified and those values are set.
function enableGoogleReviews() {
  if (!['ggproduzioni.it','www.ggproduzioni.it'].includes(location.hostname)) return;
  const section = document.querySelector('[data-google-reviews]');
  const pending = section?.querySelector('[data-review-pending]');
  if (!pending || section.dataset.reviewsObserved) return;
  section.dataset.reviewsObserved = 'true';
  const activate = pending.querySelector('[data-review-activate]');
  const status = pending.querySelector('[data-review-status]');
  const setState = (state) => {
    if (activate) { activate.disabled = state === 'loading'; activate.textContent = state === 'loading' ? 'Caricamento recensioni…' : 'Riprova recensioni Google ↗'; }
    if (status) status.textContent = state === 'loading' ? 'Connessione a Google Maps in corso…' : 'Le recensioni non si sono caricate. Riprova oppure aprile direttamente su Google.';
  };
  const fail = () => { delete section.dataset.reviewsObserved; pending.hidden = false; setState('error'); };
  setState('loading');
  const observer = new IntersectionObserver((entries) => {
    if (!entries.some(entry => entry.isIntersecting)) return;
    observer.disconnect();
    fetch('/api/google-reviews', { cache: 'no-store', headers: { Accept: 'application/json' } })
      .then(response => response.ok ? response.json() : null)
      .then(result => {
        if (result?.state !== 'widget' || !/^AIza[A-Za-z0-9_-]{35}$/.test(result.key) ||
            !/^[A-Za-z0-9_-]{10,}$/.test(result.place)) { fail(); return; }
        const buildWidget = async () => {
          try {
            await google.maps.importLibrary('places');
            const widget = document.createElement('gmp-place-details');
            const request = document.createElement('gmp-place-details-place-request');
            request.setAttribute('place', result.place);
            widget.style.display = 'block';
            widget.style.maxWidth = '100%';
            const remove = () => { widget.remove(); fail(); };
            const watchdog = setTimeout(remove, 15000);
            widget.addEventListener('gmp-error', () => { clearTimeout(watchdog); remove(); }, { once: true });
            widget.addEventListener('gmp-load', () => { clearTimeout(watchdog); pending.hidden = true; }, { once: true });
            widget.append(request, document.createElement('gmp-place-rating'), document.createElement('gmp-place-reviews'));
            pending.after(widget);
          } catch { fail(); }
        };
        if (window.google?.maps?.importLibrary) { buildWidget(); return; }
        const script = document.createElement('script');
        const url = new URL('https://maps.googleapis.com/maps/api/js');
        url.search = new URLSearchParams({ key: result.key, v: 'weekly', language: 'it', loading: 'async', auth_referrer_policy: 'origin', callback: 'ggLoadReviewWidget' });
        const timeout = setTimeout(() => { delete window.ggLoadReviewWidget; script.remove(); fail(); }, 18000);
        window.ggLoadReviewWidget = () => { clearTimeout(timeout); delete window.ggLoadReviewWidget; buildWidget(); };
        script.src = url.href; script.async = true;
        script.onerror = () => { clearTimeout(timeout); delete window.ggLoadReviewWidget; script.remove(); fail(); };
        document.head.append(script);
      })
      .catch(fail);
  }, { rootMargin: '140px 0px', threshold: 0.01 });
  observer.observe(section);
}

function applyConsent(consent) {
  if (consent.analytics) loadGoogleAnalytics();
  if (consent.marketing) loadMetaPixel();
  if (consent.external) enableExternalEmbeds();
}

function storeConsent(consent) {
  const complete = { necessary: true, analytics: Boolean(consent.analytics), marketing: Boolean(consent.marketing), external: Boolean(consent.external), savedAt: new Date().toISOString() };
  const previous = readConsent();
  consentInMemory = complete;
  try { localStorage.setItem(CONSENT_KEY, JSON.stringify(complete)); }
  catch { /* Continue without persistent storage in private and offline previews. */ }
  const revoked = previous && ['analytics', 'marketing', 'external'].some((key) => previous[key] && !complete[key]);
  if (revoked) { window.location.reload(); return; }
  cookieBanner.hidden = true;
  if (cookieDialog.open) cookieDialog.close();
  setConsentPending(false);
  applyConsent(complete);
}

function openCookiePreferences() {
  const current = readConsent();
  Object.entries(consentInputs).forEach(([key, input]) => { input.checked = Boolean(current?.[key]); });
  if (cookieDialog && !cookieDialog.open) cookieDialog.showModal();
}

if (cookieBanner && cookieDialog) {
  const savedConsent = readConsent();
  cookieBanner.hidden = Boolean(savedConsent);
  setConsentPending(!savedConsent);
  if (savedConsent) applyConsent(savedConsent);
  document.querySelectorAll('[data-cookie-settings]').forEach((button) => button.addEventListener('click', openCookiePreferences));
  document.querySelector('[data-review-activate]')?.addEventListener('click', () => { const current = readConsent() || {}; storeConsent({ analytics: Boolean(current.analytics), marketing: Boolean(current.marketing), external: true }); });
  document.querySelector('[data-cookie-customize]')?.addEventListener('click', openCookiePreferences);
  document.querySelectorAll('[data-cookie-reject]').forEach((button) => button.addEventListener('click', () => storeConsent({})));
  document.querySelector('[data-cookie-accept]')?.addEventListener('click', () => storeConsent({ analytics: true, marketing: true, external: true }));
  document.querySelector('[data-cookie-save]')?.addEventListener('click', () => storeConsent(Object.fromEntries(Object.entries(consentInputs).map(([key, input]) => [key, input.checked]))));
  cookieDialog.addEventListener('click', (event) => { if (event.target === cookieDialog) cookieDialog.close(); });
  if (new URLSearchParams(window.location.search).has('privacy-settings')) openCookiePreferences();
}

// Future YouTube/Instagram embeds stay blank until the relevant category is enabled.
document.querySelectorAll('[data-youtube-id], [data-instagram-embed]').forEach((embed) => {
  if (readConsent()?.external) return;
  const gate = document.createElement('button');
  gate.type = 'button';
  gate.className = 'external-consent-gate';
  gate.textContent = 'Consenti i contenuti esterni per visualizzare';
  gate.addEventListener('click', openCookiePreferences);
  embed.append(gate);
});

