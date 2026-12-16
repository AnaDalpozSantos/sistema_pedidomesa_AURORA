// =========================================================================
// MOTOR DO PAINEL DO CAIXA / COMANDAS + PEDIDO MANUAL DO GARÇOM
// =========================================================================

const formatarMoeda = (valor) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(valor) || 0);

let dadosCardapio = null;
let dadosOperacao = { pedidos: [], mesas: {} };
let mesaSelecionadaModal = null;

const toastEl = document.getElementById('op-toast');
function mostrarToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  setTimeout(() => toastEl.classList.remove('show'), 3200);
}

// ================= 1. MAPA DE MESAS E COMANDAS =================
function renderizarMesasCaixa() {
  const grid = document.getElementById('pos-tables-grid');
  let ocupadas = 0;
  let fechando = 0;
  let totalSalao = 0;

  const cards = [];

  for (let m = 1; m <= SISTEMA_CONFIG.totalMesas; m++) {
    const mesa = StorageService.formatarNumeroMesa(m);
    const pedidosMesa = (dadosOperacao.pedidos || []).filter((p) => p.mesa === mesa);
    const contaSolicitada = Boolean(dadosOperacao.mesas?.[mesa]?.contaSolicitada);
    const totalMesa = pedidosMesa.reduce((acc, p) => acc + Number(p.total), 0);

    if (pedidosMesa.length > 0) {
      ocupadas++;
      totalSalao += totalMesa;
    }
    if (contaSolicitada) {
      fechando++;
    }

    const estadoClasse = contaSolicitada
      ? 'closing'
      : pedidosMesa.length > 0
        ? 'occupied'
        : '';

    const badgeHTML = contaSolicitada
      ? `<span class="table-badge badge-fechando">Conta Solicitada</span>`
      : pedidosMesa.length > 0
        ? `<span class="table-badge badge-ocupada">Ocupada</span>`
        : `<span class="table-badge badge-livre">Livre</span>`;

    cards.push(`
      <button type="button" class="table-tile ${estadoClasse}" data-mesa="${mesa}">
        <div class="table-tile-top">
          <span class="table-number">Mesa ${mesa}</span>
          ${badgeHTML}
        </div>
        <span style="font-size:0.82rem;color:var(--muted);">
          ${pedidosMesa.length === 0 ? 'Sem pedidos abertos' : `${pedidosMesa.length} pedido(s) na comanda`}
        </span>
        <strong class="table-total">${formatarMoeda(totalMesa)}</strong>
      </button>
    `);
  }

  document.getElementById('pos-open-tables').textContent = String(ocupadas);
  document.getElementById('pos-closing-tables').textContent = String(fechando);
  document.getElementById('pos-total-revenue').textContent = formatarMoeda(totalSalao);

  grid.innerHTML = cards.join('');
  grid.querySelectorAll('[data-mesa]').forEach((btn) => {
    btn.addEventListener('click', () => abrirDetalhesMesa(btn.dataset.mesa));
  });
}

// ================= 2. MODAL DE CONFERÊNCIA E LIBERAÇÃO DA MESA =================
const posTableModal = document.getElementById('pos-table-modal');

function abrirDetalhesMesa(mesa) {
  mesaSelecionadaModal = mesa;
  const pedidosMesa = (dadosOperacao.pedidos || []).filter((p) => p.mesa === mesa);
  const contaSolicitada = Boolean(dadosOperacao.mesas?.[mesa]?.contaSolicitada);
  const totalMesa = pedidosMesa.reduce((acc, p) => acc + Number(p.total), 0);

  document.getElementById('pos-modal-title').textContent = `Comanda — Mesa ${mesa}`;
  document.getElementById('pos-modal-status').textContent = contaSolicitada
    ? 'Cliente encerrou a comanda pelo celular e aguarda pagamento'
    : pedidosMesa.length > 0
      ? 'Comanda em andamento'
      : 'Mesa livre no momento';

  document.getElementById('pos-modal-total').textContent = formatarMoeda(totalMesa);

  const container = document.getElementById('pos-modal-orders');
  if (pedidosMesa.length === 0) {
    container.innerHTML = `<p style="color:var(--muted);text-align:center;padding:24px 0;">Nenhum consumo registrado nesta mesa.</p>`;
  } else {
    container.innerHTML = pedidosMesa
      .map((ped) => {
        const hora = new Date(ped.criadoEm).toLocaleTimeString('pt-BR', {
          hour: '2-digit',
          minute: '2-digit'
        });
        return `
          <div class="pos-order-group">
            <div class="pos-order-head">
              <span>Pedido ${ped.codigo} (${ped.origem === 'garcom' ? 'Lançado pelo Garçom' : 'QR Code Mesa'})</span>
              <span>${hora} • ${ped.status.toUpperCase()}</span>
            </div>
            ${ped.itens
              .map(
                (i) => `
                <div class="pos-item-line">
                  <div>
                    <strong>${i.quantidade}x ${i.nome}</strong>
                    ${i.adicionais?.length ? `<div style="font-size:0.78rem;color:var(--muted)">+ ${i.adicionais.map((a) => a.nome).join(', ')}</div>` : ''}
                  </div>
                  <strong>${formatarMoeda(i.subtotal)}</strong>
                </div>
              `
              )
              .join('')}
          </div>
        `;
      })
      .join('');
  }

  document.getElementById('btn-pos-release-table').hidden = pedidosMesa.length === 0 && !contaSolicitada;
  posTableModal.classList.add('open');
}

