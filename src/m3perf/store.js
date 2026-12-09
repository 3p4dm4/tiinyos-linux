/* M3 Device — Models tab, second half: the model store, Delete, and import
 * from Hugging Face (main side: src/m3_store.js, channels m3:device:store:*).
 *
 *   · Model store              — what Tiiny's store offers and is not on the
 *                                device yet: Download, then live progress and
 *                                Cancel. Free space from the device.
 *   · Delete (installed rows)  — asked here, refused by main for a model in
 *                                memory.
 *   · Import from Hugging Face — paste a link, the Pocket checks it and says
 *                                why not, or what it needs; then Import and the
 *                                job list (pause, resume, cancel).
 *
 * Device text goes in with textContent only. Polls every 4 s while something
 * downloads or imports, else every 60 s and when the tab is opened. */
window.M3 = window.M3 || {};
M3.store = (function () {
  var h = M3.h;
  var last = { cat: null, catErr: null, jobs: [], ins: null };
  var filter = { q: '', type: '', all: false };
  var timer = null;
  var ACTIVE_JOB = /^(queued|pending|running|downloading|converting|importing|preparing|resumed|in_progress|started|pause_requested)$/i;
  var PAUSED_JOB = /^paused$/i;
  var ENDED_JOB = /^(failed|error|cancelled|canceled)$/i;

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function st(word, cls) { return el('span', 'st ' + (cls || 'idle'), word); }
  function btn(text, cls) { var b = el('button', cls || null, text); b.type = 'button'; return b; }
  function call(ch, a, b) { return window.m3.invoke(ch, a, b); }
  function say(id, msg) { var n = document.getElementById(id); if (n) n.textContent = msg || ''; }
  function reason(e) { return h.ipcReason(e).text; }
  function installed(m) { return m.status === 'downloaded' || m.status === 'running'; }
  function byId(id) { return last.cat ? last.cat.models.filter(function (m) { return m.id === id; })[0] : null; }

  /* Model icons: data: URLs from main (m3:device:store:icons), asked once per
   * id. Until one arrives, or for a model without one, an empty square keeps
   * the names aligned. Icons identify the model; for a screen reader the name
   * next to it says it all, so alt is empty. */
  var icons = {}, asked = {};
  function iconEl(id) {
    var url = icons[id];
    if (url) { var img = el('img', 'micon'); img.alt = ''; img.src = url; img.width = 20; img.height = 20; return img; }
    var ph = el('span', 'micon'); ph.setAttribute('aria-hidden', 'true'); return ph;
  }
  function loadIcons(ids) {
    var want = ids.filter(function (id) { return id && !asked[id]; });
    if (!want.length || !window.m3 || !window.m3.invoke) return;
    want.forEach(function (id) { asked[id] = true; });
    call('m3:device:store:icons', want).then(function (got) {
      var any = false;
      Object.keys(got || {}).forEach(function (id) {
        if (typeof got[id] === 'string' && got[id].indexOf('data:image/') === 0) { icons[id] = got[id]; any = true; }
        else if (got[id] !== '') delete asked[id]; // not answered: ask again later
      });
      if (any) { renderStore(); M3.models.rerender(); }
    }).catch(function () { want.forEach(function (id) { delete asked[id]; }); });
  }
  /* A thin bar and the number, for downloads and imports. */
  function progressEl(word, pct) {
    var wrap = el('span', 'prog');
    wrap.appendChild(st(word, 'warn'));
    var m = el('span', 'meter'); m.setAttribute('role', 'progressbar');
    m.setAttribute('aria-valuemin', '0'); m.setAttribute('aria-valuemax', '100'); m.setAttribute('aria-valuenow', String(Math.round(pct)));
    m.setAttribute('aria-label', word);
    var i = el('i'); i.style.width = Math.max(0, Math.min(100, pct)) + '%'; m.appendChild(i);
    wrap.appendChild(m);
    wrap.appendChild(el('span', 'num', Math.round(pct) + '%'));
    return wrap;
  }

  /* ---- shared confirmation (native dialog: Escape cancels, focus returns) ---- */
  function confirmBox(title, lines, okText, danger, opener, onOk) {
    var d = document.getElementById('store-dialog');
    document.getElementById('store-dialog-title').textContent = title;
    var body = document.getElementById('store-dialog-body');
    body.textContent = '';
    lines.forEach(function (l) { if (l) body.appendChild(el('p', null, l)); });
    var ok = document.getElementById('store-dialog-ok');
    ok.textContent = okText;
    ok.className = danger ? 'danger' : 'primary';
    ok.onclick = function () { d.close(); onOk(); };
    d.onclose = function () { if (opener && opener.focus) opener.focus(); };
    d.showModal();
  }

  function build() {
    var p = M3.models.panel();
    if (document.getElementById('store-dialog')) return;

    // Model store
    var s = el('section');
    var sh = el('div', 'sec-head');
    var h2 = el('h2'); h2.id = 'h-store'; h2.textContent = 'Model store'; sh.appendChild(h2);
    sh.appendChild(el('span', 'spacer'));
    var disk = el('span', 'note'); disk.id = 'store-disk'; sh.appendChild(disk);
    s.appendChild(sh);
    s.appendChild(el('p', 'note', 'Tiiny\'s model store, as the Pocket lists it. Download puts a model on the device disk; nothing is loaded until something uses it.'));
    var f = el('div', 'store-filter');
    var lq = el('label', null, 'Search '); var q = el('input'); q.type = 'search'; q.id = 'store-q'; q.autocomplete = 'off'; lq.appendChild(q); f.appendChild(lq);
    var lt = el('label', null, 'Type '); var sel = el('select'); sel.id = 'store-type'; lt.appendChild(sel); f.appendChild(lt);
    var la = el('label'); var cb = el('input'); cb.type = 'checkbox'; cb.id = 'store-all'; la.appendChild(cb); la.appendChild(document.createTextNode(' Show installed')); f.appendChild(la);
    s.appendChild(f);
    var sn = el('p', 'note'); sn.id = 'store-note'; sn.setAttribute('aria-live', 'polite'); s.appendChild(sn);
    var t = el('table'); t.setAttribute('aria-labelledby', 'h-store');
    var th = el('thead'), tr = el('tr');
    [['Model'], ['About'], ['Type'], ['Size', 1], ['Params', 1], ['', 1]].forEach(function (c) { tr.appendChild(el('th', c[1] ? 'right' : '', c[0])); });
    th.appendChild(tr); t.appendChild(th);
    var tb = el('tbody'); tb.id = 'store-m'; t.appendChild(tb);
    s.appendChild(t);
    p.appendChild(s);

    // Import from Hugging Face
    var s2 = el('section');
    var h3 = el('h2'); h3.id = 'h-import'; h3.textContent = 'Import from Hugging Face'; s2.appendChild(h3);
    s2.appendChild(el('p', 'note', 'Paste a model link. The Pocket checks it first: it imports variants (fine-tunes) of models it already runs, and says why when it cannot.'));
    var form = el('form', 'store-filter'); form.id = 'imp-form';
    var lu = el('label', null, 'Model link '); lu.setAttribute('for', 'imp-url'); form.appendChild(lu);
    var u = el('input'); u.type = 'url'; u.id = 'imp-url'; u.placeholder = 'https://huggingface.co/owner/model'; u.autocomplete = 'off'; u.spellcheck = false; form.appendChild(u);
    var chk = el('button', null, 'Check'); chk.type = 'submit'; chk.id = 'imp-check'; form.appendChild(chk);
    s2.appendChild(form);
    var res = el('div'); res.id = 'imp-result'; res.setAttribute('aria-live', 'polite'); s2.appendChild(res);
    var hj = el('h3'); hj.id = 'h-jobs'; hj.textContent = 'Imports'; hj.hidden = true; s2.appendChild(hj);
    var tj = el('table'); tj.id = 'imp-jobs'; tj.hidden = true; tj.setAttribute('aria-labelledby', 'h-jobs');
    var tjb = el('tbody'); tjb.id = 'imp-jobs-b'; tj.appendChild(tjb); s2.appendChild(tj);
    var jn = el('p', 'note'); jn.id = 'imp-note'; jn.setAttribute('aria-live', 'polite'); s2.appendChild(jn);
    p.appendChild(s2);

    // confirmation dialog
    var d = el('dialog'); d.id = 'store-dialog'; d.setAttribute('aria-labelledby', 'store-dialog-title');
    var dt = el('h2'); dt.id = 'store-dialog-title'; d.appendChild(dt);
    var db = el('div'); db.id = 'store-dialog-body'; d.appendChild(db);
    var acts = el('div', 'actions');
    var c = btn('Cancel'); c.addEventListener('click', function () { d.close(); }); acts.appendChild(c);
    var ok = btn('OK', 'primary'); ok.id = 'store-dialog-ok'; acts.appendChild(ok);
    d.appendChild(acts);
    p.appendChild(d);

    q.addEventListener('input', function () { filter.q = q.value.trim().toLowerCase(); renderStore(); });
    sel.addEventListener('change', function () { filter.type = sel.value; renderStore(); });
    cb.addEventListener('change', function () { filter.all = cb.checked; renderStore(); });
    form.addEventListener('submit', function (e) { e.preventDefault(); check(); });
  }

  /* ---- Model store ---- */
  function renderStore() {
    build();
    var tb = document.getElementById('store-m');
    tb.textContent = '';
    if (!last.cat) {
      var tr0 = el('tr'), td0 = el('td', 'note', last.catErr ? 'Store not available: ' + reason(last.catErr) + '.' : 'Reading the store from the Pocket…');
      td0.setAttribute('colspan', 6); tr0.appendChild(td0); tb.appendChild(tr0);
      return;
    }
    var c = last.cat;
    say('store-disk', c.disk ? h.fmtBytes(c.disk.free) + ' free on the Pocket' : '');
    var sel = document.getElementById('store-type');
    if (sel.children.length !== c.categories.length + 1) {
      sel.textContent = '';
      var all = el('option', null, 'All'); all.value = ''; sel.appendChild(all);
      c.categories.forEach(function (t) { var o = el('option', null, t); o.value = t; sel.appendChild(o); });
      sel.value = filter.type;
    }
    var rows = c.models.filter(function (m) {
      if (!filter.all && installed(m)) return false;
      if (filter.type && m.type !== filter.type) return false;
      if (filter.q && (m.name + ' ' + m.id + ' ' + m.summary).toLowerCase().indexOf(filter.q) < 0) return false;
      return true;
    }).sort(function (a, b) {
      var da = a.status === 'downloading' ? 1 : 0, dbb = b.status === 'downloading' ? 1 : 0;
      return (dbb - da) || ((b.trending ? 1 : 0) - (a.trending ? 1 : 0)) || (b.downloads - a.downloads);
    });
    var avail = c.models.filter(function (m) { return !installed(m); }).length;
    document.getElementById('h-store').textContent = 'Model store (' + avail + ' not on the Pocket)';
    if (!rows.length) {
      var tr1 = el('tr'), td1 = el('td', 'note', 'No model matches.'); td1.setAttribute('colspan', 6); tr1.appendChild(td1); tb.appendChild(tr1);
    }
    rows.forEach(function (m) {
      var tr = el('tr');
      var name = el('td', 'name');
      name.appendChild(iconEl(m.id));
      name.appendChild(el('span', 'nm', m.name));
      if (m.trending) name.appendChild(el('span', 'tag', 'trending'));
      name.title = m.id;
      tr.appendChild(name);
      var about = el('td', 'about', m.summary || '—'); if (m.summary) about.title = m.summary;
      tr.appendChild(about);
      tr.appendChild(el('td', 'type', m.type || '—'));
      tr.appendChild(el('td', 'right num', m.size ? h.fmtBytes(m.size) : '—'));
      tr.appendChild(el('td', 'right num', m.params || '—'));
      var act = el('td', 'right state');
      if (m.status === 'downloading') {
        act.appendChild(progressEl('Downloading', m.progress));
        act.appendChild(document.createTextNode(' '));
        var cx = btn('Cancel', 'danger');
        cx.setAttribute('aria-label', 'Cancel the download of ' + m.name);
        cx.addEventListener('click', function () { askCancel(m, cx); });
        act.appendChild(cx);
      } else if (installed(m)) {
        act.appendChild(st(m.status === 'running' ? 'In memory' : 'Installed', m.status === 'running' ? 'ok' : 'idle'));
      } else {
        var dl = btn('Download');
        dl.setAttribute('aria-label', 'Download ' + m.name);
        if (c.disk && m.size > c.disk.free) { dl.disabled = true; dl.title = 'Not enough free space on the Pocket'; }
        dl.addEventListener('click', function () { download(m, dl); });
        act.appendChild(dl);
      }
      tr.appendChild(act);
      tb.appendChild(tr);
    });
    loadIcons(rows.map(function (m) { return m.id; }));
  }

  function download(m, b) {
    b.disabled = true; b.setAttribute('aria-busy', 'true');
    say('store-note', 'Asking the Pocket to download ' + m.name + '…');
    call('m3:device:store:download', m.id).then(function () {
      say('store-note', m.name + ': downloading. Progress shows here; it keeps going if you close this window.');
      refresh();
    }).catch(function (e) {
      b.disabled = false; b.removeAttribute('aria-busy');
      say('store-note', m.name + ' did not start: ' + reason(e) + '.');
    });
  }

  function askCancel(m, opener) {
    confirmBox('Cancel the download of ' + m.name + '?', ['What is downloaded so far is deleted.'], 'Cancel download', true, opener, function () {
      opener.disabled = true;
      call('m3:device:store:remove', m.id).then(function () { say('store-note', m.name + ': download cancelled.'); refresh(); })
        .catch(function (e) { opener.disabled = false; say('store-note', 'Could not cancel: ' + reason(e) + '.'); });
    });
  }

  /* Delete, from a row of "Installed on device" (models.js). */
  function askDelete(m, opener) {
    var inStore = byId(m.id);
    confirmBox('Delete ' + m.name + ' from the Pocket?', [
      m.size ? 'It frees ' + h.fmtBytes(m.size) + ' on the device disk.' : '',
      inStore ? 'You can download it again from the Model store.' : 'This model is not in Tiiny\'s store: to have it back you import it again.',
    ], 'Delete', true, opener, function () {
      opener.disabled = true; opener.setAttribute('aria-busy', 'true');
      say('models-note', 'Deleting ' + m.name + '…');
      call('m3:device:store:remove', m.id).then(function () {
        say('models-note', m.name + ' deleted.');
        M3.models.refresh(); refresh();
      }).catch(function (e) {
        opener.disabled = false; opener.removeAttribute('aria-busy');
        say('models-note', m.name + ' was not deleted: ' + reason(e) + '.');
      });
    });
  }

  /* ---- Import from Hugging Face ---- */
  function check() {
    var url = document.getElementById('imp-url').value.trim();
    var b = document.getElementById('imp-check');
    var out = document.getElementById('imp-result');
    out.textContent = '';
    if (!url) { out.appendChild(el('p', 'note', 'Paste a link first, like https://huggingface.co/owner/model.')); return; }
    b.disabled = true; b.setAttribute('aria-busy', 'true');
    out.appendChild(el('p', 'note', 'The Pocket is reading the model card on Hugging Face…'));
    call('m3:device:store:inspect', url).then(function (r) { last.ins = r; renderInspection(); })
      .catch(function (e) { out.textContent = ''; out.appendChild(el('p', null, 'Not checked: ' + reason(e) + '.')); })
      .then(function () { b.disabled = false; b.removeAttribute('aria-busy'); });
  }

  function renderInspection() {
    var r = last.ins, out = document.getElementById('imp-result');
    out.textContent = '';
    if (!r) return;
    var box = el('div', 'imp-box');
    var head = el('p');
    head.appendChild(el('strong', null, r.name || r.repo));
    var facts = [r.type, r.params, r.size ? h.fmtBytes(r.size) : ''].filter(Boolean).join(' · ');
    if (facts) head.appendChild(document.createTextNode(' — ' + facts));
    box.appendChild(head);
    var v = el('p');
    if (r.supported) v.appendChild(st('The Pocket can import it', 'ok'));
    else v.appendChild(st('Not importable now', 'bad'));
    if (!r.supported && r.reason) v.appendChild(document.createTextNode(' ' + r.reason));
    box.appendChild(v);
    if (r.disk && r.disk.need) box.appendChild(el('p', 'note', 'Needs ' + r.disk.need + ' on the device while importing; ' + r.disk.free + ' free.' + (r.disk.enough ? '' : ' Not enough space.')));
    if (r.gated) box.appendChild(el('p', 'note', 'This repository is gated on Hugging Face (it needs a token): importing it from here is not supported yet.'));
    var acts = el('p');
    if (r.supported && r.disk.enough && !r.gated) {
      var ib = btn('Import', 'primary'); ib.id = 'imp-go';
      ib.addEventListener('click', function () { askImport(r, ib); });
      acts.appendChild(ib);
    }
    var base = r.needsBase && r.baseModel ? byId(r.baseModel) : null;
    if (base && base.status === 'not_downloaded') {
      var bb = btn('Download ' + base.name + ' first (' + h.fmtBytes(base.size) + ')', 'primary');
      bb.addEventListener('click', function () { download(base, bb); });
      acts.appendChild(bb);
    } else if (base && base.status === 'downloading') {
      acts.appendChild(el('span', 'note', base.name + ' is downloading (' + Math.round(base.progress) + '%): check again when it is done.'));
    }
    if (acts.children.length) box.appendChild(acts);
    out.appendChild(box);
  }

  function askImport(r, opener) {
    confirmBox('Import ' + (r.name || r.repo) + '?', [
      'The Pocket downloads it from Hugging Face' + (r.size ? ' (' + h.fmtBytes(r.size) + ')' : '') + ' and converts it to run on its NPU. This takes a while; you can close this window meanwhile.',
      r.disk && r.disk.need ? 'It needs ' + r.disk.need + ' of free space while importing.' : '',
    ], 'Import', false, opener, function () {
      opener.disabled = true; opener.setAttribute('aria-busy', 'true');
      call('m3:device:store:import', r.url).then(function () {
        say('imp-note', 'Import started: progress is in the list above.');
        opener.removeAttribute('aria-busy');
        refresh();
      }).catch(function (e) {
        opener.disabled = false; opener.removeAttribute('aria-busy');
        say('imp-note', 'Import not started: ' + reason(e) + '.');
      });
    });
  }

  function renderJobs() {
    build();
    var jobs = last.jobs || [];
    document.getElementById('h-jobs').hidden = !jobs.length;
    document.getElementById('imp-jobs').hidden = !jobs.length;
    var tb = document.getElementById('imp-jobs-b');
    tb.textContent = '';
    jobs.forEach(function (j) {
      var tr = el('tr');
      tr.appendChild(el('td', 'name', j.name));
      var s = el('td', 'state');
      var cls = ENDED_JOB.test(j.status) ? 'bad' : ACTIVE_JOB.test(j.status) || PAUSED_JOB.test(j.status) ? 'warn' : 'idle';
      var word = (j.status || 'unknown').replace(/_/g, ' ');
      if (j.progress != null && cls === 'warn') s.appendChild(progressEl(word, j.progress));
      else s.appendChild(st(word, cls));
      if (j.stage) s.appendChild(el('span', 'note', ' ' + j.stage.replace(/_/g, ' ')));
      if (j.error) s.appendChild(el('div', 'note', j.error));
      tr.appendChild(s);
      var act = el('td', 'right');
      function control(text, action, danger) {
        var b = btn(text, danger ? 'danger' : null);
        b.setAttribute('aria-label', text + ' import of ' + j.name);
        b.addEventListener('click', function () {
          b.disabled = true;
          call('m3:device:store:job', j.id, action).then(refresh)
            .catch(function (e) { b.disabled = false; say('imp-note', text + ' failed: ' + reason(e) + '.'); });
        });
        act.appendChild(b);
      }
      if (ACTIVE_JOB.test(j.status)) { control('Pause', 'pause'); control('Cancel', 'cancel', true); }
      else if (PAUSED_JOB.test(j.status)) { control('Resume', 'resume'); control('Cancel', 'cancel', true); }
      else if (ENDED_JOB.test(j.status)) control('Remove from list', 'delete');
      tr.appendChild(act);
      tb.appendChild(tr);
    });
  }

  /* ---- polling ---- */
  function busy() {
    var dl = last.cat && last.cat.models.some(function (m) { return m.status === 'downloading'; });
    var jb = (last.jobs || []).some(function (j) { return ACTIVE_JOB.test(j.status); });
    return dl || jb;
  }
  function refresh() {
    if (!window.m3 || !window.m3.invoke) return Promise.resolve();
    var wasBusy = busy();
    var a = call('m3:device:store:catalog').then(function (c) { last.cat = c; last.catErr = null; })
      .catch(function (e) { last.catErr = e; });
    var b = call('m3:device:store:jobs').then(function (j) { last.jobs = Array.isArray(j) ? j : []; })
      .catch(function () { /* jobs are optional: an older device has no import */ });
    return Promise.all([a, b]).then(function () {
      renderStore(); renderJobs();
      if (last.ins) renderInspection();
      if (wasBusy && !busy()) { // a download ended: the installed list changed
        M3.models.refresh();
        say('store-note', 'Download finished: the model is now under Installed on device.');
      }
      schedule();
    });
  }
  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(refresh, busy() ? 4000 : 60000);
  }

  function init() {
    build(); renderStore();
    refresh();
    M3.bus.on('tab', function (id) { if (id === 'tab-models') refresh(); });
  }

  return { init: init, askDelete: askDelete, refresh: refresh, iconEl: iconEl, loadIcons: loadIcons, progressEl: progressEl, _last: last };
})();
