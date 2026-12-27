/* M3 — device activity indicator.
 * Polls the Pocket and surfaces "is it working?" where the vendor is silent:
 * tray tooltip + Floating Ball badge (pulsing dot when busy, hover = status).
 * Signals (all observed on a live device):
 *   p8800 /api/v1/npu/status  -> devices[0].util_percent (inference/load %)
 *   store  /api/v1/models/    -> per-model status + progress (loading/downloading)
 *   p8800 /v1/models          -> models currently in memory
 *   npu/status occupants      -> which model has a request in flight; its store
 *                                type picks the ball's icon (text, image, video,
 *                                voice out/in, music, vault) and the tooltip
 *                                names it: "Generating image · Z-Image-Turbo · NPU 100%"
 *   care engine current task  -> a download, update or restore of model files
 *                                leads the line with the 'transfer' icon; a model
 *                                at work is added after it ("Updating X … + Transcribing · Y")
 * Pure classification in classify() (testable without Electron). */
const { BASE, P8800, jget } = require('./m3_device');
// Shared engine instance (require cache): the care engine's current task is
// the line that must win on tray + ball, so strip/ball/tray never disagree.
const m3care = require('./m3_care');

const BUSY_UTIL = 25; // % NPU utilization that counts as "working"

function shortName(id) { return String(id || '?').split('/').pop(); }

/* What kind of work a model does, from its store type (observed 24/12 on the
 * device: ASR, Image-Text-to-Text, Music Generation, Text Classification, Text
 * Embedding, Text Generation, Text-to-Image, Text-to-Speech, Text-to-Video),
 * else from the task's modality (observed: "image"). null = unknown. */
const KINDS = {
  text: 'Writing', image: 'Generating image', video: 'Generating video',
  'voice-out': 'Speaking', 'voice-in': 'Transcribing', music: 'Making music', vault: 'Embedding',
};
function kindOf(type, modality) {
  const t = String(type || '').toLowerCase();
  if (/speech-recognition|^asr$|transcri/.test(t)) return 'voice-in';
  if (/text-to-speech|^tts$|voice/.test(t)) return 'voice-out';
  if (/music|audio-gen/.test(t)) return 'music';
  if (/video/.test(t)) return 'video';
  if (/text-to-image|image-gen/.test(t)) return 'image';
  if (/embedding|feature-extraction|similarity|rerank/.test(t)) return 'vault';
  if (/text|chat/.test(t)) return 'text'; // generation, classification, image-text-to-text
  const m = String(modality || '').toLowerCase();
  if (m === 'image') return 'image';
  if (m === 'video') return 'video';
  if (m === 'text' || m === 'chat') return 'text';
  if (m === 'embedding') return 'vault';
  return null;
}

/* Models with a request in flight, from /api/v1/npu/status occupants
 * (observed: occupants[].activate_model[] {model_name, active_request_count,
 * active_tasks[{modality}]}). types: model id -> store type. Pure. */
function activeModels(npu, types = {}) {
  const out = [];
  for (const occ of (npu && npu.occupants) || []) {
    for (const am of (occ && occ.activate_model) || []) {
      const tasks = Array.isArray(am && am.active_tasks) ? am.active_tasks : [];
      if (!((am && am.active_request_count) > 0 || tasks.length)) continue;
      const id = am.model_name;
      if (out.some((x) => x.id === id)) continue;
      out.push({ id, kind: kindOf(types[id], tasks[0] && tasks[0].modality) });
    }
  }
  return out;
}

/* Care tasks that move model files: they get the 'transfer' icon. */
const TRANSFER_TASKS = new Set(['download', 'update', 'restore']);

/* classify({util, models, loadedCount, active, task}) -> {label, busy, kind} — pure.
 * kind (ICONS key or null) picks the ball's icon; null = the plain dot.
 * task: the care engine's running task ({kind, line}) or null. A task or a
 * download leads the label, and a model at work is added after it: the icon is
 * the working model's when there is one (the busier signal), else 'transfer'. */
