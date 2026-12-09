'use strict';
/* Device › Models: the model store, downloads, delete and Hugging Face import.
 *
 * Endpoints as the official TiinyOS 1.1 app uses them (dist/main/index.js),
 * observed on a Pocket on 2026-12-09 (device OS 0.1.58):
 *   GET    /api/v1/models/online_models   the store (109 entries), each with
 *          status not_downloaded|downloading|downloaded and progress 0-100
 *   POST   /api/v1/models/{id}/download   {model_id} → "start download" in ~7 s;
 *          the progress then shows in the store list (Kokoro-82M, 263 MB: 32 s)
 *   DELETE /api/v1/models/{id}            delete (276 ms); the official app also
 *          uses it to cancel a download
 *   GET    /api/v1/sys/storage            free space (remaining_bytes)
 *   POST   /api/v1/models/import/inspect  {hf_url} → supported or why not,
 *          sizes, disk space, the base model it needs
 *   POST   /api/v1/models/import          {hf_url, base_model_id, toolkit_id, …}
 *          (event stream; not tried live: an import downloads gigabytes)
 *   GET    /api/v1/models/import          the import jobs
 *   POST   /api/v1/models/import/{job}/{pause|resume|cancel}, DELETE …/import/{job}
 *   GET    /api/v1/models/online_models/{id}/icon   PNG, ~2 KB, no key needed;
 *          handed to the window as a data: URL (its CSP allows no other image)
 *
 * Everything the device says (names, descriptions, reasons) is data: trimmed,
 * control characters removed, never HTML. The device key comes from
 * m3_device and is never logged or returned. Every I/O verb is injectable
 * (deps) so tests run without a device. */
const dev = require('./m3_device');

const ID_RE = /^[A-Za-z0-9_.:-]+(?:\/[A-Za-z0-9_.:-]+)*$/;
const JOB_RE = /^[A-Za-z0-9_.:-]{1,128}$/;
const JOB_ACTIONS = ['pause', 'resume', 'cancel', 'delete'];
const HF_HOSTS = new Set(['huggingface.co', 'www.huggingface.co', 'hf.co']);

function use(deps) {
  return {
    base: dev.BASE,
    jget: dev.jget, jpost: dev.jpost, jdelete: dev.jdelete,
    authKey: dev.authKey,
    fetch: (u, i) => globalThis.fetch(u, i),
    ...(deps || {}),
  };
}

function validId(id) {
  return typeof id === 'string' && id.length <= 256 && ID_RE.test(id)
    && !id.split('/').some((p) => p === '.' || p === '..');
}
function modelPath(id) {
  if (!validId(id)) throw new Error('invalid model id');
  return id.split('/').map(encodeURIComponent).join('/');
}

/* Device text → plain, bounded text. */
function text(v, max = 200) {
  if (typeof v !== 'string') return '';
  return v.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}
