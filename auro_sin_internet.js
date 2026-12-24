/* AUROSANAX · Sin internet, el aviso sale en español (solo borrador). 1.0.0 — 24/12/2026
 * El navegador dice «Failed to fetch» cuando no hay conexión. Aquí solo se cambia ese texto.
 * No reintenta, no guarda y no toca lo enviado: el error sigue siendo un error.
 * Freno: localStorage auro_sin_texto_internet = '1' */
(function (w) {
  'use strict';
  if (w.__auroSinInternet) return;
  try { if (localStorage.getItem('auro_sin_texto_internet') === '1') return; } catch (_e) {}
  w.__auroSinInternet = true;
  var RED = /failed to fetch|networkerror when attempting|load failed/i, pedir = w.fetch;
  w.fetch = function (url, op) {
    var guarda = op && String(op.method || '').toUpperCase() === 'POST';
    return pedir.apply(this, arguments).catch(function (e) {
      if (!e || !RED.test(String(e.message || ''))) throw e;
      var n = new TypeError(guarda
        ? 'No hay conexión: no se pudo confirmar el guardado. Sus datos siguen en pantalla. Revise el internet e intente otra vez.'
        : 'No hay conexión a internet. Revise e intente otra vez.');
      n.auroOriginal = e;
      throw n;
    });
  };
})(window);
