// Christmas menu ("Ceia de Natal 2026") catalogue: source of truth for
// NatalPage's sections, its JSON-LD, and the home highlight banner.

export const natalCostelaPhoto = {
  slug: "costela-sem-osso-assada-varanda-ype-natal-2026-0b1c5894-sem-fundo",
  src: "/natal/costela-sem-osso-assada-varanda-ype-natal-2026-0b1c5894-sem-fundo.png",
  srcSet: "/natal/costela-sem-osso-assada-varanda-ype-natal-2026-0b1c5894-sem-fundo-480.webp 480w, /natal/costela-sem-osso-assada-varanda-ype-natal-2026-0b1c5894-sem-fundo-840.webp 840w, /natal/costela-sem-osso-assada-varanda-ype-natal-2026-0b1c5894-sem-fundo.webp 1200w",
  sizes: "(max-width: 640px) 300px, 420px",
  alt: "Costela sem osso assada, referência do cardápio de Natal do Varanda Ypê",
};

export const natalWhatsappUrl =
  "https://wa.me/551931991971?text=Ol%C3%A1%21%20Quero%20fazer%20um%20pedido%20da%20Ceia%20de%20Natal.";

export const natalWhatsappCatalogUrl = "https://wa.me/p/29542203712085175/551931991971";

export const natalOrderInfo = {
  prazo: "21 de dezembro de 2026, segunda-feira",
  retirada: "24 de dezembro de 2026, quinta-feira, das 11h às 16h",
  sinal: "50% do valor para pedidos acima de R$ 100,00",
  endereco: "Av. Brigadeiro Rafael Tobias de Aguiar, 1121 - Jardim Aurélia, Campinas/SP",
};

export const natalCeias = [
  {
    name: "Ceia a Dois",
    serves: "Serve 2 pessoas",
    desc: "500 g de costela desossada ou cupim assado, peso pronto · 250 g de medalhão de frango com bacon · 500 g de arroz à grega · 500 g de maionese tradicional · 1 Coca-Cola PET 1 L",
    options: [
      { label: "Com costela desossada", price: "159,90" },
      { label: "Com cupim", price: "169,90" },
    ],
  },
  {
    name: "Ceia da Família",
    serves: "Serve 4 pessoas",
    desc: "1 kg de costela desossada ou cupim assado, peso pronto · 500 g de medalhão de frango com bacon · 1 kg de arroz à grega e 1 kg de maionese tradicional, em embalagens de 500 g · 1 refrigerante PET 2 L: Coca-Cola Original, Coca-Cola Zero, Fanta Laranja ou Sprite, conforme disponibilidade",
    options: [
      { label: "Com costela desossada", price: "299,90" },
      { label: "Com cupim", price: "319,90" },
    ],
  },
];

// Signature ceias: composed, limited menus (not simple weight-priced items),
// set apart on the page as "propostas exclusivas" instead of in the regular grid.
export const natalCeiaDonaRoseira = {
  name: "Ceia Dona Roseira",
  tagline: "Proposta exclusiva",
  serves: "Serve 3 pessoas",
  items: [
    "600 g de peixe grelhado, peso pronto",
    "750 g de talharim ao molho de quatro queijos ou arroz à grega",
    "500 g de salada de grão-de-bico",
    "1 refrigerante PET 2 L",
  ],
  options: [
    { label: "Só salmão", detail: "600 g de salmão", price: "329,90" },
    { label: "Mista", detail: "300 g de salmão + 300 g de tilápia", price: "289,90" },
    { label: "Só tilápia", detail: "600 g de tilápia", price: "239,90" },
  ],
};

export const natalCeiaChefElis = {
  name: "Ceia Chef Elis",
  tagline: "Menu assinado",
  subtitle: "Entrada, dois principais, massa e sobremesa.",
  serves: "Para 2 ou 4 pessoas",
  servings: ["2 pessoas", "4 pessoas"],
  items: [
    { section: "Entrada", name: "Antepasto de berinjela", amounts: ["500 g", "1 kg"] },
    { section: "Principal", name: "Salmão grelhado com ervas", amounts: ["300 g", "600 g"] },
    { section: "Principal", name: "Costela bovina no bafo", amounts: ["500 g", "1 kg"] },
    { section: "Massa", name: "Talharim ao molho de quatro queijos", amounts: ["500 g", "1 kg"] },
    { section: "Sobremesa", name: "Torta à escolha", amounts: ["1 torta", "1 torta + 1 pudim"] },
  ],
  note: "Torta de morango, limão ou maracujá, com peso médio de 1,1 kg. Salmão e costela pesados prontos.",
  prices: [
    { label: "Para 2 pessoas", price: "299,90" },
    { label: "Para 4 pessoas", price: "579,90" },
  ],
};

