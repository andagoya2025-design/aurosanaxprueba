/* AUROSANAX · Tilde al revés en nombres. Solo sugiere: nada cambia si no se toca «Corregir».
   Freno: localStorage.auro_sin_tildes='1'. Para deshacer: quitar la línea que carga este archivo. */
(function (w, d) {
  'use strict';
  try { if (w.localStorage.getItem('auro_sin_tildes') === '1') return; } catch (e) {}
  var IDS = /^(pNombres|pApellidos|secPacNombres|secPacApellidos)$/;
  var PAR = { 'à': 'á', 'è': 'é', 'ì': 'í', 'ò': 'ó', 'ù': 'ú', 'À': 'Á', 'È': 'É', 'Ì': 'Í', 'Ò': 'Ó', 'Ù': 'Ú' };
  function bien(v) { return String(v || '').normalize('NFC').replace(/[àèìòùÀÈÌÒÙ]/g, function (c) { return PAR[c]; }); }
  function mirar(el) {
    if (!el || !IDS.test(el.id || '')) return;
    var id = 'tilde-' + el.id, n = d.getElementById(id), v = String(el.value || '').normalize('NFC');
    if (!/[àèìòùÀÈÌÒÙ]/.test(v)) { if (n) n.remove(); return; }
    if (!n) {
      n = d.createElement('div'); n.id = id; n.setAttribute('role', 'status');
      n.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:4px;font:600 13px Inter,system-ui,sans-serif;color:#7a3300';
      n.innerHTML = '<span></span><button type="button" style="border:1px solid #d9b9c9;background:#fff;color:#8b1e5a;border-radius:8px;padding:4px 10px;font:700 13px Inter,system-ui,sans-serif;min-height:30px;cursor:pointer">Corregir</button>';
      n.querySelector('button').addEventListener('click', function () { el.value = bien(el.value); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); n.remove(); });
      el.insertAdjacentElement('afterend', n);
    }
    n.querySelector('span').textContent = 'Tilde al revés. ¿Quiso escribir «' + bien(v) + '»?';
  }
  function todos() { ['pNombres', 'pApellidos', 'secPacNombres', 'secPacApellidos'].forEach(function (i) { var e = d.getElementById(i); if (e) mirar(e); }); }
  d.addEventListener('input', function (e) { mirar(e.target); }, true);
  d.addEventListener('focusin', function (e) { if (e.target && IDS.test(e.target.id || '')) todos(); }, true);
  d.addEventListener('shown.bs.modal', todos);
  /* En la historia: aviso si el nombre de la ficha trae una tilde al revés. No cambia nada solo. */
  function historia() {
    var t = d.getElementById('hcCardNombre'); if (!t) return;
    var n = d.getElementById('tilde-historia'), v = String(t.textContent || '').normalize('NFC');
    var sel = d.getElementById('hcPacienteSelect'), id = sel ? String(sel.value || '') : '';
    if (!id || !/[àèìòùÀÈÌÒÙ]/.test(v)) { if (n) n.remove(); return; }
    if (!n) {
      n = d.createElement('div'); n.id = 'tilde-historia'; n.setAttribute('role', 'status');
      n.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:4px 0;font:600 13px Inter,system-ui,sans-serif;color:#7a3300';
      n.innerHTML = '<span>Tilde al revés en el nombre.</span><button type="button" style="border:1px solid #d9b9c9;background:#fff;color:#8b1e5a;border-radius:8px;padding:4px 10px;font:700 13px Inter,system-ui,sans-serif;min-height:30px;cursor:pointer">Abrir ficha</button>';
      n.querySelector('button').addEventListener('click', function () {
        var s = d.getElementById('hcPacienteSelect'), p = s ? String(s.value || '') : '';
        if (p && typeof w.editarPacienteModal === 'function') { w.editarPacienteModal(p); w.setTimeout(todos, 400); }
      });
      t.insertAdjacentElement('afterend', n);
    }
  }
  function vigilar() {
    var t = d.getElementById('hcCardNombre'); if (!t || !w.MutationObserver) return;
    new w.MutationObserver(historia).observe(t, { childList: true, characterData: true, subtree: true });
    historia();
  }
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', vigilar); else vigilar();
})(window, document);
