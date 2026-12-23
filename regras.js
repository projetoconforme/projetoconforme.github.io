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
      else {
        const casa = e.uso === 'Residencial';   // só moradia pode ser do Minha Casa, Minha Vida, Faixa 1: a tela mostra a nota do GTP
        item('ca', 'Coeficiente de aproveitamento', R.fmt(r.CA), lim, 'ruim', 'Abaixo do mínimo, que é obrigatório: precisaria de ' + R.m2(Math.max(0, p.caMin * A - r.total)) + ' a mais.' + (casa ? '' : ' Fale com a SEMPLAN antes de protocolar.'), leiCA);
        r.itens[r.itens.length - 1].gtp = casa;
      }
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

  // ---------- EIV (Lei 5.502/2024, Anexo Único) ----------
  // Gerado do texto da Lei 5.313/2024, art. 43, com a classificação do Anexo Único. Marca antes do nome: * obrigatório; 5 obrigatório acima de 500 m²; 1 acima de 100 m²; t dispensado quando temporário; p dispensado quando do interesse público; sem marca, dispensado.
  const EIV = {
    CS2: 'Açougue ou casa de carnes;Adega;Agência de correios ou serviços postais;Agência de publicidade;Agência de turismo;Banca de jornais ou revistas;*Bar;Bazar;Bijuteria;Botequim;Boutique;Cafeteria ou café;Cantina;Cartório ou tabelionato;Casa de chá;Casa lotérica;Comércio de aves;*Comércio de material de construção, revestimentos ou acabamentos sem áreas de armazenamento e carga e descarga;*Comércio de produtos químicos;Comércio de refeições embaladas;5Conserto e fabricação de calçados;Conserto e restauração de joias;Copiadora;*Dedetização e desinfecção (depósito);*Drenagem e terraplanagem (pátio, estacionamento e oficina);Drogaria;5Entreposto de produtos alimentícios (atacadista);Estamparia e silkscreen;Farmácia de manipulação;Farmácia e comércio de produtos farmacêuticos e medicinais;*Frigorífico ou armazenamento;Frutaria;Garagem ou marina sem lavagem de embarcações e sem fornecimento de bombas de combustível para abastecimento de embarcações;5Hortifrutigranjeiros;Instituto de beleza;Lanchonete;Loja de conveniência e bebidas;5Mercearia ou mercado de pequeno porte;Montagem de bijuterias;Oficina de eletrodomésticos;Padaria ou panificadora;Papelaria;Pastelaria;Peixaria ou comércio de peixes e frutos do mar;Pintura de placas e letreiros;Pizzaria;Posto de venda de pães;Quitanda;Reparo e manutenção de aparelhos elétricos e eletrônicos;Reparo e manutenção de artigos de uso pessoal ou doméstico;Reparo e manutenção de equipamentos hospitalares, ortopédicos e odontológicos;Reparo e manutenção de equipamentos industriais, gráficos etc.;5Restaurante de pequeno porte;*Revenda de gás liquefeito de petróleo (glp, tipo i e ii) até 120 (cento e vinte) botijões de 13kg;Revistaria;Sacolão;Sede de empresa;*Serviço de bufê com salão de festas;Sorveteria;*Tapeçaria e reforma de móveis;Tinturaria e lavanderia;*Tornearia;Varejão de verduras e legumes;Vídeo locadoras',
    CS3: '*Academia;Administradora de bens;*Agência bancária ou banco;Agência de empregos;Agência de jornais;Agência de rádio e televisão ou congêneres;Agência de vigilância;Agenciamento de cargas;*Aluguel e arrendamento de veículos;Antiquário;*Aplicação de sinteco, pintura de móveis (depósito);5Armazenamento de alimentos;5Armazém geral;*Armazenamento e engarrafamento de derivados de petróleo;Artigos de beleza e cosméticos em geral;Artigos de cama, mesa e banho;Artigos de caça e pesca;Artigos de computadores;Artigos de decoração;Artigos de festas;Artigos de jardinagem;Artigos de presentes;Artigos religiosos;Ateliê ou comércio de cerâmica;Autoescola;Borracharia;*Canil;Casa de aviamentos;*Centro comercial;*Choperia;5Churrascaria;Clínica de repouso ou psiquiátrica;5Clínica ou consultório médico ou odontológico;5Clínica veterinária;*Coletores de entulho ou caçambeiros (pátio, estacionamento e oficina);*Comércio atacadista;Comércio de alimentos para animais;Comércio de armas e munição;Comércio de artefatos de borracha;Comércio de artefatos de couro;Comércio de artefatos de plástico;Comércio de brinquedos e artigos infantis;Comércio de cristais ou congêneres;*Comércio de defensivos agrícolas;Comércio de discos e congêneres;*Comércio de eletrodomésticos;*Comércio de estofados e colchões;Comércio de ferragens e ferramentas;*Comércio de fogos de artifício;Comércio de instrumentos musicais;Comércio de louças;Comércio de manufaturados;*Comércio de material de construção, revestimentos ou acabamentos com áreas de armazenamento e carga e descarga;Comércio de materiais de desenho;Comércio de materiais de limpeza;Comércio de materiais de pintura ou artesanato;Comércio de materiais elétricos;Comércio de materiais escolares ou de escritório;Comércio de materiais hidráulicos;Comércio de materiais médicos e dentários;Comércio de porcelanas;Comércio de tintas e vernizes;Comércio de utensílios domésticos;*Comércio ou revendedoras de veículos, acessórios e serviços mecânicos autorizados;Comércio varejista de grandes equipamentos;Confecção de carimbos;*Cooperativa;Corretora de câmbio;5Cozinha industrial (fornecimento de refeições) ou dark kitchen;*Depósito de material usado;*Edifício de consultórios;*Edifício de escritórios;*Entidade financeira;Escritório administrativo;Escritório de comércio atacadista;*Estabelecimento de ensino de cursos livres;*Estacionamento comercial;*Funerária;Imobiliária;*Garagem ou marina com lavagem de embarcações sem fornecimento de bombas de combustível para abastecimento de embarcações;*Gatil;*Jateamento de superfícies metálicas ou não metálicas (exceto paredes);*Hospital veterinário;*Hotel para animais;Joalheria;*Laboratório de análises clínicas;Laboratório de ótica e prótese;Laboratório de prótese dentária;*Laboratório de radiologia e clínicas radiológicas;*Lavador, lava rápido e polimento de veículos;Lavanderia não industrial;Leiteria;5Loja de departamentos;Loja de materiais esportivos;Loja de móveis;Loja de tecidos;5Loja de vestuários ou calçados;Lonas e toldos;Luminárias e lustres;Malharia;*Oficina de galvanização, soldagem e vulcanização;*Oficina mecânica;*Oficina de lataria e pintura;Ótica;*Posto de troca de óleo e lavagem de veículos;*Reparo e manutenção de veículos automotores, exceto caminhões, tratores e máquinas pesadas;5Restaurante de médio ou grande porte;*Retificação de motores;Revendedora ou distribuidora de bebidas;Rotisseria;Selaria;*Serralheria;*Metalúrgica;*Serraria;*Serv-car;Serviço de entregas ou delivery;*Serviço de funilaria e pintura para automóveis, camionetes, vans e motos;Serviço público em geral;Sucaria ou comércio de sucos ou refrescos;*Supermercado;Tabacaria;Tapetes e cortinas;Tipografia;Vidraçaria ou molduras',
    CS4: '*Aluguel e arrendamento de máquinas e equipamentos pesados;*Comércio de areia e pedra;*Centro de controle de voo;*Comércio de gases medicinais e industriais;*Comércio de sucatas;*Comércio varejista de combustíveis;*Comércio varejista de derivados de petróleo;*Comércio varejista de grandes equipamentos;*Depósito de inflamáveis;Editora;*Entreposto;*Estofamento e tapeçaria;*Ferro velho;*Garagem de frota de veículos;*Garagem de veículos de grande porte;*Garagem ou marina com fornecimento de bombas de combustível para abastecimento de embarcações;*Gráfica;*Grande oficina;*Grande oficina de lataria e pintura;Guarda móveis ou guarda volumes;*Hipermercado;Imprensa;Impressora;*Madeireira;*Marmoraria;*Montagem de esquadrias;*Oficina de compressores;*Oficina de dedetização;*Posto de abastecimento de aeronaves;*Posto de combustíveis;*Radioterapia;*Recapagem de pneus;*Reciclagem;*Recondicionamento de pneumáticos;*Reparo e manutenção de caminhões, tratores e afins;*Revenda de gás liquefeito de petróleo (glp, tipo i e ii) acima de 120 (cento e vinte) botijões de 13kg;*Serviço de bombas de combustível para abastecimento de veículos de empresas;*Serviço de coleta de lixo;*Serviço de funilaria e pintura para ônibus, micro-ônibus, caminhões, tratores e máquinas agrícolas;*Serviço de jato de areia;Silo;*Shopping center;*Soldagem em geral;*Transportadora;*Usina de incineração',
    I1: '1Fabricação artesanal de artigos de passamanaria, fitas, filós, rendas e bordados;1Fabricação de balas, bolos e doces caseiros;1Fabricação de calçados artesanais;1Fabricação de produtos de perfumaria e velas artesanais;1Loja de fábrica;1Micro cervejaria',
    EC1: '*Ambulatório;Berçário;Biblioteca;*Creche;*Escola especial;*Estabelecimento de assistência social;*Estabelecimento de ensino infantil;*Estabelecimento de ensino maternal;*Estabelecimento de ensino pré-escolar;*Estabelecimento de jardim de infância;Hotel para bebês;*Posto de saúde',
    EC2: 'Asilo;Auditório;Boliche;*Campo de futebol;*Casa de cultos;*Centro de recreação;tCirco;*Cinema;*Estabelecimento de ensino específico;*Estabelecimento de ensino fundamental e médio;*Hospital;*Maternidade;Museu;Piscina pública;*Pronto socorro;Ringue de patinação;*Sanatório;Sauna;Sede cultural;*Sinuca ou snooker;*Teatro;*Templo religioso;*Quadra ou salão desportivo;tParque de diversões;*Salão de festas e similares;*Clube de tiro indoor',
    EC3: '*Aeroporto;*Autódromo;*Base de treinamento militar;*Boate;*Campus universitário;*Capela mortuária;*Casa de dança;*Casa de espetáculos;*Casa noturna;*Cemitério;*Centro de convenções;*Centro de equitação;*Centro de exposições;*Centro de reintegração social;*Centro de sócio educação para cumprimento de medida restritiva de liberdade;*Clube associativo ou desportivo;*Colégio ou escola de grande porte;*Colônia de férias;Convento ou mosteiro;*Corpo de bombeiros;*Danceteria;*Bailão;*Estabelecimento de ensino superior;*Estação de tratamento de esgotos;*Estação ou subestação reguladora de energia elétrica ou telecomunicações;*Estádio;*Hipódromo;*Internato;*Jardim botânico;*Jardim zoológico;*Kartódromo;Orfanato;Ossuário;*Penitenciária ou casa de detenção;Pista de treinamento;*Quartel;pReservatório de água;tRodeio;Torre de telecomunicações'
  };
  // Nome popular que leva à atividade da lei (só para a busca).
  const APELIDO = { 'Templo religioso': 'igreja culto', 'Casa de cultos': 'igreja', 'Bar': 'boteco barzinho', 'Posto de combustíveis': 'gasolina', 'Comércio varejista de combustíveis': 'posto gasolina', 'Lavador, lava rápido e polimento de veículos': 'lava jato carro', 'Mercearia ou mercado de pequeno porte': 'mercadinho minimercado', 'Estabelecimento de ensino infantil': 'escola escolinha', 'Estabelecimento de ensino fundamental e médio': 'escola colegio', 'Estabelecimento de ensino superior': 'faculdade universidade', 'Estabelecimento de ensino de cursos livres': 'curso escola', 'Clínica ou consultório médico ou odontológico': 'dentista medica', 'Clínica veterinária': 'pet shop', 'Comércio de alimentos para animais': 'pet shop racao', 'Armazém geral': 'galpao barracao deposito', 'Salão de festas e similares': 'eventos buffet', 'Serviço de bufê com salão de festas': 'buffet eventos', 'Quadra ou salão desportivo': 'esportes society', 'Campo de futebol': 'society', 'Autoescola': 'auto escola', 'Posto de saúde': 'ubs', 'Loja de vestuários ou calçados': 'roupas', 'Instituto de beleza': 'salao estetica', 'Posto de troca de óleo e lavagem de veículos': 'lava jato', 'Farmácia e comércio de produtos farmacêuticos e medicinais': 'drogaria' };
  const simples = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  R.eiv = Object.entries(EIV).flatMap(([g, l]) => l.split(';').map(x => { const c = /^[*51tp](?=[A-ZÀ-Ú])/.test(x) ? x[0] : '', n = c ? x.slice(1) : x; return { n, g, c, b: simples(n + ' ' + (APELIDO[n] || '')).split(' ') }; }));
  for (const a of R.eiv) if (R.eiv.some(b => b.n === a.n && b.c !== a.c)) a.d = true;   // mesma atividade em dois grupos com classificação diferente
  R.eivTexto = a => a.d ? 'Depende do porte: confirme com a SEMPLAN' : { '*': 'EIV obrigatório', 5: 'EIV obrigatório acima de 500 m²', 1: 'EIV obrigatório acima de 100 m²', t: 'Dispensado só quando temporário', p: 'Dispensado quando do interesse público', '': 'Dispensado' }[a.c];
  // true: precisa; false: dispensado; null: falta a área ou depende de confirmação.
  R.eivExige = (a, area) => a.d || a.c === 'p' ? null : a.c === '*' || a.c === 't' ? true : a.c === '' ? false : area > 0 ? area > (a.c === '5' ? 500 : 100) : null;
  R.eivBusca = q => {
    const t = simples(q).split(' ').filter(x => x.length > 1 && !/^(de|da|do|das|dos|ou|com|em)$/.test(x)); if (!t.length) return [];
    const nota = a => (a.b[0].startsWith(t[0]) ? 0 : 2) + (a.b.includes(t[0]) ? 0 : 1);
    return R.eiv.map((a, i) => ({ a, i })).filter(({ a, i }) => (!a.d || R.eiv.findIndex(b => b.n === a.n) === i) && t.every(x => a.b.some(w => w.startsWith(x) || (x.length > 5 && w.includes(x)) || (x.length > 4 && w.length > 3 && x === w + 's')))).sort((x, y) => nota(x.a) - nota(y.a) || x.a.n.length - y.a.n.length).slice(0, 8);
  };
  // ---------- licença (CO, arts. 31, 32, 36 e 95) ----------
  const LEI_EIV = 'Lei 5.502/2024, arts. 6º e 10 e Anexo Único; Lei 5.586/2025, art. 32, §1º';
  R.licenca = q => {
    if (q.obra === 'reparo') return { id: 'dispensa', nome: 'Não precisa de alvará', x: 'Podem ser dispensados: pintura, revestimento, forro, piso, elétrica e hidráulica, troca do telhado sem aumentar a altura, calçada, muro, impermeabilização e reforma simples, sem mexer na estrutura, sem acrescentar paredes, sem aumentar a área e sem mudar o uso.', cond: 'Só vale se a obra respeitar o uso do solo, não precisar de licença ambiental e o imóvel não for protegido. Muro com mais de 3,50 m precisa de responsável técnico. Na dúvida, consulte a SEMPLAN.', lei: 'Lei 5.586/2025, arts. 31 e 73', docs: false };
    if (q.obra === 'habite') return { id: 'habite', nome: 'Carta de Habite-se', x: 'Para obra concluída que já tem alvará e projeto aprovado.', lei: 'Lei 5.586/2025, arts. 95 e 96', docs: true };
    const conv = (q.area || 0) > 750 + EPS || q.pav === 'mais', reg = q.obra === 'reg';
    if (q.especial) return { id: 'especial', nome: 'Licenciamento especial', x: 'Área pública ou da União, preservação ambiental, entorno militar, faixa de domínio, área sem zoneamento ou imóvel protegido.', cond: 'As autorizações específicas entram junto. Fale com a SEMPLAN antes de protocolar.', lei: 'Lei 5.586/2025, arts. 32, §3º, e 43', docs: true, reg };
    if (conv) return { id: 'conv', nome: 'Licenciamento convencional', x: 'Mais de 750 m² ou mais de 2 pavimentos, sem contar o subsolo. Pede projeto arquitetônico.', rota: ['Conferência dos documentos', 'Análise do projeto', 'Emissão do alvará', 'Fiscalização'], lei: 'Lei 5.586/2025, arts. 32, §2º, e 42', docs: true, reg };
    if (q.eiv) return { id: 'conv', nome: 'Licenciamento convencional', x: 'Atividade sujeita ao Estudo de Impacto de Vizinhança não entra no simplificado, mesmo com até 750 m² e até 2 pavimentos. Pede projeto arquitetônico.', lei: LEI_EIV, docs: true, reg };
    if (q.orgao) return { id: 'conv', nome: 'Fora do simplificado', x: 'O simplificado não vale quando a obra precisa de análise de outro órgão, como Bombeiros, Agevisa ou Sedam.', cond: 'Confirme a modalidade com a SEMPLAN e já junte a aprovação do outro órgão.', lei: 'Lei 5.586/2025, art. 32, §1º', docs: true, reg };
    if (q.normal) return { id: 'conv', nome: 'Licenciamento convencional', x: 'Na lei, o processo normal se chama licenciamento convencional. Pede projeto arquitetônico.', lei: 'Lei 5.586/2025, arts. 32, §2º, e 42', docs: true, reg };
    return { id: 'simpl', nome: 'Licenciamento simplificado', x: 'Residencial ou comercial de até 750 m² e até 2 pavimentos (sem contar o subsolo), sem análise de outro órgão e sem EIV. Pede projeto simplificado.', rota: ['Conferência dos documentos', 'Emissão do alvará', 'Análise do projeto', 'Fiscalização'], lei: 'Lei 5.586/2025, arts. 32, §1º, e 41', docs: true, reg };
  };

  // Lista do que vai no protocolo, na ordem dos campos do sistema da Prefeitura (formulários dos 5 serviços, conferidos em 23/12/2026).
  // Só entra o que a lei exige (Lei 5.586/2025, arts. 45 e 95) ou o que o formulário pede; "lei" diz de onde vem. "dica" é o erro que mais faz o documento voltar.
  R.documentos = ({ lic, area, obra, eiv, orgao }) => {
    if (!lic || !lic.docs) return [];
    const CO = a => 'Lei 5.586/2025, ' + a, FORM = 'Formulário da Prefeitura', F = [], O = [], S = [], P = [];
    const em = l => (id, n, dica, lei, link) => { const x = { id, n, dica, lei, link }; l.push(x); return x; };
    const d = em(F), o = em(O), s = em(S), p = em(P), trt = !(area > 80), hab = lic.id === 'habite', padrao = lic.id === 'padrao';
    const FOTO = 'CPF e RG, ou CNH, carteira profissional, passaporte ou outro documento oficial com foto e CPF.';
    // itens que se repetem nos formulários
    const ender = () => d('end', 'Comprovante de endereço de até 3 meses', 'Última conta de água ou energia, ou declaração assinada pela Fazenda Municipal.', hab ? FORM : CO('art. 45, II') + '; prazo: formulário da Prefeitura');
    const cnd = () => { d('cnd', 'Certidão negativa de débitos do imóvel', 'Válida no dia do protocolo. Positiva com efeito de negativa também serve; com a positiva, o processo ' + (hab ? 'pode ser arquivado.' : 'é devolvido.'), hab ? FORM : CO('art. 45, IV') + '; formulário da Prefeitura').url = ['Emitir no Portal do Contribuinte', 'https://tributos.cacoal.ro.gov.br/portal-contribuinte/inicio']; };
    const proc = () => s('proc', 'Se não é o dono quem abre o processo ou assina: procuração', 'Para abrir o processo, o sistema aceita procuração ou autorização. Para assinar no lugar do dono, só procuração com poder expresso para isso. Veja o quadro abaixo da lista.', 'Formulário da Prefeitura e regra de análise da SEMPLAN');
    const grupos = () => [{ g: 'Documentos principais', x: 'Cada um tem o seu campo no sistema da Prefeitura, nesta ordem.', itens: F }, { g: 'Outros documentos', x: 'Também são obrigatórios. Vão juntos no campo “Outros documentos” do sistema.', itens: O }, { g: 'Casos especiais', x: hab ? 'Obra que mudou na execução e procuração.' : padrao ? 'Procuração.' : 'Dono é empresa, matrícula de outra pessoa, procuração' + (obra !== 'amp' || lic.reg ? ', construção existente' : '') + (orgao ? '.' : ', Bombeiros.'), itens: S }, { g: 'Na prancha', x: 'O que conferir no desenho antes de protocolar.', itens: P }].filter(x => x.itens.length);

    // Taxas: hoje a Fazenda emite a guia depois do protocolo. Pela regra nova, a taxa é paga antes. Quem decide qual texto aparece é R.taxaAntes, em ferramentas.js.
    const TX = R.taxaAntes ? 'Guia e comprovante de pagamento, já na abertura do processo.' : 'Hoje a guia sai depois que você abre o processo: o setor de Fazenda emite e anexa no sistema. Você paga e envia o comprovante por lá.', TXQ = R.taxaAntes ? '' : ' (depois de abrir o processo)', TXF = ' Profissional de fora do município: a lei prevê também o ISSQN do projeto.';
    if (hab) {
      d('req', 'Requerimento padrão (Anexo III), assinado', 'Marque Habite-se total ou parcial. O número do alvará tem que ser o do documento emitido. Baixe o modelo no próprio campo do sistema.', FORM);
      ender(); cnd();
      d('alv', 'Cópia do alvará de construção', 'O da obra que está sendo entregue.', FORM);
      o('laudo', 'Laudo de Habite-se no modelo da SEMPLAN', 'Confira setor, quadra, lote, rua e bairro: laudo com dado de outro imóvel volta.', CO('art. 95, caput e §1º'));
      o('decl', 'Declaração conjunta de proprietário e responsável técnico', 'De que a obra foi feita conforme a licença, está concluída e tem condição de uso.', CO('art. 95, §1º'));
      o('rel', 'Relatório fotográfico da obra pronta', 'Fachada, calçada, recuos e ambientes.', CO('art. 95, §2º'));
      o('artl', (trt ? 'ART, RRT ou TRT' : 'ART ou RRT') + ' de laudo técnico', 'A atividade precisa ser laudo, não só projeto ou execução.', CO('art. 95, §2º'));
      s('asb', 'Se a obra mudou durante a execução: projeto “as built” (como construído)', 'A área construída não pode mudar.', FORM + '; ' + CO('art. 37, §6º'));
      proc();
      return [...grupos(), { g: 'Antes da vistoria', x: 'O que precisa estar pronto na obra.', itens: [{ id: 'calcada', n: 'Calçada executada (obra nova)', dica: 'O Habite-se de obra nova só sai com a calçada pronta e acessível.', lei: CO('art. 95, §5º'), link: 'calcada' }] }];
    }
    if (padrao) {
      d('req', 'Requerimento padrão (Anexo III), assinado', 'Peça o alvará da planta padrão e informe o número do modelo escolhido, o CPF e o telefone. Assina o proprietário ou o profissional.', CO('art. 45, I') + '; formulário da Prefeitura');
      d('taxa', 'Taxa de abertura de processo', TX, FORM);
      d('pf', 'Documento oficial com foto e CPF do proprietário', FOTO + ' Empresa, igreja ou associação: junte também o CNPJ e a ata de nomeação de quem representa.', CO('art. 45, I') + '; formulário da Prefeitura');
      ender();
      d('renda', 'Comprovante de renda familiar', '', FORM);
      cnd();
      d('teor', 'Certidão de inteiro teor atualizada', 'Peça no Cartório de Registro de Imóveis responsável pela região do terreno. Dentro da validade, livre e desembaraçada. Medidas, área, setor, quadra e lote saem dela.', CO('art. 45, III') + '; formulário da Prefeitura').forte = 'Documento principal do lote';
      d('mapa', 'Mapa da quadra', 'Peça no setor de Cadastro da Prefeitura.', FORM);
      d('art', 'ART, RRT ou TRT de execução', 'Do profissional responsável pela execução da obra.', CO('art. 45, V') + '; formulário da Prefeitura');
      o('kit', 'Projeto, RRT de projeto e memorial descritivo do modelo', 'A Prefeitura fornece. Junte com os demais documentos.', 'Check list da SEMPLAN');
      proc();
      return grupos();
    }

    const alvo = lic.reg ? 'regularização' : obra === 'amp' ? 'ampliação' : 'construção';
    d('req', 'Requerimento padrão (Anexo III), assinado', 'Marque o objeto certo (' + alvo + ') e a modalidade' + (lic.id === 'simpl' ? ' simplificada' : lic.id === 'conv' ? ' convencional' : '') + '. Preencha nome do interessado, nome e telefone do responsável técnico, e-mail, setor, quadra e lote.', CO('art. 45, I'));
    d('pf', 'Documento oficial com foto e CPF do proprietário', FOTO + ' O CPF do carimbo tem que ser igual ao do documento.', CO('art. 45, I, a') + '; formulário da Prefeitura');
    ender();
    d('teor', 'Certidão de inteiro teor dentro da validade', 'Peça no Cartório de Registro de Imóveis responsável pela região do terreno. Vai no campo “Comprovação da titularidade”. É o documento que vale para o lote: medidas, área, setor, quadra, lote e proprietário saem dela. Tem que estar válida no dia do protocolo.', CO('art. 45, III')).forte = 'Documento principal do lote';
    cnd();
    d('proj', lic.id === 'simpl' ? 'Projeto simplificado' : 'Projeto arquitetônico', 'Vai no campo “Projeto arquitetônico completo”. Sem colagem nem rasura, com todas as assinaturas.' + (lic.id === 'simpl' ? ' No simplificado, a lei pede o projeto simplificado.' : ''), CO('arts. 37, §4º, e 45, IX e §2º'));
    const ja = ['ja', (obra === 'amp' && !lic.reg ? 'Projeto' : 'Se já existe construção no lote: projeto') + ' aprovado e Habite-se do que já está construído', 'Vão no campo do projeto. Informe na prancha a área existente e a taxa de ocupação.', FORM];
    if (obra === 'amp' && !lic.reg) d(...ja);
    if (lic.reg) d('laudo', 'Laudo de Habite-se no modelo da SEMPLAN', 'Vai no campo “Memorial descritivo ou laudo técnico”. Na regularização, alvará e Habite-se são pedidos juntos.', CO('arts. 36, parágrafo único, e 95'));
    else d('memo', 'Memorial descritivo', 'Da construção nova. O campo é obrigatório no sistema.', FORM + '; não consta do art. 45 da Lei 5.586/2025');
    d('art', (trt ? 'ART, RRT ou TRT' : 'ART ou RRT') + (lic.reg ? ' de projeto e de laudo' : ' de projeto e de execução'), (lic.reg ? 'Precisa das duas atividades: projeto arquitetônico e laudo.' : 'Precisa das duas atividades: projeto arquitetônico e execução.') + ' Se forem dois profissionais, junte a dos dois.' + (trt ? ' TRT só para obra de até 80 m².' : ' Acima de 80 m², TRT não serve.'), CO('art. 45, V'));
    d('nf', 'Nota fiscal do profissional do projeto', 'Se o projeto está incluído no valor da obra, junte a declaração do profissional dizendo isso.', CO('art. 45, VI') + '; declaração: formulário da Prefeitura');
    const artTaxa = CO('arts. 22, §2º, e ' + (lic.id === 'conv' ? '42' : lic.id === 'especial' ? '43' : '41'));
    const termo = l => l('termo', 'Termo de compromisso assinado', 'O modelo se chama “Termo de responsabilidade”. Assinam o proprietário e o responsável técnico.', CO('art. 45, VII'));
    if (lic.reg) termo(d); else { d('taxa', 'Taxa de licença de construção/ISS' + TXQ, TX + TXF, artTaxa + '; formulário da Prefeitura'); termo(o); }
    o('foto', 'Foto da frente do lote com coordenadas e data', 'É um dos itens que mais faltam. A coordenada e a data têm que aparecer na foto.', CO('art. 45, VIII e §1º'), 'foto');
    if (lic.reg) {
      o('decl', 'Declaração conjunta de proprietário e responsável técnico', 'De que a obra está concluída e tem condição de uso. Acompanha o laudo.', CO('art. 95, §1º'));
      o('rel', 'Relatório fotográfico da obra', 'Fachada, calçada, recuos e ambientes. Acompanha o laudo.', CO('art. 95, §2º'));
      o('taxa', (R.taxaAntes ? 'Taxas pagas' : 'Taxas') + TXQ, TX + TXF, artTaxa);
    }
    if (eiv) o('eiv', 'Estudo de Impacto de Vizinhança (EIV), com ART ou RRT', 'Assinado pelo responsável pelo empreendimento e pelos responsáveis técnicos. Quem analisa e aprova é o Grupo Técnico Permanente (GTP) e/ou o CONCIDADE. Se pedirem ajuste, o prazo é de 30 dias corridos.', 'Lei 5.502/2024, arts. 6º, 9º, 10, 13 e 15').forte = 'Obrigatório para esta atividade';
    if (orgao) o('org', 'Aprovação dos Bombeiros, da Agevisa ou da Sedam', 'Do órgão que a sua obra exige. A dos Bombeiros vai no campo do projeto.', CO('art. 32, §1º') + '; formulário da Prefeitura');
    s('pj', 'Se o dono é empresa: contrato social, cartão CNPJ e documento do administrador', 'No lugar do documento pessoal, com a última alteração do contrato social. Quem assina tem que estar nele como administrador. Igreja ou associação: a ata de nomeação de quem representa e o estatuto.', CO('art. 45, I, b') + '; ata: formulário da Prefeitura; estatuto: check list da SEMPLAN');
    s('tit', 'Se a matrícula está no nome de outra pessoa: contrato que liga você ao lote', 'Vai junto com o inteiro teor. Contrato de compromisso ou cessão de compra e venda, registrado ou com firma reconhecida, ou outro documento listado no art. 21.', CO('arts. 18 e 21'));
    proc();
    if (obra !== 'amp' || lic.reg) s(...ja);
    if (!orgao) s('bomb', 'Certificado dos Bombeiros, de aprovação ou de isenção', 'O formulário cita no campo do projeto. Confirme com a SEMPLAN se vale para a sua obra.', FORM);

    p('medidas', 'Medidas do lote iguais às do inteiro teor', 'Frente, fundos, as duas laterais, área, setor, quadra e lote. O projeto considera o lote inteiro.', CO('arts. 45, III, e 46, I'));
    p('zona', 'Zona certa no carimbo e em todos os papéis', 'Confira pela coordenada, não pelo projeto do vizinho.', CO('art. 46, II'), 'zona');
    p('indices', 'Ocupação, coeficiente e permeabilidade conferidos', 'O coeficiente vai com duas casas, sem arredondar.', 'Lei 5.313/2024, arts. 31 a 40', 'calculadora');
    p('quadro', 'Quadro de áreas com cada construção em uma linha', 'Existente, a construir e a regularizar, separadas. Cobertura também entra. O número tem que bater com as cotas.', CO('art. 62') + ' e regra de análise da SEMPLAN');
    p('recuo', 'Recuos cotados até a projeção da cobertura', 'Varanda coberta também conta. Só o beiral de até 1,20 m, desenhado à parte, pode avançar, até metade do recuo.', CO('arts. 46, I, e 54'));
    p('passeio', 'Calçada desenhada, com as faixas cotadas e o piso tátil', 'Faixa livre de 1,50 m com piso tátil direcional contínuo e faixa de serviço de 0,75 m. Se o loteador já entregou a calçada, escreva isso na planta.', CO('arts. 46, parágrafo único, e 72') + '; Lei 5.316/2024, art. 139, §2º', 'calcada');
    p('esgoto', 'Rede de esgoto ou fossa e sumidouro indicados', '', CO('art. 46, VIII'));
    p('vaga', 'Vaga desenhada, quando exigida', 'Casa acima de 100 m² precisa de 1.', CO('art. 65 e Anexo I'), 'calculadora');
    p('assina', 'Assinaturas que não cobrem nada', 'O selo do gov.br não pode ficar sobre nome, CPF, cotas ou quadro de áreas.', 'Regra de análise da SEMPLAN', 'carimbo');
    return grupos();
  };

  // ---------- datas ----------
  R.dia = s => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); return m && +m[1] >= 2000 ? new Date(+m[1], m[2] - 1, +m[3]) : null; };
  R.mais = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  R.maisAnos = (d, n) => new Date(d.getFullYear() + n, d.getMonth(), d.getDate());
  R.dif = (a, b) => Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / 864e5);
  R.data = d => d.toLocaleDateString('pt-BR');
  R.semana = d => d.toLocaleDateString('pt-BR', { weekday: 'long' });

})();
