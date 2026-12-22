// Peculiaridades de cada zona (mantido a mao). Fontes: Lei 5.313/2024 arts. 8 a 25 e Anexo II, na redacao da Lei 5.526/2025.
// rec: afastamentos lateral e de fundos.  lat/fun = {sem, com} ("facultado" ou metros; null = a tabela nao traz).
//   ate = ultimo pavimento da faixa basica (ex.: 4 = "1o ao 4o"); b = divisor de Ht para o 5o ao 10o; c = divisor de Ht para "demais" {sem, com}.
//   Regra de Ht: afastamento = Ht / divisor, nunca menos de 1,50 m (Ht = altura maxima da edificacao).
(function () {
  var GER = { lat: { sem: 'facultado', com: 1.5 }, fun: { sem: 'facultado', com: 1.5 } };
  function rec(o) { return Object.assign({}, GER, o); }
  window.ZONAS_ORDEM = [
    { grupo: 'Zonas urbanas', cods: ['ZCS1', 'ZCS2', 'ZUM', 'ZH1', 'ZH2', 'ZH3', 'ZH4', 'ZOD', 'ZEIS', 'ZEU', 'ZI1', 'ZI2', 'ZI3'] },
    { grupo: 'Corredores de desenvolvimento', cods: ['CDAzul', 'CDVerde', 'CDLaranja'] },
    { grupo: 'Zonas especiais e de proteção', cods: ['ZUOE1', 'ZUOE2', 'ZPE', 'ZPP'] }
  ];
  window.ZONAS_INFO = {
    ZCS1: { nome: 'Zona de Comércio e Serviços 1', art: 'art. 8º', desc: 'Comércio e serviços centrais, em caráter expansivo, com gabarito mais alto e alta densidade. Mantém o uso habitacional já instalado. Áreas centrais do perímetro.', rec: rec({ ate: 4, b: 20, c: { sem: 10, com: 10 } }) },
    ZCS2: { nome: 'Zona de Comércio e Serviços 2', art: 'art. 9º', desc: 'Comércio e serviços em caráter controlado, com gabarito menor e baixa densidade. Mantém o uso habitacional já instalado. Áreas centrais do perímetro.', rec: rec({ ate: 4, b: 20, c: { sem: 10, com: 10 } }) },
    ZUM:  { nome: 'Zona de Uso Misto', art: 'art. 10', desc: 'Uso misto: residencial unifamiliar e multifamiliar de média a baixa densidade, com forte presença de comércio e serviços complementares, perto do centro consolidado.', rec: rec({ ate: 4, c: { sem: 8, com: 10 } }) },
    ZH1:  { nome: 'Zona Habitacional 1', art: 'art. 11', desc: 'Residencial predominante, unifamiliar e multifamiliar de baixa densidade e gabarito maior, com comércio e serviços complementares. Busca fomentar a ocupação e o adensamento.', rec: rec({ ate: 4, c: { sem: 10, com: 10 } }) },
    ZH2:  { nome: 'Zona Habitacional 2', art: 'art. 12', desc: 'Residencial predominante, de média a baixa densidade, com comércio e serviços complementares. Controle da ocupação, para inibir o adensamento.', rec: rec({ ate: 4, c: { sem: 10, com: 10 } }) },
    ZH3:  { nome: 'Zona Habitacional 3', art: 'art. 13', desc: 'Residencial predominante, de média a baixa densidade, só com comércio local como complemento. Controle da ocupação. Máximo de 4 pavimentos.', rec: rec({ ate: 4 }) },
    ZH4:  { nome: 'Zona Habitacional 4', art: 'art. 14', desc: 'Ocupação específica de núcleos consolidados de baixa densidade, com comércio local de baixo impacto e serviços. Controle da ocupação.', rec: rec({ ate: 4, c: { sem: 10, com: 10 } }) },
    ZOD:  { nome: 'Zona de Ocupação Diversificada', art: 'art. 15', desc: 'Comércio, serviços e institucional de baixo a alto impacto, indústria de baixo a médio potencial de incomodidade e atividades geradoras de ruído noturno. Protege as áreas vizinhas.', rec: rec({ ate: 4, c: { sem: 10, com: 10 } }) },
    ZEIS: { nome: 'Zona Especial de Interesse Social', art: 'art. 16', desc: 'Residencial para população de baixa renda (desfavelamento, assentamentos, conjuntos e moradias populares), com parâmetros diferenciados e média densidade.', rec: rec({}), nota: 'Sem faixas por pavimento: lateral e fundos facultados sem abertura e 1,50 m com abertura.' },
    ZEU:  { nome: 'Zona de Expansão Urbana', art: 'art. 17', desc: 'Residencial de densidade média, com parâmetros individualizados, para novos loteamentos e parcelamentos. Comércio e serviços complementares.', rec: rec({ ate: 4, c: { sem: 10, com: 10 } }), nota: 'É a camada de base do mapa: quando houver zona específica sobre o ponto, vale a específica.' },
    ZI1:  { nome: 'Zona Industrial 1', art: 'art. 20', desc: 'Exclusivamente industrial, de alta a média densidade.', rec: { lat: { sem: 3, com: null }, fun: { sem: 3, com: null } }, nota: 'A tabela traz lateral e fundos de 3 m sem abertura e não traz valor com abertura.' },
    ZI2:  { nome: 'Zona Industrial 2', art: 'art. 21', desc: 'Forte aptidão industrial, com uso industrial predominante e comércio e serviços complementares. Baixa densidade.', rec: { lat: { sem: 1.5, com: null }, fun: { sem: 'facultado', com: 1.5 } }, nota: 'Nos usos comercial e misto a tabela não traz CA máximo nem máximo de pavimentos ("-").' },
    ZI3:  { nome: 'Zona Industrial 3', art: 'art. 22', desc: 'Forte caráter industrial, com comércio e serviços complementares específicos e média densidade. Fica junto à BR-364 e às avenidas Castelo Branco e Araçatuba.', rec: { lat: { sem: 1.5, com: null }, fun: { sem: 'facultado', com: 1.5 } }, nota: 'Nos usos comercial e misto a tabela não traz CA máximo nem máximo de pavimentos ("-"). Área útil de 750 m² da tabela não bate com 80% de 1.000 m².' },
    CDAzul:    { nome: 'Corredor de Desenvolvimento Azul', art: 'art. 25', desc: 'Faixa ao longo das principais vias (rodovias e avenidas estruturais), com usos e parâmetros próprios para os lotes defronte à via.', rec: rec({ ate: 4, b: 20, c: { sem: 10, com: 10 } }), nota: 'Lote mínimo e testada seguem o zoneamento de base.' },
    CDVerde:   { nome: 'Corredor de Desenvolvimento Verde', art: 'art. 25', desc: 'Faixa ao longo das vias listadas abaixo, com usos e parâmetros próprios para os lotes defronte à via.', rec: rec({ ate: 4, b: 20, c: { sem: 10, com: 10 } }), nota: 'Lote mínimo e testada seguem o zoneamento de base.' },
    CDLaranja: { nome: 'Corredor de Desenvolvimento Laranja', art: 'art. 25', desc: 'Faixa ao longo das vias listadas abaixo, com usos e parâmetros próprios para os lotes defronte à via.', rec: rec({ ate: 4, b: 20, c: { sem: 10, com: 10 } }), nota: 'Lote mínimo e testada seguem o zoneamento de base.' },
    ZUOE1: { nome: 'Zona Urbanizável de Ocupação Específica 1', art: 'art. 18', desc: 'Área do Aeroporto Capital do Café.', semIndice: 'Sem tabela de índices: os parâmetros são definidos por legislação específica da área do aeroporto. Conferir com a chefia.' },
    ZUOE2: { nome: 'Zona Urbanizável de Ocupação Específica 2', art: 'art. 19', desc: 'Áreas dos cemitérios do município.', semIndice: 'Sem tabela de índices: os parâmetros seguem a legislação ambiental. Conferir com a chefia.' },
    ZPE:   { nome: 'Zona de Proteção Especial', art: 'art. 23', desc: 'Áreas de preservação do meio ambiente e do equilíbrio ambiental, sem vedar parcelamento e desenvolvimento urbano mediante critérios específicos.', semIndice: 'Sem tabela de índices: os índices para parcelamentos e implantações são específicos e analisados e aprovados pelo CONCIDADE Cacoal e pelo Grupo Técnico Permanente (GTP). Encaminhar à chefia.' },
    ZPP:   { nome: 'Zona de Preservação Permanente', art: 'art. 24', desc: 'Espaços sujeitos à legislação ambiental vigente, para proteção de recursos hídricos, paisagem, estabilidade geológica e biodiversidade.', semIndice: 'Sem tabela de índices nem uso permitido na tabela: segue a legislação ambiental. Encaminhar à chefia.' }
  };

  // Altura máxima (m) do Anexo II, Lei 5.526/2025: [básico, máximo] por uso. null = a tabela traz "-".
  // Conferido no PDF original (Lei 5.526) em ZCS1, ZCS2, ZUM, ZH1, ZH2, ZH4, ZOD, ZEU, CDAzul, CDVerde e CDLaranja (09/12/2026).
  // ZH3, ZEIS, ZI1, ZI2 e ZI3 têm o sobrescrito legível no texto convertido. Todos batem com 3,5 m por pavimento arredondado para cima.
  function alt(r, c, m) { return { Residencial: r, Comercial: c, Misto: m }; }
  var ALT = {
    ZCS1: alt([60, 74], [46, 63], [53, 63]),
    ZCS2: alt([39, 53], [35, 46], [35, 46]),
    ZUM:  alt([25, 28], [18, 25], [18, 25]),
    ZH1:  alt([18, 25], [14, 25], [14, 25]),
    ZH2:  alt([14, 18], [14, 18], [14, 18]),
    ZH3:  alt([11, 14], [11, 14], [11, 14]),
    ZH4:  alt([14, 18], [14, 18], [14, 18]),
    ZOD:  alt([11, 18], [7, 18], [11, 18]),
    ZEIS: alt([7, 21], [7, 21], [7, 21]),
    ZEU:  alt([14, 25], [14, 25], [14, 25]),
    ZI1:  { Industrial: [18, 25] },
    ZI2:  { Industrial: [7, 18], Comercial: [3.5, null], Misto: [3.5, null] },
    ZI3:  { Industrial: [7, 18], Comercial: [3.5, null], Misto: [3.5, null] },
    CDAzul:    alt([53, 74], [42, 63], [46, 63]),
    CDVerde:   alt([60, 74], [46, 63], [53, 63]),
    CDLaranja: alt([39, 53], [35, 46], [35, 46])
  };
  Object.keys(ALT).forEach(function (z) { ZONAS_INFO[z].alt = ALT[z]; });
  ZONAS_INFO.CDAzul.nota = 'Lote mínimo e testada seguem o zoneamento de base. Quando o CDAzul se sobrepõe a qualquer Zona Industrial, valem os parâmetros da Zona Industrial (observação do Anexo II).';
})();
