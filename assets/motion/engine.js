// Playback for motion figures. A scene is { setup(stage) -> { draw(t), clear() } }, where
// draw is a pure function of time. That is what lets the same scene play here, seek
// anywhere, and render frame by frame in HyperFrames.
//
// The figure in the page is the last frame. clear() takes every trace of motion away,
// so before and after playback the reader has plain HTML.

export const clamp = (x) => Math.min(1, Math.max(0, x));
// Progress from a to b, eased. One curve everywhere: quick to leave, slow to settle.
export const ease = (t, a, b) => 1 - Math.pow(1 - clamp((t - a) / (b - a)), 3);
export const linear = (t, a, b) => clamp((t - a) / (b - a));
// Chapter boundaries as fractions: opcode, registers, offset, immediate.
export const CUTS = [0, 0.125, 0.25, 0.5, 1];

// Set inline styles and remember which, so clear() can undo exactly those.
export function styler() {
  const touched = new Map();
  const set = (el, prop, value) => {
    if (!touched.has(el)) touched.set(el, new Set());
    touched.get(el).add(prop);
    // A finished effect is taken off, so the browser draws the element like any other.
    const spent = (prop === 'opacity' && value === 1) || (prop === 'clip-path' && /^inset\((0(px|%)? ?)+\)$/.test(value));
    if (spent) el.style.removeProperty(prop);
    else el.style.setProperty(prop, value);
  };
  set.clear = () => { touched.forEach((props, el) => props.forEach((p) => el.style.removeProperty(p))); touched.clear(); };
  return set;
}

export function mount(fig, scene) {
  const duration = Number(fig.dataset.duration);
  const say = JSON.parse(fig.dataset.say);
  const stage = fig.firstElementChild;
  const button = fig.querySelector('.motion-play');
  const verb = button.querySelector('.motion-verb');
  const track = fig.querySelector('.motion-track');
  const caption = fig.querySelector('figcaption');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const chapter = (t) => { let i = 3; while (i && t < CUTS[i] * duration) i--; return i; };

  let live = null, t = 0, raf = 0, last = 0, width = 0;

  const range = document.createElement('input');
  range.type = 'range';
  range.min = 0;
  range.max = duration;
  range.step = 0.05;
  range.className = 'motion-seek';
  range.setAttribute('aria-label', `Position in figure: ${button.querySelector('.sr-only').textContent.replace(/^ figure: /, '')}`);
  track.replaceChildren(range);

  const line = document.createElement('span');
  line.className = 'say';
  line.setAttribute('aria-hidden', 'true'); // the slider speaks it
  caption.append(line);

  function show() {
    const i = chapter(t);
    if (line.textContent !== say[i]) line.textContent = say[i];
    range.value = t;
    range.style.setProperty('--at', t / duration);
    const spoken = `${Math.round(t)} of ${duration} seconds. ${say[i]}`;
    if (range.getAttribute('aria-valuetext') !== spoken) range.setAttribute('aria-valuetext', spoken);
  }
  function label() {
    fig.classList.toggle('is-playing', raf !== 0);
    verb.textContent = still.matches ? (t >= duration ? 'Restart' : 'Next') : raf ? 'Pause' : t >= duration ? 'Replay' : 'Play';
  }
  function open() {
    if (live) return;
    fig.classList.add('is-live');
    width = stage.clientWidth;
    live = scene.setup(stage);
  }
  function seek(to) {
    t = Math.min(duration, Math.max(0, to));
    if (t >= duration) close();
    else { open(); live.draw(t); }
    show();
  }
  function close() {
    stop();
    if (live) { live.clear(); live = null; }
    fig.classList.remove('is-live');
  }
  function stop() { cancelAnimationFrame(raf); raf = 0; label(); }
  function tick(now) {
    seek(t + Math.min(0.1, (now - last) / 1000));
    last = now;
    if (live) raf = requestAnimationFrame(tick);
    else label();
  }
  function play() {
    const fresh = t === 0 || t >= duration;
    if (fresh) t = 0;
    seek(t);
    if (fresh) stage.animate([{ opacity: 0 }, { opacity: 1 }], 200);
    last = performance.now();
    raf = requestAnimationFrame(tick);
    label();
  }
  // Reduced motion: each press shows the end of the next chapter, with nothing moving.
  function step() {
    const next = t >= duration ? 1 : chapter(t + 0.02) + 1;
    seek(next === 4 ? duration : CUTS[next] * duration - 0.01);
    label();
  }

  button.addEventListener('click', () => (still.matches ? step() : raf ? stop() : play()));
  range.addEventListener('input', () => { const to = Number(range.value); stop(); seek(to); label(); });
  range.addEventListener('keydown', (e) => {
    const i = chapter(t);
    const to = { ArrowRight: t + 1, ArrowUp: t + 1, ArrowLeft: t - 1, ArrowDown: t - 1, PageUp: CUTS[i + 1] * duration, PageDown: CUTS[t - CUTS[i] * duration > 0.5 ? i : Math.max(0, i - 1)] * duration, Home: 0, End: duration }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    stop();
    seek(to);
    label();
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden && raf) stop(); });
  new IntersectionObserver((seen) => { if (!seen[seen.length - 1].isIntersecting && raf) stop(); }).observe(fig);
  new ResizeObserver(() => {
    if (!live || stage.clientWidth === width) return;
    live.clear();
    live = null;
    open();
    live.draw(t);
  }).observe(stage);
  still.addEventListener('change', stop);
  // Paper gets the finished figure.
  addEventListener('beforeprint', () => { if (live) { seek(duration); label(); } });

  // First press.
  if (still.matches) step();
  else play();
}