/* First paragraph of a markdown description, without markup. */
function summary(desc, max = 280) {
  if (typeof desc !== 'string') return '';
  const first = desc.split(/\n\s*\n/).map((p) => p.trim()).find((p) => p && !/^(#|[-*+]\s|\*\*[^*]+\*\*$)/.test(p)) || '';
  return text(first.replace(/<[^>]*>/g, ' ').replace(/[*_`]+/g, ''), max);
}
const num = (v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0);

/* Download size: the largest tag (the store lists one per variant). */
function sizeOf(m) {
  const tags = Array.isArray(m.tags) ? m.tags : [];
  return Math.max(num(m.size), num(m.total_size), ...tags.map((t) => num(t && t.size)));
}

function storeRow(m) {
  const id = m.fullname || m.model_id || m.id;
  if (!validId(id)) return null;
  return {
    id,
    name: text(m.name || m.display_name || id, 120),
    type: text(m.type, 60),
    params: text(m.params, 20),
    size: sizeOf(m),
    status: text(m.status, 30) || 'not_downloaded',
    progress: Math.min(100, num(m.progress)),
    needUpdate: m.need_update === true,
    summary: summary(m.desc),
    downloads: num(m.downloads),
    trending: m.is_trend === true,
    capabilities: Array.isArray(m.capabilities) ? m.capabilities.filter((c) => typeof c === 'string').slice(0, 8) : [],
  };
}

/* The store, what is in memory (delete is refused for those) and free space. */
async function catalog(deps) {
  const d = use(deps);
  const [online, local, storage] = await Promise.all([
    d.jget(`${d.base}/api/v1/models/online_models`, 20000),
    d.jget(`${d.base}/api/v1/models/?including_downloading=true`, 20000).catch(() => null),
    d.jget(`${d.base}/api/v1/sys/storage`, 8000).catch(() => null),
  ]);
  const list = Array.isArray(online) ? online : (online && Array.isArray(online.data) ? online.data : []);
  const models = list.map(storeRow).filter(Boolean);
  const running = local && Array.isArray(local.data)
    ? local.data.filter((m) => m.status === 'running').map((m) => m.id || m.model_id).filter(validId) : null;
  const s = storage && storage.data;
  const disk = s && num(s.total_bytes) ? { total: num(s.total_bytes), free: num(s.remaining_bytes) } : null;
  const categories = [...new Set(models.map((m) => m.type).filter(Boolean))].sort();
  return { models, categories, running, disk };
}

async function entry(id, d) {
  const c = await catalog(d);
  return { c, m: c.models.find((x) => x.id === id) || null };
}

async function download(id, deps) {
  const d = use(deps);
  const p = modelPath(id);
  const { c, m } = await entry(id, d);
  if (!m) throw new Error(`${id} is not in the model store`);
  if (m.status === 'downloaded') return { started: false, status: 'downloaded' };
  if (m.status === 'downloading') return { started: false, status: 'downloading' };
  if (c.disk && m.size && m.size > c.disk.free) {
    throw new Error(`not enough space on the Pocket: ${id} needs ${gb(m.size)}, ${gb(c.disk.free)} free`);
  }
  const r = await d.jpost(`${d.base}/api/v1/models/${p}/download`, { model_id: id }, 30000);
  return { started: true, status: 'downloading', message: text(r && r.message, 200) };
}

/* Delete a model, or cancel its download. A model in memory is refused: the
 * user unloads it first (Status › Right now), so nothing in use disappears. */
async function remove(id, deps) {
  const d = use(deps);
  const p = modelPath(id);
  const { c, m } = await entry(id, d);
  if (c.running === null) throw new Error('could not read which models are in memory; try again');
  if (c.running.includes(id)) throw new Error(`${id} is in memory: unload it first (Status › Right now)`);
  if (m && m.status === 'not_downloaded') return { removed: false, status: 'not_downloaded' };
  const r = await d.jdelete(`${d.base}/api/v1/models/${p}`, 120000);
  return { removed: true, cancelled: !!(m && m.status === 'downloading'), message: text(r && r.message, 200) };
}

function gb(b) { return (b / 1e9).toFixed(b >= 1e10 ? 0 : 1) + ' GB'; }

/* A Hugging Face repository link: https://huggingface.co/<owner>/<repo>[/tree/<rev>] */
function hfUrl(value) {
  if (typeof value !== 'string' || value.length > 512) return null;
  let u;
  try { u = new URL(value.trim()); } catch { return null; }
  if (u.protocol !== 'https:' || u.username || u.password || !HF_HOSTS.has(u.hostname.toLowerCase())) return null;
  const parts = u.pathname.split('/').filter(Boolean);
  if (parts.length < 2 || !parts.slice(0, 2).every((p) => /^[A-Za-z0-9_.-]+$/.test(p) && p !== '.' && p !== '..')) return null;
  if (parts.length > 2 && parts[2] !== 'tree') return null;
  return 'https://huggingface.co/' + parts.join('/');
}

function inspection(r) {
  const root = r && typeof r === 'object' ? r : {};
  const model = root.model || {};
  const sup = root.import_support || {};
  const err = root.error || {};
  const hf = root.hf || {};
  const disk = root.disk_space || {};
  const cands = Array.isArray(sup.candidates) ? sup.candidates : [];
  const base = (sup.required_base_model && sup.required_base_model.model_id) || (err.required_base_model && err.required_base_model.model_id)
    || sup.base_model_id || (Array.isArray(hf.base_model_ids) && hf.base_model_ids[0]) || '';
  const toolkit = sup.toolkit_id || (cands.length === 1 && cands[0].toolkit_id) || '';
  const supported = root.status === 'supported' && sup.supported === true && !root.error;
  return {
    supported,
    status: text(root.status, 40),
    reason: supported ? '' : text(err.reason || sup.message || err.message || 'the device did not say why', 300),
    resolution: text(err.resolution, 40),
    needsBase: sup.reason_code === 'CONVERTER_BASE_MODEL_MISSING' || err.resolution === 'install_base_model',
    baseModel: validId(base) ? base : '',
    toolkit: text(toolkit, 128),
    repo: text(hf.repo_id, 200),
    revision: text(hf.revision, 100),
    gated: hf.gated === true,
    name: text(model.display_name || model.fullname, 200),
    type: text(model.type, 60),
    params: text(model.params, 20),
    size: num(model.total_size_bytes) || num(model.size_bytes),
    disk: { enough: disk.sufficient !== false, need: text(disk.required_display, 30), free: text(disk.available_display, 30) },
    // the request fields an import needs (never shown, kept in main)
    _body: {
      base_model_id: sup.base_model_id || undefined,
      toolkit_id: toolkit || undefined,
      toolkit_revision: sup.toolkit_revision || undefined,
      hf_revision: hf.revision || undefined,
    },
  };
}

async function inspect(url, deps) {
  const d = use(deps);
  const target = hfUrl(url);
  if (!target) throw new Error('paste a Hugging Face model link, like https://huggingface.co/owner/model');
  const r = await d.jpost(`${d.base}/api/v1/models/import/inspect`, { hf_url: target }, 90000);
  const out = inspection(r);
  delete out._body;
  return { url: target, ...out };
}

/* Start an import. The link is inspected again here: the renderer's copy of
 * the verdict is not trusted. The device answers with an event stream that
 * lasts as long as the import; it is drained in the background (closing it
 * might stop the job) and the jobs list shows the progress. */
async function importModel(url, deps) {
  const d = use(deps);
  const target = hfUrl(url);
  if (!target) throw new Error('paste a Hugging Face model link, like https://huggingface.co/owner/model');
  const ins = inspection(await d.jpost(`${d.base}/api/v1/models/import/inspect`, { hf_url: target }, 90000));
  if (!ins.supported) throw new Error(`the Pocket cannot import this model: ${ins.reason}`);
  if (!ins.disk.enough) throw new Error(`not enough space on the Pocket: needs ${ins.disk.need}, ${ins.disk.free} free`);
  const body = { hf_url: target };
  for (const [k, v] of Object.entries(ins._body)) if (typeof v === 'string' && v) body[k] = v;
  const key = d.authKey();
  const res = await d.fetch(`${d.base}/api/v1/models/import`, {
    method: 'POST',
    redirect: 'error',
    headers: { Accept: 'text/event-stream', 'Content-Type': 'application/json', ...(key ? { Authorization: `Bearer ${key}` } : {}) },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    let why = '';
    try { why = text(await res.text(), 300); } catch { /* no body */ }
    throw new Error(`the Pocket refused the import: HTTP ${res.status}${why ? ' ' + why : ''}`);
  }
  if (res.body && typeof res.body.getReader === 'function') {
    const reader = res.body.getReader();
    (async () => { for (;;) { const { done } = await reader.read(); if (done) break; } })().catch(() => {});
  }
  return { started: true, name: ins.name };
}

function jobRow(j) {
  const id = j.import_id || j.id;
  if (typeof id !== 'string' || !JOB_RE.test(id)) return null;
  const p = [j.progress, j.download_progress, j.percent].find((v) => typeof v === 'number');
  return {
    id,
    name: text(j.display_name || j.model_id || j.hf_repo_id || id, 200),
    status: text(j.import_status || j.status, 40),
    stage: text(j.import_stage || j.stage || j.import_phase, 60),
    progress: p == null ? null : Math.min(100, Math.max(0, p)),
    error: text((j.error && (j.error.message || j.error.reason)) || (typeof j.error === 'string' ? j.error : '') || j.message, 300),
  };
}

async function jobs(deps) {
  const d = use(deps);
  const r = await d.jget(`${d.base}/api/v1/models/import`, 15000);
  const list = r && Array.isArray(r.jobs) ? r.jobs : [];
  return list.map(jobRow).filter(Boolean);
}

async function jobControl(id, action, deps) {
  const d = use(deps);
  if (typeof id !== 'string' || !JOB_RE.test(id)) throw new Error('invalid import id');
  if (!JOB_ACTIONS.includes(action)) throw new Error('invalid action');
  const path = `${d.base}/api/v1/models/import/${encodeURIComponent(id)}`;
  const r = action === 'delete' ? await d.jdelete(path, 60000) : await d.jpost(`${path}/${action}`, {}, 60000);
  return { action, status: text(r && (r.import_status || r.status), 40), message: text(r && r.message, 200) };
}

/* Model icons for the Device window, as data: URLs. Only real images pass
 * (PNG/JPEG/WebP by their first bytes, at most 64 KB); a model without one gets
 * ''. Kept in memory for the session: the store has about a hundred icons. A
 * network failure is not cached, so the next call tries again. */
const ICON_MAX = 64 * 1024;
const iconCache = new Map();
function imageType(b) {
  if (b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.length > 12 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  return '';
}
async function icons(ids, deps) {
  const d = use(deps);
  const list = [...new Set((Array.isArray(ids) ? ids : []).filter(validId))].slice(0, 200);
  const out = {};
  const todo = list.filter((id) => {
    if (iconCache.has(id)) { out[id] = iconCache.get(id); return false; }
    return true;
  });
  for (let i = 0; i < todo.length; i += 6) {
    await Promise.all(todo.slice(i, i + 6).map(async (id) => {
      try {
        const r = await d.fetch(`${d.base}/api/v1/models/online_models/${modelPath(id)}/icon`, { redirect: 'error', signal: AbortSignal.timeout(8000) });
        let url = '';
        if (r.ok) {
          const b = Buffer.from(await r.arrayBuffer());
          const t = imageType(b);
          if (t && b.length <= ICON_MAX) url = `data:${t};base64,${b.toString('base64')}`;
        }
        iconCache.set(id, url);
        out[id] = url;
      } catch { out[id] = ''; } // not cached: try again next time
    }));
  }
  return out;
}

module.exports = {
  icons,
  catalog, download, remove, inspect, importModel, jobs, jobControl,
  // for tests
  validId, modelPath, hfUrl, imageType, _iconCache: iconCache, storeRow, summary, inspection, jobRow,
};
