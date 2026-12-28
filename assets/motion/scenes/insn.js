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
    const result = [name1, name2].map((n) => n.querySelector('span'));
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
        // 0 to 1.75: the instruction, field by field.
        const drawn = 100 - 100 * ease(t, 0, 1.3);
        set(bits, 'opacity', ease(t, 0, 0.6));
        [name1, name2].forEach((el, i) => set(el, 'opacity', ease(t, 0.2 + i * 0.2, 1 + i * 0.2)));
        // 1.75 to 3.5: the constant arrives in the last field of each.
        imm.forEach((el, i) => set(el, 'clip-path', `inset(0 ${100 - 100 * ease(t, 1.8 + i * 0.3, 2.7 + i * 0.3)}% 0 0)`));

        // 3.5 to 7: the pass crosses the first store. 7 to 9.6: it crosses the second.
        const start = top1 - 6, middle = top1 + h1 + 6, end = top2 + h2 + 6;
        const y = t < 7 ? start + (middle - start) * linear(t, 3.9, 6.3) : middle + (end - middle) * linear(t, 7, 9.6);
        const done = Math.min(h1, Math.max(0, y - top1));
        set(word1, 'clip-path', `inset(0 0 ${h1 - done}px 0)`);
        set(before, 'clip-path', `inset(${Math.min(h2, done)}px ${drawn}% 0 0)`);
        set(word2, 'clip-path', `inset(0 ${drawn}% 0 0)`);
        set(pass, 'transform', `translateY(${y}px)`);
        set(pass, 'opacity', ease(t, 3.5, 3.9) * (1 - linear(t, 9.6, 10.2)));
        set(result[0], 'opacity', ease(t, 6.2, 6.9));
        set(result[1], 'opacity', ease(t, 9.6, 10.4));
      },
      clear() { set.clear(); before.remove(); pass.remove(); },
    };
  },
};
export default (fig) => mount(fig, scene);
