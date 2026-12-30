// Turns a motion figure into a standalone HyperFrames composition.
//
//   node scripts/build.mjs [scene|all] [format|all] [light|dark]
//
// The figure's HTML and CSS come out of a real Hugo build, and the scene code is the file
// the site ships. Change a figure once and the page and every export follow.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { clock, closing, foot, stage, title, voice, wordmark } from './components.mjs';

const here = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const site = path.resolve(here, '..');
const out = path.join(here, 'build');
const [wantScene = 'all', wantFormat = 'all', theme = 'light'] = process.argv.slice(2);
const { formats, lead, hold, close, narrow } = JSON.parse(fs.readFileSync(path.join(here, 'formats.json'), 'utf8'));
const pick = (all, want) => (want === 'all' ? all : all.includes(want) ? [want] : (() => { throw new Error(`No "${want}". Choose from ${all.join(', ')}.`); })());

const html = path.join(out, 'site');
execFileSync('hugo', ['--quiet', '-s', site, '-d', html, '--cleanDestinationDir'], { stdio: 'inherit', env: { ...process.env, HUGO_PARAMS_MOTIONEXPORT: 'true' } });
const css = fs.readFileSync(path.join(html, 'css', fs.readdirSync(path.join(html, 'css')).find((f) => /^main.*\.css$/.test(f))), 'utf8').replaceAll('/fonts/', 'fonts/')
  // A render has no wall clock and no system fonts. Leave neither for it to guess at.
  .replace(/transition:[^;}]+/g, 'transition:none')
  .replace(/@font-face\s*\{[^}]*Serif Fallback[^}]*\}/g, '')
  .replace(/--serif:[^;]+/, '--serif:"Source Serif 4"')
  .replace(/--mono:[^;]+/, '--mono:"IBM Plex Mono"');
