// How fruit names exposed 8,739 phishing domains.
// One name, cut where its fruits join, becomes the first mark of 8,739.
import { ease, linear, mount, styler } from '../engine.js';

export const scene = {
  setup(stage) {
    const set = styler();
    const cells = [...stage.querySelectorAll('.fruit-word p')];
    const marks = stage.querySelector('.marks');
    const full = marks.querySelector('.marks-full');
    const rest = marks.querySelector('.marks-rest');
    const first = marks.querySelector('.marks-first');
    const rows = Math.round(full.offsetHeight / first.offsetHeight);

    const name = document.createElement('p');
    name.className = 'm-name';
    name.innerHTML = '<span>grapefruit</span><span>kiwi</span><span>lime</span><small>.surge[.]sh</small>';
    marks.append(name);
    const parts = [...name.querySelectorAll('span')];
    const sum = [...cells[3].querySelectorAll('b > i')];

    return {
      draw(t) {
        // 0 to 1.75: one link. 1.75 to 3.5: its three fruits, and the 24 brands behind it.
        cells.forEach((el, i) => set(el, 'opacity', ease(t, [0.3, 2.6, 6.2, 7][i], [1.1, 3.3, 6.9, 7.7][i])));
        // 7 to 14: the multiplication, written out in order.
        sum.forEach((el, i) => set(el, 'opacity', ease(t, 7 + i * 0.7, 7.7 + i * 0.7)));
        set(name, 'opacity', ease(t, 0.2, 1) * (1 - linear(t, 3.5, 4)));
        parts.forEach((el) => set(el, '--cut', ease(t, 1.75, 2.5)));
        set(marks, '--lead', ease(t, 3.6, 4));
        set(first, 'opacity', ease(t, 3.6, 4));
        // 3.5 to 7: the field, a whole row at a time, slow then fast.
        const p = linear(t, 4.1, 6.2);
        const n = Math.floor(p * p * (rows + 1));
        set(full, 'clip-path', `inset(0 0 ${100 - (100 * Math.min(rows, n)) / rows}% 0)`);
        set(rest, 'visibility', n > rows ? 'visible' : 'hidden');
      },
      clear() { set.clear(); name.remove(); },
    };
  },
};
export default (fig) => mount(fig, scene);
