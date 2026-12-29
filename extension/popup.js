'use strict';

const $ = (id) => document.getElementById(id);
let tab = null;
let activeTab = null;
let blocked = false;
let suspended = false;
let status = null;
let injected = false;
let menuLoaded = false;
let updateInfo = null;
let version = '3.49.0';
let weekView = 'week';
let compactView = false;
const APPEAL_TEXT = [
  'Hello Microsoft Rewards Support,',
  '',
  'My Microsoft Rewards account was suspended on or around [DATE]. The account had about [POINTS] points and a streak of [DAYS] days.',
  '',
  'I want to be honest with you: I used a browser script that did Bing searches and some Rewards tasks for me. I understand now that this breaks the Microsoft Rewards rules, which say not to use programs, bots or macros to search. I have turned the script off and removed it. I will not use it again.',
  '',
  'Please review my account by hand. I am sorry for the trouble, and I would like to earn points the normal way again. I can give you any more information you need.',
  '',
  'Thank you for your time,',
  '[YOUR NAME]',
  '[THE EMAIL OF THE ACCOUNT]'
].join('\n');
const APPEAL_STEPS = [
  'Open the support page and sign in with the suspended account.',
  'Pick the Rewards account topic (Account suspended).',
  'Paste the text below, fill the date, points and streak, then send.',
  'Keep the confirmation number. Support answers by email in a few days.'
];
const STREAK_RESTORE_STEPS = [
  'Open the Rewards support page and sign in.',
  'Pick Earning points, then Broken Streak.',
  'Describe the missed day and send the form.'
];
const FALLBACK_WHATS_NEW = [
  { v: '3.49.0', text: 'repo agent: header fix, cooldown, context rates, explore' },
  { v: '3.48.0', text: 'repo agent: observe, decide, act, learn' },
  { v: '3.47.0', text: 'goal milestones, copy sources, small fixes' }
];
let badgeKey = '';
function pushBadge() {
  const st = status;
  if (!st || st.today == null || !tab || !injected) return;
  const b = { today: st.today, dailySetDone: st.dailySetDone, dailySetMax: st.dailySetMax, streak: st.streak, autoPaused: !!st.autoPaused, planLeft: st.plan && typeof st.plan.left === 'number' ? st.plan.left : null };
  const key = [b.today, b.dailySetDone, b.dailySetMax, b.streak, b.autoPaused ? 1 : 0, b.planLeft].join('|');
  if (key === badgeKey) return;
  badgeKey = key;
  bg({ t: 'ra-badge', status: b });
}
function agoText(at) {
  const t = Number(at) || 0;
  if (!t) return '';
  const s = Math.max(0, Math.round((Date.now() - t) / 1000));
  if (s < 60) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return m + ' min ago';
  const h = Math.round(m / 60);
  if (h < 24) return h + ' h ago';
  const d = Math.round(h / 24);
  return d + (d === 1 ? ' day ago' : ' days ago');
}

function fmt(n) {
  if (n == null || !Number.isFinite(Number(n))) return '–';
  return Number(n).toLocaleString('en-US');
}
function savedMinText(sec) {
  const s = Math.max(0, Number(sec) || 0);
  if (s < 60) return s + ' s';
  const m = Math.round(s / 60);
  if (m >= 60) {
    const h = Math.floor(m / 60);
    const r = m % 60;
    return h + ' h' + (r ? ' ' + r + ' min' : '');
  }
  return m + ' min';
}
let weekCopyFlashUntil = 0;
let weekCopyFlashText = '';
function savedTimeText(sec) {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  if (s <= 0) return '';
  if (s < 60) return '~' + s + 's';
  const m = Math.round(s / 60);
  if (m < 60) return '~' + m + ' min';
  const h = Math.floor(m / 60);
  const r = m % 60;
  return '~' + h + ' h' + (r ? ' ' + r + ' min' : '');
}
function worthText(points, rate) {
  if (points == null || !rate || !(rate.perDollar > 0)) return '';
  const v = Number(points) / rate.perDollar;
  if (!Number.isFinite(v) || v < 0) return '';
  const sym = rate.symbol || '$';
  return '≈ ' + sym + (/[A-Za-z]$/.test(sym) ? ' ' : '') + v.toFixed(2);
}
function recapText(rec, days, money, view) {
  if (!rec) return '';
  const year = view === 'year';
  const month = view === 'month';
  const lines = [(year ? 'Yearly report' : month ? 'Monthly report' : 'Weekly report') + (rec.range ? ' · ' + rec.range : '')];
  const log = days && typeof days === 'object' ? days : {};
  const list = year ? (rec.yearMonths || []) : (month ? (rec.monthDays || []) : (rec.days7 || []));
  const rowOf = function (d) {
    if (!year) return log[d.key] || null;
    let actions = 0;
    let savedSec = 0;
    let any = false;
    Object.keys(log).forEach(function (k) {
      if (String(k).slice(0, 7) !== d.key) return;
      const row = log[k] || {};
      any = true;
      actions += Math.max(0, Number(row.actions) || 0);
      savedSec += Math.max(0, Number(row.savedSec) || 0);
    });
    return any ? { actions: actions, savedSec: savedSec } : null;
  };
  let actions = 0;
  let savedSec = 0;
  list.forEach(function (d) {
    const row = rowOf(d);
    if (!row) return;
    actions += Math.max(0, Number(row.actions) || 0);
    savedSec += Math.max(0, Number(row.savedSec) || 0);
  });
  const pts = year ? rec.thisYear : (month ? rec.thisMonth : rec.thisWeek);
  const bits = ['+' + fmt(pts) + ' pts'];
  if (rec.avg > 0) bits.push('avg ' + fmt(rec.avg) + '/day');
  if (actions > 0) bits.push(actions + (actions === 1 ? ' task done' : ' tasks done'));
  if (actions > 0 && savedSec > 0) bits.push(savedTimeText(savedSec) + ' saved');
  const m = money ? (year ? { text: worthText(pts, money.rate) } : (month ? money.month : money.week)) : null;
  if (m && m.text) bits.push(m.text);
  lines.push(bits.join(' · '));
  if (rec.goal) lines.push('goal: ' + rec.goal.title + ' · ' + rec.goal.pctText + ' · ' + rec.goal.line);
  const rows = [];
  list.forEach(function (d) {
    if (!d.recorded && !(d.earned > 0)) return;
    const row = rowOf(d);
    const parts = ['+' + fmt(d.earned) + ' pts'];
    if (row && Number(row.actions) > 0) parts.push(Number(row.actions) + (Number(row.actions) === 1 ? ' task' : ' tasks'));
    rows.push(d.label + ' · ' + parts.join(' · '));
  });
  if (rows.length) { lines.push(''); lines.push.apply(lines, rows); }
  return lines.join('\n');
}
function sourcesCopyText(so) {
  if (!so || !so.on) return '';
  const top = Array.isArray(so.top) && so.top.length ? so.top : (Array.isArray(so.list) ? so.list.slice(0, 4) : []);
  if (!top.length) return '';
  const lines = ['Points by source · this week +' + fmt(so.week) + ' pts'];
  top.forEach(function (r) {
    const share = r.share != null ? Number(r.share) || 0 : (so.week > 0 ? Math.round((Number(r.week) || 0) / so.week * 100) : 0);
    lines.push(r.label + ' +' + fmt(r.week) + ' pts (' + share + '%) · today +' + fmt(r.today) + ' · this month +' + fmt(r.month));
  });
  lines.push('today +' + fmt(so.today) + ' pts · this month +' + fmt(so.month) + ' pts');
  return lines.join('\n');
}
function isBingUrl(u) {
  try { return /(^|\.)bing\.com$/i.test(new URL(u).hostname); } catch (e) { return false; }
}
function isBlockedUrl(u) {
  try { return /^(rewards\.bing\.com|rewards\.microsoft\.com)$/i.test(new URL(u).hostname); } catch (e) { return false; }
}
function send(tabId, msg) {
  return new Promise(function (resolve) {
    try {
      chrome.tabs.sendMessage(tabId, msg, function (res) {
        if (chrome.runtime.lastError) { resolve(null); return; }
        resolve(res || null);
      });
    } catch (e) { resolve(null); }
  });
}
function bg(msg) {
  return new Promise(function (resolve) {
    try {
      chrome.runtime.sendMessage(msg, function (res) {
        if (chrome.runtime.lastError) { resolve(null); return; }
        resolve(res || null);
      });
    } catch (e) { resolve(null); }
  });
}
function storageGet(keys) {
  return new Promise(function (resolve) {
    try { chrome.storage.local.get(keys, function (all) { resolve(all || {}); }); } catch (e) { resolve({}); }
  });
}

