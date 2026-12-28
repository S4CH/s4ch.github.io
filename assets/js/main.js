(function () {
  var root = document.documentElement;

  // Theme: follow the system until the reader picks a side.
  var toggle = document.querySelector('.theme-toggle');
  var mq = matchMedia('(prefers-color-scheme: dark)');
  function current() { return root.dataset.theme || (mq.matches ? 'dark' : 'light'); }
  function label() {
    var next = current() === 'dark' ? 'light' : 'dark';
    toggle.setAttribute('aria-label', 'Switch to ' + next + ' theme');
    toggle.title = 'Switch to ' + next + ' theme';
    // Keep the browser bar the colour of the page.
    var paper = getComputedStyle(document.body).backgroundColor;
    document.querySelectorAll('meta[name="theme-color"]').forEach(function (m) { m.content = paper; });
  }
  if (toggle) {
    label();
    mq.addEventListener('change', label);
    toggle.addEventListener('click', function () {
      function flip() {
        root.dataset.theme = current() === 'dark' ? 'light' : 'dark';
        try { localStorage.setItem('pref-theme', root.dataset.theme); } catch (e) {}
        label();
      }
      if (document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches) document.startViewTransition(flip);
      else flip();
    });
  }

  // Copy buttons, only where the clipboard API exists.
  if (navigator.clipboard) {
    var status = document.createElement('p');
    status.className = 'sr-only';
    status.setAttribute('role', 'status');
    document.body.appendChild(status);
    document.querySelectorAll('.code').forEach(function (block) {
      var code = block.querySelector('code');
      if (!code) return;
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'copy';
      b.textContent = 'Copy';
      b.addEventListener('click', function () {
        navigator.clipboard.writeText(code.textContent.replace(/\n$/, '')).then(function () {
          b.textContent = 'Copied';
          status.textContent = 'Code copied';
          setTimeout(function () { b.textContent = 'Copy'; status.textContent = ''; }, 1600);
        });
      });
      block.appendChild(b);
    });
  }

  // Motion figures. Nothing is fetched until someone presses play.
  document.querySelectorAll('[data-motion]').forEach(function (fig) {
    var play = fig.querySelector('.motion-play');
    play.addEventListener('click', function start() {
      if (play.getAttribute('aria-busy')) return;
      play.setAttribute('aria-busy', 'true');
      import(fig.dataset.motion).then(function (m) {
        play.removeEventListener('click', start);
        play.removeAttribute('aria-busy');
        m.default(fig);
      }, function () {
        play.removeAttribute('aria-busy');
        fig.querySelector('.motion-length').textContent = 'The animation didn\u2019t load. The figure above is complete without it.';
      });
    });
  });

  // Mark the section being read in the margin contents.
  var links = document.querySelectorAll('.toc-margin a');
  if (links.length && 'IntersectionObserver' in window) {
    var heads = [];
    links.forEach(function (a) {
      var h = document.getElementById(decodeURIComponent(a.hash.slice(1)));
      if (h) heads.push([h, a]);
    });
    // The current section is the last heading above the top quarter of the window.
    var io = new IntersectionObserver(function () {
      var now = null;
      heads.forEach(function (p) { if (p[0].getBoundingClientRect().top < innerHeight / 4) now = p[1]; });
      links.forEach(function (a) { a === now ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'); });
    }, { rootMargin: '0px 0px -75% 0px' });
    heads.forEach(function (p) { io.observe(p[0]); });
  }
})();
