(() => {
  const room = document.querySelector('.gg-studio');
  const camera = room.querySelector('.gg-camera');
  const screen = camera.querySelector('svg');
  const points = camera.querySelector('.gg-camera-points');
  const badge = camera.querySelector('.gg-shot-badge');
  const scenes = [...room.querySelectorAll('.gg-camera-content article[data-scene]')];
  const nav = [...room.querySelectorAll('.gg-stage-nav a')];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const compact = matchMedia('(max-width:760px)');
  const profile = document.querySelector('.gg-profile-frame');
  const full = [0, 0, 1100, 660];
  const presets = {
    riprese: { frame: [101, 257, 292, 200], label: 'CAM A / RIPRESE' },
    montaggio: { frame: [413, 183, 321, 220], label: 'GG STUDIO / MONTAGGIO' },
    consegna: { frame: [568, 322, 323, 221], label: 'OUT / CONSEGNA' }
  };
  const beats = new Map(scenes.map(scene => [scene, {
    buttons: [...scene.querySelectorAll('[data-beat-button]')],
    panels: [...scene.querySelectorAll('[data-beat-copy]')]
  }]));
  let active, activeBeat = -1, frame = full, zoomTick = 0, scrollTick = 0;

  function activate(scene, index = 0) {
    if (scene === active && index === activeBeat) return;
    if (active) {
      const previous = beats.get(active);
      previous.panels.forEach(panel => panel.removeAttribute('data-current-step'));
    }
    active = scene;
    activeBeat = index;
    if (scene) {
      const {buttons, panels} = beats.get(scene);
      scene.dataset.beat = String(index);
      buttons.forEach((b, j) => b.setAttribute('aria-pressed', String(j === index)));
      panels[index].setAttribute('data-current-step', '');
    }
    paint(scene);
  }

  function zoom(target) {
    cancelAnimationFrame(zoomTick);
    const start = frame;
    if (reduced.matches || target.every((n, i) => n === start[i])) {
      frame = target;
      screen.setAttribute('viewBox', frame.join(' '));
      return;
    }
    const begin = performance.now();
    function draw(now) {
      const t = Math.max(0, Math.min(1, (now - begin) / 760));
      const ease = t < .5 ? 4 * t ** 3 : 1 - ((-2 * t + 2) ** 3) / 2;
      frame = start.map((n, i) => n + (target[i] - n) * ease);
      screen.setAttribute('viewBox', frame.map(n => n.toFixed(2)).join(' '));
      if (t < 1) zoomTick = requestAnimationFrame(draw);
    }
    zoomTick = requestAnimationFrame(draw);
  }

  function paint(scene) {
    const name = scene?.dataset.scene || 'overview';
    const beat = +(scene?.dataset.beat || 0);
    const preset = presets[name];
    const planning = name === 'riprese' && beat === 0;
    const shot = planning ? [72, 219, 390, 258] : preset?.frame ?? full;
    const push = planning || !preset ? 1 : name === 'riprese' ? [1, 1, .9, .8][beat] : [1, .9, .8][beat];
    const [x,y,w,h] = shot;
    camera.dataset.scene = name;
    camera.dataset.beat = String(beat);
    badge.textContent = planning ? 'GG STUDIO / PRE-PRODUZIONE' : preset?.label || 'GG STUDIO / PIANTA';
    points.hidden = Boolean(preset);
    nav.forEach(link => {
      if (link.hash === '#' + name) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });
    zoom([x+(w-w*push)*.5,y+(h-h*push)*.5,w*push,h*push]);
  }

  function update() {
    scrollTick = 0;
    const threshold = compact.matches
      ? Math.min((parseFloat(getComputedStyle(camera).top) || 90) + camera.offsetHeight + 99, innerHeight * .76)
      : Math.min(innerHeight * .46, 360);
    let next;
    scenes.forEach(scene => {
      if (scene.getBoundingClientRect().top <= threshold) next = scene;
    });
    let index = 0;
    if (next) beats.get(next).panels.forEach((panel, i) => {
      if (panel.getBoundingClientRect().top <= threshold) index = i;
    });
    activate(next, index);
    const bounds = profile.getBoundingClientRect();
    if (!reduced.matches && bounds.bottom > 0 && bounds.top < innerHeight) {
      const ratio = Math.max(0, Math.min(1, (innerHeight - bounds.top) / (bounds.height + innerHeight)));
      profile.style.setProperty('--gg-portrait-scale', (1.145 - ratio * .13).toFixed(3));
      profile.style.setProperty('--gg-reticle-scale', (.94 + ratio * .11).toFixed(3));
    }
  }

  function schedule() {
    if (!scrollTick) scrollTick = requestAnimationFrame(update);
  }
  beats.forEach(({buttons, panels}, section) => {
    buttons.forEach((button, i) => button.addEventListener('click', () => {
      const panel = panels[i];
      panel.focus({preventScroll: true});
      panel.scrollIntoView({block: 'start', behavior: reduced.matches ? 'instant' : 'smooth'});
      schedule();
    }));
  });
  room.classList.add('gg-camera-ready');
  if ('IntersectionObserver' in window) {
    const reveal = new IntersectionObserver((entries, observer) => entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      profile.classList.add('gg-profile-in');
      observer.unobserve(profile);
    }), {threshold: .22});
    reveal.observe(profile);
  }
  addEventListener('scroll', schedule, {passive: true});
  addEventListener('resize', schedule);
  addEventListener('pageshow', schedule);
  addEventListener('hashchange', schedule);
  reduced.addEventListener?.('change', () => paint(active));
  update();
})();
