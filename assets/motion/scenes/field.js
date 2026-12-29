// From one link to 209,736 URLs, each step pulling further back, then to nothing.
// A press at any point moves on, and the drawing depends only on the time.
//
// Every mark is the same size in the world being drawn, so area is count and nothing else.
// Marks are laid down in a square spiral from the first one. That order carries no meaning;
// it only means each picture sits in the middle of the next, drawn to the same scale.
import { clamp, ease, linear, mount } from '../engine.js';

const MOVE = 1.7;

// The marks 1..n of the spiral cover this square, plus one run of `rest` along an edge.
// Square k x k spans [lo, lo + k). Odd squares finish at the corner where the next run starts.
export function shape(n) {
  const k = Math.floor(Math.sqrt(n)), lo = -Math.floor((k - 1) / 2), runs = [];
  let rest = n - k * k;
  if (rest) {
    // Below an odd square going right, or above an even one going left. Then round the corner.
    const a = Math.min(rest, k + 1), odd = k % 2;
    runs.push(odd ? [lo, lo + k, a, 1] : [lo + k - a, lo - 1, a, 1]);
    rest -= a;
    if (rest) runs.push(odd ? [lo + k, lo + k - rest, 1, rest] : [lo - 1, lo, 1, rest]);
  }
  return { k, x: lo, y: lo, runs };
}

// The box that holds picture n, centred the way the page draws it.
function frame(n) {
  const s = shape(n);
  let x0 = s.x, y0 = s.y, x1 = s.x + s.k, y1 = s.y + s.k;
  for (const [x, y, w, h] of s.runs) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x + w); y1 = Math.max(y1, y + h); }
  return { x: x0, y: y0, side: Math.max(x1 - x0, y1 - y0) };
}

