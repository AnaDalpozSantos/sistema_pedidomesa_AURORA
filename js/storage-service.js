// =========================================================================
// CAMADA UNIFICADA DE DADOS EM TEMPO REAL (SALÃO ↔ COZINHA ↔ CAIXA ↔ ADM)
// =========================================================================

const StorageService = (() => {
  const MENU_KEY = `aurora_menu_${SISTEMA_CONFIG.lojaId}`;
  const OPS_KEY = `aurora_ops_${SISTEMA_CONFIG.lojaId}`;
  const AUTH_KEY = `aurora_auth_${SISTEMA_CONFIG.lojaId}`;

  const menuListeners = new Set();
  const opsListeners = new Set();
  const authListeners = new Set();

  let fbAuth = null;
  let fbDb = null;

  function initFirebaseIfNeeded() {
    if (SISTEMA_CONFIG.modo !== 'firebase') return false;
    if (fbDb) return true;
    if (typeof firebase === 'undefined') {
      console.error('SDK do Firebase não carregado.');
      return false;
    }
    if (!firebase.apps.length) {
      firebase.initializeApp(SISTEMA_CONFIG.firebase);
    }
    fbAuth = firebase.auth();
    fbDb = firebase.firestore();
    return true;
  }

  function clonar(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function lerMenuLocal() {
    try {
      const bruto = localStorage.getItem(MENU_KEY);
      if (!bruto) {
        const inicial = clonar(DADOS_INICIAIS);
        localStorage.setItem(MENU_KEY, JSON.stringify(inicial));
        return inicial;
      }
      return JSON.parse(bruto);
    } catch {
      return clonar(DADOS_INICIAIS);
    }
  }

  function lerOpsLocal() {
    try {
      const bruto = localStorage.getItem(OPS_KEY);
      if (!bruto) {
        const inicial = { pedidos: [], mesas: {} };
        localStorage.setItem(OPS_KEY, JSON.stringify(inicial));
        return inicial;
      }
      const parsed = JSON.parse(bruto);
      return {
        pedidos: Array.isArray(parsed.pedidos) ? parsed.pedidos : [],
        mesas: parsed.mesas && typeof parsed.mesas === 'object' ? parsed.mesas : {}
      };
    } catch {
      return { pedidos: [], mesas: {} };
    }
  }

  function notificarMenu(dados) {
    menuListeners.forEach((cb) => cb(dados));
  }

  function notificarOps(ops) {
    opsListeners.forEach((cb) => cb(ops));
  }

  function notificarAuth(user) {
    authListeners.forEach((cb) => cb(user));
  }

  // Sincronização em tempo real entre abas no modo Demonstração
  if (SISTEMA_CONFIG.modo === 'demo') {
    window.addEventListener('storage', (event) => {
      if (event.key === MENU_KEY && event.newValue) {
        notificarMenu(JSON.parse(event.newValue));
      }
      if (event.key === OPS_KEY && event.newValue) {
        notificarOps(JSON.parse(event.newValue));
      }
    });
  }

  function formatarNumeroMesa(mesa) {
    const num = String(mesa || '1').replace(/\D/g, '') || '1';
    return num.padStart(2, '0');
  }

  return {
    formatarNumeroMesa,

    // ================= 1. CARDÁPIO =================
    observarCardapio(callback) {
      menuListeners.add(callback);

      if (SISTEMA_CONFIG.modo === 'firebase' && initFirebaseIfNeeded()) {
        const ref = fbDb.collection('cardapios').doc(SISTEMA_CONFIG.lojaId);
        return ref.onSnapshot(async (snap) => {
          if (!snap.exists) {
            const inicial = clonar(DADOS_INICIAIS);
            await ref.set(inicial);
            callback(inicial);
          } else {
            callback(snap.data());
          }
        });
      }

      callback(lerMenuLocal());
      return () => menuListeners.delete(callback);
    },

    async salvarCardapio(novosDados) {
      if (SISTEMA_CONFIG.modo === 'firebase' && initFirebaseIfNeeded()) {
        await fbDb.collection('cardapios').doc(SISTEMA_CONFIG.lojaId).set(novosDados);
        return;
      }
      localStorage.setItem(MENU_KEY, JSON.stringify(novosDados));
      notificarMenu(novosDados);
    },

    async restaurarPadrao() {
      const padrao = clonar(DADOS_INICIAIS);
      await this.salvarCardapio(padrao);
      return padrao;
    },

    // ================= 2. OPERAÇÃO (PEDIDOS & MESAS) =================
    observarOperacao(callback) {
      opsListeners.add(callback);

      if (SISTEMA_CONFIG.modo === 'firebase' && initFirebaseIfNeeded()) {
        const ref = fbDb.collection('operacoes').doc(SISTEMA_CONFIG.lojaId);
        return ref.onSnapshot(async (snap) => {
          if (!snap.exists) {
            const inicial = { pedidos: [], mesas: {} };
            await ref.set(inicial);
            callback(inicial);
          } else {
            callback(snap.data());
          }
        });
      }

      callback(lerOpsLocal());
      return () => opsListeners.delete(callback);
    },

    async _salvarOps(ops) {
      if (SISTEMA_CONFIG.modo === 'firebase' && initFirebaseIfNeeded()) {
        await fbDb.collection('operacoes').doc(SISTEMA_CONFIG.lojaId).set(ops);
        return;
      }
      localStorage.setItem(OPS_KEY, JSON.stringify(ops));
      notificarOps(ops);
    },

    async _obterOpsAtual() {
      if (SISTEMA_CONFIG.modo === 'firebase' && initFirebaseIfNeeded()) {
        const snap = await fbDb.collection('operacoes').doc(SISTEMA_CONFIG.lojaId).get();
        return snap.exists ? snap.data() : { pedidos: [], mesas: {} };
      }
      return lerOpsLocal();
    },

    // Cria um novo pedido vindo da Mesa (cliente) ou do Caixa/Garçom (manual)
    async criarPedido({ mesa, itens, total, origem = 'cliente' }) {
      const mesaNorm = formatarNumeroMesa(mesa);
      const ops = await this._obterOpsAtual();

      const novoPedido = {
        id: `ped-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        codigo: `#${String(Date.now()).slice(-4)}`,
        mesa: mesaNorm,
        itens,
        total: Number(total),
        status: 'recebido', // 'recebido' | 'preparo' | 'entregue'
        origem, // 'cliente' | 'garcom'
        criadoEm: new Date().toISOString()
      };

      ops.pedidos.push(novoPedido);
      if (!ops.mesas[mesaNorm]) {
        ops.mesas[mesaNorm] = { contaSolicitada: false, solicitadaEm: null };
      }

      await this._salvarOps(ops);
      return novoPedido;
    },

    // Avança o status na cozinha ('recebido' -> 'preparo' -> 'entregue')
    async atualizarStatusPedido(pedidoId, novoStatus) {
      const ops = await this._obterOpsAtual();
      const pedido = ops.pedidos.find((p) => p.id === pedidoId);
      if (!pedido) return;

      pedido.status = novoStatus;
      pedido.atualizadoEm = new Date().toISOString();
      await this._salvarOps(ops);
    },

    // Cliente solicita fechamento da comanda pelo celular
    async solicitarFechamentoMesa(mesa) {
      const mesaNorm = formatarNumeroMesa(mesa);
      const ops = await this._obterOpsAtual();
      ops.mesas[mesaNorm] = {
        contaSolicitada: true,
        solicitadaEm: new Date().toISOString()
      };
      await this._salvarOps(ops);
    },

    // Caixa confirma o pagamento e libera a mesa para o próximo cliente
    async liberarMesa(mesa) {
      const mesaNorm = formatarNumeroMesa(mesa);
      const ops = await this._obterOpsAtual();
      ops.pedidos = ops.pedidos.filter((p) => p.mesa !== mesaNorm);
      delete ops.mesas[mesaNorm];
      await this._salvarOps(ops);
    },

    // ================= 3. AUTENTICAÇÃO DO ADMIN =================
    observarAuth(callback) {
      if (SISTEMA_CONFIG.modo === 'firebase' && initFirebaseIfNeeded()) {
        return fbAuth.onAuthStateChanged((user) => {
          callback(user ? { email: user.email } : null);
        });
      }

      authListeners.add(callback);
      const sessao = sessionStorage.getItem(AUTH_KEY);
      callback(sessao ? JSON.parse(sessao) : null);
      return () => authListeners.delete(callback);
    },

    async entrar(email, senha) {
      if (SISTEMA_CONFIG.modo === 'firebase' && initFirebaseIfNeeded()) {
        const cred = await fbAuth.signInWithEmailAndPassword(email, senha);
        return { email: cred.user.email };
      }

      const demo = SISTEMA_CONFIG.demoLogin;
      if (
        email.trim().toLowerCase() === demo.email.toLowerCase() &&
        senha === demo.senha
      ) {
        const usuario = { email: demo.email };
        sessionStorage.setItem(AUTH_KEY, JSON.stringify(usuario));
        notificarAuth(usuario);
        return usuario;
      }
      throw new Error('E-mail ou senha inválidos.');
    },

    async sair() {
      if (SISTEMA_CONFIG.modo === 'firebase' && initFirebaseIfNeeded()) {
        await fbAuth.signOut();
        return;
      }
      sessionStorage.removeItem(AUTH_KEY);
      notificarAuth(null);
    },

    async recuperarSenha(email) {
      if (!email || !email.includes('@')) {
        throw new Error('Digite um e-mail válido.');
      }
      if (SISTEMA_CONFIG.modo === 'firebase' && initFirebaseIfNeeded()) {
        await fbAuth.sendPasswordResetEmail(email.trim());
        return 'Enviamos um link de redefinição para o seu e-mail.';
      }
      return `Modo Demonstração: em produção o link é enviado para ${email.trim()}. Para testar agora, use ${SISTEMA_CONFIG.demoLogin.email} / ${SISTEMA_CONFIG.demoLogin.senha}.`;
    }
  };
})();