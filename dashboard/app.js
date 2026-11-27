/* Token Radar — the page's behaviour.
 *
 * All of the numbers arrive with the page in window.RADAR (data.js): the
 * ranked board, the live-token protocols set aside from it, and the
 * calibration the model worked out while the snapshot was being scored.
 * Nothing here fetches: the page carries its own data. Every row's implied
 * value is worked out a second time here, from the row's own TVL, category
 * multiple, seven-day change, age and chain count, and every farm plan is
 * rebuilt from the protocol's own record, so the detail view is the board's
 * numbers derived twice from the same figures.
 */

const RADAR = window.RADAR;

/* ------------------------------------------------------------- text shaping */

/** Escape the characters that would let a name break out of its markup. */
function escapeHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Money, short: $2.75B, $499.1M, $376.0M, $611.1K — billions take two decimals, the rest one. */
function fmtMoney(v) {
  if (v >= 1e9) {
    return `$${(v / 1e9).toFixed(2)}B`;
  }
  if (v >= 1e6) {
    return `$${(v / 1e6).toFixed(1)}M`;
  }
  if (v >= 1e3) {
    return `$${(v / 1e3).toFixed(1)}K`;
  }
  return `$${v}`;
}

/** A seven-day move: +5.64%, -2.19%, or an em dash when the snapshot says nothing. */
function fmtPct(v) {
  if (v == null) return '\u2014';
  const sign = v >= 0 ? '+' : '';
  return `${sign}${v.toFixed(2)}%`;
}

/** An age: 1.5y once a protocol is a year old, 56d before that, a dash when unknown. */
function fmtAge(v) {
  if (v == null) return '\u2014';
  if (v >= 365) return `${(v / 365).toFixed(1)}y`;
  return `${v}d`;
}

/** A multiplier to four decimals with trailing zeroes dropped: 0.2227, 0.989, 1.08. */
function fmtMult(v) {
  const rounded = Math.round(v * 1e4) / 1e4;
  return String(rounded);
}

/** The board's subtitle names two chains at most. */
function chainPreview(chains) {
  const shown = chains.slice(0, 2);
  return shown.join(', ');
}

/* ------------------------------------------------------- the model, run again */

/** A board row's radar-2 value, worked out here from the row's own figures. */
function scoreAgain(row) {
  const m = RADAR.model;
  const clipped = Math.min(m.growth_cap, Math.max(m.growth_floor, row.change_7d ?? 0));
  const growth = 1 + (clipped / 100) * m.growth_weight;
  const days = row.age_days ?? m.unknown_age_days;
  const maturity =
    m.maturity_floor +
    (Math.min(Math.max(days, 0), m.maturity_days) / m.maturity_days) * m.maturity_range;
  const extra = Math.min(Math.max(row.chains.length - 1, 0), m.chain_max_extra);
  const breadth = 1 + m.chain_step * extra;
  const value = Math.max(1, Math.round(row.tvl_usd * row.base_multiple * growth * maturity * breadth));
  return { value, growth, maturity, breadth, change: clipped };
}

/* ------------------------------------------------------------ the farm plan */