// Weight-priced items: prices correspond to ["250 g", "500 g", "1 kg"].
export const natalAssadosBovinos = [
  {
    name: "Costela sem osso assada",
    desc: "Costela bovina sem osso, assada lentamente no bafo até alcançar uma textura macia e suculenta. Temperada à moda da casa.",
    prices: ["37,50", "75,00", "149,90"],
    image: natalCostelaPhoto.slug,
  },
  {
    name: "Cupim assado no bafo",
    desc: "Cupim bovino preparado lentamente, com tempero especial da casa, textura macia e sabor intenso.",
    prices: ["41,50", "82,50", "165,00"],
    image: "cupim-assado-no-bafo-varanda-ype-natal-2026",
  },
  {
    name: "Maminha no bafo",
    desc: "Maminha bovina assada cuidadosamente, dourada por fora e suculenta por dentro. Um corte clássico para compartilhar.",
    prices: ["42,50", "85,00", "169,90"],
    image: "maminha-no-bafo-varanda-ype-natal-2026",
  },
];

export const natalChorizo = {
  name: "Chorizo na brasa",
  price: "89,90",
  unit: "/ peça",
  desc: "Preparado na brasa, com sabor marcante e textura suculenta. Peça com 500 g nominais antes do preparo. Serve aproximadamente 2 pessoas ou até 3 com acompanhamentos.",
  image: "chorizo-na-brasa-varanda-ype-natal-2026",
};

export const natalAvesSuinos = [
  {
    name: "Medalhão de frango",
    desc: "Filé de peito de frango envolvido em bacon, assado até dourar. Macio por dentro e saboroso por fora.",
    prices: ["19,00", "37,50", "75,00"],
    image: "medalhao-de-frango-varanda-ype-natal-2026",
  },
  {
    name: "Panceta suína recheada",
    desc: "Recheada com calabresa e bacon, assada lentamente até ficar dourada e suculenta.",
    prices: ["30,00", "59,50", "119,00"],
    image: "panceta-suina-recheada-varanda-ype-natal-2026",
  },
  {
    name: "Lombo suíno recheado",
    desc: "Recheado com calabresa e bacon, cuidadosamente assado e servido em fatias.",
    prices: ["30,00", "59,50", "119,00"],
    image: "lombo-suino-recheado-varanda-ype-natal-2026",
  },
  {
    name: "Linguiça Cuiabana",
    desc: "Linguiça cuiabana Perdigão, assada até dourar. Não é apimentada: puro pernil, especiarias e queijo coalho.",
    prices: ["30,00", "60,00", "119,90"],
    image: "linguica-cuiabana-varanda-ype-natal-2026",
  },
];

export const natalAvesSuinosPorPeca = [
  {
    name: "Frango assado inteiro",
    price: "89,90",
    unit: "/ peça",
    desc: "Frango padrão grande, com 2,2 kg de peso cru. Temperado à moda da casa e assado até dourar. Acompanha farofa artesanal e batatinhas assadas.",
    image: "frango-assado-inteiro-varanda-ype-natal-2026",
  },
  {
    name: "Linguiça fina chimichurri",
    price: "44,90",
    unit: "/ pacote",
    desc: "Linguiça fina Perdigão, assada até dourar. Embalagem original com 500 g nominais antes do preparo.",
    image: "linguica-fina-chimichurri-varanda-ype-natal-2026",
  },
];

// All guarnições sold in 500 g packages.
export const natalGuarnicoesQuentes = [
  { name: "Arroz à grega", price: "28,90", desc: "Soltinho, com seleta de legumes.", image: "arroz-a-grega-varanda-ype-natal-2026-sem-fundo" },
  { name: "Arroz carreteiro", price: "44,90", desc: "Carne-seca e cheiro-verde, no tempero da casa.", image: "arroz-carreteiro-varanda-ype-natal-2026-sem-fundo" },
  { name: "Arroz biro-biro", price: "34,90", desc: "Arroz com ovo mexido, bacon e batata palha.", image: "arroz-biro-biro-varanda-ype-natal-2026-sem-fundo" },
  { name: "Feijão tropeiro", price: "39,90", desc: "Fradinho, bacon, calabresa, farofa, couve e torresmo.", image: "feijao-tropeiro-varanda-ype-natal-2026-sem-fundo" },
];

export const natalGuarnicoesFrias = [
  { name: "Maionese tradicional", price: "34,90", desc: "Cremosa e delicadamente temperada.", image: "maionese-tradicional-varanda-ype-natal-2026-sem-fundo" },
  { name: "Maionese com frango", price: "43,90", desc: "Farta e saborosa, para servir gelada.", image: "maionese-com-frango-varanda-ype-natal-2026-sem-fundo" },
  { name: "Salpicão de frango", price: "49,90", desc: "Cremoso e temperado com equilíbrio.", image: "salpicao-de-frango-varanda-ype-natal-2026-sem-fundo" },
  { name: "Salada de grão-de-bico", price: "39,90", desc: "Bem temperada, servida fria.", image: "salada-grao-de-bico-varanda-ype-natal-2026-sem-fundo" },
  { name: "Antepasto de berinjela", price: "39,90", desc: "No tempero da casa, para abrir a ceia.", image: "antepasto-de-berinjela-varanda-ype-natal-2026-sem-fundo" },
];

