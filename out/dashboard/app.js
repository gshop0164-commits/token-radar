/* Token Radar — the dashboard's logic.
 *
 * Everything on the page comes from window.RADAR (data.js): the ranked board,
 * the live-token set aside from it, and the calibration the model computed at
 * run time. The page recomputes every row's implied value from its own figures
 * (TVL, category multiple, seven-day change, age, chains) and rebuilds each
 * farm plan from the protocol's own record, so what the detail view shows is
 * what board.json carries, derived twice from the same data. No network:
 * the data rides in with the page.
 */

const D = window.RADAR;

/* --------------------------------------------------------------- formatting */

function esc(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** $2.75B, $499.1M, $376.0M, $611.1K — two decimals for billions, one below. */
function money(v) {
  if (v >= 1e9) return `$${(v / 1e9).toFixed(2)}B`;
  if (v >= 1e6) return `$${(v / 1e6).toFixed(1)}M`;
  if (v >= 1e3) return `$${(v / 1e3).toFixed(1)}K`;
  return `$${v}`;
}

/** +5.64%, -2.19%, or an em dash when the snapshot reports none. */
function pct(v) {
  if (v === null || v === undefined) return '\u2014';
  return `${v >= 0 ? '+' : ''}${v.toFixed(2)}%`;
}

/** 1.5y once a protocol is a year old, 56d before that, an em dash when unknown. */
function age(v) {
  if (v === null || v === undefined) return '\u2014';
  return v >= 365 ? `${(v / 365).toFixed(1)}y` : `${v}d`;
}

/** A multiplier to four decimals, trailing zeroes dropped: 0.2227, 0.989, 1.08. */
function mult4(v) {
  return String(Math.round(v * 1e4) / 1e4);
}

/** Two chains at most, as the board's subtitle shows them. */
function shortChains(chains) {
  return chains.slice(0, 2).join(', ');
}

/* ------------------------------------------------------------ the model, again */

/** The radar-2 value of one board row, recomputed here from its own figures. */
function recompute(row) {
  const m = D.model;
  const change = Math.min(m.growth_cap, Math.max(m.growth_floor, row.change_7d ?? 0));
  const growth = 1 + (change / 100) * m.growth_weight;
  const ageDays = row.age_days ?? m.unknown_age_days;
  const maturity =
    m.maturity_floor +
    (Math.min(Math.max(ageDays, 0), m.maturity_days) / m.maturity_days) * m.maturity_range;
  const extra = Math.min(Math.max(row.chains.length - 1, 0), m.chain_max_extra);
  const breadth = 1 + m.chain_step * extra;
  const value = Math.max(1, Math.round(row.tvl_usd * row.base_multiple * growth * maturity * breadth));
  return { value, growth, maturity, breadth, change };
}

/* -------------------------------------------------------------- the farm plan */

/** The one action a farm takes, by what the protocol is: the category decides. */
const ACTIONS = [
  {
    test: (c) => c.includes('lend') || c.includes('cdp') || c.includes('collateral'),
    text: (n, ch, cap) => `Supply $${cap} of USDC to ${n} on ${ch} and keep the position open.`,
  },
  {
    test: (c) => c.includes('dex') || c.includes('yield') || c.includes('leveraged farm'),
    text: (n, ch, cap) => `Provide $${cap} of liquidity to ${n}'s main pool on ${ch} and keep the position open.`,
  },
  {
    test: (c) => c.includes('bridge'),
    text: (n, ch, cap) => `Bridge $${cap} of USDC to ${ch} through ${n} and use the bridged funds in its app.`,
  },
  {
    test: (c) => c.includes('staking') || c.includes('restak'),
    text: (n, ch, cap) => `Stake $${cap} of the chain's staking asset through ${n} and keep the receipt.`,
  },
  {
    test: (c) => c.includes('perpetual') || c.includes('derivative'),
    text: (n, ch, cap) => `Deposit $${cap} of USDC as margin on ${n} and open one small hedge.`,
  },
  {
    test: (c) => c.includes('prediction'),
    text: (n, ch, cap) => `Fund $${cap} and place one market position on ${n}.`,
  },
  {
    test: (c) => c.includes('curator') || c.includes('allocator'),
    text: (n, ch, cap) => `Deposit $${cap} into a ${n} vault on ${ch} and keep the shares.`,
  },
  {
    test: (c) => c.includes('stable'),
    text: (n, ch, cap) => `Mint or deposit $${cap} of the stable asset through ${n} on ${ch}.`,
  },
  {
    test: (c) => c.includes('rwa'),
    text: (n, ch, cap) => `Mint $${cap} of the protocol's yield asset on ${ch} and hold it.`,
  },
  {
    test: (c) => c.includes('insurance'),
    text: (n, ch, cap) => `Buy $${cap} of cover from ${n} on ${ch} and keep the policy.`,
  },
];

/** A row's six farm steps, from its own TVL, age, chains and category. */
function farmPlan(row) {
  const chain = row.chains.length > 0 ? row.chains[0] : 'its main chain';
  const capital =
    row.tvl_usd >= 5e9 ? 250 : row.tvl_usd >= 1e9 ? 150 : row.tvl_usd >= 1e8 ? 100 : 50;
  const hold = row.age_days === null ? 30 : row.age_days < 180 ? 60 : row.age_days < 365 ? 45 : 30;
  const kind = (row.category || '').toLowerCase();
  const action = ACTIONS.find((a) => a.test(kind));
  const doing = action
    ? action.text(row.name, chain, capital)
    : `Deposit $${capital} of USDC into ${row.name} on ${chain} and keep the position open.`;
  return [
    {
      text: 'Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.',
      cost: 'under $3 of gas for the first transaction',
      time: '5 minutes',
    },
    {
      text: doing,
      cost: `$${capital} of capital and about $${capital >= 150 ? 8 : 4} of gas`,
      time: '15 minutes to set up',
    },
    {
      text: 'Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote.',
      cost: 'about $2 of gas a week',
      time: '10 minutes a week',
    },
    {
      text: `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot.`,
      cost: `the $${capital} stays in the position`,
      time: `${hold} days`,
    },
    {
      text: "Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.",
      cost: 'no fee to check, and never pay to claim',
      time: '10 minutes',
    },
    {
      text: 'Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.',
      cost: 'nothing but the log',
      time: '5 minutes',
    },
  ];
}

/* --------------------------------------------------------------------- state */

const state = {
  view: 'pre', // 'pre' or 'live'
  query: '',
  category: 'All',
  sortKey: 'rank',
  sortDir: 1,
  selected: null, // slug of the open detail, or null
};

const $ = (id) => document.getElementById(id);

const COLUMNS = {
  pre: [
    { key: 'rank', label: 'Rank', sort: true },
    { key: 'name', label: 'Protocol', sort: false },
    { key: 'tvl', label: 'TVL', sort: true, num: true },
    { key: 'change', label: '7d', sort: true, num: true },
    { key: 'age', label: 'Age', sort: true, num: true },
    { key: 'implied', label: 'Implied value', sort: true, num: true },
    { key: 'token', label: 'Token', sort: false },
  ],
  live: [
    { key: 'rank', label: 'Rank', sort: true },
    { key: 'name', label: 'Protocol', sort: false },
    { key: 'tvl', label: 'TVL', sort: true, num: true },
    { key: 'change', label: '7d', sort: true, num: true },
    { key: 'mcap', label: 'Market cap', sort: true, num: true },
    { key: 'token', label: 'Token', sort: false },
  ],
};

const SORT_VALUE = {
  rank: (r) => r.rank ?? 0,
  tvl: (r) => r.tvl_usd,
  change: (r) => r.change_7d,
  age: (r) => r.age_days,
  implied: (r) => r.implied_value_usd,
  mcap: (r) => r.mcap_usd ?? 0,
};

/** The rows the current view shows, filtered and sorted. */
function visibleRows() {
  const pool = state.view === 'pre' ? D.rows : D.live;
  const q = state.query.trim().toLowerCase();
  const rows = pool.filter((r) => {
    if (state.category !== 'All' && r.category !== state.category) return false;
    if (!q) return true;
    const hay = `${r.name} ${r.category || ''} ${r.chains.join(' ')}`.toLowerCase();
    return hay.includes(q);
  });
  const key = state.sortKey;
  const get = SORT_VALUE[key];
  rows.sort((a, b) => {
    const va = get(a);
    const vb = get(b);
    if (va === null || va === undefined) return 1;
    if (vb === null || vb === undefined) return -1;
    return (va - vb) * state.sortDir;
  });
  return rows;
}

/* ------------------------------------------------------------------ rendering */

function renderMeta() {
  $('metaAsOf').textContent = `Snapshot ${D.as_of}`;
  $('footAsOf').textContent = D.as_of;
  $('watchCount').textContent = String(D.watchlist_size);
  $('earlyCount').textContent = String(D.early_size);
  $('statCovered').textContent = `${D.watchlist_size} / ${D.watchlist_size}`;
  $('statRows').textContent = String(D.board_size);
  $('statEarly').textContent = String(D.early_size);
  $('statLive').textContent = String(D.live_size);
}

function renderCategories() {
  const seen = [...new Set(D.rows.map((r) => r.category).filter(Boolean))].sort();
  $('cat').innerHTML =
    '<option value="All">All categories</option>' +
    seen.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join('');
  $('cat').value = state.category;
}

function headHtml() {
  return COLUMNS[state.view]
    .map((c) => {
      const arrow = c.sort
        ? `<span class="arrow">${state.sortKey === c.key ? (state.sortDir === 1 ? '\u25b2' : '\u25bc') : '\u25be'}</span>`
        : '';
      const cls = `${c.num ? 'num' : ''}${c.sort ? ' sortable' : ''}`.trim();
      const sortAttr = c.sort ? ` data-sort="${c.key}"` : '';
      return `<th class="${cls}"${sortAttr}>${c.label}${arrow}</th>`;
    })
    .join('');
}

function changeCell(v) {
  if (v === null || v === undefined) return '<td class="num">\u2014</td>';
  const cls = v > 0 ? 'up' : v < 0 ? 'down' : '';
  return `<td class="num ${cls}">${pct(v)}</td>`;
}

function rowHtml(r, top) {
  const sub = `${esc(r.category || 'Uncategorised')} on ${esc(shortChains(r.chains))}`;
  const token =
    state.view === 'pre'
      ? '<td class="token"><span class="pip">\u25cf</span> no token on record</td>'
      : '<td class="token live"><span class="pip">\u25cf</span> token trades</td>';
  const valueCell =
    state.view === 'pre'
      ? `<td><span class="value-cell"><span class="bar"><i style="width:${Math.max(
          2,
          (r.implied_value_usd / top) * 100,
        ).toFixed(1)}%"></i></span><span class="num">${money(r.implied_value_usd)}</span></span></td>`
      : `<td><span class="value-cell"><span class="bar"><i style="width:${Math.max(
          2,
          ((r.mcap_usd ?? 0) / top) * 100,
        ).toFixed(1)}%"></i></span><span class="num">${money(r.mcap_usd ?? 0)}</span></span></td>`;
  const rankCell =
    state.view === 'pre'
      ? `<td class="rank">${r.rank}</td>`
      : `<td class="rank">${r.rank}</td>`;
  const ageCell =
    state.view === 'pre' ? `<td class="num">${age(r.age_days)}</td>` : '';
  return `<tr data-slug="${esc(r.slug)}" tabindex="0">${rankCell}<td><div class="name">${esc(
    r.name,
  )}</div><div class="sub">${sub}</div></td><td class="num">${money(
    r.tvl_usd,
  )}</td>${changeCell(r.change_7d)}${ageCell}${valueCell}${token}</tr>`;
}

function renderTable() {
  const rows = visibleRows();
  $('headRow').innerHTML = headHtml();
  // The bars scale to the strongest row on screen, not the board's strongest:
  // a filtered view still reads at a glance.
  const top =
    rows.length > 0
      ? Math.max(...rows.map((r) => (state.view === 'pre' ? r.implied_value_usd : r.mcap_usd ?? 0)))
      : 1;
  // Rank the live rows by market cap, largest first.
  const ranked = state.view === 'pre' ? rows : rows.map((r, i) => ({ ...r, rank: i + 1 }));
  $('rows').innerHTML = ranked.map((r) => rowHtml(r, top)).join('');
  $('emptyNote').hidden = rows.length > 0;
  $('shownCount').textContent = String(rows.length);
  $('tableCaption').textContent =
    state.view === 'pre'
      ? 'Pre-token protocols, strongest implied value first. Select a row for its model and farm plan.'
      : 'Live-token protocols, largest market cap first. The market\u2019s own value, not a model.';
  document.querySelectorAll('#rows tr').forEach((tr) => {
    tr.classList.toggle('selected', tr.dataset.slug === state.selected);
  });
}

function renderCalibration() {
  const cats = Object.entries(D.calibration.categories).sort((a, b) =>
    a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0,
  );
  $('calibration').innerHTML = cats
    .map(
      ([name, c]) =>
        `<tr><td>${esc(name)}</td><td class="num">${c.comparables}</td>` +
        `<td class="num">${c.median === null ? '\u2014' : mult4(c.median)}</td>` +
        `<td class="num">${mult4(c.multiple)}</td></tr>`,
    )
    .join('');
}

/* -------------------------------------------------------------------- detail */

function fact(label, value, strong) {
  return `<div><dt>${label}</dt><dd${strong ? ' class="strong"' : ''}>${value}</dd></div>`;
}

function openDetail(slug) {
  const pre = D.rows.find((r) => r.slug === slug);
  const live = !pre && D.live.find((r) => r.slug === slug);
  const row = pre || live;
  if (!row) return;
  state.selected = slug;

  if (pre) {
    const again = recompute(pre);
    const agree = again.value === pre.implied_value_usd;
    $('detailRank').textContent = `Rank ${pre.rank} of ${D.board_size}`;
    $('detailBody').innerHTML =
      `<h2>${esc(pre.name)}</h2>` +
      `<p class="chains">${esc(pre.category || 'Uncategorised')} on ${esc(pre.chains.join(', '))}</p>` +
      '<h3>Implied value</h3><dl class="facts">' +
      fact('TVL', money(pre.tvl_usd)) +
      fact(
        `Category multiple (${esc(pre.category || 'Other')}, ${pre.category_comparables} live comp${pre.category_comparables === 1 ? '' : 's'})`,
        mult4(pre.base_multiple),
      ) +
      fact('Seven-day growth', pct(pre.change_7d)) +
      fact('Age with no token on record', age(pre.age_days)) +
      fact('Growth multiplier', mult4(again.growth)) +
      fact('Maturity multiplier', mult4(again.maturity)) +
      fact('Chain breadth multiplier', mult4(again.breadth)) +
      fact('Implied value', money(pre.implied_value_usd), true) +
      '</dl>' +
      `<p class="note">Model ${esc(D.model_version)}: the same function scores every protocol. ` +
      `The page recomputes this row as ${money(again.value)}, ` +
      (agree
        ? 'the same number board.json carries. '
        : `while board.json carries ${money(pre.implied_value_usd)}. `) +
      'This is an estimate, not a price.</p>' +
      '<h3>Farm plan</h3><ol class="farm">' +
      farmPlan(pre)
        .map(
          (s) =>
            `<li>${esc(s.text)}<span class="cost">Cost: ${esc(s.cost)}. Time: ${esc(s.time)}.</span></li>`,
        )
        .join('') +
      '</ol>';
  } else {
    const place = D.live.findIndex((r) => r.slug === slug) + 1;
    $('detailRank').textContent = `Live token ${place} of ${D.live_size}`;
    $('detailBody').innerHTML =
      `<h2>${esc(live.name)}</h2>` +
      `<p class="chains">${esc(live.category || 'Uncategorised')} on ${esc(live.chains.join(', '))}</p>` +
      '<h3>Market value</h3><dl class="facts">' +
      fact('TVL', money(live.tvl_usd)) +
      fact('Market cap', money(live.mcap_usd ?? 0), true) +
      fact('Seven-day growth', pct(live.change_7d)) +
      '</dl>' +
      '<p class="note">This protocol already trades, so the board shows the market\u2019s own value, ' +
      'not a model, and sets it aside from the ranking. No farm plan: the token already trades.</p>';
  }

  $('detail').hidden = false;
  $('backdrop').hidden = false;
  setHash(`p=${slug}`);
  renderTable();
}

function closeDetail() {
  state.selected = null;
  $('detail').hidden = true;
  $('backdrop').hidden = true;
  setHash('');
  renderTable();
}

/* ---------------------------------------------------------------------- hash */

function setHash(fragment) {
  try {
    history.replaceState(null, '', fragment ? `#${fragment}` : location.pathname + location.search);
  } catch {
    /* file URLs in some browsers refuse replaceState; the page works without it. */
  }
}

function readHash() {
  const raw = location.hash.replace(/^#/, '');
  const parts = new URLSearchParams(raw);
  const category = parts.get('category');
  if (category && [...new Set(D.rows.map((r) => r.category))].includes(category)) {
    state.category = category;
    $('cat').value = category;
  }
  const slug = parts.get('p');
  if (slug) openDetail(slug);
  else renderTable();
}

/* --------------------------------------------------------------------- events */

function setView(view) {
  if (state.view === view) return;
  state.view = view;
  state.sortKey = view === 'pre' ? 'rank' : 'mcap';
  state.sortDir = view === 'pre' ? 1 : -1;
  $('viewPre').setAttribute('aria-pressed', String(view === 'pre'));
  $('viewLive').setAttribute('aria-pressed', String(view === 'live'));
  closeDetail();
  renderTable();
}

function init() {
  if (!D || !Array.isArray(D.rows)) {
    $('tableCaption').textContent = 'The dashboard data did not load.';
    return;
  }
  renderMeta();
  renderCategories();
  renderCalibration();
  renderTable();

  $('q').addEventListener('input', (e) => {
    state.query = e.target.value;
    renderTable();
  });
  $('cat').addEventListener('change', (e) => {
    state.category = e.target.value;
    renderTable();
  });
  $('viewPre').addEventListener('click', () => setView('pre'));
  $('viewLive').addEventListener('click', () => setView('live'));
  $('headRow').addEventListener('click', (e) => {
    const th = e.target.closest('th[data-sort]');
    if (!th) return;
    const key = th.dataset.sort;
    if (state.sortKey === key) state.sortDir = -state.sortDir;
    else {
      state.sortKey = key;
      state.sortDir = key === 'rank' ? 1 : -1;
    }
    renderTable();
  });
  $('rows').addEventListener('click', (e) => {
    const tr = e.target.closest('tr[data-slug]');
    if (tr) openDetail(tr.dataset.slug);
  });
  $('rows').addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    const tr = e.target.closest('tr[data-slug]');
    if (tr) openDetail(tr.dataset.slug);
  });
  $('detailClose').addEventListener('click', closeDetail);
  $('backdrop').addEventListener('click', closeDetail);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !$('detail').hidden) closeDetail();
  });

  readHash();
}

init();