async function findTab() {
  const active = await chrome.tabs.query({ active: true, currentWindow: true });
  if (active && active[0] && isBingUrl(active[0].url || '')) return active[0];
  const all = await chrome.tabs.query({ url: ['https://www.bing.com/*', 'https://*.bing.com/*'] });
  if (all && all.length) return all[0];
  return null;
}

function paint() {
  const st = status;
  let state = 'idle';
  if (suspended) state = 'suspended';
  else if (blocked) state = 'blocked';
  else if (!tab) state = 'off';
  else if (!injected) state = 'idle';
  else if (st && (st.paused || st.autoPaused)) state = 'paused';
  else if (st && st.running) state = 'running';
  else if (st && st.dailyOnly) state = 'daily';
  const quiet = !!(state === 'running' && st && st.quiet && st.quiet.active);
  const weekend = !!(state === 'running' && st && st.weekend && st.weekend.active);
  const targetHit = !!(st && st.target && st.target.on && st.target.hit);
  const snooze = !!(state === 'paused' && st && st.autoPaused && st.pausedKind === 'snooze');
  const snoozeMin = st && st.snoozeMin != null ? Number(st.snoozeMin) || 60 : 60;
  const snoozeTxt = snoozeMin >= 60 ? 'paused ' + Math.round(snoozeMin / 60) + 'h' : 'paused ' + snoozeMin + 'm';
  const weekHit = !!(st && st.weekTarget && st.weekTarget.on && st.weekTarget.hit);
  $('wrap').setAttribute('data-state', state);
  $('wrap').classList.toggle('compact', compactView);
  $('mini').setAttribute('aria-pressed', compactView ? 'true' : 'false');
  $('mini').title = compactView ? 'Full view' : 'Compact view';
  const pill = $('pill');
  const pillState = (suspended || blocked || !tab || !injected) ? state : weekend ? 'weekend' : targetHit ? 'target' : weekHit ? 'week' : quiet ? 'quiet' : snooze ? 'snooze' : state;
  pill.setAttribute('data-state', pillState);
  pill.textContent = suspended ? 'suspended' : blocked ? 'blocked' : !tab ? 'no bing tab' : !injected ? 'not loaded' : weekend ? 'weekend off' : targetHit ? 'target reached' : weekHit ? 'weekly target' : quiet ? 'quiet hours' : snooze ? snoozeTxt : state === 'running' ? 'running' : state === 'daily' ? 'daily tasks' : state === 'paused' ? 'paused' : 'idle';
  const mode = $('mode');
  mode.hidden = !(st && st.edge && !blocked && !suspended);
  const tierEl = $('tier');
  if (tierEl) {
    const ti = st && st.tier && st.tier.on ? st.tier : null;
    const tn = st && st.tierNext && st.tierNext.on ? st.tierNext : null;
    const tp = st && st.tierPerks && st.tierPerks.on ? st.tierPerks : null;
    const ts = st && st.stamps && st.stamps.on ? st.stamps : null;
    tierEl.hidden = !ti;
    tierEl.textContent = ti ? ti.name : '';
    if (ti) tierEl.title = (ti.line || '') + (tn ? ' · ' + tn.line : '') + (tp ? ' · ' + tp.line : '') + (ts ? ' · ' + ts.line : '');
  }
  const tierBar = $('tierBar');
  if (tierBar) {
    const tb = st && st.tierNext && st.tierNext.on ? st.tierNext : null;
    tierBar.hidden = !tb;
    if (tb) $('tierBarFill').style.width = Math.max(0, Math.min(100, Math.round(Number(tb.pct) || 0))) + '%';
  }
  $('susp').hidden = !suspended;
  $('appeal').hidden = !suspended;
  $('suspBack').hidden = !suspended;

  const ready = !!(tab && injected);
  const ob = $('onboard');
  if (ob) {
    ob.hidden = suspended || ready;
    $('onboardSub').textContent = ready ? 'ready' : (blocked ? 'Edge blocks rewards.bing.com' : '1 click to go');
    $('ob2').className = 'onboard-step' + (ready ? ' done' : ' now');
    $('ob2Text').textContent = blocked ? 'Edge blocks rewards.bing.com — open bing.com instead' : 'Open bing.com (the Rewards dashboard runs there)';
    $('ob3').className = 'onboard-step' + (ready ? ' done' : '');
  }

  $('today').textContent = st && st.today != null ? fmt(st.today) : '–';
  $('left').textContent = st && st.leftPoints != null ? fmt(st.leftPoints) + ' pts' : (st && st.left != null ? st.left + ' left' : '–');
  $('left').setAttribute('data-good', st && Number(st.leftPoints) === 0 ? 'true' : 'false');
  $('dset').textContent = st && st.dailySetDone != null && st.dailySetMax != null ? st.dailySetDone + '/' + st.dailySetMax : '–';
  $('dset').setAttribute('data-good', st && st.dailySetDone != null && st.dailySetMax != null && Number(st.dailySetDone) >= Number(st.dailySetMax) ? 'true' : 'false');
  $('claim').textContent = st && st.claimable != null ? fmt(st.claimable) + ' pts' : '–';
  $('claim').setAttribute('data-good', st && Number(st.claimable) > 0 ? 'true' : 'false');
  const ydeltaEl = $('ydelta');
  if (ydeltaEl) {
    const ydays = st && st.forecast && Array.isArray(st.forecast.days) ? st.forecast.days.filter(function (d) { return d.recorded; }) : [];
    let ydelta = '–';
    let yUp = false;
    if (ydays.length >= 2) {
      const yLast = Number(ydays[ydays.length - 1].earned) || 0;
      const yPrev = Number(ydays[ydays.length - 2].earned) || 0;
      const yDiff = yLast - yPrev;
      ydelta = (yDiff > 0 ? '+' : '') + yDiff + ' pts';
      yUp = yDiff > 0;
    }
    ydeltaEl.textContent = ydelta;
    ydeltaEl.setAttribute('data-good', yUp ? 'true' : 'false');
  }

  const todayN = st && st.today != null ? Number(st.today) : null;
  const leftN = st && st.leftPoints != null ? Number(st.leftPoints) : null;
  const totalN = todayN != null && leftN != null ? todayN + leftN : 0;
  const targetN = st && st.target && st.target.on ? Number(st.target.points) || 0 : 0;
  const railTotal = targetN > 0 ? targetN : totalN;
  const rail = $('rail');
  const railFill = $('railFill');
  if (rail && railFill) {
    const showRail = railTotal > 0 && todayN != null;
    rail.hidden = !showRail;
    rail.classList.toggle('hit', targetN > 0 && todayN != null && todayN >= targetN);
    if (showRail) {
      const totalN = railTotal;
      const pct = Math.max(0, Math.min(100, Math.round(todayN / totalN * 100)));
      railFill.style.width = pct + '%';
      rail.title = 'today ' + fmt(todayN) + ' of ' + fmt(totalN) + ' pts';
      if (targetN > 0) rail.title += ' · daily target';
      rail.setAttribute('aria-label', rail.title);
    }
  }
  const slEl = $('setline');
  if (slEl) {
    const bits = [];
    if (st && st.target && st.target.on) bits.push('target ' + fmt(st.target.points) + ' pts');
    if (st && st.weekend && st.weekend.on) bits.push('weekend off');
    if (st && st.quiet && st.quiet.on) bits.push('quiet ' + String(st.quiet.from).padStart(2, '0') + '–' + String(st.quiet.to).padStart(2, '0'));
    if (st && st.quick) bits.push('quick tasks only');
    slEl.hidden = bits.length === 0;
    slEl.textContent = bits.length ? bits.join(' · ') : '';
  }
  const rtEl = $('rateline');
  if (rtEl) {
    const bits = [];
    const rt = st && st.rate ? st.rate : null;
    if (rt && Number(rt.perMin) > 0) bits.push(Number(rt.perMin).toFixed(1) + ' pts/min · ' + fmt(rt.pts) + ' pts in ' + rt.min + ' min');
    const nowD = new Date();
    const todayKey = nowD.getFullYear() + '-' + String(nowD.getMonth() + 1).padStart(2, '0') + '-' + String(nowD.getDate()).padStart(2, '0');
    const wdRow = st && st.weekDays ? st.weekDays[todayKey] : null;
    const savedSec = wdRow ? Math.max(0, Number(wdRow.savedSec) || 0) : 0;
    if (savedSec >= 5) bits.push(savedMinText(savedSec) + ' saved today');
    if (st && st.eta && Number(st.eta.min) > 0) bits.push('~' + Number(st.eta.min) + ' min to target');
    rtEl.hidden = bits.length === 0;
    rtEl.textContent = bits.join(' · ');
    rtEl.setAttribute('data-good', st && st.target && st.target.on && st.target.hit ? 'true' : 'false');
    rtEl.title = 'Points per minute today, the time saved today and the minutes to the daily target at this pace';
  }
  const flEl = $('flatline');
  if (flEl) {
    const flatN = st && st.flat != null ? Number(st.flat) || 0 : 0;
    const showFlat = flatN >= 3;
    flEl.hidden = !showFlat;
    flEl.textContent = showFlat ? 'points flat ' + flatN + ' days — check your account' : '';
  }
  const skEl = $('streakline');
  if (skEl) {
    const sk = st && st.streakAlert ? st.streakAlert : null;
    const showSk = !!(sk && sk.on && !(st && st.guard));
    skEl.hidden = !showSk;
    skEl.setAttribute('data-level', showSk ? sk.level : '');
    skEl.textContent = showSk ? sk.text : '';
  }
  const rsEl = $('restore');
  if (rsEl) {
    const rs = st && st.streakRestore ? st.streakRestore : null;
    const showRs = !!(rs && rs.on && !suspended);
    rsEl.hidden = !showRs;
    if (showRs) $('restoreLine').textContent = rs.line || '';
  }
  const cdEl = $('copyday');
  if (cdEl) cdEl.hidden = !(st && st.today != null);
  const mmEl = $('monthmini');
  if (mmEl) {
    const mo2 = st && st.month ? st.month : null;
    let mm = '';
    if (mo2 && mo2.thisMonth != null) {
      mm = 'this month ' + fmt(mo2.thisMonth) + ' pts';
      if (st.goal && st.goal.need) mm += ' · ' + Math.round(Number(st.goal.percent) || 0) + '% of ' + fmt(st.goal.need) + ' pts goal';
    }
    mmEl.hidden = !mm;
    mmEl.textContent = mm;
    mmEl.setAttribute('data-good', st && st.goal && st.goal.reached ? 'true' : 'false');
  }
  const planEl = $('plan');
  if (planEl) {
    const p = st && st.plan ? st.plan : null;
    const pDone = !!(p && p.ready && p.left === 0);
    const ptxt = pDone ? '✓ all done today' : (p && p.text ? String(p.text) : '');
    planEl.hidden = !ptxt;
    planEl.textContent = ptxt;
    planEl.setAttribute('data-done', pDone ? 'true' : 'false');
  }
  const bdEl = $('badges');
  if (bdEl) {
    const chips = [];
    if (st) {
      if (st.tier && st.tier.name) chips.push(st.tier.name + (st.tierNext && st.tierNext.on ? ' ' + Math.round(Number(st.tierNext.pct) || 0) + '%' : ''));
      if (st.points != null && Number(st.points) >= 10000) chips.push('10k pts');
      else if (st.points != null && Number(st.points) >= 1000) chips.push('1k pts');
      if (st.streak != null && Number(st.streak) >= 100) chips.push('100 days');
      else if (st.streak != null && Number(st.streak) >= 30) chips.push('30 days');
      else if (st.streak != null && Number(st.streak) >= 7) chips.push('7 days');
    }
    bdEl.textContent = '';
    chips.slice(0, 3).forEach(function (t) {
      const sp = document.createElement('span');
      sp.className = 'badge';
      sp.textContent = t;
      bdEl.appendChild(sp);
    });
    bdEl.hidden = chips.length === 0;
  }
  const meta = $('meta');
  if (meta) {
    const parts = [];
    if (st && st.streak != null) parts.push('streak ' + fmt(st.streak) + (Number(st.streak) === 1 ? ' day' : ' days'));
    if (st && st.streakBest && Number(st.streakBest.best) > Number(st.streak)) parts.push('best ' + fmt(st.streakBest.best));
    if (st && st.points != null) parts.push(fmt(st.points) + ' pts');
    meta.hidden = parts.length === 0;
    meta.textContent = parts.join(' · ');
  }

  const wu = st && st.warmup ? st.warmup : null;
  const wuBox = $('warmup');
  if (wuBox) {
    wuBox.hidden = !wu;
    if (wu) {
      $('warmupDay').textContent = 'day ' + wu.day + ' of ' + wu.days;
      $('warmupLine').textContent = wu.maxSearches + ' searches today · gaps ' + Math.round(wu.gapMin / 60000) + '–' + Math.round(wu.gapMax / 60000) + ' min · ' + wu.label;
      const done = st && st.daySearches != null ? Number(st.daySearches) : 0;
      const pct = Math.max(0, Math.min(100, Math.round(done / Math.max(1, wu.maxSearches) * 100)));
      $('warmupFill').style.width = pct + '%';
      $('warmupRail').title = 'today ' + fmt(done) + ' of ' + wu.maxSearches + ' searches';
      const days = $('warmupDays');
      days.textContent = '';
      for (let d = 1; d <= wu.days; d += 1) {
        const pip = document.createElement('span');
        pip.className = 'warmup-pip' + (d === wu.day ? ' on' : d < wu.day ? ' done' : '');
        pip.textContent = 'day ' + d;
        days.appendChild(pip);
      }
    }
  }
  const hl = st && st.health ? st.health : null;
  const hlBox = $('health');
  if (hlBox) {
    hlBox.hidden = !hl;
    if (hl) {
      $('healthScore').textContent = String(hl.score);
      $('healthLevel').textContent = hl.level;
      $('healthLevel').setAttribute('data-level', hl.level);
      hlBox.setAttribute('data-level', hl.level);
      $('healthFill').style.width = hl.score + '%';
      const parts = $('healthParts');
      parts.textContent = '';
      ['gaps', 'fails', 'speed', 'hours'].forEach(function (k) {
        const v = hl.parts && hl.parts[k] != null ? Number(hl.parts[k]) : 0;
        const row = document.createElement('span');
        row.className = 'health-part';
        row.setAttribute('data-part', k);
        if (v < 18) row.setAttribute('data-low', 'true');
        const kk = document.createElement('span');
        kk.className = 'health-part-k';
        kk.textContent = k;
        const bar = document.createElement('span');
        bar.className = 'health-part-bar';
        const fill = document.createElement('i');
        fill.className = 'health-part-fill';
        fill.style.width = Math.round(v / 25 * 100) + '%';
        bar.appendChild(fill);
        const val = document.createElement('b');
        val.className = 'health-part-val';
        val.textContent = String(v);
        row.appendChild(kk);
        row.appendChild(bar);
        row.appendChild(val);
        parts.appendChild(row);
      });
      const warn = $('healthWarn');
      warn.textContent = hl.warn || '';
      warn.hidden = !hl.warn;
    }
  }

  const g = st && st.guard ? st.guard : null;
  const riskBox = $('risk');
  if (riskBox) {
    riskBox.hidden = !g;
    if (g) {
      riskBox.setAttribute('data-level', g.level);
      $('riskTitle').textContent = g.title;
      $('riskTime').textContent = g.time;
      $('riskSub').textContent = g.sub;
      const bits = [];
      if (g.cards) bits.push(g.cards);
      if (g.prot) bits.push(g.prot);
      $('riskNote').hidden = bits.length === 0;
      $('riskNote').textContent = bits.join(' · ');
    }
  }
  const fc = st && st.forecast ? st.forecast : null;
  const fcBox = $('forecast');
  if (fcBox) {
    fcBox.hidden = !fc;
    if (fc) {
      $('forecastAvg').textContent = fc.avg > 0 ? '+' + fmt(fc.avg) + ' pts/day' : 'no pace yet';
      const bars = $('forecastBars');
      bars.textContent = '';
      const max = (fc.days || []).reduce(function (m, d) { return Math.max(m, d.earned); }, 0) || 1;
      (fc.days || []).forEach(function (d) {
        const bar = document.createElement('span');
        bar.className = 'forecast-bar' + (d.today ? ' now' : '') + (d.earned > 0 ? ' hit' : '');
        bar.title = d.label + ': ' + (d.recorded ? '+' + fmt(d.earned) + ' pts' : 'no data');
        if (d.recorded) {
          const fill = document.createElement('i');
          fill.style.height = Math.max(8, Math.round(d.earned / max * 100)) + '%';
          bar.appendChild(fill);
        }
        bars.appendChild(bar);
      });
      $('forecastLine').textContent = fc.text;
      const prEl = $('forecastProj');
      if (prEl) {
        const pr = st && st.projection ? st.projection : null;
        prEl.hidden = !(pr && pr.on);
        prEl.textContent = pr && pr.on ? pr.line : '';
      }
      const trendLine = $('trendLine');
      if (trendLine) {
        const rec = (fc.days || []).filter(function (d) { return d.recorded; });
        const vals = rec.map(function (d) { return Number(d.earned) || 0; });
        let pts = '';
        if (vals.length >= 2) {
          const n = vals.length;
          const win = Math.min(7, n);
          const maxV = Math.max.apply(null, vals) || 1;
          for (let i = 0; i < n; i += 1) {
            let sum = 0;
            let c = 0;
            for (let k = Math.max(0, i - win + 1); k <= i; k += 1) { sum += vals[k]; c += 1; }
            const avg = sum / Math.max(1, c);
            const x = (i / (n - 1)) * 100;
            const y = 29 - Math.max(0, Math.min(1, avg / maxV)) * 27;
            pts += (pts ? ' ' : '') + x.toFixed(1) + ',' + y.toFixed(1);
          }
        }
        trendLine.setAttribute('points', pts);
      }
    }
  }
  const gl = st && st.goal ? st.goal : null;
  const glBox = $('goal');
  if (glBox) {
    glBox.hidden = !gl;
    if (gl) {
      $('goalTitle').textContent = gl.title;
      $('goalPct').textContent = gl.reached ? 'ready' : Math.round(gl.percent) + '%';
      $('goalFill').style.width = Math.max(0, Math.min(100, Math.round(gl.percent))) + '%';
      $('goalLine').textContent = gl.reached ? 'goal reached · ' + fmt(gl.need) + ' pts' : fmt(gl.missing) + ' pts to go' + (gl.moneyText ? ' ' + gl.moneyText : '') + ' · ' + fmt(gl.need) + ' pts' + (gl.forecast ? ' · ' + gl.forecast : '');
    }
  }
  const wk = st && st.week ? st.week : null;
  const mo = st && st.month ? st.month : null;
  const yr = st && st.year ? st.year : null;
  const wkBox = $('week');
  if (wkBox) {
    const yearView = weekView === 'year' && !!yr;
    const monthView = weekView === 'month' && !!mo;
    const rec = yearView ? yr : (monthView ? mo : wk);
    wkBox.hidden = !rec;
    if (rec) {
      const best = yearView ? rec.bestMonth : rec.best;
      $('weekTitle').textContent = yearView ? 'Yearly report' : (monthView ? 'Monthly report' : 'Weekly report');
      $('weekRange').textContent = rec.range || '';
      $('weekDelta').textContent = rec.deltaText || '';
      $('weekDelta').setAttribute('data-kind', rec.deltaKind || 'same');
      $('weekThisLabel').textContent = yearView ? 'this year' : (monthView ? 'this month' : 'this week');
      $('weekPrevLabel').textContent = yearView ? 'last year' : (monthView ? 'last month' : 'last week');
      $('weekThis').textContent = '+' + fmt(yearView ? rec.thisYear : (monthView ? rec.thisMonth : rec.thisWeek)) + ' pts';
      $('weekPrev').textContent = '+' + fmt(yearView ? rec.lastYear : (monthView ? rec.lastMonth : rec.lastWeek)) + ' pts';
      $('weekBest').textContent = best ? fmt(best.earned) + ' pts' : '–';
      $('weekBestLabel').textContent = best ? 'best · ' + best.label : (yearView ? 'best month' : 'best day');
      $('weekStreak').textContent = rec.streakDays != null ? rec.streakDays + (rec.streakDays === 1 ? ' day' : ' days') : '–';
      $('weekStreak').setAttribute('data-risk', rec.atRisk ? 'true' : 'false');
      const wg = rec.goal;
      const wgBox = $('weekGoal');
      if (wgBox) {
        if (wg) {
          wgBox.setAttribute('data-kind', wg.reached ? 'reached' : (wg.reachedWithCoupon ? 'coupon' : 'open'));
          $('weekGoalTitle').textContent = wg.title;
          $('weekGoalPct').textContent = wg.pctText;
          $('weekGoalFill').style.width = Math.max(0, Math.min(100, Math.round(wg.percent))) + '%';
          $('weekGoalLine').textContent = wg.line;
          $('weekGoalBtn').textContent = 'change goal';
        } else {
          wgBox.setAttribute('data-kind', 'none');
          $('weekGoalTitle').textContent = 'no goal yet';
          $('weekGoalPct').textContent = '';
          $('weekGoalFill').style.width = '0%';
          $('weekGoalLine').textContent = 'pick a reward to track it here';
          $('weekGoalBtn').textContent = 'set goal';
        }
        $('weekGoalBtn').hidden = !(tab && injected);
      }
      const wtBox = $('weekTarget');
      if (wtBox) {
        const wt = st && st.weekTarget && st.weekTarget.on && !yearView && !monthView ? st.weekTarget : null;
        wtBox.hidden = !wt;
        if (wt) {
          const t = Math.max(0, Number(wt.points) || 0);
          const pts = wt.weekPoints == null ? 0 : Math.max(0, Math.round(Number(wt.weekPoints) || 0));
          const hit = !!wt.hit;
          const left = Math.max(0, t - pts);
          const pct = t > 0 ? Math.round(pts / t * 100) : 0;
          wtBox.setAttribute('data-hit', hit ? 'true' : 'false');
          $('weekTargetPct').textContent = pct + '%';
          $('weekTargetFill').style.width = Math.max(0, Math.min(100, pct)) + '%';
          $('weekTargetLine').textContent = fmt(pts) + ' of ' + fmt(t) + ' pts · ' + (hit ? 'hit' : fmt(left) + ' to go');
        }
      }
      const wbars = $('weekBars');
      if (wbars) {
        wbars.textContent = '';
        const list = Array.isArray(rec.days7) ? rec.days7 : [];
        const maxE = list.reduce(function (m, d) { return Math.max(m, Number(d.earned) || 0); }, 0) || 1;
        wbars.hidden = list.length === 0;
        list.forEach(function (d) {
          const bar = document.createElement('span');
          bar.className = 'week-bar' + (d.today ? ' now' : '') + (d.recorded ? ' rec' : '');
          bar.title = d.label + ': ' + (d.recorded ? '+' + fmt(d.earned) + ' pts' : 'no data');
          const fill = document.createElement('i');
          fill.style.height = d.recorded || Number(d.earned) > 0 ? Math.max(10, Math.round((Number(d.earned) || 0) / maxE * 100)) + '%' : '0%';
          bar.appendChild(fill);
          wbars.appendChild(bar);
        });
      }
      const vBtn = $('weekView');
      if (vBtn) {
        vBtn.textContent = yearView ? '‹ week' : (monthView ? 'year ›' : 'month ›');
        vBtn.title = yearView ? 'Show the weekly report' : (monthView ? 'Show the yearly report' : 'Show the monthly report');
        vBtn.setAttribute('aria-label', yearView ? 'Show the weekly report' : (monthView ? 'Show the yearly report' : 'Show the monthly report'));
      }
      const cBtn = $('weekCopy');
      if (cBtn) {
        const flashOn = Date.now() < weekCopyFlashUntil;
        cBtn.textContent = flashOn ? weekCopyFlashText : (yearView ? 'copy year' : (monthView ? 'copy month' : 'copy week'));
        cBtn.title = yearView ? 'Copy the yearly report' : (monthView ? 'Copy the monthly report' : 'Copy the weekly report');
        cBtn.setAttribute('aria-label', yearView ? 'Copy the yearly report' : (monthView ? 'Copy the monthly report' : 'Copy the weekly report'));
        cBtn.setAttribute('data-copied', flashOn ? (weekCopyFlashText === 'copied' ? 'yes' : 'no') : '');
        const say = $('weekSay');
        if (say) say.textContent = flashOn ? (weekCopyFlashText === 'copied' ? 'Report copied' : 'Copy failed') : '';
      }
    }
  }
  const mn = st && st.money ? st.money : null;
  const mnBox = $('money');
  if (mnBox) {
    mnBox.hidden = !mn;
    if (mn) {
      $('moneyRate').textContent = mn.rate ? mn.rate.text : '';
      $('moneyMonth').textContent = mn.month ? mn.month.text : '–';
      $('moneyWeek').textContent = mn.week ? mn.week.text : '–';
      $('moneyTotal').textContent = mn.total ? mn.total.text : '–';
    }
  }

  const sr = st && st.sources ? st.sources : null;
  const srBox = $('sources');
  if (srBox) {
    const showSr = !!(sr && sr.on && sr.top && sr.top.length);
    srBox.hidden = !showSr;
    if (showSr) {
      $('sourcesSum').textContent = 'this week +' + fmt(sr.week) + ' pts';
      const list = $('sourcesList');
      list.textContent = '';
      const max = sr.top.reduce(function (m, r) { return Math.max(m, r.week); }, 0) || 1;
      sr.top.forEach(function (r) {
        const row = document.createElement('div');
        row.className = 'sources-row';
        row.setAttribute('role', 'listitem');
        const label = document.createElement('span');
        label.className = 'sources-label';
        label.textContent = r.label;
        const bar = document.createElement('span');
        bar.className = 'sources-bar';
        const fill = document.createElement('i');
        fill.style.width = Math.max(6, Math.round(r.week / max * 100)) + '%';
        bar.appendChild(fill);
        const pts = document.createElement('b');
        pts.className = 'sources-pts';
        pts.textContent = '+' + fmt(r.week);
        row.title = r.label + ': today +' + fmt(r.today) + ' · this week +' + fmt(r.week) + ' (' + (Number(r.share) || 0) + '%) · this month +' + fmt(r.month);
        row.appendChild(label);
        row.appendChild(bar);
        row.appendChild(pts);
        list.appendChild(row);
      });
      $('sourcesFoot').textContent = 'today +' + fmt(sr.today) + ' pts · this month +' + fmt(sr.month) + ' pts';
    }
  }

  const line = $('status');
  let text = '';
  let tone = '';
  if (suspended) { text = 'Account suspended — automation stopped'; tone = 'bad'; }
  else if (blocked) { text = 'Edge blocks this page. Open bing.com to run the tasks.'; tone = 'bad'; }
  else if (!tab) text = 'Open bing.com to start. The panel shows on Bing.';
  else if (!injected) text = 'Reload this page to start.';
  else if (st && st.signedIn === false) { text = 'Bing is signed out. Sign in on bing.com.'; tone = 'warn'; }
  else if (st && st.status) { text = st.status; tone = state === 'running' || state === 'daily' ? 'ok' : ''; }
  else text = 'Waiting for the numbers…';
  line.textContent = text;
  line.setAttribute('data-tone', tone);

  const running = !!(st && (st.running || st.dailyOnly));
  $('start').hidden = running || blocked || suspended;
  $('stop').hidden = !running || blocked || suspended;
  $('start').textContent = tab && !injected ? 'Reload page' : 'Start';
  $('daily').disabled = !tab || !injected || blocked || suspended;
  $('daily').style.opacity = (!tab || !injected || blocked || suspended) ? '.55' : '';
  $('quick').setAttribute('aria-pressed', st && st.quick ? 'true' : 'false');
  $('quick').classList.toggle('on', !!(st && st.quick));
  $('quick').disabled = !tab || !injected || blocked || suspended;
  $('quick').style.opacity = (!tab || !injected || blocked || suspended) ? '.55' : '';
  $('snooze').disabled = !tab || !injected || blocked || suspended;
  $('snooze').style.opacity = (!tab || !injected || blocked || suspended) ? '.55' : '';
  $('tomorrow').disabled = !tab || !injected || blocked || suspended;
  $('tomorrow').style.opacity = (!tab || !injected || blocked || suspended) ? '.55' : '';
  $('open').setAttribute('data-hot', blocked || suspended ? 'true' : 'false');

  const ag = st && st.agent ? st.agent : null;
  $('agent').hidden = !ag || !ag.round;
  if (ag && ag.round) {
    $('agentRound').textContent = 'round ' + ag.round + (ag.version ? ' · v' + ag.version : '');
    $('agentLearned').textContent = ag.learnedLine || '–';
    $('agentInsight').textContent = ag.insightLine || '–';
    $('agentLast').textContent = ag.last ? ag.result + ' · ' + (ag.last.proposals || []).map(function (p) { return p.title + ' (' + p.result + ')'; }).join(' · ') : 'no round yet';
  }

  const ra = st && st.repoAgent ? st.repoAgent : null;
  const repoLine = $('repoLine');
  if (repoLine) {
    repoLine.textContent = ra && ra.line ? ra.line : 'agent: nothing to do · hit rate 0% (0/0) · 0 blocked';
    repoLine.title = ra && ra.summary ? ra.summary : '';
  }

  const upd = $('upd');
  if (updateInfo && updateInfo.state === 'newer' && updateInfo.latest) {
    upd.textContent = 'Update v' + updateInfo.latest + ' ready';
    upd.setAttribute('data-new', 'true');
    upd.title = 'Open the update page';
  } else {
    upd.textContent = 'v' + version + ' · up to date';
    upd.setAttribute('data-new', 'false');
    upd.title = '';
  }
  paintUpdate();
}

