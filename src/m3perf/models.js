/* M3 Device — Models tab (design §3 "Models").
 *
 *   · Budget bar      — NPU memory (one segment per model in memory, the model
 *                        under the cursor previewed) and disk. Always visible:
 *                        every decision in this tab depends on them.
 *   · Sub-tabs        — On the Pocket | Store | Import (store.js fills the last
 *                        two). The chosen one is remembered.
 *   · On the Pocket   — every installed model, In memory first, sortable
 *                        (remembered), filterable. Load / Unload on the row;
 *                        Load asks the Pocket first (m3:device:fit) and, when
 *                        something must leave memory, names it in a dialog.
 *                        Update, Benchmark and Delete in the row's ··· menu.
 *
 * The device counts NPU memory in percent of the total (npu_usage, observed
 * 2026-12-09); GB figures are that percent of memory_total_mb from sysstatus.
 * Device text goes in with textContent only. Every action fails soft: the
 * button re-enables and the row or the note says why (h.ipcReason).
 */
window.M3 = window.M3 || {};
M3.models = (function () {
  var h = M3.h;
  var MB = 1048576;
  var last = { store: null, careModels: null, careErr: null, careState: null, metrics: null };
  var built = false;
  var ui = load('m3.models.ui', { sub: 'inst', sort: { key: 'name', dir: 1 }, show: 'all', type: '', q: '' });
  ui.q = ''; // the filter text is not remembered
  var ops = {};    // id -> 'load' | 'unload' (asked, not answered yet) | 'loaded' | 'unloaded'
                   // (answered; held until the Pocket's list agrees, so the row does not flicker)
  var opsAt = {};  // id -> when an answered marker was set (dropped after 20 s whatever the list says)
  function mark(id, v) { ops[id] = v; opsAt[id] = Date.now(); }
  var fails = {};  // id -> reason of the last failed load / unload
  var preview = null; // id of the on-disk row under the cursor / focus
  var openMenu = null; // id whose ··· menu is open

  function load(k, def) {
    try { var v = JSON.parse(localStorage.getItem(k)); if (v && typeof v === 'object') { for (var x in def) if (!(x in v)) v[x] = def[x]; return v; } } catch (e) { /* storage off */ }
    return JSON.parse(JSON.stringify(def));
  }
  function save() { try { localStorage.setItem('m3.models.ui', JSON.stringify(ui)); } catch (e) { /* storage off */ } }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function st(word, cls) { return el('span', 'st ' + (cls || 'idle'), word); }
  function btn(text, cls, key) { var b = el('button', cls || null, text); b.type = 'button'; if (key) b.setAttribute('data-k', key); return b; }
  function note(msg) { var n = document.getElementById('models-note'); if (n) n.textContent = msg || ''; }
  function reason(e) { return h.ipcReason(e).text; }

  /* ---- NPU memory: percent -> bytes ---- */
  function npuTotal() {
    var s = last.metrics && last.metrics.sys, n = s && s.npus && s.npus[0];
    return n && n.memory_total_mb ? n.memory_total_mb * MB : null;
  }
  function fmtMem(pct) {
    if (pct == null) return '—';
    var t = npuTotal();
    if (pct === 0) return '< ' + (t ? h.fmtBytes(t / 100) : '1%'); // the device rounds to whole percents
    return t ? h.fmtBytes(pct / 100 * t) : Math.round(pct) + '%';
  }
  function running() { return (last.careState && last.careState.running) || []; }

  /* ---- sortable header (also used by store.js) ----
   * cols: [{t, key, right}] ; state: {key, dir} ; onChange(state). Headers are
   * buttons; the active one carries aria-sort and an arrow. */
  function sortHead(cols, state, onChange) {
    var thead = el('thead'), tr = el('tr');
    cols.forEach(function (c) {
      var th = el('th', (c.right ? 'right ' : '') + (c.key ? 'sort' : ''));
      if (!c.key) { if (c.t) th.textContent = c.t; else th.appendChild(el('span', 'sr-only', 'Actions')); tr.appendChild(th); return; }
      if (state.key === c.key) th.setAttribute('aria-sort', state.dir > 0 ? 'ascending' : 'descending');
      var b = btn(c.t, null, 'sort:' + c.key);
      b.addEventListener('click', function () {
        if (state.key === c.key) state.dir = -state.dir;
        else { state.key = c.key; state.dir = c.desc ? -1 : 1; }
        onChange(state);
      });
      th.appendChild(b); tr.appendChild(th);
    });
    thead.appendChild(tr);
    return thead;
  }

  /* ---- ··· menu: a button and a list of actions; Escape or a click
   * elsewhere closes it, focus goes back to the button ---- */
  function menu(id, items, label) {
    var wrap = el('span', 'menu-wrap');
    var b = btn('···', 'more', 'menu:' + id);
    b.setAttribute('aria-haspopup', 'menu');
    b.setAttribute('aria-label', 'More actions for ' + label);
    var open = openMenu === id;
    b.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (!items.length) b.disabled = true;
    b.addEventListener('click', function (e) { e.stopPropagation(); openMenu = open ? null : id; renderInstalled(); if (openMenu) focusKey('mi:' + id + ':0'); });
    wrap.appendChild(b);
    if (open) {
      var m = el('div', 'menu'); m.setAttribute('role', 'menu');
      items.forEach(function (it, i) {
        var mi = btn(it.t, it.danger ? 'danger' : null, 'mi:' + id + ':' + i);
        mi.setAttribute('role', 'menuitem');
        if (it.disabled) { mi.disabled = true; mi.title = it.disabled; }
        mi.addEventListener('click', function (e) { e.stopPropagation(); openMenu = null; renderInstalled(); it.run(b); });
        m.appendChild(mi);
      });
      wrap.appendChild(m);
    }
    return wrap;
  }
  function focusKey(k) {
    var p = document.getElementById('p-models');
    var t = p && p.querySelector ? p.querySelector('[data-k="' + k + '"]') : null;
    if (t && t.focus) t.focus();
  }

  function build() {
    var p = document.getElementById('p-models');
    if (built) return p;
    p.textContent = '';

    // budget bar
    var b = el('dl', 'budget'); b.id = 'm-budget';
    [['npu', 'NPU memory'], ['disk', 'Disk']].forEach(function (x) {
      var d = el('div');
      var dt = el('dt'); dt.appendChild(el('b', null, x[1])); var v = el('span', 'num'); v.id = 'bud-' + x[0] + '-v'; dt.appendChild(v); d.appendChild(dt);
      var dd = el('dd');
      var seg = el('div', 'mbar'); seg.id = 'bud-' + x[0]; seg.setAttribute('role', 'img'); dd.appendChild(seg);
      var lg = el('div', 'legend'); lg.id = 'bud-' + x[0] + '-l'; lg.setAttribute('aria-live', 'polite'); dd.appendChild(lg);
      d.appendChild(dd); b.appendChild(d);
    });
    p.appendChild(b);

    // sub-tabs
    var tl = el('div', 'subtabs'); tl.setAttribute('role', 'tablist'); tl.setAttribute('aria-label', 'Models');
    [['inst', 'On the Pocket'], ['store', 'Store'], ['import', 'Import from Hugging Face']].forEach(function (x) {
      var t = btn(x[1]); t.id = 'msub-' + x[0]; t.setAttribute('role', 'tab'); t.setAttribute('aria-controls', 'mp-' + x[0]);
      t.appendChild(el('span', 'n')); t.lastChild.id = 'msub-' + x[0] + '-n';
      t.addEventListener('click', function () { showSub(x[0], true); });
      t.addEventListener('keydown', function (e) {
        var order = ['inst', 'store', 'import'], i = order.indexOf(x[0]);
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
          e.preventDefault();
          var n = order[(i + (e.key === 'ArrowRight' ? 1 : 2)) % 3];
          showSub(n, true); document.getElementById('msub-' + n).focus();
        }
      });
      tl.appendChild(t);
    });
    p.appendChild(tl);
    ['inst', 'store', 'import'].forEach(function (k) {
      var pane = el('div', 'mpane'); pane.id = 'mp-' + k; pane.setAttribute('role', 'tabpanel'); pane.setAttribute('aria-labelledby', 'msub-' + k);
      p.appendChild(pane);
    });

    // On the Pocket
    var pane = document.getElementById('mp-inst');
    var bar = el('div', 'toolbar');
    var q = el('input'); q.type = 'search'; q.id = 'inst-q'; q.placeholder = 'Filter models  ( / )'; q.setAttribute('aria-label', 'Filter installed models'); q.autocomplete = 'off';
    q.addEventListener('input', function () { ui.q = q.value.trim().toLowerCase(); renderInstalled(); });
    bar.appendChild(q);
    var chips = el('div', 'chips'); chips.id = 'inst-show'; chips.setAttribute('role', 'group'); chips.setAttribute('aria-label', 'Show');
    [['all', 'All'], ['mem', 'In memory'], ['disk', 'On disk'], ['upd', 'Update available']].forEach(function (x) {
      var c = btn(x[1], null, 'show:' + x[0]); c.setAttribute('data-show', x[0]);
      c.appendChild(el('span', 'n'));
      c.addEventListener('click', function () { ui.show = x[0]; save(); renderInstalled(); });
      chips.appendChild(c);
    });
    bar.appendChild(chips);
    var sel = el('select'); sel.id = 'inst-type'; sel.setAttribute('aria-label', 'Type');
    sel.addEventListener('change', function () { ui.type = sel.value; save(); renderInstalled(); });
    bar.appendChild(sel);
    bar.appendChild(el('span', 'total')); bar.lastChild.id = 'inst-total';
    var ua = btn('Update all'); ua.id = 'update-all'; ua.hidden = true; bar.appendChild(ua);
    pane.appendChild(bar);
    var h2 = el('h2', 'sr-only'); h2.id = 'h-inst'; h2.textContent = 'Installed on device'; pane.appendChild(h2);
    var mn = el('p', 'note'); mn.id = 'models-note'; mn.setAttribute('aria-live', 'polite'); pane.appendChild(mn);
    var t2 = el('table'); t2.id = 'inst-t'; t2.setAttribute('aria-labelledby', 'h-inst');
    t2.appendChild(el('thead'));
    var tb = el('tbody'); tb.id = 'inst-m'; t2.appendChild(tb);
    pane.appendChild(t2);
    pane.appendChild(el('p', 'note', 'Memory is what a model takes in the Pocket\'s NPU memory once loaded. ··· holds Update, Benchmark and Delete; a model in memory cannot be deleted. Press / to filter.'));

    // update confirmation (native dialog: Escape cancels, focus returns to the opener)
    var d = el('dialog'); d.id = 'update-dialog'; d.setAttribute('aria-labelledby', 'update-title');
    var dt = el('h2'); dt.id = 'update-title'; d.appendChild(dt);
    var db = el('div'); db.id = 'update-body'; d.appendChild(db);
    var acts = el('div', 'actions');
    var cancel = btn('Cancel'); cancel.id = 'update-cancel'; acts.appendChild(cancel);
    var ok = btn('Delete and download', 'primary'); ok.id = 'update-ok'; acts.appendChild(ok);
    d.appendChild(acts);
    p.appendChild(d);

    // make-room confirmation
    var r = el('dialog'); r.id = 'room-dialog'; r.setAttribute('aria-labelledby', 'room-title');
    var rt = el('h2'); rt.id = 'room-title'; r.appendChild(rt);
    var rb = el('div'); rb.id = 'room-body'; r.appendChild(rb);
    var ra = el('div', 'actions');
    var rc = btn('Cancel'); rc.id = 'room-cancel'; rc.addEventListener('click', function () { r.close(); }); ra.appendChild(rc);
    var ro = btn('Unload and load', 'primary'); ro.id = 'room-ok'; ra.appendChild(ro);
    r.appendChild(ra);
    p.appendChild(r);

    built = true;
    showSub(ui.sub, false);
    return p;
  }

  function pane(k) { build(); return document.getElementById('mp-' + k); }
  function showSub(k, remember) {
    if (['inst', 'store', 'import'].indexOf(k) < 0) k = 'inst';
    ui.sub = k; if (remember) save();
    if (preview) setPreview(null);
    ['inst', 'store', 'import'].forEach(function (x) {
      var t = document.getElementById('msub-' + x), pn = document.getElementById('mp-' + x);
      if (!t || !pn) return;
      t.setAttribute('aria-selected', x === k ? 'true' : 'false');
      t.tabIndex = x === k ? 0 : -1;
      pn.hidden = x !== k;
    });
  }
  function setCount(k, n) { var e = document.getElementById('msub-' + k + '-n'); if (e) e.textContent = n == null ? '' : String(n); }

  /* ---- the rows: one per installed model, with its live state ---- */
  function rows() {
    var care = last.careModels && Array.isArray(last.careModels.models) ? last.careModels.models : null;
    var byId = {}; (care || []).forEach(function (a) { byId[a.id] = a; });
    var base = last.store && last.store.ok ? last.store.models : (care || []).map(function (a) {
      return { id: a.id, name: a.display_name, type: a.type, status: a.status, size: a.total_size, npu: a.npu_usage };
    });
    // The device's plain list leaves out what it is still downloading: add
    // those from the list that includes them, so a download shows here too.
    if (care && last.store && last.store.ok) {
      var have = {}; base.forEach(function (m) { have[m.id] = true; });
      base = base.concat(care.filter(function (a) { return a.status === 'downloading' && !have[a.id]; }).map(function (a) {
        return { id: a.id, name: a.display_name, type: a.type, status: a.status, size: a.total_size, npu: a.npu_usage };
      }));
    }
    var run = {}; running().forEach(function (r) { run[r.id] = r; });
    var tasks = (last.careState && last.careState.tasks) || [];
    return base.map(function (m) {
      var a = byId[m.id] || null, r = run[m.id] || null;
      var name = m.name || (a && a.display_name) || h.shortName(m.id);
      var inMem = !!(m.status === 'running' || (a && a.inMemory) || r);
      if (/ed$/.test(ops[m.id] || '') && Date.now() - opsAt[m.id] > 20000) delete ops[m.id];
      if (ops[m.id] === 'loaded') { if (inMem) delete ops[m.id]; else inMem = true; }
      if (ops[m.id] === 'unloaded') { if (!inMem) delete ops[m.id]; else inMem = false; }
      var task = tasks.filter(function (t) { return t.kind === 'update' && t.label === h.shortName(m.id) && /^(running|queued|waiting)$/.test(t.state); })[0];
      var state = 'disk', progress = null;
      if (task) state = 'updating';
      else if (a && a.status === 'downloading') { state = 'downloading'; progress = a.progress || 0; }
      else if (ops[m.id] === 'unload') state = 'unloading';
      else if (r && r.status === 'loading' && (r.progress || 0) < 100) { state = 'loading'; progress = r.progress || 0; }
      else if (ops[m.id] === 'load' && !inMem) state = 'loading';
      else if (inMem) state = 'mem';
      else if (fails[m.id]) state = 'failed';
      var npu = m.npu != null ? m.npu : a && a.npu_usage != null ? a.npu_usage : r && r.npu ? r.npu : null;
      return {
        id: m.id, name: name, m: m, a: a, task: task, tags: h.useTags(m),
        size: m.size || (a && a.total_size) || 0, npu: npu,
        version: a && a.version || '', update: !!(a && a.need_update),
        inMem: inMem && state !== 'loading', state: state, progress: progress,
      };
    });
  }
  var RANK = { mem: 0, unloading: 1, loading: 2, updating: 3, downloading: 4, failed: 5, disk: 6 };
  function sortRows(list) {
    var k = ui.sort.key, dir = ui.sort.dir;
    function v(x) {
      if (k === 'type') return x.tags[0] || '';
      if (k === 'size') return x.size;
      if (k === 'mem') return x.npu == null ? -1 : x.npu;
      if (k === 'version') return x.version;
      if (k === 'status') return RANK[x.state];
      return x.name.toLowerCase();
    }
    return list.slice().sort(function (a, b) {
      var va = v(a), vb = v(b);
      var c = typeof va === 'number' ? va - vb : String(va).localeCompare(String(vb));
      return c * dir || a.name.toLowerCase().localeCompare(b.name.toLowerCase());
    });
  }

  /* ---- budget bar ---- */
  function renderBudget(all) {
    if (!document.getElementById('bud-npu')) return;
    var seg = document.getElementById('bud-npu'), v = document.getElementById('bud-npu-v'), lg = document.getElementById('bud-npu-l');
    seg.textContent = '';
    var s = last.metrics && last.metrics.sys, n = s && s.npus && s.npus[0];
    var mem = all.filter(function (x) { return x.inMem || x.state === 'loading' || x.state === 'unloading'; });
    var used = mem.reduce(function (t, x) { return t + (x.npu || 0); }, 0);
    if (n && n.memory_total_mb) used = Math.max(used, n.memory_used_mb / n.memory_total_mb * 100);
    var free = Math.max(0, 100 - used);
    v.textContent = (n && n.memory_total_mb ? h.fmtBytes(n.memory_used_mb * MB) + ' of ' + h.fmtBytes(n.memory_total_mb * MB) + ' used · ' + fmtMem(free) + ' free' : Math.round(used) + '% used');
    var pv = preview ? all.filter(function (x) { return x.id === preview && !x.inMem; })[0] : null;
    mem.forEach(function (x) {
      var i = el('i', x.state === 'loading' ? 'loading' : null);
      i.style.width = Math.max(0.5, x.npu || 0) + '%';
      i.title = x.name + ' · ' + fmtMem(x.npu);
      seg.appendChild(i);
    });
    if (pv && pv.npu != null) {
      var w = el('i', pv.npu > free ? 'preview over' : 'preview');
      w.style.width = Math.min(pv.npu, free) + '%';
      seg.appendChild(w);
    }
    var parts = mem.map(function (x) { return x.name + ' ' + fmtMem(x.npu); });
    seg.setAttribute('aria-label', 'NPU memory: ' + (parts.length ? parts.join(', ') : 'nothing loaded') + '; ' + fmtMem(free) + ' free');
    lg.textContent = '';
    if (pv && pv.npu != null) {
      if (pv.npu <= free) lg.appendChild(el('span', null, pv.name + ' needs ' + fmtMem(pv.npu) + ': it fits.'));
      else lg.appendChild(el('span', 'warn', pv.name + ' needs ' + fmtMem(pv.npu) + ', ' + fmtMem(free) + ' free: the Pocket will unload a model to make room (you confirm first).'));
    } else lg.textContent = parts.length ? parts.join(' · ') : 'Nothing in memory.';

    var dseg = document.getElementById('bud-disk'), dv = document.getElementById('bud-disk-v'), dl = document.getElementById('bud-disk-l');
    dseg.textContent = '';
    var d = s && s.disk;
    var dls = all.filter(function (x) { return x.state === 'downloading'; });
    var done = all.filter(function (x) { return x.state !== 'downloading'; });
    var onDisk = done.reduce(function (t, x) { return t + (x.size || 0); }, 0);
    if (d && d.total_bytes) {
      dv.textContent = h.fmtBytes(d.total_bytes - d.used_bytes) + ' free of ' + h.fmtBytes(d.total_bytes);
      var di = el('i'); di.style.width = (d.used_bytes / d.total_bytes * 100) + '%'; dseg.appendChild(di);
      dseg.setAttribute('aria-label', 'Disk: ' + dv.textContent);
    } else { dv.textContent = '—'; dseg.setAttribute('aria-label', 'Disk: not read yet'); }
    // Downloads in progress are named here, above the sub-tabs, so they are
    // in view from any tab without scrolling.
    dl.textContent = done.length + ' models · ' + h.fmtBytes(onDisk);
    if (dls.length) {
      dl.appendChild(document.createTextNode(' · '));
      dl.appendChild(el('span', 'warn', 'Downloading ' + dls.map(function (x) {
        return x.name + ' ' + h.progressPct(x.progress);
      }).join(', ')));
    }
  }

  /* ---- On the Pocket ---- */
  function renderInstalled() {
    build();
    var active = document.activeElement, keepKey = active && active.getAttribute ? active.getAttribute('data-k') : null;
    var all = rows();
    renderBudget(all);
    setCount('inst', all.length);

    var counts = { all: all.length, mem: 0, disk: 0, upd: 0 };
    all.forEach(function (x) { if (x.inMem) counts.mem++; else if (x.state !== 'downloading') counts.disk++; if (x.update) counts.upd++; });
    if (ui.show === 'upd' && !counts.upd) ui.show = 'all';
    var chips = document.getElementById('inst-show').children;
    for (var i = 0; i < chips.length; i++) {
      var k = chips[i].getAttribute('data-show');
      chips[i].setAttribute('aria-pressed', ui.show === k ? 'true' : 'false');
      chips[i].lastChild.textContent = String(counts[k]);
      chips[i].hidden = k === 'upd' && !counts.upd; // nothing to update: no chip
    }
    var sel = document.getElementById('inst-type');
    var types = []; all.forEach(function (x) { if (x.tags[0] && types.indexOf(x.tags[0]) < 0) types.push(x.tags[0]); });
    types.sort();
    if (sel.children.length !== types.length + 1) {
      sel.textContent = '';
      var o0 = el('option', null, 'All types'); o0.value = ''; sel.appendChild(o0);
      types.forEach(function (t) { var o = el('option', null, t); o.value = t; sel.appendChild(o); });
    }
    sel.value = types.indexOf(ui.type) >= 0 ? ui.type : '';

    var updatable = all.filter(function (x) { return x.update && x.a; }).map(function (x) { return x.a; });
    var ua = document.getElementById('update-all');
    ua.hidden = updatable.length < 2;
    ua.textContent = 'Update all (' + updatable.length + ')';

    var shown = all.filter(function (x) {
      if (ui.show === 'mem' && !x.inMem) return false;
      if (ui.show === 'disk' && (x.inMem || x.state === 'downloading')) return false;
      if (ui.show === 'upd' && !x.update) return false;
      if (ui.type && x.tags[0] !== ui.type) return false;
      if (ui.q && (x.name + ' ' + x.id).toLowerCase().indexOf(ui.q) < 0) return false;
      return true;
    });
    document.getElementById('inst-total').textContent = (shown.length === all.length ? all.length + ' models' : shown.length + ' of ' + all.length + ' shown');

    var t = document.getElementById('inst-t');
    var cols = [{ t: 'Model', key: 'name' }, { t: 'Type', key: 'type' }, { t: 'Size', key: 'size', right: 1, desc: 1 },
      { t: 'Memory', key: 'mem', right: 1, desc: 1 }, { t: 'Version', key: 'version', desc: 1 }, { t: 'Status', key: 'status' }, { t: '', right: 1 }];
    t.replaceChild(sortHead(cols, ui.sort, function () { save(); renderInstalled(); }), t.firstChild);

    var tb = document.getElementById('inst-m');
    tb.textContent = '';
    if (!all.length) {
      oneRow(tb, 7, (last.store && last.store.error) ? 'Not available: the list is read from the Pocket (' + last.store.error + ').' : last.store ? 'No models on the Pocket: download one from the Store.' : 'Reading the list from the Pocket…');
    } else if (!shown.length) {
      var tr0 = oneRow(tb, 7, 'No model matches these filters. ');
      var clr = btn('Clear filters', 'link');
      clr.addEventListener('click', function () { ui.show = 'all'; ui.type = ''; ui.q = ''; document.getElementById('inst-q').value = ''; save(); renderInstalled(); });
      tr0.firstChild.appendChild(clr);
    }
    var sorted = sortRows(shown);
    var free = 100 - all.filter(function (x) { return x.inMem || x.state === 'loading'; }).reduce(function (s, x) { return s + (x.npu || 0); }, 0);
    // Downloads in progress get their own group, first, so they are in view
    // without scrolling (they are not on the disk yet).
    var dl = function (x) { return x.state === 'downloading'; };
    var groups = [['Downloading', sorted.filter(dl)],
      ['In memory', sorted.filter(function (x) { return !dl(x) && (x.inMem || x.state === 'unloading'); })],
      ['On disk', sorted.filter(function (x) { return !dl(x) && !(x.inMem || x.state === 'unloading'); })]];
    groups.forEach(function (g) {
      if (!g[1].length) return;
      var gr = el('tr', 'grp'); var gh = el('th'); gh.setAttribute('colspan', 7); gh.setAttribute('scope', 'colgroup');
      var known = g[1].filter(function (x) { return x.npu != null; });
      var memSum = g[0] === 'In memory' && known.length ? ' · ' + fmtMem(known.reduce(function (s, x) { return s + x.npu; }, 0)) : '';
      gh.textContent = g[0] + ' · ' + g[1].length + memSum; gr.appendChild(gh); tb.appendChild(gr);
      g[1].forEach(function (x) { tb.appendChild(row(x, free)); });
    });
    if (M3.store) M3.store.loadIcons(all.map(function (x) { return x.id; }));
    var care = last.careModels && Array.isArray(last.careModels.models);
    if (!care && last.careErr) oneRow(tb, 7, 'Versions and updates not available: ' + reason(last.careErr) + '.');
    if (keepKey) focusKey(keepKey);
  }
  function oneRow(tbody, colspan, text) {
    var tr = el('tr'), td = el('td', 'note', text); td.setAttribute('colspan', colspan);
    tr.appendChild(td); tbody.appendChild(tr); return tr;
  }

  function row(x, free) {
    var tr = el('tr', x.state === 'failed' ? 'fail' : null);
    tr.setAttribute('data-id', x.id);
    if (!x.inMem) {
      tr.addEventListener('mouseenter', function () { setPreview(x.id); });
      tr.addEventListener('mouseleave', function () { setPreview(null); });
      tr.addEventListener('focusin', function () { setPreview(x.id); });
      tr.addEventListener('focusout', function () { setPreview(null); });
    }
    var name = el('td', 'name'); name.title = x.id;
    if (M3.store) name.appendChild(M3.store.iconEl(x.id));
    var nm = el('span', 'nm', x.name);
    name.appendChild(nm);
    if (x.state === 'failed') name.appendChild(el('span', 'reason', fails[x.id]));
    tr.appendChild(name);
    var use = el('td'); x.tags.forEach(function (t) { use.appendChild(el('span', 'tag', t)); }); tr.appendChild(use);
    tr.appendChild(el('td', 'right num', x.size ? h.fmtBytes(x.size) : '—'));
    var mem = el('td', 'right num', fmtMem(x.npu)); if (x.npu != null) mem.title = Math.round(x.npu) + '% of NPU memory'; tr.appendChild(mem);
    var ver = el('td', 'num ver', x.version ? h.fmtVersion(x.version) : '—');
    if (x.update && x.a && x.a.version_label) ver.appendChild(el('span', 'upd', ' → ' + h.fmtVersion(x.a.version_label)));
    tr.appendChild(ver);

    var s = el('td', 'state');
    if (x.state === 'mem') {
      s.appendChild(st('In memory', 'ok'));
      var lb = M3.bench && M3.bench.lastFor(x.id);
      if (lb && lb.tok_per_s != null) s.appendChild(el('span', 'hint', h.fmtInt(lb.tok_per_s) + ' tok/s'));
    } else if (x.state === 'loading') s.appendChild(bar('Loading', x.progress));
    else if (x.state === 'unloading') s.appendChild(bar('Unloading', null));
    else if (x.state === 'downloading') s.appendChild(bar('Downloading', x.progress));
    else if (x.state === 'updating') s.appendChild(st('Updating' + (x.task.step && x.task.steps ? ' · step ' + x.task.step + ' of ' + x.task.steps : ''), 'warn'));
    else if (x.state === 'failed') s.appendChild(st('Failed', 'bad'));
    else {
      s.appendChild(st('On disk', 'idle'));
      if (x.npu != null) s.appendChild(el('span', x.npu <= free ? 'hint' : 'hint warn', x.npu <= free ? 'fits' : 'needs room'));
    }
    tr.appendChild(s);

    var act = el('td', 'acts');
    var label = x.name, items = [];
    if (x.state === 'mem') {
      var ub = btn('Unload', null, 'unload:' + x.id); ub.setAttribute('aria-label', 'Unload ' + label);
      ub.addEventListener('click', function () { unload(x, ub); });
      act.appendChild(ub);
      var kind = M3.bench && M3.bench.kindOf(x.m);
      items.push({ t: kind ? 'Benchmark' : 'Benchmark (not for this type)', disabled: kind ? null : 'No benchmark for ' + (x.tags[0] || 'this type'),
        run: function (opener) { note('Benchmarking ' + label + '…'); M3.bench.run(x.id, kind, null).then(function (r) { note(label + ': ' + (r.tok_per_s == null ? '' : h.fmtInt(r.tok_per_s) + ' tok/s · ') + r.total_ms + ' ms.'); renderInstalled(); }, function (e) { note('Benchmark of ' + label + ' failed: ' + reason(e) + '.'); }); } });
    } else if (x.state === 'loading') {
      var sb = btn('Stop', null, 'stop:' + x.id); sb.setAttribute('aria-label', 'Stop loading ' + label);
      sb.addEventListener('click', function () { unload(x, sb); });
      act.appendChild(sb);
    } else if (x.state === 'downloading') {
      var cx = btn('Cancel', null, 'cancel:' + x.id); cx.setAttribute('aria-label', 'Cancel the download of ' + label);
      cx.addEventListener('click', function () { if (M3.store) M3.store.askCancel({ id: x.id, name: label }, cx); });
      act.appendChild(cx);
    } else if (x.state === 'disk' || x.state === 'failed') {
      var lbtn = btn(x.state === 'failed' ? 'Try again' : 'Load', null, 'load:' + x.id); lbtn.setAttribute('aria-label', 'Load ' + label);
      lbtn.addEventListener('click', function () { loadModel(x, lbtn); });
      act.appendChild(lbtn);
    } else if (x.state === 'unloading') {
      var wb = btn('Unload'); wb.disabled = true; wb.setAttribute('aria-busy', 'true'); act.appendChild(wb);
    }
    if (x.update && x.a && !x.task && x.state !== 'downloading') {
      items.unshift({ t: 'Update to ' + h.fmtVersion(x.a.version_label), run: function (opener) { askUpdate([x.a], x.inMem ? [x.id] : [], opener); } });
    }
    if (M3.store && !/^(mem|loading|unloading|downloading|updating)$/.test(x.state)) {
      items.push({ t: 'Delete…', run: function (opener) { M3.store.askDelete({ id: x.id, name: label, size: x.size }, opener); } });
    } else if (x.state === 'mem') items.push({ t: 'Delete…', disabled: 'Unload it first', run: function () {} });
    act.appendChild(menu(x.id, items, label));
    tr.appendChild(act);
    return tr;
  }
  function bar(word, pct) {
    var wrap = el('span', 'prog');
    wrap.appendChild(st(pct == null ? word + '…' : word + ' ' + h.progressPct(pct), 'warn'));
    var m = el('span', 'meter' + (pct == null ? ' ind' : '')); m.setAttribute('role', 'progressbar'); m.setAttribute('aria-label', word);
    if (pct != null) { m.setAttribute('aria-valuemin', '0'); m.setAttribute('aria-valuemax', '100'); m.setAttribute('aria-valuenow', String(Math.round(pct))); }
    var i = el('i'); i.style.width = (pct == null ? 30 : Math.max(0, Math.min(100, pct))) + '%'; m.appendChild(i);
    wrap.appendChild(m);
    return wrap;
  }
  function setPreview(id) {
    if (preview === id) return;
    preview = id;
    renderBudget(rows());
  }

  /* ---- Load / Unload ---- */
  function loadModel(x, b) {
    if (!window.m3 || !window.m3.invoke) return;
    delete fails[x.id];
    b.disabled = true; b.setAttribute('aria-busy', 'true');
    note('Asking the Pocket whether ' + x.name + ' fits…');
    window.m3.invoke('m3:device:fit', { id: x.id }).then(function (plan) {
      b.disabled = false; b.removeAttribute('aria-busy');
      note('');
      if (!plan || plan.fits || !(plan.evicts || []).length) return startLoad(x, []);
      askRoom(x, plan, b);
    }).catch(function (e) {
      b.disabled = false; b.removeAttribute('aria-busy');
      note('Could not ask the Pocket about ' + x.name + ': ' + reason(e) + '.');
    });
  }
  function askRoom(x, plan, opener) {
    var d = document.getElementById('room-dialog'), body = document.getElementById('room-body');
    var all = rows(), byId = {}; all.forEach(function (r) { byId[r.id] = r; });
    document.getElementById('room-title').textContent = 'Make room for ' + x.name + '?';
    body.textContent = '';
    body.appendChild(el('p', null, 'It needs ' + fmtMem(plan.npuRequired) + ' of NPU memory; ' + fmtMem(plan.npuAvailable) + ' is free. To make room the Pocket will unload:'));
    var t = el('table'), th = el('thead'), tr = el('tr');
    [['Model'], ['Type'], ['Frees', 1]].forEach(function (c) { tr.appendChild(el('th', c[1] ? 'right' : '', c[0])); });
    th.appendChild(tr); t.appendChild(th);
    var tb = el('tbody'), frees = 0;
    plan.evicts.forEach(function (id) {
      var r = byId[id] || { name: h.shortName(id), tags: [], npu: null };
      frees += r.npu || 0;
      var row = el('tr');
      row.appendChild(el('td', 'name', r.name));
      row.appendChild(el('td', null, r.tags[0] || '—'));
      row.appendChild(el('td', 'right num', fmtMem(r.npu)));
      tb.appendChild(row);
    });
    t.appendChild(tb); body.appendChild(t);
    var after = plan.npuAvailable != null && plan.npuRequired != null ? plan.npuAvailable + frees - plan.npuRequired : null;
    body.appendChild(el('p', 'note', (after != null && after >= 0 ? 'After loading: ' + fmtMem(after) + ' free. ' : '') + 'Nothing is deleted: you can load ' + (plan.evicts.length > 1 ? 'them' : 'it') + ' again later.'));
    document.getElementById('room-ok').onclick = function () { d.close(); startLoad(x, plan.evicts); };
    d.onclose = function () { setPreview(null); if (opener && opener.focus) opener.focus(); };
    d.showModal();
    document.getElementById('room-cancel').focus();
  }
  function startLoad(x, evicts) {
    ops[x.id] = 'load';
    evicts.forEach(function (id) { ops[id] = 'unload'; });
    renderInstalled();
    var chain = Promise.resolve();
    evicts.forEach(function (id) {
      chain = chain.then(function () { return window.m3.invoke('m3:device:unload', { id: id }); })
        .then(function () { mark(id, 'unloaded'); }, function (e) { delete ops[id]; throw e; });
    });
    chain.then(function () { return window.m3.invoke('m3:device:load', { id: x.id }); })
      .then(function () { mark(x.id, 'loaded'); note(x.name + ' is in memory.'); },
        function (e) { delete ops[x.id]; fails[x.id] = 'Could not load: ' + reason(e) + '.'; })
      .then(function () { pollAll(); M3.bus.emit('readnow'); });
  }
  function unload(x, b) {
    if (!window.m3 || !window.m3.invoke) return;
    ops[x.id] = 'unload'; b.disabled = true;
    renderInstalled();
    window.m3.invoke('m3:device:unload', { id: x.id }).then(function () { mark(x.id, 'unloaded'); note(''); },
      function (e) { delete ops[x.id]; note(x.name + ' was not unloaded: ' + reason(e) + '.'); })
      .then(function () { pollAll(); M3.bus.emit('readnow'); });
  }

  /* ---- update confirmation (design §4 "Update one model", §5 copy) ---- */
  function fire(ch, args, b) {
    if (!window.m3 || !window.m3.invoke) return;
    if (b) b.disabled = true;
    window.m3.invoke(ch, args).then(function () { pollAll(); })
      .catch(function (e) { if (b) b.disabled = false; note('Update failed: ' + reason(e) + '.'); });
  }
  function askUpdate(list, inMemoryIds, opener) {
    var d = document.getElementById('update-dialog');
    var body = document.getElementById('update-body');
    body.textContent = '';
    var many = list.length > 1;
    document.getElementById('update-title').textContent = many ? 'Update ' + list.length + ' models, one at a time?' : h.updateQuestion(list[0]);
    body.appendChild(el('p', null, 'Tiiny ships an update as a new model: the installed version is deleted first, then the new one is downloaded. Until the download ends the model cannot be used.'));
    list.forEach(function (m) {
      if (many) body.appendChild(el('h3', null, (m.display_name || h.shortName(m.id)) + ' · ' + h.fmtVersion(m.version) + ' → ' + h.fmtVersion(m.version_label)));
      if (m.update_title || m.update_desc) body.appendChild(el('blockquote', 'note', (m.update_title ? m.update_title + ' — ' : '') + (m.update_desc || '')));
      var ol = el('ol');
      h.updateSteps(m, inMemoryIds.indexOf(m.id) >= 0).forEach(function (s) {
        ol.appendChild(el('li', s.skip ? 'note' : null, s.text + (s.skip ? ' (skipped: not in memory)' : '')));
      });
      body.appendChild(ol);
    });
    var outs = ((last.careState && last.careState.outages) || []).filter(function (o) { return o.lost > Date.now() - 864e5; }).length;
    body.appendChild(el('p', 'note', 'Keep the Pocket on wall power. If the power drops during the update, it continues from the same step when the device answers again' + (outs ? ' (' + outs + ' outage' + (outs > 1 ? 's' : '') + ' in the last 24 h).' : '.')));
    document.getElementById('update-ok').onclick = function () {
      d.close();
      if (many) fire('m3:device:updateAll', {}, opener);
      else fire('m3:device:update', { id: list[0].id }, opener);
    };
    d.onclose = function () { if (opener && opener.focus) opener.focus(); };
    d.showModal();
  }

  function pollAll() {
    if (!window.m3 || !window.m3.invoke) return;
    window.m3.invoke('m3:store').then(function (r) {
      last.store = { ok: true, models: Array.isArray(r) ? r : [] }; renderInstalled();
    }).catch(function (e) { last.store = { ok: false, error: String(e.message || e) }; renderInstalled(); });
    window.m3.invoke('m3:device:models').then(function (m) {
      last.careModels = m || null; last.careErr = null; renderInstalled();
    }).catch(function (e) { last.careModels = null; last.careErr = e; renderInstalled(); });
  }

  function init() {
    build(); renderInstalled();
    pollAll();
    setInterval(pollAll, 60000);
    M3.bus.on('care', function (c) {
      var was = running().map(function (r) { return r.id + r.status; }).join();
      last.careState = c; renderInstalled();
      if (was !== running().map(function (r) { return r.id + r.status; }).join()) pollAll(); // memory changed: re-read the list
    });
    M3.bus.on('metrics', function (m) { var first = !last.metrics; last.metrics = m; if (first) renderInstalled(); else renderBudget(rows()); });
    document.getElementById('update-all').addEventListener('click', function () {
      var care = (last.careModels && last.careModels.models) || [];
      askUpdate(care.filter(function (a) { return a.need_update; }), running().map(function (r) { return r.id; }), this);
    });
    document.getElementById('update-cancel').addEventListener('click', function () { document.getElementById('update-dialog').close(); });
    M3.bus.on('tab', function (id) { if (id === 'tab-models') pollAll(); });
    document.addEventListener('click', function () { if (openMenu) { openMenu = null; renderInstalled(); } });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && openMenu) { var id = openMenu; openMenu = null; renderInstalled(); focusKey('menu:' + id); return; }
      var p = document.getElementById('p-models');
      if (e.key !== '/' || !p || p.hidden) return;
      var tag = (e.target && e.target.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      var f = document.getElementById(ui.sub === 'store' ? 'store-q' : ui.sub === 'inst' ? 'inst-q' : 'imp-url');
      if (f) { e.preventDefault(); f.focus(); }
    });
  }

  return { init: init, refresh: pollAll, panel: build, pane: pane, show: showSub, setCount: setCount, sortHead: sortHead,
    rerender: renderInstalled, _last: last, _ui: ui, _ops: ops, _fails: fails };
})();
