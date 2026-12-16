// =========================================================================
// MOTOR DA TELA DO CLIENTE NA MESA (QR CODE + CARRINHO + COMANDA AO VIVO)
// =========================================================================

const formatarMoeda = (valor) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(valor) || 0);

const normalizarTexto = (t) =>
  String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const classeBadge = (label) => {
  const mapa = {
    'Mais Pedido': 'badge-mais-pedido',
    'Promoção': 'badge-promocao',
    'Novidade': 'badge-novidade',
    'Artesanal': 'badge-artesanal',
    'Vegetariano': 'badge-vegetariano',
    'Picante': 'badge-picante'
  };
  return mapa[label] || 'badge-artesanal';
};

// ================= 1. IDENTIFICAÇÃO DA MESA PELO QR CODE =================
const params = new URLSearchParams(window.location.search);
const mesaDaUrl = params.get('mesa');
let mesaAtual = StorageService.formatarNumeroMesa(mesaDaUrl || '01');

// Se abriu sem ?mesa= (ex.: clicando na demo do portfólio), libera o botão de troca rápida
if (!mesaDaUrl) {
  document.getElementById('btn-trocar-mesa').hidden = false;
}

function atualizarLabelsMesa() {
  const textoMesa = `Mesa ${mesaAtual}`;
  document.getElementById('mesa-label').textContent = textoMesa;
  document.getElementById('closed-banner-mesa').textContent = textoMesa;
  document.getElementById('cart-mesa-title').textContent = `${textoMesa} • Envio direto para a cozinha`;
  document.getElementById('comanda-mesa-title').textContent = `${textoMesa} • Acompanhamento ao vivo`;
}
atualizarLabelsMesa();

// ================= 2. ESTADO DA APLICAÇÃO =================
let dadosCardapio = null;
let dadosOperacao = { pedidos: [], mesas: {} };
let carrinho = [];
let itemModalAtual = null;
let qtdModalAtual = 1;

const toastEl = document.getElementById('client-toast');
let toastTimer = null;
function mostrarToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 3000);
}

function mesaEstaEncerrada() {
  return Boolean(dadosOperacao.mesas?.[mesaAtual]?.contaSolicitada);
}

// ================= 3. RENDERIZAÇÃO DO CARDÁPIO =================
const categoryTabsEl = document.getElementById('category-tabs');
const menuContainerEl = document.getElementById('menu-container');
const searchInput = document.getElementById('search-input');
const clearSearchBtn = document.getElementById('clear-search');
const emptyStateEl = document.getElementById('empty-state');

function renderizarAbas() {
  categoryTabsEl.innerHTML = dadosCardapio.categorias
    .map(
      (cat, idx) =>
        `<button type="button" class="cat-tab ${idx === 0 ? 'active' : ''}" data-target="${cat.id}">${cat.nome}</button>`
    )
    .join('');

  categoryTabsEl.querySelectorAll('.cat-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (searchInput.value.trim()) {
        searchInput.value = '';
        clearSearchBtn.hidden = true;
        renderizarCardapio('');
      }
      categoryTabsEl.querySelectorAll('.cat-tab').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById(`cat-${btn.dataset.target}`)?.scrollIntoView({ behavior: 'smooth' });
    });
  });
}

function renderizarCardapio(termo = '') {
  if (!dadosCardapio) return;
  const termoNorm = normalizarTexto(termo.trim());
  let total = 0;

  menuContainerEl.innerHTML = dadosCardapio.categorias
    .map((cat) => {
      const itens = dadosCardapio.itens.filter((item) => {
        if (item.categoriaId !== cat.id) return false;
        if (!termoNorm) return true;
        return normalizarTexto(
          [item.nome, item.descricaoCurta, ...(item.ingredientes || [])].join(' ')
        ).includes(termoNorm);
      });

      if (itens.length === 0) return '';
      total += itens.length;

      return `
        <section class="category-section" id="cat-${cat.id}">
          <div class="category-header">
            <h2>${cat.nome}</h2>
            <p>${cat.descricao || ''}</p>
          </div>
          <div class="items-grid">
            ${itens
              .map((item) => {
                const badges = item.esgotado
                  ? `<span class="badge badge-esgotado">Esgotado</span>`
                  : (item.badges || [])
                      .map((b) => `<span class="badge ${classeBadge(b)}">${b}</span>`)
                      .join('');

                return `
                  <button
                    type="button"
                    class="item-card ${item.esgotado ? 'sold-out' : ''}"
                    data-item-id="${item.id}"
                    ${item.esgotado ? 'disabled' : ''}
                  >
                    <div class="item-info">
                      ${badges ? `<div class="badges-row">${badges}</div>` : ''}
                      <h3 class="item-title">${item.nome}</h3>
                      <p class="item-desc">${item.descricaoCurta}</p>
                      <div class="item-bottom">
                        <span class="item-price">${formatarMoeda(item.preco)}</span>
                        <span class="item-add-chip">${item.esgotado ? 'Indisponível' : '+ Pedir'}</span>
                      </div>
                    </div>
                    <div class="item-thumb">
                      ${item.imagem ? `<img src="${item.imagem}" alt="${item.nome}" loading="lazy" />` : ''}
                    </div>
                  </button>
                `;
              })
              .join('')}
          </div>
        </section>
      `;
    })
    .join('');

  emptyStateEl.hidden = total > 0;
  document.getElementById('empty-term').textContent = termo.trim();

  menuContainerEl.querySelectorAll('.item-card:not(.sold-out)').forEach((card) => {
    card.addEventListener('click', () => abrirModalItem(card.dataset.itemId));
  });
}

