// =========================================================================
// MOTOR DO PAINEL ADMINISTRATIVO + GERADOR DE LINKS DAS MESAS
// =========================================================================

const formatarMoeda = (valor) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(valor) || 0);

let dadosLoja = null;

const toastEl = document.getElementById('admin-toast');
function mostrarToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  setTimeout(() => toastEl.classList.remove('show'), 3000);
}

// ================= COMPRESSOR DE FOTO =================
function comprimirImagemParaWebP(arquivo, larguraMax = 640, qualidade = 0.76) {
  return new Promise((resolve, reject) => {
    const leitor = new FileReader();
    leitor.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const escala = Math.min(1, larguraMax / img.width);
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * escala);
        canvas.height = Math.round(img.height * escala);
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        let dataUrl = canvas.toDataURL('image/webp', qualidade);
        if (!dataUrl.startsWith('data:image/webp')) {
          dataUrl = canvas.toDataURL('image/jpeg', qualidade);
        }
        resolve(dataUrl);
      };
      img.onerror = () => reject(new Error('Falha ao processar foto.'));
      img.src = ev.target.result;
    };
    leitor.readAsDataURL(arquivo);
  });
}

// ================= AUTENTICAÇÃO =================
const authScreen = document.getElementById('auth-screen');
const adminApp = document.getElementById('admin-app');
const loginForm = document.getElementById('login-form');
const recoveryForm = document.getElementById('recovery-form');
const authMessage = document.getElementById('auth-message');

if (SISTEMA_CONFIG.modo === 'demo') {
  document.getElementById('demo-credentials-box').hidden = false;
  document.getElementById('demo-email-hint').textContent = SISTEMA_CONFIG.demoLogin.email;
  document.getElementById('demo-pass-hint').textContent = SISTEMA_CONFIG.demoLogin.senha;
  document.getElementById('btn-reset-demo').hidden = false;

  document.getElementById('btn-fill-demo').addEventListener('click', () => {
    document.getElementById('login-email').value = SISTEMA_CONFIG.demoLogin.email;
    document.getElementById('login-password').value = SISTEMA_CONFIG.demoLogin.senha;
  });
}

document.getElementById('btn-open-recovery').addEventListener('click', () => {
  loginForm.hidden = true;
  recoveryForm.hidden = false;
  authMessage.textContent = '';
});

document.getElementById('btn-back-login').addEventListener('click', () => {
  recoveryForm.hidden = true;
  loginForm.hidden = false;
  authMessage.textContent = '';
});

loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  authMessage.textContent = '';
  try {
    await StorageService.entrar(
      document.getElementById('login-email').value,
      document.getElementById('login-password').value
    );
  } catch (err) {
    authMessage.textContent = err.message;
  }
});

recoveryForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const msg = await StorageService.recuperarSenha(document.getElementById('recovery-email').value);
    authMessage.style.color = '#16a34a';
    authMessage.textContent = msg;
  } catch (err) {
    authMessage.textContent = err.message;
  }
});

document.getElementById('btn-logout').addEventListener('click', () => StorageService.sair());

// ================= ABAS =================
document.querySelectorAll('.admin-tab').forEach((tab) => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.admin-tab').forEach((t) => t.classList.remove('active'));
    document.querySelectorAll('.tab-panel').forEach((p) => (p.hidden = true));
    tab.classList.add('active');
    document.getElementById(`panel-${tab.dataset.tab}`).hidden = false;
  });
});