const figures = {};
for (const file of fs.readdirSync(html, { recursive: true })) {
  if (!file.endsWith('index.html')) continue;
  for (const m of fs.readFileSync(path.join(html, file), 'utf8').matchAll(/<figure class="fig fig-(\w+)" id="[^"]*" data-motion[\s\S]*?<\/figure>/g)) figures[m[1]] ??= m[0];
}
const data = {};

for (const [name, f] of Object.entries(figures)) {
  const attr = (a) => f.match(new RegExp(`data-${a}="([^"]*)"`))[1].replaceAll('&quot;', '"').replaceAll('&#34;', '"').replaceAll('&#39;', "'").replaceAll('&amp;', '&');
  data[name] = { duration: Number(attr('duration')), say: JSON.parse(attr('say')), title: attr('title'), source: attr('source'), path: attr('path'), closing: attr('closing'), film: JSON.parse(attr('film')), words: f.includes('data-words=') ? attr('words') : '', body: f.slice(f.indexOf('>') + 1, f.indexOf('<div class="motion">')).replace(/<header class="?fig-lead"?>[\s\S]*?<\/header>/, '').trim() };
}

for (const scene of pick(Object.keys(figures).sort(), wantScene)) {
  const d = data[scene];
  // A film may show fewer steps than the page does.
  if (d.words) {
    const all = JSON.parse(d.words), kept = (d.film || all.map((_, i) => i)).map((i) => all[i]);
    d.words = JSON.stringify(kept);
    d.duration = kept.reduce((s, w) => s + w.secs, 0);
  }
  const js = (await build({
    stdin: { contents: `import { CUTS } from './engine.js'; import { scene } from './scenes/${scene}.js'; window.CyFun = { CUTS, scene: typeof scene === 'function' ? scene(${d.words || 'null'}) : scene };`, resolveDir: path.join(site, 'assets/motion') },
    bundle: true, write: false, tsconfigRaw: '{}', format: 'iife', minify: true,
  })).outputFiles[0].text;
  for (const format of pick(Object.keys(formats), wantFormat)) {
    const { width, height, zoom } = formats[format];
    const dir = path.join(out, `${scene}-${format}-${theme}`);
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(path.join(dir, 'fonts'), { recursive: true });
    for (const f of fs.readdirSync(path.join(site, 'static/fonts'))) fs.copyFileSync(path.join(site, 'static/fonts', f), path.join(dir, 'fonts', f));
    fs.copyFileSync(path.join(here, 'node_modules/gsap/dist/gsap.min.js'), path.join(dir, 'gsap.min.js'));
    // The export has its own canvas, so the site's width queries are settled here.
    const isNarrow = narrow[scene]?.includes(format);
    const settled = css.replace(/@media\s*\(max-width:\s*(40|62|23\.5)rem\)/g, (_, n) => (n === '40' && isNarrow ? '@media all' : '@media not all'));
    // Open on the finished figure. It is the cover, and it makes the loop join up. A film with
    // a closing line tells a story instead, and starts at its beginning.
    const start = d.closing ? 0 : lead, total = start + d.duration + (d.closing ? close : hold);
    fs.writeFileSync(path.join(dir, 'index.html'), `<!doctype html>
<html lang="en" data-theme="${theme}" class="${format}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=${width}, height=${height}">
<title>${d.title}</title>
<style>${settled}</style>
<style>:root { --zoom: ${zoom}; --w: ${width}px; --h: ${height}px; }
${fs.readFileSync(path.join(here, 'export.css'), 'utf8')}</style>
<script src="gsap.min.js"></script>
</head>
<body>
<div id="root" data-composition-id="main" data-start="0" data-duration="${total}" data-width="${width}" data-height="${height}" style="width:${width}px;height:${height}px">
  <div id="sheet" class="sheet clip" data-start="0" data-duration="${total}" data-track-index="0">
    ${[wordmark(), title(d.title), stage(scene, d.body), d.words ? '' : voice(), clock(), foot(d.source, d.path), d.closing ? closing(d.closing, d.path) : ''].join('\n    ')}
  </div>
</div>
<script>${js}</script>
<script>
(function () {
  var D = ${d.duration}, say = ${JSON.stringify(d.say)}, live = null, now = { t: 0 };
  var stage = document.querySelector('.stage').firstElementChild, voice = document.querySelector('.voice'), clock = document.querySelector('.clock'), last = document.querySelector('.closing');
  var fig = { dataset: { scale: ${zoom} } }, holds = CyFun.scene.holds;
  function draw() {
    var t = now.t - ${start}, i = 3;
    // Clear the sheet, then set the words on it.
    if (last) { last.style.opacity = Math.max(0, Math.min(1, (t - D) / 0.3)); [].forEach.call(last.children, function (c) { c.style.opacity = Math.max(0, Math.min(1, (t - D - 0.3) / 0.4)); }); }
    if (t < 0 || (t >= D && !holds)) { if (live) live.clear(); live = null; t = D; }
    else { if (!live) live = CyFun.scene.setup(stage, fig); live.draw(Math.min(t, D - 0.001)); }
    while (i && t < CyFun.CUTS[i] * D) i--;
    if (voice) voice.textContent = say[i];
    clock.style.setProperty('--at', Math.min(1, t / D));
  }
  // The clock is ticked where the steps begin.
  clock.style.background = (CyFun.scene.cuts || CyFun.CUTS).map(function (c) { return 'linear-gradient(var(--tick) 0 0) ' + c * 100 + '% 0 / 1px 100% no-repeat'; }).join(',');
  // Layout is measured, so measure again once the fonts are in.
  document.fonts.ready.then(function () { if (live) live.clear(); live = null; draw(); });
  var tl = gsap.timeline({ paused: true });
  tl.to(now, { t: ${total}, duration: ${total}, ease: 'none', onUpdate: draw });
  window.__timelines = window.__timelines || {};
  window.__timelines.main = tl;
  draw();
})();
</script>
</body>
</html>
`);
    fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: `${scene}-${format}`, private: true }));
    console.log(path.relative(here, dir));
  }
}
