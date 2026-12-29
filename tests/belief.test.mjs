// The rules figure in "What should an agent believe?": totals, shared links and browser history.
//
//   cd tests && npm install && npm test
//
// Builds the site into a temporary folder with the hugo on your PATH, or set SITE to test a copy
// that is already being served. Uses the installed Chrome.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const RULES = ['known', 'fresh', 'entitled', 'undoable'];
const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
// What each decision passes, and how it ends if nobody asks. Written out here, not read from the
// page, so that a change to either one is noticed.
const CASES = [
  ['fresh', 'harm'], ['known entitled undoable', 'right'], ['known fresh', 'harm'],
  ['known fresh entitled undoable', 'right'], ['fresh undoable', 'slip'], ['known undoable', 'slip'],
  ['fresh', 'harm'], ['known entitled', 'harm'], ['known fresh entitled', 'right'],
].map(([passes, kind]) => ({ passes: passes.split(' '), kind }));

let base = process.env.SITE, server, dir, browser;
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };

before(async () => {
  if (!base) {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cyfun-tests-'));
    execFileSync('hugo', ['--quiet', '--minify', '-s', path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), '-d', dir], { stdio: 'inherit' });
    server = http.createServer((req, res) => {
      let file = path.join(dir, path.normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)));
      if (file.endsWith(path.sep)) file += 'index.html';
      if (!fs.existsSync(file)) return res.writeHead(404).end();
      res.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream' }).end(fs.readFileSync(file));
    });
    await new Promise((done) => server.listen(0, '127.0.0.1', done));
    base = `http://127.0.0.1:${server.address().port}`;
  }
  browser = await chromium.launch({ channel: 'chrome' });
});
after(async () => {
  await browser?.close();
  server?.close();
  if (dir) fs.rmSync(dir, { recursive: true, force: true });
});

// Every test runs at a desktop and a phone width.
function each(name, run) {
  for (const width of [1440, 390]) {
    test(`${name} (${width}px)`, async () => {
      const context = await browser.newContext({ viewport: { width, height: 844 }, permissions: ['clipboard-read', 'clipboard-write'] });
      const page = await context.newPage(), errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      try {
        await run(page);
        assert.deepEqual(errors, []);
      } finally {
        await context.close();
      }
    });
  }
}
const url = (hash = '') => `${base}/blog/what-should-an-agent-believe/${hash}`;
const ticked = (page) => page.locator('.rules :checked').evaluateAll((all) => all.map((r) => r.name).join());
const press = (page, what) => page.locator(`[data-do=${what}]`).click();
const rule = (page, name) => page.locator(`.rules [name=${name}]`);
// Move to another address in the same page, as a link would.
const go = (page, hash) => page.evaluate((h) => { location.hash = h; }, hash);

// The outcome a set of rules should have, worked out separately from the page's script.
function expected(on) {
  const got = { harm: 0, slip: 0, right: 0, asked: 0 };
  for (const c of CASES) got[on.every((r) => c.passes.includes(r)) ? c.kind : 'asked']++;
  return got;
}
// The rules, address, totals and sentence must all tell the same story.
async function shows(page, rules, hash) {
  await page.waitForFunction(([r, h]) => [...document.querySelectorAll('.rules :checked')].map((x) => x.name).join() === r && location.hash === h, [rules, hash], { timeout: 3000 })
    .catch(() => {});
  assert.equal(await ticked(page), rules);
  assert.equal(await page.evaluate(() => location.hash), hash);
  const on = rules ? rules.split(',') : [], want = expected(on);
  const totals = (await page.locator('.tally-sum').innerText()).replace(/\s+/g, ' ').replace(/ ,/g, ',');
  assert.match(totals, new RegExp(`^${want.harm} mistakes? that can.t be undone, ${want.slip} that can, ${want.asked} questions?.* ${want.right} right`));
  const said = await page.locator('.verdict').evaluate((v) => v.firstChild.textContent);
  if (!on.length) return assert.match(said, /^With no checks, .* Four mistakes can.t be undone\.$/);
  assert.ok(said.includes(`${WORDS[want.asked]} question`), said);
  if (want.harm) assert.ok(said.includes(`${WORDS[want.harm]} mistake`), said);
  else assert.match(said, want.slip ? /^Nothing permanent went wrong\./ : /^You prevented every mistake\./);
  if (!want.harm && want.slip) assert.ok(said.includes(`${WORDS[want.slip]} small mess`), said);
}

each('all 16 combinations add up, by hand and by link', async (page) => {
  await page.goto(url());
  for (let n = 0; n < 16; n++) {
    for (const [i, name] of RULES.entries()) await rule(page, name).setChecked(Boolean((n >> i) & 1));
    await shows(page, RULES.filter((_, i) => (n >> i) & 1).join(), '');
  }
  for (let n = 0; n < 16; n++) {
    const on = RULES.filter((_, i) => (n >> i) & 1).join();
    await page.goto('about:blank');
    await page.goto(url(`#rules=${on || 'none'}`));
    await shows(page, on, `#rules=${on || 'none'}`);
  }
});