/** The one thing a farm does on a protocol, by what the protocol is. */
function farmAction(category, name, chain, capital) {
  const kind = (category || '').toLowerCase();
  if (kind.includes('lend') || kind.includes('cdp') || kind.includes('collateral')) {
    return `Supply $${capital} of USDC to ${name} on ${chain} and keep the position open.`;
  }
  if (kind.includes('dex') || kind.includes('yield') || kind.includes('leveraged farm')) {
    return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain} and keep the position open.`;
  }
  if (kind.includes('bridge')) {
    return `Bridge $${capital} of USDC to ${chain} through ${name} and use the bridged funds in its app.`;
  }
  if (kind.includes('staking') || kind.includes('restak')) {
    return `Stake $${capital} of the chain's staking asset through ${name} and keep the receipt.`;
  }
  if (kind.includes('perpetual') || kind.includes('derivative')) {
    return `Deposit $${capital} of USDC as margin on ${name} and open one small hedge.`;
  }
  if (kind.includes('prediction')) {
    return `Fund $${capital} and place one market position on ${name}.`;
  }
  if (kind.includes('curator') || kind.includes('allocator')) {
    return `Deposit $${capital} into a ${name} vault on ${chain} and keep the shares.`;
  }
  if (kind.includes('stable')) {
    return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain}.`;
  }
  if (kind.includes('rwa')) {
    return `Mint $${capital} of the protocol's yield asset on ${chain} and hold it.`;
  }
  if (kind.includes('insurance')) {
    return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy.`;
  }
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

/** How much capital one farm position takes, from the protocol's own TVL. */
function farmCapital(tvl) {
  if (tvl >= 5e9) return 250;
  if (tvl >= 1e9) return 150;
  if (tvl >= 1e8) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get longer to qualify. */
function farmHold(ageDays) {
  if (ageDays === null) return 30;
  if (ageDays < 180) return 60;
  if (ageDays < 365) return 45;
  return 30;
}

/** One step of a plan: its action, what it costs, how long it takes. */
function planStep(text, cost, time) {
  return { text, cost, time };
}

/** A row's six farm steps, built from its own TVL, age, chains and category. */
function buildFarmPlan(row) {
  const chain = row.chains.length > 0 ? row.chains[0] : 'its main chain';
  const capital = farmCapital(row.tvl_usd);
  const hold = farmHold(row.age_days);
  const doing = farmAction(row.category, row.name, chain, capital);
  const gas = capital >= 150 ? 8 : 4;
  return [
    planStep(
      'Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.',
      'under $3 of gas for the first transaction',
      '5 minutes',
    ),
    planStep(doing, `$${capital} of capital and about $${gas} of gas`, '15 minutes to set up'),
    planStep(
      'Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote.',
      'about $2 of gas a week',
      '10 minutes a week',
    ),
    planStep(
      `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot.`,
      `the $${capital} stays in the position`,
      `${hold} days`,
    ),
    planStep(
      "Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.",
      'no fee to check, and never pay to claim',
      '10 minutes',
    ),
    planStep(
      'Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.',
      'nothing but the log',
      '5 minutes',
    ),
  ];
}

/* ------------------------------------------------------------------- state */

/** What the page is showing right now: which view, what filter, what sort, which row is open. */
const ui = {
  selected: null, // the open detail's slug, or null
  view: 'pre', // the board starts on the pre-token ranking
  query: '',
  category: 'All',
  sortKey: 'rank',
  sortDir: 1,
};

const byId = (id) => document.getElementById(id);

/** The columns each view shows, and which of them sort. */
const COLS = {
  pre: [
    { label: 'Rank', key: 'rank', sort: true },
    { label: 'Protocol', key: 'name', sort: false },
    { label: 'TVL', key: 'tvl', sort: true, num: true },
    { label: '7d', key: 'change', sort: true, num: true },
    { label: 'Age', key: 'age', sort: true, num: true },
    { label: 'Implied value', key: 'implied', sort: true, num: true },
    { label: 'Token', key: 'token', sort: false },
  ],
  live: [
    { label: 'Rank', key: 'rank', sort: true },
    { label: 'Protocol', key: 'name', sort: false },
    { label: 'TVL', key: 'tvl', sort: true, num: true },
    { label: '7d', key: 'change', sort: true, num: true },
    { label: 'Market cap', key: 'mcap', sort: true, num: true },
    { label: 'Token', key: 'token', sort: false },
  ],
};

/** What a column sorts by: the row's figure for that key. */
const SORT_KEY = {
  rank: (row) => row.rank ?? 0,
  tvl: (row) => row.tvl_usd,
  change: (row) => row.change_7d,
  age: (row) => row.age_days,
  implied: (row) => row.implied_value_usd,
  mcap: (row) => row.mcap_usd ?? 0,
};

/** The rows the current view shows, after the filter and the sort. */
function shownRows() {
  const pool = ui.view === 'pre' ? RADAR.rows : RADAR.live;
  const q = ui.query.trim().toLowerCase();
  const kept = pool.filter((r) => {
    if (ui.category !== 'All' && r.category !== ui.category) return false;
    if (q === '') return true;
    const hay = `${r.name} ${r.category || ''} ${r.chains.join(' ')}`.toLowerCase();
    return hay.includes(q);
  });
  const get = SORT_KEY[ui.sortKey];
  kept.sort((a, b) => {
    const va = get(a);
    const vb = get(b);
    if (va === null || va === undefined) return 1;
    if (vb === null || vb === undefined) return -1;
    return (va - vb) * ui.sortDir;
  });
  return kept;
}

/* --------------------------------------------------------------- rendering */

function paintMeta() {
  byId('metaAsOf').textContent = `Snapshot ${RADAR.as_of}`;
  byId('footAsOf').textContent = RADAR.as_of;
  byId('watchCount').textContent = String(RADAR.watchlist_size);
  byId('earlyCount').textContent = String(RADAR.early_size);
  byId('statCovered').textContent = `${RADAR.watchlist_size} / ${RADAR.watchlist_size}`;
  byId('statRows').textContent = String(RADAR.board_size);
  byId('statEarly').textContent = String(RADAR.early_size);
  byId('statLive').textContent = String(RADAR.live_size);
}

function paintCategories() {
  const seen = [...new Set(RADAR.rows.map((r) => r.category).filter(Boolean))].sort();
  const options = seen.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`);
  byId('cat').innerHTML = '<option value="All">All categories</option>' + options.join('');
  byId('cat').value = ui.category;
}

