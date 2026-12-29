/* AUROSANAX (borrador) · Cantidad sugerida de la receta. 1.0.0 — 29/12/2026. Nada se llena solo: solo al tocar «Usar».
 * No toca receta impresa, firma ni guardado. Freno: localStorage auro_sin_sugiere = '1'. Para deshacer: quitar su línea. */
(function (w, d) {
  'use strict';
  try { if (w.localStorage.getItem('auro_sin_sugiere') === '1') return; } catch (e) {}
  if (w.__auroSugiere) return; w.__auroSugiere = true;
  var NUM = { un: 1, una: 1, dos: 2, tres: 3, cuatro: 4 };
  var porTomaElegido = {};   /* solo en memoria de esta pantalla */
  function t0(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim(); }

  function sugerir(m, elegido) {
    var pres = t0(m.pres), frec = t0(m.frec), dur = t0(m.dur), ind = t0(m.ind).replace(/segun (la )?indicacion medica/g, ''), todo = [frec, dur, ind].join(' · ');
    if (String(m.continuo) === 'Sí') return null;
    if (/crema|gel|pomada|unguento|jarabe|suspension|solucion|gotas|spray|inhalador|locion|champu/.test(pres + ' ' + t0(m.med))) return null;
    var u = pres.match(/tableta|capsula|ovulo|comprimido|gragea|sobre|supositorio|ampolla|parche/); if (!u) return null;
    if (/segun|si hay|si (presenta|tiene)|en caso de|por razon|\bprn\b|\bsos\b|dolor o|esquema|luego|despues \d|primer dia|reducir/.test(todo)) return null;
    if (/\d\s*(a|o|-)\s*\d/.test(todo)) return null;
    if (/\b(media|mitad)\b|1\/2|½|\d[.,]\d\s*(tableta|capsula)/.test(todo)) return null;
    var x = ind.match(/\b(\d+|un|una|dos|tres|cuatro)\s+(tableta|capsula|ovulo|comprimido|sobre|ampolla|supositorio|parche)s?\b/);
    if ((ind.match(/(tableta|capsula|ovulo|comprimido|sobre|ampolla)s?\b/g) || []).length > 1) return null;
    var porToma = x ? (NUM[x[1]] || +x[1]) : (elegido || 1);
    if (!porToma || porToma > 6) return null;
    var unidad = { capsula: 'cápsula', ovulo: 'óvulo' }[u[0]] || u[0], n, cuenta, f, v;
    if (/^(en )?dosis unica$/.test(frec)) {
      if (dur && !/^(1 dia|dosis unica)$/.test(dur)) return null;
      n = porToma; cuenta = porToma + ' en dosis única';
    } else {
      if ((f = frec.match(/^cada (\d+) horas?$/))) { if (24 % +f[1]) return null; v = 24 / +f[1]; }
      else if (/^(cada (noche|dia|manana)|1 vez al dia|una vez al dia|diario)$/.test(frec)) v = 1;
      else if ((f = frec.match(/^(\d) veces al dia$/))) v = +f[1];
      else return null;
      var dd = dur.match(/^(?:por )?(\d+) (dias?|noches?|semanas?)$/); if (!dd) return null;
      var dias = +dd[1] * (/semana/.test(dd[2]) ? 7 : 1); if (!dias || dias > 90) return null;
      n = porToma * v * dias; cuenta = porToma + ' × ' + v + ' al día × ' + dias + (dias > 1 ? ' días' : ' día');
    }
    return { cantidad: n, unidad: unidad + (n > 1 ? 's' : ''), cuenta: cuenta, elegible: !x && /tableta|capsula|comprimido/.test(u[0]), porToma: porToma };
  }

  function meds() { return Array.isArray(w.medicamentosPlanSeleccionados) ? w.medicamentosPlanSeleccionados : []; }
  function filas() { var c = d.getElementById('hcMedicamentosTableBody'); return c ? Array.prototype.filter.call(c.children, function (tr) { return tr.tagName === 'TR' && tr.id !== 'hcMedicamentosEmpty'; }) : []; }
  function corto(m) { return String(m.med || '').split(/\s+/).slice(0, 2).join(' ') || 'Medicamento'; }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function irA(i, col) {
    var tr = filas()[i]; if (!tr) return false;
    if (tr.children[col] && tr.children[col].scrollIntoView) tr.children[col].scrollIntoView({ block: 'center', inline: 'center' });
    var td = tr.children[col]; if (!td) return false;
    td.dispatchEvent(new w.MouseEvent('mousedown', { bubbles: true, cancelable: true })); return true;
  }
  function usar(i, firma, n) {
    var m = meds()[i]; if (!m || huella(m) !== firma) { pintar(); return; }   /* la fila cambió: no escribir */
    if (!irA(i, 3)) return;
    var c = filas()[i] && filas()[i].children[3].querySelector('input'); if (!c) return;
    c.value = String(n); c.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  }
  function huella(m) { return [m.med, m.pres, m.cantidad, m.frec, m.dur, m.ind, m.continuo].join('\u0001'); }

  function estilos() {
    if (d.getElementById('irs-css')) return;
    var s = d.createElement('style'); s.id = 'irs-css';
    s.textContent = '#irs-caja{margin:8px 0;display:flex;flex-direction:column;gap:6px;font:400 13px/1.4 Inter,system-ui,sans-serif}'
      + '.irs{display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center;justify-content:space-between;background:#fff;border:1px solid #ead5df;border-radius:12px;padding:8px 12px;color:#4a3a43}'
      + '.irs.no{border-color:#f0c27a;background:#fffaf1}.irs .t{flex:1 1 180px}.irs b{color:#2a1020}.irs small{color:#8a7480;font-size:13px}'
      + '.irs .a{display:flex;gap:6px;align-items:center}.irs button,#apr-avance .irs-f{border:1px solid #d9b9c9;background:#fff;color:#8b1e5a;border-radius:9px;padding:4px 10px;font:700 13px Inter,system-ui,sans-serif;min-height:32px;cursor:pointer}'
      + '.irs button.u{background:#8b1e5a;border-color:#8b1e5a;color:#fff}.irs button[aria-pressed=true]{background:#f6e7ef;border-color:#8b1e5a}'
      + '#apr-avance .irs-f{margin:0 6px 4px 0;text-align:left}'
      + '@media print{#irs-caja{display:none}}';
    d.head.appendChild(s);
  }
  function faltantes() {
    var lista = [], col = { via: 2, cantidad: 3, frec: 4, dur: 5, ind: 6 };
    var rot = { via: 'vía', cantidad: 'cantidad', frec: 'frecuencia', dur: 'duración', ind: 'indicaciones' };
    var fs = filas();
    meds().forEach(function (m, i) {
      var tr = fs[i]; if (!tr) return;
      Object.keys(col).forEach(function (c) {
        var v = String(m[c] || '').trim(), td = tr.children[col[c]];
        var mal = (c === 'via' && !v) || (c === 'cantidad' && (!v || /^pendiente$/i.test(v))) || (td && td.classList.contains('apr-celfalta')) || (c === 'ind' && !v);
        if (mal) lista.push({ i: i, col: col[c], t: corto(m) + ': ' + rot[c] });
      });
    });
    return lista;
  }
  function pintarFaltas() {
    var barra = d.getElementById('apr-avance'); if (!barra) return;
    var cont = barra.querySelector('.apr-av-t > span'); if (!cont) return;
    var f = faltantes(); if (!f.length) return;
    var firma = f.map(function (x) { return x.i + '.' + x.col + x.t; }).join('|');
    if (cont.getAttribute('data-irs') === firma) return;
    cont.setAttribute('data-irs', firma); cont.textContent = '';
    f.forEach(function (x) {
      var b = d.createElement('button'); b.type = 'button'; b.className = 'irs-f'; b.textContent = x.t + ' ›';
      b.addEventListener('click', function () { irA(x.i, x.col); });
      cont.appendChild(b);
    });
  }
  function pintar() {
    var cu = d.getElementById('hcMedicamentosTableBody'), tabla = cu && cu.closest('table'), c = d.getElementById('irs-caja');
    if (!tabla) return;
    estilos();
    var html = [], datos = [];
    meds().slice(0, 20).forEach(function (m, i) {
      var k = i + '|' + m.med, s = sugerir(m, porTomaElegido[k]); if (!s) return;
      var escrito = String(m.cantidad || '').trim(), num = escrito.match(/^(\d+)(\s*(tabletas?|c[aá]psulas?|[oó]vulos?|comprimidos?|grageas?|sobres?|ampollas?|supositorios?|parches?))?$/i);
      var vacio = !escrito || /^pendiente$/i.test(escrito), distinto = !!num && +num[1] !== s.cantidad;
      var toma = s.elegible ? '<button type="button" data-p="1" data-i="' + i + '" aria-pressed="' + (s.porToma === 1) + '">1 por toma</button><button type="button" data-p="2" data-i="' + i + '" aria-pressed="' + (s.porToma === 2) + '">2 por toma</button>' : '';
      if (!vacio && !distinto && !(porTomaElegido[k])) return;
      var texto = distinto ? '<b>' + esc(corto(m)) + '</b>: escribió ' + esc(escrito) + '; según la pauta son <b>' + s.cantidad + '</b><br><small>' + esc(s.cuenta) + '</small>'
        : '<b>' + esc(corto(m)) + '</b>: ' + (vacio ? 'sugerido' : 'según la pauta') + ' <b>' + s.cantidad + ' ' + esc(s.unidad) + '</b><br><small>' + esc(s.cuenta) + '</small>';
      var boton = (vacio || distinto) ? '<button type="button" class="u" data-u="' + datos.length + '">Usar ' + s.cantidad + '</button>' : '';
      datos.push({ i: i, firma: huella(m), n: s.cantidad });
      html.push('<div class="irs' + (distinto ? ' no' : '') + '"><div class="t">' + texto + '</div><div class="a">' + toma + boton + '</div></div>');
    });
    if (!html.length) { if (c) c.remove(); return; }
    var ref = tabla.closest('.table-responsive') || tabla;
    if (!c) { c = d.createElement('div'); c.id = 'irs-caja'; ref.parentNode.insertBefore(c, ref); }
    var todo = html.join('');
    c._datos = datos;
    if (c.getAttribute('data-h') === todo) return;
    c.setAttribute('data-h', todo); c.innerHTML = todo;
  }
  d.addEventListener('click', function (e) {
    var b = e.target && e.target.closest && e.target.closest('#irs-caja button'); if (!b) return;
    e.preventDefault();
    var c = d.getElementById('irs-caja');
    if (b.hasAttribute('data-p')) { var i = +b.getAttribute('data-i'), m = meds()[i]; if (m) porTomaElegido[i + '|' + m.med] = +b.getAttribute('data-p'); pintar(); return; }
    var x = c._datos && c._datos[+b.getAttribute('data-u')]; if (x) usar(x.i, x.firma, x.n);
  });
  var t = null;
  function luego() { if (t) return; t = w.setTimeout(function () { t = null; try { pintar(); } catch (e) {} }, 220); }
  function arrancar() {
    var plan = d.getElementById('hc_plan'); if (!plan || !w.MutationObserver) return;
    new w.MutationObserver(luego).observe(plan, { childList: true, subtree: true }); luego();   /* solo se mira el Plan: nada más se vuelve lento */
  }
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', arrancar); else arrancar();
  w.auroSugiereCantidad = sugerir;
})(window, document);
