# Motion figures

A motion figure is an ordinary figure that can also be played. The page holds the finished
drawing as HTML. Pressing play fetches one script of about 2 KB (compressed), which rewinds the drawing
and tells its story. At the end every trace of motion is removed again.

HyperFrames renders the same scenes to video on your own machine. The website doesn't load
HyperFrames, GSAP or any video.

## Use one in an article

```
{{< motion-figure scene="fruit" >}}
```

## Where things live

| What | Where |
|---|---|
| Titles, narration, captions, sources, length | `data/motion.yaml` |
| The finished drawing | `layouts/partials/motion/<scene>.html` |
| What moves, and when | `assets/motion/scenes/<scene>.js` |
| Play, pause, seek, keyboard, reduced motion | `assets/motion/engine.js` |
| Styles | "Motion figures" in `assets/css/main.css` |
| Frame around exported clips | `motion/export.css` |
| Export sizes | `motion/formats.json` |

## House rules

- **Time is an instruction.** Every clip has four chapters, taking 1/8, 1/8, 1/4 and 1/2 of
  its length: opcode, registers, offset, immediate. The ticks on the seek bar are the cuts.
  The first two set the scene, the third does the work, the last shows the finding and holds.
  The first two are short, so give them a line of seven words or fewer.
- **One curve.** `ease()` leaves quickly and settles slowly. Scans and fills use `linear()`.
- **Ochre marks the finding.** Never the only signal: a label or pattern says it too.
- **Hatching means hidden or unknown.** Rules are 1px. Moving marks are 2px.
- **Say what is observed, calculated or invented** in the caption.
- The last frame must match the static drawing exactly.

## Make a new figure

1. Add an entry to `data/motion.yaml`. It needs exactly four `say` lines.
2. Draw the finished figure in `layouts/partials/motion/<scene>.html`, with one root element.
3. Write `assets/motion/scenes/<scene>.js`. Export `scene` with a `setup(stage)` that returns
   `draw(t)` and `clear()`. `draw` must depend only on `t`: no timers, no randomness.
   Set styles through `styler()`, so `clear()` can take them off.
4. Put the shortcode in an article and run `hugo server`.

If the figure explains itself just as well standing still, leave out the script and the `say`
lines. The shortcode then shows a plain figure with no controls. `belief` is one: it had a
playable version, and two reviews found that the drawing said it all.

## Export clips

Needs Node 22.19 or newer, FFmpeg and Hugo.

```
cd motion
npm ci --ignore-scripts
node node_modules/esbuild/install.js       # esbuild's own setup, the only one needed
npm run render -- fruit portrait light     # one clip
npm run render -- all all dark             # everything, dark
```

A clip opens on the finished figure, so the first frame works as a cover and the end meets the
start when it loops. Clips and a still of each finished figure land in `motion/renders/`, which git ignores.
Formats are `landscape` (1920x1080), `portrait` (1080x1350) and `vertical` (1080x1920). Each
has its own layout. `npm run build` only writes the compositions, and
`npm run preview -- build/fruit-portrait-light` opens one in HyperFrames Studio.

Versions are pinned: HyperFrames 0.10.79 (Apache-2.0) and GSAP 3.14.2 (GSAP's own no-charge
licence; used only while rendering). The scripts turn HyperFrames telemetry off. Rendering
needs no account. On a new machine HyperFrames may download its own Chrome the first time.

## Why the site doesn't use the player or video

Measured on 28 December 2026 with the first version of the kernel figure, on one Mac, against local servers. The
phone rows use Chrome's 4x CPU slowdown and a slow 4G profile, not a real phone.

| | HyperFrames Player | Video (H.264, 1440px) | Page HTML and a script |
|---|---|---|---|
| Fetched on play | 471 KB | 726 KB | 2 KB, compressed |
| Click to motion, desktop | 231 ms | 277 ms | 27 ms |
| Click to motion, phone profile | 3,611 ms | 594 ms | 184 ms |
| Main thread busy, desktop | 11.0% | 1.2% | 6.8% |
| JS heap, desktop | 8.5 MB | 2.3 MB | 3.4 MB |
| Follows theme and screen width | with extra work | needs a file for each | yes |
| Text | sharp | compressed | sharp, real text |

Video is easiest on the processor, and its decoder's memory isn't in the heap figure. The
player also loads its runtime from jsDelivr unless you include a copy yourself, as this test did.
