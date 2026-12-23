/* AUROSANAX · Entrada más rápida (solo borrador). Versión 1.0.0 — 23/12/2026
 * Qué hace: en la PRIMERA carga pide la agenda y los médicos al mismo tiempo que
 * pacientes e historias (antes: después). El orden en que se muestran no cambia.
 * No escribe nada, no guarda datos en el equipo y no toca la atención abierta.
 * Lo adelantado se usa UNA vez; se descarta si hay un guardado, cambia la sesión,
 * pasa demasiado tiempo o la respuesta no es una lista (entonces se pide como siempre).
 * Freno: localStorage auro_sin_inicio_rapido = '1' */
(function (w) {
  'use strict';
  if (w.__auroInicioRapido) return;
  var original = w.inicializarERP;
  if (typeof original !== 'function' || !w.fetch || !w.Response) return;
  w.__auroInicioRapido = true;

  var hecho = false;
  function frenado() { try { return localStorage.getItem('auro_sin_inicio_rapido') === '1'; } catch (_e) { return false; } }
  function token() { try { return sessionStorage.getItem('aurosanax_seguridad_token') || ''; } catch (_e) { return ''; } }

  function preparar() {
    var API = String((w.AUROSANAX_CONFIG && w.AUROSANAX_CONFIG.API_URL) || w.API_URL || '');
    var tk = token();
    if (!API || !tk) return;
    var abajo = w.fetch;
    var pendientes = {}, todos = [];

    ['listarCitas', 'listarMedicos'].forEach(function (accion) {
      var item = { anulado: false, llego: 0 };
      /* 60 ms después: viaja en un pedido aparte y no retrasa la lista de pacientes. */
      item.promesa = new Promise(function (r) { setTimeout(r, 60); })
        .then(function () { return item.anulado ? null : abajo.call(w, API + '?accion=' + accion + '&t=' + Date.now()); })
        .then(function (r) { return r && r.ok ? r.text() : null; })
        .then(function (texto) {
          if (!texto || !Array.isArray(JSON.parse(texto))) return null;
          item.llego = Date.now();
          return texto;
        })
        .catch(function () { return null; });
      pendientes[accion] = item;
      todos.push(item);
    });

    function anular() { todos.forEach(function (i) { i.anulado = true; }); }

    w.fetch = function (recurso, opciones) {
      try {
        if (opciones && String(opciones.method || 'GET').toUpperCase() !== 'GET') {
          var accion = '';
          try { accion = String(JSON.parse(opciones.body).accion || ''); } catch (_e) {}
          if (!/^(iasynLoteLecturas$|listar|buscar|obtener|validar)/.test(accion)) anular();
        } else if (!opciones && typeof recurso === 'string' && recurso.indexOf(API + '?accion=') === 0) {
          var m = /^\?accion=(listarCitas|listarMedicos)&t=\d+$/.exec(recurso.slice(API.length));
          var item = m && pendientes[m[1]];
          if (item && !item.anulado) {
            delete pendientes[m[1]];
            var yo = this, args = arguments;
            return item.promesa.then(function (texto) {
              if (texto && !item.anulado && token() === tk && Date.now() - item.llego < 15000) {
                return new Response(texto, { status: 200, headers: { 'Content-Type': 'application/json; charset=utf-8' } });
              }
              return abajo.apply(yo, args);
            });
          }
        }
      } catch (_e2) {}
      return abajo.apply(this, arguments);
    };
  }

  w.inicializarERP = function () {
    if (!hecho) {
      hecho = true;
      if (!frenado()) { try { preparar(); } catch (_e) {} }
    }
    return original.apply(this, arguments);
  };
})(window);
