/* M3 Device — Models tab: "what the device can run" (design §3 "Models").
 *
 * What is in memory now (live state, Unload, Benchmark) is the single
 * In memory table of Status › Right now; this tab is the device disk.
 *
 *   · Installed on     — the device store. Base = m3:store (installed: size,
 *   device              type). When the care engine is present, m3:device:models
 *                        adds version and update state. The PC updates these;
 *                        it does not load them from here.
 *
 * Update / Update all go through m3:device:* and fail soft (the button
 * re-enables, a note says why: h.ipcReason). No fake state is shown.
 */
window.M3 = window.M3 || {};
M3.models = (function () {
  var h = M3.h;
  var last = { store: null, careModels: null, careErr: null };
  var built = false;

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function st(word, cls) { return el('span', 'st ' + (cls || 'idle'), word); }
  function fire(ch, args, btn) {
    if (!window.m3 || !window.m3.invoke) return;
    if (btn) btn.disabled = true;
    window.m3.invoke(ch, args).then(function () { pollAll(); })
      .catch(function (e) {
        if (btn) btn.disabled = false;
        var n = document.getElementById('models-note');
        if (n) n.textContent = 'Update failed: ' + h.ipcReason(e).text + '.';
      });
  }

  function thead(cols) {
    var thead = el('thead'), tr = document.createElement('tr');
    cols.forEach(function (c) { var th = el('th', c.right ? 'right' : ''); th.textContent = c.t; tr.appendChild(th); });
    thead.appendChild(tr); return thead;
  }
  function build() {
    var p = document.getElementById('p-models');
    if (built) return p;
    p.textContent = '';
    p.appendChild(el('p', 'note', 'What is on the device disk. From here the PC updates and deletes models, downloads new ones from the store and imports them from Hugging Face; what is in memory now (unload, benchmark) is in Status › Right now.'));

    var s2 = el('section');
    var sh = el('div', 'sec-head');
    var h2 = el('h2'); h2.id = 'h-inst'; h2.textContent = 'Installed on device (0)'; sh.appendChild(h2);
    sh.appendChild(el('span', 'spacer'));
    var ua = el('button', null, 'Update all'); ua.type = 'button'; ua.id = 'update-all'; ua.hidden = true; sh.appendChild(ua);
    s2.appendChild(sh);
    var mn = el('p', 'note'); mn.id = 'models-note'; mn.setAttribute('aria-live', 'polite'); s2.appendChild(mn);
    var t2 = el('table'); t2.setAttribute('aria-labelledby', 'h-inst');
    t2.appendChild(thead([{ t: 'Model' }, { t: 'Size', right: 1 }, { t: 'Use' }, { t: 'Version' }, { t: 'Status' }, { t: '', right: 1 }]));
    t2.appendChild(el('tbody'));
    t2.querySelector('tbody').id = 'inst-m';
    s2.appendChild(t2); p.appendChild(s2);

    // update confirmation (native dialog: Escape cancels, focus returns to the opener)
    var d = el('dialog'); d.id = 'update-dialog'; d.setAttribute('aria-labelledby', 'update-title');
    var dt = el('h2'); dt.id = 'update-title'; d.appendChild(dt);
    var db = el('div'); db.id = 'update-body'; d.appendChild(db);
    var acts = el('div', 'actions');
    var cancel = el('button', null, 'Cancel'); cancel.type = 'button'; cancel.id = 'update-cancel'; acts.appendChild(cancel);
    var ok = el('button', 'primary', 'Delete and download'); ok.type = 'button'; ok.id = 'update-ok'; acts.appendChild(ok);
    d.appendChild(acts);
    p.appendChild(d);

    built = true;
    return p;
  }
  function oneRow(tbody, colspan, text, cls) {
    var tr = document.createElement('tr');
    var td = el('td', cls || 'note'); td.setAttribute('colspan', colspan); td.textContent = text;
    tr.appendChild(td); tbody.appendChild(tr); return tr;
  }

  /* ---- Installed on device ----
   * Names, sizes and types from m3:store; version, update and download state
   * from m3:device:models (InstalledModel, docs/design/device-contract.md). */
  function renderInstalled() {
    build();
    var tb = document.getElementById('inst-m');
    var head = document.getElementById('h-inst');
    tb.textContent = '';
    var care = last.careModels && Array.isArray(last.careModels.models) ? last.careModels.models : null;
    var byId = {}; (care || []).forEach(function (a) { byId[a.id] = a; });
    var base = last.store && last.store.ok ? last.store.models : (care || []).map(function (a) {
      return { id: a.id, name: a.display_name, type: a.type, status: a.status, size: a.total_size };
    });
    var updatable = (care || []).filter(function (a) { return a.need_update; });
    head.textContent = 'Installed on device (' + base.length + (updatable.length ? ' · ' + updatable.length + ' with an update' : '') + ')';
    var all = document.getElementById('update-all');
    all.hidden = updatable.length < 2;
    all.textContent = 'Update all (' + updatable.length + ')';

    if (!base.length) {
      tb.appendChild(oneRow(tb, 6, (last.store && last.store.error) ? 'not available — the store is read from the device' : 'no models on the device'));
      return;
    }
    var tasks = (last.careState && last.careState.tasks) || [];
    base.forEach(function (m) {
      var a = byId[m.id] || null;
      var task = tasks.filter(function (t) { return t.kind === 'update' && t.label === h.shortName(m.id) && (t.state === 'running' || t.state === 'queued' || t.state === 'waiting'); })[0];
      var downloading = a && a.status === 'downloading';
      var running = m.status === 'running' || (a && a.inMemory);
      var tr = document.createElement('tr');
      var name = el('td', 'name'); name.title = m.id;
      if (M3.store) name.appendChild(M3.store.iconEl(m.id));
      name.appendChild(el('span', 'nm', m.name || h.shortName(m.id)));
      tr.appendChild(name);
      var sz = m.size || (a && a.total_size);
      tr.appendChild(el('td', 'right num', sz ? h.fmtBytes(sz) : '—'));
      var use = el('td'); h.useTags(m).forEach(function (t) { use.appendChild(el('span', 'tag', t)); }); tr.appendChild(use);
      var ver = el('td', 'num', a && a.version ? h.fmtVersion(a.version) + (a.need_update && a.version_label ? ' → ' + h.fmtVersion(a.version_label) : '') : '—');
      tr.appendChild(ver);
      var status = el('td', 'state');
      if (task) {
        status.appendChild(st(task.state === 'running' ? 'Updating' : 'Queued', 'warn'));
        if (task.step && task.steps) status.appendChild(document.createTextNode(' step ' + task.step + ' of ' + task.steps));
      } else if (downloading) {
        if (M3.store) status.appendChild(M3.store.progressEl('Downloading', a.progress || 0));
        else status.appendChild(st('Downloading ' + Math.round(a.progress || 0) + '%', 'warn'));
      } else status.appendChild(st(running ? 'In memory' : 'Installed', running ? 'ok' : 'idle'));
      tr.appendChild(status);
      var act = el('td', 'right');
      if (!task && !downloading && !running && M3.store) {
        var del = el('button', 'del', 'Delete'); del.type = 'button';
        del.setAttribute('aria-label', 'Delete ' + (m.name || h.shortName(m.id)));
        del.addEventListener('click', function () { M3.store.askDelete({ id: m.id, name: m.name || h.shortName(m.id), size: sz }, del); });
        act.appendChild(del);
      }
      if (a && a.need_update && !task) {
        var ub = el('button', null, 'Update'); ub.type = 'button'; ub.className = 'primary';
        ub.addEventListener('click', function () { askUpdate([a], running ? [a.id] : [], ub); });
        act.appendChild(ub);
      }
      tr.appendChild(act);
      tb.appendChild(tr);
    });
    if (M3.store) M3.store.loadIcons(base.map(function (m) { return m.id; }));
    if (base.some(function (m) { return m.status === 'running'; })) tb.appendChild(oneRow(tb, 6, 'A model in memory cannot be deleted: unload it first in Status › Right now.'));
    if (!care) tb.appendChild(oneRow(tb, 6, 'Versions and updates not available: ' + (last.careErr ? h.ipcReason(last.careErr).text : 'not read yet') + '.'));
  }

  /* ---- update confirmation (design §4 "Update one model", §5 copy) ---- */
  function askUpdate(list, inMemoryIds, opener) {
    var d = document.getElementById('update-dialog');
    var body = document.getElementById('update-body');
    body.textContent = '';
    var many = list.length > 1;
    document.getElementById('update-title').textContent = many ? 'Update ' + list.length + ' models, one at a time?' : h.updateQuestion(list[0]);
    body.appendChild(el('p', null, 'Tiiny ships an update as a new model: the installed version is deleted first, then the new one is downloaded. Until the download ends the model cannot be used.'));
    list.forEach(function (m) {
      if (many) body.appendChild(el('h3', null, (m.display_name || h.shortName(m.id)) + ' · ' + h.fmtVersion(m.version) + ' → ' + h.fmtVersion(m.version_label)));
      if (m.update_title || m.update_desc) {
        var q = el('blockquote', 'note', (m.update_title ? m.update_title + ' — ' : '') + (m.update_desc || ''));
        body.appendChild(q);
      }
      var ol = el('ol');
      h.updateSteps(m, inMemoryIds.indexOf(m.id) >= 0).forEach(function (s) {
        ol.appendChild(el('li', s.skip ? 'note' : null, s.text + (s.skip ? ' (skipped: not in memory)' : '')));
      });
      body.appendChild(ol);
    });
    var outs = ((last.careState && last.careState.outages) || []).filter(function (o) { return o.lost > Date.now() - 864e5; }).length;
    body.appendChild(el('p', 'note', 'Keep the Pocket on wall power. If the power drops during the update, it continues from the same step when the device answers again' + (outs ? ' (' + outs + ' outage' + (outs > 1 ? 's' : '') + ' in the last 24 h).' : '.')));
    var ok = document.getElementById('update-ok');
    ok.onclick = function () {
      d.close();
      if (many) fire('m3:device:updateAll', {}, opener);
      else fire('m3:device:update', { id: list[0].id }, opener);
    };
    d.onclose = function () { if (opener && opener.focus) opener.focus(); };
    d.showModal();
  }

  function render() { renderInstalled(); }

  function pollAll() {
    if (window.m3 && window.m3.invoke) {
      window.m3.invoke('m3:store').then(function (r) {
        last.store = { ok: true, models: Array.isArray(r) ? r : [] }; render();
      }).catch(function (e) { last.store = { ok: false, error: String(e.message || e) }; render(); });
      window.m3.invoke('m3:device:models').then(function (m) {
        last.careModels = m || null; last.careErr = null; render();
      }).catch(function (e) { last.careModels = null; last.careErr = e; render(); });
    }
  }

  function init() {
    build(); render();
    pollAll();
    setInterval(pollAll, 60000);
    M3.bus.on('care', function (c) { last.careState = c; renderInstalled(); });
    document.getElementById('update-all').addEventListener('click', function () {
      var care = (last.careModels && last.careModels.models) || [];
      var run = ((last.careState && last.careState.running) || []).map(function (r) { return r.id; });
      askUpdate(care.filter(function (a) { return a.need_update; }), run, this);
    });
    document.getElementById('update-cancel').addEventListener('click', function () { document.getElementById('update-dialog').close(); });
    M3.bus.on('tab', function (id) { if (id === 'tab-models') pollAll(); });
  }

  return { init: init, refresh: pollAll, panel: build, rerender: renderInstalled, _last: last };
})();
