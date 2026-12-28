// The constant the kernel forgot to hide.
// Two stores start out the same. One line, the blinding pass, travels down over both.
// It rewrites the first and leaves the second as it was.
import { ease, linear, mount, styler } from '../engine.js';

export const scene = {
  setup(stage) {
    const set = styler();
    const [name1, name2] = stage.querySelectorAll('.insn-name');
    const [word1, word2] = stage.querySelectorAll('.insn-word');
    const bits = stage.querySelector('.insn-bits');
    const suffix = [name1, name2].map((n) => n.querySelector('b span'));
    const codes = [name1, name2].map((n) => n.querySelector('code'));
    // On a phone the code sits on its own line and has no gap to close.
    const gaps = suffix.map((s, i) => (codes[i].offsetLeft > s.offsetLeft ? s.offsetWidth : 0));
    const top1 = word1.offsetTop, h1 = word1.offsetHeight, top2 = word2.offsetTop, h2 = word2.offsetHeight;

    // The first store before the pass. Same instruction as the arena store, other mode.
    const before = word2.cloneNode(true);
    before.classList.add('m-before');
    before.querySelector('code').textContent = '0x62';
    before.style.top = top1 + 'px';
    const pass = document.createElement('div');
    pass.className = 'm-pass';
    stage.append(before, pass);
    const imm = [before, word2].map((w) => w.querySelector('.imm'));

    return {
      draw(t) {
        // 0 to 1.5: the instruction, field by field.
        const drawn = 100 - 100 * ease(t, 0.1, 1.4);
        set(bits, 'opacity', ease(t, 0, 0.6));
        // 1.5 to 3: the constant arrives in the last field of each.
        imm.forEach((el, i) => set(el, 'clip-path', `inset(0 ${100 - 100 * ease(t, 1.6 + i * 0.35, 2.4 + i * 0.35)}% 0 0)`));
        [name1, name2].forEach((el, i) => set(el, 'opacity', ease(t, 0.5 + i * 0.2, 1.3 + i * 0.2)));

        // 3 to 6: the pass crosses the first store. 6 to 8.4: it crosses the second.
        const start = top1 - 6;
        const y = t < 6
          ? start + (top1 + h1 + 6 - start) * linear(t, 3.3, 5.5)
          : top1 + h1 + 6 + (top2 + h2 + 6 - top1 - h1 - 6) * linear(t, 6, 8.4);
        const done = Math.min(h1, Math.max(0, y - top1));
        set(word1, 'clip-path', `inset(0 0 ${h1 - done}px 0)`);
        set(before, 'clip-path', `inset(${Math.min(h2, done)}px ${drawn}% 0 0)`);
        set(word2, 'clip-path', `inset(0 ${drawn}% 0 0)`);
        set(pass, 'transform', `translateY(${y}px)`);
        set(pass, 'opacity', ease(t, 3, 3.3) * (1 - linear(t, 8.4, 9)));
        [ease(t, 5.3, 5.9), ease(t, 8.4, 9.2)].forEach((p, i) => {
          set(suffix[i], 'opacity', p);
          set(codes[i], 'position', 'relative');
          set(codes[i], 'left', `${gaps[i] * (p - 1)}px`);
        });
      },
      clear() { set.clear(); before.remove(); pass.remove(); },
    };
  },
};
export default (fig) => mount(fig, scene);