searchInput.addEventListener('input', (e) => {
  clearSearchBtn.hidden = !e.target.value.trim();
  renderizarCardapio(e.target.value);
});

clearSearchBtn.addEventListener('click', () => {
  searchInput.value = '';
  clearSearchBtn.hidden = true;
  renderizarCardapio('');
});
document.getElementById('btn-reset-search').addEventListener('click', () => clearSearchBtn.click());

// ================= 4. MODAL DE PERSONALIZAÇÃO DO ITEM =================
const itemModal = document.getElementById('item-modal');
const modalExtras = document.getElementById('modal-extras');
const modalObs = document.getElementById('modal-obs');

function calcularTotalModal() {
  if (!itemModalAtual) return 0;
  let somaExtras = 0;
  modalExtras.querySelectorAll('input:checked').forEach((cb) => {
    somaExtras += Number(cb.dataset.preco);
  });
  const total = (itemModalAtual.preco + somaExtras) * qtdModalAtual;
  document.getElementById('modal-total-price').textContent = formatarMoeda(total);
  return total;
}

function abrirModalItem(itemId) {
  if (mesaEstaEncerrada()) {
    mostrarToast('Esta comanda já foi encerrada. Procure o caixa para pagamento.');
    return;
  }

  const item = dadosCardapio.itens.find((i) => i.id === itemId);
  if (!item || item.esgotado) return;

  itemModalAtual = item;
  qtdModalAtual = 1;
  document.getElementById('item-qty').textContent = '1';
  modalObs.value = '';

  const img = document.getElementById('modal-img');
  img.src = item.imagem || '';
  img.style.display = item.imagem ? 'block' : 'none';

  document.getElementById('modal-badges').innerHTML = (item.badges || [])
    .map((b) => `<span class="badge ${classeBadge(b)}">${b}</span>`)
    .join('');

  document.getElementById('modal-title').textContent = item.nome;
  document.getElementById('modal-base-price').textContent = formatarMoeda(item.preco);
  document.getElementById('modal-desc').textContent = item.descricaoCurta;
  document.getElementById('modal-ingredients').innerHTML = (item.ingredientes || [])
    .map((ing) => `<li>• ${ing}</li>`)
    .join('');

  const extrasSec = document.getElementById('modal-extras-section');
  if (item.permiteAdicionais && dadosCardapio.adicionais.length > 0) {
    extrasSec.hidden = false;
    modalExtras.innerHTML = dadosCardapio.adicionais
      .map(
        (ext) => `
        <label class="extra-option">
          <span class="extra-left">
            <input type="checkbox" value="${ext.id}" data-nome="${ext.nome}" data-preco="${ext.preco}" />
            <span>${ext.nome}</span>
          </span>
          <strong>${ext.preco > 0 ? `+ ${formatarMoeda(ext.preco)}` : 'Grátis'}</strong>
        </label>
      `
      )
      .join('');

    modalExtras.querySelectorAll('input').forEach((cb) =>
      cb.addEventListener('change', calcularTotalModal)
    );
  } else {
    extrasSec.hidden = true;
    modalExtras.innerHTML = '';
  }

  calcularTotalModal();
  abrirOverlay(itemModal);
}

document.getElementById('qty-minus').addEventListener('click', () => {
  if (qtdModalAtual > 1) {
    qtdModalAtual--;
    document.getElementById('item-qty').textContent = String(qtdModalAtual);
    calcularTotalModal();
  }
});

document.getElementById('qty-plus').addEventListener('click', () => {
  qtdModalAtual++;
  document.getElementById('item-qty').textContent = String(qtdModalAtual);
  calcularTotalModal();
});