function paintUpdate() {
  const box = $('update');
  if (!box) return;
  box.hidden = false;
  const info = updateInfo;
  const state = !info ? 'idle' : (info.state === 'newer' ? 'newer' : (info.state === 'error' ? 'error' : 'latest'));
  const stEl = $('updateState');
  stEl.setAttribute('data-state', state);
  stEl.textContent = state === 'newer' ? 'update ready' : state === 'error' ? 'offline' : state === 'latest' ? 'up to date' : 'not checked yet';
  const latest = info && info.latest ? String(info.latest) : '';
  $('updateLine').textContent = state === 'newer' && latest ? 'v' + version + ' → v' + latest + ' ready' : 'v' + version + (latest ? ' · latest v' + latest : ' · latest unknown');
  const when = info && info.at ? agoText(info.at) : '';
  $('updateMeta').textContent = 'auto-check every 6 h' + (when ? ' · checked ' + when : ' · not checked yet');
  $('updateNow').hidden = state !== 'newer';
  const list = (status && Array.isArray(status.whatsNew) && status.whatsNew.length) ? status.whatsNew : FALLBACK_WHATS_NEW;
  const ul = $('updateWhatsList');
  if (ul) {
    ul.textContent = '';
    list.slice(0, 3).forEach(function (w) {
      const li = document.createElement('li');
      const b = document.createElement('b');
      b.textContent = w.v;
      li.appendChild(b);
      li.appendChild(document.createTextNode(w.text));
      ul.appendChild(li);
    });
  }
}