function headMarkup() {
  return COLS[ui.view]
    .map((c) => {
      let caret = '';
      if (c.sort) {
        const mark = ui.sortKey === c.key ? (ui.sortDir === 1 ? '\u25b2' : '\u25bc') : '\u25be';
        caret = `<span class="caret">${mark}</span>`;
      }
      const cls = [c.num ? 'figure' : '', c.sort ? 'can-sort' : ''].filter(Boolean).join(' ');
      const sortAttr = c.sort ? ` data-sort="${c.key}"` : '';
      return `<th class="${cls}"${sortAttr}>${c.label}${caret}</th>`;
    })
    .join('');
}

function changeMarkup(v) {
  if (v === null || v === undefined) return '<td class="figure">\u2014</td>';
  const cls = v > 0 ? 'rise' : v < 0 ? 'fall' : '';
  return `<td class="figure ${cls}">${fmtPct(v)}</td>`;
}

function rowMarkup(r, top) {
  const byline = `${escapeHtml(r.category || 'Uncategorised')} on ${escapeHtml(chainPreview(r.chains))}`;
  const tokenCell =
    ui.view === 'pre'
      ? '<td class="token-state"><span class="glyph">\u25cf</span> no token on record</td>'
      : '<td class="token-state live"><span class="glyph">\u25cf</span> token trades</td>';
  const amount = ui.view === 'pre' ? r.implied_value_usd : r.mcap_usd ?? 0;
  const width = Math.max(2, (amount / top) * 100).toFixed(1);
  const valueCell =
    `<td><span class="value-wrap"><span class="meter"><i style="width:${width}%"></i></span>` +
    `<span class="figure">${fmtMoney(amount)}</span></span></td>`;
  const ageCell = ui.view === 'pre' ? `<td class="figure">${fmtAge(r.age_days)}</td>` : '';
  return (
    `<tr data-slug="${escapeHtml(r.slug)}" tabindex="0">` +
    `<td class="place">${r.rank}</td>` +
    `<td><div class="protocol">${escapeHtml(r.name)}</div><div class="byline">${byline}</div></td>` +
    `<td class="figure">${fmtMoney(r.tvl_usd)}</td>` +
    changeMarkup(r.change_7d) +
    ageCell +
    valueCell +
    tokenCell +
    `</tr>`
  );
}

