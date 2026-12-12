/* ============================================================
   AUROSANAX 1.12.2 · AJUSTES DE PANTALLA (archivo nuevo, aparte)
   Pedido del usuario 11/12/2026 19:04–19:18:
   1) Los avisos de trabajo («Verificando…», «Guardando…», «correcto»)
      no deben tapar la pantalla. Solo los IMPORTANTES (errores) salen,
      ABAJO, y quedan hasta cerrarlos.
   2) El botón flotante «Finalizar» se puede ocultar desde Configuración;
      queda así hasta volver a cambiarlo. El Finalizar del «Historial de
      atenciones» NO se toca.
   Solo presentación. No guarda datos clínicos, no toca receta, firma, voz ni Aura.
   Guarda la preferencia en la hoja «configuracion» (acción existente
   guardarConfiguracion, la misma que usa el interruptor de Aura).
   Claves: avisos_pantalla = IMPORTANTES | TODOS (por defecto IMPORTANTES)
           finalizar_flotante_visible = SI | NO (por defecto SI)
   Para deshacer todo: quitar la línea de este archivo en index.html.
   ============================================================ */
(function () {
  'use strict';
  if (window.__auroAjustesPantalla1122) return;
  window.__auroAjustesPantalla1122 = true;

  function txt(v) { return String(v == null ? '' : v).trim(); }
  function cfg() { var c = window.auroConfiguracionCentro; return (c && typeof c === 'object' && !Array.isArray(c)) ? c : {}; }
  function soloImportantes() { return txt(cfg().avisos_pantalla).toUpperCase() !== 'TODOS'; }
  function finalizarVisible() { return txt(cfg().finalizar_flotante_visible).toUpperCase() !== 'NO'; }

  window.auroAjustesPantalla = { soloImportantes: soloImportantes, finalizarVisible: finalizarVisible };

  /* ---------- estilos: avisos abajo + ocultar Finalizar flotante ---------- */
  var css = document.createElement('style');
  css.id = 'auro-ajustes-pantalla-1122';
  css.textContent =
    'body.auro-avisos-abajo .auro-save-live-toast{top:auto!important;bottom:max(18px,calc(env(safe-area-inset-bottom) + 14px))!important;transform:translateX(-50%) translateY(8px)!important}' +
    'body.auro-avisos-abajo .auro-save-live-toast.is-visible{transform:translateX(-50%) translateY(0)!important}' +
    '@media (max-width:576px){body.auro-avisos-abajo .auro-save-live-toast{bottom:max(84px,calc(env(safe-area-inset-bottom) + 78px))!important}}' +
    'body.auro-sin-finalizar-flotante #auroFinalizarFloatDock,' +
    'body.auro-sin-finalizar-flotante #auroFloatMostrarFinalizar,' +
    'body.auro-sin-finalizar-flotante .auro-finalizar-restore{display:none!important}' +
    '#auroAjustesPantallaCfg .aap-fila{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:12px 0;border-top:1px solid #f1e4ec}' +
    '#auroAjustesPantallaCfg .aap-fila:first-of-type{border-top:0}' +
    '#auroAjustesPantallaCfg .aap-fila small{display:block;color:#6b7280;font-weight:500}' +
    '#auroAjustesPantallaCfg select{min-width:170px}';
  (document.head || document.documentElement).appendChild(css);

  /* ---------- aplicar (barato: solo cambia clases si cambió algo) ---------- */
  var ultimo = '';
  function aplicar() {
    if (!document.body) return;
    var estado = (soloImportantes() ? 'I' : 'T') + (finalizarVisible() ? 'S' : 'N');
    if (estado === ultimo) return;
    ultimo = estado;
    document.body.classList.toggle('auro-avisos-abajo', soloImportantes());
    document.body.classList.toggle('auro-sin-finalizar-flotante', !finalizarVisible());
  }
  window.addEventListener('DOMContentLoaded', aplicar);
  setInterval(function () { aplicar(); pintarCfg(); }, 2000);

  /* ---------- tarjeta en Configuración (solo administrador) ---------- */
  /* mismas lecturas que Aura (aura_erp.js), ya probadas */
  function usuario() { for (var k of ['aurosanax_seguridad_usuario', 'aurosanax_seguridad_sesion']) { try { var o = JSON.parse(sessionStorage.getItem(k) || 'null'); if (o) return o.usuario && typeof o.usuario === 'object' ? o.usuario : o; } catch (_) {} } return {}; }
  function rol() { return txt(usuario().rol).toUpperCase(); }
  function api() { try { return (0, eval)("typeof API_URL!=='undefined'?API_URL:''") || window.API_URL || ''; } catch (_) { return window.API_URL || ''; } }
  function aviso(t, error) {
    if (typeof window.auroAvisoPremiumV1 === 'function') {
      window.auroAvisoPremiumV1(t, error ? { titulo: 'Pantalla', icono: '❌', color: '#b91c1c' } : undefined);
    }
  }
  var pintado = '';
  function pintarCfg() {
    var pantalla = document.getElementById('configuracion');
    if (!pantalla) return;
    var box = document.getElementById('auroAjustesPantallaCfg');
    if (rol() !== 'ADMINISTRADOR') { if (box) box.remove(); pintado = ''; return; }
    var firma = (soloImportantes() ? 'I' : 'T') + (finalizarVisible() ? 'S' : 'N');
    if (box && firma === pintado) return;
    if (!box) {
      box = document.createElement('div');
      box.id = 'auroAjustesPantallaCfg';
      box.className = 'cardx p-4';
      box.style.marginTop = '16px';
      var ancla = document.getElementById('auraErpCfg') || document.getElementById('auroRecetasConfigCard') || document.getElementById('auroModulosCard');
      if (ancla) ancla.insertAdjacentElement('afterend', box); else pantalla.appendChild(box);
    }
    pintado = firma;
    box.innerHTML =
      '<h5 class="fw-bold mb-1"><i class="bi bi-display me-2"></i>Pantalla de la consulta</h5>' +
      '<p class="text-muted mb-2">Solo cambia lo que se ve. No toca datos clínicos.</p>' +
      '<div class="aap-fila"><div><b>Avisos en pantalla</b><small>«Solo importantes»: los avisos de trabajo no tapan la pantalla; los errores salen abajo hasta cerrarlos.</small></div>' +
      '<select class="form-select" id="aapAvisos"><option value="IMPORTANTES"' + (soloImportantes() ? ' selected' : '') + '>Solo importantes, abajo</option><option value="TODOS"' + (soloImportantes() ? '' : ' selected') + '>Todos (como antes)</option></select></div>' +
      '<div class="aap-fila"><div><b>Botón flotante «Finalizar»</b><small>El Finalizar del Historial de atenciones sigue siempre disponible.</small></div>' +
      '<select class="form-select" id="aapFinalizar"><option value="SI"' + (finalizarVisible() ? ' selected' : '') + '>Mostrar</option><option value="NO"' + (finalizarVisible() ? '' : ' selected') + '>Ocultar</option></select></div>';
    box.querySelector('#aapAvisos').onchange = function () { guardar('avisos_pantalla', this.value, 'Avisos en pantalla de la consulta (IMPORTANTES o TODOS)', this); };
    box.querySelector('#aapFinalizar').onchange = function () { guardar('finalizar_flotante_visible', this.value, 'Botón flotante Finalizar visible (SI o NO)', this); };
  }
  async function guardar(clave, valor, descripcion, control) {
    control.disabled = true;
    try {
      var r = await fetch(api(), {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ accion: 'guardarConfiguracion', data: { clave: clave, valor: valor, descripcion: descripcion, modulo: 'pantalla', tipo_dato: 'texto', estado: 'Activo' } })
      });
      var j = null; try { j = await r.json(); } catch (_) {}
      if (!j || j.success === false) throw new Error((j && j.message) || 'El servidor no confirmó el cambio.');
      if (window.auroConfiguracionCentro && typeof window.auroConfiguracionCentro === 'object') window.auroConfiguracionCentro[clave] = valor;
      else { window.auroConfiguracionCentro = {}; window.auroConfiguracionCentro[clave] = valor; }
      aviso('Guardado. Queda así hasta que lo vuelvas a cambiar.');
    } catch (e) {
      aviso('No se guardó el cambio: ' + e.message, true);
    } finally {
      control.disabled = false; pintado = ''; aplicar(); pintarCfg();
    }
  }
})();
