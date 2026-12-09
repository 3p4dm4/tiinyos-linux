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
    fix.appendChild(el('p', 'note', 'Or run tools/setup_hosts.sh from the tiinyos-linux folder: it adds the agent apps too (one password prompt).'));
    sec.appendChild(fix);
    p.appendChild(sec);
    p.appendChild(M3.cp.hint('Wi-Fi setup'));
    built = true;
    return p;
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