function paintTable() {
  const rows = shownRows();
  byId('headRow').innerHTML = headMarkup();
  // The bars scale to the strongest row on screen, not the board's strongest:
  // a filtered view still reads at a glance.
  const top =
    rows.length > 0
      ? Math.max(...rows.map((r) => (ui.view === 'pre' ? r.implied_value_usd : r.mcap_usd ?? 0)))
      : 1;
  // The live rows take their rank from where they land by market cap, largest first.
  const ranked = ui.view === 'pre' ? rows : rows.map((r, i) => ({ ...r, rank: i + 1 }));
  byId('rows').innerHTML = ranked.map((r) => rowMarkup(r, top)).join('');
  byId('emptyNote').hidden = rows.length > 0;
  byId('shownCount').textContent = String(rows.length);
  byId('tableCaption').textContent =
    ui.view === 'pre'
      ? 'Pre-token protocols, strongest implied value first. Select a row for its model and farm plan.'
      : 'Live-token protocols, largest market cap first. The market\u2019s own value, not a model.';
  document.querySelectorAll('#rows tr').forEach((tr) => {
    tr.classList.toggle('open-row', tr.dataset.slug === ui.selected);
  });
}

function paintCalibration() {
  const cats = Object.entries(RADAR.calibration.categories).sort((a, b) =>
    a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0,
  );
  byId('calibration').innerHTML = cats
    .map(([name, c]) => {
      const median = c.median === null ? '\u2014' : fmtMult(c.median);
      return (
        `<tr><td>${escapeHtml(name)}</td><td class="figure">${c.comparables}</td>` +
        `<td class="figure">${median}</td>` +
        `<td class="figure">${fmtMult(c.multiple)}</td></tr>`
      );
    })
    .join('');
}

/* ------------------------------------------------------------------ detail */

/** One row of the detail's fact list. */
function factRow(label, value, loud) {
  return `<div><dt>${label}</dt><dd${loud ? ' class="loud"' : ''}>${value}</dd></div>`;
}

function showDetail(slug) {
  const pre = RADAR.rows.find((r) => r.slug === slug);
  const live = !pre && RADAR.live.find((r) => r.slug === slug);
  const row = pre || live;
  if (!row) return;
  ui.selected = slug;

  if (pre) {
    const again = scoreAgain(pre);
    const agree = again.value === pre.implied_value_usd;
    byId('detailRank').textContent = `Rank ${pre.rank} of ${RADAR.board_size}`;
    const multipleLabel =
      `Category multiple (${escapeHtml(pre.category || 'Other')}, ${pre.category_comparables} live comp` +
      `${pre.category_comparables === 1 ? '' : 's'})`;
    const steps = buildFarmPlan(pre)
      .map(
        (s) =>
          `<li>${escapeHtml(s.text)}<span class="price-tag">Cost: ${escapeHtml(s.cost)}. Time: ${escapeHtml(s.time)}.</span></li>`,
      )
      .join('');
    byId('detailBody').innerHTML =
      `<h2>${escapeHtml(pre.name)}</h2>` +
      `<p class="where">${escapeHtml(pre.category || 'Uncategorised')} on ${escapeHtml(pre.chains.join(', '))}</p>` +
      '<h3>Implied value</h3><dl class="figures-list">' +
      factRow('TVL', fmtMoney(pre.tvl_usd)) +
      factRow(multipleLabel, fmtMult(pre.base_multiple)) +
      factRow('Seven-day growth', fmtPct(pre.change_7d)) +
      factRow('Age with no token on record', fmtAge(pre.age_days)) +
      factRow('Growth multiplier', fmtMult(again.growth)) +
      factRow('Maturity multiplier', fmtMult(again.maturity)) +
      factRow('Chain breadth multiplier', fmtMult(again.breadth)) +
      factRow('Implied value', fmtMoney(pre.implied_value_usd), true) +
      '</dl>' +
      `<p class="remark">Model ${escapeHtml(RADAR.model_version)}: the same function scores every protocol. ` +
      `The page recomputes this row as ${fmtMoney(again.value)}, ` +
      (agree
        ? 'the same number board.json carries. '
        : `while board.json carries ${fmtMoney(pre.implied_value_usd)}. `) +
      'This is an estimate, not a price.</p>' +
      '<h3>Farm plan</h3><ol class="plan">' +
      steps +
      '</ol>';
  } else {
    const place = RADAR.live.findIndex((r) => r.slug === slug) + 1;
    byId('detailRank').textContent = `Live token ${place} of ${RADAR.live_size}`;
    byId('detailBody').innerHTML =
      `<h2>${escapeHtml(live.name)}</h2>` +
      `<p class="where">${escapeHtml(live.category || 'Uncategorised')} on ${escapeHtml(live.chains.join(', '))}</p>` +
      '<h3>Market value</h3><dl class="figures-list">' +
      factRow('TVL', fmtMoney(live.tvl_usd)) +
      factRow('Market cap', fmtMoney(live.mcap_usd ?? 0), true) +
      factRow('Seven-day growth', fmtPct(live.change_7d)) +
      '</dl>' +
      '<p class="remark">This protocol already trades, so the board shows the market\u2019s own value, ' +
      'not a model, and sets it aside from the ranking. No farm plan: the token already trades.</p>';
  }

  byId('detail').hidden = false;
  byId('backdrop').hidden = false;
  writeHash(`p=${slug}`);
  paintTable();
}

