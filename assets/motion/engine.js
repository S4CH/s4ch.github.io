// Figures a reader can step through, play or seek. A scene is { setup(stage, figure) ->
// { draw(t, paused), clear() } }, where draw depends on nothing else. That is what lets the
// same scene play here, stop anywhere, and render frame by frame in HyperFrames.
//
// The figure in the page is complete HTML. clear() takes every trace of motion away.

export const clamp = (x) => Math.min(1, Math.max(0, x));
// Progress from a to b, eased. One curve everywhere: quick to leave, slow to settle.
export const ease = (t, a, b) => 1 - Math.pow(1 - clamp((t - a) / (b - a)), 3);
export const linear = (t, a, b) => clamp((t - a) / (b - a));
// Step boundaries as fractions: opcode, registers, offset, immediate.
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

// scene.cuts     where each step begins, as fractions of the length, then 1. Default CUTS.
// scene.settled  (step) => the time at which that step can be read. Default: its last moment.
// scene.holds    true if the last frame isn't the drawing in the page and should stay up.
export function mount(fig, scene, how) {
  const cuts = scene.cuts || CUTS;
  const duration = scene.duration || Number(fig.dataset.duration);
  const say = JSON.parse(fig.dataset.say);
  const last = say.length - 1;
  const stage = fig.querySelector(':scope > :not(.fig-lead)');
  const [button, back, next] = fig.querySelectorAll('.motion-play, .motion-back, .motion-next');
  const verb = button.querySelector('.motion-verb');
  const track = fig.querySelector('.motion-track');
  const caption = fig.querySelector('figcaption');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const step = (at) => { let i = last; while (i && at < cuts[i] * duration - 0.001) i--; return i; };
  const settled = (i) => (i === last && !scene.holds ? duration : scene.settled ? scene.settled(i) : cuts[i + 1] * duration - 0.01);

  let live = null, t = 0, raf = 0, before = 0, width = 0, goal = duration, at = -1;

  const range = document.createElement('input');
  range.type = 'range';
  range.min = 0;
  range.max = duration;
  range.step = 0.05;
  range.className = 'motion-seek';
  range.style.setProperty('--ticks', cuts.slice(1, -1).map((c) => `linear-gradient(var(--tick) 0 0) ${c * 100}% 0 / 1px 100% no-repeat`).join(','));
  range.setAttribute('aria-label', `Position in figure: ${fig.dataset.name}`);
  track.replaceChildren(range);

  const line = document.createElement('span');
  line.className = 'say';
  line.setAttribute('aria-hidden', 'true'); // the slider and the status line speak it
  if (!scene.speaks) caption.append(line);
  const status = document.createElement('span');
  status.className = 'sr-only';
  status.setAttribute('role', 'status');
  fig.append(status);

  // The status line may have just been added, so give screen readers a moment to notice it.
  let telling = 0;
  const tell = (i) => { clearTimeout(telling); telling = setTimeout(() => { status.textContent = `Step ${i + 1} of ${last + 1}. ${say[i]}`; }, 100); };

  // The slider says where it is, so an old message mustn't linger.
  const hush = () => { clearTimeout(telling); status.textContent = ''; };

  function show() {
    const i = step(t);
    if (line.textContent !== say[i]) line.textContent = say[i];
    range.value = t;
    range.style.setProperty('--at', t / duration);
    const spoken = `Step ${i + 1} of ${last + 1}. ${say[i]}`;
    if (range.getAttribute('aria-valuetext') !== spoken) range.setAttribute('aria-valuetext', spoken);
    if (i === at) return;
    at = i;
    label();
    if (raf) tell(i);
  }
  function label() {
    const i = step(t), done = t >= duration;
    fig.classList.toggle('is-playing', raf !== 0);
    fig.classList.toggle('is-end', i === last && t >= settled(last) - 0.02);
    verb.textContent = still.matches ? 'Start again' : raf ? 'Pause' : done || (scene.holds && i === last) ? 'Replay' : 'Play';
    back.setAttribute('aria-disabled', String(i === 0));
    next.setAttribute('aria-disabled', String(i === last && t >= settled(last) - 0.02));
  }
  function open() {
    if (live) return;
    fig.classList.add('is-live');
    width = stage.clientWidth;
    live = scene.setup(stage, fig);
  }
  function seek(to, paused = !raf) {
    t = Math.min(duration, Math.max(0, to));
    if (t >= duration && !scene.holds) close();
    else { open(); live.draw(t, paused); }
    show();
  }
  function close() {
    stop();
    if (live) { live.clear(); live = null; }
    fig.classList.remove('is-live');
  }
  function stop() {
    cancelAnimationFrame(raf);
    if (raf && live) live.draw(t, true);
    raf = 0;
    label();
  }
  function tick(now) {
    seek(Math.min(goal, t + Math.min(0.1, (now - before) / 1000)));
    before = now;
    if (live && t < goal) raf = requestAnimationFrame(tick);
    else { raf = 0; label(); }
  }
  function run(to) {
    goal = to;
    before = performance.now();
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(tick);
    label();
  }
  function play() {
    if (still.matches) { next.focus(); return go(t >= duration || step(t) === last ? 0 : step(t) + 1); }
    const fresh = !live || t >= duration || (scene.holds && step(t) === last);
    if (fresh) t = 0;
    seek(t);
    if (fresh) stage.animate([{ opacity: 0 }, { opacity: 1 }], 200);
    run(duration);
    if (fresh) tell(0);
  }
  // One step, then wait. Going back, or with reduced motion, nothing moves.
  function go(i) {
    stop();
    if (still.matches || i < step(t) || !live) seek(i === 0 && scene.settled ? scene.settled(0) : settled(i));
    else { if (step(t) !== i) seek(cuts[i] * duration, false); run(settled(i)); }
    tell(i);
    label();
  }

  button.addEventListener('click', () => (raf ? stop() : play()));
  back.addEventListener('click', () => { const i = step(t); if (i) go(i - 1); });
  next.addEventListener('click', () => {
    const i = step(t);
    if (i < last) go(i + 1);
    else if (t < settled(i)) { stop(); seek(settled(i)); label(); }
  });
  range.addEventListener('input', () => { const to = Number(range.value); hush(); stop(); seek(to); label(); });
  range.addEventListener('keydown', (e) => {
    const i = step(t);
    const to = { ArrowRight: t + 1, ArrowUp: t + 1, ArrowLeft: t - 1, ArrowDown: t - 1, PageUp: settled(Math.min(last, i + 1)), PageDown: settled(Math.max(0, i - 1)), Home: 0, End: duration }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    hush();
    stop();
    seek(to);
    label();
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden && raf) stop(); });
  new IntersectionObserver((seen) => { if (!seen[seen.length - 1].isIntersecting && raf) stop(); }).observe(fig);
  const redraw = () => {
    if (!live) return;
    live.clear();
    live = null;
    open();
    live.draw(t, !raf);
  };
  new ResizeObserver(() => { if (live && stage.clientWidth !== width) redraw(); }).observe(stage);
  // A canvas doesn't follow the stylesheet by itself.
  if (scene.paints) {
    new MutationObserver(redraw).observe(document.documentElement, { attributeFilter: ['data-theme'] });
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', redraw);
  }
  still.addEventListener('change', stop);
  // Paper gets the finished figure.
  let printed = null;
  addEventListener('beforeprint', () => { if (live) { printed = t; close(); } });
  addEventListener('afterprint', () => { if (printed !== null) { seek(printed); printed = null; label(); } });

  // First press.
  if (how === 'step') go(0);
  else play();
}
