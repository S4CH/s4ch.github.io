// Renders built compositions with HyperFrames, on this machine only.
//
//   node scripts/render.mjs [scene|all] [format|all] [light|dark]
//
// Writes renders/<scene>-<format>-<theme>.mp4 and a still of the figure's last step beside it.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const [scene = 'all', format = 'all', theme = 'light'] = process.argv.slice(2);
const { close } = JSON.parse(fs.readFileSync(path.join(here, 'formats.json'), 'utf8'));
const env = { ...process.env, HYPERFRAMES_NO_TELEMETRY: '1', DO_NOT_TRACK: '1' };
const hf = (...args) => execFileSync(path.join(here, 'node_modules/.bin/hyperframes'), args, { env, cwd: here, stdio: ['ignore', 'ignore', 'inherit'] });

execFileSync('node', [path.join(here, 'scripts/build.mjs'), scene, format, theme], { stdio: 'inherit' });
fs.mkdirSync(path.join(here, 'renders'), { recursive: true });
for (const name of fs.readdirSync(path.join(here, 'build')).sort()) {
  const [s, f, th] = name.split('-');
  if (!f || th !== theme || (scene !== 'all' && s !== scene) || (format !== 'all' && f !== format)) continue;
  const dir = path.join('build', name), file = path.join('renders', `${name}.mp4`);
  hf('render', dir, '--output', file, '--fps', '30', '--crf', '14', '--keyframe-interval', '1', '--strict', '--quiet');
  const html = fs.readFileSync(path.join(here, dir, 'index.html'), 'utf8');
  // A closing line covers the figure, so take the still before it.
  const end = Number(html.match(/data-duration="([\d.]+)"/)[1]) - (html.includes('<div class="closing"') ? close : 0);
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', String(end - 0.2), '-i', file, '-frames:v', '1', file.replace('.mp4', '.png')], { cwd: here });
  console.log(file, Math.round(fs.statSync(path.join(here, file)).size / 1024) + ' KB');
}