document.getElementById('btn-add-cart').addEventListener('click', () => {
  if (!itemModalAtual) return;

  const adicionaisSelecionados = Array.from(modalExtras.querySelectorAll('input:checked')).map(
    (cb) => ({
      nome: cb.dataset.nome,
      preco: Number(cb.dataset.preco)
    })
  );

  const somaExtras = adicionaisSelecionados.reduce((acc, e) => acc + e.preco, 0);
  const precoUnitario = itemModalAtual.preco + somaExtras;

  carrinho.push({
    idTemp: `c-${Date.now()}-${Math.random()}`,
    nome: itemModalAtual.nome,
    quantidade: qtdModalAtual,
    precoUnitario,
    subtotal: precoUnitario * qtdModalAtual,
    adicionais: adicionaisSelecionados,
    observacao: modalObs.value.trim()
  });

  atualizarBarraCarrinho();
  fecharOverlay(itemModal);
  mostrarToast(`${qtdModalAtual}x ${itemModalAtual.nome} adicionado ao carrinho!`);
});

// ================= 5. CARRINHO E ENVIO DIRETO PARA A COZINHA =================
const cartModal = document.getElementById('cart-modal');
const floatingCart = document.getElementById('floating-cart');

function atualizarBarraCarrinho() {
  const totalQtd = carrinho.reduce((acc, i) => acc + i.quantidade, 0);
  const totalValor = carrinho.reduce((acc, i) => acc + i.subtotal, 0);

  floatingCart.hidden = totalQtd === 0;
  document.getElementById('cart-count').textContent = String(totalQtd);
  document.getElementById('cart-total').textContent = formatarMoeda(totalValor);
}

function renderizarCarrinhoModal() {
  const listaEl = document.getElementById('cart-items-list');
  const emptyEl = document.getElementById('cart-empty-msg');
  const footerEl = document.getElementById('cart-footer');

  if (carrinho.length === 0) {
    listaEl.innerHTML = '';
    emptyEl.hidden = false;
    footerEl.hidden = true;
    return;
  }

  emptyEl.hidden = true;
  footerEl.hidden = false;

  const totalValor = carrinho.reduce((acc, i) => acc + i.subtotal, 0);
  document.getElementById('cart-final-total').textContent = formatarMoeda(totalValor);

  listaEl.innerHTML = carrinho
    .map(
      (item, idx) => `
      <div class="cart-row">
        <div>
          <h4>${item.quantidade}x ${item.nome}</h4>
          ${
            item.adicionais.length > 0
              ? `<p class="cart-row-sub">+ ${item.adicionais.map((a) => a.nome).join(', ')}</p>`
              : ''
          }
          ${item.observacao ? `<span class="cart-row-obs">Obs: ${item.observacao}</span>` : ''}
          <p style="font-weight:700;margin-top:6px;color:var(--brand-primary);">
            ${formatarMoeda(item.subtotal)}
          </p>
        </div>
        <button type="button" class="btn-remove-cart" data-remove-idx="${idx}">Remover</button>
      </div>
    `
    )
    .join('');

  listaEl.querySelectorAll('[data-remove-idx]').forEach((btn) => {
    btn.addEventListener('click', () => {
      carrinho.splice(Number(btn.dataset.removeIdx), 1);
      atualizarBarraCarrinho();
      renderizarCarrinhoModal();
    });
  });
}

document.getElementById('btn-open-cart').addEventListener('click', () => {
  renderizarCarrinhoModal();
  abrirOverlay(cartModal);
});

document.getElementById('btn-send-order').addEventListener('click', async () => {
  if (carrinho.length === 0) return;

  const total = carrinho.reduce((acc, i) => acc + i.subtotal, 0);
  await StorageService.criarPedido({
    mesa: mesaAtual,
    itens: [...carrinho],
    total,
    origem: 'cliente'
  });

  carrinho = [];
  atualizarBarraCarrinho();
  fecharOverlay(cartModal);
  mostrarToast('Pedido enviado para a cozinha! Acompanhe em Minha Comanda.');
  renderizarComandaModal();
  abrirOverlay(comandaModal);
});

// ================= 6. COMANDA DA MESA E STATUS EM TEMPO REAL =================
const comandaModal = document.getElementById('comanda-modal');

const labelsStatus = {
  recebido: { texto: 'Recebido na cozinha', classe: 'status-recebido' },
  preparo: { texto: 'Em preparo', classe: 'status-preparo' },
  entregue: { texto: 'Pronto / Entregue', classe: 'status-entregue' }
};

function obterPedidosDaMesa() {
  return (dadosOperacao.pedidos || []).filter((p) => p.mesa === mesaAtual);
}