async function refresh() {
  const active = await chrome.tabs.query({ active: true, currentWindow: true });
  activeTab = active && active[0] ? active[0] : null;
  blocked = !!(activeTab && isBlockedUrl(activeTab.url || ''));
  tab = await findTab();
  injected = false;
  status = null;
  if (tab) {
    const res = await send(tab.id, { t: 'ra-status' });
    if (res && res.ok) { injected = true; status = res.status || null; }
  }
  const sus = await bg({ t: 'ra-suspend-check' });
  suspended = !!(sus && sus.suspended) || !!(status && status.suspended);
  paint();
  pushBadge();
  if (tab && injected && !menuLoaded) loadMenu();
}

async function loadMenu() {
  if (!tab) return;
  const res = await send(tab.id, { t: 'ra-menu-list' });
  const box = $('menu');
  box.textContent = '';
  const list = res && Array.isArray(res.list) ? res.list : [];
  menuLoaded = true;
  if (!list.length) {
    const p = document.createElement('div');
    p.className = 'empty';
    p.textContent = 'No commands yet. Reload the page.';
    box.appendChild(p);
    return;
  }
  list.forEach(function (item) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = item.name;
    b.addEventListener('click', async function () {
      await send(tab.id, { t: 'ra-menu-run', id: item.id });
      setTimeout(refresh, 500);
    });
    box.appendChild(b);
  });
}

