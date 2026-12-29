// Totals for the week. The outcomes themselves switch in CSS, so they work without this.
(function () {
  var week = document.querySelector('.week');
  if (!week) return;
  var tally = week.querySelector('.tally'), line = tally.querySelector('.tally-sum'), marks = tally.querySelectorAll('.tally-marks i');
  var rules = week.querySelectorAll('.rules input'), cases = week.querySelectorAll('.cases li');
  function n(count, one, many) { return count + ' ' + (count === 1 ? one : many); }
  function count() {
    var on = [].filter.call(rules, function (r) { return r.checked; }).map(function (r) { return r.name; });
    var got = { right: 0, slip: 0, harm: 0, asked: 0, spare: 0 };
    cases.forEach(function (c, i) {
      var kind = c.dataset.kind, asks = on.some(function (r) { return c.dataset.fails.split(' ').indexOf(r) > -1; });
      if (asks) { got.asked++; if (kind === 'right') got.spare++; } else got[kind]++;
      marks[i].className = asks ? 'asked' : kind;
    });
    var stop = '<b class="sr-only">, </b></span> ';
    line.innerHTML = '<span><i class="harm" aria-hidden="true"></i>' + n(got.harm, 'mistake', 'mistakes') + ' that can\u2019t be undone' + stop + '<span><i class="slip" aria-hidden="true"></i>' + got.slip + ' that can' + stop + '<span><i class="asked" aria-hidden="true"></i>' +
      n(got.asked, 'question', 'questions') + (got.spare ? ', ' + got.spare + ' needless' : '') + stop + '<span><i aria-hidden="true"></i>' + got.right + ' right</span> ';
  }
  week.addEventListener('change', count);
  tally.classList.add('is-counted');
  count();
})();
