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
    // A page kept by the Back button remembers the old theme.
    addEventListener('pageshow', function (e) {
      if (!e.persisted) return;
      try { var saved = localStorage.getItem('pref-theme'); if (saved) root.dataset.theme = saved; } catch (err) {}
      label();
    });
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
    document.querySelectorAll('.anchor, .fig-no').forEach(function (a) {
      a.addEventListener('click', function () {
        navigator.clipboard.writeText(a.href).then(function () {
          status.textContent = 'Link copied';
          a.classList.add('is-copied');
          setTimeout(function () { status.textContent = ''; a.classList.remove('is-copied'); }, 1600);
        }, function () {});
      });
    });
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

  // Motion figures. Nothing is fetched until someone presses a button.
  document.querySelectorAll('[data-motion]').forEach(function (fig) {
    var buttons = fig.querySelectorAll('.motion-play, .motion-next');
    function start(e) {
      if (fig.getAttribute('aria-busy')) return;
      var how = e.currentTarget.classList.contains('motion-next') ? 'step' : 'play';
      fig.setAttribute('aria-busy', 'true');
      import(fig.dataset.motion).then(function (m) {
        buttons.forEach(function (b) { b.removeEventListener('click', start); });
        fig.removeAttribute('aria-busy');
        m.default(fig, how);
      }, function () {
        fig.removeAttribute('aria-busy');
        fig.querySelector('.motion-length').textContent = 'The steps didn\u2019t load. The figure is complete without them.';
      });
    }
    buttons.forEach(function (b) { b.addEventListener('click', start); });
  });

  // Margin notes. On a wide screen they are simply there; on a narrow one the term opens them.
  document.querySelectorAll('.mn-term').forEach(function (b) {
    b.addEventListener('click', function () { b.setAttribute('aria-expanded', String(b.getAttribute('aria-expanded') !== 'true')); });
  });

  // The archive is already on the page, so finding something is a matter of hiding the rest.
  var find = document.getElementById('find');
  if (find) {
    find.closest('.finder').hidden = false;
    var found = document.querySelector('.finder [role="status"]');
    var years = [].map.call(document.querySelectorAll('.year'), function (y) { return [y, [].slice.call(y.querySelectorAll('li'))]; });
    find.addEventListener('input', function () {
      var want = find.value.trim().toLowerCase().split(/\s+/), total = 0;
      years.forEach(function (y) {
        var n = 0;
        y[1].forEach(function (li) {
          var hit = want.every(function (w) { return li.textContent.toLowerCase().indexOf(w) > -1; });
          li.hidden = !hit;
          if (hit) n++;
        });
        y[0].hidden = !n;
        total += n;
      });
      found.textContent = !find.value.trim() ? '' : total ? total + (total === 1 ? ' page' : ' pages') : 'Nothing with that in its title.';
    });
  }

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