// `words` are the steps in data/motion.yaml, or the ones a film uses.
export const scene = (words) => {
  let sum = 0, big = 0;
  const views = words.map((w, i) => {
    const v = { n: w.count, view: w.view || '', start: sum, was: w.view ? 0 : big || w.count };
    sum += w.secs;
    if (!w.view) big = w.count;
    return v;
  });
  const steps = views.length;
  return {
    cuts: [...views.map((v) => v.start / sum), 1],
    settled: (i) => views[i].start + MOVE + 0.05,
    duration: sum,
    holds: true,
    speaks: true,
    paints: true,
    setup(stage, fig) {
      const plot = stage.querySelector('.field-plot');
      const read = stage.querySelector('.field-read');
      const rest = read.innerHTML;
      const canvas = document.createElement('canvas');
      const side = plot.clientWidth, height = plot.clientHeight, dpr = Number(fig.dataset.scale) || Math.min(3, window.devicePixelRatio || 1);
      canvas.width = Math.round(side * dpr);
      canvas.height = Math.round(height * dpr);
      plot.append(canvas);
      const g = canvas.getContext('2d');
      const css = getComputedStyle(stage);
      const probe = (name) => { const s = document.createElement('span'); s.style.color = `var(${name})`; plot.append(s); const c = getComputedStyle(s).color; s.remove(); return c; };
      const [ink, accent, paper, edge] = ['--mark', '--accent', '--paper', '--ink-2'].map(probe);
      const serif = css.fontFamily;
      let shown = -1;

      function say(i) {
        if (shown === i) return;
        shown = i;
        const w = words[i];
        read.innerHTML = '<p class="field-kind"></p><p class="field-n"></p><p class="field-say"></p><p class="field-key"></p>';
        const [kind, n, text, key] = read.children;
        kind.textContent = w.kind;
        n.textContent = w.n;
        text.textContent = w.say;
        if (w.key) key.textContent = w.key; else key.remove();
      }

      // A third of a small mark, as in the page's drawing, and a sliver of a large one.
      const space = (c) => Math.min(c * 0.34, Math.max(c * 0.02, 1.7 * dpr));
      // Fill the union of n marks, then cut the gaps out of it. Two passes however many marks.
      function marks(n, cam, colour, alpha) {
        if (alpha <= 0) return;
        const c = cam.cell, s = shape(n);
        const X = (x) => (x - cam.x) * c, Y = (y) => (y - cam.y) * c;
        const boxes = [[s.x, s.y, s.k, s.k], ...s.runs];
        g.save();
        g.globalAlpha = alpha;
        g.fillStyle = colour;
        g.beginPath();
        for (const [x, y, w, h] of boxes) g.rect(X(x), Y(y), w * c, h * c);
        g.fill();
        g.restore();
      }
      function gaps(cam) {
        const c = cam.cell, gap = space(c);
        // Below about three device pixels a mark, single gaps can't be drawn. Use their average.
        const fine = clamp((c - 2) / 2);
        const w = canvas.width, h = canvas.height;
        g.fillStyle = paper;
        if (fine < 1) { g.save(); g.globalAlpha = (1 - fine) * 0.42; g.fillRect(0, 0, w, h); g.restore(); }
        if (!fine) return;
        g.save();
        g.globalAlpha = fine;
        for (let x = Math.floor(cam.x); (x - cam.x) * c < w; x++) g.fillRect((x - cam.x) * c, 0, gap, h);
        for (let y = Math.floor(cam.y); (y - cam.y) * c < h; y++) g.fillRect(0, (y - cam.y) * c, w, gap);
        g.restore();
      }
      // Once the gaps blur into a tint, keep the ochre readable.
      const tint = (n, cam, alpha) => marks(n, cam, accent, 0.6 * alpha * (1 - clamp((cam.cell - 2) / 2)));
      const camera = (f) => ({ x: f.x, y: f.y, cell: canvas.width / f.side, side: f.side });
      // Pull away at an even rate: the side of the frame grows by a constant factor.
      function between(a, b, p) {
        const sideNow = a.side * Math.pow(b.side / a.side, p);
        const q = a.side === b.side ? p : (sideNow - a.side) / (b.side - a.side);
        return camera({ x: a.x + (b.x - a.x) * q, y: a.y + (b.y - a.y) * q, side: sideNow });
      }
      // The page's own drawing of 8,739 is 93 across. Match it, so opening the figure moves nothing.
      const FULL = { x: shape(8739).x, y: shape(8739).y, side: 93 };
      const frameOf = (i) => (views[i].n === 8739 ? FULL : frame(views[i].n));

      return {
        draw(t, paused) {
          let i = steps - 1;
          while (i && t < views[i].start - 1e-6) i--;
          const v = views[i], into = t - v.start;
          const p = i ? 1 - Math.pow(1 - linear(into, 0, MOVE), 2.4) : 1;
          // The last words leave before the next arrive. A paused figure shows its own step's words.
          const leaving = i && !paused && into < 0.15;
          say(leaving ? i - 1 : i);
          [...read.children].forEach((el, k) => { el.style.opacity = leaving ? 1 - into / 0.15 : i && !paused ? ease(into, 0.15 + k * 0.12, 0.65 + k * 0.12) : 1; });
          g.clearRect(0, 0, canvas.width, canvas.height);

          const to = frameOf(i), from = i ? frameOf(i - 1) : to;
          const cam = i ? between(from, to, p) : camera(to);
          if (v.view === 'gone') {
            // Back to the domains, which are then gone.
            const gone = linear(p, 0.55, 1);
            const last = views[i - 1].n;
            if (last > v.n) marks(last, cam, ink, 1 - linear(p, 0, 0.45));
            marks(v.n, cam, ink, 1);
            // Hold the ochre until everything around it has gone.
            const hold = 1 - linear(p, 0.5, 0.75);
            marks(views[i - 1].was, cam, accent, hold);
            gaps(cam);
            tint(views[i - 1].was, cam, hold);
            // What is left is a trace of each mark, inside the outline of them all.
            if (gone) { g.save(); g.globalAlpha = gone * 0.72; g.fillStyle = paper; g.fillRect(0, 0, canvas.width, canvas.height); g.restore(); outline(cam, gone); }
            return;
          }
          marks(v.n, cam, ink, 1);
          // What was there a moment ago turns ochre as the view leaves it.
          const turn = i < 2 ? 1 : linear(into, 0, 0.35);
          if (turn < 1) marks(views[i - 1].was, cam, accent, 1);
          marks(v.was, cam, accent, turn);
          gaps(cam);
          tint(v.was, cam, turn);
          // The one name, written on its mark.
          const near = i === 0 ? 1 : i === 1 ? 1 - linear(p, 0, 0.35) : 0;
          if (near) {
            const c = cam.cell, x = (0 - cam.x) * c + c * 0.21, size = c * 0.128;
            g.save(); g.globalAlpha = near; g.fillStyle = paper; g.textBaseline = 'alphabetic';
            g.font = `400 ${size}px ${serif}`;
            ['grapefruit', 'kiwi', 'lime'].forEach((s, k) => g.fillText(s, x, (0 - cam.y) * c + c * 0.38 + k * size * 1.16));
            g.font = `400 ${c * 0.05}px "IBM Plex Mono", monospace`;
            g.fillText('.surge[.]sh', x, (0 - cam.y) * c + c * 0.38 + 2.75 * size * 1.16);
            g.restore();
          }
        },
        clear() { canvas.remove(); read.innerHTML = rest; },
      };

      // Around the square and the short run beneath it.
      function outline(cam, alpha) {
        const c = cam.cell, sq = shape(8739), [run] = sq.runs, e = dpr / 2;
        const X = (x) => (x - cam.x) * c, Y = (y) => (y - cam.y) * c;
        g.save(); g.globalAlpha = alpha; g.strokeStyle = edge; g.lineWidth = dpr;
        g.beginPath();
        g.moveTo(X(sq.x) + e, Y(sq.y) + e); g.lineTo(X(sq.x + sq.k) - e, Y(sq.y) + e); g.lineTo(X(sq.x + sq.k) - e, Y(sq.y + sq.k) - e);
        g.lineTo(X(run[0] + run[2]) - e, Y(sq.y + sq.k) - e); g.lineTo(X(run[0] + run[2]) - e, Y(run[1] + 1) - e); g.lineTo(X(sq.x) + e, Y(run[1] + 1) - e);
        g.closePath(); g.stroke(); g.restore();
      }
    },
  };
};
export default (fig, how) => mount(fig, scene(JSON.parse(fig.dataset.words)), how);
