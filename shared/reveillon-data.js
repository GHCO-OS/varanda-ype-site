// Cardápio de Réveillon 2026/2027. Fonte: PDF "Varanda_Ype_Reveillon_2026_FINAL_2".

export const reveillonOrder = {
  // Fim do prazo de encomendas, horário de Brasília.
  deadline: "2026-12-29T18:00:00-03:00",
  prazo: "29/12, às 18h",
  retirada: "31/12, das 12h às 16h",
  // Fim do desconto de reserva antecipada, horário de Brasília.
  discountDeadline: "2026-12-28T23:00:00-03:00",
};

export const reveillonOrderUrl = (item) =>
  `https://wa.me/551931991971?text=${encodeURIComponent(`Olá! Quero encomendar para o Réveillon${item ? `: ${item}` : ""}.`)}`;

const photo = (slug) => `/reveillon/${slug}.webp`;
const item = (slug, name, desc, prices, tag) => ({ slug, name, desc, prices, tag, image: photo(slug) });

export const reveillonSections = [
  {
    id: "destaques", title: "Destaques da virada", note: "Cada filé tem cerca de 200 g antes do preparo. Guarnições vendidas separadamente. Saithe: disponibilidade sujeita à confirmação.",
    items: [
      item("nhoque-ripiene", "Nhoque Ripiene Artesanal", "Bolinhas de nhoque feitas à mão, recheadas com muçarela e orégano, em molho béchamel cremoso e finalizadas com parmesão.", [["500 g", "54,90"], ["1 kg", "104,90"]], "Nosso destaque"),
      item("salmao", "Filé de Salmão", "Salmão grelhado, macio e suculento, temperado com alho, sal, alecrim e azeite.", [["1 filé", "54,90"], ["2 filés", "104,90"], ["3 filés", "154,90"]]),
      item("tilapia", "Filé de Tilápia", "Tilápia grelhada, delicadamente temperada com alho, sal e alecrim, finalizada com azeite.", [["1 filé", "34,90"], ["2 filés", "64,90"], ["3 filés", "94,90"]]),
      item("saithe-dos-ypes", "Saithe dos Ypês", "À moda do bacalhau: saithe dessalgado com batatinhas, azeite, alecrim e manjericão.", [["250 g", "59,90"], ["500 g", "114,90"], ["1 kg", "219,90"]]),
    ],
  },
  {
    id: "massas", title: "Massas da Varanda",
    items: [
      item("penne-romanesca", "Penne à Romanesca", "Penne em molho branco cremoso, com presunto, champignon e queijo parmesão.", [["500 g", "49,90"], ["1 kg", "94,90"]]),
      item("talharim", "Talharim Quatro Queijos", "Talharim em molho cremoso de quatro queijos, com textura delicada e sabor marcante.", [["500 g", "49,90"]]),
    ],
  },
  {
    id: "arrozes", title: "Arrozes especiais",
    items: [
      item("arroz-a-grega", "Arroz à Grega", "Arroz soltinho, puxado na manteiga com seleta de legumes, cheiro-verde e uvas-passas.", [["500 g", "28,90"]]),
      item("arroz-da-sorte", "Arroz da Sorte", "Arroz com lentilhas e linguiça calabresa, preparado com manteiga, alho e sal.", [["500 g", "34,90"]], "Novidade da virada"),
      item("arroz-carreteiro", "Arroz Carreteiro", "Arroz com carne-seca, finalizado com cheiro-verde.", [["500 g", "44,90"]]),
    ],
  },
  {
    id: "saladas", title: "Saladas e entradas",
    items: [
      item("maionese", "Maionese Tradicional", "Batata-inglesa, cenoura e vagem com maionese Hellmann's, azeite e um toque suave de vinagre de vinho branco.", [["300 g", "21,90"], ["500 g", "34,90"]], "Receita melhorada"),
      item("salpicao", "Salpicão de Frango", "Frango desfiado com cenoura, milho, maçã-verde, uvas-passas e maionese, finalizado com batata palha.", [["500 g", "49,90"]]),
      item("grao-de-bico", "Salada de Grão-de-Bico", "Grão-de-bico com azeitonas pretas e cheiro-verde, temperado com limão e azeite.", [["500 g", "39,90"]]),
      item("caponata", "Caponata de Legumes", "Berinjela, abobrinha, pimentões vermelhos e amarelos, azeitonas pretas e tomatinhos-cereja.", [["500 g", "39,90"]]),
    ],
  },
  {
    id: "guarnicoes", title: "Guarnições da casa",
    items: [
      item("feijao-tropeiro", "Feijão Tropeiro", "Feijão-fradinho com calabresa, bacon, farofa e couve, acompanhado de torresmo crocante.", [["500 g", "39,90"]]),
      item("feijao-carioca", "Feijão Carioca", "Cozido com louro e temperos tradicionais da casa, com caldo saboroso.", [["500 g", "24,90"]]),
      item("pirao-de-tilapia", "Pirão de Tilápia", "Pirão cremoso com caldo de tilápia e farinha de mandioca, azeitonas pretas e azeite.", [["500 g", "34,90"]]),
    ],
  },
  {
    id: "assados", title: "Assados", note: "As carnes vendidas por peso são pesadas após o preparo.",
    items: [
      item("costela", "Costela Bovina Desossada no Bafo", "Assada lentamente no bafo, com alho, sal grosso e temperos tradicionais.", [["500 g", "75,00"], ["1 kg", "149,90"]]),
      item("cupim", "Cupim Assado no Bafo", "Preparado lentamente no bafo, com alho, sal grosso e temperos tradicionais.", [["500 g", "82,50"], ["1 kg", "165,00"]]),
      item("pernil-assado", "Pernil Suíno Assado", "Assado e servido fatiado, temperado com pimentão, alho e sal.", [["500 g", "49,90"], ["1 kg", "99,90"]], "Novidade da virada"),
      item("linguica-cuiabana", "Linguiça Cuiabana", "Linguiça Perdigão com pernil suíno e queijo coalho, assada até dourar. Sem pimenta.", [["500 g", "60,00"], ["1 kg", "119,90"]]),
      item("coxa-solteira", "Coxa Solteira ao Açafrão e Manteiga", "Coxas de frango assadas com alho, sal e alecrim, com molho suave de manteiga e açafrão.", [["3 unidades", "44,90"]]),
    ],
  },
  {
    id: "sobremesas", title: "Sobremesas",
    items: [
      item("torta-de-maracuja", "Torta de Maracujá", "Sobremesa tropical, com equilíbrio entre doçura e acidez.", [["Média", "69,90"]]),
      item("torta-holandesa", "Torta Holandesa", "Creme suave com cobertura de ganache de chocolate e biscoitos ao redor.", [["Média", "79,90"]], "Novidade da virada"),
      item("pudim", "Pudim de Leite Condensado", "Pudim tradicional, com textura cremosa e calda caramelizada.", [["Média", "79,90"]]),
    ],
  },
];

