/* "Unlock Pocket automatically" page: one password field, Save and Cancel.
 * Save goes to main through window.m3unlock.save (src/m3_unlock_preload.js);
 * the field is cleared as soon as main answers. Escape = Cancel. */
'use strict';
(function () {
  const pw = document.getElementById('pw');
  const save = document.getElementById('save');
  const cancel = document.getElementById('cancel');
  const msg = document.getElementById('msg');

  function show(text, kind) {
    msg.textContent = text;
    msg.className = kind || '';
  }
  // ipcRenderer.invoke wraps the main-side error: keep only its sentence.
  function reason(e) {
    const m = String((e && e.message) || e || 'Not saved.');
    return m.replace(/^Error invoking remote method '[^']*': (?:Error: )?/, '');
  }

  async function doSave() {
    if (save.disabled) return;
    if (!pw.value) { show('Not saved: type the Pocket password.', 'bad'); pw.focus(); return; }
    save.disabled = true;
    save.setAttribute('aria-busy', 'true');
    show('Checking with the Pocket…');
    try {
      const r = await window.m3unlock.save(pw.value);
      pw.value = '';
      pw.disabled = true;
      show((r && r.message) || 'Saved.', 'ok');
      save.hidden = true;
      cancel.textContent = 'Close';
      cancel.focus();
    } catch (e) {
      show(reason(e), 'bad');
      save.disabled = false;
      pw.focus();
      pw.select();
    } finally {
      save.removeAttribute('aria-busy');
    }
  }

  save.addEventListener('click', doSave);
  cancel.addEventListener('click', () => window.close());
  pw.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); doSave(); } });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') window.close(); });
  pw.focus();
}());