document.getElementById('pos-modal-close').addEventListener('click', () => {
  posTableModal.classList.remove('open');
  mesaSelecionadaModal = null;
});

document.getElementById('btn-pos-release-table').addEventListener('click', async () => {
  if (!mesaSelecionadaModal) return;
  const mesa = mesaSelecionadaModal;
  await StorageService.liberarMesa(mesa);
  posTableModal.classList.remove('open');
  mesaSelecionadaModal = null;
  mostrarToast(`Pagamento confirmado! Mesa ${mesa} liberada.`);
});

document.getElementById('btn-pos-add-manual').addEventListener('click', () => {
  const mesa = mesaSelecionadaModal;
  posTableModal.classList.remove('open');
  abrirModalPedidoManual(mesa);
});

// ================= 3. LANÇAMENTO MANUAL DE PEDIDO (GARÇOM / BALCÃO) =================
const manualModal = document.getElementById('manual-order-modal');
const manualForm = document.getElementById('manual-order-form');

function preencherFormularioManual() {
  if (!dadosCardapio) return;

  const mesaSel = document.getElementById('manual-mesa');
  const mesasOpt = [];
  for (let m = 1; m <= SISTEMA_CONFIG.totalMesas; m++) {
    const num = StorageService.formatarNumeroMesa(m);
    mesasOpt.push(`<option value="${num}">Mesa ${num}</option>`);
  }
  mesaSel.innerHTML = mesasOpt.join('');

  const itemSel = document.getElementById('manual-item');
  itemSel.innerHTML = dadosCardapio.itens
    .filter((i) => !i.esgotado)
    .map((i) => `<option value="${i.id}">${i.nome} — ${formatarMoeda(i.preco)}</option>`)
    .join('');

  const extrasBox = document.getElementById('manual-extras-list');
  extrasBox.innerHTML = dadosCardapio.adicionais
    .map(
      (ext) => `
      <label class="manual-extra-check">
        <input type="checkbox" value="${ext.id}" data-nome="${ext.nome}" data-preco="${ext.preco}" />
        <span>${ext.nome} (+ ${formatarMoeda(ext.preco)})</span>
      </label>
    `
    )
    .join('');
}

function abrirModalPedidoManual(mesaPreSelecionada = null) {
  manualForm.reset();
  if (mesaPreSelecionada) {
    document.getElementById('manual-mesa').value = mesaPreSelecionada;
  }
  manualModal.classList.add('open');
}

document.getElementById('btn-open-manual').addEventListener('click', () => abrirModalPedidoManual());
document.getElementById('manual-close').addEventListener('click', () => manualModal.classList.remove('open'));
document.getElementById('manual-cancel').addEventListener('click', () => manualModal.classList.remove('open'));

manualForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const mesa = document.getElementById('manual-mesa').value;
  const itemId = document.getElementById('manual-item').value;
  const qtd = Number(document.getElementById('manual-qty').value) || 1;
  const obs = document.getElementById('manual-obs').value.trim();

  const item = dadosCardapio.itens.find((i) => i.id === itemId);
  if (!item) return;

  const extras = Array.from(document.querySelectorAll('#manual-extras-list input:checked')).map(
    (cb) => ({ nome: cb.dataset.nome, preco: Number(cb.dataset.preco) })
  );

  const somaExtras = extras.reduce((acc, x) => acc + x.preco, 0);
  const unitario = item.preco + somaExtras;
  const subtotal = unitario * qtd;

  await StorageService.criarPedido({
    mesa,
    origem: 'garcom',
    total: subtotal,
    itens: [
      {
        idTemp: `man-${Date.now()}`,
        nome: item.nome,
        quantidade: qtd,
        precoUnitario: unitario,
        subtotal,
        adicionais: extras,
        observacao: obs
      }
    ]
  });

  manualModal.classList.remove('open');
  mostrarToast(`Pedido lançado para a Mesa ${mesa} e enviado à cozinha!`);
});

// ================= 4. INICIALIZAÇÃO =================
StorageService.observarCardapio((menu) => {
  dadosCardapio = menu;
  document.getElementById('pos-store-name').textContent = `Caixa — ${menu.loja.nome}`;
  preencherFormularioManual();
});

StorageService.observarOperacao((ops) => {
  dadosOperacao = ops;
  renderizarMesasCaixa();
  if (mesaSelecionadaModal) {
    abrirDetalhesMesa(mesaSelecionadaModal);
  }
});