// regras.js: o motor de regras do Projeto Conforme. Sem tela: entra número, sai resultado com o artigo da lei.
// Fontes: Lei 5.586/2025 (Código de Obras, "CO"), Lei 5.313/2024 com a 5.526/2025 (uso do solo),
//         Lei 5.316/2024 (Plano Diretor) e Instruções Normativas 01, 02 e 03/2025.
// Índices, usos, vias e polígonos vêm de dados.js e zonas-info.js, os mesmos arquivos da calculadora da SEMPLAN.
// Mudou a lei? Muda lá (gerar-dados.ps1) e aqui só o que for texto de regra.
(function () {
  'use strict';
  const R = window.Regras = {};
  const EPS = 1e-9;

  // ---------- números ----------
  // Aceita 250 · 250,5 · 250.5 · 1.250,50 · 1.250 (mil duzentos e cinquenta)
  R.num = t => {
    if (typeof t === 'number') return isFinite(t) && t >= 0 ? t : null;
    let s = String(t == null ? '' : t).replace(/[^\d.,]/g, '');
    if (!s) return null;
    if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
    else if (/^[1-9]\d{0,2}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
    const v = parseFloat(s);
    return isFinite(v) ? v : null;
  };
  R.fmt = (v, d = 2) => v == null || !isFinite(v) ? '—' : Number(v).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
  R.m2 = v => R.fmt(v) + ' m²';
  R.pct = v => R.fmt(v * 100) + '%';
  R.corta2 = v => Math.floor(v * 100 + EPS) / 100;                 // Lei 5.313, art. 31, §2º: duas casas, sem arredondar

  // ---------- zonas ----------
  const BASE = { ZEU: 1 }, PROT = { ZPE: 1, ZPP: 1 };
  R.codigo = nome => { const i = nome.lastIndexOf(' - '); return i > 0 ? nome.slice(i + 3).trim() : nome; };
  const noAnel = (a, lon, lat) => {
    let c = false;
    for (let i = 0, j = a.length - 1; i < a.length; j = i++) {
      const [xi, yi] = a[i], [xj, yj] = a[j];
      if ((yi > lat) !== (yj > lat) && lon < (xj - xi) * (lat - yi) / (yj - yi) + xi) c = !c;
    }
    return c;
  };
  const noPoligono = (p, lon, lat) => noAnel(p.o, lon, lat) && !p.h.some(h => noAnel(h, lon, lat));
  const distancia = (a, lon, lat) => {                                // metros até a borda (segmentos, não só vértices)
    const kx = 111320 * Math.cos(lat * Math.PI / 180), ky = 110540, px = lon * kx, py = lat * ky;
    let min = Infinity;
    for (let i = 1; i < a.length; i++) {
      const ax = a[i - 1][0] * kx, ay = a[i - 1][1] * ky, dx = a[i][0] * kx - ax, dy = a[i][1] * ky - ay;
      const t = dx || dy ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy))) : 0;
      min = Math.min(min, Math.hypot(px - ax - t * dx, py - ay - t * dy));
    }
    return min;
  };
  R.localizar = (lat, lon) => {
    const dentro = [], fora = []; let limite = false, perimetro = '';
    for (const z of window.ZONAS) {
      const cod = R.codigo(z.nome); let ins = false, dist = Infinity;
      for (const p of z.poly) {
        if (noPoligono(p, lon, lat)) ins = true;
        dist = Math.min(dist, distancia(p.o, lon, lat), ...p.h.map(h => distancia(h, lon, lat)));
      }
      if (z.nome === 'Limite Municipal') limite = ins;
      else if (/^Perímetro Urbano/.test(z.nome)) { if (ins) perimetro = z.nome.replace(/^Perímetro Urbano - /, ''); }
      else (ins ? dentro : fora).push({ cod, nome: z.nome, dist });
    }
    fora.sort((a, b) => a.dist - b.dist);
    return { dentro, fora, limite, perimetro };
  };
  // Quadra pelo mapa da Prefeitura (KML de 2027): setor, número e bairro. Fora de contorno (rua), a mais próxima até 60 m.
  R.quadra = (lat, lon) => {
    const Q = window.QUADRAS; if (!Q) return null;
    let perto = null;
    for (const [setor, quadra, bi, anel] of Q.q) {
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const [x, y] of anel) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      if (lon < x0 - 0.001 || lon > x1 + 0.001 || lat < y0 - 0.001 || lat > y1 + 0.001) continue;
      const q = { setor, quadra, bairro: Q.bairros[bi] };
      if (noPoligono({ o: anel, h: [] }, lon, lat)) return { ...q, dentro: true, dist: 0 };
      const d = distancia(anel, lon, lat); if (d < 60 && (!perto || d < perto.dist)) perto = { ...q, dentro: false, dist: d };
    }
    return perto;
  };
  const corredor = c => /^CD/.test(c);
  const comum = c => !BASE[c] && !PROT[c] && !corredor(c);
  R.nomeZona = c => (window.ZONAS_INFO[c] || {}).nome || c;

  // Lê o ponto como um analista leria: zona, corredor, proteção e o que confirmar antes de fechar o carimbo.
  R.leituraZona = (lat, lon) => {
    const L = R.localizar(lat, lon), avisos = [];
    if (!L.limite) return { estado: 'fora', zona: '', avisos: [{ t: 'ruim', x: 'O ponto está fora do município de Cacoal. Confira a coordenada.' }], L };
    const base = L.dentro.find(z => comum(z.cod)) || L.dentro.find(z => BASE[z.cod]);
    const cd = L.dentro.find(z => corredor(z.cod)), prot = L.dentro.filter(z => PROT[z.cod]);
    if (!base && !cd && !prot.length) return { estado: 'sem', zona: '', avisos: [{ t: 'atencao', x: 'O ponto está no município, mas fora das zonas do mapa. Pergunte à SEMPLAN antes de projetar: área sem zoneamento segue o licenciamento especial (Lei 5.586/2025, art. 32, §3º).' }], L };
    let zona = cd ? cd.cod : base ? base.cod : '';
    if (cd && base) {
      if (cd.cod === 'CDAzul' && /^ZI/.test(base.cod)) {
        zona = base.cod;
        avisos.push({ t: 'atencao', x: 'O ponto está no Corredor Azul e também na ' + base.cod + '. Nesse encontro prevalece a zona industrial (observação do Anexo II da Lei 5.313/2024).' });
      } else avisos.push({ t: 'atencao', x: 'O ponto está na faixa do ' + R.nomeZona(cd.cod) + ', sobre a ' + base.cod + '. Os índices do corredor são para o lote de frente para a via dele (Lei 5.313/2024, art. 25). Se o seu lote não tem frente para essa via, ou se houver dúvida, confirme a zona com a SEMPLAN antes de fechar o carimbo.' });
    }
    for (const p of prot) avisos.push({ t: 'ruim', x: 'O ponto está em ' + R.nomeZona(p.cod) + ' (' + p.cod + '). Consulte a SEMPLAN e o órgão ambiental antes de projetar.' });
    if (base) {
      const viz = L.fora.find(z => comum(z.cod));
      if (viz && viz.dist < 15) avisos.push({ t: 'atencao', x: 'A divisa com a ' + viz.cod + ' passa a uns ' + Math.max(1, Math.round(viz.dist)) + ' m daqui. O GPS do celular erra alguns metros: marque o ponto no meio do lote e confira de novo.' });
    }
    if (!cd) for (const z of L.fora.filter(z => corredor(z.cod) && z.dist < 60)) avisos.push({ t: 'atencao', x: 'O ' + R.nomeZona(z.cod) + ' passa a uns ' + Math.max(1, Math.round(z.dist)) + ' m. Se o lote tem frente para a via do corredor, os índices são os dele.' });
    const inf = window.ZONAS_INFO[zona];
    if (inf && inf.semIndice) avisos.push({ t: 'ruim', x: 'A ' + zona + ' não tem tabela de índices na lei: os parâmetros vêm de legislação específica. Consulte a SEMPLAN.' });
    if (!L.perimetro) avisos.push({ t: 'atencao', x: 'O ponto está fora do perímetro urbano do mapa.' });
    return { estado: 'ok', zona, base: base ? base.cod : '', corredor: cd ? cd.cod : '', avisos, L };
  };

  // ---------- coordenada ----------
  // Aceita decimal, graus/minutos/segundos, link do Google Maps e UTM (fuso 20 S, SIRGAS 2000).
  const utm20 = (E, N) => {
    const a = 6378137, f = 1 / 298.257222101, k0 = 0.9996, e2 = f * (2 - f), ep = e2 / (1 - e2), x = E - 5e5, M = (N - 1e7) / k0;
    const mu = M / (a * (1 - e2 / 4 - 3 * e2 * e2 / 64 - 5 * e2 ** 3 / 256)), e1 = (1 - Math.sqrt(1 - e2)) / (1 + Math.sqrt(1 - e2));
    const p = mu + (3 * e1 / 2 - 27 * e1 ** 3 / 32) * Math.sin(2 * mu) + (21 * e1 * e1 / 16 - 55 * e1 ** 4 / 32) * Math.sin(4 * mu) + 151 * e1 ** 3 / 96 * Math.sin(6 * mu);
    const s = Math.sin(p), c = Math.cos(p), t = Math.tan(p), C = ep * c * c, T = t * t, n = a / Math.sqrt(1 - e2 * s * s), r = a * (1 - e2) / (1 - e2 * s * s) ** 1.5, D = x / (n * k0);
    const lat = p - n * t / r * (D * D / 2 - (5 + 3 * T + 10 * C - 4 * C * C - 9 * ep) * D ** 4 / 24 + (61 + 90 * T + 298 * C + 45 * T * T - 252 * ep - 3 * C * C) * D ** 6 / 720);
    const lon = (D - (1 + 2 * T + C) * D ** 3 / 6 + (5 - 2 * C + 28 * T - 3 * C * C + 8 * ep + 24 * T * T) * D ** 5 / 120) / c;
    return [lat * 180 / Math.PI, -63 + lon * 180 / Math.PI];
  };
  R.utm20 = utm20;
  R.lerCoord = txt => {
    const s = String(txt || '').trim();
    if (!s) return null;
    // Em Cacoal a latitude fica perto de 11° S e a longitude perto de 61° O: dá para corrigir ordem e sinal esquecido.
    const ok = (p, q, obs) => {
      let a = Math.abs(p), b = Math.abs(q); if (a > b) [a, b] = [b, a];
      return a > 10.5 && a < 12.5 && b > 60 && b < 62.5 ? { lat: -a, lon: -b, obs: obs || '' } : { erro: 'Essa coordenada não fica em Cacoal. O formato esperado é -11.4386, -61.4472.' };
    };
    const n = v => parseFloat(String(v).replace(',', '.'));
    let m;
    if (/https?:|goo\.gl|google\./i.test(s)) {
      let u = s; try { u = decodeURIComponent(s); } catch (e) { /* link com % solto: usa como veio */ }
      if ((m = /!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/.exec(u))) return ok(m[1], m[2]);
      if ((m = /[?&](?:q|query|ll|destination)=(-?\d+\.\d+)[,\s+]+(-?\d+\.\d+)/.exec(u))) return ok(m[1], m[2]);
      if ((m = /\/(?:place|search)\/(-?\d+\.\d+)[,\s+]+(-?\d+\.\d+)/.exec(u))) return ok(m[1], m[2]);
      if ((m = /@(-?\d+\.\d+),(-?\d+\.\d+)/.exec(u))) return ok(m[1], m[2], 'O link traz o centro da tela, não um ponto marcado: confira no mapa se caiu no lote.');
      return { erro: 'Esse link é curto e não traz a coordenada escrita. No Google Maps, toque e segure em cima do lote, copie os números que aparecem e cole aqui.' };
    }
    const g = [...s.matchAll(/(\d{1,3})\s*[°ºo]\s*(\d{1,2})\s*['’′´]\s*(\d{1,2}(?:[.,]\d+)?)?/gi)];
    if (g.length >= 2) return ok(...g.slice(0, 2).map(x => +x[1] + x[2] / 60 + (x[3] ? n(x[3]) : 0) / 3600));
    const v = (s.match(/-?\d+(?:[.,]\d+)?/g) || []).map(n);
    if (v.length < 2) return { erro: 'Faltou um dos dois números. O formato esperado é -11.4386, -61.4472.' };
    const grandes = (s.replace(/(\d)\.(?=\d{3}(\D|$))/g, '$1').match(/\d+(?:[.,]\d+)?/g) || []).map(n).filter(x => x > 1e5);
    if (grandes.length >= 2) {
      const E = Math.min(grandes[0], grandes[1]), N = Math.max(grandes[0], grandes[1]);
      if (E < 1e6 && N > 8e6 && N < 1e7) return ok(...utm20(E, N), 'Li como UTM, fuso 20 S (SIRGAS 2000).');
    }
    return ok(v[0], v[1]);
  };

  // ---------- índices ----------
  R.param = (zona, uso) => window.PARAMS.find(p => p.zona === zona && p.uso === uso) || null;
  R.usosDaZona = z => window.PARAMS.filter(p => p.zona === z).map(p => p.uso);

  // e: {zona, uso, esquina, obra:'nova'|'amp'|'reg', anterior, semEmbargo, area, perm, ht, moradias, comercial, edifs:[{nome, pav:[m²…], proj}]}
  R.calcular = e => {
    const p = R.param(e.zona, e.uso), r = { p, itens: [], falta: [], avisos: [] };
    const ed = (e.edifs || []).map(x => {
      const pav = (x.pav || []).map(v => R.num(v) || 0), total = pav.reduce((a, b) => a + b, 0);
      return { nome: x.nome, pav, total, impl: Math.max(pav[0] || 0, R.num(x.proj) || 0), nPav: pav.reduce((n, v, i) => v > 0 ? i + 1 : n, 0) };
    });
    r.edifs = ed;
    r.total = ed.reduce((a, x) => a + x.total, 0); r.impl = ed.reduce((a, x) => a + x.impl, 0); r.nPav = Math.max(0, ...ed.map(x => x.nPav));
    const A = e.area, inf = window.ZONAS_INFO[e.zona];
    if (!e.zona) r.falta.push('a zona'); else if (!p) r.falta.push(inf && inf.semIndice ? 'uma zona com tabela de índices' : 'um uso previsto para a zona');
    if (!(A > 0)) r.falta.push('a área do lote');
    if (!(r.total > 0)) r.falta.push('a área construída');
    if (!p || !(A > 0) || !(r.total > 0)) return r;

    r.TO = r.impl / A; r.PM = e.perm == null ? null : e.perm / A; r.CA = R.corta2(r.total / A);
    const item = (id, nome, texto, limite, t, msg, lei) => r.itens.push({ id, nome, texto, limite, t, msg, lei });

    const sobra = A * p.to - r.impl;
    item('to', 'Taxa de ocupação', R.pct(r.TO), 'máximo ' + R.pct(p.to), r.TO <= p.to + EPS ? 'ok' : 'ruim',
      r.TO <= p.to + EPS ? 'Ainda cabem ' + R.m2(sobra) + ' no chão.' : 'Passou ' + R.m2(-sobra) + ' do que o lote permite no chão.', 'Lei 5.313/2024, art. 33 e Anexo II');

    if (e.obra !== 'nova' && e.anterior) item('perm', 'Permeabilidade', r.PM == null ? '—' : R.pct(r.PM), 'não exigida', 'na', 'Obra principal anterior às leis de 2024.', 'IN 01/2025, art. 2º');
    else if (r.PM == null) item('perm', 'Permeabilidade', '—', 'mínimo ' + R.pct(p.perm), 'falta', 'Informe a área permeável. O mínimo aqui é ' + R.m2(A * p.perm) + '.', 'Lei 5.313/2024, art. 40 e Anexo II');
    else item('perm', 'Permeabilidade', R.pct(r.PM), 'mínimo ' + R.pct(p.perm), r.PM + EPS >= p.perm ? 'ok' : 'ruim',
      r.PM + EPS >= p.perm ? 'O mínimo é ' + R.m2(A * p.perm) + '.' : 'Faltam ' + R.m2(A * p.perm - e.perm) + ' de área permeável.', 'Lei 5.313/2024, art. 40 e Anexo II');

    const lim = 'de ' + R.fmt(p.caMin) + ' a ' + R.fmt(p.caBas), leiCA = 'Lei 5.313/2024, arts. 31, §2º, e 32 e Anexo II';
    if (p.caMax != null && r.CA > p.caMax + EPS) item('ca', 'Coeficiente de aproveitamento', R.fmt(r.CA), lim, 'ruim', 'Passou do máximo da zona, que é ' + R.fmt(p.caMax) + '.', leiCA);
    else if (r.CA > p.caBas + EPS) item('ca', 'Coeficiente de aproveitamento', R.fmt(r.CA), lim, 'atencao', 'Acima do básico: só com outorga onerosa, que depende de lei específica. Fale com a SEMPLAN antes de protocolar.', 'Lei 5.313/2024, art. 32, §1º, e Anexo II');
    else if (r.CA + EPS < p.caMin) {
      if (e.obra === 'reg' && e.semEmbargo) item('ca', 'Coeficiente de aproveitamento', R.fmt(r.CA), 'mínimo não exigido', 'na', 'Regularização de obra já executada, sem embargo nem pedido de licença anterior ou negado.', 'IN 03/2025, art. 1º');
      else item('ca', 'Coeficiente de aproveitamento', R.fmt(r.CA), lim, 'ruim', 'Abaixo do mínimo, que é obrigatório: precisaria de ' + R.m2(Math.max(0, p.caMin * A - r.total)) + ' a mais. Fale com a SEMPLAN antes de protocolar.', leiCA);
    } else item('ca', 'Coeficiente de aproveitamento', R.fmt(r.CA), lim, 'ok', 'Vai no carimbo com duas casas, sem arredondar.', leiCA);

    if (r.nPav > 0 && p.pavBas != null) {
      const mx = p.pavMax, t = mx != null && r.nPav > mx ? 'ruim' : r.nPav > p.pavBas ? 'atencao' : 'ok';
      item('pav', 'Pavimentos', String(r.nPav), 'até ' + p.pavBas + (mx != null && mx !== p.pavBas ? ' (máximo ' + mx + ')' : ''), t,
        t === 'ok' ? 'Dentro do básico da zona.' : t === 'ruim' ? 'Passou do máximo da zona.' : 'Acima do básico: confira a condição no Anexo II.', 'Lei 5.313/2024, art. 34 e Anexo II');
    }
    const alt = inf && inf.alt && inf.alt[e.uso];
    if (e.ht > 0 && alt) {
      const t = alt[1] != null && e.ht > alt[1] + EPS ? 'ruim' : e.ht > alt[0] + EPS ? 'atencao' : 'ok';
      item('ht', 'Altura', R.fmt(e.ht) + ' m', 'até ' + R.fmt(alt[0]) + ' m' + (alt[1] == null ? '' : ' (máximo ' + R.fmt(alt[1]) + ' m)'), t,
        t === 'ok' ? 'Dentro do básico da zona.' : t === 'ruim' ? 'Passou do máximo da zona.' : 'Acima do básico: confira a condição no Anexo II.', 'Lei 5.313/2024, art. 34 e Anexo II');
    }
    if (p.lote != null && A + EPS < p.lote) r.avisos.push('O lote é menor que o mínimo de parcelamento da ' + e.zona + ' (' + R.m2(p.lote) + '). O mínimo vale para dividir lote; lote já registrado pode receber a obra. Confira a área no inteiro teor.');
    if (e.perm != null && e.perm + r.impl > A + EPS) r.avisos.push('Área permeável mais ocupação dá ' + R.m2(e.perm + r.impl) + ', mais que o lote. Confira as duas.');
    r.v = R.vagas({ uso: e.uso, total: r.total, moradias: e.moradias, comercial: e.comercial });
    r.recuos = R.recuos(e.zona, e.uso, e.esquina, r.nPav, e.ht);
    if (ed.filter(x => x.total > 0).length > 1) r.recuos.push({ n: 'Entre construções', v: 'o dobro do afastamento, com abertura', x: 'Entre duas construções no mesmo lote, com abertura, deixe o dobro do afastamento lateral ou de fundos da zona. Edícula ou construção de apoio: o mesmo afastamento (Lei 5.313/2024, art. 39). Edícula na divisa de fundos fica a 2,00 m da casa, no mínimo (Lei 5.586/2025, art. 61).' });
    return r;
  };

  // ---------- vagas (CO, arts. 65 e 68 e Anexo I) ----------
  R.vagas = ({ uso, total, moradias, comercial }) => {
    const lei = 'Lei 5.586/2025, arts. 65 e 68 e Anexo I', com = a => a <= 100 + EPS ? 0 : a > 500 + EPS ? null : Math.ceil(a / 200 - EPS);
    const RIT = { n: null, x: 'Definida por Relatório de Impacto de Trânsito (RIT), com responsável técnico.', lei }, mor = Math.max(1, moradias || 1);
    if (uso === 'Industrial') return RIT;
    if (uso === 'Residencial') {
      if (mor > 1) return { n: mor, x: 'Vila e multifamiliar: no mínimo 1 vaga por moradia, desenhada na planta. Kitnet de interesse social é tratada como vila (IN 02/2025). Em multifamiliar de interesse social (unidades de até 50 m²) com estacionamento coletivo, metade das vagas pode ser para moto.', lei };
      return total <= 100 + EPS ? { n: 0, x: 'Casa de até 100 m²: vaga dispensada.', lei } : { n: 1, x: 'Casa acima de 100 m²: no mínimo 1 vaga, desenhada na planta.', lei };
    }
    if (uso === 'Comercial') { const n = com(total); return n == null ? RIT : { n, x: n ? '1 vaga a cada 200 m² construídos, ou fração. Prédio de salas ou escritórios: no mínimo 1.' : 'Comércio de até 100 m²: vaga dispensada.', lei }; }
    if (total <= 100 + EPS) return { n: 0, x: 'Uso misto de até 100 m²: vaga dispensada.', lei };
    if (comercial == null) return { n: null, x: 'No uso misto a conta é por parte. Informe a área do comércio.', lei, falta: true };
    const c = com(comercial), casa = mor > 1 ? mor : total - comercial > 100 + EPS ? 1 : 0;
    return c == null ? RIT : { n: c + casa, x: 'Uso misto, proporcional a cada parte: ' + c + ' do comércio e ' + casa + ' da moradia.', lei };
  };
  // ---------- recuos (Anexo II e CO, arts. 53, 54 e 58) ----------
  R.recuos = (zona, uso, esquina, nPav, ht) => {
    const p = R.param(zona, uso), inf = window.ZONAS_INFO[zona]; if (!p || !inf) return [];
    const m = v => v === 'facultado' ? 'livre' : v == null ? 'a tabela não traz' : R.fmt(v) + ' m', out = [];
    const front = typeof p.recuoF === 'number' ? p.recuoF : null, seg = !/zona de base/i.test(String(p.recuoF || ''));
    out.push({ n: 'Frente', v: front != null ? R.fmt(front) + ' m' : seg && p.recuoF ? 'livre' : 'conforme a zona', x: 'Meça até a projeção da cobertura, não só até a parede. Beiral de até 1,20 m, desenhado à parte, pode avançar até metade do recuo (Lei 5.586/2025, art. 54).' + (uso === 'Misto' && (front == null || front < 3) ? ' Atenção: o Código de Obras proíbe recuo de frente menor que 3,00 m em edificação de uso residencial (art. 58, §3º). Se houver moradia, confirme com a SEMPLAN antes de usar o recuo da tabela.' : '') });
    if (esquina) out.push({ n: 'Outra rua (esquina)', v: front != null ? 'mínimo 1,50 m' : 'livre', x: front != null ? 'A frente principal, escolhida no projeto, leva o recuo de frente. A outra pode usar o recuo lateral, mas nunca menos de 1,50 m, mesmo onde a tabela diz livre (Lei 5.313/2024, art. 36, e nota do Anexo II; Lei 5.586/2025, art. 58). Duas ou mais casas com fachada para ruas diferentes: recuo de frente cheio nas duas (art. 58, §1º).' : 'O recuo de frente desta zona é livre na tabela. Lote de esquina tem duas frentes (Lei 5.313/2024, art. 36; Lei 5.586/2025, art. 58).' });
    if (inf.rec) {
      const alto = inf.rec.ate && nPav > inf.rec.ate, d = alto ? (inf.rec.b && nPav <= 10 ? { sem: inf.rec.b, com: inf.rec.b } : inf.rec.c) : null;
      if (d && ht > 0) out.push({ n: 'Laterais e fundos', v: R.fmt(Math.max(1.5, ht / d.sem)) + ' m sem abertura, ' + R.fmt(Math.max(1.5, ht / d.com)) + ' m com abertura', x: 'Do ' + (inf.rec.ate + 1) + 'º pavimento em diante o recuo depende da altura total.' });
      else if (d) out.push({ n: 'Laterais e fundos', v: 'depende da altura', x: 'Do ' + (inf.rec.ate + 1) + 'º pavimento em diante o recuo é a altura total dividida por ' + d.sem + (d.com !== d.sem ? ' (sem abertura) ou ' + d.com + ' (com abertura)' : '') + ', nunca menos de 1,50 m.' });
      else {
        out.push({ n: 'Laterais', v: m(inf.rec.lat.sem) + ' sem abertura' + (inf.rec.lat.com == null ? '' : ', ' + m(inf.rec.lat.com) + ' com abertura'), x: 'Parede na divisa ou a menos de 1,50 m dela não pode ter abertura (Lei 5.586/2025, art. 53).' });
        out.push({ n: 'Fundos', v: m(inf.rec.fun.sem) + ' sem abertura' + (inf.rec.fun.com == null ? '' : ', ' + m(inf.rec.fun.com) + ' com abertura'), x: '' });
      }
    }
    return out;
  };

  // ---------- licença (CO, arts. 31, 32, 36 e 95) ----------
  R.licenca = q => {
    if (q.obra === 'reparo') return { id: 'dispensa', nome: 'Não precisa de alvará', x: 'Podem ser dispensados: pintura, revestimento, forro, piso, elétrica e hidráulica, troca do telhado sem aumentar a altura, calçada, muro, impermeabilização e reforma simples, sem mexer na estrutura, sem acrescentar paredes, sem aumentar a área e sem mudar o uso.', cond: 'Só vale se a obra respeitar o uso do solo, não precisar de licença ambiental e o imóvel não for protegido. Muro com mais de 3,50 m precisa de responsável técnico. Na dúvida, consulte a SEMPLAN.', lei: 'Lei 5.586/2025, arts. 31 e 73', docs: false };
    if (q.obra === 'habite') return { id: 'habite', nome: 'Carta de Habite-se', x: 'Para obra concluída que já tem alvará e projeto aprovado.', lei: 'Lei 5.586/2025, arts. 95 e 96', docs: true };
    const conv = (q.area || 0) > 750 + EPS || q.pav === 'mais', reg = q.obra === 'reg';
    if (q.especial) return { id: 'especial', nome: 'Licenciamento especial', x: 'Área pública ou da União, preservação ambiental, entorno militar, faixa de domínio, área sem zoneamento ou imóvel protegido.', cond: 'As autorizações específicas entram junto. Fale com a SEMPLAN antes de protocolar.', lei: 'Lei 5.586/2025, arts. 32, §3º, e 43', docs: true, reg };
    if (conv) return { id: 'conv', nome: 'Licenciamento convencional', x: 'Mais de 750 m² ou mais de 2 pavimentos, sem contar o subsolo. Pede projeto arquitetônico.', rota: ['Conferência dos documentos', 'Análise do projeto', 'Emissão do alvará', 'Fiscalização'], lei: 'Lei 5.586/2025, arts. 32, §2º, e 42', docs: true, reg };
    if (q.orgao) return { id: 'conv', nome: 'Fora do simplificado', x: 'O simplificado não vale quando a obra precisa de análise de outro órgão, como Bombeiros, Agevisa ou Sedam.', cond: 'Confirme a modalidade com a SEMPLAN e já junte a aprovação do outro órgão.', lei: 'Lei 5.586/2025, art. 32, §1º', docs: true, reg };
    return { id: 'simpl', nome: 'Licenciamento simplificado', x: 'Residencial ou comercial de até 750 m² e até 2 pavimentos (sem contar o subsolo), sem análise de outro órgão. Pede projeto simplificado.', rota: ['Conferência dos documentos', 'Emissão do alvará', 'Análise do projeto', 'Fiscalização'], lei: 'Lei 5.586/2025, arts. 32, §1º, e 41', docs: true, reg };
  };

  // Lista do que vai no protocolo. "dica" é o erro que mais faz o documento voltar.
  R.documentos = ({ lic, pj, area, terceiro, procuracao, obra }) => {
    if (!lic || !lic.docs) return [];
    const CO = a => 'Lei 5.586/2025, ' + a, D = [], P = [];
    const d = (id, n, dica, lei, link) => D.push({ id, n, dica, lei, link }), p = (id, n, dica, lei, link) => P.push({ id, n, dica, lei, link });
    const trt = !(area > 80);
    if (lic.id === 'habite') {
      d('req', 'Requerimento padrão (Anexo III), assinado', 'Marque Habite-se total ou parcial. O número do alvará tem que ser o do documento emitido.', CO('art. 45, I'));
      d('laudo', 'Laudo de Habite-se no modelo da SEMPLAN', 'Confira setor, quadra, lote, rua e bairro: laudo com dado de outro imóvel volta.', CO('art. 95, §1º'));
      d('decl', 'Declaração conjunta de proprietário e responsável técnico', 'De que a obra foi feita conforme a licença, está concluída e tem condição de uso.', CO('art. 95, §1º'));
      d('rel', 'Relatório fotográfico da obra pronta', 'Fachada, calçada, recuos e ambientes.', CO('art. 95, §2º'));
      d('artl', (trt ? 'ART, RRT ou TRT' : 'ART ou RRT') + ' de laudo técnico', 'A atividade precisa ser laudo, não só projeto ou execução.', CO('art. 95, §2º'));
      d('calcada', 'Calçada executada (obra nova)', 'O Habite-se de obra nova só sai com a calçada pronta e acessível.', CO('art. 95, §5º'), 'calcada');
      return [{ g: 'Documentos', itens: D }];
    }
    const alvo = lic.reg ? 'regularização' : obra === 'amp' ? 'ampliação' : 'construção';
    d('req', 'Requerimento padrão (Anexo III), assinado', 'Marque o objeto certo (' + alvo + ') e a modalidade' + (lic.id === 'simpl' ? ' simplificada' : lic.id === 'conv' ? ' convencional' : '') + '.', CO('art. 45, I'));
    if (pj) d('pj', 'Contrato social, cartão CNPJ e documento do administrador', 'Quem assina tem que estar no contrato social como administrador.', CO('art. 45, I, b'));
    else d('pf', 'Documento oficial com CPF', 'O CPF do carimbo tem que ser igual ao do documento.', CO('art. 45, I, a'));
    d('end', 'Comprovante de endereço', 'Recente e legível.', CO('art. 45, II'));
    d('teor', 'Certidão de inteiro teor dentro da validade', 'É o documento que vale para o lote. Medidas, área, setor, quadra, lote e proprietário saem dela; se o projeto ou outro papel disser diferente, vale o inteiro teor. Tem que estar válida no dia do protocolo.', CO('art. 45, III')); D[D.length - 1].forte = 'Documento principal do lote';
    if (terceiro) d('tit', 'Contrato que liga você ao lote', 'Se a matrícula está no nome de outra pessoa: contrato de compromisso ou cessão de compra e venda, registrado ou com firma reconhecida, ou outro documento listado no art. 21.', CO('arts. 18 e 21'));
    d('cnd', 'Certidão negativa de débitos do imóvel', 'Confira a validade: também conta a data do protocolo.', CO('art. 45, IV'));
    d('art', (trt ? 'ART, RRT ou TRT' : 'ART ou RRT') + (lic.reg ? ' de projeto e de laudo' : ' de projeto e de execução'), (lic.reg ? 'Precisa das duas atividades: projeto arquitetônico e laudo.' : 'Precisa das duas atividades: projeto arquitetônico e execução.') + (trt ? ' TRT só para obra de até 80 m².' : ' Acima de 80 m², TRT não serve.'), CO('art. 45, V'));
    d('nf', 'Nota fiscal da prestação do serviço', 'Do serviço técnico contratado.', CO('art. 45, VI'));
    d('termo', 'Termo de compromisso assinado', 'Pelo proprietário e pelo responsável técnico.', CO('art. 45, VII'));
    d('foto', 'Foto da frente do lote com coordenadas e data', 'É um dos itens que mais faltam. A coordenada e a data têm que aparecer na foto.', CO('art. 45, VIII e §1º'), 'foto');
    d('proj', lic.id === 'simpl' ? 'Projeto simplificado' : 'Projeto arquitetônico', 'Sem colagem nem rasura, com todas as assinaturas.', CO('art. 45, IX e §2º'));
    if (procuracao) d('proc', 'Procuração', 'Com poder expresso para assinar o projeto e o termo. Autorização só para acompanhar o processo não serve. Veja o quadro abaixo da lista.', 'Regra de análise da SEMPLAN');
    if (lic.reg) {
      d('laudo', 'Laudo de Habite-se no modelo da SEMPLAN', 'Na regularização, alvará e Habite-se são pedidos juntos.', CO('arts. 36, parágrafo único, e 95'));
      d('decl', 'Declaração conjunta e relatório fotográfico', 'Acompanham o laudo.', CO('art. 95, §§1º e 2º'));
    }
    d('taxa', 'Taxas pagas', 'Guia e comprovante.', CO(lic.id === 'conv' ? 'art. 42' : lic.id === 'especial' ? 'art. 43' : 'art. 41'));

    p('medidas', 'Medidas do lote iguais às do inteiro teor', 'Frente, fundos, as duas laterais, área, setor, quadra e lote. O projeto considera o lote inteiro.', CO('arts. 45, III, e 46, I'));
    p('zona', 'Zona certa no carimbo e em todos os papéis', 'Confira pela coordenada, não pelo projeto do vizinho.', CO('art. 46, II'), 'zona');
    p('indices', 'Ocupação, coeficiente e permeabilidade conferidos', 'O coeficiente vai com duas casas, sem arredondar.', 'Lei 5.313/2024, arts. 31 a 40', 'calculadora');
    p('quadro', 'Quadro de áreas com cada construção em uma linha', 'Existente, a construir e a regularizar, separadas. Cobertura também entra. O número tem que bater com as cotas.', CO('art. 62') + ' e regra de análise da SEMPLAN');
    p('recuo', 'Recuos cotados até a projeção da cobertura', 'Varanda coberta também conta.', CO('arts. 46, I, e 54'));
    p('passeio', 'Calçada desenhada, com as faixas cotadas e o piso tátil', 'Faixa livre de 1,50 m com piso tátil direcional contínuo e faixa de serviço de 0,75 m. Se o loteador já entregou a calçada, escreva isso na planta.', CO('arts. 46, parágrafo único, e 72') + '; Lei 5.316/2024, art. 139, §2º', 'calcada');
    p('esgoto', 'Rede de esgoto ou fossa e sumidouro indicados', '', CO('art. 46, VIII'));
    p('vaga', 'Vaga desenhada, quando exigida', 'Casa acima de 100 m² precisa de 1.', CO('art. 65 e Anexo I'), 'calculadora');
    p('assina', 'Assinaturas que não cobrem nada', 'O selo do gov.br não pode ficar sobre nome, CPF, cotas ou quadro de áreas. Veja o exemplo abaixo da lista.', 'Regra de análise da SEMPLAN');
    return [{ g: 'Documentos', itens: D }, { g: 'Na prancha', itens: P }];
  };

  // ---------- datas ----------
  R.dia = s => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); return m ? new Date(+m[1], m[2] - 1, +m[3]) : null; };
  R.mais = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  R.maisAnos = (d, n) => new Date(d.getFullYear() + n, d.getMonth(), d.getDate());
  R.dif = (a, b) => Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / 864e5);
  R.data = d => d.toLocaleDateString('pt-BR');
  R.semana = d => d.toLocaleDateString('pt-BR', { weekday: 'long' });

  // ---------- foto: coordenada e data gravadas pela câmera (EXIF) ----------
  R.exif = buf => {
    const v = new DataView(buf), n = v.byteLength, r = { tipo: '', lat: null, lon: null, data: '', rumo: null, giro: 1 };
    if (n < 16) return r;
    const s4 = (o, k = 4) => { let t = ''; for (let i = 0; i < k && o + i < n; i++) t += String.fromCharCode(v.getUint8(o + i)); return t; };
    r.tipo = v.getUint16(0) === 0xFFD8 ? 'jpeg' : s4(4) === 'ftyp' ? 'heic' : v.getUint32(0) === 0x89504E47 ? 'png' : s4(8) === 'WEBP' ? 'webp' : '';
    let t0 = -1;
    if (r.tipo === 'jpeg') {
      for (let o = 2; o + 4 < n;) {
        if (v.getUint8(o) !== 0xFF) { o++; continue; }
        const m = v.getUint8(o + 1); if (m === 0xDA || m === 0xD9) break; if (m === 0xFF || (m >= 0xD0 && m <= 0xD8)) { o += m === 0xFF ? 1 : 2; continue; }
        if (m === 0xE1 && s4(o + 4, 6) === 'Exif\0\0') { t0 = o + 10; break; }
        o += 2 + v.getUint16(o + 2);
      }
    } else {                                                             // HEIC, WEBP e PNG: procura o bloco Exif
      const u = new Uint8Array(buf), fim = Math.min(n - 10, 4e6);
      for (let i = 0; i < fim; i++) if (u[i] === 0x45 && u[i + 1] === 0x78 && u[i + 2] === 0x69 && u[i + 3] === 0x66 && u[i + 4] === 0 && u[i + 5] === 0 && (u[i + 6] === 0x4D || u[i + 6] === 0x49)) { t0 = i + 6; break; }
    }
    if (t0 < 0) return r;
    try {
      const le = v.getUint16(t0) === 0x4949, U2 = o => v.getUint16(o, le), U4 = o => v.getUint32(o, le);
      const dir = o => { const d = {}, k = U2(t0 + o); for (let i = 0; i < k && i < 200; i++) { const e = t0 + o + 2 + i * 12; d[U2(e)] = e; } return d; };
      const pos = e => t0 + U4(e + 8), rac = o => { const b = U4(o + 4); return b ? U4(o) / b : NaN; };
      const txt = e => { const k = U4(e + 4); return s4(k > 4 ? pos(e) : e + 8, k).replace(/\0.*$/, ''); };
      const d0 = dir(U4(t0 + 4)); if (d0[0x112]) r.giro = U2(d0[0x112] + 8) || 1;
      if (d0[0x8769]) { const x = dir(U4(d0[0x8769] + 8)), q = x[0x9003] || x[0x9004]; if (q) { const m = /^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d)/.exec(txt(q)); if (m && m[1] !== '0000') r.data = m[3] + '/' + m[2] + '/' + m[1] + ' ' + m[4] + ':' + m[5]; } }
      if (d0[0x8825]) {
        const g = dir(U4(d0[0x8825] + 8)), gms = e => { const o = pos(e); return rac(o) + (rac(o + 8) || 0) / 60 + (rac(o + 16) || 0) / 3600; };
        if (g[2] && g[4]) { const a = gms(g[2]) * (g[1] && /S/i.test(txt(g[1])) ? -1 : 1), b = gms(g[4]) * (g[3] && /W/i.test(txt(g[3])) ? -1 : 1); if (isFinite(a) && isFinite(b) && (a || b)) { r.lat = a; r.lon = b; } }
        if (g[17]) { const q = rac(pos(g[17])); if (isFinite(q)) r.rumo = q; }
      }
    } catch (e) { r.quebrado = true; }
    return r;
  };
  // Rumo da câmera por extenso, de grau em grau de 45.
  R.rumo = g => ['norte', 'nordeste', 'leste', 'sudeste', 'sul', 'sudoeste', 'oeste', 'noroeste'][Math.round(g / 45) % 8];
})();