function classify({ util, models, loadedCount, active, task }) {
  const npuPart = typeof util === 'number' ? ` · NPU ${Math.round(util)}%` : '';
  const work = (active || []).map((a) => `${KINDS[a.kind] || 'Working'} · ${shortName(a.id)}`).join(' + ');
  const lead = (line, kind) => (work
    ? { label: `${line} + ${work}${npuPart}`, busy: true, kind: active[0].kind }
    : { label: line, busy: true, kind });
  if (task && task.line) return lead(task.line, TRANSFER_TASKS.has(task.kind) ? 'transfer' : null);
  const dl = (models || []).find(m => /downloading/i.test(m.status || ''));
  if (dl) return lead(`Downloading ${shortName(dl.id)} · ${Math.round(dl.progress ?? 0)}%`, 'transfer');
  const loading = (models || []).find(m => /loading/i.test(m.status || '') && (m.progress ?? 0) < 100);
  if (loading) return { label: `Loading ${shortName(loading.id)} · ${Math.round(loading.progress)}%`, busy: true, kind: null };
  if (work) return { label: work + npuPart, busy: true, kind: active[0].kind };
  if (typeof util === 'number' && util >= BUSY_UTIL)
    return { label: `Working · NPU ${Math.round(util)}%`, busy: true, kind: null };
  if (typeof util === 'number')
    return { label: `Idle · ${loadedCount ?? '?'} model(s) in memory`, busy: false, kind: null };
  return { label: 'Device unreachable', busy: false, kind: null };
}

/* Icons of the ball badge: 24x24 stroke paths, drawn white on the amber badge.
 * Plain shapes, no emoji (the badge is 16 px). */
const ICONS = {
  text: ['M5 7h14', 'M5 12h14', 'M5 17h9'],
  image: ['M4 5h16v14H4z', 'M4 16l5-5 4 4 2-2 5 5'],
  video: ['M3 7h12v10H3z', 'M15 11l6-3v8l-6-3'],
  'voice-out': ['M4 9h4l5-4v14l-5-4H4z', 'M16.5 9a4 4 0 0 1 0 6'],
  'voice-in': ['M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3z', 'M6 11a6 6 0 0 0 12 0', 'M12 17v4'],
  music: ['M9 18V6l10-2v12', 'M9 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z', 'M19 16a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z'],
  vault: ['M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13z', 'M20 20l-4.8-4.8'],
  // download / update / restore of model files: arrow down into a tray
  transfer: ['M12 4v11', 'M7 10l5 5 5-5', 'M5 20h14'],
};

/* Floating Ball injection: define once, then push state.
 * The ball sits inside a much larger transparent window (room for its menu), so
 * the dot is attached to the ball element itself (the box around the logo img),
 * never to the window: anchored to the window it showed up far from the ball
 * and lit up whenever the cursor entered the invisible rectangle. */
