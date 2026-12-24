(() => {
  const track = document.querySelector('#gg-marks');
  const controls = document.querySelector('.gg-slider-buttons');
  if (!track || !controls) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  controls.hidden = false;
  controls.querySelectorAll('button').forEach((button, index) => {
    button.addEventListener('click', () => {
      const step = track.children[1].offsetLeft - track.children[0].offsetLeft;
      const end = track.scrollWidth - track.clientWidth;
      const x = track.scrollLeft;
      const next = index ? (x >= end - 1 ? 0 : x + step) : (x <= 1 ? end : x - step);
      track.scrollTo({ left: next, behavior: reduced.matches ? 'instant' : 'smooth' });
    });
  });
})();