function renderizarComandaModal() {
  const pedidos = obterPedidosDaMesa();
  const encerrada = mesaEstaEncerrada();

  document.getElementById('closed-tab-banner').hidden = !encerrada;
  document.getElementById('comanda-closed-alert').hidden = !encerrada;

  const totalItensMesa = pedidos.reduce(
    (acc, p) => acc + p.itens.reduce((s, i) => s + i.quantidade, 0),
    0
  );
  document.getElementById('comanda-badge-count').textContent = String(totalItensMesa);

  const listaEl = document.getElementById('comanda-orders-list');
  const emptyEl = document.getElementById('comanda-empty-msg');
  const footerEl = document.getElementById('comanda-footer');

  if (pedidos.length === 0) {
    listaEl.innerHTML = '';
    emptyEl.hidden = false;
    footerEl.hidden = true;
    return;
  }

  emptyEl.hidden = true;
  footerEl.hidden = false;

  const totalGeral = pedidos.reduce((acc, p) => acc + Number(p.total), 0);
  document.getElementById('comanda-grand-total').textContent = formatarMoeda(totalGeral);

  const btnCloseTab = document.getElementById('btn-close-tab');
  btnCloseTab.hidden = encerrada;

  listaEl.innerHTML = pedidos
    .slice()
    .reverse()
    .map((ped) => {
      const st = labelsStatus[ped.status] || labelsStatus.recebido;
      const hora = new Date(ped.criadoEm).toLocaleTimeString('pt-BR', {
        hour: '2-digit',
        minute: '2-digit'
      });

      return `
        <div class="order-status-card">
          <div class="order-status-top">
            <strong>Pedido ${ped.codigo} • ${hora}</strong>
            <span class="status-pill ${st.classe}">${st.texto}</span>
          </div>
          <ul class="order-mini-items">
            ${ped.itens
              .map(
                (i) => `
                <li>
                  <strong>${i.quantidade}x ${i.nome}</strong> — ${formatarMoeda(i.subtotal)}
                  ${i.adicionais?.length ? `<br><small style="color:var(--text-muted)">+ ${i.adicionais.map((a) => a.nome).join(', ')}</small>` : ''}
                  ${i.observacao ? `<br><small style="color:#b45309">Obs: ${i.observacao}</small>` : ''}
                </li>
              `
              )
              .join('')}
          </ul>
        </div>
      `;
    })
    .join('');
}

document.getElementById('btn-abrir-comanda').addEventListener('click', () => {
  renderizarComandaModal();
  abrirOverlay(comandaModal);
});

document.getElementById('btn-close-tab').addEventListener('click', async () => {
  await StorageService.solicitarFechamentoMesa(mesaAtual);
  mostrarToast('Comanda encerrada! Dirija-se ao caixa para pagar.');
});

// ================= 7. SELETOR DE MESA (MODO DEMO) =================
const mesaModal = document.getElementById('mesa-modal');
document.getElementById('btn-trocar-mesa').addEventListener('click', () => {
  const grid = document.getElementById('mesa-grid');
  const botoes = [];
  for (let m = 1; m <= SISTEMA_CONFIG.totalMesas; m++) {
    const num = StorageService.formatarNumeroMesa(m);
    botoes.push(
      `<button type="button" class="mesa-select-btn ${num === mesaAtual ? 'active' : ''}" data-select-mesa="${num}">Mesa ${num}</button>`
    );
  }
  grid.innerHTML = botoes.join('');
  grid.querySelectorAll('[data-select-mesa]').forEach((btn) => {
    btn.addEventListener('click', () => {
      mesaAtual = btn.dataset.selectMesa;
      carrinho = [];
      atualizarBarraCarrinho();
      atualizarLabelsMesa();
      renderizarComandaModal();
      fecharOverlay(mesaModal);
      mostrarToast(`Agora você está simulando a Mesa ${mesaAtual}`);
    });
  });
  abrirOverlay(mesaModal);
});

// ================= 8. CONTROLE DOS OVERLAYS =================
function abrirOverlay(el) {
  el.classList.add('open');
  el.setAttribute('aria-hidden', 'false');
  document.body.classList.add('modal-open');
}

function fecharOverlay(el) {
  el.classList.remove('open');
  el.setAttribute('aria-hidden', 'true');
  document.body.classList.remove('modal-open');
}

document.getElementById('modal-close').addEventListener('click', () => fecharOverlay(itemModal));
document.getElementById('cart-close').addEventListener('click', () => fecharOverlay(cartModal));
document.getElementById('comanda-close').addEventListener('click', () => fecharOverlay(comandaModal));
document.getElementById('mesa-close').addEventListener('click', () => fecharOverlay(mesaModal));

// ================= 9. INICIALIZAÇÃO EM TEMPO REAL =================
StorageService.observarCardapio((dados) => {
  dadosCardapio = dados;
  document.getElementById('store-name').textContent = dados.loja.nome;
  document.getElementById('store-tagline').textContent = dados.loja.tagline;
  document.getElementById('brand-logo').textContent =
    dados.loja.siglaLogo || dados.loja.nome.slice(0, 2).toUpperCase();
  renderizarAbas();
  renderizarCardapio(searchInput.value);
});

StorageService.observarOperacao((ops) => {
  dadosOperacao = ops;
  renderizarComandaModal();
});