const BALL_JS = `(() => {
  if (!window.__m3set) {
    const d = document.createElement('div');
    d.id = 'm3-act';
    d.style.cssText = 'position:absolute;top:0;right:0;width:10px;height:10px;border-radius:50%;' +
      'border:1px solid rgba(255,255,255,.7);display:none;z-index:99999;pointer-events:none;';
    // pulse via Web Animations: 1.1.0's page policy blocks an injected <style>
    let pulse = null;
    let hover = false;
    // 1.1.0: .floating-ball; 1.0.3: the box around the logo image
    const ball = () => document.querySelector('.floating-ball') ||
      (document.querySelector('img[alt="logo"]') || {}).parentElement || null;
    const attach = () => {
      const b = ball();
      if (!b) return null;
      if (d.parentElement !== b) {
        if (getComputedStyle(b).position === 'static') b.style.position = 'relative';
        b.appendChild(d);
        b.addEventListener('mouseenter', () => { hover = true; paint(); });
        b.addEventListener('mouseleave', () => { hover = false; paint(); });
      }
      return b;
    };
    const paint = () => {
      const b = attach();
      if (b) b.title = window.__m3label || '';
      // busy: always visible; idle: only while the cursor is on the ball
      d.style.display = (window.__m3busy || hover) ? 'block' : 'none';
    };
    // the icon of the kind of work (built with DOM calls: no innerHTML)
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.style.cssText = 'display:none;width:15px;height:15px;margin:3.5px;fill:none;stroke:#1a1300;' +
      'stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round;';
    d.appendChild(svg);
    const icon = (paths) => {
      while (svg.firstChild) svg.removeChild(svg.firstChild);
      for (const p of paths || []) {
        const e = document.createElementNS(NS, 'path');
        e.setAttribute('d', p);
        svg.appendChild(e);
      }
    };
    window.__m3set = (label, busy, paths) => {
      window.__m3busy = busy;
      window.__m3label = label;
      d.style.background = busy ? '#ffb020' : '#3fbf6f';
      // with an icon: a 22 px badge (15 px icon, readable); without: the 10 px dot
      const withIcon = !!(busy && paths && paths.length);
      icon(withIcon ? paths : null);
      svg.style.display = withIcon ? 'block' : 'none';
      // inside the ball's box: the vendor clips anything past its edge
      d.style.width = d.style.height = withIcon ? '22px' : '10px';
      d.style.top = d.style.right = '0';
      // the icon must stay readable: it never fades, a ring around it pulses;
      // the plain dot keeps its blink
      const mode = busy ? (withIcon ? 'ring' : 'blink') : null;
      if (pulse && pulse.m3mode !== mode) { pulse.cancel(); pulse = null; d.style.boxShadow = ''; }
      if (mode && !pulse && d.animate) {
        pulse = mode === 'ring'
          ? d.animate([{ boxShadow: '0 0 0 0 rgba(255,176,32,.75)' }, { boxShadow: '0 0 0 7px rgba(255,176,32,0)' }],
            { duration: 1200, iterations: Infinity })
          : d.animate([{ opacity: 1 }, { opacity: 0.25 }, { opacity: 1 }], { duration: 1000, iterations: Infinity });
        pulse.m3mode = mode;
      }
      paint();
    };
  }
})()`;

let started = false;
let lastLabel = null;

async function tick(tray) {
  let state;
  // One running care task (restore > update > download) leads the line on the
  // strip, the ball and the tray; a model at work is still shown after it.
  const task = m3care.currentTask();
  try {
    const [npu, store, loaded] = await Promise.all([
      jget(`${P8800}/api/v1/npu/status`),
      jget(`${BASE}/api/v1/models/`),
      jget(`${P8800}/v1/models`),
    ]);
    const util = npu?.devices?.[0]?.util_percent;
    const types = {};
    for (const m of [...(store?.data || []), ...(loaded?.data || [])]) if (m && m.id && m.type) types[m.id] = m.type;
    state = classify({ util, models: store?.data, loadedCount: (loaded?.data || []).length, active: activeModels(npu, types), task });
  } catch (e) {
    state = task ? classify({ task }) : { label: 'Device unreachable', busy: false, kind: null };
  }
  const key = `${state.label}\u0000${state.kind || ''}`;
  if (key === lastLabel) return;
  lastLabel = key;
  try { tray.setToolTip(`TiinyOS — ${state.label}`); } catch (e) {}
  try {
    const ball = globalThis.__m3Ball;
    if (ball && !ball.isDestroyed()) {
      await ball.webContents.executeJavaScript(BALL_JS);
      await ball.webContents.executeJavaScript(
        `window.__m3set(${JSON.stringify(state.label)}, ${!!state.busy}, ${JSON.stringify(ICONS[state.kind] || null)})`);
    }
  } catch (e) {}
}

function start(tray) {
  if (started) return;
  started = true;
  // The care engine runs app-wide (outage detection, restore, updates)
  // whether or not the Device window ever opens: it starts here, from the
  // one injection point every installed bundle has. Idempotent.
  try { m3care.start(); } catch (e) { console.error('[M3] care engine:', e); }
  tick(tray);
  setInterval(() => tick(tray), 5000);
  console.log('[M3] activity indicator started');
}

module.exports = { start, classify, shortName, kindOf, activeModels, KINDS, ICONS, BALL_JS, _tick: tick };
