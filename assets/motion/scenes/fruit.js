// How fruit names exposed 8,739 phishing domains.
// One name, cut where its fruits join, gives way to the habit behind it: a row of empty
// slots. Filling those slots over and over is what found the 8,739.
import { ease, linear, mount, styler } from '../engine.js';

export const scene = {
  setup(stage) {
    const set = styler();
    const cells = [...stage.querySelectorAll('.fruit-word p')];
    const sum = [...cells[3].querySelectorAll('b > i')];
    const marks = stage.querySelector('.marks');
    const full = marks.querySelector('.marks-full');
    const rest = marks.querySelector('.marks-rest');
    const rows = Math.round(full.offsetHeight / rest.offsetHeight);

    const add = (className, html) => {
      const p = document.createElement('p');
      p.className = className;
      p.innerHTML = html;
      marks.append(p);
      return p;
    };
    const name = add('m-name', '<span>grapefruit</span><span>kiwi</span><span>lime</span><small>.surge[.]sh</small>');
    // Drawn as a form to fill in, so nobody takes it for another address.
    const habit = add('m-habit', '<span>a fruit</span><span>a fruit</span><span>a fruit</span><small>three or four, some misspelled</small>');
    const cuts = [...name.querySelectorAll('span')];

    return {
      draw(t) {
        // 0 to 1.75: one link. 1.75 to 3.5: its three fruits.
        set(name, 'opacity', ease(t, 0, 0.5) * (1 - linear(t, 3.5, 3.8)));
        cuts.forEach((el) => set(el, '--cut', ease(t, 1.75, 2.5)));

        // 3.5 to 7: the habit without the particular fruits, then what it found. A whole
        // row of marks at a time, slow then fast.
        set(habit, 'opacity', ease(t, 3.7, 4.1) * (1 - linear(t, 5.1, 5.4)));
        const p = linear(t, 5, 6.6);
        const n = Math.floor(p * p * (rows + 1));
        set(full, 'clip-path', `inset(0 0 ${100 - (100 * Math.min(rows, n)) / rows}% 0)`);
        set(rest, 'visibility', n > rows ? 'visible' : 'hidden');

        // 7 to 14: the multiplication, written out in order.
        cells.forEach((cell, i) => [...cell.children].forEach((el) => set(el, 'opacity', ease(t, [0.1, 7.1, 6.2, 8][i], [0.8, 7.8, 6.9, 8.6][i]))));
        sum.forEach((el, i) => set(el, 'opacity', ease(t, 8 + i * 0.9, 8.7 + i * 0.9)));
      },
      clear() { set.clear(); name.remove(); habit.remove(); },
    };
  },
};
export default (fig) => mount(fig, scene);
