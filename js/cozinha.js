// =========================================================================
// MOTOR DO PAINEL DA COZINHA (KDS EM TEMPO REAL)
// =========================================================================

let dadosOperacao = { pedidos: [], mesas: {} };
let filtroAtual = 'ativos';
let somAtivo = true;
let totalRecebidosAnterior = null;

const toastEl = document.getElementById('op-toast');
function mostrarToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  setTimeout(() => toastEl.classList.remove('show'), 3000);
}

// Alerta sonoro suave via Web Audio API quando chega pedido novo
function tocarAlertaNovoPedido() {
  if (!somAtivo) return;
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.setValueAtTime(1100, ctx.currentTime + 0.14);
    gain.gain.setValueAtTime(0.15, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.45);
  } catch {
    // Ignora caso o navegador bloqueie áudio antes de interação
  }
}

// Relógio em tempo real no topo
function atualizarRelogio() {
  document.getElementById('kds-clock').textContent = new Date().toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  });
}
setInterval(atualizarRelogio, 1000);
atualizarRelogio();

document.getElementById('btn-toggle-sound').addEventListener('click', () => {
  somAtivo = !somAtivo;
  document.getElementById('sound-status-text').textContent = somAtivo ? 'Som Ativo' : 'Som Mudo';
  if (somAtivo) tocarAlertaNovoPedido();
});

document.querySelectorAll('.kds-tab').forEach((tab) => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.kds-tab').forEach((t) => t.classList.remove('active'));
    tab.classList.add('active');
    filtroAtual = tab.dataset.filter;
    renderizarFilaCozinha();
  });
});

function renderizarFilaCozinha() {
  const todos = dadosOperacao.pedidos || [];
  const recebidos = todos.filter((p) => p.status === 'recebido');
  const preparo = todos.filter((p) => p.status === 'preparo');
  const entregues = todos.filter((p) => p.status === 'entregue');
  const ativos = [...recebidos, ...preparo];

  document.getElementById('count-ativos').textContent = String(ativos.length);
  document.getElementById('count-recebido').textContent = String(recebidos.length);
  document.getElementById('count-preparo').textContent = String(preparo.length);
  document.getElementById('count-entregue').textContent = String(entregues.length);

  let lista = ativos;
  if (filtroAtual === 'recebido') lista = recebidos;
  if (filtroAtual === 'preparo') lista = preparo;
  if (filtroAtual === 'entregue') lista = entregues.slice().reverse();

  const grid = document.getElementById('kds-orders-grid');
  const empty = document.getElementById('kds-empty');

  if (lista.length === 0) {
    grid.innerHTML = '';
    empty.hidden = false;
    return;
  }

  empty.hidden = true;
  grid.innerHTML = lista
    .map((ped) => {
      const hora = new Date(ped.criadoEm).toLocaleTimeString('pt-BR', {
        hour: '2-digit',
        minute: '2-digit'
      });

      const botaoEtapa =
        ped.status === 'recebido'
          ? `<button type="button" class="btn-kds-action btn-to-preparo" data-next="preparo" data-id="${ped.id}">Iniciar Preparo &rarr;</button>`
          : ped.status === 'preparo'
            ? `<button type="button" class="btn-kds-action btn-to-entregue" data-next="entregue" data-id="${ped.id}">Marcar Pronto / Entregue &check;</button>`
            : `<span class="kds-done-label">&check; Entregue na mesa</span>`;

      return `
        <article class="kds-card st-${ped.status}">
          <div class="kds-card-head">
            <span class="kds-mesa-badge">MESA ${ped.mesa}</span>
            <span class="kds-time">${ped.codigo} • ${hora}</span>
          </div>

          <div class="kds-card-body">
            ${ped.itens
              .map(
                (i) => `
                <div class="kds-item">
                  <div class="kds-item-title">${i.quantidade}x ${i.nome}</div>
                  ${
                    i.adicionais?.length
                      ? `<div class="kds-extras">+ ${i.adicionais.map((a) => a.nome).join(', ')}</div>`
                      : ''
                  }
                  ${i.observacao ? `<div class="kds-obs">OBS: ${i.observacao}</div>` : ''}
                </div>
              `
              )
              .join('')}
          </div>

          <div class="kds-card-footer">
            ${botaoEtapa}
          </div>
        </article>
      `;
    })
    .join('');

  grid.querySelectorAll('[data-next]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await StorageService.atualizarStatusPedido(btn.dataset.id, btn.dataset.next);
      mostrarToast('Status atualizado para o cliente!');
    });
  });
}

StorageService.observarCardapio((menu) => {
  document.getElementById('kds-store-name').textContent = `Cozinha — ${menu.loja.nome}`;
});

StorageService.observarOperacao((ops) => {
  const qtdRecebidos = (ops.pedidos || []).filter((p) => p.status === 'recebido').length;
  if (totalRecebidosAnterior !== null && qtdRecebidos > totalRecebidosAnterior) {
    tocarAlertaNovoPedido();
    mostrarToast('Novo pedido recebido na fila!');
  }
  totalRecebidosAnterior = qtdRecebidos;
  dadosOperacao = ops;
  renderizarFilaCozinha();
});