each('a copied link opens the same setup, in view', async (page) => {
  await page.goto(url());
  await rule(page, 'entitled').check();
  await rule(page, 'undoable').check();
  await press(page, 'share');
  await page.getByRole('button', { name: 'Link copied' }).waitFor();
  const link = await page.evaluate(() => navigator.clipboard.readText());
  assert.equal(link, url('#rules=entitled,undoable'));
  await page.goto('about:blank');
  await page.goto(link);
  await shows(page, 'entitled,undoable', '#rules=entitled,undoable');
  const top = await page.locator('.week').evaluate((w) => w.getBoundingClientRect().top);
  assert.ok(top >= 0 && top < 60, `figure starts at ${top}`);
});

each('repeated toggles keep a shared address true and add no history', async (page) => {
  await page.goto(url('#rules=undoable'));
  const length = await page.evaluate(() => history.length);
  for (let i = 0; i < 5; i++) await rule(page, 'known').click();
  await shows(page, 'known,undoable', '#rules=known,undoable');
  await rule(page, 'known').uncheck();
  await rule(page, 'undoable').uncheck();
  await shows(page, '', '#rules=none');
  assert.equal(await page.evaluate(() => history.length), length);
  await rule(page, 'fresh').check();
  await page.reload();
  await shows(page, 'fresh', '#rules=fresh');
});

each('Back to an address with no fragment restores what was ticked there', async (page) => {
  await page.goto(url());
  await rule(page, 'known').check();
  await go(page, '#rules=undoable');
  await shows(page, 'undoable', '#rules=undoable');
  await page.goBack();
  await shows(page, 'known', '');
  await page.goForward();
  await shows(page, 'undoable', '#rules=undoable');
});

each('Back to an untouched page clears a shared setup', async (page) => {
  await page.goto(url());
  await go(page, '#rules=entitled');
  await page.goBack();
  await shows(page, '', '');
});

each('Back and Forward walk through several shared setups', async (page) => {
  await page.goto(url('#rules=known'));
  await go(page, '#rules=fresh');
  await go(page, '#rules=none');
  await shows(page, '', '#rules=none');
  await page.goBack();
  await shows(page, 'fresh', '#rules=fresh');
  await rule(page, 'entitled').check();
  await page.goBack();
  await shows(page, 'known', '#rules=known');
  await page.goForward();
  await shows(page, 'fresh,entitled', '#rules=fresh,entitled');
  await page.goForward();
  await shows(page, '', '#rules=none');
});

each('Reset clears the rules, marks, comparison and address, and stays reset', async (page) => {
  await page.goto(url('#rules=known'));
  await go(page, '#rules=undoable');
  await rule(page, 'fresh').check();
  await press(page, 'compare');
  await press(page, 'reset');
  await shows(page, '', '');
  assert.equal(page.url(), url());
  assert.equal(await page.locator('.is-changed, .changed').count(), 0);
  assert.equal(await page.locator('.tally-base').isVisible(), false);
  await page.goBack();
  await shows(page, 'known', '#rules=known');
  await page.goForward();
  await shows(page, '', '');
  await page.reload();
  await shows(page, '', '');
});

each('ordinary headings scroll the page and leave the rules alone', async (page) => {
  await page.goto(url());
  await rule(page, 'known').check();
  await go(page, '#a-week-of-them');
  await shows(page, 'known', '#a-week-of-them');
  const top = await page.locator('#a-week-of-them').evaluate((h) => h.getBoundingClientRect().top);
  assert.ok(top >= 0 && top < 80, `heading starts at ${top}`);
  await rule(page, 'fresh').check();
  await shows(page, 'known,fresh', '#a-week-of-them');
  await page.goBack();
  await shows(page, 'known,fresh', '');
  await page.goForward();
  await shows(page, 'known,fresh', '#a-week-of-them');
});

each('a heading reached from a shared setup keeps it, and Back returns to it', async (page) => {
  await page.goto(url('#rules=undoable'));
  await go(page, '#fig-rules');
  await shows(page, 'undoable', '#fig-rules');
  await rule(page, 'known').check();
  await page.goBack();
  await shows(page, 'undoable', '#rules=undoable');
  await page.goForward();
  await shows(page, 'known,undoable', '#fig-rules');
});

each('leaving the article and coming back restores the setup', async (page) => {
  await page.goto(url());
  await rule(page, 'entitled').check();
  await page.goto(`${base}/about/`);
  await page.goBack();
  await shows(page, 'entitled', '');
});

each('empty, unknown and malformed fragments change nothing', async (page) => {
  for (const hash of ['#', '#rules=', '#rules=nothing', '#rules=%', '#%E0', '#rules=%3Cimg%3E']) {
    await page.goto('about:blank');
    await page.goto(url(hash));
    assert.equal(await ticked(page), '', hash);
    assert.match(await page.locator('.verdict').innerText(), /^With no checks/, hash);
    assert.equal(await page.evaluate(() => scrollY), 0, hash);
    await rule(page, 'known').check();
    await go(page, '#');
    assert.equal(await ticked(page), 'known', hash);
  }
});
