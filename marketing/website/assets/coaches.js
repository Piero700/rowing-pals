/* rowingpals.com/coaches — three steps: what takes up your week, how it helps, get started.
   The step is in the address, so Back works. Picks stay on this page: nothing is stored or sent. */
(function () {
  const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  $$('[data-icon]').forEach(el => { el.innerHTML = RPUI.ico(el.dataset.icon, 20); });

  const steps = $$('[data-step]'), marks = $$('#steps li'), boxes = $$('#picks input'), panels = $$('.fit-panel'), more = $('#more');
  let all = false;
  const picked = () => boxes.filter(b => b.checked).map(b => b.value);

  function showPanels() {
    const p = picked(), every = all || p.length === 0;
    panels.forEach(a => { a.hidden = !every && !p.includes(a.dataset.pick); });
    const left = panels.filter(a => a.hidden).length;
    more.hidden = left === 0;
    more.innerHTML = `<button type="button">See the other ${left === 1 ? 'one' : left} too</button>`;
  }
  more.addEventListener('click', (e) => {
    if (!e.target.closest('button')) return;
    const first = panels.find(a => a.hidden);
    all = true; showPanels();
    first.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  });

  $('#picks').addEventListener('change', () => {
    all = false;
    const n = picked().length;
    $('#show').firstChild.nodeValue = n === 0 ? 'Show me everything ' : n === 1 ? 'Show me how ' : `Show me all ${n} `;
  });
  $('#picks').addEventListener('submit', (e) => e.preventDefault());

  function go(first) {
    const at = Math.max(0, steps.findIndex(s => '#' + s.id === location.hash));
    if (steps[at].id === 'yours') showPanels();
    steps.forEach((s, i) => { s.hidden = i !== at; });
    marks.forEach((m, i) => { m.classList.toggle('on', i <= at); if (i === at) m.setAttribute('aria-current', 'step'); else m.removeAttribute('aria-current'); });
    if (first === true) return;
    scrollTo({ top: 0, behavior: 'instant' });
    steps[at].querySelector('h1').focus({ preventScroll: true });
  }
  addEventListener('hashchange', go);
  RPCoach.mount();
  go(true);
})();
