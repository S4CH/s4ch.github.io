// What should an agent believe?
// First the text alone, which is how the agent gets it. Then who wrote it. Then who may act.
import { ease, mount, styler } from '../engine.js';

export const scene = {
  setup(stage) {
    const set = styler();
    const grid = (sel) => [...stage.querySelectorAll(sel + ' tr')].map((tr) => [...tr.children]);
    const reads = grid('.reads'), acts = grid('.acts');
    const line = stage.querySelector('.boundary');
    const inner = (el) => el.firstElementChild;
    const word = line.querySelector('span');
    return {
      draw(t) {
        // The words fade, the cells stay. An empty cell is something nobody has recorded.
        const fade = (el, at) => set(el, 'opacity', ease(t, at, at + 0.7));
        const fill = (el, at) => fade(inner(el), at);
        reads.forEach(([source, author, text], i) => {
          fill(text, i ? 0.1 + i * 0.4 : 0.1);
          fill(source, 4.1 + i * 0.7);
          fill(author, 4.4 + i * 0.7);
          if (author.className) set(author, 'background-size', t < 4.4 + i * 0.7 ? '0 0' : 'auto');
        });
        acts.forEach(([decision, authority, action], i) => {
          fill(decision, 2 + i * 0.5);
          fill(authority, 9 + i * 0.6);
          fill(action, 10.6 + i * 0.6);
        });
        set(line, '--drawn', ease(t, 8, 9));
        fade(word, 8.3);
      },
      clear() { set.clear(); },
    };
  },
};
export default (fig) => mount(fig, scene);
