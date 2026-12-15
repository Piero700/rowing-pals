/* Pictures of the coach site (rowingpals.com/coach) in a browser window, drawn to match it as of 2026-12-15.
   Usage: <div data-coachsite="week"></div>, then RPCoach.mount(). Needs boats.js and ui.js (icons) first.
   Names, clubs and numbers are sample data. */
(function () {
  const ico = RPUI.ico;
  const bars = { sm: 'SM', sw: 'SW', nm: 'NM', nw: 'NW' };
  const btn = (t, cls = '', i) => `<span class="cw-btn ${cls}">${i ? ico(i, 14) : ''}${t}</span>`;
  const seg = (items, on) => `<span class="cw-seg">${items.map((t, i) => `<span class="${i === on ? 'on' : ''}">${t}</span>`).join('')}</span>`;
  const av = (n) => `<span class="cw-av">${n[0]}</span>`;
  const head = (title, crumb, right = '') => `<div class="cw-head"><b>${title}</b>${crumb ? `<span class="cw-crumb num">/ ${crumb}</span>` : ''}<span class="cw-grow"></span>${right}</div>`;
  const NAV = [['calendar', 'This week', 3], ['people', 'Rowers'], ['boat', 'Boats'], ['stopwatch', 'Sessions & results'], 0, ['megaphone', 'Announcements'], ['shield', 'Club']];

  const frame = (at, path, body) => `<div class="cw"><div class="cw-bar"><i></i><i></i><i></i><span class="num">${ico('lock', 12)}rowingpals.com/coach${path}</span></div>
    <div class="cw-app"><div class="cw-side"><b class="cw-club">Riverside BC</b>${NAV.map(n => n === 0 ? '<small>Club</small>' :
      `<span class="${n[1] === at ? 'on' : ''}">${ico(n[0], 15)}${n[1]}${n[2] ? `<em class="num">${n[2]}</em>` : ''}</span>`).join('')}<span class="cw-me">${av('Sarah')}Sarah</span></div>
    <div class="cw-main">${body}</div></div></div>`;

  const screens = {};

  /* This week: seven days, what needs doing, the squad's last four weeks */
  const card = (icon, time, kind, title, squad, c, state, cls = '') => {
    const total = c ? c[0] + c[1] + c[2] : 0, low = c && c[0] / total < .5;
    return `<div class="cw-card ${cls}"><div class="k num">${ico(icon, 13)}<b>${time}</b> ${kind}</div><div class="t">${title}</div><div class="s">${squad}</div>
      ${c ? `<div class="bar"><i class="${low ? 'low' : ''}" style="width:${Math.round(c[0] / total * 100)}%"></i></div><div class="c num"><span class="${low ? 'low' : 'yes'}">✓ ${c[0]}</span><span>✕ ${c[1]}</span><span>? ${c[2]}</span></div>` : ''}
      ${state ? `<div class="st ${state[1]}">${state[0]}</div>` : ''}</div>`;
  };
  const todo = (who, tag, what, sub, action) => `<div class="cw-todo">${av(who)}<div><b>${who}</b>${tag ? `<small>${tag}</small>` : ''} ${what}<span class="num">${sub}</span></div>${btn('Assign to…')}${btn(action)}${btn(ico('check', 13), 'sq')}</div>`;
  screens.week = () => frame('This week', '', `
    ${head('This week', '7–13 Dec', btn('Who’s available', 'plain', 'people') + btn('Share week', 'plain', 'share') + btn('Add', 'primary', 'plus'))}
    <div class="cw-tools">${seg(['Week', 'Month'], 0)}${btn('Coach: All', 'chip')}${btn('Squad: All', 'chip')}<span class="cw-grow"></span>${btn('‹ &nbsp; Today &nbsp; ›', 'plain')}</div>
    <div class="cw-week">${[
      ['Mon 7 Dec', card('water', '06:30', 'Outing', 'Steady state', 'Senior men', [15, 2, 1], ['Boats published', 'ok'])],
      ['Tue 8 Dec', card('stopwatch', '18:00', 'Erg session', '4 × 500m', 'Whole club', [37, 7, 4], ['28 of 37 done', ''])],
      ['Wed 9 Dec', card('water', '06:30', 'Outing', 'Technique', 'Senior women', [14, 1, 1], ['Boats published', 'ok']) + card('people', '18:00', 'Gym session', 'Gym circuit', 'Novices', [9, 1, 4]), 1],
      ['Thu 10 Dec', card('water', '06:30', 'Outing', 'Race pace', 'Senior men', [16, 1, 1], ['No boats yet', 'warn'], 'lift')],
      ['Fri 11 Dec', card('stopwatch', '18:00', 'Erg session', '60 min steady', 'Novices', [5, 3, 6])],
      ['Sat 12 Dec', card('flag', '09:00', 'Race', 'Winter Head', 'Seniors', [26, 6, 2], ['2 boats entered', 'ok'])],
      ['Sun 13 Dec', '<p>Nothing on</p>']
    ].map(([d, c, today]) => `<div class="${today ? 'today' : ''}"><div class="d num">${d}${ico('plus', 12)}</div>${c}</div>`).join('')}</div>
    <div class="cw-two"><div><div class="cw-h">Needs doing <span class="num">3</span></div><div class="cw-box">
      ${todo('Race pace', '', 'Not crewed yet', 'Thu 10 Dec 06:30 outing', 'Crew boats')}
      ${todo('Ollie', 'NM', 'Hasn’t said if they can come next week', '3 sessions · since Mon', 'Remind')}
      ${todo('Marcus', 'SM', '2k isn’t getting faster', '+0.3 s/500m over 4 weeks', 'See pieces')}</div></div>
    <div><div class="cw-h">Squad · last 4 weeks</div><div class="cw-box cw-tot num"><div><span><b>Attendance</b>12 registers taken</span><b>88%</b></div><div><span><b>Erg km</b>48 rowers</span><b>4,186 km</b></div><div><span><b>2k trend</b>Covers 41 of 48 rowers</span><b class="ok">1.4s faster</b></div></div></div></div>`);

  /* Boats: an eight with a seat still to fill, and who can fill it */
  screens.boats = () => {
    const pick = (n, side, t, fits) => `<div class="cw-row">${av(n)}<b>${n}</b><span class="f">${fits ? '<small class="ok">Fits</small>' : ''}</span><span>${side}</span><span class="num r">${t}</span></div>`;
    return frame('Boats', '/session', `
      ${head('Club eight', 'Sat 19 Dec · 10:00', btn('Ask for a crew', 'plain', 'megaphone') + btn('Save crew', '') + btn('Publish', 'primary'))}
      <div class="cw-tools">${btn('8+', 'chip')}${btn('Stroke-rigged', 'chip')}${btn('Colour', 'chip')}<span class="cw-grow"></span><span class="cw-faint num">Asked for an 8 · 12 of 16 available</span></div>
      <div class="cw-water">${window.RPBoats.crewing}</div>
      <div class="cw-two even"><div><div class="cw-h">Available, not in a boat <span class="num">4</span></div><div class="cw-box cw-pick">
        ${pick('Ollie', 'Bow side', '7:04', 1)}${pick('Ewan', 'Both sides', '6:38', 1)}${pick('Alice', 'Bow side', '7:02', 1)}${pick('Hana', 'Stroke side', '7:11')}</div></div>
      <div><div class="cw-h">Can’t come <span class="num">2</span></div><div class="cw-box cw-pick"><div class="cw-row">${av('Dev')}<b>Dev</b><span></span><span class="wide">Exam until 11</span></div><div class="cw-row">${av('Isla')}<b>Isla</b><span></span><span class="wide">Back from injury Monday</span></div></div></div></div>`);
  };

  /* One page per session */
  screens.session = () => {
    const tabs = ['Who’s coming', 'Boats', 'Register', 'Results', 'Notes'];
    const p = (n, g, a, why) => `<div class="cw-row">${av(n)}<b>${n}</b><small>${bars[g]}</small><span class="a ${a === 'Available' ? 'ok' : a === 'Can’t' ? 'bad' : ''}">${a}</span><span class="wide">${why || ''}</span></div>`;
    return frame('This week', '/session', `
      <div class="cw-sess"><span class="cw-faint">‹ Week</span><div class="cw-kind">${ico('water', 14)}Outing</div><div class="cw-line"><b class="big">Technique</b><span class="cw-grow"></span>${btn('Edit')}${btn('Move to…')}${btn('Cancel session', 'danger')}</div>
        <p class="num">Wed 9 Dec · 06:30–08:30 · Senior women · Boathouse</p></div>
      <div class="cw-tabs">${tabs.map((t, i) => `<span class="${i === 0 ? 'on' : ''}">${t}</span>`).join('')}</div>
      <div class="cw-counts num"><div><b class="ok">14</b>Available</div><div><b class="bad">1</b>Can’t</div><div><b>1</b>No answer</div><span class="cw-grow"></span>${btn('Remind all')}</div>
      <div class="cw-two even"><div><div class="cw-h">Who’s coming</div><div class="cw-box cw-people">${p('Alice', 'sw', 'Available')}${p('Ella', 'sw', 'Available', '“Need to leave by 08:15”')}${p('Freya', 'sw', 'Available')}${p('Grace', 'sw', 'Available', '“Can cox if needed”')}${p('Hana', 'sw', 'Available')}${p('Jess', 'sw', 'Available')}${p('Lucy', 'sw', 'Available')}${p('Nina', 'sw', 'Available')}${p('Priya', 'sw', 'Available')}${p('Isla', 'sw', 'Can’t', '“Back from injury Monday”')}${p('Maya', 'sw', 'No answer')}</div></div>
      <div><div class="cw-h">Notes</div><div class="cw-box cw-note"><p>Square blades to the island, then pairs of crews side by side home.</p><p><b>@Ella</b> catch timing much better at rate 20.</p><p class="cw-faint">Copied to Ella’s notes. Only coaches see them.</p></div>
      <div class="cw-h">Boats</div><div class="cw-water">${window.RPBoats.womensFour}</div></div></div>`);
  };

  /* Rowers: the sortable table and the comparison chart */
  screens.rowers = () => {
    const spark = (pts) => `<svg class="spark" viewBox="0 0 60 18"><polyline points="${pts.map((y, i) => `${i * 10},${y}`).join(' ')}"/></svg>`;
    const r = (on, n, g, side, t, pm, pts, trend, att, km, ans) => `<tr><td><i class="cb ${on ? 'on' : ''}">${on ? ico('check', 10) : ''}</i></td><td class="l"><b>${n}</b><small>${bars[g]}</small></td><td class="l">${side}</td><td><b>${t}</b> <em>±${pm}s</em></td><td>${spark(pts)}</td><td class="${trend[0] === '−' ? 'ok' : 'warn'}">${trend}</td><td>${att}</td><td>${km}</td><td>${ans}</td></tr>`;
    const line = (c, d) => `<path d="${d}" style="stroke:${c}"/>`;
    return frame('Rowers', '/rowers', `
      ${head('Rowers', '', btn('Attendance', 'plain') + btn('Squads', 'plain'))}
      <div class="cw-tools">${btn('Coach: All', 'chip')}${btn('Squad: Seniors', 'chip')}${btn('Category: All', 'chip')}${seg(['4 weeks', 'This term', 'Your dates'], 0)}<span class="cw-grow"></span>${btn('Columns', 'plain')}${btn('Export CSV', 'plain')}</div>
      <table class="cw-table num"><tr><th></th><th class="l">Rower</th><th class="l">Side</th><th>2k now ↑</th><th>2k, 8 wks</th><th>2k trend</th><th>Attended</th><th>Erg km</th><th>Answered</th></tr>
        ${r(1, 'Tom Ashworth', 'sm', 'Bow side', '6:03', 3, [14, 13, 10, 9, 7, 6, 4], '−0.6', '11 of 12', '162.4', '4 of 4')}
        ${r(0, 'Joe Fenwick', 'sm', 'Stroke side', '6:10', 4, [12, 12, 11, 9, 9, 7, 6], '−0.4', '12 of 12', '151.0', '4 of 4')}
        ${r(1, 'Sam Cole', 'sm', 'Stroke side', '6:17', 3, [16, 14, 13, 10, 8, 5, 3], '−0.9', '11 of 12', '148.2', '4 of 4')}
        ${r(0, 'Marcus Reilly', 'sm', 'Stroke side', '6:29', 5, [8, 8, 9, 10, 10, 11, 12], '+0.3', '10 of 12', '119.6', '3 of 4')}
        ${r(0, 'Ella Wright', 'sw', 'Stroke side', '7:01', 4, [13, 13, 11, 10, 8, 8, 6], '−0.5', '12 of 12', '139.8', '4 of 4')}
        ${r(0, 'Alice Whitfield', 'sw', 'Bow side', '7:02', 4, [15, 12, 12, 9, 7, 6, 5], '−0.7', '12 of 12', '144.1', '4 of 4')}</table>
      <div class="cw-chart cw-box"><div class="cw-line"><b>Predicted 2k · Tom and Sam</b><span class="cw-faint">faster is up</span><span class="cw-grow"></span><span class="cw-faint">◆ 2k test from a photo</span></div>
        <svg viewBox="0 0 900 190" class="num">${[['6:00', 24], ['6:10', 72], ['6:20', 120], ['6:30', 168]].map(([t, y]) => `<line x1="40" x2="880" y1="${y}" y2="${y}"/><text x="0" y="${y + 4}">${t}</text>`).join('')}
          ${line('#91B8FF', 'M40 92 L180 86 L320 70 L460 64 L600 52 L740 44 L800 38')}${line('#EFC37C', 'M40 166 L180 154 L320 146 L460 130 L600 118 L740 110 L800 106')}
          <path class="dia" style="fill:#91B8FF" d="M600 45l6 6-6 6-6-6z"/><path class="dia" style="fill:#EFC37C" d="M460 122l6 6-6 6-6-6z"/><text class="n" x="810" y="42">Tom 6:03</text><text class="n" x="810" y="110">Sam 6:17</text></svg></div>`);
  };

  /* Results: every split in one table */
  screens.results = () => {
    const c = (v, k, tone) => v === '–' ? '<td><em>–</em></td>' : `<td class="${tone || ''}"><i class="dot ${k}"></i>${v}</td>`;
    const r = (n, i, k, vals, avg, d) => `<tr><td><em>${i}</em></td><td class="l"><b>${n}</b></td>${vals.map(v => c(v, k)).join('')}<td><b>${avg}</b></td><td class="${d[0] === '−' ? 'ok' : d === '–' || d === '0.0' ? '' : 'warn'}">${d}</td></tr>`;
    return frame('Sessions & results', '/session', `
      <div class="cw-sess"><span class="cw-faint">‹ Week</span><div class="cw-kind">${ico('stopwatch', 14)}Erg session</div><div class="cw-line"><b class="big num">4 × 500m</b><span class="cw-grow"></span>${btn('Erg order')}${btn('Share results')}${btn('Add scores', 'primary')}</div>
        <p class="num">Tue 8 Dec · 18:00 · Whole club · 28 of 37 done</p></div>
      <div class="cw-tabs"><span>Who’s coming</span><span>Register</span><span class="on">Results</span><span>Notes</span></div>
      <div class="cw-tools">${seg(['Splits', 'vs target'], 0)}<span class="cw-grow"></span><span class="cw-faint"><i class="dot post"></i> From the rower’s own post &nbsp; <i class="dot ring"></i> Typed or scanned by a coach</span></div>
      <table class="cw-table num tall"><tr><th>Erg</th><th class="l">Rower</th><th>1</th><th>2</th><th>3</th><th>4</th><th>Average</th><th>vs target</th></tr>
        ${r('Tom', 1, 'post', ['1:31.8', '1:32.0', '1:32.4', '1:31.1'], '1:31.8', '−0.2')}${r('Joe', 2, 'ring', ['1:33.4', '1:33.6', '1:34.0', '1:33.1'], '1:33.5', '−0.5')}
        ${r('Sam', 3, 'post', ['1:34.6', '1:35.2', '1:35.9', '1:34.1'], '1:35.0', '0.0')}${r('Marcus', 4, 'ring', ['1:38.2', '1:38.9', '1:39.6', '–'], '1:38.9', '+0.9')}
        ${r('Ella', 5, 'post', ['1:45.2', '1:45.0', '1:45.6', '1:44.3'], '1:45.0', '−1.0')}${r('Alice', 6, 'post', ['1:44.8', '1:45.1', '1:45.9', '1:44.0'], '1:45.0', '−0.8')}
        ${r('Nina', 7, 'ring', ['1:47.9', '1:48.0', '1:48.8', '1:47.2'], '1:48.0', '+0.4')}${r('Ollie', 8, '', ['–', '–', '–', '–'], 'Sat out', '–')}</table>
      <div class="cw-two even"><div class="cw-box cw-note"><b>Technique</b><p>Sam rushing the slide in piece 3. Tom strong finish.</p></div><div class="cw-box cw-note"><b>Next time</b><p>Move Marcus to 1:39 targets. 2k test on Saturday week.</p></div></div>`);
  };

  /* The club: squads, members, announcements and challenges */
  screens.club = () => {
    const l = (a, b, r) => `<div class="cw-row"><b>${a}</b><span class="wide num">${b}</span><span class="r">${r || ''}</span></div>`;
    return frame('Club', '/club', `
      ${head('Club', '', btn('New announcement', 'plain', 'megaphone') + btn('Invite a rower', 'primary'))}
      <div class="cw-two even top"><div><div class="cw-h">Squads</div><div class="cw-box cw-list">${l('Senior men', '18 rowers · Sarah, Will')}${l('Senior women', '16 rowers · Sarah')}${l('Novices', '14 rowers · Beth')}</div>
        <div class="cw-h">Invite</div><div class="cw-box cw-list"><div class="cw-row"><b>Invite code</b><span class="wide cw-code num">5204 1873</span><span class="r">${btn('Copy')}</span></div></div>
        <div class="cw-h">Join requests <span class="num">2</span></div><div class="cw-box cw-list">${l('Rory Blake', 'Wants to join', btn('Accept'))}${l('Mina Shah', 'Wants to join', btn('Accept'))}</div></div>
      <div><div class="cw-h">Announcements</div><div class="cw-box cw-note"><b>Boathouse closed on Sunday</b><p>The road is shut until 14:00. Saturday’s outing is still on.</p><p class="cw-faint num">Whole club · on Feeds until Sun 13 Dec</p></div>
        <div class="cw-h">Tests and challenges</div><div class="cw-box cw-list">${l('100km in December', '12 of 48 done')}<div class="cw-prog"><i style="width:25%"></i></div>${l('Seniors v Novices', '41.2 v 36.8 km each')}<div class="cw-prog"><i style="width:53%"></i></div>${l('Club 2k day', '18 on the board')}</div>
        <div class="cw-h">Season</div><div class="cw-box cw-list">${l('Autumn term', '5 Oct – 11 Dec')}${l('Ask rowers about next week', 'Every Friday, 18:00')}</div></div></div>`);
  };

  const LABELS = {
    week: 'The coach site’s This week page: seven days of sessions with who can come, what needs doing, and the squad’s last four weeks',
    boats: 'Crewing an eight on the coach site: the boat drawn from above with one seat empty, and the rowers available to fill it',
    session: 'A session’s page on the coach site: who’s coming with their reasons, notes and boats',
    rowers: 'The coach site’s Rowers table with predicted 2k, trend, attendance and erg km, and a chart comparing two rowers',
    results: 'Results for 4 × 500m on the coach site: a split for every rower and every rep',
    club: 'The coach site’s Club page: squads, invitations, announcements and challenges'
  };

  // The window is laid out 1120 px wide and scaled to its box; on a phone it stays readable and scrolls sideways.
  const WIDTH = 1120, SMALLEST = .56;
  const fit = (el) => el.style.setProperty('--cw', Math.max(SMALLEST, el.clientWidth / WIDTH).toFixed(4));
  const watch = new ResizeObserver((es) => es.forEach(e => fit(e.target)));
  window.RPCoach = {
    show(el, name) {
      el.innerHTML = `<div role="img" aria-label="${LABELS[name]}">${screens[name]()}</div>`;
      el.classList.add('cw-fit'); el.tabIndex = -1; el.scrollLeft = 0;
      fit(el); watch.observe(el);
    },
    mount(root = document) { root.querySelectorAll('[data-coachsite]').forEach(el => this.show(el, el.dataset.coachsite)); }
  };
})();
