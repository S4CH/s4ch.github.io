// Totals for the week, and what they amount to. The outcomes themselves switch in CSS, so they work without this.
(function () {
  var week = document.querySelector('.week');
  if (!week) return;
  var tally = week.querySelector('.tally'), line = tally.querySelector('.tally-sum'), marks = tally.querySelectorAll('.tally-marks')[0].children;
  var base = tally.querySelector('.tally-base'), verdict = week.querySelector('.verdict');
  var rules = [].slice.call(week.querySelectorAll('.rules input')), cases = week.querySelectorAll('.cases li');
  var tool = {}, before = null;
  week.querySelectorAll('[data-do]').forEach(function (b) { tool[b.dataset.do] = b; });
  var said = week.querySelector('.week-tools [role="status"]');
  var words = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];

  function n(count, one, many) { return count + ' ' + (count === 1 ? one : many); }
  function w(count, one, many) { return words[count] + ' ' + (count === 1 ? one : many); }
  function big(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function chosen() { return rules.filter(function (r) { return r.checked; }).map(function (r) { return r.name; }); }

  function sum(got, on) {
    var asked = w(got.asked, 'question', 'questions');
    if (!on.length) return 'With no checks, nobody interrupts Maya. ' + big(w(got.harm, 'mistake', 'mistakes')) + ' can\u2019t be undone.';
    if (got.harm) return 'Maya answered ' + asked + ', and ' + w(got.harm, 'mistake', 'mistakes') + ' still can\u2019t be undone.';
    if (got.slip) return 'Nothing permanent went wrong. Maya answered ' + asked + ', and has ' + w(got.slip, 'small mess', 'small messes') + ' to tidy up.';
    return 'You prevented every mistake. Maya still had to answer ' + asked + ' to get through ' + words[cases.length] + ' decisions.';
  }

  // Pass true when a reader has just changed a rule, to mark the decisions it changed.
  function count(show) {
    var on = chosen(), now = [], changed = 0, got = { right: 0, slip: 0, harm: 0, asked: 0, spare: 0 };
    cases.forEach(function (c, i) {
      var kind = c.dataset.kind, asks = on.some(function (r) { return c.dataset.fails.split(' ').indexOf(r) > -1; });
      if (asks) { got.asked++; if (kind === 'right') got.spare++; } else got[kind]++;
      now[i] = asks ? 'asked' : kind;
      var moved = show === true && before && before[i] !== now[i];
      if (moved) changed++;
      marks[i].className = now[i] + (moved ? ' changed' : '');
      c.classList.toggle('is-changed', !!moved);
    });
    before = now;
    var stop = '<b class="sr-only">, </b></span> ';
    line.innerHTML = '<span><i class="harm" aria-hidden="true"></i>' + n(got.harm, 'mistake', 'mistakes') + ' that can\u2019t be undone' + stop + '<span><i class="slip" aria-hidden="true"></i>' + got.slip + ' that can' + stop + '<span><i class="asked" aria-hidden="true"></i>' +
      n(got.asked, 'question', 'questions') + (got.spare ? ', ' + got.spare + ' needless' : '') + stop + '<span><i aria-hidden="true"></i>' + got.right + ' right</span> ';
    verdict.textContent = sum(got, on);
    if (show === true) {
      var also = document.createElement('span');
      also.className = 'sr-only';
      also.textContent = ' ' + big(w(changed, 'decision', 'decisions')) + ' changed.';
      verdict.append(also);
    }
  }

  function compare(open) {
    base.hidden = !open;
    tool.compare.textContent = open ? 'Hide the comparison' : 'Compare with no checks';
  }

  // The setup travels after the #, which a browser never sends to the server.
  function link() { return location.href.split('#')[0] + '#rules=' + (chosen().join(',') || 'none'); }
  function open() {
    // Some apps escape the commas in a link.
    var m = /^#rules=([a-z,]+)$/.exec(location.hash.replace(/%2C/gi, ','));
    if (!m) return false;
    var want = m[1].split(',');
    if (m[1] !== 'none' && !rules.some(function (r) { return want.indexOf(r.name) > -1; })) return false;
    rules.forEach(function (r) { r.checked = want.indexOf(r.name) > -1; });
    return true;
  }
  var timer;
  function tell(text) {
    tool.share.textContent = said.textContent = text;
    clearTimeout(timer);
    timer = setTimeout(function () { tool.share.textContent = 'Share this setup'; said.textContent = ''; }, 2000);
  }

  // Every history entry remembers its setup, so Back and Forward can return to it.
  var shares = /^#rules=/, onShared = false;
  function keep(url) {
    try { history.replaceState({ rules: chosen() }, '', url || location.href); } catch (e) { /* Safari refuses a long burst of these */ }
    onShared = shares.test(location.hash);
  }
  // Called for each address reached without a page load. A shared address always shows its own
  // setup. Any other gets its setup back when the reader returns to it from a shared one.
  // Moving between ordinary headings changes nothing.
  function arrive() {
    var past = history.state && history.state.rules, fresh = !past, shared = open();
    if (!shared && past && onShared) rules.forEach(function (r) { r.checked = past.indexOf(r.name) > -1; });
    if (shared || (past && onShared)) count();
    keep();
    if (shared && fresh) week.scrollIntoView(); // the browser restores the position itself on Back and Forward
  }
  function show() { keep(link()); tell('Link is in the address bar'); }

  tool.compare.addEventListener('click', function () { compare(base.hidden); });
  tool.reset.addEventListener('click', function () {
    rules.forEach(function (r) { r.checked = false; });
    keep(shares.test(location.hash) && location.pathname + location.search);
    compare(false);
    count();
  });
  tool.share.addEventListener('click', function () {
    if (navigator.share && matchMedia('(pointer: coarse)').matches) navigator.share({ title: document.title, url: link() }).catch(function (e) { if (e.name !== 'AbortError') show(); });
    else if (navigator.clipboard) navigator.clipboard.writeText(link()).then(function () { tell('Link copied'); }, show);
    else show();
  });

  var kinds = [].map.call(cases, function (c) { return c.dataset.kind; });
  function many(k) { return kinds.filter(function (x) { return x === k; }).length; }
  base.querySelector('.sr-only').textContent = many('harm') + ' permanent mistakes, ' + many('slip') + ' reversible, ' + many('right') + ' right.';
  week.addEventListener('change', function () {
    keep(shares.test(location.hash) && link()); // a shared address stays true to what is ticked
    count(true);
  });
  addEventListener('popstate', arrive);
  addEventListener('hashchange', arrive);
  week.classList.add('is-counted');
  var shared = open(), past = history.state && history.state.rules;
  if (!shared && past) rules.forEach(function (r) { r.checked = past.indexOf(r.name) > -1; });
  count();
  keep();
  if (shared && (performance.getEntriesByType('navigation')[0] || {}).type === 'navigate') week.scrollIntoView();
})();