// Massas: 500 g. Risotos: 400 g de risoto + 150 g de carne ou peixe.
export const natalMassasRisotos = [
  { name: "Risoto Milanês com salmão", price: "69,90", unit: "/ porção de 550 g", desc: "Arroz cremoso com temperos da casa, salmão grelhado e alcaparras. Porção com 400 g de risoto e 150 g de salmão.", image: "risoto-milanes-salmao-varanda-ype-natal-2026" },
  { name: "Risoto Funghi com mignon", price: "64,90", unit: "/ porção de 550 g", desc: "Risoto funghi cremoso, acompanha filé-mignon em 3 medalhões sem bacon. Porção com 400 g de risoto e 150 g de mignon. Os champignons decorativos da imagem não acompanham o prato.", image: "risoto-funghi-mignon-original-varanda-ype-natal-2026" },
  { name: "Risoto de costela", price: "59,90", unit: "/ porção de 550 g", desc: "Arroz cremoso com ervas frescas e costela bovina desossada, assada lentamente no bafo. Porção com 400 g de risoto e 150 g de costela.", image: "risoto-de-costela-varanda-ype-natal-2026" },
  { name: "Nhoque Ripiene com mignon", price: "59,90", unit: "/ 500 g", desc: "Recheado com muçarela e orégano, com molho branco e suculentas iscas de filé-mignon. Porção de 500 g.", image: "nhoque-ripiene-mignon-varanda-ype-natal-2026-sem-fundo-v2" },
  { name: "Talharim quatro queijos com mignon", price: "64,90", unit: "/ 500 g", desc: "Talharim em molho de quatro queijos, com filé-mignon grelhado. Porção de 500 g.", image: "talharim-quatro-queijos-mignon-varanda-ype-natal-2026" },
  { name: "Canelone de carne à bolonhesa", price: "49,90", unit: "/ 500 g", desc: "Massa recheada com carne, molho à bolonhesa e queijo gratinado.", image: "canelone-a-bolonhesa-varanda-ype-natal-2026" },
  { name: "Panqueca de carne", price: "29,90", unit: "/ 500 g", desc: "Três panquecas recheadas com carne, molho de tomate e queijo. Porção de 500 g.", image: "panqueca-de-carne-varanda-ype-natal-2026" },
  { name: "Lasanha à bolonhesa", price: "49,90", unit: "/ 500 g", desc: "Camadas de massa, molho à bolonhesa e queijo, gratinadas até dourar.", image: "lasanha-a-bolonhesa-varanda-ype-natal-2026" },
];

export const natalSobremesas = [
  { name: "Torta de morango", price: "69,90", unit: "/ torta inteira", desc: "Para compartilhar, com apresentação delicada e sabor de sobremesa de festa. Peso médio de 1,2 kg por torta.", image: "torta-de-morango-varanda-ype-natal-2026" },
  { name: "Torta de limão", price: "69,90", unit: "/ torta inteira", desc: "Refrescante, com equilíbrio entre doçura e acidez. Uma escolha leve e deliciosa para finalizar a ceia. Peso médio de 1,2 kg por torta.", image: "torta-de-limao-varanda-ype-natal-2026" },
  { name: "Torta de maracujá", price: "69,90", unit: "/ torta inteira", desc: "De sabor tropical, com equilíbrio entre doçura e acidez. Uma sobremesa especial para compartilhar no Natal. Peso médio de 1,2 kg por torta.", image: "torta-de-maracuja-varanda-ype-natal-2026" },
  { name: "Pudim de leite condensado", price: "79,90", unit: "/ pudim inteiro", desc: "Pudim tradicional, com textura cremosa e calda caramelizada. Vendido inteiro, com peso médio de 1,2 kg por peça.", image: "pudim-de-leite-condensado-varanda-ype-natal-2026" },
];

export const natalFaqs = [
  ["Até quando posso encomendar a Ceia de Natal?", "Os pedidos ficam abertos até 21 de dezembro de 2026, segunda-feira. Recomendamos encomendar com antecedência, já que a produção é por reserva."],
  ["Quando faço a retirada?", "A retirada é no dia 24 de dezembro de 2026, quinta-feira, das 11h às 16h, direto no Varanda Ypê."],
  ["Preciso pagar um sinal?", "Sim, para pedidos acima de R$ 100,00 pedimos um sinal de 50% do valor para confirmar a reserva."],
  ["Posso alterar ou cancelar meu pedido?", "Pode, sim. Entre em contato com nossa equipe pelo WhatsApp. As solicitações são tratadas conforme as condições informadas no pedido e a legislação aplicável."],
  ["As massas e risotos também têm prazo até 21 de dezembro?", "Sim, massas e risotos são sob encomenda antecipada, igual ao restante da ceia — combine a data de retirada com nossa equipe no momento do pedido."],
  ["Como faço meu pedido?", "Pelo WhatsApp (19) 3199-1971. Nossa equipe te ajuda a montar a ceia, escolher as guarnições e confirmar o sinal."],
];
