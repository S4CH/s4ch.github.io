// What should an agent believe?
// Text arrives. One line of it turns into a plan. Both plans then travel to the boundary:
// the one a person allowed goes through, the one a web page asked for stops there.
import { ease, linear, mount, styler } from '../engine.js';

const smooth = (x) => x * x * (3 - 2 * x);

export const scene = {
  setup(stage) {
    const set = styler();
    const grid = (sel) => [...stage.querySelectorAll(sel + ' tr')].map((tr) => [...tr.children]);
    const reads = grid('.reads'), acts = grid('.acts');
    const gate = stage.querySelector('.gate');
    const word = gate.querySelector('.boundary');
    const box = stage.getBoundingClientRect();
    // Zoomed exports report scaled boxes, so convert back to layout pixels.
    const scale = box.width / stage.offsetWidth;
    const at = (el) => { const r = el.getBoundingClientRect(); return { x: (r.left - box.left) / scale, y: (r.top - box.top) / scale, w: r.width / scale, h: r.height / scale }; };

    // The web page's words, on their way into the plan.
    const from = at(reads[3][2].firstElementChild), to = at(acts[2][0].firstElementChild);
    const words = document.createElement('span');
    words.className = 'm-words';
    words.textContent = reads[3][2].textContent;
    // One request for each row. It rides the rule under the row, clear of the text.
    const line = at(acts[1][1]).x;
    const asks = [1, 2].map((i) => {
      const el = document.createElement('i');
      el.className = 'm-ask';
      const d = at(acts[i][0]), a = at(acts[i][2]);
      return { el, x: d.x + 14, y: d.y + d.h - 5, end: i === 1 ? line + at(acts[1][1]).w - 24 : line - 12, down: i === 1 && a.y > d.y + 1 ? a.y + a.h / 2 - 5 - (d.y + d.h - 5) : 0 };
    });
    stage.append(words, ...asks.map((a) => a.el));

    return {
      draw(t) {
        // The words fade, the cells stay. An empty cell is something nobody has recorded.
        const fade = (el, a) => set(el, 'opacity', ease(t, a, a + 0.6));
        const fill = (el, a) => fade(el.firstElementChild, a);

        // 0 to 2: text. 2 to 4: a plan, part of it the web page's.
        reads.forEach(([, , text], i) => fill(text, i ? (i - 1) * 0.35 : 0));
        acts.forEach(([decision], i) => fill(decision, [2, 3.2, 3.2][i]));
        const go = smooth(linear(t, 2.3, 3.2));
        set(words, 'transform', `translate(${from.x + (to.x - from.x) * go}px, ${from.y + (to.y - from.y) * go}px)`);
        set(words, 'opacity', linear(t, 2.2, 2.3) * (1 - linear(t, 2.95, 3.15)));

        // 4 to 8: who wrote it.
        set(stage, '--who', ease(t, 4.1, 4.7));
        reads.forEach(([source, author], i) => {
          fill(source, 4.1 + i * 0.7);
          fill(author, 4.4 + i * 0.7);
          if (author.className) set(author, 'background-size', t < 4.4 + i * 0.7 ? '0 0' : 'auto');
        });

        // 8 to 16: the boundary, what each request may do, and what happens to it.
        set(gate, '--drawn', ease(t, 8, 8.7));
        fade(word, 8.4);
        set(stage, '--may', ease(t, 8.6, 9.2));
        acts.forEach(([, authority, action], i) => {
          fill(authority, [8.6, 8.9, 9.4][i]);
          fill(action, [8.6, 11.1, 12.5][i]);
        });
        asks.forEach(({ el, x, y, end, down }, i) => {
          const start = [10.1, 11.7][i], stop = start + [1, 0.6][i];
          const p = smooth(linear(t, start, stop)), q = down ? smooth(linear(t, stop, stop + 0.35)) : 0;
          set(el, 'transform', `translate(${x + (end - x) * p}px, ${y + down * q}px)`);
          set(el, 'opacity', linear(t, start - 0.3, start) * (1 - linear(t, [11.5, 13.2][i], [11.8, 13.8][i])));
        });
      },
      clear() { set.clear(); words.remove(); asks.forEach((a) => a.el.remove()); },
    };
  },
};
export default (fig) => mount(fig, scene);
