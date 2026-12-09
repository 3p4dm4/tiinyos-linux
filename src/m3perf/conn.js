/* M3 Device — Connection tab: do the device names the TiinyOS app uses
 * resolve to the Pocket, and does each one answer? (on demand, m3:device:netcheck
 * → src/m3_netcheck.js: /etc/hosts + one GET per name, no auth key sent).
 *
 * Diagnostics live here, apart from the live Status scroll. The strip's
 * "Unreachable" is the usual reason to come here. Wi-Fi setup is not in this
 * window: the link opens the Control Panel (M3.cp).
 */
window.M3 = window.M3 || {};
M3.conn = (function () {
  var h = M3.h;
  var built = false;

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function st(word, cls) { return el('span', 'st ' + (cls || 'idle'), word); }
  function short(msg) { return String(msg || '').replace(/^HTTP \d+ /, '').slice(0, 60); }
  function thead(cols) {
    var t = el('thead'), tr = document.createElement('tr');
    cols.forEach(function (c) { var th = el('th', c.right ? 'right' : ''); th.textContent = c.t; tr.appendChild(th); });
    t.appendChild(tr); return t;
  }

  /* ---------- scaffold (built once) ---------- */
  function build() {
    var p = document.getElementById('p-conn');
    if (built) return p;
    p.textContent = '';
    p.appendChild(buildHosts());
    var sec = el('section');
    var sh = el('div', 'sec-head');
    var h2 = el('h2'); h2.id = 'h-conn'; h2.textContent = 'Connection check'; sh.appendChild(h2);
    sh.appendChild(el('span', 'note', 'the device names the TiinyOS app uses, and the agent-store web apps installed on the Pocket: where each resolves, and whether it answers'));
    sh.appendChild(el('span', 'spacer'));
    var btn = el('button', null, 'Check connection'); btn.type = 'button'; btn.id = 'conn-run';
    btn.addEventListener('click', runCheck);
    sh.appendChild(btn);
    sec.appendChild(sh);
    var sum = el('p', 'note', 'Not checked yet.'); sum.id = 'conn-sum'; sum.setAttribute('aria-live', 'polite');
    sec.appendChild(sum);
    var t = el('table'); t.setAttribute('aria-labelledby', 'h-conn');
    t.appendChild(thead([{ t: 'Name' }, { t: 'Address' }, { t: 'Answer' }, { t: 'What to do' }]));
    var tb = el('tbody'); tb.id = 'conn-rows'; t.appendChild(tb); t.hidden = true;
    sec.appendChild(t);
    var fix = el('div', 'conn-fix'); fix.id = 'conn-fix'; fix.hidden = true;
    fix.appendChild(el('p', 'note', 'Add this line to /etc/hosts (as root), then check again:'));
    var line = el('code', 'mono'); line.id = 'conn-line'; fix.appendChild(line);
    var copy = el('button', null, 'Copy'); copy.type = 'button'; copy.id = 'conn-copy';
    copy.addEventListener('click', function () {
      if (navigator.clipboard) navigator.clipboard.writeText(line.textContent).then(function () { copy.textContent = 'Copied'; });
    });
    fix.appendChild(copy);
    fix.appendChild(el('p', 'note', 'Or press Apply under "Device names in /etc/hosts" above: it adds the agent apps too (one password prompt).'));
    sec.appendChild(fix);
    p.appendChild(sec);
    p.appendChild(M3.cp.hint('Wi-Fi setup'));
    built = true;
    refreshHosts();
    return p;
  }

  /* ---------- the managed /etc/hosts block (m3:device:hosts:* → tools/setup_hosts.sh) ---------- */
  var hostsIp = '';   // chosen with Change IP…; '' = the device found on the USB link
  var lastStatus = null;
  var IPV4 = /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;
  function hbtn(id, text, fn, cls) {
    var b = el('button', cls || null, text); b.type = 'button'; b.id = id; b.addEventListener('click', fn); return b;
  }
  function buildHosts() {
    var sec = el('section');
    var sh = el('div', 'sec-head');
    var h2 = el('h2'); h2.id = 'h-hosts'; h2.textContent = 'Device names in /etc/hosts'; sh.appendChild(h2);
    sh.appendChild(el('span', 'note', 'the managed block that points the app\'s device names at the Pocket; lines you added by hand are never changed'));
    sec.appendChild(sh);
    var stat = el('div'); stat.id = 'hosts-stat'; stat.setAttribute('aria-live', 'polite');
    stat.appendChild(el('p', 'note', 'Reading /etc/hosts…'));
    sec.appendChild(stat);
    var bar = el('div', 'conn-fix');
    bar.appendChild(hbtn('hosts-preview', 'Preview change', doPreview));
    bar.appendChild(hbtn('hosts-apply', 'Apply', doApply, 'primary'));
    bar.appendChild(hbtn('hosts-ipbtn', 'Change IP…', function () {
      var f = document.getElementById('hosts-ipform'); f.hidden = !f.hidden;
      if (!f.hidden) document.getElementById('hosts-ip').focus();
    }));
    bar.appendChild(hbtn('hosts-remove', 'Remove block', function () {
      document.getElementById('hosts-confirm').hidden = false;
    }, 'danger'));
    sec.appendChild(bar);
    var form = el('form', 'conn-fix'); form.id = 'hosts-ipform'; form.hidden = true;
    var lab = el('label', 'note', 'Pocket address (Wi-Fi: the IP the Tiiny app or your router shows)'); lab.htmlFor = 'hosts-ip';
    form.appendChild(lab);
    var inp = el('input', 'mono'); inp.id = 'hosts-ip'; inp.inputMode = 'decimal'; inp.placeholder = '192.168.1.50';
    inp.autocomplete = 'off'; form.appendChild(inp);
    var use = el('button', null, 'Use'); use.type = 'submit'; form.appendChild(use);
    var auto = hbtn('hosts-ipauto', 'Find on USB', function () { hostsIp = ''; inp.value = ''; form.hidden = true; refreshHosts(); });
    form.appendChild(auto);
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var v = inp.value.trim();
      if (!IPV4.test(v)) { say('Not an IPv4 address: ' + v.slice(0, 40)); inp.focus(); return; }
      hostsIp = v; form.hidden = true; refreshHosts();
    });
    sec.appendChild(form);
    var conf = el('div', 'conn-fix'); conf.id = 'hosts-confirm'; conf.hidden = true;
    conf.appendChild(el('p', null, 'Remove the managed block? Lines you added by hand stay.'));
    conf.appendChild(hbtn('hosts-remove-yes', 'Remove', function () { conf.hidden = true; doRemove(); }, 'danger'));
    conf.appendChild(hbtn('hosts-remove-no', 'Cancel', function () { conf.hidden = true; }));
    sec.appendChild(conf);
    var msg = el('p', 'note'); msg.id = 'hosts-msg'; msg.setAttribute('aria-live', 'polite'); sec.appendChild(msg);
    var pre = el('pre', 'mono'); pre.id = 'hosts-diff'; pre.hidden = true; sec.appendChild(pre);
    return sec;
  }
  function say(text) { document.getElementById('hosts-msg').textContent = text || ''; }
  function busy(on) {
    ['hosts-preview', 'hosts-apply', 'hosts-ipbtn', 'hosts-remove', 'hosts-remove-yes'].forEach(function (id) {
      var b = document.getElementById(id); if (b) b.disabled = on;
    });
    if (!on) guard();
  }
  function hostsCall(channel, arg, label, after) {
    if (!window.m3 || !window.m3.invoke) { say('Not available in this build.'); return; }
    busy(true); if (label != null) say(label); // null: keep the last message (status refresh)
    var diff = document.getElementById('hosts-diff'); diff.hidden = true;
    return window.m3.invoke(channel, arg).then(after).catch(function (e) {
      say('Failed: ' + short(e.message || e));
    }).then(function () { busy(false); });
  }
  function lastLines(out) {
    return String(out || '').split('\n').filter(function (l) { return l.trim(); }).slice(-3).join(' ').replace(/\[setup_hosts\] /g, '');
  }
  function refreshHosts() {
    return hostsCall('m3:device:hosts:status', hostsIp, null, function (r) {
      if (!r || !r.ok) { renderHosts(null); say('Could not read /etc/hosts: ' + lastLines(r && r.out)); return; }
      renderHosts(r.status);
    });
  }
  function renderHosts(s) {
    var box = document.getElementById('hosts-stat'); box.textContent = '';
    if (!s) return;
    var target = hostsIp || s.deviceIp;
    var line1 = s.block
      ? 'Managed block: present · ' + (s.blockIp || '?') +
        (target && s.blockIp && target !== s.blockIp ? ' — the Pocket is now at ' + target + ': Apply to update it' : '')
      : 'Managed block: not present';
    box.appendChild(el('p', null, line1));
    var p2 = el('p');
    var okN = s.names.present === s.names.total;
    p2.appendChild(st(s.names.present + ' of ' + s.names.total + ' device names', okN ? 'ok' : 'bad'));
    if (s.agents.total) {
      p2.appendChild(document.createTextNode('   '));
      p2.appendChild(st(s.agents.present + ' of ' + s.agents.total + ' agent apps', s.agents.present === s.agents.total ? 'ok' : 'bad'));
    }
    box.appendChild(p2);
    if (s.handLines) box.appendChild(el('p', 'note', 'Lines you added by hand: ' + s.handLines + ' (not touched)'));
    box.appendChild(el('p', 'note', target
      ? 'Apply uses ' + target + (hostsIp ? ' (chosen)' : ' (found on the USB link)') + '.'
      : 'No Pocket found on the USB link: use Change IP… for Wi-Fi.'));
    lastStatus = s;
    guard();
  }
  /* What may be pressed given the last status: no address → no Preview/Apply;
   * no block → nothing to remove. Re-applied after every run (busy(false)). */
  function guard() {
    var s = lastStatus, target = hostsIp || (s && s.deviceIp);
    document.getElementById('hosts-apply').disabled = !target;
    document.getElementById('hosts-preview').disabled = !target;
    document.getElementById('hosts-remove').disabled = !(s && s.block);
  }
  function doPreview() {
    hostsCall('m3:device:hosts:preview', hostsIp, 'Working out the change…', function (r) {
      var diff = document.getElementById('hosts-diff');
      var lines = String(r.out || '').split('\n');
      var body = lines.filter(function (l) { return /^[-+@ ]/.test(l) && !/^(---|\+\+\+)/.test(l); });
      if (r.ok && body.length) { diff.textContent = body.join('\n'); diff.hidden = false; say('Apply would make this change (+ added, − removed):'); }
      else say(r.ok ? 'Nothing to change: ' + lastLines(r.out) : 'Cannot apply: ' + lastLines(r.out));
    });
  }
  function doApply() {
    hostsCall('m3:device:hosts:apply', hostsIp, 'Writing /etc/hosts — your password may be asked in a system dialog…', function (r) {
      say((r.ok ? 'Done: ' : (r.code === 3 ? 'Stopped: ' : 'Not written: ')) + lastLines(r.out));
      return refreshHosts().then(function () { if (r.ok) runCheck(); });
    });
  }
  function doRemove() {
    hostsCall('m3:device:hosts:remove', undefined, 'Removing the block — your password may be asked in a system dialog…', function (r) {
      say((r.ok ? 'Done: ' : 'Not removed: ') + lastLines(r.out));
      return refreshHosts();
    });
  }

  /* ---------- the check ---------- */
  var VERDICT = { ok: ['Answers', 'ok'], 'service-down': ['Service down', 'warn'], 'no-answer': ['No answer', 'bad'],
    missing: ['Not set', 'bad'], elsewhere: ['Wrong address', 'bad'], 'agent-stopped': ['Not running', 'idle'] };
  function runCheck() {
    var btn = document.getElementById('conn-run'), sum = document.getElementById('conn-sum');
    if (!window.m3 || !window.m3.invoke) { sum.textContent = 'Not available in this build.'; return; }
    btn.disabled = true; btn.setAttribute('aria-busy', 'true'); sum.textContent = 'Checking…';
    window.m3.invoke('m3:device:netcheck').then(renderCheck).catch(function (e) {
      sum.textContent = 'Check failed: ' + short(e.message || e);
    }).then(function () { btn.disabled = false; btn.removeAttribute('aria-busy'); });
  }
  function renderCheck(r) {
    var sum = document.getElementById('conn-sum'), rows = document.getElementById('conn-rows');
    sum.textContent = r.ok + ' of ' + r.total + ' names answer' +
      (r.deviceIp ? ' · device at ' + r.deviceIp : ' · api.tiiny does not resolve') + ' · checked ' + h.fmtTime(r.readAt);
    rows.textContent = '';
    r.hosts.forEach(function (x) {
      var tr = document.createElement('tr');
      var nameTd = el('td', 'mono');
      if (x.agent) nameTd.appendChild(el('span', 'tag', 'app'));
      nameTd.appendChild(document.createTextNode(x.host));
      tr.appendChild(nameTd);
      tr.appendChild(el('td', 'mono', x.address ? x.address + (x.inHosts ? '' : ' (DNS)') : '—'));
      var v = VERDICT[x.verdict] || [x.verdict, 'idle'];
      var ans = el('td', 'state'); ans.appendChild(st(v[0] + (x.http ? ' · ' + x.http : ''), v[1])); tr.appendChild(ans);
      tr.appendChild(el('td', null, x.remedy || ''));
      rows.appendChild(tr);
    });
    rows.parentNode.hidden = false;
    var fix = document.getElementById('conn-fix');
    fix.hidden = !r.hostsLine;
    document.getElementById('conn-line').textContent = r.hostsLine || '';
    document.getElementById('conn-copy').textContent = 'Copy';
  }

  function init() { build(); }

  return { init: init, _renderCheck: renderCheck };
})();