async function command(cmd) {
  if (!tab) return;
  if (!injected) {
    try { await chrome.tabs.reload(tab.id); } catch (e) { /* ignore */ }
    window.close();
    return;
  }
  await send(tab.id, { t: 'ra-cmd', cmd: cmd });
  setTimeout(refresh, 700);
}

async function loadUpdate() {
  const all = await storageGet(['ra_update_v1']);
  updateInfo = all.ra_update_v1 || null;
  paint();
}

async function init() {
  const v = await bg({ t: 'ra-version' });
  if (v && v.version) version = v.version;
  $('ver').textContent = 'v' + version;
  const savedMini = await storageGet(['ra_popup_compact_v1']);
  compactView = !!(savedMini && savedMini.ra_popup_compact_v1);
  const savedView = await storageGet(['ra_week_view_v1']);
  weekView = savedView && (savedView.ra_week_view_v1 === 'month' || savedView.ra_week_view_v1 === 'year') ? savedView.ra_week_view_v1 : 'week';
  await loadUpdate();
  await refresh();
  setInterval(refresh, 1500);
}

$('copyday').addEventListener('click', async function () {
  const st = status || {};
  let text = 'today ' + (st.today != null ? fmt(st.today) : '–') + ' pts · daily set ' + (st.dailySetDone != null && st.dailySetMax != null ? st.dailySetDone + '/' + st.dailySetMax : '–') + ' · streak ' + (st.streak != null ? fmt(st.streak) + (Number(st.streak) === 1 ? ' day' : ' days') : '–') + ' · ' + (st.points != null ? fmt(st.points) + ' pts total' : '–');
  if (st.rate && Number(st.rate.perMin) > 0) text += ' · ' + Number(st.rate.perMin).toFixed(1) + ' pts/min';
  if (st.eta && Number(st.eta.min) > 0) text += ' · ~' + Number(st.eta.min) + ' min to target';
  let ok = false;
  try { await navigator.clipboard.writeText(text); ok = true; } catch (e) { ok = false; }
  if (!ok) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      ok = !!document.execCommand('copy');
      ta.remove();
    } catch (e2) { ok = false; }
  }
  this.textContent = ok ? 'copied ✓' : 'copy failed';
  setTimeout(() => { this.textContent = 'copy today'; }, 1800);
});
document.addEventListener('keydown', function (ev) {
  if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
  const tag = ev.target && ev.target.tagName ? String(ev.target.tagName).toLowerCase() : '';
  if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
  const key = String(ev.key || '').toLowerCase();
  if (key === 'c') { const b = $('copyday'); if (b && !b.hidden) b.click(); return; }
  const map = { s: 'start', x: 'stop', d: 'daily', q: 'quick', p: 'snooze', t: 'tomorrow' };
  const cmd = map[key];
  if (cmd) command(cmd);
});
document.querySelectorAll('.stat[data-act]').forEach(function (n) {
  n.addEventListener('click', function () { command(n.getAttribute('data-act')); });
});
$('mini').addEventListener('click', function () {
  compactView = !compactView;
  try { chrome.storage.local.set({ ra_popup_compact_v1: compactView }); } catch (e) { /* ignore */ }
  paint();
});
$('start').addEventListener('click', function () { command('start'); });
$('stop').addEventListener('click', function () { command('stop'); });
$('daily').addEventListener('click', function () { command('daily'); });
$('quick').addEventListener('click', function () { command('quick'); });
$('snooze').addEventListener('click', function () { command('snooze'); });
$('tomorrow').addEventListener('click', function () { command('tomorrow'); });
$('open').addEventListener('click', function () {
  if (blocked && activeTab && typeof activeTab.id === 'number') {
    chrome.tabs.update(activeTab.id, { url: 'https://www.bing.com/' });
  } else {
    chrome.tabs.create({ url: 'https://www.bing.com/' });
  }
  window.close();
});
$('redeem').addEventListener('click', function () {
  chrome.tabs.create({ url: 'https://rewards.bing.com/redeem' });
  window.close();
});
$('check').addEventListener('click', async function () {
  $('check').textContent = 'checking…';
  await bg({ t: 'ra-update-check' });
  await loadUpdate();
  $('check').textContent = 'Check for updates';
});
$('upd').addEventListener('click', function () {
  if (updateInfo && updateInfo.state === 'newer') chrome.tabs.create({ url: chrome.runtime.getURL('update.html') });
});
$('updateCheck').addEventListener('click', async function () {
  const btn = $('updateCheck');
  btn.textContent = 'checking…';
  $('updateState').textContent = 'checking…';
  $('updateState').setAttribute('data-state', 'idle');
  const res = await bg({ t: 'ra-update-check' });
  if (res && res.state) updateInfo = res;
  else await loadUpdate();
  paint();
  btn.textContent = 'Check now';
});
$('updateNow').addEventListener('click', function () {
  chrome.tabs.create({ url: chrome.runtime.getURL('update.html') });
});
$('weekGoalBtn').addEventListener('click', async function () {
  if (!tab || !injected) return;
  await send(tab.id, { t: 'ra-cmd', cmd: 'goal' });
  window.close();
});
$('weekView').addEventListener('click', function () {
  weekView = weekView === 'week' ? 'month' : (weekView === 'month' ? 'year' : 'week');
  try { chrome.storage.local.set({ ra_week_view_v1: weekView }); } catch (e) { /* ignore */ }
  paint();
});
$('weekCopy').addEventListener('click', async function () {
  const st = status || {};
  const yearView = weekView === 'year' && !!st.year;
  const monthView = weekView === 'month' && !!st.month;
  const rec = yearView ? st.year : (monthView ? st.month : st.week);
  const text = recapText(rec, st.weekDays || {}, st.money || null, yearView ? 'year' : (monthView ? 'month' : 'week'));
  if (!text) return;
  let ok = false;
  try { await navigator.clipboard.writeText(text); ok = true; } catch (e) { ok = false; }
  if (!ok) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      ok = !!document.execCommand('copy');
      ta.remove();
    } catch (e2) { ok = false; }
  }
  weekCopyFlashUntil = Date.now() + 1800;
  weekCopyFlashText = ok ? 'copied' : 'failed';
  paint();
  setTimeout(function () { weekCopyFlashUntil = 0; weekCopyFlashText = ''; paint(); }, 1900);
});
$('sourcesCopy').addEventListener('click', async function () {
  const btn = $('sourcesCopy');
  const say = $('sourcesSay');
  const sr = status && status.sources ? status.sources : null;
  const text = sr ? sourcesCopyText(sr) : '';
  let ok = false;
  if (text) {
    try { await navigator.clipboard.writeText(text); ok = true; } catch (e) { ok = false; }
    if (!ok) {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        document.body.appendChild(ta);
        ta.select();
        ok = !!document.execCommand('copy');
        ta.remove();
      } catch (e2) { ok = false; }
    }
  }
  btn.textContent = ok ? 'copied ✓' : 'copy failed';
  if (say) say.textContent = ok ? 'sources copied' : 'copy failed';
  setTimeout(function () { btn.textContent = 'copy sources'; if (say) say.textContent = ''; }, 1800);
});
$('suspBack').addEventListener('click', function () { command('back'); });
$('obOpen').addEventListener('click', function () {
  if (blocked && activeTab && typeof activeTab.id === 'number') {
    chrome.tabs.update(activeTab.id, { url: 'https://www.bing.com/' });
  } else {
    chrome.tabs.create({ url: 'https://www.bing.com/' });
  }
  window.close();
});
$('riskCta').addEventListener('click', function () { command('daily'); });
$('restoreClose').addEventListener('click', function () { command('restoreSeen'); });
$('restoreCopy').addEventListener('click', async function () {
  const btn = $('restoreCopy');
  const say = $('restoreSay');
  const rs = status && status.streakRestore ? status.streakRestore : null;
  const text = rs && rs.text ? String(rs.text) : '';
  let ok = false;
  if (text) {
    try { await navigator.clipboard.writeText(text); ok = true; } catch (e) { ok = false; }
    if (!ok) {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        document.body.appendChild(ta);
        ta.select();
        ok = !!document.execCommand('copy');
        ta.remove();
      } catch (e2) { ok = false; }
    }
  }
  btn.textContent = ok ? 'copied ✓' : 'copy failed';
  if (say) say.textContent = ok ? 'restore text copied' : 'copy failed';
  setTimeout(function () { btn.textContent = 'copy restore text'; if (say) say.textContent = ''; }, 1800);
});
(function () {
  const box = $('restoreSteps');
  if (!box) return;
  STREAK_RESTORE_STEPS.forEach(function (s) { const li = document.createElement('li'); li.textContent = s; box.appendChild(li); });
})();
$('appealCopy').addEventListener('click', async function () {
  const btn = $('appealCopy');
  let ok = false;
  try { await navigator.clipboard.writeText(APPEAL_TEXT); ok = true; } catch (e) { ok = false; }
  if (!ok) {
    try {
      const ta = document.createElement('textarea');
      ta.value = APPEAL_TEXT;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      ok = !!document.execCommand('copy');
      ta.remove();
    } catch (e2) { ok = false; }
  }
  btn.textContent = ok ? 'copied ✓' : 'copy failed';
  setTimeout(function () { btn.textContent = 'copy appeal text'; }, 1800);
});
(function () {
  const box = $('appealSteps');
  if (!box) return;
  APPEAL_STEPS.forEach(function (s) { const li = document.createElement('li'); li.textContent = s; box.appendChild(li); });
})();

init();
