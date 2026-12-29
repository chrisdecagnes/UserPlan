/* UserPlan – page de réglages (interface reprise de GestPresence) */
(function () {
  'use strict';

  const ORDER = [1, 2, 3, 4, 5, 6, 0]; // lundi → dimanche
  const HOUSE_MODES = [
    { id: 'auto', icon: '🤖', key: 'ui.modeAuto', hint: 'ui.modeHintAuto' },
    { id: 'office', icon: '🏢', key: 'ui.modeOffice', hint: 'ui.modeHintOffice' },
    { id: 'holiday', icon: '🏖️', key: 'ui.modeHoliday', hint: 'ui.modeHintHoliday' },
  ];
  const USER_MODES = [
    { id: 'auto', icon: '🤖', key: 'ui.modeAuto', hint: 'ui.umHintAuto' },
    { id: 'office', icon: '🏢', key: 'ui.modeOffice', hint: 'ui.umHintOffice' },
    { id: 'holiday', icon: '🏖️', key: 'ui.modeHoliday', hint: 'ui.umHintHoliday' },
    { id: 'telework', icon: '💻', key: 'ui.modeRemote', hint: 'ui.umHintRemote' },
  ];

  let H = null;
  const $ = (id) => document.getElementById(id);
  const S = {
    status: null, users: [], drafts: {}, dirty: new Set(), openId: null,
  };

  // ------------------------------------------------------------------ outils

  function t(key, vars) {
    let s = H ? H.__(key) : key;
    if (!s) s = key;
    Object.entries(vars || {}).forEach(([k, v]) => { s = s.split(`__${k}__`).join(v); });
    return s;
  }

  function api(method, path, body) {
    return new Promise((resolve, reject) => {
      H.api(method, path, body || null, (err, result) => (err ? reject(err) : resolve(result)));
    });
  }

  function hset(key, value) {
    return new Promise((resolve, reject) => H.set(key, value, (err) => (err ? reject(err) : resolve())));
  }

  /** Élément DOM ; tag 'button' = div role=button (pas de style natif sur Homey). */
  function el(tag, attrs, children) {
    const isBtn = tag === 'button';
    const e = document.createElement(isBtn ? 'div' : tag);
    if (isBtn) {
      e.setAttribute('role', 'button');
      e.tabIndex = 0;
      e.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); e.click(); } });
    }
    Object.entries(attrs || {}).forEach(([k, v]) => {
      if (v == null || v === false) return;
      if (k === 'class') e.className = v;
      else if (k === 'text') e.textContent = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else if (k === 'checked' || k === 'value' || k === 'selected') e[k] = v;
      else e.setAttribute(k, v === true ? '' : v);
    });
    (children || []).forEach((c) => { if (c != null) e.append(c); });
    return e;
  }
  const ico = (icon) => el('span', { class: 'ico', text: icon });

  let toastTimer;
  function toast(text, kind) {
    const n = $('toast');
    n.textContent = text;
    n.className = `toast show ${kind || ''}`;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { n.className = 'toast'; }, kind === 'err' ? 6000 : 3200);
  }
  const errMsg = (e) => (e && e.message) || String(e);
  const clone = (o) => JSON.parse(JSON.stringify(o));

  function translatePage() {
    document.querySelectorAll('[data-t]').forEach((n) => { n.textContent = t(n.getAttribute('data-t')); });
    document.querySelectorAll('[data-title]').forEach((n) => { n.title = t(n.getAttribute('data-title')); });
  }

  const dayLetter = (d) => t('settings.days').split(',')[d];
  function initials(name) {
    const parts = String(name || '?').trim().split(/[\s-]+/).filter(Boolean);
    return ((parts[0] || '?')[0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
  }
  const toMin = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };

  /** Heure (ou jour + heure si pas aujourd'hui) d'un horodatage. */
  function when(ms) {
    if (!ms) return '';
    const tz = S.status ? S.status.timezone : undefined;
    const d = new Date(ms);
    const locale = t('settings.locale');
    try {
      const key = d.toLocaleDateString('sv-SE', { timeZone: tz });
      const time = d.toLocaleTimeString(locale, { timeZone: tz, hour: '2-digit', minute: '2-digit' });
      if (key === S.status.today) return time;
      return `${d.toLocaleDateString(locale, { timeZone: tz, weekday: 'short' })} ${time}`;
    } catch (e) {
      return d.toISOString().slice(11, 16);
    }
  }
  function fmtDate(key) {
    try {
      const [y, m, d] = key.split('-').map(Number);
      return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(t('settings.locale'), {
        timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'long',
      });
    } catch (e) { return key; }
  }
  function holidayName(label) {
    const v = t(`holiday.${label}`);
    return v && !v.startsWith('holiday.') ? v : label;
  }
  const homeyUser = (id) => (S.status.homeyUsers || []).find((u) => u.id === id) || null;

  // ------------------------------------------------------------------ données

  async function load() {
    S.status = await api('GET', '/status');
    S.users = S.status.users || [];
    S.users.forEach((u) => { if (!S.dirty.has(u.id)) S.drafts[u.id] = clone(u.config); });
    Object.keys(S.drafts).forEach((id) => { if (!S.users.some((u) => u.id === id)) delete S.drafts[id]; });
    $('ver').textContent = `v${S.status.version}`;
  }

  function setDirty(id) {
    S.dirty.add(id);
    $('save').classList.add('dirty');
  }

  async function saveUser(id) {
    try {
      S.drafts[id] = await api('PUT', `/users/${id}`, S.drafts[id]);
      S.dirty.delete(id);
      if (!S.dirty.size) $('save').classList.remove('dirty');
      await load();
      renderAll();
      toast(t('ui.saved'), 'ok');
    } catch (e) { toast(errMsg(e), 'err'); }
  }

  async function saveAll() {
    if (!S.dirty.size) { toast(t('ui.nothingToSave')); return; }
    for (const id of [...S.dirty]) await saveUser(id);
  }

  // ------------------------------------------------------------------ onglets

  function showTab(name) {
    document.querySelectorAll('#app .tabbtn').forEach((b) => b.classList.toggle('on', b.dataset.tab === name));
    document.querySelectorAll('#app .tab').forEach((p) => p.classList.toggle('on', p.id === `tab-${name}`));
    if (name === 'settings') renderSettings();
  }

  function renderAll() {
    renderOverview();
    renderEditors();
  }

  // ------------------------------------------------------------------ Aperçu

  function avatarEl(u) {
    const st = u.states;
    const cfg = S.drafts[u.id] || u.config;
    let cls = 'office';
    let badge = st.present ? '🏠' : '🚶';
    if (st.holiday) { cls = 'holiday'; badge = '🏖️'; } else if (st.telework) { cls = 'remote'; badge = '💻'; } else if (st.present) cls = 'remote';
    if (cfg.enabled === false && cfg.mode === 'auto' && S.status.houseMode === 'auto') { cls = 'off'; badge = '⏸️'; }
    if (st.asleep) badge = '🌙';
    const box = el('div', { class: `avatar user ${cls}` });
    const ini = el('span', { class: 'initials', text: initials(u.name) });
    const hu = cfg.homeyUser && homeyUser(cfg.homeyUser);
    if (hu && hu.avatar) {
      const img = el('img', { src: hu.avatar, alt: '' });
      img.addEventListener('error', () => img.replaceWith(ini));
      box.append(img);
    } else box.append(ini);
    box.append(el('span', { class: 'badge', text: badge }));
    return box;
  }

  /** Ligne sous le nom : mode imposé, ou prochain changement. */
  function subLine(u) {
    const cfg = S.drafts[u.id] || u.config;
    const house = S.status.houseMode;
    if (house !== 'auto') return t('ui.forcedBy', { mode: t(HOUSE_MODES.find((m) => m.id === house).key) });
    if (cfg.mode !== 'auto') {
      const m = USER_MODES.find((x) => x.id === cfg.mode);
      return `${m.icon} ${t('ui.forcedUser', { mode: t(m.key) })}`;
    }
    if (cfg.enabled === false) return t('ui.progOff');
    const cands = [['telework', '💻'], ['present', '🏠'], ['asleep', '🌙'], ['holiday', '🏖️']]
      .map(([k, i]) => (u.next && u.next[k] ? { k, i, at: u.next[k] } : null))
      .filter(Boolean)
      .sort((a, b) => a.at - b.at);
    if (!cands.length) return t('ui.noChange');
    const c = cands[0];
    const to = !u.states[c.k];
    const lbl = {
      telework: to ? t('ui.stateRemote') : t('ui.stateNoRemote'),
      present: to ? t('state.home') : t('state.away'),
      asleep: to ? t('state.asleep') : t('state.awake'),
      holiday: to ? t('ui.stateHoliday') : t('ui.stateBack'),
    }[c.k];
    return `${t('ui.nextAt', { when: when(c.at) })} → ${c.i} ${lbl}`;
  }

  async function forceState(u, state) {
    try {
      if (u.overrides && u.overrides[state]) {
        await api('DELETE', `/users/${u.id}/override?state=${state}`);
        toast(t('ui.ovAuto'), 'ok');
      } else {
        await api('POST', `/users/${u.id}/override`, { state, value: !u.states[state], until: 'next' });
        toast(t('ui.ovSet'), 'ok');
      }
      await load();
      renderOverview();
    } catch (e) { toast(errMsg(e), 'err'); }
  }

  async function setHouseMode(mode) {
    try {
      S.status = await api('PUT', '/house_mode', { mode });
      await load();
      renderAll();
    } catch (e) { toast(errMsg(e), 'err'); }
  }

  async function toggleEnabled(u, on) {
    S.drafts[u.id].enabled = on;
    await saveUser(u.id);
  }

  function renderOverview() {
    const st = S.status;
    if (!st) return;
    const modes = $('modes');
    modes.innerHTML = '';
    HOUSE_MODES.forEach((m) => modes.append(el('button', {
      class: `chip${st.houseMode === m.id ? ' on' : ''}`, onclick: () => setHouseMode(m.id),
    }, [ico(m.icon), t(m.key)])));
    $('modeHint').textContent = t((HOUSE_MODES.find((m) => m.id === st.houseMode) || HOUSE_MODES[0]).hint);

    const n = S.users.length;
    const count = (k) => S.users.filter((u) => u.states[k] === true).length;
    const pills = $('pills');
    pills.innerHTML = '';
    pills.append(el('span', { class: 'pill main', text: `💻 ${t('ui.cRemote', { n: count('telework'), total: n })}` }));
    pills.append(el('span', { class: 'pill', text: `🏠 ${t('ui.cHome', { n: count('present'), total: n })}` }));
    pills.append(el('span', { class: 'pill', text: `🌙 ${t('ui.cAsleep', { n: count('asleep'), total: n })}` }));
    pills.append(el('span', { class: 'pill', text: `🕘 ${when(st.now.ms)}` }));

    const list = $('overviewList');
    list.innerHTML = '';
    if (!n) { list.append(el('div', { class: 'card empty', text: t('ui.noUser') })); return; }
    S.users.forEach((u) => {
      const s = u.states;
      const ov = u.overrides || {};
      const cfg = S.drafts[u.id] || u.config;

      const states = el('div', { class: 'states' });
      let first;
      if (s.holiday) first = ['holiday', '🏖️', holidayName(u.holidayLabel || '') || t('ui.stateHoliday')];
      else if (s.telework) first = ['remote', '💻', t('ui.stateRemote')];
      else if (u.dayOff) first = ['off', '➖', t('ui.stateOff')];
      else first = ['', '🏢', t('ui.stateOffice')];
      if (s.holiday && !u.holidayLabel) first[2] = t('ui.stateHoliday');
      states.append(el('button', {
        class: `st ${first[0]}${ov.telework || ov.holiday ? ' forced' : ''}`,
        title: t('ui.tapRemote'),
        onclick: (e) => { e.stopPropagation(); forceState(u, s.holiday ? 'holiday' : 'telework'); },
      }, [ico(first[1]), first[2]]));
      states.append(el('button', {
        class: `st ${s.present ? 'home' : 'away'}${ov.present ? ' forced' : ''}`,
        title: t('ui.tapPresence'),
        onclick: (e) => { e.stopPropagation(); forceState(u, 'present'); },
      }, [ico(s.present ? '🏠' : '🚶'), s.present ? t('state.home') : t('state.away')]));
      states.append(el('button', {
        class: `st ${s.asleep ? 'asleep' : 'awake'}${ov.asleep ? ' forced' : ''}`,
        title: t('ui.tapSleep'),
        onclick: (e) => { e.stopPropagation(); forceState(u, 'asleep'); },
      }, [ico(s.asleep ? '🌙' : '☀️'), s.asleep ? t('state.asleep') : t('state.awake')]));

      const bands = el('div', { class: 'bands' });
      const b = u.bands || { telework: [], away: [], asleep: [] };
      [['telework', '💻', 'remote'], ['away', '🚶', 'away'], ['asleep', '🌙', 'asleep']].forEach(([k, i, cls]) => {
        const tl = el('div', { class: 'timeline' });
        const segs = k === 'telework' && b.holiday ? [[0, 1440]] : b[k];
        segs.forEach(([a, z]) => tl.append(el('div', {
          class: `seg ${k === 'telework' && b.holiday ? 'holiday' : cls}`,
          style: `left:${(a / 1440) * 100}%;width:${((z - a) / 1440) * 100}%`,
        })));
        tl.append(el('div', { class: 'nowmark', style: `left:${(st.now.minute / 1440) * 100}%` }));
        bands.append(el('span', { class: 'bi', text: i }), tl);
      });

      const sw = el('label', { class: 'switch', title: t('ui.enabled'), onclick: (e) => e.stopPropagation() }, [
        el('input', { type: 'checkbox', checked: cfg.enabled !== false, onchange: (e) => toggleEnabled(u, e.target.checked) }),
        el('span'),
      ]);

      list.append(el('div', {
        class: 'card ucard',
        onclick: () => { S.openId = u.id; showTab('users'); renderEditors(); },
      }, [
        el('div', { class: 'urow' }, [
          avatarEl(u),
          el('div', { class: 'uinfo' }, [el('div', { class: 'uname', text: u.name }), el('div', { class: 'usub', text: subLine(u) })]),
          sw,
        ]),
        states,
        bands,
        el('div', { class: 'ticks indent' }, ['0h', '6h', '12h', '18h', '24h'].map((x) => el('span', { text: x }))),
      ]));
    });
  }

  async function applyNow() {
    try {
      await api('POST', '/apply');
      await load();
      renderAll();
      toast(t('ui.applied'), 'ok');
    } catch (e) { toast(errMsg(e), 'err'); }
  }

  // ------------------------------------------------------------------ Utilisateurs (éditeur)

  // modèles proposés quand une liste est vide (cahier des charges § 5)
  const TEMPLATES = {
    remote: { key: 'ui.tplRemote', slots: [{ days: [1, 4], start: '08:00', end: '18:00' }] },
    away: { key: 'ui.tplAway', slots: [{ days: [1, 2, 3, 4, 5], start: '07:45', end: '18:30' }] },
  };

  function slotEditor(list, kind, onChange) {
    const box = el('div', {});
    const tpl = TEMPLATES[kind];
    if (!list.length) box.append(el('p', { class: 'tip', text: t('ui.noSlot') }));
    if (!list.length && tpl) {
      box.append(el('button', {
        class: 'link small',
        text: `✨ ${t(tpl.key)}`,
        onclick: () => { tpl.slots.forEach((s) => list.push({ ...s, days: [...s.days] })); onChange(true); },
      }));
    }
    list.forEach((slot, i) => {
      const wd = el('div', { class: 'wd' }, ORDER.map((d) => el('button', {
        class: slot.days.includes(d) ? 'on' : '',
        text: dayLetter(d),
        onclick: () => {
          slot.days = slot.days.includes(d) ? slot.days.filter((x) => x !== d) : [...slot.days, d];
          onChange(true);
        },
      })));
      const a = el('input', { type: 'time', value: slot.start });
      const z = el('input', { type: 'time', value: slot.end });
      a.addEventListener('change', () => { if (a.value) slot.start = a.value; onChange(false); });
      z.addEventListener('change', () => { if (z.value) slot.end = z.value; onChange(false); });
      box.append(el('div', { class: `slot ${kind}` }, [
        wd,
        el('div', { class: 'hours' }, [a, el('span', { text: '→' }), z,
          el('button', { class: 'x', title: t('ui.btnDel'), text: '🗑️', onclick: () => { list.splice(i, 1); onChange(true); } })]),
      ]));
    });
    box.append(el('button', {
      class: 'link small',
      text: `➕ ${t('ui.addSlot')}`,
      onclick: () => {
        const last = list[list.length - 1];
        list.push(last ? { ...last, days: [...last.days] } : { days: [1, 2, 3, 4, 5], start: '08:30', end: '17:30' });
        onChange(true);
      },
    }));
    return box;
  }

  function toggleRow(title, sub, checked, onToggle, disabled) {
    return el('div', { class: 'toggle' }, [
      el('div', {}, [el('div', { class: 'tt', text: title }), sub ? el('div', { class: 'ts', text: sub }) : null]),
      el('label', { class: 'switch' }, [el('input', {
        type: 'checkbox', checked, disabled, onchange: (e) => onToggle(e.target.checked),
      }), el('span')]),
    ]);
  }

  function sec(icon, title, children) {
    return el('div', { class: 'sec' }, [el('h3', {}, [ico(icon), title]), ...children]);
  }

  async function resumeAll(u) {
    try {
      await api('DELETE', `/users/${u.id}/override`);
      await load();
      renderAll();
      toast(t('ui.ovAuto'), 'ok');
    } catch (e) { toast(errMsg(e), 'err'); }
  }

  function renderEditor(u) {
    const c = S.drafts[u.id];
    const open = S.openId === u.id;
    const card = el('div', { class: `card${open ? ' open' : ''}` });
    const changed = (redraw) => { setDirty(u.id); if (redraw) renderEditors(); };

    const teleDays = new Set();
    c.telework.slots.forEach((sl) => sl.days.forEach((d) => teleDays.add(d)));
    const dc = el('div', { class: 'daychips' }, ORDER.map((d) => el('span', {
      class: `dc${teleDays.has(d) ? ' on' : ''}`, text: dayLetter(d),
    })));
    card.append(el('div', {
      class: 'ehead',
      onclick: () => { S.openId = open ? null : u.id; renderEditors(); },
    }, [
      avatarEl(u),
      el('div', { class: 'uinfo' }, [el('div', { class: 'uname', text: u.name }, [S.dirty.has(u.id) ? el('span', { class: 'forcedtag', text: t('ui.unsaved') }) : null]), dc]),
      el('div', { class: 'iacts' }, [
        el('button', {
          class: 'ibtn save-u', title: t('ui.btnSave'), text: '💾', onclick: (e) => { e.stopPropagation(); saveUser(u.id); },
        }),
      ]),
      el('span', { class: 'chev', text: '›' }),
    ]));

    const body = el('div', { class: 'ebody' });

    // compte Homey
    const hus = S.status.homeyUsers || [];
    const taken = new Set(S.users.filter((x) => x.id !== u.id).map((x) => (S.drafts[x.id] || x.config).homeyUser).filter(Boolean));
    body.append(el('label', { class: 'field', text: t('ui.homeyAccount') }));
    body.append(el('select', {
      onchange: (e) => {
        c.homeyUser = e.target.value || null;
        if (!c.homeyUser) c.presenceSource = 'schedule';
        changed(true);
      },
    }, [
      ...hus.filter((h) => h.id === c.homeyUser || !taken.has(h.id)).map((h) => el('option', { value: h.id, text: h.name, selected: h.id === c.homeyUser })),
      el('option', { value: '', text: t('ui.otherUser'), selected: !c.homeyUser }),
    ]));

    // mode de l'utilisateur
    const chips = el('div', { class: 'chips' }, USER_MODES.map((m) => el('button', {
      class: `chip small${c.mode === m.id ? ' on' : ''}`,
      onclick: () => { c.mode = m.id; changed(true); },
    }, [ico(m.icon), t(m.key)])));
    body.append(sec('🎛️', t('ui.userMode'), [chips, el('p', { class: 'hint', text: t(USER_MODES.find((m) => m.id === c.mode).hint) })]));
    body.append(toggleRow(t('ui.enabled'), t('ui.enabledSub'), c.enabled !== false, (v) => { c.enabled = v; changed(false); }));

    // télétravail
    const exc = el('div', {});
    Object.keys(c.telework.exceptions).sort().forEach((k) => {
      const date = el('input', { type: 'date', value: k });
      const sel = el('select', {}, [el('option', { value: 'yes', text: t('ui.excYes') }), el('option', { value: 'no', text: t('ui.excNo') })]);
      sel.value = c.telework.exceptions[k] ? 'yes' : 'no';
      date.addEventListener('change', () => {
        const v = c.telework.exceptions[k];
        delete c.telework.exceptions[k];
        if (date.value) c.telework.exceptions[date.value] = v;
        changed(true);
      });
      sel.addEventListener('change', () => { c.telework.exceptions[k] = sel.value === 'yes'; changed(false); });
      exc.append(el('div', { class: 'exc' }, [date, sel, el('button', {
        class: 'danger', text: '🗑️', onclick: () => { delete c.telework.exceptions[k]; changed(true); },
      })]));
    });
    exc.append(el('button', {
      class: 'link small',
      text: `➕ ${t('ui.addException')}`,
      onclick: () => {
        let k = S.status.today;
        while (k in c.telework.exceptions) {
          const [y, m, d] = k.split('-').map(Number);
          k = new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
        }
        c.telework.exceptions[k] = true;
        changed(true);
      },
    }));
    body.append(sec('💻', t('ui.secRemote'), [
      el('p', { class: 'tip', text: t('ui.remoteHint') }),
      slotEditor(c.telework.slots, 'remote', changed),
      el('p', { class: 'sub', text: t('ui.exceptions') }),
      el('p', { class: 'tip', text: t('ui.exceptionsHint') }),
      exc,
    ]));

    // présence
    const src = el('div', { class: 'chips' }, [['homey', '📍', 'ui.presHomey'], ['schedule', '🗓️', 'ui.presSchedule']].map(([v, i, k]) => el('button', {
      class: `chip small${c.presenceSource === v ? ' on' : ''}`,
      onclick: () => { if (v === 'homey' && !c.homeyUser) { toast(t('ui.presNeedAccount'), 'err'); return; } c.presenceSource = v; changed(true); },
    }, [ico(i), t(k)])));
    body.append(sec('🚶', t('ui.secPresence'), [
      src,
      el('p', { class: 'hint', text: t(c.presenceSource === 'homey' ? 'ui.presHomeyHint' : 'ui.presScheduleHint') }),
      c.presenceSource === 'schedule' ? slotEditor(c.outings.slots, 'away', changed) : null,
    ]));

    // sommeil
    body.append(sec('🌙', t('ui.secSleep'), [
      el('p', { class: 'sub', text: t('ui.sleepWork') }),
      slotEditor(c.sleep.slots, 'asleep', changed),
      el('p', { class: 'sub', text: t('ui.sleepOff') }),
      el('p', { class: 'tip', text: t('ui.sleepHint') }),
      slotEditor(c.sleep.offSlots, 'asleep', changed),
    ]));

    // congés
    const periods = el('div', {});
    c.holidays.periods.forEach((p, i) => {
      const from = el('input', { type: 'date', value: p.from });
      const to = el('input', { type: 'date', value: p.to });
      const label = el('input', {
        type: 'text', value: p.label || '', placeholder: t('ui.vacLabel'), maxlength: '60',
      });
      from.addEventListener('change', () => { p.from = from.value; if (!p.to || p.to < p.from) { p.to = p.from; to.value = p.to; } changed(false); });
      to.addEventListener('change', () => { p.to = to.value; changed(false); });
      label.addEventListener('input', () => { p.label = label.value; changed(false); });
      periods.append(el('div', { class: 'vac' }, [
        el('div', {}, [el('label', { class: 'field', text: t('ui.vacFrom') }), from]),
        el('div', {}, [el('label', { class: 'field', text: t('ui.vacTo') }), to]),
        el('div', { class: 'full' }, [label, el('button', {
          class: 'x', text: '🗑️', title: t('ui.btnDel'), onclick: () => { c.holidays.periods.splice(i, 1); changed(true); },
        })]),
        el('label', { class: 'check full' }, [el('input', {
          type: 'checkbox', checked: !!p.travel, onchange: (e) => { p.travel = e.target.checked; changed(false); },
        }), t('ui.vacTravel')]),
      ]));
    });
    periods.append(el('button', {
      class: 'link small',
      text: `➕ ${t('ui.addVacation')}`,
      onclick: () => {
        c.holidays.periods.push({
          from: S.status.today, to: S.status.today, label: '', travel: false,
        });
        changed(true);
      },
    }));
    body.append(sec('🏖️', t('ui.secHoliday'), [
      periods,
      toggleRow(t('ui.optPublic'), t('ui.optPublicSub'), c.holidays.publicHolidays, (v) => { c.holidays.publicHolidays = v; changed(false); }),
      toggleRow(t('ui.optSchool'), t('ui.optSchoolSub'), c.holidays.school, (v) => { c.holidays.school = v; changed(false); }),
    ]));

    const hasOv = Object.keys(u.overrides || {}).length > 0;
    body.append(el('div', { class: 'actions' }, [
      el('button', { class: 'act save-u', onclick: () => saveUser(u.id) }, [ico('💾'), t('ui.btnSave')]),
      el('button', { class: `act resume${hasOv ? '' : ' hidden'}`, onclick: () => resumeAll(u) }, [ico('↩️'), t('ui.btnResume')]),
    ]));

    card.append(body);
    return card;
  }

  function renderEditors() {
    const box = $('editors');
    box.innerHTML = '';
    if (!S.users.length) box.append(el('div', { class: 'card empty', text: t('ui.noUser') }));
    S.users.forEach((u) => box.append(renderEditor(u)));
  }

  // ------------------------------------------------------------------ Réglages

  async function renderSettings() {
    const st = S.status;
    $('zone').value = st.settings.school_zone;
    $('alsace').checked = st.settings.alsace;
    const sc = st.school || {};
    let txt = sc.fetchedAt ? t('ui.sSchoolStatus', { count: sc.count, date: when(sc.fetchedAt) }) : t('ui.sSchoolNone');
    if (sc.error) txt += ` · ${t('ui.sSchoolError', { error: sc.error })}`;
    $('schoolStatus').textContent = txt;

    try {
      const cal = await api('GET', '/calendar');
      $('calTitle').textContent = t('ui.sCalendar', { year: cal.year });
      const box = $('calendar');
      box.innerHTML = '';
      Object.entries(cal.publicHolidays).sort().forEach(([k, name]) => box.append(el('div', { class: 'cal' }, [
        el('span', { text: fmtDate(k) }), el('span', { text: holidayName(name) }),
      ])));
      cal.school.forEach((p) => box.append(el('div', { class: 'cal school' }, [
        el('span', { text: `${fmtDate(p.from)} → ${fmtDate(p.to)}` }), el('span', { text: p.label }),
      ])));
    } catch (e) { /* calendrier indisponible */ }
    try {
      $('backup').value = JSON.stringify(await api('GET', '/backup'), null, 1);
    } catch (e) { /* ignoré */ }
  }

  async function restore() {
    let body;
    try { body = JSON.parse($('backup').value); } catch (e) { toast(t('errors.bad_backup'), 'err'); return; }
    H.confirm(t('ui.confirmRestore'), null, async (err, ok) => {
      if (!ok) return;
      try {
        await api('PUT', '/backup', body);
        S.dirty.clear();
        $('save').classList.remove('dirty');
        await load();
        renderAll();
        renderSettings();
        toast(t('ui.restored'), 'ok');
      } catch (e) { toast(errMsg(e), 'err'); }
    });
  }

  // ------------------------------------------------------------------ démarrage

  function bind() {
    document.querySelectorAll('#app .tabbtn').forEach((b) => b.addEventListener('click', () => showTab(b.dataset.tab)));
    $('save').addEventListener('click', saveAll);
    $('apply').addEventListener('click', applyNow);
    $('add').addEventListener('click', () => $('addHint').classList.toggle('hidden'));
    $('zone').addEventListener('change', async () => {
      await hset('school_zone', $('zone').value);
      setTimeout(async () => { await load(); renderSettings(); }, 3000);
    });
    $('alsace').addEventListener('change', () => hset('alsace', $('alsace').checked));
    $('schoolRefresh').addEventListener('click', async () => {
      try { await api('POST', '/school/refresh'); await load(); renderSettings(); } catch (e) { toast(errMsg(e), 'err'); }
    });
    $('restore').addEventListener('click', restore);
  }

  window.onHomeyReady = async function onHomeyReady(Homey) {
    H = Homey;
    translatePage();
    bind();
    try {
      await load();
      renderAll();
    } catch (e) {
      toast(errMsg(e), 'err');
    }
    Homey.ready();
    // rafraîchissement de l'aperçu (sans écraser une saisie en cours)
    setInterval(async () => {
      try {
        await load();
        renderOverview();
      } catch (e) { /* hors ligne */ }
    }, 60000);
  };

  // accès pour le banc d'essai
  window.__up = { S };
}());