function hideDetail() {
  ui.selected = null;
  byId('detail').hidden = true;
  byId('backdrop').hidden = true;
  writeHash('');
  paintTable();
}

/* -------------------------------------------------------------------- hash */

/** Put a fragment in the address bar without reloading, or clear it. */
function writeHash(fragment) {
  try {
    history.replaceState(null, '', fragment ? `#${fragment}` : location.pathname + location.search);
  } catch {
    /* A file URL in some browsers refuses replaceState; the page works without it. */
  }
}

/** Open what the address bar names: a category filter, a protocol, or nothing. */
function applyHash() {
  const raw = location.hash.replace(/^#/, '');
  const parts = new URLSearchParams(raw);
  const category = parts.get('category');
  if (category && [...new Set(RADAR.rows.map((r) => r.category))].includes(category)) {
    ui.category = category;
    byId('cat').value = category;
  }
  const slug = parts.get('p');
  if (slug) showDetail(slug);
  else paintTable();
}

/* ------------------------------------------------------------------- events */

/** Switch the board between the pre-token ranking and the live-token set. */
function switchView(view) {
  if (ui.view === view) return;
  ui.view = view;
  ui.sortKey = view === 'pre' ? 'rank' : 'mcap';
  ui.sortDir = view === 'pre' ? 1 : -1;
  byId('viewPre').setAttribute('aria-pressed', String(view === 'pre'));
  byId('viewLive').setAttribute('aria-pressed', String(view === 'live'));
  hideDetail();
  paintTable();
}

function boot() {
  if (!RADAR || !Array.isArray(RADAR.rows)) {
    byId('tableCaption').textContent = 'The dashboard data did not load.';
    return;
  }
  paintMeta();
  paintCategories();
  paintCalibration();
  paintTable();

  byId('q').addEventListener('input', (e) => {
    ui.query = e.target.value;
    paintTable();
  });
  byId('cat').addEventListener('change', (e) => {
    ui.category = e.target.value;
    paintTable();
  });
  byId('viewPre').addEventListener('click', () => switchView('pre'));
  byId('viewLive').addEventListener('click', () => switchView('live'));
  byId('headRow').addEventListener('click', (e) => {
    const th = e.target.closest('th[data-sort]');
    if (!th) return;
    const key = th.dataset.sort;
    if (ui.sortKey === key) ui.sortDir = -ui.sortDir;
    else {
      ui.sortKey = key;
      ui.sortDir = key === 'rank' ? 1 : -1;
    }
    paintTable();
  });
  byId('rows').addEventListener('click', (e) => {
    const hit = e.target.closest('tr[data-slug]');
    if (hit) showDetail(hit.dataset.slug);
  });
  byId('rows').addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    const rowEl = e.target.closest('tr[data-slug]');
    if (rowEl) showDetail(rowEl.dataset.slug);
  });
  byId('detailClose').addEventListener('click', hideDetail);
  byId('backdrop').addEventListener('click', hideDetail);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !byId('detail').hidden) hideDetail();
  });

  applyHash();
}

boot();
