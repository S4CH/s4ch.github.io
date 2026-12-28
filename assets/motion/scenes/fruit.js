// How fruit names exposed 8,739 phishing domains.
// One name, cut where its fruits join, turns into the habit behind it. The habit shrinks
// into the first of 8,739 marks.
import { ease, linear, mount, styler } from '../engine.js';

const nameOf = (parts) => {
  const p = document.createElement('p');
  p.className = 'm-name';
  p.innerHTML = parts.map((x) => `<span>${x}</span>`).join('') + '<small>.surge[.]sh</small>';
  return p;
};

export const scene = {
  setup(stage) {
    const set = styler();
    const cells = [...stage.querySelectorAll('.fruit-word p')];
    const sum = [...cells[3].querySelectorAll('b > i')];
    const marks = stage.querySelector('.marks');
    const full = marks.querySelector('.marks-full');
    const rest = marks.querySelector('.marks-rest');
    const first = marks.querySelector('.marks-first');
    const rows = Math.round(full.offsetHeight / first.offsetHeight);

    const name = nameOf(['grapefruit', 'kiwi', 'lime']);
    const habit = nameOf(['fruit', 'fruit', 'fruit']);
    marks.append(name, habit);
    const cuts = [...name.querySelectorAll('span')];
    habit.querySelectorAll('span').forEach((el) => el.style.setProperty('--cut', 1));
    const drop = habit.offsetTop;

    return {
      draw(t) {
        // 0 to 1.75: one link. 1.75 to 3.5: its three fruits.
        set(name, 'opacity', ease(t, 0, 0.5) * (1 - linear(t, 3.5, 3.8)));
        cuts.forEach((el) => set(el, '--cut', ease(t, 1.75, 2.5)));

        // 3.5 to 7: the pattern without the particular fruits, then what it found.
        const shrink = linear(t, 4.6, 5.2) ** 2;
        set(habit, 'opacity', ease(t, 3.7, 4.1) * (1 - linear(t, 5.1, 5.25)));
        set(habit, 'transform', `translateY(${-drop * shrink}px) scale(${1 - 0.985 * shrink})`);
        set(marks, '--lead', ease(t, 5.1, 5.4));
        set(first, 'opacity', linear(t, 5.05, 5.2));
        // A whole row at a time, slow then fast.
        const p = linear(t, 5.3, 6.6);
        const n = Math.floor(p * p * (rows + 1));
        set(full, 'clip-path', `inset(0 0 ${100 - (100 * Math.min(rows, n)) / rows}% 0)`);
        set(rest, 'visibility', n > rows ? 'visible' : 'hidden');

        // 7 to 14: the multiplication, written out in order.
        cells.forEach((el, i) => set(el, 'opacity', ease(t, [0.1, 7.1, 6.2, 8][i], [0.8, 7.8, 6.9, 8.6][i])));
        sum.forEach((el, i) => set(el, 'opacity', ease(t, 8 + i * 0.9, 8.7 + i * 0.9)));
      },
      clear() { set.clear(); name.remove(); habit.remove(); },
    };
  },
};
export default (fig) => mount(fig, scene);