// ================= ITENS =================
function renderizarItens() {
  document.getElementById('count-itens').textContent = String(dadosLoja.itens.length);
  document.getElementById('item-categoria').innerHTML = dadosLoja.categorias
    .map((c) => `<option value="${c.id}">${c.nome}</option>`)
    .join('');

  const list = document.getElementById('admin-items-list');
  list.innerHTML = dadosLoja.itens
    .map(
      (item) => `
      <div class="admin-item-row">
        <div>
          <strong>${item.nome}</strong> — <span style="color:var(--primary);font-weight:700;">${formatarMoeda(item.preco)}</span>
          <p style="font-size:0.82rem;color:var(--muted);">${item.descricaoCurta}</p>
        </div>
        <div style="display:flex;gap:8px;align-items:center;">
          <button type="button" class="stock-toggle ${item.esgotado ? 'soldout' : 'available'}" data-stock="${item.id}">
            ${item.esgotado ? '● Esgotado' : '● Disponível'}
          </button>
          <button type="button" class="btn btn-outline btn-sm" data-edit="${item.id}">Editar</button>
          <button type="button" class="btn btn-outline btn-sm" data-del="${item.id}">Excluir</button>
        </div>
      </div>
    `
    )
    .join('');

  list.querySelectorAll('[data-stock]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const item = dadosLoja.itens.find((i) => i.id === btn.dataset.stock);
      item.esgotado = !item.esgotado;
      await StorageService.salvarCardapio(dadosLoja);
      mostrarToast(item.esgotado ? 'Item pausado (Esgotado).' : 'Item reativado!');
    });
  });

  list.querySelectorAll('[data-edit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const item = dadosLoja.itens.find((i) => i.id === btn.dataset.edit);
      abrirEditor(item);
    });
  });

  list.querySelectorAll('[data-del]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!confirm('Excluir este item do cardápio?')) return;
      dadosLoja.itens = dadosLoja.itens.filter((i) => i.id !== btn.dataset.del);
      await StorageService.salvarCardapio(dadosLoja);
      mostrarToast('Item excluído.');
    });
  });
}

// ================= EDITOR DE ITEM =================
const editorModal = document.getElementById('item-editor-modal');
const editorForm = document.getElementById('item-editor-form');

function abrirEditor(item = null) {
  editorForm.reset();
  document.getElementById('item-foto-url').value = '';
  if (item) {
    document.getElementById('editor-title').textContent = 'Editar Item';
    document.getElementById('item-id').value = item.id;
    document.getElementById('item-nome').value = item.nome;
    document.getElementById('item-categoria').value = item.categoriaId;
    document.getElementById('item-preco').value = item.preco;
    document.getElementById('item-desc').value = item.descricaoCurta;
    document.getElementById('item-ingredientes').value = (item.ingredientes || []).join('\n');
    document.getElementById('item-foto-url').value = item.imagem || '';
    document.getElementById('item-permite-extras').checked = Boolean(item.permiteAdicionais);
    document.getElementById('item-esgotado').checked = Boolean(item.esgotado);
  } else {
    document.getElementById('editor-title').textContent = 'Cadastrar Novo Item';
    document.getElementById('item-id').value = '';
  }
  editorModal.classList.add('open');
}

document.getElementById('btn-novo-item').addEventListener('click', () => abrirEditor(null));
document.getElementById('editor-close').addEventListener('click', () => editorModal.classList.remove('open'));
document.getElementById('editor-cancel').addEventListener('click', () => editorModal.classList.remove('open'));

document.getElementById('item-foto-file').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const webp = await comprimirImagemParaWebP(file);
  document.getElementById('item-foto-url').value = webp;
  mostrarToast('Foto otimizada para 4G!');
});

editorForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const id = document.getElementById('item-id').value;
  const payload = {
    id: id || `item-${Date.now()}`,
    categoriaId: document.getElementById('item-categoria').value,
    nome: document.getElementById('item-nome').value.trim(),
    preco: Number(document.getElementById('item-preco').value),
    descricaoCurta: document.getElementById('item-desc').value.trim(),
    ingredientes: document.getElementById('item-ingredientes').value.split('\n').map((s) => s.trim()).filter(Boolean),
    imagem: document.getElementById('item-foto-url').value,
    badges: [],
    permiteAdicionais: document.getElementById('item-permite-extras').checked,
    esgotado: document.getElementById('item-esgotado').checked
  };

  if (id) {
    const idx = dadosLoja.itens.findIndex((i) => i.id === id);
    if (idx !== -1) {
      payload.badges = dadosLoja.itens[idx].badges || [];
      dadosLoja.itens[idx] = payload;
    }
  } else {
    dadosLoja.itens.unshift(payload);
  }

  await StorageService.salvarCardapio(dadosLoja);
  editorModal.classList.remove('open');
  mostrarToast('Item salvo e publicado!');
});

