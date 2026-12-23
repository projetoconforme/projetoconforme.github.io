// ferramentas.js: as telas públicas do Projeto Conforme. A conta e os textos da lei ficam em regras.js.
// O que a pessoa digita não sai do aparelho dela nem fica guardado: atualizar a página volta tudo ao padrão (pedido do analista, 22/12/2026). O painel do setor é outra página (painel.html).
{
  'use strict';
  const LINK = location.origin + location.pathname;                                   // site público: a página do Claude é privada e não abre para quem recebe
  const R = window.Regras, $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const h = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const ic = t => `<svg aria-hidden="true"><use href="#i-${t === 'na' ? 'falta' : t}"/></svg>`;
  const PAL = { ok: 'Atende', ruim: 'Não atende', atencao: 'Confirmar', na: 'Não se aplica', falta: 'Falta informar' };
  const sinal = (t, txt) => `<span class="sinal ${t}">${ic(t)}${h(txt || PAL[t])}</span>`;
  const nota = (t, x) => `<div class="nota ${t}">${ic(t)}<span>${h(x)}</span></div>`;

  // ---------- aviso curto e cópia ----------
  let tAviso;
  const aviso = t => { const a = $('#aviso'); a.textContent = t; a.hidden = false; clearTimeout(tAviso); tAviso = setTimeout(() => { a.hidden = true; }, 3200); };
  const copiar = async (t, ok = 'Copiado') => {
    try { await navigator.clipboard.writeText(t); aviso(ok); } catch (e) {
      const c = document.createElement('textarea'); c.value = t; c.style.cssText = 'position:fixed;left:0;top:0;opacity:0'; document.body.append(c); c.select();
      let deu = false; try { deu = document.execCommand('copy'); } catch (x) { /* sem cópia neste navegador */ } c.remove();
      aviso(deu ? ok : 'Este navegador não deixou copiar. Selecione o texto e copie.');
    }
  };
  const zap = t => 'https://wa.me/?text=' + encodeURIComponent(t);
  const gmaps = p => `https://www.google.com/maps/search/?api=1&query=${p.lat.toFixed(6)},${p.lon.toFixed(6)}`;

  // ---------- meu projeto ----------
  try { localStorage.removeItem('deprimeira.v1'); } catch (e) { /* sem acesso */ }   // projeto que as versões até 22/12/2026 guardavam
  const novo = () => ({ ponto: null, zona: '', uso: 'Residencial', obra: 'nova', anterior: false, semEmbargo: false, esquina: false, area: '', perm: '', ht: '', moradias: '', comercial: '',
    edifs: [{ nome: 'Casa', pav: [''], proj: '' }], tipo: '', areaDoc: '', pavDoc: '', ativ: '', buscaEiv: '', eiv: false, orgao: false, especial: false, pj: false, terceiro: false, procuracao: false, dCs: '', dAlv: '', dCert: '', vCert: '', foto: null });
  let P = novo();
  const salvar = () => barra();   // só na memória desta página
  const temConta = () => !!(P.area || P.perm || P.edifs.some(x => x.proj || x.pav.some(v => v)));
  const vazio = () => !temConta() && !P.zona;   // nada preenchido nos índices: a tela abre em branco, sem exemplo
  const lista = a => a.length > 1 ? a.slice(0, -1).join(', ') + ' e ' + a[a.length - 1] : a.join('');
  const pega = (o, c) => c.split('.').reduce((a, k) => a == null ? a : a[k], o);
  const poe = (c, v) => { const k = c.split('.'), u = k.pop(); k.reduce((a, x) => a[x], P)[u] = v; };
  const obraCalc = E => E.obra === 'amp' || E.obra === 'reg' ? E.obra : 'nova';
  const conta = E => R.calcular({ zona: E.zona, uso: E.uso, esquina: E.esquina, obra: obraCalc(E), anterior: E.anterior, semEmbargo: E.semEmbargo, area: R.num(E.area) || 0, perm: R.num(E.perm), ht: R.num(E.ht) || 0,
    moradias: R.num(E.moradias) || 1, comercial: R.num(E.comercial), edifs: E.edifs });
  const usosOk = () => { const u = R.usosDaZona(P.zona); if (u.length && !u.includes(P.uso)) P.uso = u[0]; };
  // Zona escolhida na caixa: o ponto do mapa continua se a zona for a dele; se não for, sai da tela e volta quando a zona dele for escolhida de novo.
  let lote = null;
  const mudaZona = z => {
    const p = P.ponto || lote, L = p && z ? R.leituraZona(p.lat, p.lon) : null; P.zona = z; lote = p;
    P.ponto = L && L.zona && (z === L.zona || (L.zona === L.corredor && z === L.base)) ? p : null; usosOk();
  };

  // Redesenha em volta da caixa de escolha, sem apagar a caixa: recriada durante a escolha, ela abria de novo e só valia na segunda vez.
  const conserva = (el, html) => {
    const v = el.querySelector('select[id]'), t = document.createElement('template'); t.innerHTML = html;
    const n = v && t.content.getElementById(v.id); if (!n || n.textContent !== v.textContent) return false;
    const sobe = (x, fim) => { const l = []; for (; x !== fim; x = x.parentNode) l.push(x); return l; }, a = sobe(v, el), b = sobe(n, t.content);
    if (a.length !== b.length || a.some((x, i) => x.tagName !== b[i].tagName || x.id !== b[i].id)) return false;
    if (v.value !== n.value) v.value = n.value;
    a.forEach((x, i) => {
      while (x.previousSibling) x.previousSibling.remove(); while (x.nextSibling) x.nextSibling.remove();
      const irmaos = [...b[i].parentNode.childNodes], k = irmaos.indexOf(b[i]); x.before(...irmaos.slice(0, k)); x.after(...irmaos.slice(k + 1));
    });
    return true;
  };
  // Troca o conteúdo de um formulário sem perder o campo em que a pessoa está.
  const troca = (el, html) => {
    const a = document.activeElement, id = a && el.contains(a) ? a.id : ''; let s = null; try { s = a.selectionStart; } catch (e) { /* tipo sem seleção */ }
    if (!conserva(el, html)) el.innerHTML = html;
    if (id && !a.isConnected) { const n = el.querySelector('#' + CSS.escape(id)); if (n) { n.focus({ preventScroll: true }); try { if (s != null) n.setSelectionRange(s, s); } catch (e) { /* idem */ } } }
  };
  const seg = (nome, leg, ops, val) => `<fieldset><legend>${h(leg)}</legend><div class="seg">${ops.map(([v, t]) => `<label><input type="radio" name="${nome}" id="${nome}-${v}" value="${v}" data-c="${nome}"${val === v ? ' checked' : ''}><span>${h(t)}</span></label>`).join('')}</div></fieldset>`;
  const marca = (c, t, v, d = '') => `<label class="marcar"><input type="checkbox" id="m-${c}" data-c="${c}"${v ? ' checked' : ''}><span>${h(t)}${d ? `<br><small class="dica">${h(d)}</small>` : ''}</span></label>`;
  const campo = (c, t, v, d = '', ph = '') => `<label class="cp">${h(t)}<input type="text" class="num" inputmode="decimal" id="c-${c.replace(/\./g, '-')}" data-c="${c}" value="${h(v)}" placeholder="${h(ph)}">${d ? `<small>${h(d)}</small>` : ''}</label>`;
  const zonasOp = v => `<option value="">Escolha a zona</option>` + window.ZONAS_ORDEM.map(g => `<optgroup label="${h(g.grupo)}">${g.cods.map(c => `<option value="${c}"${c === v ? ' selected' : ''}>${c} · ${h(R.nomeZona(c))}</option>`).join('')}</optgroup>`).join('');

  // ---------- primeira tela ----------
  const ICONES = {
    zona: 'M3 7l6-3 6 3 6-3v13l-6 3-6-3-6 3zM9 4v13M15 7v13', calculadora: 'M4 21V8h9v13M1 21h22M18 8v13M15.500 8h5M8 12v5',
    foto: 'M3 8h4l2-3h6l2 3h4v11H3zM12 10a3.500 3.500 0 100 7 3.500 3.500 0 000-7', documentos: 'M5 3h10l4 4v14H5zM15 3v4h4M8 12l2 2 4-4M8 17h7',
    processo: 'M5 4h6v5H5zM13 15h6v5h-6zM8 9v4h8v2M5 15h4M7 13v4', arquivos: 'M3 6h6l2 2h10v12H3zM12 11v6M9 14l3 3 3-3', calcada: 'M2 5h20M2 12h20M2 19h20M8 12v7M16 12v7M5 5v7', erros: 'M8 5L3 10l5 5M3 10h12a5 5 0 010 10h-4'
  };
  const campos = () => {
    const r = vazio() ? null : conta(P);
    const c = [
      ['documentos', 'Abertura de processo', 'O que juntar e o link do protocolo', P.tipo ? TIPOS[P.tipo].n : ''],
      ['processo', 'Guia do processo', 'Etapas e prazos, até o Habite-se', P.dCs ? 'Comunique-se até ' + R.data(R.mais(R.dia(P.dCs), 30)) : ''],
      ['zona', 'Zona do lote', 'Pelo mapa, pela coordenada ou pela rua', P.zona],
      ['calculadora', 'Índices, recuos e vagas', 'A conta para o carimbo', r && r.CA != null ? R.pct(r.TO) + ' e ' + R.fmt(r.CA) : ''],
      ['calcada', 'Calçada', 'Como desenhar no projeto', ''],
      ['foto', 'Foto e carimbo', 'Veja como tem que ser', ''],
      ['arquivos', 'Arquivos e modelos', 'Leis, mapas e formulários', ''],
      ['erros', 'O que mais volta', 'Confira antes de enviar', '']
    ];
    $('#campos').innerHTML = c.map(([v, t, d, x]) => `<a href="#${v}"><b>${h(t)}</b><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONES[v]}"/></svg>${x ? `<em>${h(x)}</em>` : `<span>${h(d)}</span>`}</a>`).join('');
  };

  // ---------- o que mais volta ----------
  const AVISOS = 25;
  const ERROS = [
    [5, 'Foto sem coordenada ou sem data', 'Fotografe a frente do lote com um aplicativo que escreve a coordenada e a data na própria foto.', 'foto', 'Ver o exemplo'],
    [5, 'Quadro de áreas ou índice que não fecha', 'Uma linha para cada construção, com o mesmo número das cotas. O coeficiente vai com duas casas, sem arredondar.', 'calculadora', 'Fazer a conta'],
    [4, 'Zona errada no carimbo', 'Confira pela coordenada do lote. A zona do vizinho pode ser outra, e a rua pode ser de corredor.', 'zona', 'Ver a zona'],
    [3, 'Área permeável abaixo do mínimo', 'Some só o que fica sem piso impermeável. O mínimo é de 10% ou 15%, conforme a zona e o uso.', 'calculadora', 'Fazer a conta'],
    [3, 'Recuo medido só até a parede', 'Meça até a projeção da cobertura. Varanda coberta também conta.', 'calculadora', 'Ver os recuos'],
    [3, 'Dado do lote diferente do inteiro teor', 'Copie da certidão o setor, a quadra, o lote, as medidas e a área, e desenhe o lote inteiro.', 'documentos', 'Ver a lista'],
    [3, 'Falta o papel que liga o dono ao lote', 'Se a matrícula está no nome de outra pessoa, junte o contrato de compra e venda ou de cessão, registrado ou com firma reconhecida.', 'documentos', 'Ver a lista'],
    [3, 'Laudo de Habite-se faltando ou com dado de outro lote', 'Na regularização o laudo entra junto com o pedido. Confira setor, quadra e lote.', 'documentos', 'Ver a lista'],
    [2, 'Assinatura faltando ou cobrindo o texto', 'Assinam o proprietário e o responsável técnico. O selo do gov.br não pode ficar sobre nome, CPF, cota ou quadro.', 'carimbo', 'Ver como'],
    [2, 'Certidão vencida no dia do protocolo', 'A validade conta na data em que o pedido entra. Tire a certidão perto do dia.', 'processo', 'Calcular'],
    [2, 'Requerimento com o objeto errado', 'Marque construção, ampliação ou regularização conforme a obra, e a modalidade certa.', 'documentos', 'Ver a lista'],
    [1, 'ART ou RRT sem a atividade certa', 'Obra nova: projeto e execução. Regularização: projeto e laudo. TRT só até 80 m².', 'documentos', 'Ver a lista'],
    [1, 'Vaga exigida e não desenhada', 'Casa acima de 100 m² precisa de 1 vaga na planta.', 'calculadora', 'Ver as vagas'],
    [1, 'Calçada que não aparece na planta', 'Desenhe e cote as faixas: 1,50 m livre junto ao lote, com piso tátil direcional, e 0,75 m de serviço junto ao meio-fio.', 'calcada', 'Ver como desenhar'],
    [1, 'Desenho sem identificação clara', 'Dê nome ao que está desenhado: ruas, norte e cada construção.', '', '']
  ];
  const errosHtml = L => L.map(([n, t, c, v, b]) => `<div class="erro"><h3>${h(t)}</h3><span class="q">${n} de ${AVISOS}</span><div class="barra" aria-hidden="true"><i style="width:${n / AVISOS * 100}%"></i></div><p>${h(c)}</p>${v ? `<a class="bot fino" href="#${v}">${h(b)}</a>` : ''}</div>`).join('');

  // ---------- zona ----------
  const tabelaZona = z => {
    const us = R.usosDaZona(z); if (!us.length) return '';
    return `<table><thead><tr><th>Uso</th><th class="n">Ocupa até</th><th class="n">Permeável</th><th class="n">Coeficiente</th><th class="n">Frente</th></tr></thead><tbody>${us.map(u => { const p = R.param(z, u); return `<tr><td>${h(u)}</td><td class="n">${R.fmt(p.to * 100, 0)}%</td><td class="n">${R.fmt(p.perm * 100, 0)}%</td><td class="n">${R.fmt(p.caMin)} a ${R.fmt(p.caBas)}</td><td class="n">${typeof p.recuoF === 'number' ? R.fmt(p.recuoF) + ' m' : 'livre'}</td></tr>`; }).join('')}</tbody></table>`;
  };
  const cartaoZona = z => `<div><p class="sigla">${h(z)}</p><h2>${h(R.nomeZona(z))}</h2><p class="lei">Lei 5.313/2024, ${h((window.ZONAS_INFO[z] || {}).art || '')} e Anexo II</p></div>`;
  const marqueLote = '<div class="nota marque"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21.500s7-6.500 7-12a7 7 0 0 0-14 0c0 5.500 7 12 7 12z"/><circle cx="12" cy="9.500" r="2.300"/></svg><span>Marque o lote no mapa para ver também o setor, a quadra e os avisos do local.</span></div>';
  const zonaTela = () => {
    const e = $('#rZona'), p = P.ponto; let s = '';
    if (p) {
      const L = R.leituraZona(p.lat, p.lon);
      if (L.zona) s += cartaoZona(P.zona && (P.zona === L.base || P.zona === L.corredor) ? P.zona : L.zona);
      const Qd = L.zona && R.quadra(p.lat, p.lon), tit = t => t.toLowerCase().replace(/(^|[\s.\-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase()).replace(/\b(De|Da|Do|Dos|Das|E)\b/g, w => w.toLowerCase());
      if (L.zona) s += `<p class="peq">A zona vem do mapa digital do zoneamento (Lei 5.313/2024). Perto de divisa de zona ou de corredor, confirme com a SEMPLAN. Em divergência, vale o mapa oficial da lei.</p>`;
      if (Qd) s += `<p class="quadra"><b>Setor ${h(Qd.setor)} · Quadra ${h(Qd.quadra)} · ${h(tit(Qd.bairro))}</b><br><span class="peq">${Qd.dentro ? 'Pelo mapa de quadras da Prefeitura. Confira com a matrícula e escreva igual no carimbo e no requerimento.' : 'O ponto caiu na rua; esta é a quadra mais perto. Marque no meio do lote para confirmar.'}</span></p>`;
      s += L.avisos.map(a => nota(a.t, a.x)).join('');
      if (L.corredor && L.base && L.zona === L.corredor) s += `<fieldset><legend>O lote tem frente para a via do corredor?</legend><div class="seg"><label><input type="radio" name="qz" id="qz-c" value="${L.corredor}"${P.zona !== L.base ? ' checked' : ''}><span>Tem: ${L.corredor}</span></label><label><input type="radio" name="qz" id="qz-b" value="${L.base}"${P.zona === L.base ? ' checked' : ''}><span>Não tem: ${L.base}</span></label></div></fieldset>`;
      if (p.obs) s += nota('atencao', p.obs);
      s += tabelaZona(P.zona || L.zona);
      s += `<div class="linha">${P.zona ? `<a class="bot cheio" href="#calculadora">Fazer a conta com a ${h(P.zona)}</a>` : ''}<a class="bot" href="${gmaps(p)}" target="_blank" rel="noopener">Abrir no Google Maps</a></div><p class="peq">Ponto marcado: ${p.lat.toFixed(6)}, ${p.lon.toFixed(6)}</p>`;
    } else if (P.zona) {
      s += cartaoZona(P.zona) + ((window.ZONAS_INFO[P.zona] || {}).semIndice ? nota('ruim', 'Esta zona não tem tabela de índices na lei. Consulte a SEMPLAN.') + marqueLote : (/^CD/.test(P.zona) ? nota('atencao', 'Estes índices são para o lote de frente para a via do corredor (Lei 5.313/2024, art. 25). Se o seu lote não tem frente para ela, marque o lote no mapa para ver a zona dele.') : '') + marqueLote + tabelaZona(P.zona)) + `<div class="linha"><a class="bot cheio" href="#calculadora">Fazer a conta com a ${h(P.zona)}</a></div>`;
    } else s += `<h2>Como pegar a coordenada</h2><p>No Google Maps do celular, toque e segure em cima do lote. Os números aparecem no campo de busca. Copie e cole aqui.</p>`;
    s += `<label class="cp" for="zSel">Já sabe a zona? Veja os índices dela<select id="zSel">${zonasOp(P.zona)}</select></label>`;
    if (p || P.zona) s += `<div><button type="button" class="bot fino" id="zLimpa">Limpar o ponto e a zona</button></div>`;
    troca(e, s);
  };
  const escolhe = (lat, lon, de, obs = '') => {
    P.ponto = { lat, lon, de, obs }; const L = R.leituraZona(lat, lon); if (L.zona) { P.zona = L.zona; usosOk(); }
    salvar(); zonaTela(); Mapa.pede();
  };

  // ---------- mapa (desenhado aqui: polígonos da lei + ruas do OpenStreetMap) ----------
  const Mapa = (() => {
    const cv = $('#mapa'), g = cv.getContext('2d'), KX = Math.cos(11.44 * Math.PI / 180), X = lon => (lon + 61.45) * 1e5 * KX, Y = lat => -(lat + 11.44) * 1e5;
    const V = { x: X(-61.4447), y: Y(-11.4519), s: 0 }; let zonas = null, rot = [], ruas = [], quadras = [], bairros = [], cor = null, pedido = 0, ativo = false, via = '';
    const ancora = p => {                                               // lugar de dentro do polígono com mais folga para a sigla
      const a = p.o.map(q => [X(q[0]), Y(q[1])]), ys = a.map(q => q[1]), y0 = Math.min(...ys), y1 = Math.max(...ys); let m = null;
      for (const f of [.5, .4, .6, .3, .7]) {
        const y = y0 + (y1 - y0) * f, xs = [];
        for (let i = 1; i < a.length; i++) if ((a[i - 1][1] > y) !== (a[i][1] > y)) xs.push(a[i - 1][0] + (y - a[i - 1][1]) / (a[i][1] - a[i - 1][1]) * (a[i][0] - a[i - 1][0]));
        xs.sort((u, v) => u - v);
        for (let i = 0; i + 1 < xs.length; i += 2) { const w = xs[i + 1] - xs[i]; if (!m || w > m.w * 1.15) m = { x: (xs[i] + xs[i + 1]) / 2, y, w, alt: y1 - y0 }; }
      }
      return m;
    };
    const prepara = () => {
      zonas = window.ZONAS.map(z => {
        const c = z.nome === 'Limite Municipal' ? 'LM' : /^Per/.test(z.nome) ? 'PU' : R.codigo(z.nome), d = new Path2D();
        for (const p of z.poly) { for (const a of [p.o, ...p.h]) { a.forEach((q, i) => i ? d.lineTo(X(q[0]), Y(q[1])) : d.moveTo(X(q[0]), Y(q[1]))); d.closePath(); } if (!/^(LM|PU|ZPE|ZPP)$/.test(c)) { const m = ancora(p); if (m) rot.push({ c, ...m }); } }
        return { c, d };
      });
      rot.sort((a, b) => b.w - a.w);
      if (window.QUADRAS) for (const [se, qu, ba, an] of window.QUADRAS.q) {   // quadras do KML de 2027: contorno, número e setor
        const d = new Path2D(); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, sx = 0, sy = 0;
        an.forEach((q, i) => { const x = X(q[0]), y = Y(q[1]); i ? d.lineTo(x, y) : d.moveTo(x, y); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); if (i < an.length - 1) { sx += x; sy += y; } }); d.closePath();
        quadras.push({ se, qu, ba, d, x0, x1, y0, y1, x: sx / (an.length - 1), y: sy / (an.length - 1) });
      }
      if (window.QUADRAS) {   // nome do bairro: na quadra mais perto do centro das quadras dele
        const gr = {}; for (const q of quadras) (gr[q.ba] = gr[q.ba] || []).push(q);
        for (const [b, qs] of Object.entries(gr)) { const cx = qs.reduce((a, q) => a + q.x, 0) / qs.length, cy = qs.reduce((a, q) => a + q.y, 0) / qs.length; let m = qs[0]; for (const q of qs) if (Math.hypot(q.x - cx, q.y - cy) < Math.hypot(m.x - cx, m.y - cy)) m = q; const n = window.QUADRAS.bairros[b]; if (n) bairros.push({ n, x: m.x, y: m.y, k: qs.length }); }
        bairros.sort((a, b) => b.k - a.k);
      }
      for (const t of (window.RUAS ? window.RUAS.vias : '').split(';')) {
        const v = t.split(',').map(Number); if (v.length < 6) continue;
        const r = { k: v[0], n: v[1] < 0 ? '' : window.RUAS.nomes[v[1]], d: new Path2D(), x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9, m: null }; let lo = 0, la = 0, ax = 0, ay = 0, big = 0;
        for (let i = 2; i < v.length; i += 2) {
          lo += v[i]; la += v[i + 1]; const x = lo * KX, y = -la; i > 2 ? r.d.lineTo(x, y) : r.d.moveTo(x, y);
          r.x0 = Math.min(r.x0, x); r.x1 = Math.max(r.x1, x); r.y0 = Math.min(r.y0, y); r.y1 = Math.max(r.y1, y);
          if (i > 2) { const l = Math.hypot(x - ax, y - ay); if (l > big) { big = l; r.m = { x: (x + ax) / 2, y: (y + ay) / 2, l, a: Math.atan2(y - ay, x - ax) }; } } ax = x; ay = y;
        }
        ruas.push(r);
      }
    };
    const cores = () => { const s = getComputedStyle(document.documentElement); cor = {}; for (const c of ['papel', 'folha', 'tinta', 'cinza', 'fio', 'via', 'azul', 'verde', 'sobre']) cor[c] = s.getPropertyValue('--' + c).trim(); cor.f = s.getPropertyValue('--fc'); };
    const pinta = () => {
      pedido = 0; const w = cv.clientWidth, H = cv.clientHeight; if (!w || !window.ZONAS) return;
      if (!zonas) prepara(); if (!cor) cores(); const d = window.devicePixelRatio || 1;
      if (cv.width !== Math.round(w * d) || cv.height !== Math.round(H * d)) { cv.width = Math.round(w * d); cv.height = Math.round(H * d); }
      if (!V.s) V.s = Math.max(Math.min(w / 11000, H / 8000), .056);
      const s = V.s, mundo = () => g.setTransform(d * s, 0, 0, d * s, d * (w / 2 - V.x * s), d * (H / 2 - V.y * s)), tela = () => g.setTransform(d, 0, 0, d, 0, 0), tx = x => (x - V.x) * s + w / 2, ty = y => (y - V.y) * s + H / 2;
      const vx0 = V.x - w / 2 / s, vx1 = V.x + w / 2 / s, vy0 = V.y - H / 2 / s, vy1 = V.y + H / 2 / s, z = c => zonas.find(q => q.c === c);
      tela(); g.fillStyle = cor.folha; g.fillRect(0, 0, w, H); mundo(); g.lineJoin = g.lineCap = 'round';
      g.globalAlpha = .13; g.fillStyle = cor.verde; for (const c of ['ZPE', 'ZPP']) if (z(c)) g.fill(z(c).d, 'evenodd'); g.globalAlpha = 1;
      const vis = ruas.filter(r => r.x1 > vx0 && r.x0 < vx1 && r.y1 > vy0 && r.y0 < vy1);
      g.strokeStyle = cor.via; for (const k of [3, 2, 1]) { if (k === 3 && s < .055) continue; g.lineWidth = Math.max([0, 2.4, 1.6, .9][k], Math.min([0, 17, 13, 10][k], [0, 16, 12, 8][k] * s)) / s; for (const r of vis) if (r.k === k) g.stroke(r.d); }
      if (P.zona && z(P.zona)) {
        const p = z(P.zona).d; g.globalAlpha = .12; g.fillStyle = cor.azul; g.fill(p, 'evenodd'); g.globalAlpha = .5; g.save(); g.clip(p, 'evenodd'); tela(); g.strokeStyle = cor.azul; g.lineWidth = 1; g.beginPath(); for (let i = -H; i < w; i += 9) { g.moveTo(i, H); g.lineTo(i + H, 0); } g.stroke(); g.restore(); mundo(); g.globalAlpha = 1;
      }
      g.strokeStyle = cor.cinza; g.lineWidth = 1 / s; for (const q of zonas) if (!/^(LM|PU|ZPE|ZPP)$/.test(q.c)) g.stroke(q.d);
      g.strokeStyle = cor.tinta; g.lineWidth = 1.8 / s; g.setLineDash([9 / s, 5 / s]); g.stroke(z('PU').d); for (const q of zonas) if (q.c === 'PU') g.stroke(q.d); g.setLineDash([]);
      const qv = s > .16 ? quadras.filter(q => q.x1 > vx0 && q.x0 < vx1 && q.y1 > vy0 && q.y0 < vy1) : [], qp = P.ponto && R.quadra(P.ponto.lat, P.ponto.lon);
      if (qv.length) { g.globalAlpha = .55 * Math.min(1, (s - .16) / .2); g.strokeStyle = cor.cinza; g.lineWidth = 1.1 / s; for (const q of qv) g.stroke(q.d); g.globalAlpha = 1; }
      if (P.zona && z(P.zona)) { g.strokeStyle = cor.azul; g.lineWidth = 2.6 / s; g.stroke(z(P.zona).d); }
      if (qp && qv.length) { g.strokeStyle = cor.azul; g.lineWidth = 2 / s; g.setLineDash([6 / s, 4 / s]); for (const q of qv) if (q.se === qp.setor && q.qu === qp.quadra) g.stroke(q.d); g.setLineDash([]); }
      if (via) { g.strokeStyle = cor.azul; g.lineWidth = Math.max(4, 7 * s) / s; for (const r of ruas) if (r.n === via) g.stroke(r.d); }
      // nomes de rua: só onde o trecho comporta o texto, sem repetir perto
      const caixas = [], cabe = (x, y, a, b) => { if (caixas.some(c => Math.abs(c[0] - x) < (c[2] + a) / 2 && Math.abs(c[1] - y) < (c[3] + b) / 2)) return false; caixas.push([x, y, a, b]); return true; };
      g.textAlign = 'center'; g.textBaseline = 'middle'; tela();
      g.font = '700 14px ' + cor.f; const siglas = [];
      for (const q of rot) { const x = tx(q.x), y = ty(q.y); if (x < -20 || x > w + 20 || y < -10 || y > H + 10) continue; const a = g.measureText(q.c).width; if (q.w * s < a + 12 || q.alt * s < 20 || x < a / 2 + 4 || x > w - a / 2 - 4 || y < 12 || y > H - 12) continue; if (cabe(x, y, a + 12, 20)) siglas.push([q.c, x, y]); }
      const nb = [], fazBairros = () => {   // nomes dos bairros, em caixa alta; de perto, depois dos números das quadras
      if (s <= .1) return; g.font = '600 11px ' + cor.f; const se = s > .75, dy = s > .3 ? (se ? 26 : 18) : 0;
        const grupos = s > .3 ? Object.values(qv.reduce((m, q) => ((m[q.ba] = m[q.ba] || []).push(q), m), {})).map(l => l.sort((a, b) => Math.hypot(a.x - V.x, a.y - V.y) - Math.hypot(b.x - V.x, b.y - V.y)).slice(0, 12)) : bairros.map(b => [{ ba: null, n: b.n, x: b.x, y: b.y }]);
        for (const l of grupos) { const n = l[0].n || window.QUADRAS.bairros[l[0].ba]; if (!n) continue; const a = g.measureText(n).width * 1.12; for (const b of l) { const x = tx(b.x), y = ty(b.y) + dy; if (x < a / 2 + 4 || x > w - a / 2 - 4 || y < 10 || y > H - 10) continue; if (cabe(x, y, a + 10, 16)) { nb.push([n, x, y]); break; } } }
      };
      if (s <= .3) fazBairros();
      const nq = [];   // número da quadra (e o setor, de perto) no meio do contorno
      if (s > .3) for (const q of qv) { const x = tx(q.x), y = ty(q.y), lw = (q.x1 - q.x0) * s, lh = (q.y1 - q.y0) * s; if (x < 8 || x > w - 8 || y < 8 || y > H - 8 || lw < 26 || lh < 18) continue; const se = s > .75 && lh > 40; if (cabe(x, y, 30, se ? 30 : 16)) nq.push([q, x, y, se]); }
      if (s > .3) fazBairros();
      if (s > .3) {
        g.font = '500 13px ' + cor.f; const feitas = {};
        for (const r of vis) {
          if (!r.n || !r.m) continue; const x = tx(r.m.x), y = ty(r.m.y); if (x < 0 || x > w || y < 0 || y > H) continue; const a = g.measureText(r.n).width; if (r.m.l * s < a * .8) continue;
          if ((feitas[r.n] || []).some(q => Math.hypot(q[0] - x, q[1] - y) < 260)) continue; let an = r.m.a; if (an > Math.PI / 2) an -= Math.PI; if (an < -Math.PI / 2) an += Math.PI;
          const c = Math.abs(Math.cos(an)), n = Math.abs(Math.sin(an)); if (!cabe(x, y, a * c + 14 * n, a * n + 14 * c)) continue; (feitas[r.n] = feitas[r.n] || []).push([x, y]);
          g.save(); g.translate(x, y); g.rotate(an); g.lineWidth = 3; g.strokeStyle = cor.folha; g.strokeText(r.n, 0, 0); g.fillStyle = cor.cinza; g.fillText(r.n, 0, 0); g.restore();
        }
      }
      for (const [q, x, y, se] of nq) { const sel = qp && q.se === qp.setor && q.qu === qp.quadra; g.font = '700 13px ' + cor.f; g.lineWidth = 3; g.strokeStyle = cor.folha; g.strokeText(q.qu, x, se ? y - 7 : y); g.fillStyle = sel ? cor.azul : cor.cinza; g.fillText(q.qu, x, se ? y - 7 : y); if (se) { g.font = '500 11px ' + cor.f; g.strokeText('setor ' + q.se, x, y + 8); g.fillText('setor ' + q.se, x, y + 8); } }
      g.font = '600 11px ' + cor.f; if ('letterSpacing' in g) g.letterSpacing = '1px'; for (const [b, x, y] of nb) { g.lineWidth = 3; g.strokeStyle = cor.folha; g.strokeText(b, x, y); g.globalAlpha = .85; g.fillStyle = cor.verde; g.fillText(b, x, y); g.globalAlpha = 1; } if ('letterSpacing' in g) g.letterSpacing = '0px';
      g.font = '700 14px ' + cor.f; for (const [c, x, y] of siglas) { g.lineWidth = 4; g.strokeStyle = cor.folha; g.strokeText(c, x, y); g.fillStyle = c === P.zona ? cor.azul : cor.tinta; g.fillText(c, x, y); }
      if (P.ponto) { const x = tx(X(P.ponto.lon)), y = ty(Y(P.ponto.lat)); g.strokeStyle = cor.folha; g.lineWidth = 6; const mira = () => { g.beginPath(); g.arc(x, y, 9, 0, 7); g.moveTo(x - 20, y); g.lineTo(x - 9, y); g.moveTo(x + 9, y); g.lineTo(x + 20, y); g.moveTo(x, y - 20); g.lineTo(x, y - 9); g.moveTo(x, y + 9); g.lineTo(x, y + 20); g.stroke(); }; mira(); g.strokeStyle = cor.azul; g.lineWidth = 3; mira(); g.fillStyle = cor.azul; g.beginPath(); g.arc(x, y, 3, 0, 7); g.fill(); }
    };
    const pede = () => { if (!pedido) pedido = requestAnimationFrame(pinta); };
    const zoom = (px, py, f) => { const w = cv.clientWidth, H = cv.clientHeight, s = Math.max(.02, Math.min(3.2, V.s * f)), x = V.x + (px - w / 2) / V.s, y = V.y + (py - H / 2) / V.s; V.x = x - (px - w / 2) / s; V.y = y - (py - H / 2) / s; V.s = s; pede(); };
    const toca = (px, py) => { const x = V.x + (px - cv.clientWidth / 2) / V.s, y = V.y + (py - cv.clientHeight / 2) / V.s; via = ''; escolhe(-y / 1e5 - 11.44, x / 1e5 / KX - 61.45, 'mapa'); };
    const dedos = new Map(); let ini = null, mexeu = false;
    cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); dedos.set(e.pointerId, { x: e.offsetX, y: e.offsetY }); if (dedos.size === 1) { ini = { x: e.offsetX, y: e.offsetY }; mexeu = false; } else mexeu = true; ativo = true; });
    cv.addEventListener('pointermove', e => {
      const a = dedos.get(e.pointerId); if (!a) return; const n = { x: e.offsetX, y: e.offsetY };
      if (dedos.size === 1) { if (Math.hypot(n.x - ini.x, n.y - ini.y) > 6) mexeu = true; if (mexeu) { V.x -= (n.x - a.x) / V.s; V.y -= (n.y - a.y) / V.s; } }
      else { const b = [...dedos].find(q => q[0] !== e.pointerId)[1], d0 = Math.hypot(a.x - b.x, a.y - b.y), d1 = Math.hypot(n.x - b.x, n.y - b.y); if (d0 > 4) zoom((n.x + b.x) / 2, (n.y + b.y) / 2, d1 / d0); }
      dedos.set(e.pointerId, n); if (mexeu) pede();
    });
    cv.addEventListener('pointerup', e => { const a = dedos.delete(e.pointerId); if (a && !mexeu && !dedos.size) toca(e.offsetX, e.offsetY); });
    cv.addEventListener('pointercancel', e => dedos.delete(e.pointerId));
    cv.addEventListener('wheel', e => { if (!e.ctrlKey && !ativo) return; e.preventDefault(); zoom(e.offsetX, e.offsetY, Math.exp(-e.deltaY * .0016)); }, { passive: false });
    cv.addEventListener('blur', () => { ativo = false; }); cv.addEventListener('pointerleave', () => { if (!dedos.size) ativo = false; });
    cv.addEventListener('keydown', e => {
      const p = 60 / V.s, m = { ArrowLeft: [-p, 0], ArrowRight: [p, 0], ArrowUp: [0, -p], ArrowDown: [0, p] }[e.key], w = cv.clientWidth / 2, H = cv.clientHeight / 2;
      if (m) { V.x += m[0]; V.y += m[1]; pede(); } else if (e.key === '+' || e.key === '=') zoom(w, H, 1.5); else if (e.key === '-') zoom(w, H, 1 / 1.5); else if (e.key === 'Enter') toca(w, H); else return; e.preventDefault();
    });
    $('#mMais').onclick = () => zoom(cv.clientWidth / 2, cv.clientHeight / 2, 1.7); $('#mMenos').onclick = () => zoom(cv.clientWidth / 2, cv.clientHeight / 2, 1 / 1.7);
    const roM = new ResizeObserver(pede); roM.observe(cv);
    const tema = () => { cor = null; pede(); }; const moT = new MutationObserver(tema); moT.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] }); matchMedia('(prefers-color-scheme:dark)').addEventListener('change', tema);
    if (document.fonts) document.fonts.ready.then(pede);
    const limpo = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\bav\b\.?/g, 'avenida').replace(/^r\b\.? /, 'rua ').replace(/\btrav\b\.?/g, 'travessa').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
    return {
      pede, limpo,
      vai: (lat, lon, s = .9) => { V.x = X(lon); V.y = Y(lat); V.s = Math.max(V.s, s); pede(); },
      rua: n => { const r = ruas.filter(q => q.n === n); if (!r.length) return; via = n; const x0 = Math.min(...r.map(q => q.x0)), x1 = Math.max(...r.map(q => q.x1)), y0 = Math.min(...r.map(q => q.y0)), y1 = Math.max(...r.map(q => q.y1)); V.x = (x0 + x1) / 2; V.y = (y0 + y1) / 2; V.s = Math.min(1.3, .82 * Math.min(cv.clientWidth / (x1 - x0 + 40), cv.clientHeight / (y1 - y0 + 40))); pede(); },
      procura: q => { if (!zonas && window.ZONAS) prepara(); const t = limpo(q).split(' ').filter(x => x.length > 1 && !/^(rua|avenida|travessa|de|da|do|dos|das)$/.test(x)); if (!t.length) return []; const nomes = [...new Set(ruas.map(r => r.n).filter(Boolean))]; return nomes.map(n => [n, limpo(n)]).filter(([, l]) => t.every(x => l.includes(x))).sort((a, b) => a[1].indexOf(t[0]) - b[1].indexOf(t[0]) || a[0].localeCompare(b[0])).slice(0, 8).map(x => x[0]); }
    };
  })();
  const viaDeCorredor = n => { const a = Mapa.limpo(n); for (const [c, L] of Object.entries(window.VIAS)) if (L.some(v => Mapa.limpo(v) === a)) return c; return a === 'avenida wantuil fritz' ? 'CDVerde' : ''; };
  const busca = q => {
    const l = $('#achadas'), n = (q.match(/\d/g) || []).length, coord = /https?:|goo\.gl|°|º/.test(q) || (n >= 7 && /\d[.,]\d{3}/.test(q)); l.hidden = true; if (!q.trim()) return;
    if (coord) { const c = R.lerCoord(q); if (c.erro) { l.hidden = false; l.innerHTML = nota('ruim', c.erro); return; } escolhe(c.lat, c.lon, 'coordenada', c.obs); Mapa.vai(c.lat, c.lon); return; }
    const a = Mapa.procura(/linha 6\b/i.test(q) ? 'Wantuil Fritz' : q); l.hidden = false;
    l.innerHTML = a.length ? a.map((r, i) => { const c = viaDeCorredor(r); return `<button type="button" data-rua="${h(r)}" id="rua${i}">${h(r)}${c ? ` <span class="sinal atencao">${ic('atencao')}via do ${h(c)}</span>` : ''}</button>`; }).join('') : nota('atencao', 'Não achei essa rua no mapa. Tente só uma parte do nome ou use a coordenada. Algumas ruas mudaram de nome.');
  };

  // ---------- calculadora ----------
  const formCalc = () => {
    const E = P, us = R.usosDaZona(E.zona), usos = us.length ? us : ['Residencial', 'Comercial', 'Misto'], o = obraCalc(E), np = Math.max(...E.edifs.map(x => x.pav.length));
    troca($('#fCalc'), `<label class="cp">Zona<select id="c-zona" data-c="zona">${zonasOp(E.zona)}</select><small>Não sabe? <a href="#zona">Ache pelo mapa</a>.</small></label>
      ${seg('uso', 'Uso', usos.map(u => [u, u]), E.uso)}
      ${seg('obra', 'Obra', [['nova', 'Nova'], ['amp', 'Ampliação'], ['reg', 'Regularização']], o)}
      ${o !== 'nova' ? marca('anterior', 'A construção principal é anterior às leis de uso do solo de 2024', E.anterior, 'Nesse caso a permeabilidade não é exigida (IN 01/2025).') : ''}
      ${o === 'reg' ? marca('semEmbargo', 'A obra já está pronta e não teve embargo, nem pedido de licença anterior ou negado', E.semEmbargo, 'Dispensa o coeficiente mínimo na regularização (IN 03/2025).') : ''}
      <div class="grade">${campo('area', 'Área do lote (m²)', E.area, 'A do inteiro teor')}${campo('perm', 'Área permeável (m²)', E.perm, 'Sem piso impermeável')}</div>
      ${marca('esquina', 'Lote de esquina', E.esquina)}
      <h2>Construções no lote</h2>
      ${E.edifs.map((e, i) => `<div class="edif"><header><input type="text" id="c-edifs-${i}-nome" data-c="edifs.${i}.nome" value="${h(e.nome)}" aria-label="Nome da construção ${i + 1}">${E.edifs.length > 1 ? `<button type="button" class="bot fino" data-tira="${i}">Tirar</button>` : ''}</header>
        <div class="grade">${e.pav.map((v, j) => campo(`edifs.${i}.pav.${j}`, j ? `${j + 1}º pavimento (m²)` : 'Térreo (m²)', v)).join('')}${campo(`edifs.${i}.proj`, 'Projeção no chão, se maior (m²)', e.proj, 'Quando o andar de cima avança sobre o térreo')}</div>
        <div class="linha"><button type="button" class="bot fino" data-mais="${i}">Mais um pavimento</button>${e.pav.length > 1 ? `<button type="button" class="bot fino" data-menos="${i}">Tirar o último</button>` : ''}</div></div>`).join('')}
      <div><button type="button" class="bot fino" id="maisEdif">Outra construção no lote</button></div>
      ${E.uso === 'Residencial' || E.uso === 'Misto' ? `<div class="grade">${campo('moradias', 'Quantas moradias', E.moradias, 'Casa, kitnet ou apartamento', '1')}${E.uso === 'Misto' ? campo('comercial', 'Parte comercial (m²)', E.comercial) : ''}</div>` : ''}
      ${np > 2 ? campo('ht', 'Altura total do prédio (m)', E.ht, 'Define a altura máxima e o recuo dos andares altos') : ''}
      ${vazio() ? '' : '<div><button type="button" class="bot fino" id="cLimpa">Limpar os índices</button></div>'}`);
  };
  const regua = (v, marcas, max, cl) => `<div class="regua ${cl}" aria-hidden="true"><i style="width:${Math.min(100, v / max * 100).toFixed(1)}%"></i>${marcas.map(m => `<u style="left:${Math.min(100, m / max * 100).toFixed(1)}%"></u>`).join('')}</div>`;
  const loteSvg = (r, E) => {
    const W = 600, a = Math.min(1, r.TO) * W, b = Math.min(1, r.PM || 0) * W, m = Math.max(0, a + b - W), A = R.num(E.area), so = A - r.impl - (R.num(E.perm) || 0);
    return `<div class="lotinho"><svg viewBox="0 0 600 150" role="img" aria-label="O lote dividido entre ocupação, área permeável e o restante"><rect width="600" height="150" fill="var(--folha)"/><rect width="${a.toFixed(1)}" height="150" fill="var(--azul-f)"/><rect width="${a.toFixed(1)}" height="150" fill="url(#hac)"/><rect x="${(W - b).toFixed(1)}" width="${b.toFixed(1)}" height="150" fill="url(#gra)"/>${m ? `<rect x="${(W - b).toFixed(1)}" width="${m.toFixed(1)}" height="150" fill="var(--ruim)" opacity=".35"/>` : ''}<path d="M${a.toFixed(1)} 0V150M${(W - b).toFixed(1)} 0V150" stroke="var(--tinta)" stroke-width="2.5"/><path d="M${(r.p.to * W).toFixed(1)} 0V150" stroke="var(--tinta)" stroke-width="2" stroke-dasharray="9 7"/></svg></div>
      <p class="dica">Hachura: ocupado, ${R.m2(r.impl)}. Grama: permeável, ${R.m2(R.num(E.perm) || 0)}. ${so >= 0 ? 'Em branco: piso e o que sobra, ' + R.m2(so) + '.' : ''} Tracejado: limite de ocupação.</p>`;
  };
  const carimbo = (E, r) => [`Zona: ${E.zona}`, `Uso: ${E.uso.toLowerCase()}`, `Área do lote: ${R.m2(R.num(E.area))}`,
    ...(r.edifs.filter(x => x.total > 0).length > 1 ? r.edifs.filter(x => x.total > 0).map(x => `${x.nome}: ${R.m2(x.total)}`) : []),
    `Área total construída: ${R.m2(r.total)}`, `Área de ocupação: ${R.m2(r.impl)}`, `Taxa de ocupação: ${R.pct(r.TO)}`, `Coeficiente de aproveitamento: ${R.fmt(r.CA)}`,
    r.PM == null ? null : `Área permeável: ${R.m2(R.num(E.perm))} (${R.pct(r.PM)})`, `Pavimentos: ${r.nPav}`, r.v && r.v.n != null ? `Vagas: ${r.v.n}` : null].filter(Boolean).join('\n');
  const contaTela = () => {
    const E = P, r = conta(E), e = $('#rCalc');
    if (r.falta.length) { e.innerHTML = `<h2>Resultado</h2>${nota('falta', 'Para calcular, falta ' + lista(r.falta) + '.')}${E.zona ? tabelaZona(E.zona) : ''}`; return; }
    const mau = r.itens.filter(x => x.t === 'ruim').length, at = r.itens.filter(x => x.t === 'atencao' || x.t === 'falta').length, p = r.p;
    const G = { to: x => regua(r.TO, [p.to], 1, x.t === 'ruim' ? 'mau' : ''), perm: x => r.PM == null || x.t === 'na' ? '' : regua(r.PM, [p.perm], Math.max(.4, r.PM), 'pl' + (x.t === 'ruim' ? ' mau' : '')), ca: x => regua(r.CA, [p.caMin, p.caBas], Math.max(p.caBas, r.CA) * 1.04, x.t === 'ruim' ? 'mau' : '') };
    const c = carimbo(E, r);
    e.innerHTML = `<h2>${mau ? (mau === 1 ? '1 ponto para corrigir' : mau + ' pontos para corrigir') : at ? (at === 1 ? '1 ponto para confirmar' : at + ' pontos para confirmar') : 'Atende aos índices da ' + h(E.zona)}</h2>
      <div>${r.itens.map(x => `<div class="medida"><header><b>${h(x.nome)}</b>${sinal(x.t)}</header><header><span class="v">${h(x.texto)}</span><span>${h(x.limite)}</span></header>${G[x.id] ? G[x.id](x) : ''}<p>${h(x.msg)} <span class="lei">${h(x.lei)}</span></p></div>`).join('')}</div>
      ${loteSvg(r, E)}${r.avisos.map(x => nota('atencao', x)).join('')}
      <h2>Recuos e vagas</h2>
      <dl>${r.recuos.map(x => `<div><dt>${h(x.n)}</dt><dd><b>${h(x.v.charAt(0).toUpperCase() + x.v.slice(1))}</b>${x.x ? `<br><span class="dica">${h(x.x)}</span>` : ''}</dd></div>`).join('')}<div><dt>Vagas</dt><dd><b>${r.v.n == null ? (r.v.falta ? 'Falta informar' : 'Depende do RIT') : r.v.n}</b><br><span class="dica">${h(r.v.x)} ${h(r.v.lei)}</span></dd></div></dl>
      <h2>Para o carimbo</h2><pre class="carimbo-doc" id="txtCarimbo">${h(c)}</pre>
      <div class="linha"><button type="button" class="bot cheio" id="copiaCar">Copiar</button><a class="bot" href="${zap(c)}" target="_blank" rel="noopener">Enviar no WhatsApp</a></div>
      <p class="peq">Conta de apoio feita com o que você digitou. Confira cada índice na lei: a aprovação depende da análise do projeto completo pela SEMPLAN.</p>`;
  };

  // ---------- guia de abertura de processo ----------
  const OXY = 'https://cacoal.oxy.elotech.com.br/governo-digital/servicos/';   // serviços da SEMPLAN no sistema da Prefeitura, conferidos em 23/12/2026
  const TIPOS = {
    simpl: { n: 'Simplificado', x: 'Residência ou comércio de até 750 m² e até 2 pavimentos (sem contar o subsolo), sem EIV e sem análise de outro órgão.', u: OXY + 'alvara-de-construcao--analise-de-projeto-para-licenca-de-construcao-simplificado' },
    normal: { n: 'Normal', x: 'Mais de 750 m² ou mais de 2 pavimentos, ou atividade que precisa de EIV. Na lei, é o licenciamento convencional.', u: OXY + 'alvara-de-construcao-analise-de-projeto-para-licenca-de-construcao--normal' },
    reg: { n: 'Regularização', x: 'Obra que já está pronta e não tem alvará. O alvará e o Habite-se são pedidos juntos.', u: OXY + 'alvara-para-regularizacao' },
    padrao: { n: 'Planta padrão', x: 'Projeto pronto, fornecido pela Prefeitura.', u: OXY + 'planta-padrao' },
    habite: { n: 'Habite-se', x: 'Obra concluída que já tem alvará e projeto aprovado.', u: OXY + 'requerimento-de-habitese' }
  };
  const areaDoc = () => R.num(P.areaDoc) || (temConta() ? P.edifs.reduce((a, x) => a + x.pav.reduce((b, v) => b + (R.num(v) || 0), 0), 0) : 0);
  const pavDoc = () => P.pavDoc || (temConta() && Math.max(...P.edifs.map(x => x.pav.filter(v => R.num(v) > 0).length)) > 2 ? 'mais' : 'ate2');
  const licenca = () => R.licenca({ obra: P.tipo === 'habite' ? 'habite' : P.obra, area: areaDoc(), pav: pavDoc(), orgao: P.orgao, especial: P.especial, eiv: P.eiv, normal: P.tipo === 'normal' });
  // Por que a obra não cabe no simplificado. Com um motivo, a tela não mostra o check list nem o link do simplificado.
  const motivos = () => P.tipo !== 'simpl' ? [] : [P.eiv && 'a atividade precisa de EIV', areaDoc() > 750 && 'a obra passa de 750 m²', pavDoc() === 'mais' && 'a obra tem mais de 2 pavimentos', P.orgao && 'a obra precisa de análise de outro órgão', P.especial && 'a área é pública, de preservação, de faixa de domínio ou de imóvel protegido'].filter(Boolean);
  const gruposDocs = () => !P.tipo || P.tipo === 'padrao' || motivos().length ? [] : R.documentos({ lic: licenca(), pj: P.pj, area: areaDoc(), terceiro: P.terceiro, procuracao: P.procuracao, obra: P.obra, eiv: P.eiv && P.tipo !== 'habite' });
  const passo = (n, t) => `<h2 class="n-passo"><span>${n}</span>${h(t)}</h2>`;
  const tiposTela = () => { $('#tipos').innerHTML = `<legend>${passo(1, 'Qual é o seu processo?')}</legend><div class="tipos">${Object.entries(TIPOS).map(([k, t]) => `<label><input type="radio" name="tipo" id="tipo-${k}" value="${k}"${P.tipo === k ? ' checked' : ''}><span><b>${h(t.n)}</b><small>${h(t.x)}</small></span></label>`).join('')}</div>`; };
  const eivLista = () => {
    const e = $('#eivAchadas'); if (!e) return; const q = P.buscaEiv.trim(), a = R.eivBusca(q);
    e.innerHTML = a.length ? a.map(({ a: x, i }) => `<button type="button" data-ativ="${i}"><b>${h(x.n)}</b><span class="sinal ${x.c === '' && !x.d ? 'ok' : 'atencao'}">${h(R.eivTexto(x))}</span></button>`).join('')
      : q.length > 2 ? nota('falta', 'Não achei no Anexo Único da lei. Tente outro nome. O comércio de bairro sem incômodo (CS1), como barbearia e floricultura, não está na lista. Nos outros casos, confirme com a SEMPLAN: o GTP pode pedir o EIV por semelhança.') : '';
  };
  const eivMsg = () => {
    const e = $('#eivMsg'); if (!e) return; const a = P.ativ === '' ? null : R.eiv[P.ativ], v = a ? R.eivExige(a, areaDoc()) : null;
    e.innerHTML = !a ? '' : v === true ? nota('atencao', `${a.n}: ${R.eivTexto(a).toLowerCase().replace('eiv', 'EIV')}. O projeto não entra no simplificado, mesmo com até 750 m² e até 2 pavimentos.`)
      : v === false ? nota('ok', `${a.n}: ${a.c ? 'abaixo do limite, o EIV não é obrigatório pelo Anexo Único' : 'dispensado do EIV pelo Anexo Único'}. Confira também se o uso é permitido na zona do lote.`)
      : a.c === '5' || a.c === '1' ? nota('falta', `${a.n}: ${R.eivTexto(a)}. Informe a área da obra.`) : nota('atencao', `${a.n}: ${R.eivTexto(a).toLowerCase().replace('semplan', 'SEMPLAN')}. Se for o caso, marque a caixa abaixo.`);
  };
  const eivCaixa = () => `<section class="eiv" aria-labelledby="tEiv"><h3 id="tEiv">A atividade precisa de EIV?</h3>
      <p>O Estudo de Impacto de Vizinhança é obrigatório para igreja, bar, academia, escola, oficina mecânica, supermercado e outras atividades, mesmo em obra pequena. <b>Com EIV, o projeto não entra no simplificado.</b></p>
      <label class="cp">Procure a atividade do imóvel<input type="search" id="buscaEiv" data-c="buscaEiv" value="${h(P.buscaEiv)}" autocomplete="off" placeholder="Ex.: igreja, padaria, oficina"><small>Casa só para morar: em regra, não precisa.</small></label>
      <div class="achadas" id="eivAchadas"></div><div id="eivMsg" aria-live="polite"></div>
      ${marca('eiv', 'Meu projeto precisa de EIV', P.eiv)}
      <details class="mais"><summary>Outros casos em que o EIV é ou pode ser pedido</summary><ul class="lista-ok">
        <li>Uso <b>tolerado</b> ou <b>permissível</b> na zona do lote, mesmo que a atividade esteja dispensada na lista. Hotel, pousada, kitnet e casa de acolhimento dependem da zona.</li>
        <li>Indústria incômoda (I2), como marcenaria, serralheria e gráfica.</li>
        <li>A critério do GTP: atividade parecida com as da lista, várias atividades no mesmo empreendimento, ampliação ou reforma de mais de 20% em atividade sujeita a EIV e outorga onerosa.</li>
        <li><b>Dispensados:</b> MEI com o certificado (CCMEI), salvo atividade geradora de tráfego, ruído ou risco no Anexo Único; empreendimento temporário de até 90 dias; e empreendimento de caráter público.</li></ul></details>
      <p class="lei">Lei 5.502/2024, arts. 6º, 7º, 17 e Anexo Único; Lei 5.313/2024, arts. 27 e 43; Lei 5.316/2024, art. 72, §2º. <a href="${linkArq('Lei 5.502/2024')}" target="_blank" rel="noopener">Abrir a lei do EIV</a> · <a href="${linkArq('Roteiro do EIV')}" target="_blank" rel="noopener">Roteiro do EIV</a></p></section>`;
  const formDoc = () => {
    const e = $('#fDoc'), a = areaDoc(), hab = P.tipo === 'habite'; e.hidden = !P.tipo || P.tipo === 'padrao'; if (e.hidden) { e.innerHTML = ''; return; }
    troca(e, `${passo(2, 'Conte sobre a obra')}<div class="dados"><div class="pilha">
      ${P.tipo === 'simpl' || P.tipo === 'normal' ? seg('obra', 'A obra é', [['nova', 'Construção nova'], ['amp', 'Ampliação']], obraCalc(P)) : ''}
      <label class="cp">Área da obra (m²)<input type="text" class="num" inputmode="decimal" id="d-area" data-c="areaDoc" value="${h(P.areaDoc)}" placeholder="${a ? h(R.fmt(a)) : 'Ex.: 96'}"><small>${P.areaDoc || !a ? 'Área total construída' : 'Vazio usa a área da sua conta'}</small></label>
      ${hab ? '' : `${seg('pavDoc', 'Pavimentos, sem contar o subsolo', [['ate2', 'Até 2'], ['mais', 'Mais de 2']], pavDoc())}
      <fieldset><legend>Marque só o que for o seu caso</legend>${marca('pj', 'O dono é empresa, igreja ou associação', P.pj)}${marca('terceiro', 'A matrícula está no nome de outra pessoa', P.terceiro)}${marca('procuracao', 'Outra pessoa vai assinar pelo dono (procuração)', P.procuracao)}${marca('orgao', 'A obra precisa de análise dos Bombeiros, da Agevisa ou da Sedam', P.orgao)}${marca('especial', 'Área pública, preservação ambiental, faixa de domínio ou imóvel protegido', P.especial)}</fieldset>`}
      </div>${hab ? '' : eivCaixa()}</div>`);
    eivLista(); eivMsg();
  };
  const linkArq = n => { const a = ARQUIVOS.flatMap(g => g[1]).find(x => x[1].startsWith(n)); return /^https:/.test(a[0]) ? a[0] : SEMPLAN + encodeURI(a[0]); };
  const MODELO = { req: 'Requerimento padrão', termo: 'Termo de responsabilidade', laudo: 'Modelo de Laudo de Habite-se', proc: 'Procuração', eiv: 'Roteiro do EIV' };   // documento da lista -> arquivo para baixar
  const botProt = t => `<a class="bot cheio" href="${t.u}" target="_blank" rel="noopener">Protocolar: ${h(t.n)}</a>`;
  const docTela = () => {
    const e = $('#rDoc'), t = TIPOS[P.tipo], m = motivos(); if (!t) { e.innerHTML = ''; return; }
    if (P.tipo === 'padrao') { e.innerHTML = `<h2>Planta padrão</h2><div class="linha">${botProt(t)}</div><p class="peq">Abre o sistema de protocolo da Prefeitura em outra aba.</p>`; return; }
    if (m.length) { e.innerHTML = `${passo(3, 'Este projeto não entra no simplificado')}${nota('ruim', 'Motivo: ' + lista(m) + '.')}<p>O processo é aberto como Normal, com projeto arquitetônico${P.eiv ? ' e com o EIV' : ''}.</p><div class="linha"><button type="button" class="bot cheio" id="vaiNormal">Ver o check list do Normal</button></div><p class="lei">Lei 5.586/2025, art. 32${P.eiv ? '; Lei 5.502/2024, arts. 6º e 10 e Anexo Único' : ''}.</p>`; return; }
    const l = licenca(), G = gruposDocs(), cabe = P.tipo === 'normal' && l.id === 'conv' && areaDoc() > 0 && areaDoc() <= 750 && pavDoc() !== 'mais' && !P.eiv && !P.orgao;
    const modelo = x => x.id === 'proj' && l.id === 'simpl' ? 'Modelo de projeto simplificado (prancha para editar)' : MODELO[x.id];
    const item = x => `<li class="item${x.forte ? ' forte' : ''}"><div><b>${h(x.n)}${x.forte ? `<span class="forte-t">${h(x.forte)}</span>` : ''}</b>${x.dica ? `<p>${h(x.dica)}</p>` : ''}<p class="lei">${h(x.lei)}${x.link ? ` · <a href="#${x.link}">Conferir</a>` : ''}${modelo(x) ? ` · <a href="${linkArq(modelo(x))}" target="_blank" rel="noopener">${x.id === 'eiv' ? 'Ver o roteiro' : 'Baixar o modelo'}</a>` : ''}</p></div></li>`;
    e.innerHTML = `${passo(3, 'Check list: ' + t.n)}<p>${h(l.x)}</p>${l.cond ? nota('atencao', l.cond) : ''}${cabe ? nota('falta', 'Pelo que você informou, a obra pode caber no Simplificado. Confira antes de protocolar.') : ''}
      <div class="linha">${botProt(t)}<span class="peq">Abre o sistema de protocolo da Prefeitura em outra aba.</span></div><p class="so-imp">${h(t.u)}</p>
      ${G.map(g => `<div class="grupo"><h3>${h(g.g)}</h3><ol class="itens">${g.itens.map(item).join('')}</ol></div>`).join('')}
      <div class="linha">${botProt(t)}<button type="button" class="bot" id="imprimeDoc">Imprimir ou salvar em PDF</button><button type="button" class="bot" id="copiaDoc">Copiar a lista</button><a class="bot" href="${zap(docTexto())}" target="_blank" rel="noopener">Enviar no WhatsApp</a></div>
      <p class="peq">Lista de apoio. A relação exigida é a do ${P.tipo === 'habite' ? 'art. 95' : 'art. 45'} do Código de Obras (${h(l.lei)}).${P.tipo === 'habite' ? '' : ` Veja também o <a href="${linkArq('Alvará, Habite-se')}" target="_blank" rel="noopener">check list da SEMPLAN em PDF</a>.`} A SEMPLAN pode pedir documento complementar. Depois de protocolar, acompanhe as etapas no <a href="#processo">Guia do processo</a>.</p>`;
  };
  const docTexto = () => { const t = TIPOS[P.tipo]; return ['Documentos para abrir processo em Cacoal: ' + t.n, ...gruposDocs().map(g => '\n' + g.g + ':\n' + g.itens.map(x => '[  ] ' + x.n).join('\n')), '\nProtocolar: ' + t.u, 'Lista completa com a lei: ' + LINK + '#documentos'].join('\n'); };
  const mudaTipo = t => { P.tipo = t; if (t === 'reg') P.obra = 'reg'; else if (P.obra === 'reg') P.obra = 'nova'; salvar(); tiposTela(); formDoc(); docTela(); };
  // ---------- prazos ----------
  const PZ = [
    { id: 'dCs', t: 'Resposta do Comunique-se', r: 'Data do Comunique-se', x: 'Responda até', dias: 30, d: d => 'Com pedido de prorrogação justificado, feito dentro do prazo e aceito pela SEMPLAN: até ' + R.data(R.mais(d, 60)) + '. Sem resposta no prazo, o pedido é indeferido.', l: 'Conta da data da análise, não do dia em que você leu. Lei 5.586/2025, art. 37, §3º.', ag: 'Prazo do Comunique-se' },
    { id: 'dAlv', t: 'Validade do alvará', r: 'Data de emissão do alvará', x: 'Vale até', anos: 2, d: () => 'Depois disso é preciso novo processo, com todas as taxas. Com a fundação concluída, o alvará não prescreve.', l: 'Lei 5.586/2025, arts. 47 e 75.', ag: 'Fim da validade do alvará' },
    { id: 'dCert', t: 'Certidões', r: 'Data de emissão da certidão', x: 'Protocole até', val: 'vCert', d: () => 'A certidão precisa estar válida no dia em que o pedido entra.', l: 'Lei 5.586/2025, art. 45, III e IV. O prazo vem escrito na própria certidão.', ag: 'Certidão vence: protocolar antes' }
  ];
  const prazosForm = () => { $('#prazos').innerHTML = PZ.map(z => `<div class="prazo"><div class="pilha"><h2>${h(z.t)}</h2><label class="cp">${h(z.r)}<input type="date" id="${z.id}" data-p="${z.id}" value="${h(P[z.id])}"></label>${z.val ? `<label class="cp">Validade em dias<input type="text" class="num" inputmode="numeric" id="${z.val}" data-p="${z.val}" value="${h(P[z.val])}" placeholder="Ex.: 30"><small>Está escrita na certidão</small></label>` : ''}</div><div class="pilha" id="r-${z.id}" aria-live="polite"></div></div>`).join(''); PZ.forEach(prazoConta); };
  const prazoConta = z => {
    const d = R.dia(P[z.id]), e = $('#r-' + z.id); if (!e) return; if (!d) { e.innerHTML = `<p class="dica">${h(z.l)}</p>`; return; }
    if (z.val && !(R.num(P[z.val]) > 0)) { e.innerHTML = nota('falta', 'Informe a validade em dias, que vem escrita na certidão.'); return; }
    const n = z.val ? R.num(P[z.val]) || 0 : z.dias, f = z.anos ? R.maisAnos(d, z.anos) : R.mais(d, n), hoje = new Date(), tot = Math.max(1, R.dif(d, f)), falta = R.dif(hoje, f), foi = Math.max(0, Math.min(100, R.dif(d, hoje) / tot * 100)), k = x => x.getFullYear() + String(x.getMonth() + 1).padStart(2, '0') + String(x.getDate()).padStart(2, '0');
    e.innerHTML = `<div><p>${h(z.x)}</p><p class="grande">${h(R.semana(f))}, ${R.data(f)}</p></div><div class="cheia" aria-hidden="true"><i style="width:${foi}%;background:${falta < 0 ? 'var(--ruim)' : falta < 8 ? 'var(--atencao)' : 'var(--azul)'}"></i></div><p>${falta < 0 ? sinal('ruim', 'Venceu há ' + -falta + (falta === -1 ? ' dia' : ' dias')) : falta === 0 ? sinal('atencao', 'Vence hoje') : sinal(falta < 8 ? 'atencao' : 'ok', falta === 1 ? 'Falta 1 dia' : 'Faltam ' + falta + ' dias')}</p><p>${h(z.d(d))}</p><div class="linha"><a class="bot fino" target="_blank" rel="noopener" href="https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(z.ag)}&dates=${k(f)}/${k(R.mais(f, 1))}">Pôr na agenda do Google</a></div><p class="lei">${h(z.l)}</p>`;
  };

  // ---------- foto ----------
  let fotoArq = null, fotoUrl = '';
  const metros = (a, b) => Math.hypot((a.lon - b.lon) * 111320 * Math.cos(a.lat * Math.PI / 180), (a.lat - b.lat) * 110540);
  const lerFoto = async f => {
    const e = $('#rFoto'); if (!f) return; if (f.size > 60e6) { e.innerHTML = nota('ruim', 'Arquivo grande demais para uma foto. Escolha a imagem original da câmera.'); return; }
    const x = R.exif(await f.arrayBuffer()); fotoArq = f; if (fotoUrl) URL.revokeObjectURL(fotoUrl); fotoUrl = URL.createObjectURL(f);
    const tem = x.lat != null, noMun = tem && R.localizar(x.lat, x.lon).limite, L = noMun ? R.leituraZona(x.lat, x.lon) : null;
    P.foto = { lat: x.lat, lon: x.lon, data: x.data }; const d = P.ponto && P.ponto.de !== 'foto' && tem ? metros(P.ponto, x) : null; if (noMun && !P.ponto) { P.ponto = { lat: x.lat, lon: x.lon, de: 'foto', obs: '' }; if (L.zona) { P.zona = L.zona; usosOk(); } } salvar();
    const li = (n, t, v, o = '') => `<div><dt>${n}</dt><dd>${sinal(t, v)}${o ? `<br><span class="dica">${h(o)}</span>` : ''}</dd></div>`, tudo = tem && x.data && noMun;
    e.innerHTML = `<h2>${tudo ? 'A foto traz coordenada e data' : tem && !noMun ? 'A coordenada não é de Cacoal' : !tem && !x.data ? 'A foto veio sem coordenada e sem data' : tem ? 'A foto veio sem data' : 'A foto veio sem coordenada'}</h2>
      <img id="previa" src="${fotoUrl}" alt="A foto escolhida" style="display:block;max-width:100%;max-height:440px;border:1.5px solid var(--tinta)">
      <dl>${li('Coordenada', tem ? 'ok' : 'ruim', tem ? x.lat.toFixed(6) + ', ' + x.lon.toFixed(6) : 'Não veio no arquivo')}${li('Data', x.data ? 'ok' : 'ruim', x.data || 'Não veio no arquivo')}${L ? li('Zona no ponto', L.zona ? 'ok' : 'atencao', L.zona || 'Fora das zonas', L.zona ? R.nomeZona(L.zona) : '') : ''}${(() => { const q = L && L.zona && R.quadra(x.lat, x.lon); return q ? li('Quadra no ponto', 'ok', 'Setor ' + q.setor + ' · Quadra ' + q.quadra, (q.dentro ? '' : 'Mais perto do ponto. ') + 'Confira com o lote do requerimento.') : ''; })()}${d != null ? li('Distância do lote', d < 120 ? 'ok' : 'ruim', R.fmt(d, 0) + ' m do ponto marcado no mapa', d < 120 ? '' : 'A foto parece ter sido tirada em outro lugar. Confira.') : ''}${x.rumo != null ? li('Câmera voltada para', 'ok', R.rumo(x.rumo)) : ''}</dl>
      ${tudo ? `<p>Confira se ela mostra a frente do lote e anexe o arquivo original no processo. Se o sistema ou a prancha apagar esses dados, use a cópia com eles escritos na imagem.</p>` : nota('atencao', tem && !noMun ? 'A câmera gravou um lugar fora do município. Confira se é a foto certa.' : 'Veja nesta página por que isso acontece. Se a foto original tem os dados, escolha o arquivo direto da pasta da câmera.')}
      ${tem || x.data ? `<div class="linha"><button type="button" class="bot cheio" id="bCarimba">Escrever ${tem && x.data ? 'coordenada e data' : tem ? 'a coordenada' : 'a data'} na foto</button>${tem ? `<a class="bot" href="${gmaps(x)}" target="_blank" rel="noopener">Ver o ponto no mapa</a>` : ''}</div>` : ''}<div id="fotoPronta" class="pilha"></div>`;
    $('#previa').onerror = ev => { ev.target.outerHTML = nota('atencao', x.tipo === 'heic' ? 'Foto em HEIC: os dados foram lidos, mas este navegador não mostra a imagem. Para escrever os dados nela, converta para JPG.' : 'Este navegador não conseguiu mostrar a imagem.'); const b = $('#bCarimba'); if (b) b.disabled = true; };
  };
  const carimbaFoto = async () => {
    const i = $('#previa'), f = P.foto; if (!i || !i.naturalWidth || !f) return; const k = Math.min(1, 2000 / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement('canvas'), w = c.width = Math.round(i.naturalWidth * k), H = c.height = Math.round(i.naturalHeight * k), g = c.getContext('2d'); g.drawImage(i, 0, 0, w, H);
    const t = [f.lat != null ? 'Coordenadas: ' + f.lat.toFixed(6) + ', ' + f.lon.toFixed(6) : '', f.data ? 'Data da foto: ' + f.data : ''].filter(Boolean); let q = Math.round(w / 26); g.font = `600 ${q}px "Barlow Semi Condensed",Arial`; const mx = Math.max(...t.map(x => g.measureText(x).width)); if (mx > w * .92) { q = Math.floor(q * w * .92 / mx); g.font = `600 ${q}px "Barlow Semi Condensed",Arial`; }
    const a = q * 1.35 * t.length + q * .7; g.fillStyle = 'rgba(255,255,255,.94)'; g.fillRect(0, H - a, w, a); g.fillStyle = '#14171c'; g.textBaseline = 'middle'; t.forEach((x, j) => g.fillText(x, w * .035, H - a + q * .35 + q * 1.35 * (j + .5)));
    const b = await new Promise(r => c.toBlob(r, 'image/jpeg', .92)), u = URL.createObjectURL(b), e = $('#fotoPronta');
    e.innerHTML = `<h3>Cópia com os dados escritos</h3><img src="${u}" alt="Foto com coordenada e data escritas na parte de baixo" style="display:block;max-width:100%;border:1.5px solid var(--tinta)"><p class="dica">No celular, segure a imagem e escolha salvar. No computador, clique com o botão direito. Os dados são os que a câmera gravou.</p><div><button type="button" class="bot fino" id="bCopiaImg">Copiar a imagem</button></div>`;
    $('#bCopiaImg').onclick = async () => { try { const p = await new Promise(r => c.toBlob(r, 'image/png')); await navigator.clipboard.write([new ClipboardItem({ 'image/png': p })]); aviso('Imagem copiada'); } catch (x) { aviso('Este navegador não deixou copiar a imagem. Salve pelo menu dela.'); } };
    e.scrollIntoView({ block: 'nearest' });
  };

  // ---------- barra e resumo ----------
  const faltas = () => {
    const o = []; if (!vazio()) { const r = conta(P); if (r.falta.length) o.push(['falta', 'Falta ' + lista(r.falta) + '.', 'calculadora']); for (const x of r.itens) if (x.t !== 'ok' && x.t !== 'na') o.push([x.t, x.nome + ': ' + x.msg, 'calculadora']); for (const x of r.avisos) o.push(['atencao', x, 'calculadora']); } else o.push(['falta', 'A conta dos índices ainda não foi feita.', 'calculadora']);
    if (!P.ponto) o.push(['falta', 'A zona ainda não foi conferida no mapa.', 'zona']);
    if (!P.tipo) o.push(['falta', 'Escolha o tipo de processo para ver o check list.', 'documentos']); else if (motivos().length) o.push(['ruim', 'O projeto não entra no simplificado: ' + lista(motivos()) + '.', 'documentos']); return o;
  };
  const resumoTexto = () => {
    const b = [], r = vazio() ? null : conta(P), G = gruposDocs();
    if (P.ponto) { const q = R.quadra(P.ponto.lat, P.ponto.lon); b.push('LOCAL\n' + P.ponto.lat.toFixed(6) + ', ' + P.ponto.lon.toFixed(6) + (q ? '\nSetor ' + q.setor + ', quadra ' + q.quadra + (q.dentro ? '' : ' (mais perto)') : '') + '\n' + gmaps(P.ponto)); }
    if (r && r.CA != null) b.push('CARIMBO\n' + carimbo(P, r), 'CONFERÊNCIA\n' + r.itens.map(x => `${x.nome}: ${x.texto}, ${x.limite}. ${PAL[x.t]}.`).join('\n'), 'RECUOS\n' + r.recuos.map(x => x.n + ': ' + x.v).join('\n')); else if (P.zona) b.push('Zona: ' + P.zona);
    if (P.tipo) b.push('PROCESSO\n' + (motivos().length ? 'Não entra no simplificado: ' + lista(motivos()) + '. Abrir como Normal.' : TIPOS[P.tipo].n + '\nProtocolar: ' + TIPOS[P.tipo].u)); for (const g of G) b.push(g.g.toUpperCase() + '\n' + g.itens.map(x => '- ' + x.n).join('\n'));
    if (P.dCs) b.push('PRAZO\nResponder o Comunique-se até ' + R.data(R.mais(R.dia(P.dCs), 30)));
    return b.join('\n\n') + '\n\nConferido em ' + R.data(new Date()) + ' no Projeto Conforme, ferramenta de apoio: não substitui a análise da SEMPLAN, e prevalece sempre a legislação. ' + LINK;
  };
  const resumoTela = () => {
    const t = resumoTexto(); $('#rResumo').innerHTML = `<pre class="carimbo-doc">${h(t)}</pre><div class="linha"><button type="button" class="bot cheio" id="copiaRes">Copiar tudo</button><a class="bot" href="${zap(t)}" target="_blank" rel="noopener">Enviar no WhatsApp</a></div>`;
    const f = faltas(); $('#faltas').innerHTML = f.length ? f.map(([t, x, v]) => `<a href="#${v}" class="nota ${t}" style="text-decoration:none;margin-bottom:9px">${ic(t)}<span>${h(x)}</span></a>`).join('') : nota('ok', 'Nada pendente pelo que você preencheu. Confira os documentos e protocole.');
  };
  const barra = () => {
    const r = vazio() ? null : conta(P), v = [['Zona', P.zona], ['Ocupação', r && r.TO != null ? R.pct(r.TO) : ''], ['Coeficiente', r && r.CA != null ? R.fmt(r.CA) : ''], ['Permeável', r && r.PM != null ? R.pct(r.PM) : ''], ['Processo', motivos().length ? 'Fora do simplificado' : P.tipo ? TIPOS[P.tipo].n : '']].filter(x => x[1]);
    $('#barrac').hidden = !v.length || /^#?(resumo|)$/.test(location.hash) || location.hash === '#inicio'; $('#barracC').innerHTML = v.map(([a, b]) => `<span>${a}<b>${h(b)}</b></span>`).join('');
  };

  // ---------- eventos ----------
  $('#fBusca').addEventListener('submit', e => { e.preventDefault(); busca($('#busca').value); });
  $('#busca').addEventListener('paste', () => setTimeout(() => busca($('#busca').value), 0));
  $('#achadas').addEventListener('click', e => { const b = e.target.closest('[data-rua]'); if (!b) return; Mapa.rua(b.dataset.rua); aviso('Agora toque no lote dentro do mapa'); if (innerWidth < 861) $('.mapa').scrollIntoView({ block: 'center' }); });
  $('#rZona').addEventListener('change', e => { if (e.target.name === 'qz') { P.zona = e.target.value; usosOk(); } else if (e.target.id === 'zSel') mudaZona(e.target.value); else return; salvar(); zonaTela(); Mapa.pede(); });
  $('#rZona').addEventListener('click', e => { if (e.target.id === 'zLimpa') { P.ponto = lote = null; P.zona = ''; $('#busca').value = ''; salvar(); zonaTela(); Mapa.pede(); } });
  $('#fCalc').addEventListener('submit', e => e.preventDefault()); $('#fDoc').addEventListener('submit', e => e.preventDefault());
  $('#fCalc').addEventListener('input', e => {
    const c = e.target.dataset.c; if (!c) return; const era = vazio();
    if (c === 'zona') mudaZona(e.target.value); else poe(c, e.target.type === 'checkbox' ? e.target.checked : e.target.value); if (c === 'obra' && P.obra === 'reg' && /^(simpl|normal)$/.test(P.tipo)) P.tipo = 'reg'; else if (c === 'obra' && P.obra !== 'reg' && P.tipo === 'reg') P.tipo = ''; salvar();
    if (era !== vazio() || /^(zona|uso|obra|anterior)$/.test(c)) formCalc(); contaTela();
  });
  $('#fCalc').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (b.id === 'cLimpa') { P = { ...P, zona: P.ponto ? P.zona : '', area: '', perm: '', ht: '', moradias: '', comercial: '', esquina: false, anterior: false, semEmbargo: false, edifs: novo().edifs }; lote = null; aviso('Índices apagados'); } else if (b.id === 'maisEdif') P.edifs.push({ nome: 'Construção ' + (P.edifs.length + 1), pav: [''], proj: '' }); else if (d.tira) P.edifs.splice(+d.tira, 1); else if (d.mais) P.edifs[+d.mais].pav.push(''); else if (d.menos) P.edifs[+d.menos].pav.pop(); else return;
    salvar(); formCalc(); contaTela();
  });
  $('#rCalc').addEventListener('click', e => { if (e.target.id === 'copiaCar') copiar($('#txtCarimbo').textContent, 'Carimbo copiado'); });
  $('#tipos').addEventListener('change', e => { mudaTipo(e.target.value); const r = $('#tipo-' + P.tipo); if (r) r.focus({ preventScroll: true }); if (innerWidth < 861) $(P.tipo === 'padrao' ? '#rDoc' : '#fDoc').scrollIntoView({ block: 'start' }); });
  $('#fDoc').addEventListener('input', e => {
    const c = e.target.dataset.c; if (!c) return; poe(c, e.target.type === 'checkbox' ? e.target.checked : e.target.value); if (c === 'buscaEiv') { eivLista(); return; }
    if (c === 'eiv') P.ativ = ''; else if (P.ativ !== '') { P.eiv = R.eivExige(R.eiv[P.ativ], areaDoc()) === true; $('#m-eiv').checked = P.eiv; }   // a caixa marcada à mão vale mais que a busca
    salvar(); eivMsg(); docTela();
  });
  $('#fDoc').addEventListener('click', e => { const b = e.target.closest('[data-ativ]'); if (!b) return; P.ativ = +b.dataset.ativ; P.buscaEiv = ''; P.eiv = R.eivExige(R.eiv[P.ativ], areaDoc()) === true; $('#buscaEiv').value = ''; $('#m-eiv').checked = P.eiv; salvar(); eivLista(); eivMsg(); docTela(); $('#buscaEiv').focus({ preventScroll: true }); });
  $('#rDoc').addEventListener('click', e => { const i = e.target.id; if (i === 'copiaDoc') copiar(docTexto(), 'Lista copiada'); else if (i === 'imprimeDoc') print(); else if (i === 'vaiNormal') { mudaTipo('normal'); $('#rDoc').scrollIntoView({ block: 'start' }); } });
  $('#prazos').addEventListener('input', e => { const k = e.target.dataset.p; if (!k) return; P[k] = e.target.value; salvar(); PZ.forEach(prazoConta); });
  document.addEventListener('click', e => { const b = e.target.closest('[data-copia]'); if (b) copiar($('#' + b.dataset.copia).textContent, 'Nota copiada'); });
  $('#rResumo').addEventListener('click', e => { if (e.target.id === 'copiaRes') copiar(resumoTexto(), 'Resumo copiado'); });
  let certeza = 0; $('#limpar').onclick = e => { if (!certeza) { certeza = setTimeout(() => { certeza = 0; e.target.textContent = 'Apagar tudo e começar outro'; }, 4000); e.target.textContent = 'Toque de novo para apagar'; return; } clearTimeout(certeza); certeza = 0; P = novo(); lote = null; salvar(); location.hash = 'inicio'; aviso('Projeto apagado'); e.target.textContent = 'Apagar tudo e começar outro'; };
  for (const e of $$('.partilha')) { const u = LINK + '#' + e.dataset.link, t = e.dataset.t + ' ' + u; e.innerHTML = `<p>Ajudou? Mande para quem também protocola projeto em Cacoal.</p><a class="bot fino" href="${zap(t)}" target="_blank" rel="noopener">Enviar no WhatsApp</a><button type="button" class="bot fino">Copiar o link</button>`; e.querySelector('button').onclick = () => copiar(u, 'Link copiado'); }

  // ---------- arquivos: links direto para o site da SEMPLAN (versão oficial); a procuração fica no site público ----------
  const SEMPLAN = 'https://cacoal.ro.gov.br/semplan/', NOSSO = 'https://projetoconforme.github.io/arquivos/';
  const ARQUIVOS = [
    ['Para protocolar', [
      ['4. DOCUMENTOS PARA LICENCIAMENTO/4.1 REQUERIMENTO PADRÃO.docx', 'Requerimento padrão', 'DOCX', '89 KB'],
      ['4. DOCUMENTOS PARA LICENCIAMENTO/4.2 TERMO DE RESPONSABILIDADE.docx', 'Termo de responsabilidade', 'DOCX', '2 MB'],
      [NOSSO + 'modelo-projeto-simplificado.dwg', 'Modelo de projeto simplificado (prancha para editar)', 'DWG', '162 KB'],
      [NOSSO + 'modelo-projeto-simplificado.pdf', 'Modelo de projeto simplificado (prancha para consulta)', 'PDF', '520 KB'],
      [NOSSO + 'procuracao-modelo-semplan.docx', 'Procuração (modelo da SEMPLAN)', 'DOCX', '13 KB'],
      [NOSSO + 'modelo-carimbo-semplan.dwg', 'Carimbo de projeto (modelo da SEMPLAN)', 'DWG', '570 KB'],
      ['4. DOCUMENTOS PARA LICENCIAMENTO/4.4 MODELO LAUDO DE HABITE-SE.doc', 'Modelo de Laudo de Habite-se', 'DOC', '10,5 MB'],
      ['4. DOCUMENTOS PARA LICENCIAMENTO/5. PLANTA PADRÃO.rar', 'Planta padrão', 'RAR', '19,7 MB'],
      ['8. CHECK LIST/9. MODELOS DE DOCUMENTOS PARA TITULAÇÃO.rar', 'Modelos de documentos para titulação', 'RAR', '1,8 MB']]],
    ['Check list', [
      ['8. CHECK LIST/8.4 CHECK LIST ALVARÁ HABITE-SE DESMEMBRAMENTO PLANTA PADRÃO.pdf', 'Alvará, Habite-se, desmembramento e planta padrão', 'PDF', '454 KB'],
      ['8. CHECK LIST/8.3 CHECK LIST - regularização-retificação PROTOCOLO ELETRONICO.pdf', 'Regularização e retificação de área ou quadra', 'PDF', '712 KB'],
      ['8. CHECK LIST/8.1 CHECK LIST - CONDOMÍNIO DE LOTES.pdf', 'Condomínio de lotes', 'PDF', '262 KB'],
      ['8. CHECK LIST/8.2 CHECK LIST - desmembramento de lote rural em área urbana (1 e 2 ETAPA).pdf', 'Desmembramento de lote rural em área urbana', 'PDF', '701 KB']]],
    ['Leis e instruções normativas', [
      ['DIRETRIZES SEMPLAN/2. CODIGO DE OBRAS Lei 5.586-25.pdf', 'Código de Obras (Lei 5.586/2025)', 'PDF', '785 KB'],
      ['DIRETRIZES SEMPLAN/1. PLANO DIRETOR E ZONEAMENTO.zip', 'Plano Diretor e Zoneamento (pacote)', 'ZIP', '11 MB'],
      ['DIRETRIZES SEMPLAN/1.2 LEI 5526-2025.pdf', 'Lei 5.526/2025 (altera o zoneamento)', 'PDF', '280 KB'],
      ['DIRETRIZES SEMPLAN/1.1 LEI 5502-2024.pdf', 'Lei 5.502/2024 (Estudo de Impacto de Vizinhança)', 'PDF', '195 KB'],
      ['DIRETRIZES SEMPLAN/1.3 Roteiro-EIV.pdf', 'Roteiro do EIV', 'PDF', '166 KB'],
      ['3. INSTRUÇÕES NORMATIVAS COMPLEMENTARES AO CODIGO DE OBRAS/3.1 Instrução Normativa 01 TAXA DE PERMEABILIDADE.pdf', 'IN 01: taxa de permeabilidade', 'PDF', '109 KB'],
      ['3. INSTRUÇÕES NORMATIVAS COMPLEMENTARES AO CODIGO DE OBRAS/3.2 Instrução Normativa 02 ESTACIONAMENTO PARA EMPREENDIMENTOS DENOMINADOS COMO “KITNETS”.pdf', 'IN 02: estacionamento de kitnets', 'PDF', '294 KB'],
      ['3. INSTRUÇÕES NORMATIVAS COMPLEMENTARES AO CODIGO DE OBRAS/3.3 Instrução Normativa 03 COEFICIENTE DE APROVEITAMENTO MINIMO.pdf', 'IN 03: coeficiente de aproveitamento mínimo', 'PDF', '108 KB'],
      ['8. CHECK LIST/10. LEI 3100-12 - DEFINE O PERIMETRO URBANO DE CACOAL.pdf', 'Lei 3.100/2012 (perímetro urbano)', 'PDF', '87 KB']]],
    ['Mapas', [
      [NOSSO + 'Zoneamento%20-%20Cacoal%202027.kmz', 'Zoneamento e quadras (abre no Google Earth)', 'KMZ', '483 KB'],
      ['7. MAPAS/7.1 Mapa de Bairros A0 - 2025.pdf', 'Mapa de bairros (A0, 2025)', 'PDF', '13 MB'],
      ['7. MAPAS/7.2 Mapa de Setores A0 - online.pdf', 'Mapa de setores (A0)', 'PDF', '15 MB'],
      ['7. MAPAS/7.4 MAPA DE PERÍMETRO URBANO CONFORME LEI.pdf', 'Perímetro urbano conforme a lei', 'PDF', '152 KB'],
      ['7. MAPAS/7.3 MAPA PERÍMETRO URBANO - ILUSTRATIVO.pdf', 'Perímetro urbano (ilustrativo)', 'PDF', '7,9 MB']]]
  ];
  $('#listaArq').innerHTML = ARQUIVOS.map(([g, l]) => `<section><h2>${h(g)}</h2><ul>${l.map(([c, n, tp, kb]) => `<li><a href="${/^https:/.test(c) ? c : SEMPLAN + encodeURI(c)}" target="_blank" rel="noopener"><span class="tipo">${tp}</span><span><b>${h(n)}</b><small>${tp} · ${kb}</small></span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg></a></li>`).join('')}</ul></section>`).join('');
  // ---------- fluxograma do processo: troca o tipo de obra ----------
  const fluxo = () => { const v = ($('#fTipo input:checked') || {}).value || 'nova'; for (const o of $$('.fluxo')) o.hidden = o.dataset.f !== v; };
  $('#fTipo').addEventListener('change', fluxo); fluxo();

  { const l = R.licenca({ obra: 'reparo' }); $('#rReparo').innerHTML = `<p><b>${h(l.nome)}</b>, na maioria dos casos. ${h(l.x)}</p><p>${h(l.cond)}</p><p class="lei">${h(l.lei)}</p>`; }
  // ---------- telas ----------
  const VISTAS = ['inicio', 'processo', 'zona', 'calculadora', 'calcada', 'foto', 'documentos', 'arquivos', 'erros', 'resumo'];
  const abre = {
    inicio: campos, zona: () => { zonaTela(); Mapa.pede(); if (P.ponto) Mapa.vai(P.ponto.lat, P.ponto.lon); }, calculadora: () => { formCalc(); contaTela(); }, documentos: () => { tiposTela(); formDoc(); docTela(); }, processo: prazosForm, resumo: resumoTela
  };
  let atual = '';
  const rota = () => {
    let v = location.hash.slice(1); if (v === 'prazo') { history.replaceState(null, '', '#processo'); v = 'processo'; } const selo = v === 'carimbo'; if (selo) { history.replaceState(null, '', '#foto'); v = 'foto'; } if (!VISTAS.includes(v)) v = 'inicio';   // #prazo: endereço antigo da aba Processo; #carimbo: parte de baixo da aba Foto e carimbo
    for (const x of VISTAS) $('#v-' + x).hidden = x !== v;
    for (const a of $$('.topo nav a')) { const s = a.hash === '#' + v; s ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); if (s && a.parentNode.scrollWidth > a.parentNode.clientWidth) a.parentNode.scrollLeft = a.offsetLeft - a.parentNode.offsetLeft - 40; }
    if (abre[v]) abre[v](); if (atual && atual !== v) scrollTo(0, 0); atual = v; if (selo) $('#assinatura').scrollIntoView(); barra();
  };
  const comeca = d => {
    if (d && d.b) $('#busca').value = d.b; const g = d && d.P;   // só quando a página do Claude troca de versão aberta
    if (g && typeof g === 'object') { P = { ...novo(), ...g }; if (!Array.isArray(P.edifs) || !P.edifs.length) P.edifs = novo().edifs; if (P.vCert === '30' && !P.dCert) P.vCert = ''; }   // o 30 vinha preenchido até 22/12/2026
    $('#maisVolta').innerHTML = `<div style="padding-block:clamp(26px,4vw,52px) 40px"><div class="abre"><h2>O que mais fez projeto voltar em dezembro</h2><p class="peq">Contagem de ${AVISOS} avisos de pendência de dezembro de 2026.</p></div>${errosHtml(ERROS.slice(0, 5))}<p style="padding-top:18px"><a class="bot" href="#erros">Ver a lista inteira e como evitar</a></p></div>`;
    $('#listaErros').innerHTML = errosHtml(ERROS);
    addEventListener('hashchange', rota); rota();
  };
  const hot = window.claude && window.claude.hot; if (hot && hot.snapshot) hot.snapshot(() => ({ P, b: $('#busca').value })); if (hot && hot.ready) hot.ready(comeca); else comeca(hot && hot.data);
}
