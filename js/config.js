// =========================================================================
// CONFIGURAÇÃO CENTRAL — SISTEMA DE PEDIDO NA MESA VIA QR CODE (AURORA)
// =========================================================================

const SISTEMA_CONFIG = {
  // 'demo' = funciona sem servidor (localStorage sincronizado entre abas)
  // 'firebase' = produção em tempo real na nuvem (Cloudflare Pages + Firebase)
  modo: 'demo',

  // Identificador único do estabelecimento
  lojaId: 'brasa-urbana-mesa-v1',

  // Quantidade de mesas numeradas do salão (01 até totalMesas)
  totalMesas: 12,

  // Credenciais de demonstração do Painel Administrativo
  demoLogin: {
    email: 'admin@brasaurbana.com',
    senha: '123456'
  },

  // Preencher apenas quando modo === 'firebase'
  firebase: {
    apiKey: '',
    authDomain: '',
    projectId: '',
    storageBucket: '',
    messagingSenderId: '',
    appId: ''
  }
};

// =========================================================================
// DADOS INICIAIS DO CARDÁPIO (SEED)
// =========================================================================
const DADOS_INICIAIS = {
  loja: {
    nome: 'Brasa Urbana',
    tagline: 'Hamburgueria Artesanal na Brasa',
    siglaLogo: 'BU',
    enderecoTexto: 'Av. Central, 480 — Centro',
    horarioResumo: 'Ter a Dom • 18h às 23h30'
  },

  categorias: [
    { id: 'burgers', nome: 'Burgers Artesanais', descricao: 'Blend bovino 160g grelhado na brasa no pão brioche.' },
    { id: 'combos', nome: 'Combos', descricao: 'Burger + fritas individuais + refrigerante lata.' },
    { id: 'porcoes', nome: 'Porções', descricao: 'Para dividir na mesa enquanto o burger sai da brasa.' },
    { id: 'bebidas', nome: 'Bebidas', descricao: 'Sodas artesanais, sucos e refrigerantes gelados.' },
    { id: 'sobremesas', nome: 'Sobremesas', descricao: 'Para fechar a refeição.' }
  ],

  adicionais: [
    { id: 'ext-bacon', nome: 'Bacon crocante (4 fatias)', preco: 6.00 },
    { id: 'ext-cheddar', nome: 'Cheddar cremoso extra', preco: 5.00 },
    { id: 'ext-carne', nome: 'Hambúrguer artesanal 160g extra', preco: 12.00 },
    { id: 'ext-cebola', nome: 'Cebola caramelizada no shoyu', preco: 4.50 },
    { id: 'ext-maionese', nome: 'Potinho de maionese defumada', preco: 3.50 },
    { id: 'ext-jalapeno', nome: 'Pimenta jalapeño', preco: 3.00 }
  ],

  itens: [
    {
      id: 'item-1',
      categoriaId: 'burgers',
      nome: 'Brasa Clássico',
      preco: 32.90,
      descricaoCurta: 'Blend 160g na brasa, queijo prato derretido, alface americana, tomate e maionese defumada.',
      ingredientes: ['Pão brioche selado', 'Blend bovino 160g', 'Queijo prato duplo', 'Alface, tomate e maionese defumada'],
      imagem: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=640&q=80',
      badges: ['Mais Pedido', 'Artesanal'],
      esgotado: false,
      permiteAdicionais: true
    },
    {
      id: 'item-2',
      categoriaId: 'burgers',
      nome: 'Duplo Cheddar & Bacon',
      preco: 39.90,
      descricaoCurta: 'Dois smash burgers 100g, cheddar inglês cremoso, bacon crocante e cebola caramelizada.',
      ingredientes: ['Pão brioche', '2x Smash burger 100g', 'Cheddar inglês cremoso', 'Bacon defumado e cebola caramelizada'],
      imagem: 'https://images.unsplash.com/photo-1553979459-d2229ba7433b?auto=format&fit=crop&w=640&q=80',
      badges: ['Mais Pedido', 'Promoção'],
      esgotado: false,
      permiteAdicionais: true
    },
    {
      id: 'item-3',
      categoriaId: 'burgers',
      nome: 'Diablo Jalapeño',
      preco: 36.50,
      descricaoCurta: 'Blend 160g, mussarela empanada, pimenta jalapeño, bacon e geleia artesanal de pimenta.',
      ingredientes: ['Pão australiano', 'Blend 160g', 'Mussarela empanada', 'Jalapeño, bacon e geleia de pimenta'],
      imagem: 'https://images.unsplash.com/photo-1594212699903-ec8a3eca50f5?auto=format&fit=crop&w=640&q=80',
      badges: ['Picante', 'Novidade'],
      esgotado: false,
      permiteAdicionais: true
    },
    {
      id: 'item-4',
      categoriaId: 'burgers',
      nome: 'Costela 12 Horas',
      preco: 42.90,
      descricaoCurta: 'Costela bovina defumada lentamente, queijo coalho grelhado e barbecue rústico.',
      ingredientes: ['Pão brioche', 'Costela bovina 12h', 'Queijo coalho grelhado', 'Cebola roxa e barbecue'],
      imagem: 'https://images.unsplash.com/photo-1550547660-d9450f859349?auto=format&fit=crop&w=640&q=80',
      badges: ['Artesanal'],
      esgotado: true,
      permiteAdicionais: true
    },
    {
      id: 'item-5',
      categoriaId: 'combos',
      nome: 'Combo Brasa Clássico',
      preco: 45.90,
      descricaoCurta: '1 Brasa Clássico + Batata frita individual (150g) + Refrigerante lata 350ml.',
      ingredientes: ['Brasa Clássico completo', 'Batata frita 150g', 'Refrigerante lata 350ml'],
      imagem: 'https://images.unsplash.com/photo-1610440042657-612c34d95e9f?auto=format&fit=crop&w=640&q=80',
      badges: ['Mais Pedido', 'Promoção'],
      esgotado: false,
      permiteAdicionais: true
    },
    {
      id: 'item-6',
      categoriaId: 'porcoes',
      nome: 'Batata Rústica com Alecrim',
      preco: 24.90,
      descricaoCurta: '400g de batatas com casca temperadas com páprica defumada e alecrim. Acompanha maionese.',
      ingredientes: ['400g de batatas rústicas', 'Páprica defumada e alecrim', 'Maionese da casa'],
      imagem: 'https://images.unsplash.com/photo-1630384060421-cb20d0e0649d?auto=format&fit=crop&w=640&q=80',
      badges: ['Vegetariano'],
      esgotado: false,
      permiteAdicionais: true
    },
    {
      id: 'item-7',
      categoriaId: 'bebidas',
      nome: 'Soda Italiana de Frutas Vermelhas',
      preco: 13.90,
      descricaoCurta: 'Água com gás, xarope artesanal de morango e amora, gelo e hortelã (400ml).',
      ingredientes: ['Água com gás', 'Xarope artesanal de frutas vermelhas', 'Gelo e hortelã'],
      imagem: 'https://images.unsplash.com/photo-1513558161293-cdaf765ed2fd?auto=format&fit=crop&w=640&q=80',
      badges: ['Novidade'],
      esgotado: false,
      permiteAdicionais: false
    },
    {
      id: 'item-8',
      categoriaId: 'bebidas',
      nome: 'Refrigerante Lata 350ml',
      preco: 7.50,
      descricaoCurta: 'Coca-Cola, Coca Zero, Guaraná Antarctica ou Sprite (informe o sabor nas observações).',
      ingredientes: ['Lata 350ml bem gelada'],
      imagem: 'https://images.unsplash.com/photo-1622483767028-3f66f32aef97?auto=format&fit=crop&w=640&q=80',
      badges: [],
      esgotado: false,
      permiteAdicionais: false
    },
    {
      id: 'item-9',
      categoriaId: 'sobremesas',
      nome: 'Brownie Quente com Sorvete',
      preco: 21.90,
      descricaoCurta: 'Brownie artesanal meio amargo com bola de sorvete de creme e calda quente.',
      ingredientes: ['Brownie 50% cacau', '1 bola de sorvete de creme', 'Calda quente de chocolate'],
      imagem: 'https://images.unsplash.com/photo-1564355808539-22fda35bed7e?auto=format&fit=crop&w=640&q=80',
      badges: ['Artesanal'],
      esgotado: false,
      permiteAdicionais: false
    }
  ]
};