// ================= ADICIONAIS =================
function renderizarAdicionais() {
  document.getElementById('count-extras').textContent = String(dadosLoja.adicionais.length);
  const list = document.getElementById('extras-admin-list');
  list.innerHTML = dadosLoja.adicionais
    .map(
      (ext) => `
      <div class="extra-admin-row">
        <div><strong>${ext.nome}</strong> • <span style="color:var(--primary);font-weight:700;">+ ${formatarMoeda(ext.preco)}</span></div>
        <button type="button" class="btn btn-outline btn-sm" data-del-ext="${ext.id}">Excluir</button>
      </div>
    `
    )
    .join('');

  list.querySelectorAll('[data-del-ext]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      dadosLoja.adicionais = dadosLoja.adicionais.filter((x) => x.id !== btn.dataset.delExt);
      await StorageService.salvarCardapio(dadosLoja);
      mostrarToast('Adicional removido.');
    });
  });
}

document.getElementById('extra-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  dadosLoja.adicionais.push({
    id: `ext-${Date.now()}`,
    nome: document.getElementById('extra-nome').value.trim(),
    preco: Number(document.getElementById('extra-preco').value)
  });
  await StorageService.salvarCardapio(dadosLoja);
  e.target.reset();
  mostrarToast('Adicional cadastrado!');
});

// ================= LINKS DE QR CODE DAS MESAS =================
function renderizarLinksMesas() {
  const baseUrl = window.location.href.replace(/admin\.html.*$/, 'index.html');
  const grid = document.getElementById('mesas-links-grid');
  const cards = [];

  for (let m = 1; m <= SISTEMA_CONFIG.totalMesas; m++) {
    const num = StorageService.formatarNumeroMesa(m);
    const urlMesa = `${baseUrl}?mesa=${num}`;
    cards.push(`
      <div class="mesa-link-card">
        <strong>Mesa ${num}</strong>
        <div class="mesa-link-url">${urlMesa}</div>
        <div class="mesa-link-actions">
          <a href="index.html?mesa=${num}" target="_blank" class="btn btn-primary btn-sm">Abrir Mesa</a>
          <button type="button" class="btn btn-outline btn-sm" data-copy-url="${urlMesa}">Copiar Link</button>
        </div>
      </div>
    `);
  }

  grid.innerHTML = cards.join('');
  grid.querySelectorAll('[data-copy-url]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await navigator.clipboard.writeText(btn.dataset.copyUrl);
      mostrarToast('Link do QR Code copiado!');
    });
  });
}

document.getElementById('btn-reset-demo').addEventListener('click', async () => {
  if (!confirm('Restaurar o cardápio padrão da demonstração?')) return;
  await StorageService.restaurarPadrao();
  mostrarToast('Cardápio padrão restaurado!');
});

// ================= INICIALIZAÇÃO =================
let unsub = null;
StorageService.observarAuth((user) => {
  if (user) {
    authScreen.hidden = true;
    adminApp.hidden = false;
    if (!unsub) {
      unsub = StorageService.observarCardapio((dados) => {
        dadosLoja = dados;
        document.getElementById('admin-store-name').textContent = dados.loja.nome;
        renderizarItens();
        renderizarAdicionais();
        renderizarLinksMesas();
      });
    }
  } else {
    authScreen.hidden = false;
    adminApp.hidden = true;
    if (unsub) {
      unsub();
      unsub = null;
    }
  }
});