export const reveillonCeias = [
  {
    name: "Ceia Mar & Massa",
    images: ["salmao", "nhoque-ripiene"].map(photo),
    serves: [
      ["Para 2 pessoas", ["2 filés de tilápia ou salmão", "500 g de Nhoque Ripiene", "500 g de maionese", "Refrigerante PET 1 L", "Barquetes crocantes de presente"]],
      ["Para 4 pessoas", ["4 filés de tilápia ou salmão", "1 kg de Nhoque Ripiene", "1 kg de maionese", "Refrigerante PET 2 L", "Barquetes crocantes de presente"]],
    ],
    choice: "Escolha o peixe",
    prices: [["Tilápia", "159,90", "299,90"], ["Salmão", "199,90", "389,90"]],
    note: "Filés de aproximadamente 200 g cada, antes do preparo.",
  },
  {
    name: "Ceia da Casa",
    images: ["costela", "pernil-assado", "arroz-a-grega"].map(photo),
    serves: [
      ["Para 2 pessoas", ["500 g de costela ou cupim", "250 g de medalhão de frango com bacon ou pernil", "500 g de Arroz à Grega (com uvas-passas) ou Arroz da Sorte", "500 g de maionese tradicional com Hellmann's", "Refrigerante PET 1 L", "Barquetes crocantes de presente"]],
      ["Para 4 pessoas", ["1 kg de costela ou cupim", "500 g de medalhão de frango com bacon ou pernil", "1 kg de Arroz à Grega (com uvas-passas) ou Arroz da Sorte", "1 kg de maionese tradicional com Hellmann's", "Refrigerante PET 2 L", "Barquetes crocantes de presente"]],
    ],
    choice: "Escolha o assado",
    prices: [["Costela", "169,90", "329,90"], ["Cupim", "179,90", "349,90"]],
    note: "Troca do medalhão pelo pernil sem acréscimo. Arroz da Sorte: acréscimo de R$ 5,00 (2 pessoas) ou R$ 10,00 (4 pessoas). Demais componentes são fixos.",
  },
];
