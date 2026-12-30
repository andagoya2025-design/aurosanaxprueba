/* AUROSANAX · tarjetas del Plan · 1.3.0 (30/12/2026): igual que IASYN 2 2.85.9 (protocolo en una fila; con varios diagnósticos
   queda abierto el principal y los demás en un renglón, se abren con «Abrir»). No lee, no guarda ni cambia datos.
   Freno: localStorage.auro_sin_tarjetas_plan='1'. Para deshacer: quitar su línea en borrador-erp.html */
(function (w, d) {
  try { if (w.localStorage.getItem('auro_sin_tarjetas_plan') === '1') return; } catch (e) {}
  var s = d.createElement('style'); s.id = 'auro-tarjetas-plan-css';
  s.textContent = [
    "#hc_plan .afv-estrella{border:1px solid #e6c98f;background:#fff;color:#8a5a00}",
    "#hc_plan .afv-estrella.si{background:#fff3d6;color:#8a5a00}",
    "#hc_plan .afv-estrella:hover{background:#fff3d6}",
    "html body #hc_plan .afv-caja{display:flex;flex-wrap:wrap;align-items:center;gap:4px 10px;margin:6px 0 0;padding:6px 8px;border:1px solid #ecd9a8;border-radius:10px;background:#fff8e8;font:400 13px/1.4 Inter,system-ui,sans-serif;color:#2a1020}",
    "html body #hc_plan .afv-t{font-weight:700;font-size:13px;color:var(--primary,#8b1e5a)}",
    "html body #hc_plan .afv-t i{color:#b97a00}",
    "html body #hc_plan .afv-n{margin-left:auto;font-size:11.5px;color:#6b5560}",
    "html body #hc_plan .afv-l{order:3;width:100%;display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,390px),1fr));gap:6px}",
    "html body #hc_plan .afv-ag b em{font:800 9px Inter,system-ui,sans-serif;color:#17703a;margin-left:4px}",
    "html body #hc_plan #auroPlanSugerenciasDx .auro-plan-dx-med-resumen{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:12px 8px;align-items:stretch;border:1px solid #ead5df;border-radius:12px;padding:8px 10px 10px;margin-top:6px;background:#fffafd}",
    "html body #hc_plan #auroPlanSugerenciasDx .auro-plan-dx-med-resumen::before{content:\"Protocolo\";grid-column:1/-1;font:700 13px Inter,system-ui,sans-serif;color:var(--primary,#8b1e5a)}",
    "html body #hc_plan #auroPlanSugerenciasDx .auro-plan-dx-med-chip{box-sizing:border-box;position:relative;display:flex;align-items:center;gap:8px;min-width:0;min-height:40px;margin:0;padding:4px 10px;border:1px solid #e3cdd8;border-radius:10px;background:#fff;box-shadow:0 1px 3px rgba(60,15,40,.06);font:600 13.5px/1.3 'Segoe UI',Inter,system-ui,sans-serif;color:#111827;letter-spacing:0;overflow-wrap:anywhere}",
    "html body #hc_plan #auroPlanSugerenciasDx .auro-plan-dx-med-chip.en-plan{color:#14532d;border-color:#9fd5b3;background:#f2fbf5}",
    "html body #hc_plan #auroPlanSugerenciasDx .auro-plan-dx-med-chip input{flex:none;width:16px;height:16px;margin:0}",
    "html body #hc_plan #auroPlanSugerenciasDx .auro-plan-dx-med-chip small{position:absolute;top:-8px;right:8px;font:700 9px/1 Inter,system-ui,sans-serif;letter-spacing:.04em;white-space:nowrap;color:#fff;background:#17703a;border-radius:999px;padding:3px 7px}",
    "html body #hc_plan #auroPlanSugerenciasDx .auro-plan-dx-actions-row{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:8px;margin:6px 0 0 auto;max-width:360px}",
    "html body #hc_plan #auroPlanSugerenciasDx .auro-plan-dx-actions-row button{min-height:30px;border-radius:8px;font-size:11px;padding:4px 8px}",
    "@media(max-width:899px){html body #hc_plan #auroPlanSugerenciasDx .auro-plan-dx-med-resumen{grid-template-columns:repeat(3,minmax(0,1fr))}}",
    "@media(max-width:560px){html body #hc_plan #auroPlanSugerenciasDx .auro-plan-dx-med-resumen{grid-template-columns:repeat(2,minmax(0,1fr))}html body #hc_plan .afv-l{grid-template-columns:minmax(0,1fr)}html body #hc_plan .afv-n{margin-left:0}html body #hc_plan #auroPlanSugerenciasDx .auro-plan-dx-actions-row{max-width:none;margin:6px 0 0}}",
    "html body #hc_plan .afv-f{display:flex;align-items:stretch;border:1px solid #d9b9c9;border-radius:12px;background:#fff;overflow:hidden;min-width:0}",
    "html body #hc_plan .afv-ag{flex:1;min-width:0;display:flex;gap:6px;align-items:center;text-align:left;border:0;background:none;color:inherit;padding:3px 8px;min-height:34px;font:inherit;cursor:pointer}",
    "html body #hc_plan .afv-ag>i{color:var(--primary,#8b1e5a);font-size:13px;flex:none}",
    "html body #hc_plan .afv-ag span{min-width:0;overflow-wrap:anywhere}",
    "html body #hc_plan .afv-ag b{display:block;font-size:13.5px;color:#111827}",
    "html body #hc_plan .afv-ag small{display:block;font-size:12.5px;line-height:1.25;color:#374151}",
    "html body #hc_plan .afv-ag:hover:not(:disabled){background:#fbeef5}",
    "html body #hc_plan .afv-ag:disabled{cursor:default;background:#f1faf4}",
    "html body #hc_plan .afv-ag:disabled>i{color:#17703a}",
    "html body #hc_plan#hc_plan .afv-ag,html body #hc_plan#hc_plan .afv-x{border-radius:0!important}",
    "html body #hc_plan .afv-x{flex:none;width:30px;border:0;border-left:1px solid #f0dfe8;background:none;color:#7d6070;font-size:14px;cursor:pointer}",
    "html body #hc_plan .afv-x:hover{background:#fdf0f0;color:#a3203f}",
    "html body #hc_plan#hc_plan #auroPlanSugerenciasDx .auro-plan-dx-med-resumen{display:flex;flex-wrap:wrap;gap:6px;padding:6px 8px 8px}",
    "html body #hc_plan#hc_plan #auroPlanSugerenciasDx .auro-plan-dx-med-resumen::before{content:\"Protocolo  ·  en verde: ya está en el Plan\";flex-basis:100%;white-space:pre;font-size:12px}",
    "html body #hc_plan#hc_plan #auroPlanSugerenciasDx .auro-plan-dx-med-chip{flex:1 1 auto;min-height:34px;padding:4px 10px;gap:7px;font-size:13.5px;white-space:nowrap;overflow-wrap:normal}",
    "html body #hc_plan#hc_plan #auroPlanSugerenciasDx .auro-plan-dx-med-chip small{display:none}",
    "html body #hc_plan#hc_plan #auroPlanSugerenciasDx .auro-plan-dx-med-chip.en-plan input{appearance:none;-webkit-appearance:none;width:auto;height:auto;border:0;background:none;opacity:1}",
    "html body #hc_plan#hc_plan #auroPlanSugerenciasDx .auro-plan-dx-med-chip.en-plan input::before{content:\"✓\";display:block;font:900 15px/1 system-ui,sans-serif;color:#17703a}",
    "html body #hc_plan .afv-l{display:flex;flex-wrap:wrap;gap:6px}",
    "html body #hc_plan .afv-f{flex:0 1 auto;border-radius:10px}",
    "html body #hc_plan .afv-ag b em{display:none}",
    "html body #hc_plan .afv-ag span{display:flex;flex-wrap:wrap;align-items:baseline;gap:0 8px}",
    "html body #hc_plan .afv-ag{min-height:34px}",
    "@media(max-width:899px){html body #hc_plan#hc_plan #auroPlanSugerenciasDx .auro-plan-dx-med-resumen{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}html body #hc_plan#hc_plan #auroPlanSugerenciasDx .auro-plan-dx-med-resumen::before{grid-column:1/-1;white-space:normal}html body #hc_plan#hc_plan #auroPlanSugerenciasDx .auro-plan-dx-med-chip{white-space:normal}html body #hc_plan .afv-f{flex:1 1 100%}}",
    "#hc_plan .auro-plan-dx-card.afv-cerrado>:not(.auro-plan-dx-card-top){display:none!important}",
    "#hc_plan .auro-plan-dx-card.afv-cerrado{padding-top:6px;padding-bottom:6px}",
    "#hc_plan .afv-cerrado>.auro-plan-dx-card-top{margin:0;align-items:center}",
    "#hc_plan .afv-plegado{display:flex;flex-wrap:wrap;align-items:center;justify-content:flex-end;gap:4px 10px;margin-left:auto;font:600 12px/1.3 Inter,system-ui,sans-serif;color:#6b5560}",
    "@media(min-width:561px){html body #hc_plan#hc_plan .auro-plan-dx-card .auro-plan-dx-card-top:has(.afv-plegado){display:flex;flex-direction:row;flex-wrap:nowrap;align-items:center;justify-content:flex-start;gap:10px}html body #hc_plan#hc_plan .auro-plan-dx-card .auro-plan-dx-card-top .afv-plegado{width:auto;margin:0 0 0 auto;grid-column:auto}}",
    "#hc_plan .afv-plegado .f{color:#8a5a00}",
    "#hc_plan .afv-plegado .p{color:#17703a}",
    "#hc_plan .afv-plegado .m{color:#a3203f}",
    "#hc_plan .afv-plegado button{min-height:32px;min-width:84px;border:1px solid #d9b9c9;border-radius:8px;background:#fff;color:#8b1e5a;font:700 12px Inter,system-ui,sans-serif;cursor:pointer}",
    "#hc_plan .afv-plegado button:hover{background:#fbeef5}",
    "@media(max-width:560px){#hc_plan .auro-plan-dx-card-top{flex-wrap:wrap}#hc_plan .afv-plegado{width:100%;justify-content:flex-start}#hc_plan .afv-plegado button{margin-left:auto;min-height:40px}}",
    "#hc_plan .afv-ag b em{display:none}"
].join('');
  d.head.appendChild(s);

  function el(id) { return d.getElementById(id); }
  function txt(v) { return String(v == null ? '' : v).trim(); }
  function cie(v) { return txt(v).toUpperCase().replace(/[^A-Z0-9]/g, ''); }
  function grupos() { try { return (w.auroPlanAgruparSugerenciasPorDiagnostico() || []).filter(Boolean); } catch (e) { return []; } }
  var abiertos = {}, reloj = null;
  function plegar() {
    var visor = el('auroPlanSugerenciasDx'); if (!visor) return;
    var gs = grupos(), cards = visor.querySelectorAll('[data-auro-dx-card-index]');
    var hayPrincipal = gs.some(function (g) { return g.principal; });
    Array.prototype.forEach.call(cards, function (card) {
      var i = +card.getAttribute('data-auro-dx-card-index'), g = gs[i], top = card.querySelector('.auro-plan-dx-card-top'); if (!g || !top) return;
      var barra = top.querySelector('.afv-plegado'), n = card.querySelectorAll('.auro-plan-dx-med-chip').length;
      if (cards.length < 2 || !card.querySelector('.auro-plan-dx-actions-row')) { if (barra) barra.remove(); if (card.classList.contains('afv-cerrado')) card.classList.remove('afv-cerrado'); return; }
      var k = txt(w.planState && w.planState.atencionActual) + '|' + (cie(g.codigo) || i);
      var abierto = k in abiertos ? abiertos[k] : (hayPrincipal ? !!g.principal : i === 0);
      var nf = card.querySelectorAll('.afv-f').length, enPlan = card.querySelectorAll('.auro-plan-dx-med-chip.en-plan').length;
      var marcados = card.querySelectorAll('input[type=checkbox]:checked:not(:disabled)').length;
      var firma = [k, abierto, n, nf, enPlan, marcados].join('|');
      if (!barra) { barra = d.createElement('div'); barra.className = 'afv-plegado'; top.appendChild(barra); }
      if (barra.getAttribute('data-h') !== firma) {
        barra.setAttribute('data-h', firma); barra.textContent = '';
        if (!abierto) [['', n + ' del protocolo'], ['f', nf ? '★ ' + nf + (nf > 1 ? ' favoritos' : ' favorito') : ''], ['p', enPlan ? '✓ ' + enPlan + ' en el Plan' : ''],
          ['m', marcados ? marcados + (marcados > 1 ? ' marcados sin añadir' : ' marcado sin añadir') : '']].forEach(function (x) {
          if (!x[1]) return; var sp = d.createElement('span'); sp.className = x[0]; sp.textContent = x[1]; barra.appendChild(sp);
        });
        var b = d.createElement('button'); b.type = 'button'; b.setAttribute('data-afp', k); b.setAttribute('aria-expanded', String(abierto));
        b.textContent = abierto ? 'Cerrar ▴' : 'Abrir ▾'; barra.appendChild(b);
      }
      card.classList.toggle('afv-cerrado', !abierto);
    });
  }
  function luego() { if (reloj) return; reloj = w.setTimeout(function () { reloj = null; try { plegar(); } catch (e) { if (w.console) w.console.warn('plegado', e); } }, 60); }
  d.addEventListener('click', function (e) {
    var b = e.target && e.target.closest && e.target.closest('#hc_plan [data-afp]'); if (!b) return;
    e.preventDefault(); e.stopPropagation();
    abiertos[b.getAttribute('data-afp')] = b.getAttribute('aria-expanded') !== 'true'; plegar();
  });
  function arrancar() {
    var plan = el('hc_plan'); if (!plan || !w.MutationObserver) return;
    new w.MutationObserver(luego).observe(plan, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
    d.addEventListener('change', function (e) { if (e.target && e.target.closest && e.target.closest('#auroPlanSugerenciasDx')) luego(); });
    luego();
  }
  if (d.readyState === 'complete') arrancar(); else w.addEventListener('load', arrancar);
})(window, document);
