/* Estado vazio compartilhado pelo Drive e pelas listas de atividades. */
function criarEstadoVazioHTML(tipo) {
  const mensagens = {
    drive: ['nenhum drive disponível', 'Os drives compartilhados pelos professores aparecerão aqui.'],
    erro: ['atividades indisponíveis', 'Não foi possível carregar as atividades. Verifique a conexão e tente novamente.'],
    atividades: ['nenhuma atividade', 'Não há atividades com essa prioridade neste dia.'],
    proximas: ['nenhuma atividade próxima', 'As próximas atividades aparecerão aqui quando estiverem disponíveis.']
  };
  const [titulo, descricao] = mensagens[tipo] || mensagens.atividades;
  return `<div class="estado-vazio-xicara" role="status">
    <svg class="estado-vazio-xicara__icone" viewBox="0 0 28 28" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg">
      <path class="estado-vazio-xicara__vapor" pathLength="1" d="M8 9 C6 7.4 10 6.4 8 4.8"/>
      <path class="estado-vazio-xicara__vapor" pathLength="1" d="M13 8 C11 6.4 15 5.4 13 3.8"/>
      <path class="estado-vazio-xicara__vapor" pathLength="1" d="M18 9 C16 7.4 20 6.4 18 4.8"/>
      <path opacity=".6" d="M21 12.5 H23 A3 3 0 0 1 23 18.5 H20.8"/>
      <path d="M5 12 H21 V17 A6 6 0 0 1 15 23 H11 A6 6 0 0 1 5 17 Z"/>
      <path opacity=".8" d="M3.5 26 H22.5"/>
    </svg>
    <h3>${titulo}</h3><p>${descricao}</p>
  </div>`;
}

/* ╔══════════════════════════════════════════════════════════════╗
   ║                                                              ║
   ║   ░░░  P A R T E   1  —  B A C K E N D  ░░░                 ║
   ║                                                              ║
   ║   Comunicação com servidor e banco de dados:                 ║
   ║   • Autenticação / login do representante (/api/login)       ║
   ║   • Busca de atividades via API REST (/api/atividades)       ║
   ║   • Busca de URL assinada para anexos  (/api/anexo)          ║
   ║                                                              ║
   ╚══════════════════════════════════════════════════════════════╝ */

/* ══════════════════════════════════════════════════════════
   Ícone de carregamento — usa --cor-principal-* do tema
   ══════════════════════════════════════════════════════════ */
function _criarIconeCarregandoHTML() {
  return (
    '<div class="icone-carregando">' +
    '<svg class="svg-carregando" width="85" height="85" viewBox="0 0 220 220" xmlns="http://www.w3.org/2000/svg">' +
    '<g class="spin-logo">' +
    '<path class="arco-escuro" d="M 50,110 A 60,60 0 1 1 110,170" fill="none" stroke-width="28" stroke-linecap="round"/>' +
    '<path class="arco-claro"  d="M 110,50 A 60,60 0 0 1 170,110" fill="none" stroke-width="34" stroke-linecap="round"/>' +
    '<circle class="bola-claro" cx="110" cy="170" r="17"/>' +
    '</g>' +
    '<circle class="bola-escuro pulse-logo" cx="110" cy="110" r="17"/>' +
    '</svg>' +
    '</div>'
  );
}


/* ══════════════════════════════════════════════════════════
   Escala responsiva por altura útil do navegador
   ══════════════════════════════════════════════════════════ */
(function configurarEscalaPorAltura() {
  const ALTURA_BASE = 700;
  let frameEscala = null;

  function atualizarEscalaPorAltura() {
    if (document.activeElement?.matches('input, textarea, select, [contenteditable="true"]')) {
      return;
    }

    const alturaNavegador = window.innerHeight;
    const escala = Math.min(1, alturaNavegador / ALTURA_BASE);

    document.documentElement.style.setProperty(
      '--escala-altura-interface',
      escala
    );
  }

  function solicitarAtualizacaoEscala() {
    if (frameEscala !== null) {
      cancelAnimationFrame(frameEscala);
    }

    frameEscala = requestAnimationFrame(function() {
      frameEscala = null;
      atualizarEscalaPorAltura();
    });
  }

  atualizarEscalaPorAltura();
  window.addEventListener('resize', solicitarAtualizacaoEscala);
  window.addEventListener('orientationchange', solicitarAtualizacaoEscala);
  document.addEventListener('focusout', solicitarAtualizacaoEscala);
})();


// O texto continua em fase sem reconstruir o DOM durante o uso do quadro.
function criarEscritaTituloLogin(titulo) {
  const modal = titulo.closest('.modal-overlay');
  let texto = '';
  let visivel = modal.classList.contains('aberto');
  new MutationObserver(() => {
    if (!modal.classList.contains('aberto')) return;
    visivel = true;
    titulo.textContent = texto;
  }).observe(modal, { attributes: true, attributeFilter: ['class'] });
  modal.addEventListener('transitionend', e => {
    if (e.target === modal && e.propertyName === 'opacity') visivel = modal.classList.contains('aberto');
  });
  return valor => {
    texto = valor;
    if (visivel) titulo.textContent = valor;
  };
}

/* Converte uma antiga medida em vh usando --valor-vh definido no :root */
function _vhFixoEmPx(valorVh) {
  const valorConfigurado = getComputedStyle(document.documentElement)
    .getPropertyValue('--valor-vh');
  const valorBase = parseFloat(valorConfigurado);

  return valorVh * (Number.isFinite(valorBase) ? valorBase : 7);
}


/* Garante tempo mínimo de exibição do ícone antes de executar o callback */
async function _comTempoMinimo(promessa, ms, callback) {
  if (document.getElementById('guia-sala')) ms = 0;
  const inicio = performance.now();
  try {
    await promessa;
  } catch (e) {
    console.error('Erro durante carregamento:', e);
  }
  const restante = ms - (performance.now() - inicio);
  if (restante > 0) await new Promise(resolve => setTimeout(resolve, restante));
  return callback();
}



/* ══════════════════════════════════════════════════════════
   Lógica de login
   ══════════════════════════════════════════════════════════ */
// Controles personalizados conservam o clique original também pelo teclado.
function habilitarBotao(el, nome) {
  el.tabIndex = 0;
  el.setAttribute('role', 'button');
  if (nome) el.setAttribute('aria-label', nome);
  el.addEventListener('keydown', e => {
    if (e.target !== el || (e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault();
    if (!e.repeat) el.click();
  });
}

function acompanharPainel(painel, classe = 'aberto') {
  const sincronizar = () => { painel.inert = !painel.classList.contains(classe); };
  sincronizar();
  new MutationObserver(sincronizar).observe(painel, { attributes: true, attributeFilter: ['class'] });
}

for (const id of ['modal-login-sala', 'modal-login']) {
  const painel = document.getElementById(id);
  acompanharPainel(painel);
  const mensagem = document.createElement('p');
  mensagem.id = id === 'modal-login-sala' ? 'mensagem-sala' : 'mensagem-login';
  mensagem.className = 'mensagem-validacao';
  mensagem.setAttribute('role', 'alert');
  painel.querySelector('.caixa-t').append(mensagem);
  painel.addEventListener('keydown', e => {
    if (e.key !== 'Tab') return;
    const campos = [...painel.querySelectorAll('input:not(:disabled), button:not(:disabled)')]
      .filter(el => el.tabIndex >= 0 && el.getClientRects().length);
    if (!campos.length) return;
    const primeiro = campos[0], ultimo = campos[campos.length - 1];
    if (e.shiftKey && e.target === primeiro) { e.preventDefault(); ultimo.focus(); }
    else if (!e.shiftKey && e.target === ultimo) { e.preventDefault(); primeiro.focus(); }
  });
}

function definirErroLogin(mensagem, erroUsuario) {
  const campoUsuario = document.getElementById('campo-usuario-login');
  const campoSenha   = document.getElementById('campo-senha-login');

  campoSenha.classList.toggle('login-erro', true);
  campoUsuario.classList.toggle('login-erro', !!erroUsuario);
  document.getElementById('mensagem-login').textContent = mensagem;
}

function limparErroLogin() {
  document.getElementById('campo-usuario-login').classList.remove('login-erro');
  document.getElementById('campo-senha-login').classList.remove('login-erro');
  document.getElementById('mensagem-login').textContent = '';
}

async function executarLoginRepre() {
  const username    = document.getElementById('campo-usuario-login').value.trim();
  const senha       = document.getElementById('campo-senha-login').value;
  const botaoEntrar = document.getElementById('botao-entrar-login');

  if (!username) {
    definirErroLogin('Usuário não encontrado.', true);
    return;
  }

  limparErroLogin();
  botaoEntrar.disabled = true;

  try {
    const r = await fetch('/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username,
        senha,
        sala_id: window._salaAtual?.id,
      }),
    });
    const data = await r.json();

    if (!r.ok) {
      if (r.status >= 500) {
        definirErroLogin('Serviço indisponível. Tente novamente.', true);
      } else if (data.error === 'senha_incorreta') {
        definirErroLogin('Senha incorreta.', false);
      } else {
        definirErroLogin('Usuário não encontrado.', true);
      }
      return;
    }

    if (Number(data.sala_id) !== Number(window._salaAtual?.id)) {
      definirErroLogin('Usuário não encontrado.', true);
      return;
    }

    document.getElementById('campo-senha-login').value = '';
    aplicarSessaoRepre(data);
    fecharModalLogin(true);
    moverParaBtn(btnAdd);
    atualizarNomeAba(btnAdd.id);
    abrirModalCadastroTarefa();

  } catch (erro) {
    console.error('Erro no login:', erro);
    definirErroLogin('Erro ao tentar fazer login.', true);
  } finally {
    botaoEntrar.disabled = false;
  }
}


/* ══════════════════════════════════════════════════════════
   Busca de atividades — API REST
   ══════════════════════════════════════════════════════════ */
let falhaAtividades = false;
let carregamentoCalendario, carregamentoProximas;
let diaAposEnvio = null;
let ultimaBuscaAtividades = 0;
async function carregarDadosAtividades() {
  const busca = ++ultimaBuscaAtividades;
  if (!window._salaAtual) { todosDados = []; falhaAtividades = false; return; }
  try {
    const salaId = window._salaAtual.id;
    const url = `/api/atividades?sala_id=${salaId}&catalogo=1`;
    const response = await fetch(url);
    if (!response.ok) throw new Error('Erro ao carregar dados');
    const {atividades, tipos, areas} = await response.json();
    if (busca !== ultimaBuscaAtividades || salaId !== window._salaAtual?.id) return;
    if (![atividades, tipos, areas].every(Array.isArray)) throw new Error('Dados de atividades inválidos');
    window.areaAtividade.lerCatalogo(areas);
    window.tiposAtividade.lerCatalogo(tipos);
    falhaAtividades = false;
    todosDados = atividades.map((item) => {
      if (item.prioridade !== 'baixa' && item.prioridade !== 'alta') {
        item.prioridade = prioridadeDoLink(normalizarTexto(item.local));
      }
      if (item.data && typeof item.data === 'string' && item.data.includes('-')) {
        const [ano, mes, dia] = item.data.split('-');
        item.data = `${String(dia).padStart(2,'0')}/${String(mes).padStart(2,'0')}/${ano}`;
      }
      return item;
    });
  } catch (error) {
    if (busca !== ultimaBuscaAtividades) return;
    console.error('Erro lendo banco:', error);
    falhaAtividades = true;
    todosDados = [];
    return;
  }
  guiaSala.complementarDados();
}


/* ══════════════════════════════════════════════════════════
   Notificações push — inscrição por navegador e abertura direta
   ══════════════════════════════════════════════════════════ */
const _CHAVE_NOTIFICACOES_ATIVAS = 'notificacoesAtivadas';
let _atividadeNotificacaoPendente = null;
let _abrindoAtividadeNotificacao = false;
let _estadoNotificacoesAtual = null;
let _sincronizacaoNotificacoesEmAndamento = null;
let _destinoNotificacaoInvalidoNaUrl = false;

function _converterChaveVapid(chaveBase64) {
  const preenchimento = '='.repeat((4 - (chaveBase64.length % 4)) % 4);
  const base64 = (chaveBase64 + preenchimento)
    .replace(/-/g, '+')
    .replace(/_/g, '/');
  const dados = atob(base64);
  const resultado = new Uint8Array(dados.length);

  for (let i = 0; i < dados.length; i += 1) {
    resultado[i] = dados.charCodeAt(i);
  }

  return resultado;
}

function _notificacoesForamAtivadas() {
  try {
    return localStorage.getItem(_CHAVE_NOTIFICACOES_ATIVAS) === '1';
  } catch (_) {
    return false;
  }
}

_estadoNotificacoesAtual = _notificacoesForamAtivadas();

function _salvarPreferenciaNotificacoes(ativa) {
  try {
    if (ativa) localStorage.setItem(_CHAVE_NOTIFICACOES_ATIVAS, '1');
    else localStorage.removeItem(_CHAVE_NOTIFICACOES_ATIVAS);
  } catch (_) {}
}

async function _obterRegistroServiceWorker() {
  if (!('serviceWorker' in navigator)) return null;
  return navigator.serviceWorker.ready;
}

async function _fecharNotificacoesExibidas(atividadeId = null) {
  const registro = await _obterRegistroServiceWorker();
  if (!registro || typeof registro.getNotifications !== 'function') return;

  const notificacoes = await registro.getNotifications();

  notificacoes.forEach(notificacao => {
    const idNotificacao = String(notificacao.data?.atividadeId || '');
    if (atividadeId === null || idNotificacao === String(atividadeId)) {
      notificacao.close();
    }
  });
}

async function _removerInscricaoDoServidor(endpoint) {
  if (!endpoint) return;

  const resposta = await fetch('/api/notificacoes/desativar', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ endpoint }),
  });

  if (!resposta.ok) {
    const json = await resposta.json().catch(() => ({}));
    throw new Error(json.error || 'Erro ao desativar notificações.');
  }
}

async function _vincularInscricaoNaSala(inscricao) {
  const sala = window._salaAtual;
  const codigo = sala?.codigo || window._codigoSalaAtual;

  if (!sala?.id || !codigo) {
    throw new Error('Sala não selecionada.');
  }

  const resposta = await fetch('/api/notificacoes/inscricao', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      sala_id: sala.id,
      codigo,
      subscription: inscricao.toJSON(),
    }),
  });

  const json = await resposta.json().catch(() => ({}));
  if (!resposta.ok) {
    throw new Error(json.error || 'Erro ao ativar notificações.');
  }
}

async function _ativarNotificacoesNoDispositivo(informar = () => {}) {
  if (!('Notification' in window) || !('PushManager' in window) || !('serviceWorker' in navigator)) {
    informar('Notificações indisponíveis neste navegador.');
    return false;
  }


  const respostaConfig = await fetch('/api/notificacoes/config', {
    cache: 'no-store',
  });
  const config = await respostaConfig.json().catch(() => ({}));
  if (!respostaConfig.ok || !config.disponivel || !config.publicKey) {
    informar('Notificações indisponíveis no momento.');
    return false;
  }
  const registro = await navigator.serviceWorker.getRegistration();
  if (!registro?.active) {
    informar('Não foi possível iniciar as notificações.');
    return false;
  }

  const permissao = Notification.permission === 'granted'
    ? 'granted'
    : await Notification.requestPermission();

  if (permissao !== 'granted') {
    informar('Permissão para notificações não concedida.');
    _salvarPreferenciaNotificacoes(false);
    return false;
  }

  let inscricao = await registro.pushManager.getSubscription();

  if (!inscricao) {
    inscricao = await registro.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: _converterChaveVapid(config.publicKey),
    });
  }

  await _vincularInscricaoNaSala(inscricao);
  _salvarPreferenciaNotificacoes(true);
  return true;
}

async function _desativarNotificacoesNoDispositivo() {
  const registro = await _obterRegistroServiceWorker();
  const inscricao = registro
    ? await registro.pushManager.getSubscription()
    : null;

  if (inscricao) {
    try {
      await _removerInscricaoDoServidor(inscricao.endpoint);
    } catch (erro) {
      console.error('[notificacoes] Falha ao remover inscrição do servidor:', erro);
    }

    await inscricao.unsubscribe();
  }

  try {
    await _fecharNotificacoesExibidas();
  } catch (erro) {
    console.error('[notificacoes] Falha ao fechar notificações exibidas:', erro);
  }

  _salvarPreferenciaNotificacoes(false);
  return false;
}

async function _sincronizarNotificacoesComSalaAtual() {
  if (!_notificacoesForamAtivadas()) return false;
  if (!('Notification' in window) || Notification.permission !== 'granted') {
    _salvarPreferenciaNotificacoes(false);
    return false;
  }

  const registro = await _obterRegistroServiceWorker();
  const inscricao = registro
    ? await registro.pushManager.getSubscription()
    : null;

  if (!inscricao) {
    _salvarPreferenciaNotificacoes(false);
    return false;
  }

  if (!window._salaAtual?.id) {
    await _removerInscricaoDoServidor(inscricao.endpoint);
    return true;
  }

  await _vincularInscricaoNaSala(inscricao);
  return true;
}

function _atualizarVisualControleNotificacoes(botao, ativa) {
  if (!botao) return;
  botao.classList.toggle('desativado', !ativa);
  botao.setAttribute('aria-checked', String(ativa));
  botao.setAttribute(
    'aria-label',
    ativa ? 'Notificações ativadas' : 'Notificações desativadas'
  );
}

function _definirEstadoNotificacoesAtual(ativa) {
  _estadoNotificacoesAtual = Boolean(ativa);

  document.querySelectorAll('#botao-notificacoes').forEach(botao => {
    _atualizarVisualControleNotificacoes(botao, _estadoNotificacoesAtual);
  });

  return _estadoNotificacoesAtual;
}

function _sincronizarEstadoNotificacoesEmSegundoPlano() {
  if (_sincronizacaoNotificacoesEmAndamento) {
    return _sincronizacaoNotificacoesEmAndamento;
  }

  _sincronizacaoNotificacoesEmAndamento =
    _sincronizarNotificacoesComSalaAtual()
      .then(_definirEstadoNotificacoesAtual)
      .catch(erro => {
        console.error('[notificacoes] Falha ao sincronizar:', erro);
        return _estadoNotificacoesAtual;
      })
      .finally(() => {
        _sincronizacaoNotificacoesEmAndamento = null;
      });

  return _sincronizacaoNotificacoesEmAndamento;
}

function _inicializarControleNotificacoes(raiz) {
  const botao = raiz?.querySelector('#botao-notificacoes');
  const informar = texto => { raiz.querySelector('#mensagem-notificacoes').textContent = texto; };


  _atualizarVisualControleNotificacoes(botao, _estadoNotificacoesAtual);

  botao.addEventListener('click', async () => {
    if (botao.disabled) return;
    botao.disabled = true;

    try {
      if (_sincronizacaoNotificacoesEmAndamento) {
        await _sincronizacaoNotificacoesEmAndamento;
      }

      informar('');
      const estavaAtiva = _estadoNotificacoesAtual === true;
      const ativa = estavaAtiva
        ? await _desativarNotificacoesNoDispositivo()
        : await _ativarNotificacoesNoDispositivo(informar);
      _definirEstadoNotificacoesAtual(ativa);
    } catch (erro) {
      informar('Não foi possível alterar as notificações.');
      console.error('[notificacoes] Falha ao alterar estado:', erro);

      await _sincronizarEstadoNotificacoesEmSegundoPlano();
    } finally {
      botao.disabled = false;
    }
  });

  _sincronizarEstadoNotificacoesEmSegundoPlano();
}

function _lerDestinoAtividadeNotificacaoDaUrl() {
  const url = new URL(window.location.href);
  const atividadeId = url.searchParams.get('atividade');
  const ocorrencia = url.searchParams.get('ocorrencia');
  const salaId = Number(url.searchParams.get('sala'));
  const tinhaDestino = url.searchParams.has('atividade') || url.searchParams.has('sala');

  if (tinhaDestino) {
    url.searchParams.delete('atividade');
    url.searchParams.delete('sala');
    url.searchParams.delete('ocorrencia');
    history.replaceState(null, '', url.pathname + url.search + url.hash);
  }

  if (!atividadeId || !Number.isInteger(salaId) || salaId <= 0) {
    _destinoNotificacaoInvalidoNaUrl = tinhaDestino;
    return null;
  }

  return { atividadeId: String(atividadeId), salaId, ocorrencia };
}

function _abrirCalendarioInicialNotificacao() {
  _atividadeNotificacaoPendente = null;

  const botaoCalendario = document.getElementById('btn-calendario');
  if (botaoCalendario) {
    botaoCalendario.click();
    return true;
  }

  window.location.replace('/');
  return false;
}

function _solicitarSalaDaAtividadeNotificada() {
  const modal = document.getElementById('modal-login-sala');
  const campo = document.getElementById('campo-codigo-sala');

  if (campo) campo.value = '';
  if (modal) {
    modal.style.pointerEvents = '';
    modal.classList.add('aberto');
  }

  setTimeout(() => campo?.focus(), 50);
}

async function _abrirAtividadeNotificacaoPendente() {
  const destino = _atividadeNotificacaoPendente;
  if (!destino || _abrindoAtividadeNotificacao) return false;

  if (Number(window._salaAtual?.id) !== Number(destino.salaId)) {
    _solicitarSalaDaAtividadeNotificada();
    return false;
  }

  _abrindoAtividadeNotificacao = true;

  try {
    await carregarDadosAtividades();

    const atividade = todosDados.find(item => {
      return String(item.id) === String(destino.atividadeId);
    });

    if (!atividade?.data) {
      return _abrirCalendarioInicialNotificacao();
    }

    const data = dataParaAbrirAtividade(atividade, destino.ocorrencia);
    const [dia, mes, ano] = data.split('/').map(Number);
    if (!dia || !mes || !ano) {
      return _abrirCalendarioInicialNotificacao();
    }

    mesAtual = mes - 1;
    anoAtual = ano;

    const botaoCalendario = document.getElementById('btn-calendario');
    if (botaoCalendario) botaoCalendario.click();

    renderizarCalendarioComEventos();
    abrirPainelDia(dia, mes - 1, data, atividade.prioridade);

    const card = Array.from(
      document.querySelectorAll('#lista-atividades-dia .card-atividade')
    ).find(elemento => {
      return String(elemento.dataset.itemId) === String(destino.atividadeId);
    });

    if (!card) {
      return _abrirCalendarioInicialNotificacao();
    }

    const titulo = card.querySelector('.card-titulo');
    if (!card.classList.contains('aberto')) titulo?.click();
    card.classList.add('atividade-destacada-notificacao');
    card.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => {
      card.classList.remove('atividade-destacada-notificacao');
    }, 3800);

    _atividadeNotificacaoPendente = null;
    return true;
  } catch (erro) {
    console.error('[notificacoes] Falha ao abrir atividade:', erro);
    return _abrirCalendarioInicialNotificacao();
  } finally {
    _abrindoAtividadeNotificacao = false;
  }
}

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener('message', evento => {
    if (evento.data?.type === 'abrir-calendario') {
      _abrirCalendarioInicialNotificacao();
      return;
    }

    if (evento.data?.type !== 'abrir-atividade') return;

    const salaId = Number(evento.data.salaId);
    const atividadeId = String(evento.data.atividadeId || '');
    if (!atividadeId || !Number.isInteger(salaId) || salaId <= 0) {
      _abrirCalendarioInicialNotificacao();
      return;
    }

    _atividadeNotificacaoPendente = { atividadeId, salaId, ocorrencia: evento.data.ocorrencia };
    _abrirAtividadeNotificacaoPendente();
  });
}

window.addEventListener('load', async () => {
  await sessaoInicial;
  _atividadeNotificacaoPendente = _lerDestinoAtividadeNotificacaoDaUrl();

  _sincronizarEstadoNotificacoesEmSegundoPlano();

  if (_atividadeNotificacaoPendente) {
    setTimeout(_abrirAtividadeNotificacaoPendente, 250);
  } else if (_destinoNotificacaoInvalidoNaUrl) {
    setTimeout(_abrirCalendarioInicialNotificacao, 250);
  }
});


/* ══════════════════════════════════════════════════════════
   Busca de URL assinada para anexos — API REST
   ══════════════════════════════════════════════════════════ */
async function obterUrlAssinadaArquivo(path, signal) {
  const anexoGuia = guiaSala.urlAnexo(path);
  if (anexoGuia) return anexoGuia;
  const r = await fetch(`/api/anexo?path=${encodeURIComponent(path)}`, { signal });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error || 'Erro ao obter link do anexo');
  return j.url;
}




/* ══════════════════════════════════════════════════════════
   Biblioteca do campo De — atividades, drives e horários
   ══════════════════════════════════════════════════════════ */
function limparNomeAutor(valor) {
  return valor.normalize('NFC').trim().replace(/\s+/gu, ' ');
}

function nomeComFuncao(nome, prefixo = 'Prof.') {
  return prefixo ? `${prefixo} ${nome}` : nome;
}

function campoDe(campo) {
  return `
    <span class="nome-campo">De:</span>
    <button class="alternar-funcao editor-cal-btn" type="button" aria-controls="prefixo-${campo}" aria-expanded="false" aria-label="Adicionar cargo">
      <svg class="icone-menos" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke-linecap="round"><path d="M5 12h14"/></svg>
      <svg class="icone-mais" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke-linecap="round"><path d="M5 12h14"/></svg>
    </button>
    <div class="nome-e-funcao">
      <input id="entrada-${campo}" aria-label="Nome" name="entrada-${campo}" type="text" maxlength="20" placeholder="nome" autocomplete="off">
      <input id="prefixo-${campo}" class="entrada-funcao" name="prefixo_autor" aria-label="Cargo" type="text" maxlength="20" placeholder="cargo" autocomplete="off" spellcheck="false" enterkeyhint="done" hidden>
      <div id="visor-${campo}"></div>
    </div>`;
}

function funcaoDoCampo(campo) {
  return limparNomeAutor(document.getElementById('prefixo-' + campo)?.value || '');
}

// O primeiro espaço pode ocultar a sugestão. Alguns teclados substituem
// esse espaço por ". " em vez de enviar uma segunda tecla de espaço.
function instalarAtalhosSugestao(campo, obterSugestao) {
  campo.setAttribute('autocorrect', 'off');
  let pendente = null;
  const noFim = () => campo.selectionStart === campo.value.length;
  const texto = () => campo.value.replace(/\u00a0/g, ' ');
  const cancelar = () => { pendente = null; };
  function aceitar(evento, sugestao) {
    if (!sugestao || !evento.cancelable) return;
    evento.preventDefault();
    evento.stopPropagation();
    cancelar();
    campo.value = sugestao;
    campo.dispatchEvent(new Event('input', {bubbles: true}));
  }
  function segundoEspaco(evento) {
    if (pendente && texto() === pendente.base + ' ') {
      aceitar(evento, obterSugestao() || pendente.sugestao);
    }
  }
  campo.addEventListener('beforeinput', evento => {
    if (evento.isComposing || evento.inputType !== 'insertText' || !noFim()) return;
    if (evento.data === ' ') segundoEspaco(evento);
    if (evento.data === '  ') aceitar(evento, obterSugestao());
  });
  // A captura também atende substituições não canceláveis. Os demais
  // ouvintes de input já recebem o valor final, sem outro evento sintético.
  campo.addEventListener('input', evento => {
    const anterior = pendente;
    cancelar();
    if (evento.isComposing || !noFim()) return;
    const valor = texto();
    const tipo = evento.inputType;
    const inseriu = tipo === 'insertText' || tipo === 'insertReplacementText';
    if (anterior && valor.startsWith(anterior.base)) {
      const fim = valor.slice(anterior.base.length);
      // O teclado pode apagar o primeiro espaço e inserir o ponto e o espaço em etapas.
      if ((tipo === 'deleteContentBackward' && !fim) || (tipo === 'insertText' && fim === '.')) {
        pendente = anterior;
        return;
      }
      if (inseriu && (fim === '  ' || fim === '. ' || (tipo === 'insertReplacementText' && fim === '.'))) {
        const sugestao = obterSugestao() || anterior.sugestao;
        if (sugestao) campo.value = sugestao;
        return;
      }
    }
    if (tipo === 'insertText' && evento.data === '  ' && valor.endsWith('  ')) {
      const sugestao = obterSugestao();
      if (sugestao) campo.value = sugestao;
    } else if (inseriu && /^[ \u00a0]$/.test(evento.data) && valor.endsWith(' ')) {
      pendente = {base: valor.slice(0, -1), sugestao: obterSugestao()};
    }
  }, true);
  campo.addEventListener('keydown', evento => {
    if (evento.isComposing || evento.key === 'Unidentified') return;
    if (evento.key !== ' ') cancelar();
    if (evento.shiftKey || evento.ctrlKey || evento.altKey || evento.metaKey || !noFim()) return;
    if (evento.key === 'Tab') aceitar(evento, obterSugestao());
    if (evento.key === ' ') segundoEspaco(evento);
  });
  campo.addEventListener('pointerdown', cancelar);
  campo.addEventListener('blur', cancelar);
}

function instalarCampoAutor(campo, item, aoTrocarModo) {
  const nome = document.getElementById('entrada-' + campo);
  const funcao = document.getElementById('prefixo-' + campo);
  const alternar = nome.closest('li').querySelector('.alternar-funcao');
  const visor = document.getElementById('visor-' + campo);
  const chave = nome => nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const digitado = document.createElement('span');
  const cursor = document.createElement('span');
  const dica = document.createElement('span');
  const funcaoEscolhida = document.createElement('span');
  const nomeEscolhido = document.createElement('span');
  funcaoEscolhida.className = 'funcao-escolhida';
  nomeEscolhido.className = 'nome-escolhido';
  digitado.className = 'texto-digitado';
  cursor.className = 'cursor-falso';
  nome.value = item?.professor || '';
  funcao.value = item?.professor ? (item.prefixo_autor ?? 'Prof.') : '';
  visor.setAttribute('aria-hidden', 'true');
  visor.replaceChildren(funcaoEscolhida, digitado, dica, nomeEscolhido);

  let entrada = nome;
  let funcaoAnterior = '';
  let nomes = [];
  let sugestao = '';
  let dispensada = false;
  let consulta;

  // O mesmo nome tem menos espaço nos modais de drive e de horário.
  // Mede na fonte original e reserva a largura do cursor mesmo sem foco.
  function ajustarTexto() {
    const campo = entrada.parentElement;
    campo.style.removeProperty('--fonte-autor');
    const complemento = entrada === nome ? funcaoEscolhida : nomeEscolhido;
    if (!entrada.value && !complemento.textContent && !sugestao) {
      entrada.style.removeProperty('padding-inline');
      return;
    }
    const estilo = getComputedStyle(visor);
    const espaco = visor.clientWidth - parseFloat(estilo.paddingLeft) - parseFloat(estilo.paddingRight) - 4;
    const largura = complemento.scrollWidth + digitado.scrollWidth + dica.scrollWidth - (cursor.isConnected ? 3 : 0);
    if (espaco > 0 && largura > espaco) {
      const tamanho = Math.max(12, parseFloat(estilo.fontSize) * espaco / largura);
      campo.style.setProperty('--fonte-autor', tamanho + 'px');
    }
    // Alinha o texto nativo ao trecho editável do visor para posicionar o cursor pelo toque.
    const antes = parseFloat(estilo.paddingLeft) + funcaoEscolhida.offsetWidth;
    const depois = parseFloat(estilo.paddingRight) + nomeEscolhido.offsetWidth + (sugestao ? dica.offsetWidth : 0);
    entrada.style.paddingInline = `${antes}px ${depois}px`;
    if (cursor.isConnected && digitado.scrollWidth > digitado.clientWidth) {
      digitado.scrollLeft = cursor.offsetLeft - digitado.clientWidth / 2;
    }
  }

  function atualizar() {
    const focado = document.activeElement === entrada;
    const editandoFuncao = entrada === funcao;
    const valor = entrada.value;
    const pos = entrada.selectionStart ?? valor.length;
    const trecho = valor.trimStart().replace(/\s+/gu, ' ').normalize('NFC');
    const busca = chave(trecho);
    const completar = focado && !dispensada && pos === valor.length;
    sugestao = '';
    if (completar && editandoFuncao) {
      const autor = nomes.find(n => n.chave === chave(limparNomeAutor(nome.value)));
      if (autor?.ultimo_prefixo && chave(autor.ultimo_prefixo).startsWith(busca)) sugestao = autor.ultimo_prefixo;
    } else if (completar && busca) {
      sugestao = nomes.find(n => n.chave.startsWith(busca))?.nome || '';
    }
    const sufixo = sugestao.slice(trecho.length);
    if (!sufixo) sugestao = '';

    const prefixo = funcao.value.trim();
    funcaoEscolhida.textContent = !editandoFuncao && prefixo ? prefixo + ' ' : '';
    nomeEscolhido.textContent = editandoFuncao && nome.value ? ' ' + nome.value : '';
    alternar.classList.toggle('ativo', !!prefixo);
    const acao = editandoFuncao ? 'Confirmar cargo' : prefixo ? 'Editar cargo: ' + prefixo : 'Adicionar cargo';
    alternar.setAttribute('aria-label', acao);
    alternar.dataset.dica = acao[0].toLowerCase() + acao.slice(1);
    visor.classList.toggle('input-focado', focado);
    if (focado) {
      digitado.replaceChildren(valor.slice(0, pos), cursor, valor.slice(pos));
    } else {
      digitado.textContent = valor;
      digitado.scrollLeft = 0;
    }
    const vazio = !valor && !sugestao && (!focado || editandoFuncao);
    dica.className = vazio ? 'texto-sugestao texto-placeholder-visor' : 'texto-sugestao';
    dica.textContent = vazio ? entrada.placeholder : sufixo;
    ajustarTexto();
    if (sugestao) entrada.setAttribute('aria-description', 'Sugestão: ' + sugestao + '. Use Tab ou dois espaços para completar.');
    else entrada.removeAttribute('aria-description');
  }

  function trocarCampo(destino) {
    const editar = destino === funcao;
    if (editar) funcaoAnterior = funcao.value;
    entrada.blur();
    entrada.hidden = true;
    entrada = destino;
    entrada.hidden = false;
    alternar.setAttribute('aria-expanded', String(editar));
    atualizar();
    aoTrocarModo?.();
  }

  alternar.addEventListener('click', () => trocarCampo(entrada === nome ? funcao : nome));

  // Confirma o cargo antes da validação para deixar o nome visível em caso de erro.
  nome.form.addEventListener('submit', () => {
    if (entrada === funcao) trocarCampo(nome);
  });

  // A biblioteca ajuda a digitar, mas nunca é necessária para preencher ou salvar.
  async function consultar() {
    dispensada = false;
    atualizar();
    if (entrada === funcao && !nome.value) return;
    const atual = new AbortController();
    consulta = atual;
    try {
      const resposta = await fetch('/api/professores', {signal: atual.signal});
      if (!resposta.ok) return;
      const lista = await resposta.json();
      if (atual.signal.aborted || !entrada.isConnected) return;
      nomes = lista.map(({nome, ultimo_prefixo}) => ({nome, ultimo_prefixo, chave: chave(nome)}));
      atualizar();
    } catch (erro) {
      if (!atual.signal.aborted) console.warn('Sugestões de nomes indisponíveis.', erro);
    }
  }
  function sair() {
    consulta?.abort();
    nomes = [];
    entrada.value = limparNomeAutor(entrada.value);
    atualizar();
  }

  // O visor desenha o texto. Posiciona o cursor nele antes que o navegador
  // inicie a seleção nativa por arraste, toque longo ou duplo clique.
  function posicionarCursor(evento) {
    if (evento.button !== 0 || !evento.isPrimary) return;
    evento.preventDefault();
    let pos = 0;
    const faixa = document.createRange();
    for (const trecho of digitado.childNodes) {
      if (trecho.nodeType !== Node.TEXT_NODE) continue;
      let indice = 0;
      for (const letra of trecho.data) {
        faixa.setStart(trecho, indice);
        indice += letra.length;
        faixa.setEnd(trecho, indice);
        const caixa = faixa.getBoundingClientRect();
        if (evento.clientX >= caixa.left + caixa.width / 2) pos += letra.length;
      }
    }
    entrada.focus({ preventScroll: true });
    entrada.setSelectionRange(pos, pos);
  }
  function tecla(evento) {
    if (evento.isComposing) return;
    if (((evento.ctrlKey || evento.metaKey) && evento.key.toLowerCase() === 'a') ||
        (evento.shiftKey && /^(Arrow(Left|Right|Up|Down)|Home|End|PageUp|PageDown)$/.test(evento.key))) {
      evento.preventDefault();
      return;
    }
    if (evento.shiftKey || evento.ctrlKey || evento.altKey || evento.metaKey) return;
    if (entrada === funcao && ['Escape', 'Enter'].includes(evento.key)) {
      evento.preventDefault();
      evento.stopPropagation();
      if (evento.key === 'Escape') funcao.value = funcaoAnterior;
      trocarCampo(nome);
      return;
    }
    if (!sugestao) return;
    if (evento.key === 'Escape') {
      evento.preventDefault();
      evento.stopPropagation();
      dispensada = true;
      atualizar();
    } else if (evento.key === 'Enter') {
      evento.preventDefault();
      entrada.blur();
    }
  }
  for (const input of [nome, funcao]) {
    input.setAttribute('aria-autocomplete', 'inline');
    instalarAtalhosSugestao(input, () => sugestao);
    input.addEventListener('pointerdown', posicionarCursor);
    input.addEventListener('selectstart', evento => evento.preventDefault());
    input.addEventListener('focus', consultar);
    input.addEventListener('blur', sair);
    input.addEventListener('input', () => { dispensada = false; atualizar(); });
    input.addEventListener('selectionchange', () => {
      if (document.activeElement !== input) return;
      if (input.selectionStart !== input.selectionEnd) {
        const pos = input.selectionDirection === 'backward' ? input.selectionStart : input.selectionEnd;
        input.setSelectionRange(pos, pos);
      }
      atualizar();
    });
    input.addEventListener('keydown', tecla);
  }
  const tamanho = new ResizeObserver(() => {
    if (entrada.isConnected) ajustarTexto();
    else tamanho.disconnect();
  });
  tamanho.observe(visor);
  document.fonts.ready.then(() => { if (entrada.isConnected) ajustarTexto(); });
  atualizar();
  return (autor, prefixo, editarCargo = false) => {
    consulta?.abort();
    nome.value = autor;
    funcao.value = prefixo;
    trocarCampo(editarCargo ? funcao : nome);
  };
}


/* ╔══════════════════════════════════════════════════════════════╗
   ║                                                              ║
   ║   ░░░  P A R T E   2  —  F R O N T E N D  ░░░               ║
   ║                                                              ║
   ║   Interface, estado e lógica de apresentação:               ║
   ║   • Estado de sessão e variáveis globais                     ║
   ║   • Utilitários (normalização, formatação de texto)          ║
   ║   • Navbar — movimento do indicator, troca de abas           ║
   ║   • Nomes e roteamento de abas (aluno vs representante)      ║
   ║   • Modal de login (abrir/fechar, typewriter, senha)         ║
   ║   • Após login — aplica sessão e troca botão +               ║
   ║   • Bola de cristal (canvas animado)                         ║
   ║   • Camada de desfoque (overlay compartilhado)               ║
   ║   • Aba "próximo" — painel de atividades próximas            ║
   ║   • Aba "calendário" — grade mensal e painel do dia          ║
   ║   • Cards de atividade (dia e próximas)                      ║
   ║                                                              ║
   ╚══════════════════════════════════════════════════════════════╝ */


/* ══════════════════════════════════════════════════════════
   Estado de sessão
   ══════════════════════════════════════════════════════════ */
let sessao = null; // null = aluno | { username, role } = representante

/* ══════════════════════════════════════════════════════════
   Botão de ação contextual — circuito base
   ══════════════════════════════════════════════════════════

   Mapa de comportamento:
     calendário      → aluno: manual  | admin: editor
     atividades prox → aluno: manual  | admin: manual
     adicionar       → aluno: n/a     | admin: manual
     materiais       → aluno: manual  | admin: manual
     configurações   → aluno: manual  | admin: manual

   Ícones (#icone-manual / #icone-editor) criados via JS,
   empilhados dentro de #botao-acao-topo.
   Animação 100% CSS via .funcao-manual / .funcao-editor no botão pai.

   Gatilhos de atualização:
     • troca de aba  (listener de navegação)
     • troca de user (aplicarSessaoRepre)
   ══════════════════════════════════════════════════════════ */

// ── Mapa estático aba → modo por tipo de usuário ──────────────────
const _mapaModoBotao = {
  'btn-calendario':         { aluno: 'manual', admin: 'editor' },
  'bnt-proximo':            { aluno: 'manual', admin: 'manual' },
  'botao-navbar-adicionar': { aluno: null,     admin: 'manual' },
  'btn-material':           { aluno: 'manual', admin: 'manual' }, // dinâmico: vira 'editor' quando card aberto
  'btn-config':             { aluno: 'manual', admin: 'manual' },
};

// O mesmo botão troca de função ao navegar e ao alternar ajuda e edição.
function rotularAcaoTopo() {
  const botao = document.getElementById('botao-acao-topo');
  if (!botao) return;
  let rotulo = 'Funções de uso';
  const editor = botao.classList.contains('funcao-editor');
  const painel = editor && botao.parentElement.querySelector('.painel-editor.aberto');
  if (painel) botao.setAttribute('aria-controls', painel.id);
  else botao.removeAttribute('aria-controls');
  if (editor) {
    botao.setAttribute('aria-expanded', String(!!painel));
    rotulo = painel ? 'Fechar editor' : 'Abrir editor';
  } else if (document.querySelector('#botao-navbar-adicionar.active') && document.getElementById('formu')) {
    rotulo = 'Prévia da atividade';
  } else if (document.querySelector('#btn-material.active') && document.querySelector('#material-horario.material-aberto')) {
    rotulo = 'Horário dos professores';
  }
  if (!editor) botao.removeAttribute('aria-expanded');
  botao.setAttribute('aria-label', rotulo);
}

// ── Recalcula modo do botão na aba material conforme card aberto ──
function _atualizarModoBotaoMaterial() {
  if (!sessao) return rotularAcaoTopo();
  const horarioAberto = document.querySelector('#material-horario.material-aberto');
  const driveAberto   = document.querySelector('#material-drive.material-aberto, #material-plataformas.material-aberto');
  const temEditor = !!(horarioAberto || driveAberto);
  const botao = document.getElementById('botao-acao-topo');
  if (!botao) return;
  botao.classList.remove('funcao-manual', 'funcao-editor');
  botao.style.display = '';
  botao.classList.add(temEditor ? 'funcao-editor' : 'funcao-manual');
  rotularAcaoTopo();
}

// ── Injeta os dois SVGs no botão (executado uma única vez) ──
(function montarIconesBotaoAcao() {
  const botao = document.getElementById('botao-acao-topo');
  if (!botao) return;

  // ── #icone-manual — interrogação (fill, sem stroke) ───────────────
  const svgManual = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svgManual.id = 'icone-manual';
  svgManual.setAttribute('viewBox', '0 0 24 24');
  svgManual.setAttribute('fill', 'none');
  const pManual = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  pManual.setAttribute('d', 'M9.186207 14.731034q0-1.853793.827586-3.144828.926897-1.224828 2.747586-2.052414 2.383448-1.05931 2.383448-2.846897 0-1.224828-.827586-1.853793Q13.489655 4.171033 12 4.171033q-3.144828 0-3.343448 2.88H3.922759Q4.088276 3.773792 6.24 1.886895 8.358621 0 12.033103 0q3.641379 0 5.826207 1.853793 2.217931 1.787586 2.217931 4.8 0 3.707586-3.93931 5.693793Q13.92 13.44 13.92 15.161379v.628966H9.186207Zm-.695172 6.289655q0-1.357241.86069-2.151724.827586-.86069 2.217931-.86069t2.217931.86069q.86069.794483.86069 2.151724 0 1.291034-.86069 2.151724-.827586.827586-2.217931.827586t-2.217931-.827586q-.86069-.86069-.86069-2.151724');
  svgManual.appendChild(pManual);
  botao.appendChild(svgManual);

  // ── #icone-editor — lápis (stroke, sem fill) ──────────────────────
  const svgEditor = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svgEditor.id = 'icone-editor';
  svgEditor.setAttribute('viewBox', '0 0 24 24');
  svgEditor.setAttribute('fill', 'none');
  svgEditor.setAttribute('stroke', 'white');
  svgEditor.setAttribute('stroke-linecap', 'round');
  svgEditor.setAttribute('stroke-linejoin', 'round');
  [
    'M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z',
    'm15 5 4 4',
  ].forEach(d => {
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', d);
    svgEditor.appendChild(p);
  });
  botao.appendChild(svgEditor);
})();

/**
 * atualizarModoBotaoAcao(tipoUsuario, abaAtual)
 *
 * Função central responsável pelo estado do botão de ação contextual.
 *   tipoUsuario — 'aluno' | 'admin'
 *   abaAtual    — id do botão de navbar ativo (string)
 *
 * A animação é inteiramente gerida pelo CSS:
 *   .funcao-manual  → #icone-manual visível, #icone-editor oculto
 *   .funcao-editor  → #icone-editor visível, #icone-manual oculto
 */
function atualizarModoBotaoAcao(tipoUsuario, abaAtual) {
  const botao = document.getElementById('botao-acao-topo');
  if (!botao) return;

  const regra = _mapaModoBotao[abaAtual];
  const modo  = regra ? regra[tipoUsuario] : 'manual';

  botao.classList.remove('funcao-manual', 'funcao-editor');

  if (!modo) {
    botao.style.display = 'none';
    return;
  }

  botao.style.display = '';
  botao.classList.add('funcao-' + modo);
  rotularAcaoTopo();
}

/* Editores do topo. O calendário e os materiais usam a mesma faixa.
   O horário oferece apenas edição. Drives e plataformas compartilham as ações. */
let modoEditorCalendario = 'nenhum';
let modoEditorMaterialHorario = 'nenhum';
let modoEditorMaterialDrive = 'nenhum';
let _painelEditorCal, _painelEditorHorario, _painelEditorDrive;

const iconesAcaoEditor = {
  adicionar: '<path d="M5 12h14"/><path d="M12 5v14"/>',
  editar: '<path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>',
  apagar: '<path d="M3 6h18"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/>'
};

function criarPainelEditor(tipo, prefixo, item, executar) {
  const painel = document.createElement('div');
  painel.id = 'painel-editor-' + tipo;
  painel.className = 'painel-editor';
  painel.setAttribute('role', 'group');
  painel.inert = true;
  const acoes = tipo === 'horario' ? ['editar'] : ['adicionar', 'editar', 'apagar'];
  const sufixo = tipo === 'calendario' ? '' : '-' + prefixo;

  for (const acao of acoes) {
    const btn = document.createElement('button');
    btn.id = 'editor-' + prefixo + '-btn-' + acao;
    btn.type = 'button';
    btn.className = 'editor-cal-btn';
    btn.dataset.acao = acao;
    btn.setAttribute('aria-label', acao[0].toUpperCase() + acao.slice(1) + ' ' + item);
    if (tipo !== 'drive' || acao !== 'adicionar') btn.setAttribute('aria-pressed', 'false');
    btn.innerHTML = `<svg id="icone-funcao-${acao}${sufixo}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke-linecap="round" stroke-linejoin="round">${iconesAcaoEditor[acao]}</svg>`;
    btn.addEventListener('click', () => executar(acao));
    painel.append(btn);
  }
  return painel;
}

function montarPaineisEditor() {
  if (_painelEditorCal) return;
  _painelEditorCal = criarPainelEditor('calendario', 'cal', 'atividade', acao => {
    if (acao === 'adicionar' && abaTarefas?.isConnected && !abaTarefas.classList.contains('oculto') && dataSelecionadaStr) {
      fecharEditorCalendario();
      _abrirFormularioComData(dataSelecionadaStr);
      return;
    }
    modoEditorCalendario = modoEditorCalendario === acao ? 'nenhum' : acao;
    _sincronizarEstadoEditorUI();
  });
  _painelEditorHorario = criarPainelEditor('horario', 'hor', 'horário', acao => {
    _ativarModoEditorMaterial('horario', acao);
  });
  _painelEditorDrive = criarPainelEditor('drive', 'drv', 'drive', acao => {
    if (acao === 'adicionar') {
      fecharEditorMaterial();
      _abrirModalDrive(null, false, _painelEditorDrive.dataset.material === 'plataforma');
      return;
    }
    _ativarModoEditorMaterial('drive', acao);
  });
  document.getElementById('acoes-topo').append(_painelEditorCal, _painelEditorHorario, _painelEditorDrive);
}

function exibirPainelEditor(painel, aberto) {
  if (painel.classList.contains('aberto') === aberto) return;
  painel.inert = !aberto;
  painel.classList.toggle('aberto', aberto);
  rotularAcaoTopo();
}

function marcarAcaoEditor(painel, modo) {
  for (const btn of painel.children) {
    const ativo = btn.dataset.acao === modo;
    btn.classList.toggle('ativo', ativo);
    if (btn.hasAttribute('aria-pressed')) btn.setAttribute('aria-pressed', String(ativo));
  }
}

function _sincronizarEstadoEditorUI() {
  if (!_painelEditorCal) return;
  marcarAcaoEditor(_painelEditorCal, modoEditorCalendario);
  for (const el of document.querySelectorAll('.grade-dias-mes, #painel-tarefas-dia')) {
    el.classList.remove('editor-modo-adicionar', 'editor-modo-editar', 'editor-modo-apagar');
    if (modoEditorCalendario !== 'nenhum') el.classList.add('editor-modo-' + modoEditorCalendario);
  }
}

function abrirEditorCalendario() {
  if (!sessao) return;
  if (_painelEditorCal.classList.contains('aberto')) return fecharEditorCalendario();
  exibirPainelEditor(_painelEditorCal, true);
  _sincronizarEstadoEditorUI();
}

function fecharEditorCalendario() {
  modoEditorCalendario = 'nenhum';
  if (!_painelEditorCal) return;
  exibirPainelEditor(_painelEditorCal, false);
  _sincronizarEstadoEditorUI();
}

function _ativarModoEditorMaterial(tipo, modo) {
  if (tipo === 'horario') {
    modoEditorMaterialHorario = (modoEditorMaterialHorario === modo) ? 'nenhum' : modo;
    _sincronizarEstadoEditorMaterialUI('horario');
  } else {
    modoEditorMaterialDrive = (modoEditorMaterialDrive === modo) ? 'nenhum' : modo;
    _sincronizarEstadoEditorMaterialUI('drive');
  }
}

function _sincronizarEstadoEditorMaterialUI(tipo) {
  const horario = tipo === 'horario';
  const painel = horario ? _painelEditorHorario : _painelEditorDrive;
  const modo = horario ? modoEditorMaterialHorario : modoEditorMaterialDrive;
  if (!painel) return;
  marcarAcaoEditor(painel, modo);

  if (horario) {
    const coluna = document.querySelector('.coluna-aulas.aula-mostrada');
    if (!coluna) return;
    coluna.classList.toggle('editor-modo-editar', modo === 'editar');
    coluna.querySelectorAll('.aula-span-editavel').forEach(el => configurarTecladoAula(el, modo));
    return;
  }
  for (const lista of document.querySelectorAll('#lista-drives, #lista-plataformas')) {
    lista.classList.remove('editor-modo-editar', 'editor-modo-apagar');
    if (modo !== 'nenhum' && lista.closest('.material-aberto')) lista.classList.add('editor-modo-' + modo);
  }
}

function abrirEditorMaterial() {
  if (!sessao) return;
  const card = document.querySelector('#material-horario.material-aberto, #material-drive.material-aberto, #material-plataformas.material-aberto');
  if (!card) return;
  const horario = card.id === 'material-horario';
  const painel = horario ? _painelEditorHorario : _painelEditorDrive;
  if (painel.classList.contains('aberto')) return fecharEditorMaterial();
  if (!horario) {
    const material = card.id === 'material-plataformas' ? 'plataforma' : 'drive';
    painel.dataset.material = material;
    for (const btn of painel.children) btn.setAttribute('aria-label', btn.dataset.acao + ' ' + material);
  }
  exibirPainelEditor(painel, true);
  _sincronizarEstadoEditorMaterialUI(horario ? 'horario' : 'drive');
}

function fecharEditorMaterial() {
  modoEditorMaterialHorario = modoEditorMaterialDrive = 'nenhum';
  if (_painelEditorHorario) {
    exibirPainelEditor(_painelEditorHorario, false);
    _sincronizarEstadoEditorMaterialUI('horario');
  }
  if (_painelEditorDrive) {
    exibirPainelEditor(_painelEditorDrive, false);
    _sincronizarEstadoEditorMaterialUI('drive');
  }
}

// ── Intercepta o clique em dias / cards do calendário ────
//    chamado pelos renderizadores existentes via delegação
function _interceptarCliqueCalendarioEditor(e) {
  if (modoEditorCalendario === 'nenhum') return false;

  if (modoEditorCalendario === 'adicionar') {
    // Exige clique num <li> da grade em ambos os casos
    const li = e.target.closest('.grade-dias-mes li');
    if (!li) return false;
    e.stopPropagation();

    // Se o painel do dia está aberto, usa a data dele; senão usa a do <li>
    const painelAberto = abaTarefas && !abaTarefas.classList.contains('oculto');
    const dataStr = (painelAberto && dataSelecionadaStr)
      ? dataSelecionadaStr
      : li.dataset.dataCompleta;

    modoEditorCalendario = 'nenhum';
    _sincronizarEstadoEditorUI();
    _abrirFormularioComData(dataStr);
    return true;
  }

  if (modoEditorCalendario === 'editar') {
    const card = e.target.closest('.card-atividade');
    if (!card) return false;
    e.stopPropagation();
    modoEditorCalendario = 'nenhum';
    _sincronizarEstadoEditorUI();
    _abrirFormularioEdicaoCalendario(card);
    return true;
  }

  if (modoEditorCalendario === 'apagar') {
    const card = e.target.closest('.card-atividade');
    if (!card) return false;
    e.stopPropagation();
    modoEditorCalendario = 'nenhum';
    _sincronizarEstadoEditorUI();
    _exibirConfirmacaoApagar(card);
    return true;
  }

  return false;
}

// ── MODO ADICIONAR — navega para o formulário e preenche a data ──
async function _abrirFormularioComData(dataStr) {
  // Move o indicator para o botão + sem disparar listeners
  const btnNavAdd = document.getElementById('botao-navbar-adicionar');
  if (btnNavAdd) {
    moverParaBtn(btnNavAdd);
    atualizarNomeAba('botao-navbar-adicionar');
  }
  // Uma data escolhida no calendário altera só a atividade que estava aberta.
  await abrirModalCadastroTarefa(null, dataStr);
}

// ── MODO EDITAR — abre formulário pré-preenchido com os dados do card ──
function _abrirFormularioEdicaoCalendario(card) {
  // 1. Recupera o item original pelo id guardado no dataset
  const id = card.dataset.itemId;
  const item = todosDados.find(d => String(d.id) === String(id));
  if (!item) {
    console.warn('[editor-cal] item não encontrado para id', id);
    return;
  }

  // 2. Navega para o formulário passando o item como contexto de edição
  const btnNavAdd = document.getElementById('botao-navbar-adicionar');
  if (btnNavAdd) {
    moverParaBtn(btnNavAdd);
  }
  abrirModalCadastroTarefa(item);
  atualizarNomeAba('botao-navbar-adicionar');
}

// Aguarda só a janela e o fundo. Animações internas podem ser contínuas.
function aguardarMovimentoModal(...elementos) {
  const movimentos = elementos.flatMap(el => el.getAnimations()).filter(a =>
    a.transitionProperty === 'transform' || a.transitionProperty === 'opacity'
  );
  return Promise.allSettled(movimentos.map(a => a.finished));
}

async function recolherModal(overlay, aoRecolher) {
  if (!overlay?.classList.contains('aberto')) return;
  overlay.inert = true;
  overlay.classList.remove('aberto');
  await aguardarMovimentoModal(overlay, overlay.firstElementChild);
  if (overlay.isConnected && !overlay.classList.contains('aberto')) aoRecolher?.(overlay);
}

// As confirmações são reutilizadas. Reabrir inverte a transição em curso.
function _abrirModalConfirmacao(overlay) {
  if (!overlay) return;
  overlay.inert = false;
  overlay.classList.add('aberto');
  if (document.activeElement?.matches(':focus-visible')) {
    overlay.querySelector('.modal-confirmacao-cancelar')?.focus({ preventScroll: true });
  }
}

function _fecharModalConfirmacao(overlay) {
  if (!overlay) return;
  overlay.inert = true;
  overlay.classList.remove('aberto');
}

let _overlayApagar = null;

function _garantirOverlayApagar() {
  if (_overlayApagar) return;

  _overlayApagar = document.createElement('div');
  _overlayApagar.className = 'modal-overlay modal-confirmacao-overlay';

  // Card de confirmação — reutiliza .anexo-com-erro do CSS existente
  const card = document.createElement('div');
  card.className = 'anexo-com-erro modal-confirmacao-apagar';

  // Ícone de lixeira (SVG inline, mesmo estilo do formulário)
  const svgWrap = document.createElement('div');
  const span = document.createElement('span');
  span.className = 'texto-anexo-com-erro';
  const h2 = document.createElement('h2');
  const h3 = document.createElement('h3');
  h2.textContent = 'apagar atividade?';
  h3.id = '_apagar-subtitulo';
  h3.className = 'modal-confirmacao-subtitulo';
  span.appendChild(h2);
  span.appendChild(h3);

  // Botões — "apagar" (vermelho) e "cancelar" (neutro)
  const rowBtns = document.createElement('div');
  rowBtns.className = 'modal-confirmacao-botoes';

  const btnCancelar = document.createElement('button');
  btnCancelar.type = 'button';
  btnCancelar.textContent = 'cancelar';
  btnCancelar.className = 'modal-confirmacao-cancelar';

  const btnConfirmar = document.createElement('button');
  btnConfirmar.type = 'button';
  btnConfirmar.id = '_apagar-confirmar';
  btnConfirmar.textContent = 'apagar';
  btnConfirmar.className = 'modal-confirmacao-confirmar';

  rowBtns.appendChild(btnCancelar);
  rowBtns.appendChild(btnConfirmar);

  card.appendChild(svgWrap);
  card.appendChild(span);
  card.appendChild(rowBtns);
  _overlayApagar.appendChild(card);
  document.body.appendChild(_overlayApagar);

  const fechar = () => _fecharModalConfirmacao(_overlayApagar);
  btnCancelar.addEventListener('click', fechar);
  _overlayApagar.addEventListener('click', e => { if (e.target === _overlayApagar) fechar(); });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && _overlayApagar.classList.contains('aberto')) fechar();
  });
}

function _exibirConfirmacaoApagar(card) {
  _garantirOverlayApagar();

  // Recupera o item pelo id gravado no dataset
  const id = card.dataset.itemId;
  const item = todosDados.find(d => String(d.id) === String(id));
  if (!item) {
    console.warn('[editor-cal] apagar: item não encontrado para id', id);
    return;
  }

  // Atualiza subtítulo com o título da atividade
  const subtitulo = document.getElementById('_apagar-subtitulo');
  if (subtitulo) {
    subtitulo.previousElementSibling.textContent = Recorrencia.regra(item).tipo ? 'apagar toda a série?' : 'apagar atividade?';
    subtitulo.textContent = item.descricao_titulo || 'sem título';
  }

  // Troca o handler do botão confirmar a cada abertura
  const btnConf = document.getElementById('_apagar-confirmar');
  const novoBtn = btnConf.cloneNode(true); // remove listeners antigos
  // Garante estado inicial limpo — evita herdar disabled/'...' de tentativa anterior
  novoBtn.disabled    = false;
  novoBtn.textContent = 'apagar';
  btnConf.parentNode.replaceChild(novoBtn, btnConf);

  novoBtn.addEventListener('click', async () => {
    novoBtn.disabled = true;
    novoBtn.textContent = '...';

    const overlayCarregandoApagar = document.createElement('div');
    overlayCarregandoApagar.id = 'overlay-carregando-apagar-atividade';
    overlayCarregandoApagar.className = 'modal-overlay aberto';
    overlayCarregandoApagar.innerHTML = _criarIconeCarregandoHTML();
    document.body.appendChild(overlayCarregandoApagar);

    try {
      const r = await fetch(`/api/atividades/${id}`, { method: 'DELETE' });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'Erro ao apagar');

      // Remove do cache local
      todosDados = todosDados.filter(d => String(d.id) !== String(id));

      novoBtn.disabled = false;
      novoBtn.textContent = 'apagar';
      _fecharModalConfirmacao(_overlayApagar);
      overlayCarregandoApagar.remove();

      // Remove o card da UI com animação suave
      card.style.transition = 'opacity 0.3s, transform 0.3s';
      card.style.opacity    = '0';
      card.style.transform  = 'scale(0.92)';
      setTimeout(() => {
        card.remove();
        atualizarAlturasCardsAtividade();
        // Se não restarem cards, mostra mensagem vazia
        if (containerAtividades && containerAtividades.querySelectorAll('.card-atividade').length === 0) {
          containerAtividades.innerHTML = criarEstadoVazioHTML('atividades');
        }
        // Atualiza marcadores do calendário (remove ponto do dia se necessário)
        renderizarCalendarioComEventos();
      }, 320);

    } catch (err) {
      console.error('[editor-cal] erro ao apagar:', err);

      setTimeout(() => {
        overlayCarregandoApagar.remove();
        novoBtn.disabled = false;
        novoBtn.textContent = 'apagar';

        const subtit = document.getElementById('_apagar-subtitulo');
        if (subtit) subtit.textContent = 'erro ao apagar — tente novamente';
      }, 5000);
    }
  });

  _abrirModalConfirmacao(_overlayApagar);
}

/* ── Referência global e variáveis de estado ─────────────
   Declaradas aqui (antes do init) para evitar Temporal Dead Zone */
const conteudoTipo = document.getElementById('conteudo-tipo');

let todosDados            = [];
let prioridadeSelecionadaDia = 'alta';
let dataSelecionadaStr = '';
const _filtroExibicao = { baixa: true, alta: true };

function prioridadeDoLink(valor) {
  return valor === 'casa' || valor === 'alta' ? 'alta' : 'baixa';
}

function atividadeVisivel(item) {
  return item.rascunho === true || _filtroExibicao[item.prioridade] === true;
}
let intervaloCicloCores   = null;

let containerDias, containerSemanas, elementoDataAtual;
let btnAnteriorCal, btnProximoCal;
let abaTarefas, overlayFundo, btnFecharAba;
let headerDataAba, containerAtividades, seletorLocal, botoesLocal;

let dataAtual = new Date();
let anoAtual  = dataAtual.getFullYear();
let mesAtual  = dataAtual.getMonth();

const nomesMeses = [
  'Janeiro','Fevereiro','Março','Abril','Maio','Junho',
  'Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'
];
const diasSemanaAbrev = ['D','S','T','Q','Q','S','S'];


/* ══════════════════════════════════════════════════════════
   Utilitários
   ══════════════════════════════════════════════════════════ */
const normalizarTexto = (t) =>
  t ? t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim() : '';

// O calendário e a validação usam as datas mesmo se o módulo visual não carregar.
// Datas civis em UTC evitam deslocamentos por horário de verão.
function dataCivilJiesc(texto){
  return texto?.includes('/') ? Recorrencia.dia(texto) : null;
}
function dataFormularioJiesc(dados){
 return ['dia','mes','ano'].map(id=>{
  const valor=dados?.[id] ?? document.getElementById(id)?.value ?? '';
  return id==='ano'?valor:valor.padStart(2,'0');
 }).join('/');
}
function periodoJiesc(item){
  if (!item?.data_fim) return null;
  const {inicio, duracao} = Recorrencia.regra(item);
  return duracao ? {inicio, fim: inicio + duracao} : null;
}
function atividadeNoDia(item, data) {
  if (item.data === data) return true;
  if (!item.data_fim && !Recorrencia.regra(item).tipo) return false;
  return Recorrencia.ocorre(item, dataCivilJiesc(data));
}

function hojeCivil() {
  const hoje = new Date();
  return Date.UTC(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());
}

function dataParaAbrirAtividade(item, ocorrencia) {
  if (!Recorrencia.regra(item).tipo) return item.data;
  const indicada = Recorrencia.noDia(item, Recorrencia.dia(ocorrencia));
  return indicada?.data || Recorrencia.proxima(item, hojeCivil())?.data || item.data;
}

function _contarCaracteresUteis(texto, ignorarComandos = false) {
  let valor = String(texto || '');
  if (ignorarComandos) {
    valor = Recorrencia.semComandos(valor).replace(/!(?:halloween|minecraft|chocolate)\b/gi, '');
  }
  return valor.replace(/\s/g, '').length;
}

function formatarLinksDescricao(html, classe) {
  return html.replace(/https?:\/\/[^\s<>"']+/gi, trecho => {
    let url = trecho;
    const pares = { ')': '(', ']': '[', '}': '{' };
    while (url) {
      const fim = url.at(-1);
      const inicio = pares[fim];
      if (inicio && url.split(fim).length > url.split(inicio).length) {
        url = url.slice(0, -1);
      } else if (/[.,!?:;]/.test(fim) && !url.endsWith('&amp;')) {
        url = url.slice(0, -1);
      } else break;
    }
    return '<a class="' + classe + '" href="' + url + '" target="_blank" rel="noopener noreferrer">' +
      url + '</a>' + trecho.slice(url.length);
  });
}

// A Vexa precisa receber a expressão inteira em um único peso para compô-la.
// Os dois pesos têm os mesmos avanços. Cada um pinta só os trechos que lhe cabem.
const formulaVexa = /\([^()<>\n]+\)\/{1,2}\([^()<>\n]+\)|(?:[∑∏∫][⌄^]\([^()<>\n]+\)[⌄^]|lim⌄|[√∛∜^⌄ˆ¯→↔])\([^()<>\n]+\)/gu;

function acompanharLigaduras(campo) {
  let anterior = '';
  function atualizar() {
    const formulas = campo.value.match(formulaVexa)?.join('\n') || '';
    if (formulas === anterior) return;
    anterior = formulas;
    // Na digitação incremental, o Chromium pode recalcular só o último
    // caractere. Recompõe a fórmula sem reescrever o valor ou perder o undo.
    campo.classList.toggle('recompor-formula');
  }
  campo.addEventListener('input', atualizar);
  atualizar();
}

function formatarNegritoDescricao(html, editor = false) {
  if (!html.includes('**')) return html;
  const classe = editor ? 'texto-negrito-descricao' : 'texto-negrito';
  const marca = editor ? '<span class="asterisco-preview">**</span>' : '';
  const comum = trecho => trecho.replace(/\*\*(.*?)\*\*/g, (_, valor) =>
    marca + '<span class="' + classe + '">' + valor + '</span>' + marca);
  let saida = '', inicio = 0;
  for (const {0: formula, index} of html.matchAll(formulaVexa)) {
    const partes = formula.split('**');
    if (partes.length < 3 || partes.length % 2 === 0 || /https?:\/\//i.test(formula)) continue;
    // Uma fração pronta como ½ tem um único glifo. A folga fina mantém
    // numerador e denominador independentes quando só um está em negrito.
    const fracaoSimples = !editor && /^\(\d\)\/\(\d\)$/.test(partes.join(''));
    let normal = '', forte = '';
    for (const [i, trecho] of partes.entries()) {
      if (editor && i) {
        normal += marca;
        forte += '<span class="formula-oculta" data-vexa="**"></span>';
      }
      const valor = fracaoSimples ? trecho.replace(')/(', '\u2009)/(') : trecho;
      const texto = fracaoSimples ? valor.replace('\u2009', '<span data-vexa="&#8201;"></span>') : valor;
      normal += i % 2 ? '<span class="formula-oculta">' + texto + '</span>' : texto;
      forte += '<span' + (i % 2 ? '' : ' class="formula-oculta"') +
        ' data-vexa="' + valor.replace(/"/g, '&quot;') + '"></span>';
    }
    saida += comum(html.slice(inicio, index)) +
      '<span class="formula-mista"><span>' + normal + '</span>' +
      '<span class="' + classe + '" aria-hidden="true">' + forte + '</span></span>';
    inicio = index + formula.length;
  }
  return saida + comum(html.slice(inicio));
}

function formatarTextoDescricao(texto) {
  if (!texto || typeof texto !== 'string') return '';
  let s = Recorrencia.semComandos(texto)
    .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  s = formatarNegritoDescricao(s);
  s = formatarLinksDescricao(s, 'texto-link');
  s = s.replace(/\n/g,'<br>');
  return s;
}

function formatarDataParaComparacao(dia, mes, ano) {
  return `${String(dia).padStart(2,'0')}/${String(mes+1).padStart(2,'0')}/${ano}`;
}


const nomesTons = [
  'azul','roxo','rosa','vermelho','ciano','musgo',
  'cinza','laranja','marinho','verde','marrom','amarelo'
];

// O tema é do documento. Montar ou desmontar o painel não deve reaplicá-lo.
const temaQuadro = (() => {
  const root = document.documentElement;
  const sistema = matchMedia('(prefers-color-scheme: dark)');
  const reduzir = matchMedia('(prefers-reduced-motion: reduce)');
  const folha = document.createElement('style');
  folha.id = 'cfg-tema-escuro';
  document.head.appendChild(folha);

  const _DARK_VARS = `
    --cor-fundo:              18, 18, 22;
    --cor-letra:              210, 220, 235;
    --cor-letra-apagada:      120, 132, 148;
    --cor-sombra-apagada:     0, 0, 0;
    --cor-branco:             255, 255, 255;
    --cor-branco-fraco:       30, 32, 40;
    --cor-branco-claro:       26, 28, 35;
    --cor-branco-medio:       22, 24, 30;
    --cor-branco-escuro:      60, 68, 82;
    --cor-cinza-borda:        22, 22, 27;
    --cor-icone-senha:        90, 100, 115;
    --cor-cinza-fundo:        15, 16, 20;
    --cor-relevo-claro:       26, 28, 35;
    --cor-relevo-material:    23, 25, 30;
    --cor-fill-drive:         51, 41, 24;
    --cor-inset-escuro:       0, 0, 0;
    --cor-inset-claro:        80, 100, 130;
    --cor-overlay-escuro:     0, 0, 0;
    --cor-overlay-calendario: 0, 0, 0;
    --tom-azul-escuro:        30, 100, 200;
    --tom-azul-claro:         70, 145, 255;
    --tom-roxo-escuro:        140, 75, 170;
    --tom-roxo-claro:         165, 115, 220;
    --tom-rosa-escuro:        220, 85, 175;
    --tom-rosa-claro:         240, 120, 210;
    --tom-vermelho-escuro:    170, 45, 30;
    --tom-vermelho-claro:     220, 80, 65;
    --tom-ciano-escuro:       0, 165, 175;
    --tom-ciano-claro:        30, 200, 215;
    --tom-musgo-escuro:       80, 115, 85;
    --tom-musgo-claro:        100, 165, 155;
    --tom-cinza-escuro:       120, 120, 125;
    --tom-cinza-claro:        170, 170, 175;
    --tom-laranja-escuro:     230, 120, 55;
    --tom-laranja-claro:      255, 165, 115;
    --tom-marinho-escuro:     20, 70, 155;
    --tom-marinho-claro:      40, 105, 200;
    --tom-verde-escuro:       80, 175, 95;
    --tom-verde-claro:        100, 210, 145;
    --tom-marrom-escuro:      170, 85, 35;
    --tom-marrom-claro:       190, 135, 95;
    --tom-amarelo-escuro:     235, 145, 10;
    --tom-amarelo-claro:      255, 195, 30;
    --cor-erro-claro:         55, 18, 18;
    --text-shadow-apagado:    -1.5px 2px 2px rgba(var(--cor-inset-claro), 0.2);
    --text-shadow-letra:       1.5px 1.5px 2px rgba(var(--cor-sombra-apagada), 0.45);
    --text-shadow-branco:      0 0 3px rgba(var(--cor-branco-claro), 0.4);
  `;
  const _DARK_DIA_VARS = `
    .dia-prova   { --rgb1: var(--cor-prova-claro) !important;         --rgb2: var(--cor-prova) !important; }
    .dia-teste   { --rgb1: var(--cor-teste-claro) !important;         --rgb2: var(--cor-teste) !important; }
    .dia-projeto { --rgb1: var(--cor-projeto-claro) !important;       --rgb2: var(--cor-projeto) !important; }
    .dia-tarefa  { --rgb1: var(--cor-tarefa-claro) !important;        --rgb2: var(--cor-tarefa) !important; }
    .dia-evento { --rgb1: var(--cor-evento-claro) !important; --rgb2: var(--cor-evento) !important; }
  `;
  const cssEscuro = ':root {' + _DARK_VARS + '} ' + _DARK_DIA_VARS;

  function ler(chave, total) {
    try {
      const n = Number(localStorage.getItem(chave));
      if (Number.isInteger(n) && n >= 0 && n < total) return n;
    } catch {}
    return 0;
  }

  let modo = ler('cfg-modo-tema', 3);
  let cor = ler('cfg-cor-paleta', nomesTons.length);
  const usarEscuro = () => modo === 2 || (modo === 1 && sistema.matches);
  let escuro = usarEscuro();
  let transicao = null;
  let fimSimples;

  function vincularCor() {
    const tom = 'var(--tom-' + window.corPersonalizada.nome(nomesTons[cor]);
    root.style.setProperty('--cor-principal-escuro', tom + '-escuro)');
    root.style.setProperty('--cor-principal-claro', tom + '-claro)');
  }

  function atualizarCristal(imediato) {
    if (!window.atualizarCorCristal || root.dataset.paletaArcoiris) return;
    const estilo = getComputedStyle(root);
    const lerTom = nome => estilo.getPropertyValue(nome).split(',').map(Number);
    window.atualizarCorCristal(lerTom('--cor-principal-escuro'), lerTom('--cor-principal-claro'), imediato);
  }

  function selecionarCor(indice) {
    cor = indice;
    try { localStorage.setItem('cfg-cor-paleta', String(cor)); } catch {}
    vincularCor();
    atualizarCristal(false);
    atualizarFavicon(cor);
  }

  function trocar(mover) {
    const destino = usarEscuro();
    const animar = !reduzir.matches && !document.hidden;
    transicao?.skipTransition();
    transicao = null;
    delete root.dataset.trocaTema;
    if (escuro === destino) {
      mover?.(animar, false);
      return;
    }

    // Atualiza as cores de uma vez. A fusão das duas telas fica no compositor.
    const aplicar = capturar => {
      mover?.(animar, capturar);
      escuro = destino;
      folha.textContent = escuro ? cssEscuro : '';
      atualizarCristal(capturar || !animar);
    };

    finalizarTrocaCor();
    if (!animar || !document.startViewTransition) {
      root.dataset.trocaTema = animar ? 'simples' : 'imediata';
      aplicar(false);
      clearTimeout(fimSimples);
      fimSimples = setTimeout(() => delete root.dataset.trocaTema, animar ? 320 : 0);
      return;
    }

    clearTimeout(fimSimples);
    root.dataset.trocaTema = 'inicio';
    const atual = document.startViewTransition(() => {
      if (transicao !== atual) return;
      root.dataset.trocaTema = 'captura';
      aplicar(true);
    });
    transicao = atual;
    atual.ready.then(() => {
      if (transicao === atual) root.dataset.trocaTema = 'animando';
    }, () => {}); // skipTransition rejeita ready quando há outra seleção.
    atual.finished.finally(() => {
      if (transicao !== atual) return;
      transicao = null;
      delete root.dataset.trocaTema;
    });
  }

  if (escuro) folha.textContent = cssEscuro;
  vincularCor();
  sistema.addEventListener('change', () => { if (modo === 1) trocar(); });
  return {
    get modo() { return modo; },
    get cor() { return cor; },
    selecionarCor,
    selecionarModo(novo, mover) {
      modo = novo;
      try { localStorage.setItem('cfg-modo-tema', String(modo)); } catch {}
      trocar(mover);
    }
  };
})();

/* ══════════════════════════════════════════════════════════
   Favicon — usa --cor-principal-escuro e --cor-principal-claro
   ══════════════════════════════════════════════════════════ */
function atualizarFavicon(idxOverride) {
  const _TOMS = {
    azul:      ['10,80,165',  '0,110,205',  '30,100,200', '70,145,255' ],
    roxo:      ['119,55,145', '129,85,185', '140,75,170', '165,115,220'],
    rosa:      ['215,70,160', '225,100,200','220,85,175', '240,120,210'],
    vermelho:  ['135,25,5',   '195,55,45',  '170,45,30',  '220,80,65'  ],
    ciano:     ['0,135,145',  '10,165,185', '0,165,175',  '30,200,215' ],
    musgo:     ['65,90,70',   '80,135,130', '80,115,85',  '100,165,155'],
    cinza:     ['65,65,65',   '115,115,115','120,120,125','170,170,175'],
    laranja:   ['220,100,45', '240,145,105','230,120,55', '255,165,115'],
    marinho:   ['0,50,125',   '10,80,165',  '20,70,155',  '40,105,200' ],
    verde:     ['70,150,80',  '80,180,120', '80,175,95',  '100,210,145'],
    marrom:    ['145,65,20',  '160,110,80', '170,85,35',  '190,135,95' ],
    amarelo:   ['220,120,0',  '250,170,10', '235,145,10', '255,195,30' ],
  };

  let nome = 'azul';
  try {
    const _n = (idxOverride !== undefined) ? idxOverride : parseInt(localStorage.getItem('cfg-cor-paleta'), 10);
    if (!isNaN(_n) && _n >= 0 && _n < nomesTons.length) nome = nomesTons[_n];
  } catch(e) {}

  const dark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  const [el, cl, ed, cd] = window.corPersonalizada.favicon(nome, _TOMS[nome]);
  const escuro = dark ? ed : el;
  const claro  = dark ? cd : cl;

  const svg =
    `<svg xmlns='http://www.w3.org/2000/svg' viewBox='30 30 160 160'>` +
    `<path d='M 50,110 A 60,60 0 1 1 110,170' fill='none' stroke='rgb(${escuro})' stroke-width='28' stroke-linecap='round'/>` +
    `<path d='M 110,50 A 60,60 0 0 1 170,110' fill='none' stroke='rgb(${claro})' stroke-width='34' stroke-linecap='round'/>` +
    `<circle cx='110' cy='170' r='17' fill='rgb(${claro})'/>` +
    `<circle cx='110' cy='110' r='17' fill='rgb(${escuro})'/>` +
    `</svg>`;

  let link = document.querySelector("link[rel='icon']");
  if (!link) { link = document.createElement('link'); link.rel = 'icon'; document.head.appendChild(link); }
  link.type = 'image/svg+xml';
  link.href = 'data:image/svg+xml,' + encodeURIComponent(svg);

  let metaTheme = document.querySelector("meta[name='theme-color']");
  if (!metaTheme) {
    metaTheme = document.createElement('meta');
    metaTheme.name = 'theme-color';
    document.head.appendChild(metaTheme);
  }
  const fundoClaro = '221, 221, 221';
  const fundoEscuro = '18, 18, 22';
  metaTheme.content = `rgb(${dark ? fundoEscuro : fundoClaro})`;
}

/* Atualiza favicon quando o modo do sistema mudar */
window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => atualizarFavicon());
atualizarFavicon();


/* ══════════════════════════════════════════════════════════
   Modal de login da SALA — autentica contra o banco de dados
   Fecha apenas com código válido no Supabase (tabela salas)
   ══════════════════════════════════════════════════════════ */
(function inicializarModalSala() {
  const overlay   = document.getElementById('modal-login-sala');
  const campoCod  = document.getElementById('campo-codigo-sala');
  const btnEntrar = document.getElementById('botao-entrar-sala');

  /* ── Restaura sala salva no localStorage (persiste entre sessões) ── */
  (function restaurarSalaSalva() {
    try {
      const salva = localStorage.getItem('salaAtual');
      if (!salva) return;
      const sala = JSON.parse(salva);
      if (!sala || !sala.id) return;
      window._salaAtual       = sala;
      window._codigoSalaAtual = sala.codigo;
      if (overlay) {
        overlay.classList.remove('aberto');
        overlay.style.pointerEvents = 'none';
      }
    } catch(e) {}
  })();

  /* ── Typewriter no título do modal da sala ── */
  (function iniciarTypewriterSala() {
    const el = document.getElementById('titulo-login-sala-dinamico');
    if (!el) return;
    const h2     = document.createElement('h2');
    const cursor = document.createElement('span');
    cursor.textContent = '|';
    el.appendChild(h2);
    el.appendChild(cursor);

    const palavras = ['bem-vindo!', 'qual é o código?', 'acesso à sala'];
    const escrever = criarEscritaTituloLogin(h2);
    let iP = 0, iC = 0, apagando = false;

    function tick() {
      const p = palavras[iP];
      if (!apagando) {
        escrever(p.slice(0, ++iC));
        if (iC === p.length) { apagando = true; setTimeout(tick, 2200); return; }
        setTimeout(tick, 65);
      } else {
        escrever(p.slice(0, --iC));
        if (iC === 0) { apagando = false; iP = (iP + 1) % palavras.length; setTimeout(tick, 450); return; }
        setTimeout(tick, 38);
      }
    }
    setTimeout(tick, 500);
  })();

  function mostrarErro(mensagem) {
    campoCod.classList.add('login-erro');
    campoCod.setAttribute('aria-invalid', 'true');
    document.getElementById('mensagem-sala').textContent = mensagem;
  }

  function limparErroSala() {
    campoCod.classList.remove('login-erro');
    campoCod.removeAttribute('aria-invalid');
    document.getElementById('mensagem-sala').textContent = '';
  }

  async function tentarEntrar() {
    const codigo = campoCod.value.trim();
    if (!codigo) { mostrarErro('Digite o código da sala.'); return; }

    btnEntrar.disabled = true;
    limparErroSala();

    try {
      const r = await fetch('/api/sala/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ codigo, sala_id: _atividadeNotificacaoPendente?.salaId })
      });
      const json = await r.json();

      if (!r.ok) {
        mostrarErro(r.status === 403 ? 'Código da sala da atividade incorreto.' :
          r.status >= 500 ? 'Serviço indisponível. Tente novamente.' : 'Código inválido.');
        return;
      }


      /* Código correto — salva sala e fecha o modal */
      window._salaAtual = { id: json.id, nome: json.nome, codigo: json.codigo };
      window._codigoSalaAtual = json.codigo; // compatibilidade com código existente

      try { localStorage.setItem('salaAtual', JSON.stringify(window._salaAtual)); } catch(e) {}

      // Uma notificação também pode levar a outra sala sem passar pelas configurações.
      if (sessao && _atividadeNotificacaoPendente) {
        const { atividadeId, salaId, ocorrencia } = _atividadeNotificacaoPendente;
        const params = new URLSearchParams({ atividade: atividadeId, sala: salaId });
        if (ocorrencia) params.set('ocorrencia', ocorrencia);
        location.replace('/calendario?' + params);
        return;
      }

      overlay.classList.remove('aberto');
      overlay.style.pointerEvents = 'none';

      // Um link pendente assume a navegação antes de carregar a aba padrão.
      if (document.dispatchEvent(new Event('sala-identificada', { cancelable: true }))) {
        const aba = document.querySelector('.nav-btn.active');
        if (aba) await renderAbaAtiva(aba.id);
      }
      _sincronizarEstadoNotificacoesEmSegundoPlano();
      if (_atividadeNotificacaoPendente) _abrirAtividadeNotificacaoPendente();

    } catch (e) {
      mostrarErro('Erro de conexão. Tente novamente.');
      console.error('[sala-login]', e);
    } finally {
      btnEntrar.disabled = false;
    }
  }

  btnEntrar.addEventListener('click', tentarEntrar);
  campoCod.addEventListener('keydown', e => { if (e.key === 'Enter') tentarEntrar(); });
  campoCod.addEventListener('input', limparErroSala);
  campoCod.addEventListener('focus', limparErroSala);
})();

/* ══════════════════════════════════════════════════════════
   Nomes das abas por botão
   btn-add omitido aqui — é adicionado dinamicamente após login
   ══════════════════════════════════════════════════════════ */
const nomesAbas = {
  'bnt-proximo':    { nome: 'atividades próximas', id: 'aba-notas'      },
  'btn-calendario': { nome: 'calendário',          id: 'aba-calendario' },
  'btn-material':   { nome: 'materiais extras',    id: 'aba-pasta'      },
  'btn-config':   { nome: 'configurações',       id: 'aba-filtros'    },
};

// Referência pela classe fixa — não perde o elemento quando o id muda
const abaNome = document.querySelector('.aba-nome');

let sequenciaNomeAba=0;
let animacaoNomeAba=null;
let nomeAbaInicializado=false;
let ultimoIdNomeAba=null;
async function atualizarNomeAba(btnId, sentidoAtividade) {
  if(!nomesAbas[btnId])return;
  const ordem=[...document.querySelectorAll('.nav-btn')].map(el=>el.id);
  const sentido=sentidoAtividade ?? (ordem.indexOf(btnId)>=ordem.indexOf(ultimoIdNomeAba)?1:-1);
  ultimoIdNomeAba=btnId;
  const seq=++sequenciaNomeAba;
  animacaoNomeAba?.cancel();
  if(!nomeAbaInicializado || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    nomeAbaInicializado=true; atualizarNomeAbaSemTransicao(btnId); return;
  }
  animacaoNomeAba=abaNome.animate([{opacity:1,translate:'0px'},{opacity:0,translate:(sentido*12)+'px'}],{duration:120,easing:'ease-in',fill:'both'});
  await animacaoNomeAba.finished.catch(()=>{});
  if(seq!==sequenciaNomeAba)return;
  atualizarNomeAbaSemTransicao(btnId);animacaoNomeAba.cancel();
  animacaoNomeAba=abaNome.animate([{opacity:0,translate:(-sentido*12)+'px'},{opacity:1,translate:'0px'}],{duration:220,easing:'ease-out'});
}

function posicaoFormularioSalvo() {
  const sala = window._salaAtual?.id, usuario = sessao?.id;
  const id = window.rascunhosAtividade.edicaoPendente(sala, usuario);
  return window.rascunhosAtividade.abrir(sala, usuario, id && {id})?.posicao()
    ?? {total:1, indice:0, edicao:id};
}

function acaoFormulario(edicao) {
  return edicao ? 'editar' : 'adicionar';
}

function atualizarBotaoFormulario(edicao) {
  if (!sessao) return;
  btnAdd.dataset.dica = acaoFormulario(edicao);
  btnAdd.setAttribute('aria-label', edicao ? 'Editar tarefa' : 'Adicionar tarefa');
}

function subtituloAtividade(total, indice, edicao) {
  return total > 1 ? 'atividade ' + (indice + 1) : acaoFormulario(edicao);
}

function subtituloFormulario() {
  const atual = document.getElementById('formu')?.dataset.subtitulo;
  if (atual) return atual;
  // A animação do título pode chegar antes do formulário e dos anexos.
  const {total, indice, edicao} = posicaoFormularioSalvo();
  return subtituloAtividade(total, indice, edicao);
}

function atualizarNomeAbaSemTransicao(btnId) {
  const aba = nomesAbas[btnId];
  if (aba !== undefined) {
    const subtitulo = aba.id === 'aba-adicionar' && subtituloFormulario();
    abaNome.textContent = subtitulo || aba.nome;
    abaNome.id = aba.id;
  }
}


/* ══════════════════════════════════════════════════════════
   Conteúdo por aba — aluno vs representante
   ══════════════════════════════════════════════════════════ */
const conteudoAbas = {
  'btn-calendario': {
    aluno:         () => renderCalendarioAluno(),
    representante: () => renderCalendarioRepre(),
  },
  'bnt-proximo': {
    aluno:         () => renderAtividadesAluno(),
    representante: () => renderAtividadesRepre(),
  },
  'btn-material': {
    aluno:         () => renderMateriaisAluno(),
    representante: () => renderMateriaisRepre(),
  },
  'btn-config': {
    aluno:         () => renderConfigAluno(),
    representante: () => renderConfigRepre(),
  },
};

// conteudo-tipo é sempre remontado ao trocar de aba

// Flag compartilhada: indica se #conteudo-tipo está realmente visível.
// Usada pelas animações contínuas (relógio/globo de materiais) para
// pausar o trabalho pesado quando algo cobre o conteúdo sem desmontá-lo
// (ex: um modal), além do caso normal de troca de aba (que já para
// sozinho via isConnected, pois limparConteudo() desmonta os nós).
let conteudoTipoVisivel = true;

function mostrarConteudo() {
  conteudoTipo.style.opacity = '1';
  conteudoTipo.style.pointerEvents = 'auto';
  conteudoTipoVisivel = true;
}

function esconderConteudo() {
  conteudoTipo.style.opacity = '0';
  conteudoTipo.style.pointerEvents = 'none';
  conteudoTipoVisivel = false;
}

function _garantirSalaLogada() {
  if (window._salaAtual) return true;
  const modalSala = document.getElementById('modal-login-sala');
  if (modalSala) {
    modalSala.style.pointerEvents = '';
    modalSala.classList.add('aberto');
  }
  return false;
}

let transicaoPainelAtual = null;
let sequenciaPainel = 0;
let ultimoPainelId = "btn-calendario";
async function renderAbaAtiva(btnId) {
  const ordem=[...document.querySelectorAll('.nav-btn')].map(el=>el.id);
  const sentido=ordem.indexOf(btnId)>=ordem.indexOf(ultimoPainelId)?1:-1;
  ultimoPainelId=btnId;
  return transicionarPainel(() => renderAbaAtivaSemTransicao(btnId), Boolean(conteudoAbas[btnId]), sentido);
}
async function transicionarPainel(renderizar, animarEntrada = true, sentido = 1) {
  const sequencia=++sequenciaPainel;
  // A troca de aba desmonta o dia junto com o calendário.
  if (abaTarefas?.isConnected) {
    await recolherDiaAntesDeNavegar();
    if (sequencia !== sequenciaPainel) return;
  }
  const reduzir=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const painel=conteudoTipo;
  const opacidade=getComputedStyle(painel).opacity;
  const deslocamento=getComputedStyle(painel).translate;
  transicaoPainelAtual?.cancel();
  if (!reduzir && painel.children.length && getComputedStyle(painel).display!=='none') {
    const saida=painel.animate([{opacity:opacidade,translate:deslocamento},{opacity:0,translate:(sentido*12)+'px'}],{duration:120,easing:'ease-in',fill:'both'});
    window.datasAtividade?.recolherHoje(painel,saida.effect.getTiming().duration);
    transicaoPainelAtual=saida;
    await saida.finished.catch(()=>{});
    if(sequencia!==sequenciaPainel) return;
    saida.cancel();
  }
  renderizar();
  if(!reduzir && animarEntrada) {
    const entrada=painel.animate([{opacity:0,translate:(-sentido*12)+'px'},{opacity:1,translate:'0px'}],{duration:220,easing:'ease-out',fill:'both'});
    transicaoPainelAtual=entrada;
    entrada.finished.then(()=>entrada.cancel()).catch(()=>{});
  }
}
function renderAbaAtivaSemTransicao(btnId) {
  if (!_garantirSalaLogada()) return;
  const aba = conteudoAbas[btnId];
  if (!aba) {
    // aba sem conteúdo (ex: btn-add) — esconde sem destruir
    esconderConteudo();
    return;
  }
  const role = sessao ? 'representante' : 'aluno';
  aba[role]();
}

/* ── Implemente o conteúdo de cada aba abaixo ─────────── */
function renderCalendarioAluno() {
  limparConteudo();
  montarCalendario();
  mostrarConteudo();
}
function renderCalendarioRepre()   { renderCalendarioAluno(); }
function renderAtividadesAluno() {
  limparConteudo();
  montarPainelAtividadesProximas();
  mostrarConteudo();
}
function renderAtividadesRepre()   { renderAtividadesAluno(); }
function renderMateriaisAluno()   { limparConteudo(); _renderEstruturaMateriais(); mostrarConteudo(); _carregarDadosMateriais(); }
function renderMateriaisRepre()   { limparConteudo(); _renderEstruturaMateriais(); mostrarConteudo(); _carregarDadosMateriais(); }
function renderConfigAluno()  { limparConteudo(); montarPainelConfig(); mostrarConteudo(); }
function renderConfigRepre() { renderConfigAluno(); }


/* ══════════════════════════════════════════════════════════
   Aba "configurações" — aparência e exibição
   ══════════════════════════════════════════════════════════ */


/* ── Dados dos estados do modo-slider ── */
const _CFG_STATES = [
  {
    main: 'M12,8 A4,4 0 1,1 11.9999,8 Z',
    extras: ['M12 2 L12 4','M12 20 L12 22','M4.93 4.93 L6.34 6.34','M17.66 17.66 L19.07 19.07','M2 12 L4 12','M20 12 L22 12','M6.34 17.66 L4.93 19.07','M19.07 4.93 L17.66 6.34'],
  },
  {
    main: 'M11.017 2.814 A1,1 0 0,1 12.983 2.814 L14.034 8.372 A2,2 0 0,0 15.628 9.966 L21.186 11.017 A1,1 0 0,1 21.186 12.983 L15.628 14.034 A2,2 0 0,0 14.034 15.628 L12.983 21.186 A1,1 0 0,1 11.017 21.186 L9.966 15.628 A2,2 0 0,0 8.372 14.034 L2.814 12.983 A1,1 0 0,1 2.814 11.017 L8.372 9.966 A2,2 0 0,0 9.966 8.372 Z',
    extras: ['M4,18 A2,2 0 1,1 3.9999,18 Z', 'M20 2 L20 6', 'M22 4 L18 4'],
  },
  {
    main: 'M20.985 12.486 A9,9 0 1,1 11.512 3.014 C11.917 2.992 12.129 3.474 11.914 3.817 A6,6 0 0,0 20.182 12.085 C20.526 11.87 21.007 12.081 20.985 12.486 Z',
    extras: ['M20 2 L20 6', 'M22 4 L18 4'],
  },
];

const _CFG_PLUS_V = 'M20 2 L20 6';
const _CFG_PLUS_H = 'M22 4 L18 4';
const _CFG_DOT    = 'M12,12 A0.001,0.001 0 1,1 11.9999,12 Z';
const _CFG_DUR    = 500;

const _cfgEaseInOut = t => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
const _cfgEaseIn    = t => t * t * t;
const _cfgEaseOut   = t => 1 - Math.pow(1 - t, 3);

function _cfgHasPlus(idx)    { return _CFG_STATES[idx].extras.includes(_CFG_PLUS_V); }
function _cfgNakedExtras(idx){ return _CFG_STATES[idx].extras.filter(d => d !== _CFG_PLUS_V && d !== _CFG_PLUS_H); }

// Amostra os três contornos em pequenas parcelas, fora do clique. A biblioteca
// aceita esses pontos diretamente, sem medir cada curva a cada troca de modo.
const contornosModo = new Map();
function prepararContornosModo() {
  if (contornosModo.size) return;
  const caminho = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  const agendar = (window.requestIdleCallback || window.requestAnimationFrame).bind(window);
  let indice = 0;
  function preparar() {
    const d = _CFG_STATES[indice].main;
    caminho.setAttribute('d', d);
    const comprimento = caminho.getTotalLength();
    const total = Math.ceil(comprimento * 2);
    const pontos = [];
    function medir() {
      const fim = performance.now() + 3;
      do {
        const p = caminho.getPointAtLength(comprimento * pontos.length / total);
        pontos.push([p.x, p.y]);
      } while (pontos.length < total && performance.now() < fim);
      if (pontos.length < total) return agendar(medir);
      contornosModo.set(d, pontos);
      if (++indice < _CFG_STATES.length) agendar(preparar);
    }
    medir();
  }
  agendar(preparar);
}

const interpolacoesModo = new Map();
function _cfgSafeInterp(a, b) {
  const chave = a + '|' + b;
  if (!interpolacoesModo.has(chave)) {
    if (typeof flubber === 'undefined') return t => t < .5 ? a : b;
    try {
      const inicio = contornosModo.get(a) || a;
      const fim = contornosModo.get(b) || b;
      interpolacoesModo.set(chave, flubber.interpolate(inicio, fim, { maxSegmentLength: 1 }));
    } catch { return t => t < .5 ? a : b; }
  }
  return interpolacoesModo.get(chave);
}

/* ── Montagem do painel de configurações ── */
// Durante a troca da paleta, só as propriedades visuais de cor usam um tempo comum.
const finalizarTrocaCor = (() => {
  const root=document.documentElement;
  let fim=0;
  const estilo=document.createElement('style');estilo.id='transicoes-cor-paleta';
  const cores=['color','background-color','border-color','outline-color','fill','stroke','text-shadow','box-shadow','filter'];
  const ajustes=new Map();
  function completar(){
    document.querySelectorAll('body,body *').forEach(el=>{
      if(ajustes.has(el)||['SCRIPT','STYLE','LINK'].includes(el.tagName))return;
      const s=getComputedStyle(el),props=s.transitionProperty.split(',').map(p=>p.trim()),tempos=s.transitionDuration.split(',').map(p=>p.trim());
      const sincronizado=cores.every(cor=>{const i=props.lastIndexOf(cor);return i>=0&&tempos[i%tempos.length]==='0.3s';});
      if(sincronizado)return;
      const original=el.style.getPropertyValue('transition'),prioridade=el.style.getPropertyPriority('transition');
      const valor=(s.transitionProperty==='none'?'':s.transition+', ')+cores.map(p=>p+' .3s ease').join(',');
      el.style.setProperty('transition',valor,'important');ajustes.set(el,{original,prioridade,aplicado:el.style.getPropertyValue('transition')});
    });
  }
  function restaurar(){ajustes.forEach((a,el)=>{if(el.style.getPropertyValue('transition')!==a.aplicado)return;if(a.original)el.style.setProperty('transition',a.original,a.prioridade);else el.style.removeProperty('transition');});ajustes.clear();}
  new MutationObserver(()=>{if(root.hasAttribute('data-trocando-cor'))completar();}).observe(document.body,{childList:true,subtree:true});
  function seletores(texto){let nivel=0,inicio=0;const partes=[];for(let i=0;i<texto.length;i++){if(texto[i]==='('||texto[i]==='[')nivel++;else if(texto[i]===')'||texto[i]===']')nivel--;else if(texto[i]===','&&!nivel){partes.push(texto.slice(inicio,i));inicio=i+1;}}partes.push(texto.slice(inicio));return partes;}
  function regras(lista){return [...lista].map(regra=>{
    if(regra.selectorText&&regra.style?.getPropertyValue('transition')){
      const original=regra.style.getPropertyValue('transition');
      const prioridade=regra.style.getPropertyPriority('transition')?' !important':'';
      const seletor=seletores(regra.selectorText).map(s=>':root[data-trocando-cor] '+s.trim()).join(',');
      return `${seletor}{transition:${original==='none'?'':original+', '}${cores.map(p=>p+' .3s ease').join(',')}${prioridade};}`;
    }
    if(regra.cssRules&&regra.conditionText)return `${regra.cssText.slice(0,regra.cssText.indexOf('{'))}{${regras(regra.cssRules)}}`;
    return '';
  }).join('\n');}
  function finalizarTrocaCor() {
    if (!root.hasAttribute('data-trocando-cor')) return;
    clearTimeout(fim);
    delete root.dataset.trocandoCor;
    restaurar();
  }
  window._sincronizarTrocaCor=()=>{
    if(!estilo.isConnected){estilo.textContent=[...document.styleSheets].map(sheet=>{try{return regras(sheet.cssRules);}catch{return '';}}).join('\n');document.head.append(estilo);}
    root.dataset.trocandoCor='';clearTimeout(fim);completar();
    fim=setTimeout(()=>{if(!root.dataset.paletaArcoiris) finalizarTrocaCor();},500);
  };
  document.addEventListener('click',e=>{if(e.target.closest?.('[id^="cfg-esfera-"]'))window._sincronizarTrocaCor();},true);
  return finalizarTrocaCor;
})();

// Easter egg da paleta: todas as cores, seguidas de três segundos de espera.
(() => {
  const visitadas = new Set();
  let espera = 0, ciclo = 0;
  const root = document.documentElement;
  const rgb = (h, s, l) => {
    const a = s * Math.min(l, 1 - l);
    return [0, 8, 4].map(n => {
      const k = (n + h / 30) % 12;
      return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
    });
  };
  function aoEscolherCor(e) {
    const esfera = e.target.closest?.('[id^="cfg-esfera-"]');
    if (!esfera) return;
    clearTimeout(espera);
    if (ciclo) {
      clearInterval(ciclo); ciclo = 0; visitadas.clear();
      delete root.dataset.paletaArcoiris;
      return;
    }
    visitadas.add(esfera.id);
    const esferas = [...document.querySelectorAll('[id^="cfg-esfera-"]')];
    if (!esferas.length || !esferas.every(el => visitadas.has(el.id))) return;
    espera = setTimeout(() => {
      visitadas.clear(); root.dataset.paletaArcoiris = 'ativo';window._sincronizarTrocaCor();
      const inicio = performance.now();
      const estilo = getComputedStyle(root);
      const origem = ['--cor-principal-escuro', '--cor-principal-claro'].map(nome => estilo.getPropertyValue(nome).split(',').map(Number));
      const pintar = () => {
        if (document.hidden) return;
        const tempo = performance.now() - inicio, h = (tempo / 60) % 360;
        const entrada = Math.min(1, tempo / 600);
        const cores = [rgb(h, .78, .36), rgb(h, .85, .52)].map((cor, i) => cor.map((v, j) => Math.round(origem[i][j] + (v - origem[i][j]) * entrada)));
        root.style.setProperty('--cor-principal-escuro', cores[0].join(', '));
        root.style.setProperty('--cor-principal-claro', cores[1].join(', '));
        window.atualizarCorCristal?.(cores[0], cores[1]);
      };
      pintar(); ciclo = setInterval(pintar, 80);
    }, 3000);
  }
  document.addEventListener('click', aoEscolherCor);
  document.addEventListener('cor-aplicada', aoEscolherCor);
})();

function montarPainelConfig() {
  const NS   = 'http://www.w3.org/2000/svg';

  // A ordem visual é independente dos índices salvos em cfg-cor-paleta.
  const ORDEM_PALETA = [
    0, 1,  2,  3,  // azul, roxo, rosa, vermelho
    4, 9, 11,  7,  // ciano, verde, amarelo, laranja
    8, 5,  6, 10,  // marinho, musgo, cinza, marrom
  ];

  // ── HTML dos dois blocos ──
  conteudoTipo.innerHTML = `
    <div class="container-configurar">

      <!-- Aparência -->
      <div class="tema-container-aparencia">
        <h2 class="texto-config">Aparência:</h2>
        <div class="modo-slider" id="cfg-modo-slider">
          ${[0,1,2].map(i => `
          <span class="icone-modo" id="cfg-icone-${i}" data-cfg-idx="${i}">
            <svg viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round">
              <g id="cfg-static-g-${i}" fill="none"></g>
            </svg>
          </span>`).join('')}
          <div class="modo-atual" id="cfg-modo-atual">
            <svg viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round">
              <g id="cfg-anim-g" fill="none"></g>
            </svg>
          </div>
        </div>
        <div class="painel-cor">
          ${ORDEM_PALETA.filter(i => i !== 6).concat(6).map(i => `
          <span class="painel-cor-esfera" id="cfg-esfera-${i}" data-cfg-esfera="${i}"></span>`).join('')}
        </div>
      </div>

      <!-- Exibição -->
      <div class="tema-container-exibicao">
        <h2 class="texto-config">Exibição:</h2>
        <div class="painel-exibir" role="group" aria-label="Prioridades exibidas">
          <button id="exibir-baixa" data-prioridade="baixa">baixa</button>
          <button id="exibir-alta" data-prioridade="alta">alta</button>
        </div>
      </div>

    </div>
  `;

  // ── Ícones estáticos ──
  [0,1,2].forEach(idx => {
    const g = document.getElementById(`cfg-static-g-${idx}`);
    if (!g) return;
    const mk = d => { const p = document.createElementNS(NS,'path'); p.setAttribute('d',d); p.setAttribute('fill','none'); g.appendChild(p); };
    mk(_CFG_STATES[idx].main);
    if (_cfgHasPlus(idx)) { mk(_CFG_PLUS_V); mk(_CFG_PLUS_H); }
    _cfgNakedExtras(idx).forEach(mk);
  });

  // ── Pool animado ──
  const animG = document.getElementById('cfg-anim-g');
  const pool  = Array.from({ length: 12 }, () => {
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('fill', 'none');
    p.setAttribute('opacity', '0');
    animG.appendChild(p);
    return p;
  });

  const setP = (i, d, op) => {
    pool[i].setAttribute('d', d || '');
    pool[i].setAttribute('opacity', op != null ? String(op) : '0');
  };

  function applyStatic(idx) {
    pool.forEach(p => { p.setAttribute('d',''); p.setAttribute('opacity','0'); });
    setP(0, _CFG_STATES[idx].main, 1);
    const sp = _cfgHasPlus(idx);
    setP(1, _CFG_PLUS_V, sp ? 1 : 0);
    setP(2, _CFG_PLUS_H, sp ? 1 : 0);
    _cfgNakedExtras(idx).forEach((d,i) => setP(3+i, d, 1));
  }

  // ── Indicador ──
  const indicatorEl = document.getElementById('cfg-modo-atual');
  function positionIndicator(idx, animate) {
    const iconEl = document.getElementById(`cfg-icone-${idx}`);
    const top = iconEl.offsetTop + (iconEl.offsetHeight - indicatorEl.offsetHeight) / 2;

    indicatorEl.style.transition = animate
      ? 'top 0.5s cubic-bezier(0.4,0,0.2,1)'
      : 'none';

    indicatorEl.style.top = top + 'px';
  }

  // ── Morfismo ──
  let cfgCurrent = temaQuadro.modo, cfgGen = 0;

  function animateMorph(from, to, gen) {
    const mainInterp  = _cfgSafeInterp(_CFG_STATES[from].main, _CFG_STATES[to].main);
    const fromExtras  = _cfgNakedExtras(from), toExtras = _cfgNakedExtras(to);
    const fromHasP = _cfgHasPlus(from), toHasP = _cfgHasPlus(to);
    const cvV = fromHasP && !toHasP ? _cfgSafeInterp(_CFG_PLUS_V, _CFG_DOT) : null;
    const cvH = fromHasP && !toHasP ? _cfgSafeInterp(_CFG_PLUS_H, _CFG_DOT) : null;
    const evV = !fromHasP && toHasP ? _cfgSafeInterp(_CFG_DOT, _CFG_PLUS_V) : null;
    const evH = !fromHasP && toHasP ? _cfgSafeInterp(_CFG_DOT, _CFG_PLUS_H) : null;
    const collapseI = fromExtras.map(d => _cfgSafeInterp(d, _CFG_DOT));
    const expandI   = toExtras.map(d => _cfgSafeInterp(_CFG_DOT, d));

    pool.forEach(p => { p.setAttribute('opacity','0'); p.setAttribute('d',''); });
    pool[0].setAttribute('opacity','1');
    fromExtras.forEach((d,i) => setP(3+i, d, 1));
    if (fromHasP) { setP(1, _CFG_PLUS_V, 1); setP(2, _CFG_PLUS_H, 1); }

    const start = performance.now();
    function frame(now) {
      if (gen !== cfgGen || !indicatorEl.isConnected) return;
      const raw = Math.min((now - start) / _CFG_DUR, 1);
      const t   = _cfgEaseInOut(raw);
      setP(0, mainInterp(t), 1);

      if (fromHasP && toHasP)   { setP(1, _CFG_PLUS_V, 1); setP(2, _CFG_PLUS_H, 1); }
      else if (fromHasP) { const lt = Math.min(raw/0.65,1), op = 1-_cfgEaseIn(lt); setP(1, cvV(_cfgEaseIn(lt)), op); setP(2, cvH(_cfgEaseIn(lt)), op); }
      else if (toHasP)   { const lt = Math.max(0,(raw-0.35)/0.65), op = _cfgEaseOut(lt); setP(1, evV(_cfgEaseOut(lt)), op); setP(2, evH(_cfgEaseOut(lt)), op); }

      fromExtras.forEach((d,i) => { const lt = Math.min(raw/0.65,1); setP(3+i, collapseI[i](_cfgEaseIn(lt)), 1-_cfgEaseIn(lt)); });
      toExtras.forEach((d,i)   => { const lt = Math.max(0,(raw-0.35)/0.65); setP(3+fromExtras.length+i, expandI[i](_cfgEaseOut(lt)), _cfgEaseOut(lt)); });

      if (raw < 1) requestAnimationFrame(frame);
      else applyStatic(to);
    }
    requestAnimationFrame(frame);
  }

  function selectState(next) {
    if (next === cfgCurrent) return;
    const prev = cfgCurrent;
    const gen = ++cfgGen;
    cfgCurrent = next;
    document.querySelectorAll('[data-cfg-idx]').forEach(el => {
      el.setAttribute('aria-pressed', String(Number(el.dataset.cfgIdx) === next));
    });
    temaQuadro.selecionarModo(next, (animar, captura) => {
      if (!indicatorEl.isConnected || gen !== cfgGen) return;
      positionIndicator(next, animar && !captura);
      if (animar) animateMorph(prev, next, gen);
      else applyStatic(next);
    });
  }

  function initSlider() {
    applyStatic(cfgCurrent);
    positionIndicator(cfgCurrent, false);
    [0,1,2].forEach(i => {
      const controle = document.getElementById('cfg-icone-' + i);
      habilitarBotao(controle, ['Modo claro', 'Tema do sistema', 'Modo escuro'][i]);
      controle.setAttribute('aria-pressed', String(i === cfgCurrent));
      controle.addEventListener('click', () => selectState(i));
    });
  }

  // ── Esferas de cor ──
  let esferaAtual;
  function destacarCor(el) {
    esferaAtual?.setAttribute('aria-pressed', 'false');
    esferaAtual?.classList.remove('tom-atual');
    el.setAttribute('aria-pressed', 'true');
    el.classList.add('tom-atual');
    esferaAtual = el;
  }

  nomesTons.forEach((nome, i) => {
    const el = document.getElementById('cfg-esfera-' + i);
    habilitarBotao(el, nome[0].toUpperCase() + nome.slice(1));
    el.setAttribute('aria-pressed', 'false');
    if (i === temaQuadro.cor) destacarCor(el);
    const selecionar = () => {
      destacarCor(el);
      temaQuadro.selecionarCor(i);
    };
    if (nome === 'cinza') window.corPersonalizada.instalar(el, selecionar);
    else el.addEventListener('click', selecionar);
  });

  const botoesExibicao = document.querySelectorAll('.painel-exibir [data-prioridade]');
  function _sincronizarBotoesExibicao() {
    for (const botao of botoesExibicao) {
      const ativa = _filtroExibicao[botao.dataset.prioridade];
      botao.classList.toggle('exibindo', ativa);
      botao.setAttribute('aria-pressed', String(ativa));
    }
  }

  function _toggleExibicao(prioridade) {
    const outra = prioridade === 'baixa' ? 'alta' : 'baixa';
    if (!_filtroExibicao[outra]) return;
    _filtroExibicao[prioridade] = !_filtroExibicao[prioridade];
    _sincronizarBotoesExibicao();
    _atualizarSpansFiltroManualProximo();
    // Atualiza contadores do manual do calendário se estiver aberto
    if (_modalManualEl) _popularContadoresManuais(_modalManualEl);
    // Atualiza calendário se estiver aberto
    if (document.querySelector('.grade-dias-mes')) {
      renderizarCalendarioComEventos();
      iniciarAnimacaoDiasMultiplos();
    }
    // Atualiza painel próximo se estiver aberto
    if (document.getElementById('lista-atividades-proximas')) {
      atualizarCacheAtividadesProximas();
      renderizarListaAtividadesProximas();
    }
  }

  for (const botao of botoesExibicao) {
    botao.addEventListener('click', () => _toggleExibicao(botao.dataset.prioridade));
  }
  _sincronizarBotoesExibicao();

  // A seleção deve funcionar mesmo quando a biblioteca de animação está carregando.
  initSlider();
  if (typeof flubber !== 'undefined') prepararContornosModo();
  else if (!document.getElementById('cfg-flubber')) {
    const s = document.createElement('script');
    s.id = 'cfg-flubber';
    s.src = 'https://cdnjs.cloudflare.com/ajax/libs/flubber/0.4.2/flubber.min.js';
    s.onload = prepararContornosModo;
    s.onerror = () => s.remove();
    document.head.appendChild(s);
  }
}


/* ══════════════════════════════════════════════════════════
   Aba "materiais" — horário + drives + plataformas
   ══════════════════════════════════════════════════════════ */

let _gradeAulas = [];
let _drives     = [];

async function carregarGradeAulas() {
  if (!window._salaAtual) { _gradeAulas = []; return; }
  try {
    const salaId = window._salaAtual.id;
    const url = `/api/grade-aulas?sala_id=${salaId}`;
    const r = await fetch(url);
    if (!r.ok) throw new Error('erro grade');
    _gradeAulas = await r.json();
  } catch (e) {
    console.error('Erro ao carregar grade:', e);
    _gradeAulas = [];
  }
}

async function carregarDrives() {
  if (!window._salaAtual) { _drives = []; return; }
  try {
    const salaId = window._salaAtual.id;
    const url = `/api/drives?sala_id=${salaId}`;
    const r = await fetch(url);
    if (!r.ok) throw new Error('erro drives');
    _drives = await r.json();
  } catch (e) {
    console.error('Erro ao carregar drives:', e);
    _drives = [];
  }
}

const _NOMES_DIA     = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta'];
const _HORARIOS      = ['07:00','07:50','08:40','09:30','09:50','10:40','11:30'];
const _POS_INTERVALO = 3;

/**
 * Formata o nome do professor para exibição compacta nos spans do horário.
 * Regra: se o primeiro nome tiver 5+ letras e houver sobrenome,
 * exibe "Primeiro S." (sobrenome abreviado com inicial + ponto).
 * Caso contrário exibe o nome completo.
 */
function _formatarNomeProfHorario(nome, prefixo) {
  if (!nome) return 'aula vaga';
  const partes = nome.trim().split(/\s+/);
  let nomeFormatado;
  if (partes.length < 2) {
    nomeFormatado = nome;
  } else {
    const primeiro = partes[0];
    if (primeiro.length >= 5) {
      nomeFormatado = `${primeiro} ${partes[1].charAt(0).toUpperCase()}.`;
    } else {
      nomeFormatado = nome;
    }
  }
  return nomeComFuncao(nomeFormatado, prefixo);
}

function _preencherAutorHorario(span, aula) {
  span.textContent = _formatarNomeProfHorario(aula?.professor, aula?.prefixo_autor);
  if (!aula) return;
  window.areaAtividade.rotularMaterial(span, aula);
  if (span.classList.contains('aula-integrado')) span.dataset.textoBrilho = span.textContent;
  if (aula.professor) span.dataset.dica += ' · ' + nomeComFuncao(aula.professor, aula.prefixo_autor);
}

function _diaUtilHoje() {
  const d = new Date().getDay();
  if (d === 0 || d === 6) return 1; // fim de semana -> segunda
  return d; // seg=1, ter=2, qua=3, qui=4, sex=5
}

/* Renderiza a estrutura HTML imediatamente (sem aguardar dados) */
function _renderEstruturaMateriais() {

  conteudoTipo.innerHTML = `
    <div class="conteudo-tipo" id="conteudo-tipo-materiais">
      <div class="painel-material">

        <div class="card-material" id="material-horario">
          <div class="parte-fixa-material">
            <span class="texto-fixo-material"><h2>HORÁRIO</h2><h3>grade de aulas</h3></span>
            <span class="icone-fixo-material">
              <svg id="icone-relogio" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" stroke-linecap="round" stroke-linejoin="round">
                <g id="relogio-ponteiros"></g>
                <circle cx="12" cy="12" r="10"/>
              </svg>
            </span>
          </div>
          <div class="card-carga" id="card-carga-horario">
            <button class="btn-dia btn-dia-prev" id="btn-dia-prev" aria-label="Dia anterior">
              <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>
            </button>
            <div class="coluna-horario">
              ${_HORARIOS.map((h, i) => `<span class="${i === _POS_INTERVALO ? 'h-intervalo' : 'h-aula'}">${h}</span>`).join('')}
            </div>
            <div class="coluna-aulas-wrapper" id="coluna-aulas-wrapper"></div>
            <button class="btn-dia btn-dia-next" id="btn-dia-next" aria-label="Próximo dia">
              <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18l6-6-6-6"/></svg>
            </button>
          </div>
        </div>

        <div class="card-material" id="material-drive">
          <div class="parte-fixa-material">
            <span class="texto-fixo-material"><h2>DRIVES</h2><h3>pelos professores</h3></span>
            <span class="icone-fixo-material">
              <svg id="icone-pasta-tras-drive" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20a2 2 0 0 1 -2-2V8a2 2 0 0 1 2-2h7.9a2 2 0 0 0 1.69-.9L14.4 3.9A2 2 0 0 1 16.07 3H20a2 2 0 0 1 2 2v13a2 2 0 0 1 -2 2Z"/></svg>
              <svg id="icone-pasta-meio-drive" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/></svg>
              <svg id="icone-pasta-frente-drive" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/></svg>
            </span>
          </div>
          <div class="conteudo-material" id="lista-drives">
          </div>
        </div>

        <div class="card-material" id="material-plataformas">
          <div class="parte-fixa-material">
            <span class="texto-fixo-material"><h2>PLATAFORMAS</h2><h3>outros acessos</h3></span>
            <span class="icone-fixo-material">
              <svg id="icone-globo" viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg">
                <defs><clipPath id="globe-clip"><circle cx="100" cy="100" r="80"/></clipPath></defs>
                <g id="globe-continents" clip-path="url(#globe-clip)"></g>
                <circle cx="100" cy="100" r="80" fill="none"/>
              </svg>
            </span>
          </div>
          <div class="conteudo-material" id="lista-plataformas"></div>
        </div>

      </div>
    </div>
  `;

  _iniciarCarrosselHorario();
  _iniciarCardDrive();
  _iniciarRelogioMateriais();
  _iniciarGloboMateriais();

  const cardsMateria = conteudoTipo.querySelectorAll('.card-material');
  const containerPainel = conteudoTipo.querySelector('.painel-material');
  cardsMateria.forEach(card => {
    const parteFixa = card.querySelector('.parte-fixa-material');
    if (!parteFixa) return;
    habilitarBotao(parteFixa);
    const sincronizarMaterial = () => {
      const aberto = card.classList.contains('material-aberto');
      parteFixa.setAttribute('aria-expanded', String(aberto));
      const painel = card.querySelector('.conteudo-material, .card-carga');
      if (painel) painel.inert = !aberto;
    };
    sincronizarMaterial();
    new MutationObserver(sincronizarMaterial).observe(card,{attributes:true,attributeFilter:['class']});
    parteFixa.addEventListener('click', function () {
      const jaAberto = card.classList.contains('material-aberto');
      cardsMateria.forEach(c => c.classList.remove('material-aberto'));
      containerPainel.classList.remove('tem-aberto');
      fecharEditorMaterial(); // fecha painel do editor ao trocar de card
      if (!jaAberto) {
        card.classList.add('material-aberto');
        containerPainel.classList.add('tem-aberto');

        if (card.id === 'material-plataformas') window.plataformas.abrir();
        // Drive: sempre recarrega ao abrir, com tela de carregamento
        if (card.id === 'material-drive') {
          const listaDrive = conteudoTipo.querySelector('#lista-drives');
          if (listaDrive) {
            listaDrive.innerHTML = `<div class="mensagem-vazia" style="flex:1;display:flex;align-items:center;justify-content:center;min-height:160px;">${_criarIconeCarregandoHTML()}</div>`;
          }
          _comTempoMinimo(carregarDrives(), 1700, function () {
            _iniciarCardDrive();
          });
        }
      }
      _atualizarModoBotaoMaterial(); // recalcula ícone do botão topo
    });
  });

}

/* Carrega os dados em background e atualiza o carrossel/drive */
async function _carregarDadosMateriais() {
  const _tempoMinimo = new Promise(res => setTimeout(res, document.getElementById('guia-sala') ? 0 : 1700));
  await Promise.all([carregarGradeAulas(), _tempoMinimo]);

  // Recarrega o carrossel de horário com os dados reais
  const wrapperCols   = conteudoTipo.querySelector('#coluna-aulas-wrapper');
  const labelWrapper  = conteudoTipo.querySelector('.label-dia-wrapper');
  if (wrapperCols && labelWrapper) {
    // Recupera o dia atual do carrossel já montado pelo label ativo
    const labelAtivo = labelWrapper.querySelector('.aula-mostrada');
    const nomeDia = labelAtivo ? labelAtivo.textContent.trim() : '';
    const diaIdx  = _NOMES_DIA.indexOf(nomeDia);
    const diaAtual = diaIdx >= 0 ? diaIdx + 1 : _diaUtilHoje();

    function _areaParaClasse(area) {
      if (!area) return '';
      return 'aula-' + area.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z]/g,'');
    }

    function _buildColuna(dia, role) {
      const aulas = _gradeAulas.filter(r => r.dia_semana === dia).sort((a, b) => a.posicao - b.posicao);
      const div = document.createElement('div');
      div.className = 'coluna-aulas ' + role;
      _HORARIOS.forEach((_, i) => {
        const span = document.createElement('span');
        if (i === _POS_INTERVALO) {
          span.className = 'aula-intervalo-slot';
          span.textContent = 'intervalo';
        } else {
          const pos = i < _POS_INTERVALO ? i + 1 : i;
          const aula = aulas.find(a => a.posicao === pos);
          const classeArea = aula ? _areaParaClasse(aula.area) : '';
          span.className = 'aula-span' + (classeArea ? ' ' + classeArea : '');
          _preencherAutorHorario(span, aula);
        }
        div.appendChild(span);
      });
      return div;
    }

    const prev = diaAtual === 1 ? 5 : diaAtual - 1;
    const next = diaAtual === 5 ? 1 : diaAtual + 1;
    wrapperCols.innerHTML = '';
    wrapperCols.appendChild(_buildColuna(prev,     'aula-passada'));
    wrapperCols.appendChild(_buildColuna(diaAtual, 'aula-mostrada'));
    wrapperCols.appendChild(_buildColuna(next,     'aula-futura'));
    if (sessao) _bindHorarioEditorCliques();
  }
}

function _iniciarCarrosselHorario() {
  const wrapperCols = conteudoTipo.querySelector('#coluna-aulas-wrapper');
  const cardCarga   = conteudoTipo.querySelector('#card-carga-horario');
  if (!wrapperCols || !cardCarga) return;

  const labelWrapper = document.createElement('div');
  labelWrapper.className = 'label-dia-wrapper';
  cardCarga.appendChild(labelWrapper);

  let diaAtual = _diaUtilHoje();
  let animando  = false;

  function _aulasParaDia(dia) {
    return _gradeAulas.filter(r => r.dia_semana === dia).sort((a, b) => a.posicao - b.posicao);
  }

  function _areaParaClasse(area) {
    if (!area) return '';
    return 'aula-' + area
      .toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '') // remove acentos
      .replace(/[^a-z]/g, '');                            // só letras
  }

  function _buildColuna(dia, role) {
    const aulas = _aulasParaDia(dia);
    const div = document.createElement('div');
    div.className = 'coluna-aulas ' + role;
    _HORARIOS.forEach((_, i) => {
      const span = document.createElement('span');
      if (i === _POS_INTERVALO) {
        span.className = 'aula-intervalo-slot';
        span.textContent = 'intervalo';
      } else {
        const pos = i < _POS_INTERVALO ? i + 1 : i;
        const aula = aulas.find(a => a.posicao === pos);
        const classeArea = aula ? _areaParaClasse(aula.area) : '';
        span.className = 'aula-span' + (classeArea ? ' ' + classeArea : '');
        _preencherAutorHorario(span, aula);
      }
      div.appendChild(span);
    });
    return div;
  }

  function _buildLabel(texto, role) {
    const span = document.createElement('span');
    span.className = 'label-dia ' + role;
    span.textContent = texto;
    return span;
  }

  function initLabels() {
    labelWrapper.innerHTML = '';
    const prev = diaAtual === 1 ? 5 : diaAtual - 1;
    const next = diaAtual === 5 ? 1 : diaAtual + 1;
    labelWrapper.appendChild(_buildLabel(_NOMES_DIA[prev - 1],     'aula-passada'));
    labelWrapper.appendChild(_buildLabel(_NOMES_DIA[diaAtual - 1], 'aula-mostrada'));
    labelWrapper.appendChild(_buildLabel(_NOMES_DIA[next - 1],     'aula-futura'));
  }

  function initCarrossel() {
    wrapperCols.innerHTML = '';
    const prev = diaAtual === 1 ? 5 : diaAtual - 1;
    const next = diaAtual === 5 ? 1 : diaAtual + 1;
    wrapperCols.appendChild(_buildColuna(prev,     'aula-passada'));
    wrapperCols.appendChild(_buildColuna(diaAtual, 'aula-mostrada'));
    wrapperCols.appendChild(_buildColuna(next,     'aula-futura'));
  }

  function navegar(direcao) {
    if (animando) return;
    animando = true;
    const novoDia = direcao === 'next' ? (diaAtual === 5 ? 1 : diaAtual + 1) : (diaAtual === 1 ? 5 : diaAtual - 1);
    wrapperCols.classList.add('carrossel-' + direcao);
    labelWrapper.classList.add('carrossel-' + direcao);
    wrapperCols.addEventListener('transitionend', function handler() {
      wrapperCols.removeEventListener('transitionend', handler);
      wrapperCols.classList.remove('carrossel-next', 'carrossel-prev');
      labelWrapper.classList.remove('carrossel-next', 'carrossel-prev');
      diaAtual = novoDia;
      initCarrossel();
      initLabels();
      if (sessao) _bindHorarioEditorCliques();
      animando = false;
    }, { once: true });
  }

  initCarrossel();
  initLabels();
  if (sessao) _bindHorarioEditorCliques();

  conteudoTipo.querySelector('#btn-dia-prev').addEventListener('click', () => navegar('prev'));
  conteudoTipo.querySelector('#btn-dia-next').addEventListener('click', () => navegar('next'));
}

// A ordenação estável preserva a ordem original de cada grupo ao desarquivar.
function ordenarMateriais(itens) {
  return itens.slice().sort((a, b) => Number(!!a.arquivado) - Number(!!b.arquivado));
}

function mostrarMaterialSalvo(card) {
  if (!card?.closest('.material-aberto')) return;
  card.scrollIntoView({
    block: 'nearest',
    behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
  });
}

function _iniciarCardDrive(idMovido = null) {
  const lista = conteudoTipo.querySelector('#lista-drives');
  if (!lista) return;

  lista.innerHTML = '';

  const drivesGuia = guiaSala.drives(_drives);
  if (drivesGuia.length === 0) {
    lista.innerHTML = criarEstadoVazioHTML('drive');
    return;
  }

  // Mapeia área normalizada para classe CSS de cor
  function _areaParaClasseDrive(area) {
    if (!area) return '';
    const norm = area.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z]/g,'');
    const mapa = {
      matematica: 'drive-matematica',
      itinerario: 'drive-itinerario',
      linguagens:  'drive-linguagens',
      humanas:     'drive-humanas',
      natureza:    'drive-natureza', integrado: 'drive-integrado', extra: 'drive-extra',
    };
    return mapa[norm] || '';
  }

  let movido;
  ordenarMateriais(drivesGuia).forEach(d => {
    const classeArea = _areaParaClasseDrive(d.area);
    const nomeProf   = d.professor ? nomeComFuncao(d.professor, d.prefixo_autor) : '—';
    const areaLabel  = d.nome_area || d.area || '—';

    const card = document.createElement('div');
    card.className = 'card-drive' + (classeArea ? ' ' + classeArea : '');
    if (d.arquivado) {
      card.classList.add('material-arquivado');
      card.setAttribute('aria-description', 'arquivado');
    }
    if (sessao || d.link) habilitarBotao(card, 'Drive de ' + nomeProf + ', ' + areaLabel);
    card.innerHTML = `
      <div class="area-drive"><h2></h2></div>
      <div class="dados-drive">
        <h2 class="nome-autor"></h2>
        <div class="pontos-material" aria-hidden="true"><span></span><span></span><span></span><span></span></div>
      </div>
    `;

    const autorDrive = card.querySelector('.dados-drive h2');
    autorDrive.textContent = nomeProf;
    autorDrive.dataset.dicaCorte = '';
    window.areaAtividade.rotularMaterial(card,d);
    if (sessao) {
      card.classList.add('card-drive-editavel');
      card.addEventListener('click', (e) => {
        e.stopPropagation();
        if (modoEditorMaterialDrive === 'editar') {
          modoEditorMaterialDrive = 'nenhum';
          _sincronizarEstadoEditorMaterialUI('drive');
          _abrirModalDrive(d, false);
        } else if (modoEditorMaterialDrive === 'apagar') {
          modoEditorMaterialDrive = 'nenhum';
          _sincronizarEstadoEditorMaterialUI('drive');
          _exibirConfirmacaoApagarDrive(d.id, `${nomeProf} (${areaLabel})`, card);
        } else if (d.link) {
          _exibirConfirmacaoAcessarDrive(d.link, `${nomeProf} (${areaLabel})`, d.area, d.cor_area);
        }
      });
    } else {
      if (d.link) {
        card.style.cursor = 'pointer';
        card.addEventListener('click', () => _exibirConfirmacaoAcessarDrive(d.link, `${nomeProf} (${areaLabel})`, d.area, d.cor_area));;
      }
    }

    lista.appendChild(card);
    if (idMovido != null && d.id === idMovido) movido = card;
  });
  mostrarMaterialSalvo(movido);
}

function _iniciarRelogioMateriais() {
  const ponteiros = conteudoTipo.querySelector('#relogio-ponteiros');
  const cardRel   = conteudoTipo.querySelector('#material-horario');
  if (!ponteiros) return;

  const ponteirosDef = [
    { id: 'icone-relogio-carga-h',   d: 'M12 8v4' },
    { id: 'icone-relogio-carga-min', d: 'M12 6v6' },
  ];
  const [elHora, elMin] = ponteirosDef.map(({ id, d }) => {
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('id', id);
    p.setAttribute('d', d);
    ponteiros.appendChild(p);
    return p;
  });

  let speed = 1, degMin = 0, degHora = 0, lastTs = null;
  if (cardRel) {
    cardRel.addEventListener('mouseenter', () => speed = 60);
    cardRel.addEventListener('mouseleave', () => speed = 1);
  }

  function tick(ts) {
    if (!elMin.isConnected) return; // aba trocada / conteúdo desmontado: encerra de vez
    if (document.hidden || !conteudoTipoVisivel) {
      // aba do navegador em 2º plano ou conteúdo coberto (ex: modal):
      // não faz o trabalho, só mantém o loop pronto pra retomar sem pulo
      lastTs = null;
      requestAnimationFrame(tick);
      return;
    }
    if (lastTs !== null) {
      const dt = ts - lastTs;
      degMin  += (dt / 30000)  * 360 * speed;
      degHora += (dt / 180000) * 360 * speed;
      elMin.setAttribute('transform',  `rotate(${degMin}  12 12)`);
      elHora.setAttribute('transform', `rotate(${degHora} 12 12)`);
    }
    lastTs = ts;
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}

function _iniciarGloboMateriais() {
  const globeGroup = conteudoTipo.querySelector('#globe-continents');
  if (!globeGroup) return;
  const cx = 100, cy = 100, R = 80;
  let globeAngle = 0, globeSpeed = 0.75;

  const continents = [
    [[-140,60],[-120,70],[-85,72],[-65,68],[-55,50],[-60,45],[-75,43],[-80,25],[-90,18],[-105,20],[-120,30],[-130,42],[-140,48],[-140,60]],
    [[-80,10],[-65,12],[-50,5],[-35,-5],[-35,-20],[-50,-30],[-65,-55],[-75,-50],[-80,-30],[-80,0],[-80,10]],
    [[0,50],[10,55],[25,65],[30,60],[28,45],[15,38],[0,40],[-10,38],[-10,44],[0,50]],
    [[-18,15],[0,16],[15,20],[40,12],[42,2],[40,-10],[32,-28],[18,-35],[12,-34],[0,-20],[-18,5],[-18,15]],
    [[30,45],[60,55],[90,70],[130,70],[145,45],[135,35],[100,5],[85,10],[70,22],[55,25],[40,38],[30,45]],
    [[115,-20],[130,-15],[150,-22],[152,-28],[140,-38],[130,-35],[115,-30],[113,-25],[115,-20]],
  ];

  const globePaths = continents.map(() => {
    const p = document.createElementNS('http://www.w3.org/2000/svg','path');
    p.setAttribute('fill','none'); p.setAttribute('stroke-linejoin','round'); p.setAttribute('stroke-linecap','round');
    globeGroup.appendChild(p); return p;
  });

  function proj(lon, lat, a) {
    const lonR = (lon + a * 180 / Math.PI) * Math.PI / 180, latR = lat * Math.PI / 180;
    const x = Math.cos(latR)*Math.sin(lonR), y = -Math.sin(latR), z = Math.cos(latR)*Math.cos(lonR);
    return { px: cx+x*R, py: cy+y*R, z };
  }
  function edge(a, b) { const t=a.z/(a.z-b.z); return {px:a.px+t*(b.px-a.px),py:a.py+t*(b.py-a.py),z:0}; }
  function buildPath(pts) {
    const pr=pts.map(([lo,la])=>proj(lo,la,globeAngle)); let d='',s=false;
    for(let i=0;i<pr.length;i++){const c=pr[i],n=pr[(i+1)%pr.length];
      if(c.z>=0){d+=s?`L ${c.px.toFixed(2)} ${c.py.toFixed(2)} `:`M ${c.px.toFixed(2)} ${c.py.toFixed(2)} `;s=true;
        if(n.z<0){const e=edge(c,n);d+=`L ${e.px.toFixed(2)} ${e.py.toFixed(2)} `;s=false;}}
      else{if(n.z>=0){const e=edge(c,n);d+=`M ${e.px.toFixed(2)} ${e.py.toFixed(2)} `;s=true;}}}
    return d;
  }
  function meanZ(pts){return pts.reduce((s,[lo,la])=>s+proj(lo,la,globeAngle).z,0)/pts.length;}

  const cardPlat = conteudoTipo.querySelector('#material-plataformas');
  if(cardPlat){cardPlat.addEventListener('mouseenter',()=>globeSpeed=5);cardPlat.addEventListener('mouseleave',()=>globeSpeed=0.75);}

  // O redesenho (trig + sort + reconstrução do "d" de cada continente) é a
  // parte pesada; ~30fps já é imperceptível numa rotação lenta e decorativa
  // como essa, e corta essa conta pela metade. O ângulo continua acumulando
  // a cada frame pra a velocidade de rotação não mudar — só o repaint é
  // limitado.
  let _ultimoFrameGlobo = 0;
  const _intervaloFrameGlobo = 1000 / 30;

  function tick(ts){
    if(!globeGroup.isConnected) return; // aba trocada / conteúdo desmontado: encerra de vez
    if (document.hidden || !conteudoTipoVisivel) {
      // aba do navegador em 2º plano ou conteúdo coberto (ex: modal): pausa
      requestAnimationFrame(tick);
      return;
    }
    globeAngle+=0.012*globeSpeed;
    if (ts - _ultimoFrameGlobo >= _intervaloFrameGlobo) {
      _ultimoFrameGlobo = ts;
      continents.map((pts,i)=>({i,z:meanZ(pts)})).sort((a,b)=>a.z-b.z).forEach(({i,z})=>{
        globePaths[i].setAttribute('d',buildPath(continents[i]));
        globePaths[i].setAttribute('opacity',(z<0?0:Math.min(1,z*3+0.25)).toFixed(3));
        globeGroup.appendChild(globePaths[i]);
      });
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}


/* ══════════════════════════════════════════════════════════
   Navbar
   ══════════════════════════════════════════════════════════ */
/* Barra de navegação do Quadro. A página só muda quando o botão é acionado. */
function criarNavbar(barra) {
  // Geometria em pixels locais. Só as coordenadas do ponteiro dependem da escala.
  const buscar = seletor => barra.querySelector(seletor);
  const indicador = buscar('#indicator');
  const janela = buscar('#janela-cristal');
  const menu = buscar('.nav-icons');
  const botoes = Array.from(menu.querySelectorAll('button'));
  const reduzir = matchMedia('(prefers-reduced-motion: reduce)');

  const largura = barra.offsetWidth;
  const altura = barra.offsetHeight;
  const raio = parseFloat(getComputedStyle(menu).paddingLeft);
  const borda = parseFloat(getComputedStyle(buscar('.superficie')).strokeWidth) / 2;
  const diametro = parseFloat(getComputedStyle(indicador).width);
  const repousoY = parseFloat(getComputedStyle(indicador).top) + diametro / 2;
  const centros = botoes.map(botao => botao.offsetLeft + botao.offsetWidth / 2);
  const limitar = (v, min, max) => Math.max(min, Math.min(v, max));
  const interpolar = (a, b, t) => a + (b - a) * t;

  function suavizar(valor) {
    const t = limitar(valor, 0, 1);
    return t * t * (3 - 2 * t);
  }

  // Um único quadro para todos os efeitos. Cada função retorna se ainda precisa rodar.
  const animacoes = new Set();
  let quadro = 0;

  function agendar(animar) {
    animacoes.add(animar);
    if (!quadro && !document.hidden) quadro = requestAnimationFrame(executarQuadro);
  }

  function executarQuadro(tempo) {
    for (const animar of animacoes) {
      if (!animar(tempo)) animacoes.delete(animar);
    }
    quadro = animacoes.size ? requestAnimationFrame(executarQuadro) : 0;
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      cancelAnimationFrame(quadro);
      quadro = 0;
    } else {
      agendar(animarBarra);
    }
  });

  // A tabela de tons acompanha a transição de cor do Quadro, sem novas leituras de layout.
  function criarPaleta(redesenhar) {
    const estilo = getComputedStyle(barra);
    const cor = nome => estilo.getPropertyValue(nome).split(',').map(Number);
    const cores = [...cor('--cor-principal-escuro'), ...cor('--cor-principal-claro')];
    const tons = new Uint8ClampedArray(4 * 1025);
    const pesos = Float32Array.from({ length: 1025 }, (_, i) => 1 / (1 + Math.exp(-7 * (i / 1024 - .5))));
    let origem, destino, inicio;

    function preencher() {
      for (let i = 0; i < pesos.length; i++) {
        for (let canal = 0; canal < 3; canal++) {
          tons[4 * i + canal] = interpolar(cores[canal + 3], cores[canal], pesos[i]);
        }
        tons[4 * i + 3] = 255;
      }
    }

    function transicionar(agora) {
      const t = reduzir.matches ? 1 : suavizar((agora - inicio) / 300);
      for (let i = 0; i < cores.length; i++) cores[i] = interpolar(origem[i], destino[i], t);
      preencher();
      return t < 1;
    }

    window.atualizarCorCristal = (escuro, claro, imediato = false) => {
      destino = [...escuro, ...claro];
      if (imediato || reduzir.matches) {
        animacoes.delete(transicionar);
        cores.splice(0, cores.length, ...destino);
        preencher();
        redesenhar();
        return;
      }
      origem = cores.slice();
      inicio = performance.now();
      agendar(transicionar);
    };
    preencher();
    return new Uint32Array(tons.buffer);
  }

  function iniciarCristal(canvas) {
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;
    const lado = Math.round(canvas.offsetWidth * Math.min(devicePixelRatio || 1, 1.5));
    canvas.width = canvas.height = lado;

    const imagem = ctx.createImageData(lado, lado);
    const pixels = new Uint32Array(imagem.data.buffer);
    const paleta = criarPaleta(retomar);
    const seno = Float32Array.from({ length: 4096 }, (_, i) => Math.sin(i * 2 * Math.PI / 4096));
    const unidade = seno.length / (2 * Math.PI);
    const passo = 200 / lado;
    const inicio = passo / 2 - 100.5;
    let fase = .02;
    let anterior = 0;

    function desenhar(t) {
      const cos = Math.cos(t * .1);
      const sin = Math.sin(t * .1);
      // Os quatro ângulos são lineares na posição. Calcula o incremento
      // por coluna uma vez e mantém a mesma tabela e resolução no canvas.
      const dx = cos * passo, dy = sin * passo;
      const da = dx * .04 * unidade, db = dy * .03 * unidade;
      const dc = (dx * .02 + dy * .025) * unidade;
      const dd = (dx * .05 - dy * .02) * unidade;
      for (let y = 0, p = 0; y < lado; y++) {
        const linha = inicio + y * passo;
        let rx = 100 + cos * inicio - sin * linha;
        const ry = 100 + sin * inicio + cos * linha;
        let a = (rx * .04 + t) * unidade;
        let b = (ry * .03 + t * .7 + Math.PI / 2) * unidade;
        let c = (rx * .02 + ry * .025 + t * 1.3) * unidade;
        let d = (rx * .05 - ry * .02 + t * .9 + Math.PI / 2) * unidade;
        for (let x = 0; x < lado; x++, p++) {
          const n = seno[Math.round(a) & 4095] * seno[Math.round(b) & 4095] * .5
                  + seno[Math.round(c) & 4095] * .3 + seno[Math.round(d) & 4095] * .2;
          const k = Math.round((rx / 200 + n * .35 - .2) * (1024 / .6));
          pixels[p] = paleta[limitar(k, 0, 1024)];
          rx += dx;
          a += da; b += db; c += dc; d += dd;
        }
      }
      ctx.putImageData(imagem, 0, 0);
    }

    function animar(agora) {
      if (!anterior || agora - anterior >= 1000 / 60 - 1) {
        if (anterior) fase += Math.min(agora - anterior, 100) * .0012;
        anterior = agora;
        desenhar(fase);
      }
      return !reduzir.matches;
    }

    function retomar() {
      anterior = 0;
      agendar(animar);
    }

    document.addEventListener('visibilitychange', retomar);
    reduzir.addEventListener('change', retomar);
    retomar();
  }

  // Marching squares liga as interseções do campo de repulsão em um ou mais contornos.
  function criarContorno(colunas, linhas, campo, passo) {
    const n = colunas.length;
    const proxima = new Int32Array(2 * campo.length);
    const arestas = new Int32Array(proxima.length);
    // Reutilizar os pontos evita criar centenas de pares novos por quadro.
    const xs = [], ys = [];
    let total = 0;

    function ligar(a, b) {
      proxima[a] = b;
      arestas[total++] = a;
    }

    function mapearCelulas() {
      total = 0;
      for (let j = 0; j < linhas.length - 1; j++) {
        for (let i = 0, p = j * n; i < n - 1; i++, p++) {
          const a = campo[p], b = campo[p + 1], c = campo[p + n + 1], d = campo[p + n];
          const mascara = (a >= 0) + 2 * (b >= 0) + 4 * (c >= 0) + 8 * (d >= 0);
          if (mascara === 0 || mascara === 15) continue;

          // Cada vértice tem uma aresta horizontal (par) e uma vertical (ímpar).
          const topo = 2 * p, direita = topo + 3, base = topo + 2 * n, esquerda = topo + 1;
          switch (mascara) {
            case 1:  ligar(topo, esquerda); break;
            case 2:  ligar(direita, topo); break;
            case 3:  ligar(direita, esquerda); break;
            case 4:  ligar(base, direita); break;
            case 6:  ligar(base, topo); break;
            case 7:  ligar(base, esquerda); break;
            case 8:  ligar(esquerda, base); break;
            case 9:  ligar(topo, base); break;
            case 11: ligar(direita, base); break;
            case 12: ligar(esquerda, direita); break;
            case 13: ligar(topo, direita); break;
            case 14: ligar(esquerda, topo); break;
            // Nas diagonais, o campo determina qual par permanece unido.
            case 5:
              if (a * c > b * d) { ligar(topo, direita); ligar(base, esquerda); }
              else { ligar(topo, esquerda); ligar(base, direita); }
              break;
            case 10:
              if (b * d > a * c) { ligar(direita, base); ligar(esquerda, topo); }
              else { ligar(direita, topo); ligar(esquerda, base); }
              break;
          }
        }
      }
    }

    function coletarPontos(aresta) {
      let quantidade = 0;
      while (proxima[aresta] >= 0) {
        const p = aresta >> 1;
        const vertical = aresta & 1;
        const vizinho = p + (vertical ? n : 1);
        const delta = passo * campo[p] / (campo[p] - campo[vizinho]);
        const x = colunas[p % n] + (vertical ? 0 : delta);
        const y = linhas[Math.floor(p / n)] + (vertical ? delta : 0);

        // Centésimos de pixel para manter a mesma precisão nas junções do SVG.
        xs[quantidade] = largura * 50 + Math.round(x * diametro * 100);
        ys[quantidade] = altura * 50 + Math.round(y * diametro * 100);
        quantidade++;
        const atual = aresta;
        aresta = proxima[atual];
        proxima[atual] = -1;
      }
      return quantidade;
    }

    function meio(i, j) {
      return (xs[i] + xs[j]) / 200 + ' ' + (ys[i] + ys[j]) / 200;
    }

    function desenharCurva(quantidade) {
      let areaDupla = 0;
      let reta = false;
      let d = 'M' + meio(quantidade - 1, 0);
      for (let i = 0; i < quantidade; i++) {
        const anterior = i ? i - 1 : quantidade - 1;
        const seguinte = (i + 1) % quantidade;
        areaDupla += xs[i] * ys[seguinte] - ys[i] * xs[seguinte];

        // Trechos alinhados precisam de uma linha só. Nas curvas, as tangentes coincidem.
        if ((xs[anterior] === xs[i] && xs[i] === xs[seguinte]) ||
            (ys[anterior] === ys[i] && ys[i] === ys[seguinte])) {
          reta = true;
          continue;
        }
        if (reta) d += 'L' + meio(anterior, i);
        reta = false;
        d += 'Q' + xs[i] / 100 + ' ' + ys[i] / 100 + ' ' + meio(i, seguinte);
      }
      // Descarta resíduos menores que um pixel quadrado.
      return Math.abs(areaDupla) < 20000 ? '' : d + 'Z';
    }

    return function contornar() {
      mapearCelulas();
      let d = '';
      for (let i = 0; i < total; i++) {
        const inicio = arestas[i];
        if (proxima[inicio] >= 0) d += desenharCurva(coletarPontos(inicio));
      }
      return d;
    };
  }

  // A malha usa o diâmetro do cristal como unidade. Os ajustes de folga estão em px.
  function criarBarraElastica(perfil) {
    const meiaLargura = (largura / 2 - borda) / diametro;
    const meiaAltura = (altura / 2 - borda) / diametro;
    const raioInterno = (raio - borda) / diametro;
    const raioExterno = raio / diametro;
    const limiteQuina = meiaAltura - raioInterno;
    const alcanceQuina = 8 / diametro;
    const raioDoRecorte = .5 + 6.35 / diametro;
    const passoPx = 1.5;
    const passo = passoPx / diametro;

    function criarEixo(tamanho) {
      const centro = Math.ceil(tamanho / (2 * passoPx)) + 1;
      return Float64Array.from({ length: 2 * centro + 1 }, (_, i) => (i - centro) * passo);
    }

    const colunas = criarEixo(largura);
    const linhas = criarEixo(altura);
    const campo = new Float64Array(colunas.length * linhas.length);
    const contornar = criarContorno(colunas, linhas, campo, passo);
    const quinas = new Float64Array(4);
    const pressao = new Float64Array(4);
    const ponta = colunas.map(x => suavizar(1 - (meiaLargura - raioInterno - Math.abs(x)) / (10 / diametro)));
    const inferior = linhas.map(y => suavizar(.5 + y / (2 * limiteQuina)));

    function criarMolas(eixo) {
      return {
        eixo,
        posicao: new Float64Array(eixo.length),
        velocidade: new Float64Array(eixo.length)
      };
    }

    const esquerda = criarMolas(linhas);
    const direita = criarMolas(linhas);
    const topo = criarMolas(colunas);
    const base = criarMolas(colunas);

    // Solução contínua da mola amortecida, independente da taxa de atualização.
    function atualizarLado(lado, centro, distancia, cos, sen) {
      const { eixo, posicao, velocidade } = lado;
      const alcance = distancia > 0 ? .96 : .84;
      const intensidade = 1 - (distancia / alcance) ** 2;
      let ativo = false;
      for (let i = 0; i < eixo.length; i++) {
        const forca = Math.max(0, intensidade - ((eixo[i] - centro) / .98) ** 2);
        const alvo = .125 * forca * forca;
        const delta = posicao[i] - alvo;
        const v = velocidade[i];
        if (Math.abs(delta) + Math.abs(v) / 20 < .00025) {
          posicao[i] = alvo;
          velocidade[i] = 0;
        } else {
          posicao[i] = alvo + delta * (cos + sen) + v * sen / 20;
          velocidade[i] = v * (cos - sen) - 40 * delta * sen;
          ativo = true;
        }
      }
      return ativo;
    }

    function distanciaAoArco(dx, dy) {
      if (dx >= 0 && dy >= 0) return Math.abs(Math.hypot(dx, dy) - raioExterno);
      return Math.hypot(Math.max(dx, dy) - raioExterno, Math.min(dx, dy));
    }

    function atualizarQuinas(x, y, dt) {
      let ativo = false;
      const retorno = Math.exp(-27 * dt);
      for (let i = 0; i < quinas.length; i++) {
        const dx = (i & 1 ? x : -x) - (meiaLargura - raioInterno);
        const dy = (i & 2 ? y : -y) - limiteQuina;
        const folga = distanciaAoArco(dx, dy) - .5;
        const alvo = limiteQuina * suavizar(1 - folga / alcanceQuina);
        const residual = (quinas[i] - alvo) * retorno;
        quinas[i] = alvo;
        if (residual > .0003) {
          quinas[i] += residual;
          ativo = true;
        }
        pressao[i] = suavizar(2 * quinas[i] / limiteQuina);
      }
      return ativo;
    }

    function atualizarMolas(x, y, dt) {
      const decaimento = Math.exp(-20 * dt);
      const cos = decaimento * Math.cos(20 * dt);
      const sen = decaimento * Math.sin(20 * dt);
      const esq = atualizarLado(esquerda, y, -x - meiaLargura, cos, sen);
      const dir = atualizarLado(direita, y, x - meiaLargura, cos, sen);
      const cima = atualizarLado(topo, x, -y - meiaAltura, cos, sen);
      const baixo = atualizarLado(base, x, y - meiaAltura, cos, sen);
      return atualizarQuinas(x, y, dt) || esq || dir || cima || baixo;
    }

    function unir(a, b, k) {
      const t = Math.max(0, k - Math.abs(a - b));
      return Math.min(a, b) - t * t / (4 * k);
    }

    function preencherCampo(x, y) {
      const esq = esquerda.posicao, dir = direita.posicao;
      const cima = topo.posicao, baixo = base.posicao;
      let p = 0;
      for (let j = 0; j < linhas.length; j++) {
        const dy = linhas[j] - y;
        const pesoEsq = interpolar(pressao[0], pressao[2], inferior[j]);
        const pesoDir = interpolar(pressao[1], pressao[3], inferior[j]);
        const syTopo = meiaAltura + linhas[j], syBase = meiaAltura - linhas[j];
        for (let i = 0; i < colunas.length; i++, p++) {
          // A pressão das paredes acompanha o alcance de cada quina.
          const peso = interpolar(1, colunas[i] < 0 ? pesoEsq : pesoDir, ponta[i]);
          const sx = Math.min(meiaLargura + colunas[i] - peso * esq[j], meiaLargura - colunas[i] - peso * dir[j]);
          const sy = Math.min(syTopo - peso * cima[i], syBase - peso * baixo[i]);
          const quina = (colunas[i] > 0 ? 1 : 0) + (linhas[j] > 0 ? 2 : 0);
          const r = raioInterno + quinas[quina];
          const corpo = sx < r && sy < r ? r - Math.sqrt((r - sx) ** 2 + (r - sy) ** 2) : Math.min(sx, sy);
          const dx = colunas[i] - x;
          const folga = Math.sqrt(dx * dx + dy * dy) - raioDoRecorte;
          const forca = Math.max(esq[j], dir[j], cima[i], baixo[i]);
          campo[p] = unir(corpo, folga, .03 + peso * (.21 - .4 * forca));
        }
      }
    }

    // Enquanto o cristal está longe, o contorno em repouso é sempre o mesmo.
    let emRepouso = false;
    let contornoPlano = '';
    return function deformar(cx, cy, dt) {
      const x = (cx - largura / 2) / diametro;
      const y = (cy - altura / 2) / diametro;
      const ativo = atualizarMolas(x, y, dt);
      const distancia = Math.max(Math.abs(x) - meiaLargura, Math.abs(y) - meiaAltura);
      const plano = !ativo && distancia > raioDoRecorte + .5;
      if (plano && emRepouso) return false;

      if (plano && contornoPlano) {
        perfil.setAttribute('d', contornoPlano);
      } else {
        preencherCampo(x, y);
        const d = contornar();
        perfil.setAttribute('d', d);
        if (plano) contornoPlano = d;
      }
      emRepouso = plano;
      return ativo;
    };
  }

  // Conversão entre a tela e a barra.
  let escala = 1;
  let caixa;
  const localX = px => (px - caixa.left) / escala;
  const localY = py => (py - caixa.top) / escala;

  function medirBarra() {
    caixa = barra.getBoundingClientRect();
    escala = caixa.width / largura || 1;
  }

  function ajustarEscala() {
    const espaco = Math.max(1, document.documentElement.clientWidth - 10);
    barra.style.setProperty('--escala-largura-navbar', Math.min(1, espaco / largura));
    medirBarra();
    if (gesto?.arrastou) mover(gesto.px, gesto.py);
  }

  function distanciaDaBarra(x, y) {
    const dx = Math.max(raio - x, x - largura + raio, 0);
    const dy = Math.max(raio - y, y - altura + raio, 0);
    return Math.max(0, Math.hypot(dx, dy) - raio);
  }

  function abaMaisProxima(x) {
    return centros.reduce((melhor, centro, i) =>
      Math.abs(centro - x) < Math.abs(centros[melhor] - x) ? i : melhor, 0);
  }

  // Cada ícone tem uma única trajetória. As duas janelas SVG só mudam a cor e o recorte.
  function criarSimbolos() {
    const trilhas = buscar('#trilhas');
    const naBarra = buscar('#na-barra');
    const noCristal = buscar('#no-cristal');
    const criarSVG = tag => document.createElementNS(trilhas.namespaceURI, tag);

    return botoes.map((botao, i) => {
      const figura = botao.querySelector('svg');
      figura.setAttribute('x', -figura.getAttribute('width') / 2);
      figura.setAttribute('y', -figura.getAttribute('height') / 2);

      const trilha = criarSVG('g');
      trilha.id = 'trilha-' + i;
      trilha.append(figura);
      trilhas.append(trilha);

      const tinta = criarSVG('use');
      tinta.setAttribute('href', '#' + trilha.id);
      const reflexo = tinta.cloneNode();
      naBarra.append(tinta);
      noCristal.append(reflexo);
      const raio = Math.max(figura.width.baseVal.value, figura.height.baseVal.value) / 2;
      return { trilha, reflexo, raio, x: NaN, y: NaN, peso: NaN, movimento: null };
    });
  }

  const simbolos = criarSimbolos();
  const deformar = criarBarraElastica(buscar('#perfil'));
  let atual = botoes.findIndex(botao => botao.classList.contains('active'));
  let x = centros[atual], y = repousoY;
  let gesto = null, retorno = null;

  // A área reservada de cada ícone inclui uma folga para o traço e a sombra.
  const folgaIcone = 4;

  function planejarRota(indice, deX, deY, ateX, ateY) {
    const dx = ateX - deX;
    if (!dx) return null;

    const s = simbolos[indice];
    let entrada = 1, saida = 0;
    for (let j = 0; j < simbolos.length; j++) {
      if (j === indice) continue;
      const margem = s.raio + simbolos[j].raio + folgaIcone;
      const meio = (centros[j] - deX) / dx;
      const alcance = margem / Math.abs(dx);
      const a = Math.max(0, meio - alcance);
      const b = Math.min(1, meio + alcance);
      if (a >= b) continue;

      const y1 = interpolar(deY, ateY, a);
      const y2 = interpolar(deY, ateY, b);
      if (Math.max(y1, y2) <= altura / 2 - margem || Math.min(y1, y2) >= altura / 2 + margem) continue;
      entrada = Math.min(entrada, a);
      saida = Math.max(saida, b);
    }
    if (entrada >= saida) return null;

    // Uma única curva contorna o conjunto, pelo caminho mais curto.
    const margem = s.raio + folgaIcone;
    const via = deY + ateY <= altura ? -margem : altura + margem;
    return { entrada, saida, via };
  }

  function alturaDaRota(rota, t, de, ate) {
    if (t <= 0 || t >= 1) return interpolar(de, ate, t);
    if (t < rota.entrada) return interpolar(de, rota.via, suavizar(t / rota.entrada));
    if (t > rota.saida) return interpolar(rota.via, ate, suavizar((t - rota.saida) / (1 - rota.saida)));
    return rota.via;
  }

  function marcarAba(i, ativa) {
    botoes[i].classList.toggle('active', ativa);
    botoes[i].setAttribute('aria-pressed', String(ativa));
  }

  // O ícone pode mudar durante o gesto sem trocar a página nem a URL.
  let confirmada = atual;

  function selecionar(i, dx, dy) {
    if (i === atual) return;
    if (!reduzir.matches) {
      const inicio = performance.now();
      const duracao = gesto ? 280 : 360;
      const impulso = 48 / (Math.hypot(dx, dy) || 1);
      for (const indice of [atual, i]) {
        const s = simbolos[indice];
        // No clique a bola vem buscar o ícone na aba de destino.
        // Só durante o arraste ela própria é o destino móvel.
        const entrando = indice === i;
        const destinoX = entrando && gesto ? x : centros[indice];
        const destinoY = entrando ? (gesto ? y : repousoY) : altura / 2;
        // Em uma inversão, continuar de onde o símbolo já está.
        s.movimento = {
          inicio, duracao, x: s.x, y: s.y, peso: s.peso,
          dx: dx * impulso, dy: dy * impulso,
          rota: planejarRota(indice, s.x, s.y, destinoX, destinoY)
        };
      }
    }

    atual = i;
    gesto?.aoTrocarIcone?.(i);
  }

  function posicionarSimbolo(s, px, py, peso) {
    if (s.x !== px || s.y !== py) {
      s.x = px;
      s.y = py;
      s.trilha.setAttribute('transform', `translate(${px} ${py})`);
    }
    if (s.peso !== peso) {
      s.peso = peso;
      s.reflexo.setAttribute('opacity', Math.min(1, peso * 5));
    }
  }

  function moverSimbolos(tempo) {
    let animando = false;
    for (let i = 0; i < simbolos.length; i++) {
      const s = simbolos[i], m = s.movimento;
      const ativo = i === atual;
      if (!ativo && !m && s.peso === 0) continue;

      const px = ativo ? x : centros[i];
      let py = ativo ? y : altura / 2;
      if (ativo && retorno?.rota) py = alturaDaRota(retorno.rota, retorno.t, retorno.deY, repousoY);
      const peso = ativo ? 1 : 0;
      if (!m || reduzir.matches || tempo >= m.inicio + m.duracao) {
        posicionarSimbolo(s, px, py, peso);
        s.movimento = null;
        continue;
      }

      const t = limitar((tempo - m.inicio) / m.duracao, 0, 1);
      const u = suavizar(t);
      const impulso = m.rota ? 0 : t * (1 - t) ** 2;
      posicionarSimbolo(s,
        interpolar(m.x, px, u) + m.dx * impulso,
        m.rota ? alturaDaRota(m.rota, u, m.y, py) : interpolar(m.y, py, u) + m.dy * impulso,
        interpolar(m.peso, peso, u)
      );
      animando = true;
    }
    return animando;
  }

  // Clique, toque, teclado e soltura convergem para o mesmo retorno elástico.
  const intervaloRebote = .15;
  const frequencia = Math.PI / intervaloRebote;
  const amortecimento = -Math.log(.4) / intervaloRebote;

  function criarRetorno(dx, dy) {
    const distancia = Math.hypot(dx, dy);
    if (reduzir.matches || distancia < .1) return null;

    const inicio = performance.now();
    const duracao = .18 + .14 * distancia / (260 + distancia);
    const velocidade = distancia / duracao;
    const forca = 1 - Math.exp(-.5 * (distancia / diametro) ** 2);
    const chegada = 540 * Math.tanh(velocidade * .46 / 540) * forca;

    return tempo => {
      const segundos = Math.max(0, tempo - inicio) / 1000;
      if (segundos < duracao) {
        const t = segundos / duracao;
        return t * t * (3 - 2 * t + (t - 1) * chegada / velocidade);
      }
      // O quique começa na velocidade de chegada e conserva 40% por passagem.
      const t = segundos - duracao;
      const amplitude = (chegada / frequencia) * Math.exp(-amortecimento * t);
      return amplitude < .05 ? null : 1 + amplitude * Math.sin(frequencia * t) / distancia;
    };
  }

  function irPara(i) {
    if (gesto || i < 0 || i >= botoes.length || (i === atual && retorno)) return;
    const dx = centros[i] - x, dy = repousoY - y;
    selecionar(i, dx, dy);
    const progresso = criarRetorno(dx, dy);
    retorno = progresso ? {
      deX: x, deY: y, progresso, t: 0,
      rota: planejarRota(i, x, y, centros[i], repousoY)
    } : null;
    if (!retorno) {
      x = centros[i];
      y = repousoY;
    }
    agendar(animarBarra);
  }

  function posicionarBola(px, py) {
    const r = diametro / 2;
    x = limitar(px, localX(0) + r, localX(innerWidth) - r);
    y = limitar(py, localY(0) + r, localY(innerHeight) - r);
  }

  let anteriorX = NaN, anteriorY = NaN, ultimoQuadro = 0;
  let molasAtivas = false;

  function animarBarra(tempo) {
    if (retorno) {
      const t = reduzir.matches ? null : retorno.progresso(tempo);
      retorno.t = t ?? 1;
      posicionarBola(interpolar(retorno.deX, centros[atual], t ?? 1),
                     interpolar(retorno.deY, repousoY, t ?? 1));
      if (t === null) retorno = null;
    }

    const mudou = x !== anteriorX || y !== anteriorY;
    if (mudou) {
      indicador.style.transform = `translate3d(${x - largura / 2}px, ${y - repousoY}px, 0) translateX(-50%)`;
      janela.setAttribute('transform', `translate(${x} ${y})`);
      anteriorX = x;
      anteriorY = y;
    }
    if (mudou || molasAtivas) {
      const dt = !ultimoQuadro || reduzir.matches ? 1 : limitar((tempo - ultimoQuadro) / 1000, 0, 1 / 30);
      molasAtivas = deformar(x, y, dt);
      ultimoQuadro = tempo;
    }
    const trocando = moverSimbolos(tempo);
    return Boolean(retorno || molasAtivas || trocando);
  }

  // Arraste livre. A posição da bola só sugere abas ao se aproximar da barra.
  function segurar(e) {
    if (gesto || !e.isPrimary || e.button !== 0) return;
    medirBarra();
    gesto = {
      id: e.pointerId, inicioX: e.clientX, inicioY: e.clientY, arrastou: false,
      dx: e.clientX - caixa.left - x * escala,
      dy: e.clientY - caixa.top - y * escala
    };
    retorno = null;
    indicador.setPointerCapture(e.pointerId);
    barra.classList.add('arrastando');
  }

  function mover(px, py) {
    const deX = x, deY = y;
    gesto.px = px;
    gesto.py = py;
    posicionarBola(localX(px - gesto.dx), localY(py - gesto.dy));
    if (distanciaDaBarra(x, y) <= diametro * .8) {
      selecionar(abaMaisProxima(x), x - deX, y - deY);
    }
    agendar(animarBarra);
  }

  function arrastar(e) {
    if (e.pointerId !== gesto?.id) return;
    if (!gesto.arrastou && Math.hypot(e.clientX - gesto.inicioX, e.clientY - gesto.inicioY) < 3) return;
    gesto.arrastou = true;
    mover(e.clientX, e.clientY);
  }

  function encerrarGesto() {
    const id = gesto.id;
    gesto = null;
    barra.classList.remove('arrastando');
    if (indicador.hasPointerCapture(id)) indicador.releasePointerCapture(id);
  }

  function cancelarGesto() {
    if (!gesto) return;
    encerrarGesto();
    irPara(confirmada);
  }

  function soltar(e) {
    if (e.pointerId !== gesto?.id) return;
    if (e.type !== 'pointerup' || !gesto.arrastou) return cancelarGesto();
    mover(e.clientX, e.clientY);
    const confirmar = atual !== confirmada;
    encerrarGesto();
    if (confirmar && !botoes[atual].disabled) botoes[atual].click();
    else irPara(confirmada);
  }

  function navegar(e) {
    const foco = botoes.indexOf(e.target);
    const destinos = { ArrowLeft: foco - 1, ArrowRight: foco + 1, Home: 0, End: botoes.length - 1 };
    if (!Object.hasOwn(destinos, e.key)) return;
    e.preventDefault();
    const destino = botoes[destinos[e.key]];
    if (gesto || !destino || destino.disabled) return;
    // O clique pode abrir um modal que deve manter o foco.
    destino.focus({ preventScroll: true });
    destino.click();
  }

  // A aba ativa recebe o ponteiro na bolinha móvel, e as outras no botão.
  function instalarLimpeza() {
    const {duracao, posMs, velocidadeVolta, alturaMare, balancoDaMare,
      giroFlutuante, prepararAnel, acompanhar} = giroMais;
    const adicionar = buscar('#botao-navbar-adicionar');
    const trilha = simbolos[botoes.indexOf(adicionar)].trilha;
    // O desenho gira no próprio eixo, dentro do grupo que acompanha o arraste.
    const mais = document.createElementNS(trilha.namespaceURI, 'g');
    mais.style.transition = 'none';
    mais.append(trilha.firstElementChild);
    trilha.append(mais);
    const anelMovel = prepararAnel(indicador);
    const anelFixo = prepararAnel(adicionar);
    let giro = null;

    function terminar() {
      giro?.controle.abort();
      giro = null;
      mais.removeAttribute('transform');
      anelMovel(0, 0);
      anelFixo(0, 0);
      return false;
    }

    function tempoDoGiro(agora) {
      return Math.max(0, giro.voltando
        ? (giro.fim - agora) * velocidadeVolta
        : agora - giro.inicio);
    }

    function animarMais() {
      if (!giro) return false;
      const foraDoMais = giro.alvo === indicador && botoes[atual] !== adicionar;
      const tempo = tempoDoGiro(performance.now());
      if (giro.concluido && tempo >= duracao + posMs) return terminar();
      if (foraDoMais || (giro.voltando && !tempo)) {
        if (giro.controle.signal.aborted) return terminar();
        // Esconda o anel sem perder o contato enquanto outra opção é pré-visualizada.
        giro.anel(0, 0);
        mais.removeAttribute('transform');
        return false;
      }
      const t = Math.min(1, tempo / duracao);
      const pos = giro.concluido ? Math.max(0, tempo - duracao) : 0;
      giro.anel(t, pos, reduzir.matches);
      if (!reduzir.matches) {
        const dy = balancoDaMare(t, pos) * alturaMare * diametro / 64;
        const graus = giroFlutuante(t, pos) * 180 / Math.PI;
        mais.setAttribute('transform', 'translate(0 ' + dy + ') rotate(' + graus + ')');
      } else mais.removeAttribute('transform');
      return true;
    }

    const ehMais = alvo => alvo === adicionar || (alvo === indicador && botoes[confirmada] === adicionar);
    for (const alvo of [indicador, adicionar]) {
      alvo.addEventListener('contextmenu', e => {
        if (sessao && ehMais(alvo)) e.preventDefault();
      });
      alvo.addEventListener('pointerdown', e => {
        if (!ehMais(alvo) || !sessao || !e.isPrimary || e.button !== 0 || adicionar.disabled) return;
        const movel = alvo === indicador;
        if (movel && (gesto?.id !== e.pointerId || atual !== confirmada)) return;
        const inicio = confirmada, usuario = sessao, sala = window._salaAtual?.id;
        const id = window.rascunhosAtividade.edicaoPendente(sala, usuario.id);
        const salvo = window.rascunhosAtividade.abrir(sala, usuario.id, id && {id});
        const form = window._formState;
        const preenchido = () => movel
          ? form === window._formState && form?.podeLimpar()
          : salvo?.preenchido();
        if (!preenchido()) return;

        const agora = performance.now();
        const retomar = giro?.voltando && giro.alvo === alvo && giro.form === form &&
          giro.usuario === usuario && giro.chave === salvo?.chave;
        const credito = retomar ? tempoDoGiro(agora) : 0;
        if (giro && !retomar) terminar();
        const controle = new AbortController();
        const opcoes = {signal:controle.signal, capture:true};
        giro = {inicio:agora - credito, controle, alvo, form, usuario, chave:salvo?.chave,
          anel:movel ? anelMovel : anelFixo};
        let tempo;
        function recuar() {
          clearTimeout(tempo);
          if (giro.voltando) return;
          const agora = performance.now();
          giro.fim = agora + Math.min(duracao, tempoDoGiro(agora)) / velocidadeVolta;
          giro.voltando = true;
        }
        function cancelar() {
          if (controle.signal.aborted) return;
          controle.abort();
          recuar();
          if ((movel && atual !== inicio) || !tempoDoGiro(performance.now())) terminar();
        }
        function avancar() {
          if (movel && (gesto?.id !== e.pointerId || confirmada !== inicio)) return terminar();
          if (movel && atual !== inicio) return;
          const agora = performance.now();
          const acumulado = tempoDoGiro(agora);
          giro.inicio = agora - acumulado;
          giro.voltando = false;
          agendar(animarMais);
          tempo = setTimeout(concluir, Math.ceil(duracao - acumulado));
        }
        function concluir() {
          if (document.hidden || inicio !== confirmada || usuario !== sessao || sala !== window._salaAtual?.id ||
              adicionar.disabled || (movel && (gesto?.id !== e.pointerId || atual !== inicio)) ||
              !preenchido()) return cancelar();
          controle.abort();
          giro.concluido = true;
          if (movel) {
            cancelarGesto();
            form.limpar();
          } else {
            salvo.limpar();
            adicionar.click();
          }
        }
        const movimento = movel && acompanhar(e, alvo.getBoundingClientRect().width, recuar, avancar);
        // Trocar o ícone durante o arraste não confirma a navegação.
        if (movel) gesto.aoTrocarIcone = i => {
          if (i !== inicio) return recuar();
          movimento.voltarAoMais();
          // Ao voltar, mostre o recuo que ainda resta durante a espera.
          agendar(animarMais);
        };
        controle.signal.addEventListener('abort', () => {
          clearTimeout(tempo);
          if (movel) {
            movimento.encerrar();
            if (gesto?.id === e.pointerId) delete gesto.aoTrocarIcone;
          }
        }, {once:true});
        avancar();
        window.addEventListener('pointermove', evento => {
          if (evento.pointerId !== e.pointerId) return;
          if (movel) movimento.mover(evento);
          else if (Math.hypot(evento.clientX - e.clientX, evento.clientY - e.clientY) >= 10) cancelar();
        }, opcoes);
        window.addEventListener('pointerup', evento => {
          if (evento.pointerId !== e.pointerId) return;
          if (!giro.voltando && tempoDoGiro(performance.now()) >= duracao) concluir();
          else cancelar();
        }, opcoes);
        for (const tipo of ['pointercancel','lostpointercapture','pointerdown','blur','pagehide']) {
          window.addEventListener(tipo, cancelar, {...opcoes, capture:tipo !== 'blur'});
        }
        document.addEventListener('visibilitychange', cancelar, opcoes);
        if (!movel) alvo.addEventListener('pointerleave', cancelar, opcoes);
      });
    }
  }

  function ligarControles() {
    indicador.addEventListener('pointerdown', segurar);
    instalarLimpeza();
    indicador.addEventListener('pointermove', arrastar);
    for (const nome of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      indicador.addEventListener(nome, soltar);
    }
    menu.addEventListener('click', e => {
      // Uma segunda entrada não deve interromper o gesto ou remontar a aba aberta.
      const botao = e.target.closest('button');
      if (gesto || botao === botoes[confirmada]) {
        e.preventDefault();
        e.stopPropagation();
      } else if (!botao) {
        const destino = abaMaisProxima(localX(e.clientX));
        if (destino !== confirmada) botoes[destino].click();
      }
    }, true);
    menu.addEventListener('keydown', navegar);
    window.addEventListener('blur', cancelarGesto);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) cancelarGesto();
    });
    window.addEventListener('resize', () => requestAnimationFrame(ajustarEscala));
    window.addEventListener('load', ajustarEscala, { once: true });
    reduzir.addEventListener('change', () => agendar(animarBarra));
  }

  // A luz reage ao trajeto do mouse ou a um impulso por toque, sem contar o arraste do dedo.
  function iniciarLuz() {
    const luz = buscar('#luz-interativa');
    const pulso = buscar('.luz');
    const temMouse = matchMedia('(any-hover: hover)');
    const repouso = Number(luz.getAttribute('opacity'));
    let mouse = null, cargaMouse = 0, cargaToques = 0;
    let intensidade = repouso, anterior = 0;

    function proximidade(px, py) {
      const distancia = distanciaDaBarra(localX(px), localY(py));
      return 1 / (1 + (distancia / 145) ** 2);
    }

    function carregar(carga, impulso) {
      return 1 - (1 - carga) * Math.exp(-impulso);
    }

    function dissipar(carga, dt, duracao) {
      const restante = carga * Math.exp(-dt / duracao);
      return restante < .001 ? 0 : restante;
    }

    function iluminar(tempo) {
      const dt = Math.max(0, tempo - anterior);
      anterior = tempo;
      const perto = mouse ? proximidade(mouse.x, mouse.y) : 0;
      cargaMouse = dissipar(cargaMouse, dt, 350 + 950 * perto);
      cargaToques = dissipar(cargaToques, dt, 1300);
      const carga = interpolar(cargaToques, 1, cargaMouse);
      const alvo = repouso + .28 * perto + .48 * carga;
      const resposta = reduzir.matches ? 175 : (alvo > intensidade ? 75 : 215);
      intensidade = interpolar(alvo, intensidade, Math.exp(-dt / resposta));
      const continuar = carga > 0 || Math.abs(alvo - intensidade) > .001;
      if (!continuar) intensidade = alvo;
      luz.style.opacity = intensidade.toFixed(3);
      return continuar;
    }

    function atualizar() {
      if (document.hidden) return;
      if (!animacoes.has(iluminar)) anterior = performance.now();
      agendar(iluminar);
    }

    function semMouse() {
      pulso.classList.remove('com-mouse');
      mouse = null;
      cargaMouse = 0;
      atualizar();
    }

    function interagir(e) {
      if (document.hidden) return;
      if (e.pointerType !== 'mouse') {
        if (e.type === 'pointerdown') {
          cargaToques = carregar(cargaToques, .85);
          semMouse();
        }
        return;
      }
      if (!temMouse.matches || e.sourceCapabilities?.firesTouchEvents) return;
      const px = e.clientX, py = e.clientY;
      if (px < 0 || py < 0 || px >= innerWidth || py >= innerHeight) return semMouse();

      const percurso = mouse ? Math.hypot(px - mouse.x, py - mouse.y) / escala : 0;
      if (!mouse) pulso.classList.add('com-mouse');
      mouse = { x: px, y: py };
      const impulso = e.type === 'pointerdown' ? .85 : Math.min(percurso, 90) / 390;
      const peso = .07 + .93 * proximidade(px, py);
      cargaMouse = carregar(cargaMouse, impulso * peso);
      atualizar();
    }

    window.addEventListener('pointermove', interagir, { passive: true });
    window.addEventListener('pointerdown', interagir, { passive: true });
    document.documentElement.addEventListener('pointerenter', interagir);
    document.documentElement.addEventListener('pointerleave', semMouse);
    window.addEventListener('pointercancel', semMouse);
    window.addEventListener('resize', atualizar);
    window.addEventListener('blur', semMouse);
    temMouse.addEventListener('change', semMouse);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        cargaToques = 0;
        intensidade = repouso;
        luz.style.opacity = repouso;
      }
      semMouse();
    });
  }

  janela.setAttribute('r', diametro / 2);
  ajustarEscala();
  botoes.forEach((_, i) => marcarAba(i, i === atual));
  ligarControles();
  iniciarLuz();
  iniciarCristal(buscar('#canvas-indicador'));
  animarBarra(performance.now());

  return function moverParaBtn(botao) {
    const i = botoes.indexOf(botao);
    if (i < 0) return;
    if (gesto) encerrarGesto();
    if (i !== confirmada) {
      marcarAba(confirmada, false);
      marcarAba(i, true);
      confirmada = i;
    }
    medirBarra();
    irPara(i);
  };
}

const buttons = document.querySelectorAll('.nav-btn');
const moverParaBtn = criarNavbar(document.querySelector('.navbar-wrapper'));

let btnAnteriorAoModal = null; // guarda o botão ativo antes de abrir o modal

buttons.forEach(btn => btn.addEventListener('click', () => {
  if (btn.classList.contains('active')) return;
  // Captura o ativo atual ANTES de moveToBtn remover o .active
  if (btn.id === 'botao-navbar-adicionar') {
    btnAnteriorAoModal = document.querySelector('.nav-btn.active') || null;
    moverParaBtn(btn);
    atualizarNomeAba(btn.id);
    // NÃO chama renderAbaAtiva — conteúdo só some após login bem-sucedido
    // NÃO chama atualizarModoBotaoAcao — botão de ação não muda ao abrir modal
    return;
  }
  moverParaBtn(btn);
  atualizarNomeAba(btn.id);
  fecharEditorCalendario();
  fecharEditorMaterial();
  renderAbaAtiva(btn.id);
  atualizarModoBotaoAcao(sessao ? 'admin' : 'aluno', btn.id);
}));

/* Estado inicial */
(function inicializarNavbar() {
  const initBtn = document.getElementById('btn-calendario');
  moverParaBtn(initBtn);
  atualizarNomeAba('btn-calendario');
  // Os módulos defer precisam estar prontos antes da primeira renderização.
  window.addEventListener('DOMContentLoaded', async () => {
    await sessaoInicial;
    if (!conteudoTipo.firstElementChild) renderAbaAtiva('btn-calendario');
  }, { once: true });
  atualizarModoBotaoAcao('aluno', 'btn-calendario'); // estado inicial: aluno, calendário
})();


/* ══════════════════════════════════════════════════════════
   Modal de login — abrir / fechar
   ══════════════════════════════════════════════════════════ */
const modalLogin     = document.getElementById('modal-login');
let btnAdd           = document.getElementById('botao-navbar-adicionar');
const btnFecharModal = document.getElementById('botao-fechar-modal-login');

let typewriterIniciado = false;

function abrirModalLogin(evento) {
  modalLogin.inert = false;
  modalLogin.classList.add('aberto');
  // Pelo toque, o teclado virtual só abre quando o campo for escolhido.
  const focoInicial = evento?.detail ? btnFecharModal : document.getElementById('campo-usuario-login');
  focoInicial.focus({ preventScroll: true });
  if (!typewriterIniciado) {
    typewriterIniciado = true;
    iniciarAnimacaoTituloLogin();
  }
}

function fecharModalLogin(loginBemSucedido) {
  modalLogin.classList.remove('aberto');
  limparErroLogin();
  if (!loginBemSucedido) {
    const destino = btnAnteriorAoModal || document.getElementById('btn-calendario');
    moverParaBtn(destino);
    atualizarNomeAba(destino.id);
    atualizarModoBotaoAcao(sessao ? 'admin' : 'aluno', destino.id);
    btnAnteriorAoModal = null;
    btnAdd.focus({ preventScroll: true });
  }
}

btnAdd.addEventListener('click', evento => {
  if (sessao) abrirModalCadastroTarefa();
  else abrirModalLogin(evento);
});
btnFecharModal.addEventListener('click', (e) => {
  e.stopPropagation();
  fecharModalLogin(false);
});

/* Fechar ao clicar fora do card */
modalLogin.addEventListener('click', (e) => {
  if (e.target === modalLogin) fecharModalLogin(false);
});

/* Fechar com Escape */
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && modalLogin.classList.contains('aberto')) fecharModalLogin(false);
});


/* A restauração mantém a aba solicitada. Só o login manual abre o formulário. */
function aplicarSessaoRepre(data) {
  sessao = { id:data.id, username:data.username, role:data.role };
  nomesAbas[btnAdd.id] = { nome: 'adicionar', id: 'aba-adicionar' };
  atualizarBotaoFormulario(posicaoFormularioSalvo().edicao);
  atualizarModoBotaoAcao('admin', document.querySelector('.nav-btn.active')?.id);
  montarPaineisEditor();
}

async function restaurarSessaoAdmin() {
  const salaId = Number(window._salaAtual?.id);
  if (!Number.isSafeInteger(salaId) || salaId <= 0) return;
  try {
    const resposta = await fetch('/api/sessao?sala_id=' + salaId, {
      method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(6000),
    });
    if (!resposta.ok) return;
    const { usuario } = await resposta.json();
    if (usuario && Number(usuario.sala_id) === salaId && Number(window._salaAtual?.id) === salaId) {
      aplicarSessaoRepre(usuario);
    }
  } catch {
    // Sem confirmação do servidor, a sala abre somente para consulta.
  }
}

try { localStorage.removeItem('usuarioLogado'); } catch {}
const sessaoInicial = restaurarSessaoAdmin();

window.addEventListener('storage', evento => {
  if (evento.key === 'salaAtual' || evento.key === null) location.replace('/calendario');
  else if (evento.key === 'saidaAdmin' && sessao) location.reload();
  else if (sessao && !window._formState && evento.key?.startsWith('quadro:rascunho:')) {
    atualizarBotaoFormulario(posicaoFormularioSalvo().edicao);
  }
});

window.addEventListener('pageshow', evento => {
  if (evento.persisted) location.reload();
});

async function sairPelasConfiguracoes(evento) {
  const botao = evento.currentTarget;
  const trocarSala = botao.id === 'botao-sair-sala';
  const painel = botao.closest('#lista-manual');
  const botoes = painel.querySelectorAll('.manual-config-sair-sala');
  const mensagem = painel.querySelector('#mensagem-saida');
  mensagem.textContent = '';
  botoes.forEach(item => { item.disabled = true; });
  try {
    const resposta = await fetch('/api/logout', {
      method: 'POST', cache: 'no-store', keepalive: true, signal: AbortSignal.timeout(10000),
    });
    if (!resposta.ok || !(await resposta.json()).ok) throw new Error();
  } catch {
    mensagem.textContent = 'Não foi possível sair. Verifique a conexão e tente de novo.';
    botoes.forEach(item => { item.disabled = false; });
    return;
  }
  sessao = null;
  await recolherModal(painel.closest('.modal-overlay'));
  if (trocarSala) {
    window._salaAtual = window._codigoSalaAtual = null;
    try { localStorage.removeItem('salaAtual'); } catch {}
    location.replace('/calendario');
  } else {
    try { localStorage.setItem('saidaAdmin', String(Date.now())); } catch {}
    location.replace('/configuracoes-funcao-de-uso');
  }
}


/* ══════════════════════════════════════════════════════════
   Formulário de adicionar tarefa — HTML template
   ══════════════════════════════════════════════════════════ */
const _htmlFormulario = `
<main id="formu-all">
  <form id="formu" method="post" enctype="multipart/form-data">
    <ul id="lista-campos-formulario">
      <li class="campo-prof">
        ${campoDe('professor')}
      </li>
      <li class="campo-area">
        <a class="nome-campo">Área:</a>
        <div id="painel-area">
          <label class="editor-nome-area">
            <input id="texto-materia" type="text" aria-label="Nome da área" aria-autocomplete="inline" autocomplete="off" spellcheck="false" autocapitalize="characters" enterkeyhint="done">
            <span class="texto-sugestao" aria-hidden="true"></span>
          </label>
          <div id="deslizador-container">
            <div id="deslizador-trilha"></div>
            <div id="deslizador-bola"></div>
            <input type="range" min="0" max="6" step="1" value="0" id="deslizador" aria-label="Área de conhecimento" name="deslizador">
          </div>
        </div>
      </li>
      <li class="campo-prioridade" role="radiogroup" aria-labelledby="titulo-prioridade">
        <span class="nome-campo" id="titulo-prioridade">Prioridade:</span>
        <div id="container-prioridade">
          <label for="prioridade-baixa">baixa</label>
          <div id="container-chave-prioridade">
            <input class="controle-prioridade-invisivel" type="radio" id="prioridade-baixa" name="prioridade" value="baixa" checked>
            <input class="controle-prioridade-invisivel" type="radio" id="prioridade-alta" name="prioridade" value="alta">
            <div class="trilha-fundo" aria-hidden="true"><div class="botao-bola"></div></div>
          </div>
          <label for="prioridade-alta">alta</label>
        </div>
      </li>
      <li class="campo-tipo">
        <a class="nome-campo" id="nome-campo-tipo">Tipo:</a>
        <input type="hidden" name="tipo" id="input-tipo-valor" value="selecione">
        <div id="menu-externo">
          <div id="menu-interno" aria-labelledby="nome-campo-tipo texto-selecao">
            <span id="texto-selecao">selecione</span>
            <svg id="icone-seta-tipo" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
              <path d="m6 9 6 6 6-6"/>
            </svg>
          </div>
          <div id="lista-opcoes">
            <div class="opcao opcao-azul" data-valor="Tarefa"><span id="texto-opcao-tarefa">tarefas curriculares</span></div>
            <div class="opcao opcao-verde" data-valor="Projeto"><span id="texto-opcao-projeto">projetos disciplinares</span></div>
            <div class="opcao opcao-amarela" data-valor="Teste"><span id="texto-opcao-teste">simulados formativos</span></div>
            <div class="opcao opcao-vermelha" data-valor="Prova"><span id="texto-opcao-prova">avaliações somativas</span></div><div class="opcao opcao-roxa" data-valor="Evento"><span id="texto-opcao-evento">eventos educacionais</span></div>
          </div>
        </div>
      </li>
      <li class="campo-data">
        <a class="nome-campo">Data:</a>
        <div class="entrada-data">
          <input type="text" id="dia" name="dia" aria-label="Dia" maxlength="2" placeholder="DD" inputmode="numeric" autocomplete="off">
          <span class="separador">/</span>
          <input type="text" id="mes" name="mes" aria-label="Mês" maxlength="2" placeholder="MM" inputmode="numeric" autocomplete="off">
          <span class="separador">/</span>
          <input type="text" id="ano" name="ano" aria-label="Ano" maxlength="4" placeholder="AAAA" inputmode="numeric" autocomplete="off">
        </div>
      </li>
      <li class="bloco-descricao">
        <a class="nome-campo">Descrição:</a>
        <div class="fundo-titulo">
          <input id="entrada-titulo" name="entrada-titulo" autocomplete="off" placeholder="título aqui..." type="text">
        </div>
        <div id="container-detalhes">
          <textarea id="entrada-detalhes" name="entrada-detalhes" placeholder="detalhes aqui..." rows="50"></textarea>
          <div class="preview-detalhes" aria-hidden="true"></div>
          <div id="botoes-descricao">
            <button type="button" id="botao-remover-descricao" aria-label="Remover atividade">
              <svg id="icone-tampa-lixeira" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" fill="none" stroke-linecap="round" stroke-linejoin="round">
                <path d="M3 6h18"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
              </svg>
              <svg id="icone-cesto-lixeira" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" fill="none" stroke-linecap="round" stroke-linejoin="round">
                <path d="M10 11v6"/><path d="M14 11v6"/>
                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/>
                <path d="M5 6h14"/>
              </svg>
            </button>
            <label for="bloco-arquivo-anexo" id="botao-anexar-arquivo" data-dica="anexar">
              <svg id="icone-pasta-tras" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
                <path d="M4 20a2 2 0 0 1 -2-2V8a2 2 0 0 1 2-2h7.9a2 2 0 0 0 1.69-.9L14.4 3.9A2 2 0 0 1 16.07 3H20a2 2 0 0 1 2 2v13a2 2 0 0 1 -2 2Z"/>
              </svg>
              <svg id="icone-pasta-meio" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
                <path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>
              </svg>
              <svg id="icone-pasta-frente" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
                <path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>
              </svg>
              <input type="file" id="bloco-arquivo-anexo" name="bloco-arquivo-anexo" class="input-arquivo-oculto" multiple>
            </label>
            <button type="button" id="botao-expandir" data-dica="expandir" aria-label="Expandir detalhes">
              <input type="hidden" id="marcador-tem-anexo" name="marcador-tem-anexo" value="0">
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round">
                <g transform="translate(18 6)">
                  <path d="M-3 3 3-3 M-3-3H3V3"/>
                </g>
                <g transform="translate(6 18) rotate(180)">
                  <path d="M-3 3 3-3 M-3-3H3V3"/>
                </g>
              </svg>
            </button>
          </div>
        </div>
        <div id="painel-arquivos-anexados" class="arquivos-anexados"></div>
      </li>
      <li id="secao-envio">
        <button type="submit" id="botao-postar">Postar</button>
        <div class="secao-duplica">
          <button type="button" id="botao-descricao-anterior" aria-label="Atividade anterior">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round">
              <path d="m15 18-6-6 6-6"/>
            </svg>
          </button>
          <button type="button" id="botao-adicionar-descricao" aria-label="Duplicar atividade">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round">
              <path d="M5 12h14"/><path d="M12 5v14"/>
            </svg>
          </button>
          <button type="button" id="botao-descricao-seguinte" aria-label="Próxima atividade">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round">
              <path d="m9 18 6-6-6-6"/>
            </svg>
          </button>
        </div>
      </li>
    </ul>
  </form>
</main>
`;

/* ══════════════════════════════════════════════════════════
   Inicializar toda a lógica do formulário após montagem no DOM
   (equivalente ao index.js, executado no contexto do conteudo-tipo)
   ══════════════════════════════════════════════════════════ */
function _inicializarLogicaFormulario(itemEdicao, dataEscolhida) {
  // Um só formulário visível. Cada atividade tem seus próprios valores e anexos.
  const limiteAtividades = 5;
  const formulario = document.getElementById('formu');
  const state = {
    atividades: [{ edicao: itemEdicao, arquivos: [], erros: [] }],
    currentIndex: 0,
    get atual() { return this.atividades[this.currentIndex]; },
    userWantsExpanded: false
  };
  window._formState = state;
  const rascunho = window.rascunhosAtividade.abrir(window._salaAtual?.id, sessao?.id, itemEdicao);
  const ouvintes = new AbortController();
  state.desmontar = () => ouvintes.abort();
  let restaurando = true;
  const cargo = formulario.querySelector('#prefixo-professor');
  let avisoExibido = false;

  function avisarFalhaLocal(parte) {
    if (avisoExibido || !formulario.isConnected) return;
    avisoExibido = true;
    state.avisar('armazenamento indisponível', parte === 'anexos'
      ? 'os anexos podem ser perdidos ao fechar o aplicativo.'
      : 'o rascunho pode ser perdido ao fechar o aplicativo.');
  }

  function salvarRascunho() {
    if (restaurando || !formulario.isConnected || !rascunho || !sessao) return;
    guardarAtividade();
    rascunho.salvar(state, !cargo.hidden, avisarFalhaLocal);
  }

  function avisarMudanca() {
    salvarRascunho();
    document.dispatchEvent(new CustomEvent('formstate-changed'));
  }

  const restaurarArea = window.areaAtividade.instalar(formulario.querySelector('.campo-area'), itemEdicao);
  const restaurarAutor = instalarCampoAutor('professor', itemEdicao, salvarRascunho);
  const restaurarTipo = window.tiposAtividade.instalar(itemEdicao);

  // ── Campos data ───────────────────────────────────────
  (function inicializarCamposData() {
    const diaI = document.getElementById('dia');
    const mesI = document.getElementById('mes');
    const anoI = document.getElementById('ano');
    const seps = document.querySelectorAll('.separador');
    if (!diaI) return;
    function atualizarSeps() {
      const tem = diaI.value || mesI.value || anoI.value;
      seps.forEach(s => s.classList.toggle('sem-data', !tem));
    }
    atualizarSeps();
    [diaI, mesI, anoI].forEach(i => i.addEventListener('input', e => { e.target.value = e.target.value.replace(/[^0-9]/g,''); atualizarSeps(); }));
    diaI.addEventListener('input', e => { if (e.target.value.length === 2) mesI.focus(); });
    mesI.addEventListener('input', e => { if (e.target.value.length === 2) anoI.focus(); });
    mesI.addEventListener('keydown', e => { if (e.key === 'Backspace' && mesI.value.length === 0) diaI.focus(); });
    anoI.addEventListener('keydown', e => { if (e.key === 'Backspace' && anoI.value.length === 0) { mesI.focus(); atualizarSeps(); } });
  })();

  const restaurarData = window.datasAtividade.instalar(itemEdicao);
  const lista = formulario.querySelector('#lista-campos-formulario');
  const desc = lista.querySelector('.bloco-descricao');
  const titulo = desc.querySelector('#entrada-titulo');
  const detalhes = desc.querySelector('#entrada-detalhes');
  const btnAdd = lista.querySelector('#botao-adicionar-descricao');
  const btnAnt = lista.querySelector('#botao-descricao-anterior');
  const btnSeg = lista.querySelector('#botao-descricao-seguinte');
  const btnRem = desc.querySelector('#botao-remover-descricao');
  const botaoPostar = lista.querySelector('#botao-postar');

  function guardarAtividade() {
    const campos = formulario.elements;
    state.atual.dados = {
      'entrada-professor': limparNomeAutor(campos['entrada-professor'].value),
      prefixo_autor: funcaoDoCampo('professor'),
      area: window.areaAtividade.nomes[campos.deslizador.valueAsNumber],
      ...window.areaAtividade.valores(formulario.querySelector('#texto-materia')),
      prioridade: campos.prioridade.value,
      tipo: campos.tipo.value,
      dia: campos.dia.value, mes: campos.mes.value, ano: campos.ano.value,
      data_fim: campos.data_fim.value,
      'entrada-titulo': titulo.value,
      'entrada-detalhes': detalhes.value
    };
    state.atual.rolagem = detalhes.scrollTop;
  }

  // ── Descrição e anexos ────────────────────────────────
  (function inicializarBlocoDescricao() {
    const overlayAnexo = (function() {
      const overlay = document.createElement('div');
      overlay.inert = true;
      overlay.className = 'modal-overlay';
      overlay.setAttribute('role', 'alertdialog');
      overlay.setAttribute('aria-modal', 'true');
      const aviso = document.createElement('div');
      aviso.className = 'anexo-com-erro';
      const span = document.createElement('span');
      span.className = 'texto-anexo-com-erro';
      const h2 = document.createElement('h2');
      const h3 = document.createElement('h3');
      span.appendChild(h2); span.appendChild(h3);
      const botaoOk = document.createElement('button');
      botaoOk.type = 'button'; botaoOk.textContent = 'ok';
      const fechar = () => {
        overlay.classList.remove('aberto');
        overlay.inert = true;
      };
      botaoOk.onclick = fechar;
      overlay.addEventListener('click', e => { if (e.target === overlay) fechar(); });
      overlay.addEventListener('keydown', e => {
        if (e.key === 'Tab') e.preventDefault();
        if (e.key === 'Escape') fechar();
      });
      aviso.appendChild(span); aviso.appendChild(botaoOk);
      overlay.appendChild(aviso); document.body.appendChild(overlay);
      return overlay;
    })();
    ouvintes.signal.addEventListener('abort', () => overlayAnexo.remove(), {once:true});

    function exibirAvisoAnexo(h2, h3) {
      overlayAnexo.querySelector('h2').textContent = h2;
      overlayAnexo.querySelector('h3').textContent = h3;
      overlayAnexo.setAttribute('aria-label', h2 + '. ' + h3);
      overlayAnexo.inert = false;
      overlayAnexo.classList.add('aberto');
      overlayAnexo.querySelector('button').focus();
    }
    state.avisar = exibirAvisoAnexo;

    function formatarPreviewDescricao(texto) {
      if (!texto || typeof texto !== 'string') return '';
      let s = texto.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
      s = Recorrencia.destacar(s);
      s = formatarNegritoDescricao(s, true);
      s = formatarLinksDescricao(s, 'texto-link-descricao');
      s = s.replace(/\n/g,'<br>');
      return s;
    }

    const btnAnexo = desc.querySelector('#botao-anexar-arquivo');
    const marcador = desc.querySelector('#marcador-tem-anexo');
    const painelArquivos = desc.querySelector('#painel-arquivos-anexados');
    function atualizarEstadoBotaoAnexo() {
      const temArq = state.atual.arquivos.length > 0;
      const temTxt = titulo.value.trim().length > 0 || _contarCaracteresUteis(detalhes.value, true) > 0;
      btnAnexo.classList.toggle('tem-descricao', temTxt || temArq);
      btnAnexo.classList.toggle('tem-arquivos', temArq);
      marcador.value = temArq ? '1' : '0';
    }

    function renderizarArquivos() {
      painelArquivos.replaceChildren();
      const {arquivos} = state.atual;
      arquivos.forEach((arquivo, i) => {
        const preview = document.createElement('div');
        preview.className = 'arquivo-preview';
        const ext = arquivo.name.split('.').pop().toUpperCase().substring(0,4);
        preview.innerHTML = `
          <div class="botao-excluir-arquivo">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line>
            </svg>
          </div>
          <div class="arquivo-icone"${arquivo._existente ? ' style="cursor:pointer" data-dica="visualizar"' : ''}></div>
          <div class="arquivo-nome" data-dica-corte></div>
        `;
        preview.querySelector('.arquivo-icone').textContent = ext;
        preview.querySelector('.arquivo-nome').textContent = arquivo.name;
        if (arquivo._existente) {
          const abrir = preview.querySelector('.arquivo-icone');
          habilitarBotao(abrir, 'Visualizar ' + arquivo.name);
          abrir.addEventListener('click', async e => {
            e.stopPropagation();
            try { await abrirAnexoNoVisualizador(arquivo._path); }
            catch(err) { console.error(err); alert(err.message); }
          });
        }
        const remover = preview.querySelector('.botao-excluir-arquivo');
        habilitarBotao(remover, 'Remover ' + arquivo.name);
        remover.onclick = e => {
          e.stopPropagation();
          arquivos.splice(i, 1);
          atualizarExibicao();
          avisarMudanca();
        };
        painelArquivos.appendChild(preview);
      });
    }

    const campos = lista.querySelectorAll(':scope > li:not(.bloco-descricao, #secao-envio)');

    // Ao redimensionar, mantenha o fim do texto à vista se a leitura já estava lá.
    const seguirFim = new WeakSet();
    const rolagemDetalhes = new ResizeObserver(entradas => {
      for (const { target: campo } of entradas) {
        if (!campo.clientHeight) continue;
        if (seguirFim.has(campo)) campo.scrollTop = campo.scrollHeight;
        campo.nextElementSibling.scrollTop = campo.scrollTop;
      }
    });

    const btnExp = desc.querySelector('#botao-expandir');
    const caixa = desc.querySelector('#container-detalhes');
    const prevDet = desc.querySelector('.preview-detalhes');
    const inputArq = desc.querySelector('input[type="file"]');
    habilitarBotao(btnAnexo, 'Anexar arquivos');

    function atualizarExibicao(troca = false) {
      const aberta = state.userWantsExpanded;
      const mostrarArquivos = aberta && state.atual.arquivos.length > 0;
      if (troca) seguirFim.delete(detalhes);
      else if (btnExp.classList.contains('ativo') !== aberta ||
               caixa.classList.contains('tem-arquivos') !== mostrarArquivos) {
        const falta = detalhes.scrollHeight - detalhes.clientHeight - detalhes.scrollTop;
        const ultimo = document.activeElement === detalhes && detalhes.selectionEnd === detalhes.value.length;
        if ((detalhes.scrollTop > 0 || ultimo) && falta <= parseFloat(getComputedStyle(detalhes).paddingBottom) + 2) {
          seguirFim.add(detalhes);
        } else seguirFim.delete(detalhes);
      }
      lista.classList.toggle('descricao-expandida', aberta);
      campos.forEach(campo => { campo.inert = aberta; });
      btnExp.setAttribute('aria-expanded', String(aberta));
      btnExp.setAttribute('aria-label', aberta ? 'Recolher detalhes' : 'Expandir detalhes');
      btnExp.dataset.dica = aberta ? 'recolher' : 'expandir';
      btnExp.classList.toggle('ativo', aberta);
      caixa.classList.toggle('tem-arquivos', mostrarArquivos);
      atualizarEstadoBotaoAnexo();
      painelArquivos.inert = !mostrarArquivos;
      if (troca || painelArquivos.childElementCount !== state.atual.arquivos.length) renderizarArquivos();
    }
    state.atualizarExibicao = atualizarExibicao;

    function atualizarEspelho() {
      if (Recorrencia.frequencia(detalhes.value) || /!(?:halloween|minecraft|chocolate)\b/i.test(detalhes.value)) detalhes.spellcheck = false;
      else detalhes.removeAttribute('spellcheck');
      prevDet.innerHTML = formatarPreviewDescricao(detalhes.value);
      prevDet.scrollTop = detalhes.scrollTop;
      prevDet.scrollLeft = detalhes.scrollLeft;
    }
    acompanharLigaduras(titulo);
    acompanharLigaduras(detalhes);
    rolagemDetalhes.observe(detalhes);
    titulo.addEventListener('input', atualizarEstadoBotaoAnexo);
    detalhes.addEventListener('input', () => { atualizarEstadoBotaoAnexo(); atualizarEspelho(); });
    detalhes.addEventListener('scroll', () => {
      prevDet.scrollTop = detalhes.scrollTop;
      prevDet.scrollLeft = detalhes.scrollLeft;
    });
    atualizarEspelho();

    btnExp.addEventListener('pointerdown', e => {
      if (document.activeElement === detalhes || document.activeElement === titulo) e.preventDefault();
    });
    btnExp.addEventListener('click', () => {
      state.userWantsExpanded = !state.userWantsExpanded;
      atualizarExibicao();
      salvarRascunho();
    });

    inputArq.addEventListener('change', () => {
      const novos = Array.from(inputArq.files);
      const {arquivos} = state.atual;
      if (arquivos.length + novos.length > 10) exibirAvisoAnexo('muitos dados','envie até 10 arquivos por atividade');
      else if (novos.some(a => a.size > 50*1024*1024)) exibirAvisoAnexo('arquivo grande','compacte ou reduza o arquivo enviado');
      else if (novos.some(a => arquivos.some(f => f.name===a.name && f.size===a.size))) exibirAvisoAnexo('mesmo arquivo?','tente colocar algo diferente');
      else arquivos.push(...novos);
      inputArq.value = '';
      atualizarExibicao();
      avisarMudanca();
    });
    atualizarExibicao();
  })();

  function atualizarNavegacao(sentido) {
    const total = state.atividades.length;
    const pos = state.currentIndex;
    lista.classList.toggle('mais-descricao', total > 1);
    btnAnt.disabled = pos === 0;
    btnSeg.disabled = pos === total - 1;
    btnAdd.disabled = total >= limiteAtividades;
    btnRem.disabled = total === 1;
    const edicao = state.atividades[0].edicao;
    atualizarBotaoFormulario(edicao);
    botaoPostar.textContent = edicao ? 'Salvar' : 'Postar';
    if (edicao) {
      formulario.dataset.modoEdicao = '1';
      formulario.dataset.itemIdEdicao = String(edicao.id);
    } else {
      delete formulario.dataset.modoEdicao;
      delete formulario.dataset.itemIdEdicao;
    }
    const subtitulo = subtituloAtividade(total, pos, edicao);
    if (subtitulo === formulario.dataset.subtitulo) return;
    formulario.dataset.subtitulo = subtitulo;
    const abaAtual = 'botao-navbar-adicionar';
    if (ultimoIdNomeAba === abaAtual && abaNome.id === 'aba-adicionar' && abaNome.textContent !== subtitulo) {
      atualizarNomeAba(abaAtual, sentido);
    }
  }

  function mostrarAtividade(indice, editarCargo = false) {
    const anterior = restaurando;
    restaurando = true;
    const sentido = indice > state.currentIndex ? 1 : -1;
    state.currentIndex = indice;
    const {dados, rolagem} = state.atual;
    restaurarAutor(dados['entrada-professor'], dados.prefixo_autor, editarCargo);
    restaurarArea(dados);
    formulario.elements.prioridade.value = dados.prioridade;
    restaurarTipo(dados.tipo);
    restaurarData(dados);
    titulo.value = dados['entrada-titulo'];
    detalhes.value = dados['entrada-detalhes'];
    titulo.dispatchEvent(new Event('input', {bubbles:true}));
    detalhes.dispatchEvent(new Event('input', {bubbles:true}));
    atualizarNavegacao(sentido);
    state.atualizarExibicao(true);
    detalhes.scrollTop = rolagem || 0;
    titulo.scrollLeft = 0;
    mostrarErros();
    restaurando = anterior;
    avisarMudanca();
  }

  function navegar(passo) {
    const destino = state.currentIndex + passo;
    if (!state.atividades[destino]) return;
    guardarAtividade();
    mostrarAtividade(destino);
  }

  btnAnt.addEventListener('click', () => navegar(-1));
  btnSeg.addEventListener('click', () => navegar(1));
  btnAdd.addEventListener('click', () => {
    if (state.atividades.length >= limiteAtividades) return;
    guardarAtividade();
    // Os arquivos são imutáveis. Cada cópia recebe sua própria lista e nunca o id da original.
    const {dados, arquivos, rolagem} = state.atual;
    state.atividades.push({ dados: {...dados}, arquivos: [...arquivos], rolagem, erros: [] });
    mostrarAtividade(state.atividades.length - 1);
    if (state.atividades.length === 2 && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      btnRem.animate(
        [{ transform: 'scale(0)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }],
        { duration: 500, easing: 'cubic-bezier(0.4, 0, 0.2, 1)' }
      );
    }
  });
  btnRem.addEventListener('click', () => {
    if (state.atividades.length <= 1) return;
    state.atividades.splice(state.currentIndex, 1);
    mostrarAtividade(Math.min(state.currentIndex, state.atividades.length - 1));
  });

  // ── Envio ─────────────────────────────────────────────
  let envioEmAndamento = false;
  let overlayEnvio = null;

  const mostrarCarregamentoEnvio = () => {
    if (envioEmAndamento) return false;

    envioEmAndamento = true;
    formulario.inert = true;
    botaoPostar.disabled = true;

    overlayEnvio = document.createElement('div');
    overlayEnvio.id = 'overlay-envio-atividade';
    overlayEnvio.className = 'modal-overlay aberto';
    overlayEnvio.innerHTML = _criarIconeCarregandoHTML();
    document.body.appendChild(overlayEnvio);

    return true;
  };

  const esconderCarregamentoEnvio = () => {
    envioEmAndamento = false;
    formulario.inert = false;
    botaoPostar.disabled = false;
    if (overlayEnvio) overlayEnvio.remove();
    overlayEnvio = null;
  };

  let edicaoConfirmada = null;
  function informarFalha(titulo, mensagem) {
    esconderCarregamentoEnvio();
    if (formulario.isConnected) state.avisar(titulo, mensagem);
  }
  function concluirEnvio(dia, mes, ano) {
    esconderCarregamentoEnvio();
    if (!formulario.isConnected) return;
    mesAtual = mes;
    anoAtual = ano;
    diaAposEnvio = formulario.elements.data_fim.value ? null : { dia, mes, data: formatarDataParaComparacao(dia, mes, ano), prioridade: formulario.elements.prioridade.value };
    document.getElementById('btn-calendario').click();
  }

  let sincronizacaoErroPendente = null;

  const sincronizarAnimacoesErro = () => {
    if (sincronizacaoErroPendente !== null) {
      cancelAnimationFrame(sincronizacaoErroPendente);
    }

    sincronizacaoErroPendente = requestAnimationFrame(() => {
      sincronizacaoErroPendente = null;

      const valorDuracao = getComputedStyle(document.documentElement)
        .getPropertyValue('--dur')
        .trim();
      const numeroDuracao = parseFloat(valorDuracao);
      const duracao = Number.isFinite(numeroDuracao) && numeroDuracao > 0
        ? (valorDuracao.endsWith('s') && !valorDuracao.endsWith('ms')
            ? numeroDuracao * 1000
            : numeroDuracao)
        : 1500;

      const tempoTimeline = document.timeline?.currentTime;
      const agora = Number.isFinite(tempoTimeline)
        ? tempoTimeline
        : performance.now();
      const faseGlobal = ((agora % duracao) + duracao) % duracao;

      document.querySelectorAll(
        '#formu li.erro-envio, ' +
        '#botao-descricao-anterior.erro-guia, ' +
        '#botao-descricao-seguinte.erro-guia'
      ).forEach(elemento => {
        elemento.getAnimations().forEach(animacao => {
          if (
            typeof animacao.animationName === 'string' &&
            animacao.animationName.startsWith('vibracao-decrescente')
          ) {
            animacao.currentTime = faseGlobal;
            animacao.play();
          }
        });
      });
    });
  };

  function validarAtividade({dados}) {
    const erros = [];
    if (!dados['entrada-professor']) erros.push('.campo-prof');
    if (!window.tiposAtividade.valido(dados.tipo)) erros.push('.campo-tipo');
    if (!window.datasAtividade.validar(dados)) erros.push('.campo-data');
    if (_contarCaracteresUteis(dados['entrada-titulo']) < 5) erros.push('#entrada-titulo');
    if (_contarCaracteresUteis(dados['entrada-detalhes'], true) < 10) erros.push('#entrada-detalhes');
    return erros;
  }

  function mostrarErros() {
    const {erros} = state.atual;
    for (const el of lista.querySelectorAll('.erro-envio')) el.classList.remove('erro-envio');
    for (const seletor of erros) lista.querySelector(seletor).classList.add('erro-envio');
    desc.classList.toggle('erro-envio', erros.some(s => s.startsWith('#entrada-')));
    if (state.userWantsExpanded && erros.some(s => s.startsWith('.campo-'))) {
      state.userWantsExpanded = false;
      state.atualizarExibicao();
    }
    btnAnt.classList.toggle('erro-guia', state.atividades.some((a, i) => i < state.currentIndex && a.erros.length));
    btnSeg.classList.toggle('erro-guia', state.atividades.some((a, i) => i > state.currentIndex && a.erros.length));
    sincronizarAnimacoesErro();
  }

  function limparErro(e) {
    if (!state.atual.erros.length) return;
    const restantes = state.atual.erros.filter(seletor => !e.target.closest(seletor));
    if (restantes.length === state.atual.erros.length) return;
    state.atual.erros = restantes;
    mostrarErros();
  }
  formulario.addEventListener('focusin', limparErro);
  formulario.addEventListener('mousedown', limparErro);
  formulario.addEventListener('input', e => { if (e.isTrusted) limparErro(e); });

  async function salvarEdicao({edicao, dados, arquivos}) {
    const {area, nome_area, cor_area, prefixo_autor, tipo, prioridade, dia, mes, ano, data_fim} = dados;
    const corpo = JSON.stringify({
      area, nome_area: nome_area || null, cor_area: cor_area || null,
      professor: dados['entrada-professor'], prefixo_autor, tipo, prioridade,
      data: [ano, mes.padStart(2,'0'), dia.padStart(2,'0')].join('-'),
      data_fim: data_fim || null,
      descricao_titulo: dados['entrada-titulo'],
      descricao_detalhes: dados['entrada-detalhes']
    });
    const url = '/api/atividades/' + encodeURIComponent(edicao.id);
    // Uma nova tentativa retoma a etapa pendente sem repetir a edição.
    if (edicaoConfirmada !== corpo) {
      const resposta = await fetch(url, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: corpo
      });
      if (!resposta.ok || (await resposta.json()).error) throw new Error('erro ao salvar');
      edicaoConfirmada = corpo;
    }
    const existentes = arquivos.filter(a => a._existente).map(a => a._path);
    const novos = arquivos.filter(a => !a._existente);
    if (!novos.length && JSON.stringify(existentes) === JSON.stringify(edicao.arquivos || [])) return;
    const anexos = new FormData();
    anexos.append('_anexos_existentes', JSON.stringify(existentes));
    novos.forEach(f => anexos.append('arquivo', f, f.name));
    const resposta = await fetch(url + '/anexos', {method:'POST', body:anexos});
    if (!resposta.ok || (await resposta.json()).error) throw new Error('erro nos anexos');
  }

  async function postarAtividade({dados, arquivos}, anexosSalvos, salaId) {
    const fd = new FormData();
    for (const [chave, valor] of Object.entries(dados)) fd.append(chave, valor);
    fd.append('marcador-tem-anexo', arquivos.length ? '1' : '0');
    for (const arquivo of arquivos) {
      if (!arquivo._existente) {
        fd.append('arquivo', arquivo, arquivo.name);
        continue;
      }
      // Ao duplicar uma atividade publicada, a cópia ganha um arquivo independente.
      const caminho = arquivo._path;
      if (!anexosSalvos.has(caminho)) {
        const resposta = await fetch(await obterUrlAssinadaArquivo(caminho));
        if (!resposta.ok) throw new Error('erro ao copiar anexo');
        anexosSalvos.set(caminho, await resposta.blob());
      }
      fd.append('arquivo', anexosSalvos.get(caminho), arquivo.name.replace(/^\d{13}-/, ''));
    }
    if (salaId) fd.append('sala_id', String(salaId));
    const resposta = await fetch('/', {method:'POST', body:fd});
    if (!resposta.ok) throw new Error('erro ao postar');
  }

  formulario.addEventListener('submit', async e => {
    e.preventDefault();
    if (envioEmAndamento) return;
    guardarAtividade();
    const {atividades, atual} = state;
    for (const atividade of atividades) atividade.erros = validarAtividade(atividade);
    const primeiraInvalida = atividades.findIndex(a => a.erros.length);
    if (primeiraInvalida !== -1) {
      if (!atual.erros.length) mostrarAtividade(primeiraInvalida);
      else mostrarErros();
      const ano = parseInt(state.atual.dados.ano);
      if (Number.isFinite(ano) && !window.datasAtividade.anoPermitido(ano)) {
        state.avisar('ano inválido', window.datasAtividade.avisoAno);
      }
      return;
    }
    mostrarErros();
    if (!mostrarCarregamentoEnvio()) return;

    const salaId = window._salaAtual?.id;
    const anexosSalvos = new Map();
    const pendentes = [];
    const confirmadas = [];
    // O servidor usa a hora e o nome para cada anexo. Envie as cópias em ordem.
    for (const [i, atividade] of atividades.entries()) {
      try {
        if (atividade.edicao) await salvarEdicao(atividade);
        else await postarAtividade(atividade, anexosSalvos, salaId);
        confirmadas.push(i + 1);
      } catch (erro) {
        console.error('Falha na atividade ' + (i + 1), erro);
        pendentes.push(atividade);
      }
    }
    if (!pendentes.length) {
      // O envio inteiro foi confirmado. Não grave de novo os campos na saída.
      restaurando = true;
      rascunho?.limpar();
      atualizarBotaoFormulario(posicaoFormularioSalvo().edicao);
      const {dia, mes, ano} = atual.dados;
      concluirEnvio(Number(dia), Number(mes) - 1, Number(ano));
    } else if (confirmadas.length) {
      state.atividades = pendentes;
      if (formulario.isConnected) mostrarAtividade(0);
      const sucesso = confirmadas.length === 1 ? 'atividade ' + confirmadas[0] + ' enviada.' :
        'atividades ' + confirmadas.join(' e ') + ' enviadas.';
      informarFalha('envio parcial', sucesso + ' tente novamente com as que ficaram no formulário.');
    } else if (atual.edicao && edicaoConfirmada) {
      informarFalha('anexos pendentes', 'dados salvos. tente enviar os anexos novamente.');
    } else {
      informarFalha(atual.edicao ? 'erro ao salvar' : 'erro ao postar', 'envio não confirmado. o formulário foi mantido.');
    }
  });

  if (itemEdicao) {
    formulario.elements.prioridade.value = itemEdicao.prioridade === 'alta' ? 'alta' : 'baixa';
    titulo.value = itemEdicao.descricao_titulo || '';
    detalhes.value = itemEdicao.descricao_detalhes || '';
    titulo.dispatchEvent(new Event('input'));
    detalhes.dispatchEvent(new Event('input'));
    const anexos = Array.isArray(itemEdicao.arquivos) ? itemEdicao.arquivos : [];
    state.atual.arquivos = anexos.map(p => ({
      _existente: true, _path: p, name: p.split('/').pop(), size: 1
    }));
    state.userWantsExpanded = anexos.length > 0;
    state.atualizarExibicao();
  }

  const padrao = window.rascunhosAtividade.iniciais();
  state.podeLimpar = () => {
    if (restaurando || envioEmAndamento || !formulario.isConnected) return false;
    guardarAtividade();
    return window.rascunhosAtividade.temDados(state.atividades, padrao);
  };

  // A máscara percorre as linhas já desenhadas. Assim o texto centralizado
  // não se desloca e a descrição mantém as quebras, as ligaduras e a rolagem.
  function linhasVisiveis(el, medidor) {
    const caixa = el.getBoundingClientRect();
    if (!caixa.width || !caixa.height) return [];
    const largura = el.offsetWidth, altura = el.offsetHeight;
    if (el instanceof HTMLInputElement) {
      const css = getComputedStyle(el);
      medidor.font = css.fontWeight + ' ' + css.fontSize + ' ' + css.fontFamily;
      medidor.letterSpacing = css.letterSpacing === 'normal' ? '0px' : css.letterSpacing;
      const margem = parseFloat(css.paddingLeft);
      const livre = largura - margem - parseFloat(css.paddingRight);
      const texto = Math.min(livre, medidor.measureText(el.value).width);
      const x = margem + (css.textAlign === 'center' ? (livre - texto) / 2 : 0);
      return texto ? [{x, fim:x + texto, y:altura / 2}] : [];
    }
    const linhas = [];
    const intervalo = document.createRange();
    intervalo.selectNodeContents(el);
    const trechos = Array.from(intervalo.getClientRects())
      .filter(r => r.width && r.bottom > caixa.top && r.top < caixa.bottom)
      .sort((a, b) => a.top - b.top);
    for (const trecho of trechos) {
      const x = Math.max(0, (trecho.left - caixa.left) * largura / caixa.width);
      const fim = Math.min(largura, (trecho.right - caixa.left) * largura / caixa.width);
      if (fim <= x) continue;
      const y = (trecho.top + trecho.height / 2 - caixa.top) * altura / caixa.height;
      const anterior = linhas.at(-1);
      if (anterior && Math.abs(anterior.y - y) < 4) {
        anterior.x = Math.min(anterior.x, x);
        anterior.fim = Math.max(anterior.fim, fim);
      } else linhas.push({x, fim, y});
    }
    return linhas;
  }

  function apagarLinhas(el, linhas, tempo, deslocamento, distancia) {
    const altura = el.offsetHeight, meio = el.offsetWidth + 16;
    const mascara = 'linear-gradient(90deg, #000 calc(50% - 7px), transparent calc(50% + 7px))';
    const tamanhos = [], posicoes = [];
    let topo = 0;
    linhas.forEach((linha, i) => {
      const proxima = linhas[i + 1];
      const base = proxima ? Math.round((linha.y + proxima.y) / 2) : altura;
      linha.topo = topo;
      tamanhos.push(2 * meio + 'px ' + (base - topo) + 'px');
      posicoes.push((linha.fim + 10 - meio) + 'px ' + topo + 'px');
      topo = base;
    });
    const textura = {
      maskImage: linhas.map(() => mascara).join(','),
      maskSize: tamanhos.join(','),
      maskRepeat: 'no-repeat'
    };
    const quadros = [];
    function quadro(offset) {
      quadros.push({...textura, maskPosition:posicoes.join(','), offset:Math.min(1,offset)});
    }
    quadro(0);
    if (deslocamento) quadro(deslocamento / distancia);
    for (let i = linhas.length - 1; i >= 0; i--) {
      const linha = linhas[i];
      deslocamento += linha.percurso;
      posicoes[i] = (linha.x - 10 - meio) + 'px ' + linha.topo + 'px';
      quadro(deslocamento / distancia);
    }
    if (quadros.at(-1).offset < 1) quadro(1);
    // A última letra e sua sombra somem por completo, inclusive com zoom fracionário.
    quadros[0].opacity = 1;
    quadros.at(-1).opacity = 0;
    quadros.splice(quadros.findIndex(q => q.offset > .92), 0, {offset:.92, opacity:1});
    return el.animate(quadros, tempo);
  }

  async function apagarValores(dados) {
    if (document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    formulario.classList.add('limpando');
    const tempos = temposDeslizador(lista);
    const duracao = tempos.total;
    const grupos = [], saidas = [], mascaras = [], entradas = [];
    const medidor = document.createElement('canvas').getContext('2d');
    function incluir(seletor) {
      const textos = [];
      for (const el of formulario.querySelectorAll(seletor)) {
        const linhas = linhasVisiveis(el, medidor);
        if (linhas.length) textos.push({el, linhas});
      }
      if (textos.length) {
        grupos.push(textos);
        entradas.push(seletor);
      }
    }
    if (!state.userWantsExpanded && (dados['entrada-professor'] || dados.prefixo_autor)) {
      incluir('#visor-professor > span');
    }
    if (titulo.value) incluir('#entrada-titulo');
    if (detalhes.value) incluir('.preview-detalhes');

    // Os dois seletores voltam pela mesma transição dos controles do formulário.
    let tipoAnterior;
    if (!state.userWantsExpanded) {
      if (dados.area !== padrao.area) {
        const area = formulario.elements.deslizador;
        area.valueAsNumber = window.areaAtividade.nomes.indexOf(padrao.area);
        area.dispatchEvent(new Event('input'));
      }
      if (dados.prioridade !== padrao.prioridade) formulario.elements.prioridade.value = padrao.prioridade;
      const botaoCargo = formulario.querySelector('.alternar-funcao');
      botaoCargo.classList.remove('ativo');
      botaoCargo.setAttribute('aria-expanded', 'false');

      if (dados.data_fim || ['dia','mes','ano'].some(c => dados[c] !== padrao[c])) {
        saidas.push(...restaurarData(padrao, tempos));
      }

      // A categoria troca de uma vez, sem apagar letras nem deixar a linha vazia.
      if (dados.tipo !== padrao.tipo) {
        const texto = formulario.querySelector('#texto-selecao');
        const estilo = getComputedStyle(texto);
        tipoAnterior = document.createElement('span');
        tipoAnterior.className = 'tipo-anterior';
        tipoAnterior.setAttribute('aria-hidden', 'true');
        tipoAnterior.textContent = texto.textContent;
        tipoAnterior.style.width = estilo.width;
        tipoAnterior.style.backgroundColor = estilo.backgroundColor;
        tipoAnterior.style.textShadow = estilo.textShadow;
        texto.before(tipoAnterior);
        restaurarTipo(padrao.tipo);
        const troca = {duration:duracao, easing:'ease', fill:'both'};
        saidas.push(
          tipoAnterior.animate([{opacity:1,translate:'0 0'}, {opacity:0,translate:'0 -72%'}], troca),
          texto.animate([{opacity:0,translate:'0 72%'}, {opacity:1,translate:'0 0'}], troca)
        );
      }
    }
    // O apagamento e a volta dos textos de exemplo cabem no mesmo movimento.
    const tempoTexto = Math.round(duracao * .72);
    const tempo = {duration:tempoTexto, easing:'cubic-bezier(.32,.06,.58,.96)', fill:'both'};
    for (const textos of grupos) {
      // O cargo só começa a desaparecer quando o nome termina.
      let distancia = 0;
      textos.reverse();
      for (const parte of textos) {
        parte.inicio = distancia;
        for (const linha of parte.linhas) {
          linha.percurso = linha.fim - linha.x + 20;
          distancia += linha.percurso;
        }
      }
      for (const {el, linhas, inicio} of textos) {
        mascaras.push(apagarLinhas(el, linhas, tempo, inicio, distancia));
      }
    }
    if (state.userWantsExpanded && state.atual.arquivos.length) {
      for (const el of formulario.querySelectorAll('#painel-arquivos-anexados > *')) {
        saidas.push(el.animate([{opacity:1},{opacity:0}], {
          duration:duracao, easing:'ease-in-out', fill:'both'
        }));
      }
    }
    const deslizadores = Array.from(lista.querySelectorAll('#deslizador-bola, .botao-bola'))
      .flatMap(el => el.getAnimations());
    const controles = Promise.allSettled([...saidas, ...deslizadores].map(a => a.finished));
    if (mascaras.length) {
      await Promise.allSettled(mascaras.map(a => a.finished));
      const inicio = mascaras[0].startTime;
      if (formulario.isConnected && !itemEdicao) {
        if (!state.userWantsExpanded) restaurarAutor('', '');
        titulo.value = detalhes.value = '';
        desc.querySelector('.preview-detalhes').replaceChildren();
        const exemplos = Array.from(lista.querySelectorAll(entradas.join(',')), el => {
          const entrada = el.animate([{opacity:0}, {opacity:1}], {
            duration:duracao - tempoTexto, easing:'ease-out', fill:'backwards'
          });
          // Compensa a fração de quadro entre o fim da máscara e a nova pintura.
          if (inicio != null) entrada.startTime = inicio + tempoTexto;
          return entrada.finished;
        });
        // Libera a máscara só depois de trocar o conteúdo e preparar os exemplos.
        mascaras.splice(0).forEach(a => a.cancel());
        await Promise.allSettled(exemplos);
      }
    }
    await controles;
    // Durante uma edição o formulário antigo ainda contém os valores descartados.
    // Mantenha a última imagem oculta até a substituição dele e dos anexos.
    return () => {
      tipoAnterior?.remove();
      for (const animacao of [...mascaras, ...saidas]) animacao.cancel();
      formulario.classList.remove('limpando');
    };
  }

  async function reiniciarFormulario() {
    if (!state.podeLimpar()) return;
    restaurando = true;
    formulario.inert = true;
    const liberar = await apagarValores(state.atual.dados);
    try {
      if (!formulario.isConnected) return;
      if (itemEdicao) {
        // Ao descartar uma edição, retome a criação que estava guardada à parte.
        abrirModalCadastroTarefaSemTransicao(null);
        return;
      }
      Object.assign(padrao, window.rascunhosAtividade.iniciais());
      state.atividades = [{dados:{...padrao}, arquivos:[], erros:[]}];
      mostrarAtividade(0);
    } finally {
      liberar?.();
      restaurando = false;
      formulario.inert = false;
    }
  }
  state.limpar = () => {
    if (!state.podeLimpar()) return;
    rascunho?.limpar();
    reiniciarFormulario();
  };
  if (rascunho) {
    const sincronizar = e => {
      if (e.key === rascunho.chave && e.newValue === null) {
        rascunho.esquecer();
        reiniciarFormulario();
      }
    };
    window.addEventListener('storage', sincronizar, {signal:ouvintes.signal});
  }
  formulario.addEventListener('input', salvarRascunho);
  formulario.addEventListener('change', salvarRascunho);

  async function recuperarRascunho() {
    formulario.inert = true;
    let salvo;
    try {
      salvo = await rascunho?.restaurar();
      if (!formulario.isConnected) return;
      if (salvo && salvo.atividades.length <= limiteAtividades) {
        window.mencoesRascunho?.restaurar(salvo.mencoes);
        state.atividades = salvo.atividades;
        state.userWantsExpanded = salvo.userWantsExpanded;
        mostrarAtividade(salvo.currentIndex, salvo.editarCargo);
        if (salvo.faltando) state.avisar('anexo indisponível', 'confira os anexos do rascunho antes de postar.');
      }
      if (dataEscolhida) {
        const [dia, mes, ano] = dataEscolhida.split('/');
        restaurarData({dia, mes, ano, data_fim:''});
      }
    } catch (erro) {
      console.error('Falha na recuperação do rascunho.', erro);
      avisarFalhaLocal('campos');
      return;
    } finally {
      if (!formulario.dataset.subtitulo) atualizarNavegacao();
      restaurando = false;
      formulario.inert = false;
    }
    // Registre a primeira abertura sem regravar um rascunho já existente.
    if (dataEscolhida || (itemEdicao && !salvo)) salvarRascunho();
  }
  recuperarRascunho();

  const menuExterno = document.getElementById('menu-externo');
  if (menuExterno) {
    menuExterno.style.opacity = '0';
    menuExterno.style.transform = 'translateY(20px)';
    menuExterno.style.transition = 'all 0.6s cubic-bezier(0.4,0,0.2,1)';
    setTimeout(() => { menuExterno.style.opacity = '1'; menuExterno.style.transform = 'translateY(0)'; }, 100);
  }

}


/* ══════════════════════════════════════════════════════════
   Modal de drive — HTML template
   (mesmo visual do modal-formulario, sem campo de link para horário)
   ══════════════════════════════════════════════════════════ */
/*!
 * Lucide inbox – https://lucide.dev/icons/inbox
 * ISC License
 * Copyright (c) 2026 Lucide Icons and Contributors
 *
 * Permission to use, copy, modify, and/or distribute this software for any
 * purpose with or without fee is hereby granted, provided that the above
 * copyright notice and this permission notice appear in all copies.
 *
 * THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
 * WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
 * MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
 * ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
 * WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
 * ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
 * OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.
 */
const iconeArquivarMaterial = `
  <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round">
    <polyline points="22 12 16 12 14 15 10 15 8 12 2 12" />
    <path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11" />
  </svg>`;

const _htmlModalDrive = (semLink = false, plataforma = false) => `
<div class="modal-overlay aberto" id="modal-drive-overlay">
  <div class="modal-drive${plataforma ? ' modal-plataforma' : ''}" role="dialog" aria-modal="true" aria-labelledby="titulo-modal-drive">
    <main id="form-drive-container">
      <form id="form-drive"${plataforma ? ' novalidate' : ''}>
        <ul id="lista-campos-drive">
          <li class="topo-modal-drive">
            <button class="fechar" type="button" id="botao-fechar-drive" aria-label="Fechar cadastro">
              <svg class="icone-fechar" viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round">
                <path d="M18 6 6 18"/><path d="m6 6 12 12"/>
              </svg>
            </button>
            <h2 id="titulo-modal-drive">adicionar drive</h2>
          </li>
          ${plataforma ? `
          <li class="campo-plataforma">
            <label class="nome-campo" for="plataforma-nome">Nome:</label>
            <input id="plataforma-nome" aria-label="nome da plataforma" maxlength="60" placeholder="nome da plataforma" autocomplete="off">
          </li>` : `<li class="campo-autor">${campoDe('autor')}</li>`}
          <li class="campo-disciplina">
            <label class="nome-campo" for="texto-disciplina">Área:</label>
            <div id="painel-disciplina">
              <input id="texto-disciplina" type="text" aria-label="Nome da área" autocomplete="off" spellcheck="false" autocapitalize="characters" enterkeyhint="done">
              <div id="seletor-disciplina-container">
                <div id="seletor-disciplina-trilha"></div>
                <div id="seletor-disciplina-bola"></div>
                <input type="range" min="0" max="6" step="1" value="0" id="seletor-disciplina" name="seletor-disciplina" aria-label="Área de conhecimento">
              </div>
            </div>
          </li>
          ${plataforma ? `
          <li class="campo-multilinha">
            <label class="nome-campo" for="plataforma-descricao">Descrição de acesso:</label>
            <div class="caixa-multilinha">
              <textarea id="plataforma-descricao" required maxlength="100" placeholder="descrição aqui..." autocomplete="off" rows="5"></textarea>
            </div>
          </li>` : ''}
          ${semLink ? '' : `
          <li class="campo-link campo-multilinha" id="li-campo-link">
            <label class="nome-campo" for="entrada-link">Caminho de acesso:</label>
            <div class="caixa-multilinha" id="container-link">
              <textarea id="entrada-link" aria-label="link de acesso" inputmode="url" name="entrada-link" placeholder="link aqui..." spellcheck="false" rows="5"></textarea>
              <div class="preview-link" aria-hidden="true"></div>
            </div>
          </li>`}
          <li id="secao-salvar">
            ${semLink ? '' : `
            <button type="button" id="botao-arquivar-material" aria-pressed="false"
              aria-label="arquivar ${plataforma ? 'plataforma' : 'drive'}" aria-description="confirme em salvar">
              ${iconeArquivarMaterial}
            </button>`}
            <button type="submit" id="botao-salvar-drive">Salvar</button>
          </li>
        </ul>
      </form>
    </main>
  </div>
</div>
`;

/* ══════════════════════════════════════════════════════════
   Modal de drive — estado e funções
   ══════════════════════════════════════════════════════════ */
let _modalDriveEl = null;

function linkDriveValido(valor) {
  if (typeof valor !== 'string' || !/^https?:\/\/[^/?#\\]/i.test(valor) || /[\s\\]/.test(valor)) return false;
  try {
    const host = new URL(valor).hostname;
    return !!host && !host.startsWith('.') && !host.includes('..');
  } catch {
    return false;
  }
}

function _abrirModalDrive(itemEdicao, semLink = false, plataforma = false) {
  // Destrói instância anterior se existir
  if (_modalDriveEl) { _modalDriveEl.remove(); _modalDriveEl = null; }

  const wrapper = document.createElement('div');
  wrapper.innerHTML = _htmlModalDrive(semLink, plataforma);
  _modalDriveEl = wrapper.firstElementChild;
  document.body.appendChild(_modalDriveEl);

  const titulo = document.getElementById('titulo-modal-drive');
  const recurso = plataforma ? 'plataformas' : 'drives';
  const itemId = itemEdicao?.id ?? itemEdicao?._id ?? null;
  const nomeMaterial = plataforma ? 'plataforma' : 'drive';
  titulo.textContent = semLink ? 'editar horário' : (itemEdicao ? 'editar ' : 'adicionar ') + nomeMaterial;
  window.areaAtividade.instalar(_modalDriveEl.querySelector('.campo-disciplina'), itemEdicao);
  if (plataforma) {
    document.getElementById('plataforma-nome').value = itemEdicao?.nome || '';
    document.getElementById('plataforma-descricao').value = itemEdicao?.descricao || '';
    document.getElementById('entrada-link').maxLength = 2048;
    document.getElementById('botao-salvar-drive').textContent = 'salvar';
  } else instalarCampoAutor('autor', itemEdicao);

  // ── Preview de link ───────────────────────────────────
  if (!semLink) {
    (function () {
      const textarea = document.getElementById('entrada-link');
      const preview  = document.querySelector('.preview-link');
      if (!textarea || !preview) return;
      function format(texto) {
        if (!texto) return '';
        let s = texto.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
        s = s.replace(/\*\*(.*?)\*\*/g, (_,c) => `<span style="opacity:0.25">**</span><b>${c}</b><span style="opacity:0.25">**</span>`);
        s = s.replace(/(https?:\/\/[^\s<]+)/g,'<span style="text-decoration:underline">$1</span>');
        s = s.replace(/\n/g,'<br>');
        return s;
      }
      function sync() { preview.innerHTML = format(textarea.value); preview.scrollTop = textarea.scrollTop; preview.scrollLeft = textarea.scrollLeft; }
      textarea.addEventListener('input', sync);
      textarea.addEventListener('scroll', () => { preview.scrollTop = textarea.scrollTop; preview.scrollLeft = textarea.scrollLeft; });
      // Pré-preencher
      if (itemEdicao && itemEdicao.link) { textarea.value = itemEdicao.link; sync(); }
    })();
  }

  // ── Fechar ────────────────────────────────────────────
  const btnFechar = document.getElementById('botao-fechar-drive');
  const overlay = _modalDriveEl;
  const fechar = () => {
    document.removeEventListener('keydown', _escDrive);
    recolherModal(overlay, () => {
      overlay.remove();
      if (_modalDriveEl === overlay) _modalDriveEl = null;
    });
  };
  if (btnFechar) btnFechar.addEventListener('click', fechar);
  overlay.addEventListener('click', e => { if (e.target === overlay) fechar(); });
  const _escDrive = e => { if (e.key === 'Escape' && !document.querySelector('dialog[open]')) fechar(); };
  document.addEventListener('keydown', _escDrive);

  // ── Remover erro ao clicar na li ─────────────────────
  const lista = document.getElementById('lista-campos-drive');
  lista?.addEventListener('input', e => {
    e.target.closest('li')?.classList.remove('erro-envio');
    e.target.removeAttribute('aria-invalid');
  });
  if (lista) lista.addEventListener('click', function(e) {
    const li = e.target.closest('li');
    if (li) li.classList.remove('erro-envio');
  });

  // ── Envio ─────────────────────────────────────────────
  const form = document.getElementById('form-drive');
  if (semLink) return fechar;
  const botaoArquivar = form.querySelector('#botao-arquivar-material');
  const arquivadoInicial = itemEdicao?.arquivado === true;
  let envioDriveEmAndamento = false;

  // A escolha pertence ao modal até a confirmação em Salvar.
  function marcarArquivamento(marcado) {
    botaoArquivar.setAttribute('aria-pressed', String(marcado));
    botaoArquivar.dataset.dica = marcado ? 'desarquivar' : 'arquivar';
  }
  marcarArquivamento(arquivadoInicial);
  botaoArquivar.addEventListener('click', () => {
    marcarArquivamento(botaoArquivar.getAttribute('aria-pressed') !== 'true');
  });

  if (form) form.addEventListener('submit', async function(e) {
    e.preventDefault();
    if (envioDriveEmAndamento) return;

    const seletor = form.querySelector('#seletor-disciplina');
    const nome = plataforma ? form.querySelector('#plataforma-nome') : form.querySelector('#entrada-autor');
    const autor = plataforma ? nome.value.trim().replace(/\s+/g, ' ') : limparNomeAutor(nome.value);
    const descricaoEl = form.querySelector('#plataforma-descricao');
    const descricao = descricaoEl?.value.trim();
    const linkEl = form.querySelector('#entrada-link');
    const link = linkEl.value.trim();
    const valido = linkDriveValido(link) && (!plataforma || !(new URL(link).username || new URL(link).password));
    const campos = [[nome, !autor]];
    if (plataforma) campos.push([descricaoEl, !descricao]);
    campos.push([linkEl, !valido]);
    for (const [campo, erro] of campos) {
      campo.closest('li').classList.toggle('erro-envio', erro);
      campo.setAttribute('aria-invalid', String(erro));
    }
    const primeiroErro = campos.find(([, erro]) => erro);
    if (primeiroErro) {
      primeiroErro[0].focus();
      return;
    }
    const payload = {
      area: window.areaAtividade.nomes[seletor.valueAsNumber],
      ...window.areaAtividade.valores(form.querySelector('#texto-disciplina')),
      ...(plataforma ? {nome:autor, descricao}
                     : {professor:autor, prefixo_autor:funcaoDoCampo('autor')}),
      link, sala_id:window._salaAtual?.id,
    };

    const arquivado = botaoArquivar.getAttribute('aria-pressed') === 'true';
    const mudouArquivo = arquivado !== arquivadoInicial;
    if (mudouArquivo) payload.arquivado = arquivado;

    envioDriveEmAndamento = true;
    botaoArquivar.disabled = true;

    const botao = document.getElementById('botao-salvar-drive');
    if (botao) botao.disabled = true;

    const overlayEnvioDrive = document.createElement('div');
    overlayEnvioDrive.id = 'overlay-envio-drive';
    overlayEnvioDrive.className = 'modal-overlay aberto';
    overlayEnvioDrive.innerHTML = _criarIconeCarregandoHTML();
    document.body.appendChild(overlayEnvioDrive);

    try {
      const caminho = '/api/' + recurso + (itemId == null ? '' : '/' + encodeURIComponent(itemId));
      const res = await fetch(caminho, {
        method:itemId == null ? 'POST' : 'PUT',
        headers:{'Content-Type':'application/json'}, body:JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'erro ao salvar');
      fechar();
      if (plataforma) {
        window.plataformas.aplicar(json);
      } else {
        await carregarDrives();
        _iniciarCardDrive(mudouArquivo ? itemId ?? json.id : null);
      }

      overlayEnvioDrive.remove();
      envioDriveEmAndamento = false;
    } catch (err) {
      console.error('[modal-drive] erro:', err);

      setTimeout(() => {
        overlayEnvioDrive.remove();
        envioDriveEmAndamento = false;
        botaoArquivar.disabled = false;

        if (botao) {
          botao.disabled = false;
          botao.textContent = 'erro — tente novamente';

          setTimeout(() => {
            botao.textContent = plataforma ? 'salvar' : 'Salvar';
          }, 2500);
        }
      }, 5000);
    }
  });
}

/* ══════════════════════════════════════════════════════════
   Modal de manuais — dinâmico por aba
   Título fixo "manual de uso" em todas as abas.
   ══════════════════════════════════════════════════════════ */

let _modalManualEl = null;
let _eventosManual = null;

function _removerModalManual(overlay) {
  if (!overlay) return;
  if (_modalManualEl === overlay) {
    _eventosManual?.abort();
    _eventosManual = null;
    _modalManualEl = null;
  }
  overlay.remove();
}

// ── Utilitário: data atual em pt-BR ("2 de maio") ────────
function _dataAtualFormatada() {
  const hoje = new Date();
  const meses = [
    'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
    'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'
  ];

  return `${hoje.getDate()} de ${meses[hoje.getMonth()]}`;
}

// ── Utilitário: texto do filtro atual ────────────────────
function _atualizarSpansFiltroManualProximo() {
  const {baixa, alta} = _filtroExibicao;
  for (const [chave, ativa] of Object.entries({baixa, alta, e: baixa && alta})) {
    const span = document.getElementById('manual-proximo-filtro-' + chave);
    if (span) span.style.display = ativa ? '' : 'none';
  }
}

// ── Escape básico para HTML ──────────────────────────────
function _escapeHtmlManual(valor) {
  return String(valor ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

// ── Formata detalhes da prévia ───────────────────────────
// Trechos entre quatro aspas: """"texto"""" → <strong>texto</strong>
function _formatarDetalhesPrevia(texto) {
  const bruto = String(texto || 'sem detalhes');
  let html = '';
  let ultimoIndice = 0;
  const regex = /""""([\s\S]*?)""""/g;
  let match;

  while ((match = regex.exec(bruto)) !== null) {
    html += _escapeHtmlManual(bruto.slice(ultimoIndice, match.index));
    html += `<strong>${_escapeHtmlManual(match[1])}</strong>`;
    ultimoIndice = regex.lastIndex;
  }

  html += _escapeHtmlManual(bruto.slice(ultimoIndice));
  return html.replace(/\n/g, '<br>');
}

// ── Contadores para aba calendário ───────────────────────
function _popularContadoresManuais(root) {
  const hoje = hojeCivil();

  const contagem = Object.fromEntries(window.tiposAtividade.chaves().map(chave=>[chave,0]));

  (todosDados || []).forEach(item => {
    const tipo = normalizarTexto(item.tipo);

    if (!(tipo in contagem)) return;
    if (!item.data || !item.data.includes('/')) return;

    if (!atividadeVisivel(item)) return;

    if (Recorrencia.proxima(item, hoje)) contagem[tipo]++;
  });

  window.tiposAtividade.atualizarManual(root || document,contagem);
}

// ── Conteúdo HTML interno por aba ────────────────────────
function _htmlConteudoManual(abaId) {
  if (abaId === 'btn-calendario') {
    return `
      <li>
        <div class="painel-manual-calendario">
          <div id="manual-tarefa" class="manual-atividade">
            <h2 class="t-nome-tipo-manual">tarefas curriculares</h2>
            <span class="quantidade-atividade"><h2 class="n-quantidade-manual"></h2></span>
          </div>

          <div id="manual-projeto" class="manual-atividade">
            <h2 class="t-nome-tipo-manual">projetos disciplinares</h2>
            <span class="quantidade-atividade"><h2 class="n-quantidade-manual"></h2></span>
          </div>

          <div id="manual-teste" class="manual-atividade">
            <h2 class="t-nome-tipo-manual">simulados formativos</h2>
            <span class="quantidade-atividade"><h2 class="n-quantidade-manual"></h2></span>
          </div>

          <div id="manual-prova" class="manual-atividade">
            <h2 class="t-nome-tipo-manual">avaliações somativas</h2>
            <span class="quantidade-atividade"><h2 class="n-quantidade-manual"></h2></span>
          </div><div id="manual-evento" class="manual-atividade"><h2 class="t-nome-tipo-manual">eventos educacionais</h2><span class="quantidade-atividade"><h2 class="n-quantidade-manual"></h2></span></div>
        </div>
      </li>`;
  }

  if (abaId === 'bnt-proximo') {
    const data = _dataAtualFormatada();

    return `
      <li>
        <div class="manual-texto-simples">
          <span class="texto-manual-comum">atividades próximas a partir de <span id="manual-proximo-data">${data}</span>,
          com prioridade <span id="manual-proximo-filtro-baixa">baixa</span><span id="manual-proximo-filtro-e"> e </span><span id="manual-proximo-filtro-alta">alta</span></span>
        </div>
      </li>`;
  }

  if (abaId === 'btn-material') {
    return `
      <li>
        <div class="manual-texto-simples">
          <span class="texto-manual-comum"><span id="manual-material-horario">grade de aulas</span>, <span id="manual-material-drive">drives acadêmicos</span> e <span id="manual-material-plataforma">plataformas de apoio</span> disponíveis na sala</span>
        </div>
      </li>`;
  }

  if (abaId === 'botao-navbar-adicionar') {
    return `
      <li>
        <div class="manual-texto-simples manual-texto-adicionar">
          <span class="texto-manual-comum">preencha os campos da atividade e confira a prévia antes de salvar</span>
        </div>
      </li>

      <li id="manual-previa-li">
        <div class="manual-previa-card-wrap">
          <p class="manual-previa-legenda">prévia</p>
          <div id="manual-card-preview-container">
            <div class="card-atividade" id="manual-card-preview">
              <div class="tag-tipo" id="manual-preview-tag">selecione</div>
              <div class="card-materia" id="manual-preview-area">MATEMÁTICA</div>
              <div class="card-prof" id="manual-preview-prof">—</div>
              <button class="card-titulo" type="button" id="manual-preview-titulo">sem título</button>
              <div class="card-pontos-tipo"><div id="p1"></div><div id="p2"></div><div id="p3"></div><div id="p4"></div></div>
              <div class="card-detalhes"><div class="texto-detalhes" id="manual-preview-detalhes"></div></div>
            </div>
          </div>
        </div>
      </li>`;
  }

  if (abaId === 'btn-config') {
    const sala = window._salaAtual
      ? window._salaAtual.nome
      : (window._codigoSalaAtual || '\u2014');
    const codigo = window._salaAtual
      ? (window._salaAtual.codigo || window._codigoSalaAtual || '\u2014')
      : (window._codigoSalaAtual || '\u2014');
    const liCodigo = sessao ? `
      <li id="manual-config-li-codigo">
        <div class="manual-config-item manual-config-item-codigo">
          <span class="manual-config-item-label manual-config-label-codigo">c\u00f3digo:</span><strong class="manual-config-item-valor manual-config-valor-codigo">${_escapeHtmlManual(codigo)}</strong>
        </div>
      </li>` : '';
    return `
      <li id="manual-config-li-sala">
        <div class="manual-config-item manual-config-item-sala">
          <span class="manual-config-item-label manual-config-label-sala">sala atual:</span><strong class="manual-config-item-valor manual-config-valor-sala">${_escapeHtmlManual(sala)}</strong>
        </div>
      </li>${liCodigo}
      <li id="manual-config-li-notificacoes">
        <div class="manual-config-item manual-config-item-notificacoes">
          <span class="manual-config-item-label manual-config-label-notificacoes">notificações:</span>
          <button id="botao-notificacoes" class="manual-config-slider desativado" type="button" role="switch" aria-checked="false" aria-label="Notificações desativadas" aria-describedby="mensagem-notificacoes">
            <span class="trilha-fundo-notificacoes"><span class="botao-bola-notificacoes"></span></span>
          </button>
        </div>
        <p id="mensagem-notificacoes" class="mensagem-validacao" role="status"></p>
      </li>
      <li id="manual-config-li-guia">
        <button id="botao-rever-guia" type="button" class="manual-config-rever-guia"><h2 class="manual-config-rever-guia-texto">guia</h2></button>
      </li>
      <li id="manual-config-li-sair">
        <button id="botao-sair-sala" data-dica="trocar de sala" type="button" class="manual-config-sair-sala"><h2>trocar sala</h2></button>
      </li>
      ${sessao ? `<li>
        <button id="botao-sair-adm" data-dica="sair do login" type="button" class="manual-config-sair-sala" aria-label="Sair do login de administrador"><h2>sair</h2></button>
      </li>` : ''}
      <li id="mensagem-saida" class="mensagem-validacao" role="alert"></li>`;
  }

  if (abaId === 'login') {
    return `
      <li>
        <div class="manual-texto-simples">
          <span class="texto-manual-comum">em caso de dificuldade de acesso, entre em contato com a coordenação escolar</span>
        </div>
      </li>`;
  }

  return `
    <li>
      <div class="manual-texto-simples">manual de uso</div>
    </li>`;
}

function _vincularPreviaManual(overlay, signal) {
  const card       = overlay.querySelector('#manual-card-preview');
  const tagEl      = overlay.querySelector('#manual-preview-tag');
  const areaEl     = overlay.querySelector('#manual-preview-area');
  const profEl     = overlay.querySelector('#manual-preview-prof');
  const tituloEl   = overlay.querySelector('#manual-preview-titulo');
  const detalhesEl = overlay.querySelector('#manual-preview-detalhes');
  if (!card) return;

  // Lê os campos do formulário que está aberto em conteudo-tipo
  function lerCampos() {
    // Área
    const textoMateria = document.getElementById('texto-materia');
    const area = window.areaAtividade.nomes[document.getElementById('deslizador')?.valueAsNumber ?? 0];
    if (areaEl) areaEl.textContent = area;

    // Normaliza área para classe CSS
    const areaNorm = area.toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z]/g, '');

    // Tipo
    const inputTipo = document.getElementById('input-tipo-valor');
    const tipoRaw = inputTipo ? inputTipo.value.trim() : '';
    const tipoNorm = normalizarTexto(tipoRaw);
    const tiposValidos = window.tiposAtividade.chaves();
    const tipoValido = tiposValidos.includes(tipoNorm) ? tipoNorm : '';

    if (tagEl) {
      tiposValidos.forEach(t => tagEl.classList.remove(t));
      if (tipoValido) {
        tagEl.textContent = tipoRaw;
        tagEl.classList.add(tipoValido);
      } else {
        tagEl.textContent = 'vazio';
        tagEl.style.background = 'rgb(var(--cor-letra-apagada))';
        tagEl.style.color = 'rgb(var(--cor-branco-claro))';
        tagEl.style.opacity = '1';
      }
    }

    // Remove classes de area/tipo antigas do card e aplica as novas — preserva .aberto
    const estaAberto = card.classList.contains('aberto');
    const classesFixas = ['card-atividade'];
    card.className = classesFixas.join(' ')
      + (estaAberto ? ' aberto' : '')
      + (areaNorm ? ' ' + areaNorm : '')
      + (tipoValido ? ' ' + tipoValido : '');

    window.tiposAtividade.rotular(card,tipoValido);
    // Bolinhas: sem tipo → forçar cor-branco-claro via inline; com tipo → deixar CSS animar
    const bolinhas = card.querySelectorAll('#p1, #p2, #p3, #p4');
    bolinhas.forEach(b => {
      if (tipoValido) {
        b.style.background = '';
        b.style.boxShadow = '';
      } else {
        b.style.background = 'rgb(var(--cor-branco-claro))';
        b.style.boxShadow = 'none';
      }
    });

    // Professor
    const profInput = document.getElementById('entrada-professor');
    const profVal = profInput ? profInput.value.trim() : '';
    if (profEl) mostrarAutorNoCard(profEl, profVal || 'vazio', funcaoDoCampo('professor'));

    // O formulário contém somente os campos da atividade aberta.
    const blocoAtivo = document.querySelector('.bloco-descricao');
    const titInput = blocoAtivo ? blocoAtivo.querySelector('#entrada-titulo') : null;
    const titVal = titInput ? titInput.value.trim() : '';
    if (tituloEl) tituloEl.textContent = titVal || 'sem título';

    const detInput = blocoAtivo ? blocoAtivo.querySelector('#entrada-detalhes') : null;
    const detVal = detInput ? detInput.value.trim() : '';
    if (detalhesEl) {
      if (_contarCaracteresUteis(detVal,true)>0) {
        detalhesEl.innerHTML = formatarTextoDescricao(detVal);
        detalhesEl.style.opacity = '';
        detalhesEl.style.fontStyle = '';
      } else {
        detalhesEl.textContent = 'sem detalhes';
        detalhesEl.style.opacity = '0.4';
        detalhesEl.style.fontStyle = 'italic';
      }
    }

    window._aplicarHalloweenPrevia?.(card,detVal);
    window._aplicarMinecraftPrevia?.(card,detVal);
    window.datasAtividade?.rotular(card, {data:dataFormularioJiesc(),data_fim:document.getElementById('data-fim')?.value});
    window._aplicarChocolatePrevia?.(card,detVal);
    // Anexos — exibe os arquivos do bloco ativo no card preview
    let anexosPrevia = card.querySelector('.lista-anexos-card');
    const arquivosAtivos = window._formState?.atual.arquivos || [];
    if (arquivosAtivos.length > 0) {
      if (!anexosPrevia) {
        anexosPrevia = document.createElement('div');
        anexosPrevia.className = 'lista-anexos-card';
        (card.querySelector('.paleta-frente') || card).appendChild(anexosPrevia);
      }
      card.classList.add('estado-com-anexo');
      anexosPrevia.innerHTML = arquivosAtivos.map(arq => {
        const nome = arq.name || 'anexo';
        const ext = nome.split('.').pop().toUpperCase().substring(0, 4);
        return `
          <div class="card-arquivo-anexo" style="pointer-events:none">
            <div class="icone-arquivo-anexo">${ext}</div>
            <div class="nome-arquivo-anexo" data-dica-corte>${nome}</div>
            <div class="tamanho-arquivo-anexo">Anexo</div>
          </div>`;
      }).join('');
    } else {
      if (anexosPrevia) { anexosPrevia.remove(); }
      card.classList.remove('estado-com-anexo');
    }

    window.areaAtividade.rotular(card, {area, ...window.areaAtividade.valores(textoMateria)});

    // Atualiza altura do card-detalhes (limitado a 15 vezes --valor-vh)
    const detDiv = card.querySelector('.card-detalhes');
    if (detDiv && card.classList.contains('aberto')) {
      requestAnimationFrame(() => {
        mostrarTituloExtenso(card);
        const maxH = _vhFixoEmPx(15);
        const hReal = Math.min(detDiv.scrollHeight, maxH);
        detDiv.style.height = `${hReal}px`;
        card.style.setProperty('--detalhes-height', `${hReal}px`);
      });
    }
  }

  // Leitura inicial
  lerCampos();

  // Observa mudanças nos campos do formulário enquanto o modal estiver aberto
  const alvoObservar = document.getElementById('formu-all');
  if (!alvoObservar) return;

  const obs = new MutationObserver(lerCampos);
  obs.observe(alvoObservar, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['value'] });

  // A prévia só acompanha o formulário enquanto o modal estiver aberto.
  signal.addEventListener('abort', () => obs.disconnect(), { once: true });
  alvoObservar.addEventListener('input', lerCampos, { signal });
  alvoObservar.addEventListener('change', lerCampos, { signal });
  document.addEventListener('formstate-changed', lerCampos, { signal });

  // Botão do título: abre/fecha detalhes igual ao card real
  if (tituloEl) {
    tituloEl.addEventListener('click', () => {
      _alternarDetalhesCard(card);
    });
  }
}

function abrirModalManual(abaId, aoFechar) {
  _removerModalManual(_modalManualEl);

  if (!abaId) {
    const btnAtivo = document.querySelector('.nav-btn.active');
    abaId = btnAtivo ? btnAtivo.id : 'btn-calendario';
  }

  const wrapper = document.createElement('div');

  wrapper.innerHTML = `
    <div class="modal-overlay aberto" id="modal-manual-overlay">
      <div class="modal-manual">
        <main id="manual-container">
          <ul id="lista-manual">
            <li class="topo-modal-manual">
              <button class="fechar" type="button" id="botao-fechar-manual" aria-label="Fechar funções de uso">
                <svg class="icone-fechar" viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M18 6 6 18"/>
                  <path d="m6 6 12 12"/>
                </svg>
              </button>
              <h2>funções de uso</h2>
            </li>

            ${_htmlConteudoManual(abaId)}
          </ul>
        </main>
      </div>
    </div>
  `;

  const eventos = new AbortController();
  _eventosManual = eventos;
  _modalManualEl = wrapper.firstElementChild;
  document.body.appendChild(_modalManualEl);

  if (abaId === 'btn-calendario') {
    _popularContadoresManuais(_modalManualEl);
  }

  if (abaId === 'botao-navbar-adicionar') {
    _vincularPreviaManual(_modalManualEl, eventos.signal);
  }

  if (abaId === 'bnt-proximo') {
    _atualizarSpansFiltroManualProximo();
  }

  if (abaId === 'btn-config') {
    _inicializarControleNotificacoes(_modalManualEl);

    _modalManualEl.querySelector('#botao-rever-guia')?.addEventListener('click', e => {
      e.currentTarget.disabled = true;
      fechar();
      guiaSala.reabrir();
    });

    _modalManualEl.querySelectorAll('.manual-config-sair-sala').forEach(botao => {
      botao.addEventListener('click', sairPelasConfiguracoes);
    });
  }

  if (abaId === 'btn-calendario') vincularTiposManualExtra(_modalManualEl, () => fechar());
  const btnFechar = _modalManualEl.querySelector('#botao-fechar-manual');

  const overlay = _modalManualEl;
  const fechar = () => {
    if (_modalManualEl !== overlay) return;
    eventos.abort();
    return recolherModal(overlay, () => {
      _removerModalManual(overlay);
      if (typeof aoFechar === 'function') aoFechar();
    });
  };

  if (btnFechar) {
    btnFechar.addEventListener('click', fechar);
  }

  _modalManualEl.addEventListener('click', e => {
    if (e.target === _modalManualEl) fechar();
  });

  const _escManual = e => {
    if (e.key === 'Escape' && _modalManualEl === overlay) fechar();
  };

  document.addEventListener('keydown', _escManual, { signal: eventos.signal });
}

/* ══════════════════════════════════════════════════════════
   Modal de horário — reutiliza modal drive sem campo de link
   ══════════════════════════════════════════════════════════ */
function _abrirModalHorario(diaNum, posicao, aulaExistente) {
  const fechar = _abrirModalDrive(aulaExistente, true);
  const novoForm = document.getElementById('form-drive');
  let envioHorarioEmAndamento = false;

  novoForm.addEventListener('submit', async function(e) {
    e.preventDefault();
    if (envioHorarioEmAndamento) return;

    const seletor = document.getElementById('seletor-disciplina');
    const autor = limparNomeAutor(document.getElementById('entrada-autor').value);
    const campoAutor = document.querySelector('.campo-autor');
    if (!autor) { if (campoAutor) campoAutor.classList.add('erro-envio'); return; }

    const idxArea = parseInt(seletor?.value ?? '0');
    const payload = {
      dia_semana: diaNum,
      posicao,
      area: window.areaAtividade.nomes[idxArea],
      ...window.areaAtividade.valores(document.getElementById('texto-disciplina')),
      professor: autor,
      prefixo_autor: funcaoDoCampo('autor'),
      sala_id: window._salaAtual?.id,
    };

    envioHorarioEmAndamento = true;

    const botao = document.getElementById('botao-salvar-drive');
    if (botao) botao.disabled = true;

    const overlayEnvioHorario = document.createElement('div');
    overlayEnvioHorario.id = 'overlay-envio-horario';
    overlayEnvioHorario.className = 'modal-overlay aberto';
    overlayEnvioHorario.innerHTML = _criarIconeCarregandoHTML();
    document.body.appendChild(overlayEnvioHorario);

    try {
      const res  = await fetch('/api/grade-aulas', { method: 'PUT', headers: {'Content-Type':'application/json'}, body: JSON.stringify(payload) });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Erro ao salvar');
      fechar();
      // Recarrega grade
      await carregarGradeAulas();
      // Atualiza carrossel no DOM sem remontá-lo — procura a coluna mostrada
      const wrapperCols = document.querySelector('#coluna-aulas-wrapper');
      if (wrapperCols) {
        const labelAtivo = document.querySelector('.label-dia-wrapper .aula-mostrada');
        const nomeDia = labelAtivo ? labelAtivo.textContent.trim() : '';
        const diaIdx  = _NOMES_DIA.indexOf(nomeDia);
        const diaAtual = diaIdx >= 0 ? diaIdx + 1 : _diaUtilHoje();
        function _areaParaClasseHor(area) {
          if (!area) return '';
          return 'aula-' + area.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z]/g,'');
        }
        function _buildColunaHor(dia, role) {
          const aulas = _gradeAulas.filter(r => r.dia_semana === dia).sort((a,b) => a.posicao - b.posicao);
          const div = document.createElement('div');
          div.className = 'coluna-aulas ' + role;
          _HORARIOS.forEach((_, i) => {
            const span = document.createElement('span');
            if (i === _POS_INTERVALO) { span.className = 'aula-intervalo-slot'; span.textContent = 'intervalo'; }
            else {
              const pos = i < _POS_INTERVALO ? i + 1 : i;
              const aula = aulas.find(a => a.posicao === pos);
              const classeArea = aula ? _areaParaClasseHor(aula.area) : '';
              span.className = 'aula-span' + (classeArea ? ' ' + classeArea : '');
              _preencherAutorHorario(span, aula);
            }
            div.appendChild(span);
          });
          return div;
        }
        const prev = diaAtual === 1 ? 5 : diaAtual - 1;
        const next = diaAtual === 5 ? 1 : diaAtual + 1;
        wrapperCols.innerHTML = '';
        wrapperCols.appendChild(_buildColunaHor(prev, 'aula-passada'));
        wrapperCols.appendChild(_buildColunaHor(diaAtual, 'aula-mostrada'));
        wrapperCols.appendChild(_buildColunaHor(next, 'aula-futura'));
        // Rebind cliques de edição nas colunas
        if (sessao) _bindHorarioEditorCliques();
      }

      overlayEnvioHorario.remove();
      envioHorarioEmAndamento = false;
    } catch (err) {
      console.error('[modal-horario] erro:', err);

      setTimeout(() => {
        overlayEnvioHorario.remove();
        envioHorarioEmAndamento = false;

        if (botao) {
          botao.disabled = false;
          botao.textContent = 'erro — tente novamente';

          setTimeout(() => {
            botao.textContent = 'Salvar';
          }, 2500);
        }
      }, 5000);
    }
  });
}

/* ══════════════════════════════════════════════════════════
   Overlay de confirmação para apagar drive
   ══════════════════════════════════════════════════════════ */
let _overlayApagarDrive = null;

function _garantirOverlayApagarDrive() {
  if (_overlayApagarDrive) return;

  _overlayApagarDrive = document.createElement('div');
  _overlayApagarDrive.className = 'modal-overlay modal-confirmacao-overlay';

  const card = document.createElement('div');
  card.className = 'anexo-com-erro modal-confirmacao-apagar';

  const span = document.createElement('span');
  span.className = 'texto-anexo-com-erro';
  const h2 = document.createElement('h2');
  const h3 = document.createElement('h3');
  h2.textContent = 'apagar drive?';
  h3.id = '_apagar-drive-subtitulo';
  h3.className = 'modal-confirmacao-subtitulo';
  span.appendChild(h2); span.appendChild(h3);

  const rowBtns = document.createElement('div');
  rowBtns.className = 'modal-confirmacao-botoes';

  const btnCancelar = document.createElement('button');
  btnCancelar.type = 'button'; btnCancelar.textContent = 'cancelar';
  btnCancelar.className = 'modal-confirmacao-cancelar';

  const btnConfirmar = document.createElement('button');
  btnConfirmar.type = 'button'; btnConfirmar.id = '_apagar-drive-confirmar'; btnConfirmar.textContent = 'apagar';
  btnConfirmar.className = 'modal-confirmacao-confirmar';

  rowBtns.appendChild(btnCancelar); rowBtns.appendChild(btnConfirmar);
  card.appendChild(span); card.appendChild(rowBtns);
  _overlayApagarDrive.appendChild(card);
  document.body.appendChild(_overlayApagarDrive);

  const fechar = () => _fecharModalConfirmacao(_overlayApagarDrive);
  btnCancelar.addEventListener('click', fechar);
  _overlayApagarDrive.addEventListener('click', e => { if (e.target === _overlayApagarDrive) fechar(); });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && _overlayApagarDrive.classList.contains('aberto')) fechar();
  });
}

function _exibirConfirmacaoApagarDrive(driveId, nomeLabel, cardEl, plataforma = false) {
  _garantirOverlayApagarDrive();
  const recurso = plataforma ? 'plataformas' : 'drives';
  _overlayApagarDrive.querySelector('h2').textContent = plataforma ? 'apagar plataforma?' : 'apagar drive?';
  const sub = document.getElementById('_apagar-drive-subtitulo');
  if (sub) sub.textContent = nomeLabel;
  const btnConf = document.getElementById('_apagar-drive-confirmar');
  const novoBtn = btnConf.cloneNode(true);

  // Garante estado inicial limpo — evita herdar disabled/'...' de tentativa anterior
  novoBtn.disabled    = false;
  novoBtn.textContent = 'apagar';
  btnConf.parentNode.replaceChild(novoBtn, btnConf);
  novoBtn.addEventListener('click', async () => {
    novoBtn.disabled = true;
    novoBtn.textContent = '...';

    const overlayCarregandoApagar = document.createElement('div');
    overlayCarregandoApagar.id = 'overlay-carregando-apagar-drive';
    overlayCarregandoApagar.className = 'modal-overlay aberto';
    overlayCarregandoApagar.innerHTML = _criarIconeCarregandoHTML();
    document.body.appendChild(overlayCarregandoApagar);

    try {
      const r = await fetch(`/api/${recurso}/${encodeURIComponent(driveId)}`, { method: 'DELETE' });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'Erro ao apagar');

      _fecharModalConfirmacao(_overlayApagarDrive);
      overlayCarregandoApagar.remove();

      cardEl.style.transition = 'opacity 0.3s, transform 0.3s';
      cardEl.style.opacity = '0';
      cardEl.style.transform = 'scale(0.92)';

      setTimeout(() => {
        if (plataforma) window.plataformas.aplicar({id:driveId}, true);
        else {
          cardEl.remove();
          _drives = _drives.filter(d => String(d.id) !== String(driveId));
        }
      }, 320);
    } catch (err) {
      console.error('[apagar-drive]', err);

      setTimeout(() => {
        overlayCarregandoApagar.remove();
        novoBtn.disabled = false;
        novoBtn.textContent = 'apagar';

        const s = document.getElementById('_apagar-drive-subtitulo');
        if (s) s.textContent = 'erro ao apagar — tente novamente';
      }, 5000);
    }
  });
  _abrirModalConfirmacao(_overlayApagarDrive);
}

/* ══════════════════════════════════════════════════════════
   Overlay de confirmação para acessar drive
   ══════════════════════════════════════════════════════════ */
let _overlayAcessarDrive = null;

function _garantirOverlayAcessarDrive() {
  if (_overlayAcessarDrive) return;

  _overlayAcessarDrive = document.createElement('div');
  _overlayAcessarDrive.className = 'modal-overlay modal-confirmacao-overlay';

  const card = document.createElement('div');
  card.className = 'acessar-com-confirmacao modal-confirmacao-acessar';

  const span = document.createElement('span');
  span.className = 'texto-acessar-confirmacao';
  const h2 = document.createElement('h2');
  const h3 = document.createElement('h3');
  h2.textContent = 'acessar drive?';
  h3.id = '_acessar-drive-subtitulo';
  h3.className = 'modal-confirmacao-subtitulo';
  span.appendChild(h2); span.appendChild(h3);

  const rowBtns = document.createElement('div');
  rowBtns.className = 'modal-confirmacao-botoes';

  const btnCancelar = document.createElement('button');
  btnCancelar.type = 'button'; btnCancelar.textContent = 'cancelar';
  btnCancelar.className = 'modal-confirmacao-cancelar';

  const btnConfirmar = document.createElement('button');
  btnConfirmar.type = 'button'; btnConfirmar.id = '_acessar-drive-confirmar'; btnConfirmar.textContent = 'acessar';
  btnConfirmar.className = 'modal-confirmacao-confirmar';

  rowBtns.appendChild(btnCancelar); rowBtns.appendChild(btnConfirmar);
  card.appendChild(span); card.appendChild(rowBtns);
  _overlayAcessarDrive.appendChild(card);
  document.body.appendChild(_overlayAcessarDrive);

  const fechar = () => _fecharModalConfirmacao(_overlayAcessarDrive);
  btnCancelar.addEventListener('click', fechar);
  _overlayAcessarDrive.addEventListener('click', e => { if (e.target === _overlayAcessarDrive) fechar(); });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && _overlayAcessarDrive.classList.contains('aberto')) fechar();
  });
}

/* ══════════════════════════════════════════════════════════
   Overlay de confirmação para acessar plataforma
   ══════════════════════════════════════════════════════════ */
let _overlayAcessarPlataforma = null;

function _garantirOverlayAcessarPlataforma() {
  if (_overlayAcessarPlataforma) return;

  _overlayAcessarPlataforma = document.createElement('div');
  _overlayAcessarPlataforma.className = 'modal-overlay modal-confirmacao-overlay';

  const card = document.createElement('div');
  card.className = 'acessar-com-confirmacao modal-confirmacao-acessar';

  const span = document.createElement('span');
  span.className = 'texto-acessar-confirmacao';
  const h2 = document.createElement('h2');
  const h3 = document.createElement('h3');
  h2.textContent = 'acessar?';
  h3.id = '_acessar-plataforma-subtitulo';
  h3.className = 'modal-confirmacao-subtitulo';
  span.appendChild(h2); span.appendChild(h3);

  const rowBtns = document.createElement('div');
  rowBtns.className = 'modal-confirmacao-botoes';

  const btnCancelar = document.createElement('button');
  btnCancelar.type = 'button'; btnCancelar.textContent = 'cancelar';
  btnCancelar.className = 'modal-confirmacao-cancelar';

  const btnConfirmar = document.createElement('button');
  btnConfirmar.type = 'button'; btnConfirmar.id = '_acessar-plataforma-confirmar'; btnConfirmar.textContent = 'acessar';
  btnConfirmar.className = 'modal-confirmacao-confirmar';

  rowBtns.appendChild(btnCancelar); rowBtns.appendChild(btnConfirmar);
  card.appendChild(span); card.appendChild(rowBtns);
  _overlayAcessarPlataforma.appendChild(card);
  document.body.appendChild(_overlayAcessarPlataforma);

  const fechar = () => _fecharModalConfirmacao(_overlayAcessarPlataforma);
  btnCancelar.addEventListener('click', fechar);
  _overlayAcessarPlataforma.addEventListener('click', e => { if (e.target === _overlayAcessarPlataforma) fechar(); });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && _overlayAcessarPlataforma.classList.contains('aberto')) fechar();
  });
}

function _exibirConfirmacaoAcessarPlataforma(link, nomeLabel) {
  _garantirOverlayAcessarPlataforma();
  _overlayAcessarPlataforma.querySelector('.modal-confirmacao-acessar').classList.remove('confirmacao-link-atividade');
  _overlayAcessarPlataforma.querySelector('.texto-acessar-confirmacao > h2').textContent='acessar?';
  _garantirOverlayAcessarPlataforma();
  const sub = document.getElementById('_acessar-plataforma-subtitulo');
  if (sub) sub.textContent = nomeLabel;
  const btnConf = document.getElementById('_acessar-plataforma-confirmar');
  const novoBtn = btnConf.cloneNode(true);

  novoBtn.disabled    = false;
  novoBtn.textContent = 'acessar';
  btnConf.parentNode.replaceChild(novoBtn, btnConf);
  novoBtn.addEventListener('click', () => {
    _fecharModalConfirmacao(_overlayAcessarPlataforma);
    window.open(link, '_blank', 'noopener');
  });
  _abrirModalConfirmacao(_overlayAcessarPlataforma);
}

function _exibirConfirmacaoAcessarDrive(link, nomeLabel, area, corArea) {
  _garantirOverlayAcessarDrive();
  const _corRgbPorArea = {
    matematica: 'var(--cor-matematica)',
    itinerario: 'var(--cor-itinerario)',
    linguagens:  'var(--cor-linguagens)',
    humanas:     'var(--cor-humanas)',
    natureza:    'var(--cor-natureza)',
  };
  const norm = area ? area.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z]/g,'') : '';
  const corVar = _corRgbPorArea[norm] || null;
  const card = _overlayAcessarDrive.querySelector('.acessar-com-confirmacao');
  if (card) {
    if (norm === 'extra') {
      window.areaAtividade.rotularMaterial(card,{area,cor_area:corArea});
      card.style.setProperty('--cor-area-drive', 'var(--cor-extra)');
    } else if (corVar) {
      // Resolve o valor RGB real da variável CSS no momento da abertura
      const rgb = getComputedStyle(document.documentElement).getPropertyValue(
        corVar.replace(/^var\(--(.+)\)$/, '--$1')
      ).trim();
      card.style.setProperty('--cor-area-drive', rgb);
    } else {
      card.style.removeProperty('--cor-area-drive');
    }
  }

  const sub = document.getElementById('_acessar-drive-subtitulo');
  if (sub) sub.textContent = nomeLabel;
  const btnConf = document.getElementById('_acessar-drive-confirmar');
  const novoBtn = btnConf.cloneNode(true);

  novoBtn.disabled    = false;
  novoBtn.textContent = 'acessar';
  btnConf.parentNode.replaceChild(novoBtn, btnConf);
  novoBtn.addEventListener('click', () => {
    _fecharModalConfirmacao(_overlayAcessarDrive);
    window.open(link, '_blank', 'noopener');
  });
  _abrirModalConfirmacao(_overlayAcessarDrive);
}

/* ══════════════════════════════════════════════════════════
   Bind de cliques de edição nas colunas do horário (admin)
   ══════════════════════════════════════════════════════════ */
function configurarTecladoAula(el, modo) {
  el.tabIndex = modo === 'editar' ? 0 : -1;
  if (modo === 'editar') el.setAttribute('role', 'button');
  else el.removeAttribute('role');
}

function _bindHorarioEditorCliques() {
  const colMostrada = document.querySelector('.coluna-aulas.aula-mostrada');
  if (!colMostrada) return;
  Array.from(colMostrada.children).forEach((el, i) => {
    // Pula o slot de intervalo — não é clicável
    if (el.classList.contains('aula-intervalo-slot')) return;
    // Remove listener antigo clonando
    const novoEl = el.cloneNode(true);
    el.parentNode.replaceChild(novoEl, el);
    novoEl.classList.add('aula-span-editavel');
    habilitarBotao(novoEl);
    configurarTecladoAula(novoEl, modoEditorMaterialHorario);
    novoEl.addEventListener('click', () => {
      if (modoEditorMaterialHorario !== 'editar') return;
      // Descobre dia atual
      const labelAtivo = document.querySelector('.label-dia-wrapper .aula-mostrada');
      const nomeDia = labelAtivo ? labelAtivo.textContent.trim() : '';
      const diaIdx  = _NOMES_DIA.indexOf(nomeDia);
      const diaNum  = diaIdx >= 0 ? diaIdx + 1 : _diaUtilHoje();
      // Posição real (pula intervalo) — i inclui o slot de intervalo
      const pos = i < _POS_INTERVALO ? i + 1 : i;
      const aulaExistente = _gradeAulas.find(a => a.dia_semana === diaNum && a.posicao === pos) || null;
      // Fecha editor
      modoEditorMaterialHorario = 'nenhum';
      _sincronizarEstadoEditorMaterialUI('horario');
      _abrirModalHorario(diaNum, pos, aulaExistente);
    });
  });
}

/* ══════════════════════════════════════════════════════════
   Modal de adicionar tarefa (representante)
   ══════════════════════════════════════════════════════════ */
async function abrirModalCadastroTarefa(itemEdicao, dataEscolhida) {
  const sala = window._salaAtual?.id, usuario = sessao?.id;
  if (itemEdicao) {
    window.rascunhosAtividade.selecionarEdicao(sala, usuario, itemEdicao.id);
  } else {
    const id = window.rascunhosAtividade.edicaoPendente(sala, usuario);
    if (id) {
      const sequencia = sequenciaPainel;
      if (!todosDados.length) await (carregamentoCalendario || carregarDadosAtividades());
      if (sequencia !== sequenciaPainel || usuario !== sessao?.id || sala !== window._salaAtual?.id) return;
      itemEdicao = todosDados.find(item => String(item.id) === id)
        || window.rascunhosAtividade.abrir(sala, usuario, {id})?.referenciaEdicao();
    }
  }
  const ordem=[...document.querySelectorAll('.nav-btn')].map(el=>el.id);
  const sentido=ordem.indexOf('botao-navbar-adicionar')>=ordem.indexOf(ultimoPainelId)?1:-1;
  ultimoPainelId='botao-navbar-adicionar';
  return transicionarPainel(() => abrirModalCadastroTarefaSemTransicao(itemEdicao, dataEscolhida), true, sentido);
}
function abrirModalCadastroTarefaSemTransicao(itemEdicao, dataEscolhida) {
  fecharEditorCalendario();
  fecharEditorMaterial();
  limparConteudo();
  conteudoTipo.innerHTML = _htmlFormulario;
  mostrarConteudo();
  _inicializarLogicaFormulario(itemEdicao || null, dataEscolhida);
  if (falhaAtividades) carregarDadosAtividades();
  atualizarModoBotaoAcao('admin', 'bnt-proximo'); // formu ativo → modo manual
}


/* ══════════════════════════════════════════════════════════
   Typewriter
   ══════════════════════════════════════════════════════════ */
function iniciarAnimacaoTituloLogin() {
  const el = document.getElementById('titulo-login-dinamico');

  const h2 = document.createElement('h2');
  const cursor = document.createElement('span');

  el.appendChild(h2);
  el.appendChild(cursor);

  cursor.textContent = '|'; // <- faltava isso

  const palavras = [
    'uma ideia?',
    'novos planos?',
    'um lembrete?',
    'mudou a data?',
    'um compromisso?',
    'algum aviso?',
    'uma novidade?',
    'vamos atualizar?',
    'um novo plano?',
    'algo novo?',
  ];

  const escrever = criarEscritaTituloLogin(h2);
  let indicePalavra = 0;
  let indiceChar = 0;
  let apagando = false;

  function digitarTituloLogin() {
    const palavra = palavras[indicePalavra];

    if (!apagando) {
      indiceChar++;
      escrever(palavra.slice(0, indiceChar));

      if (indiceChar === palavra.length) {
        apagando = true;
        setTimeout(digitarTituloLogin, 2000);
        return;
      }
      setTimeout(digitarTituloLogin, 60);
    } else {
      indiceChar--;
      escrever(palavra.slice(0, indiceChar));

      if (indiceChar === 0) {
        apagando = false;
        indicePalavra = (indicePalavra + 1) % palavras.length;
        setTimeout(digitarTituloLogin, 500);
        return;
      }
      setTimeout(digitarTituloLogin, 40);
    }
  }

  setTimeout(digitarTituloLogin, 400);
}

/* ══════════════════════════════════════════════════════════
   Alternar visibilidade da senha
   ══════════════════════════════════════════════════════════ */
function alternarVisibilidadeSenha() {
  const input = document.querySelector('#campo-senha-login');
  const icone = document.querySelector('.icone-senha');

  if (input.type === 'password') {
    input.type = 'text';
    icone.classList.add('senha-aberta');
    icone.setAttribute('aria-label', 'Ocultar senha');
  } else {
    input.type = 'password';
    icone.classList.remove('senha-aberta');
    icone.setAttribute('aria-label', 'Mostrar senha');
  }
}


/* ══════════════════════════════════════════════════════════
   Botão de ação contextual — listener
   ══════════════════════════════════════════════════════════ */
(function vincularBotaoAcao() {
  const botao = document.getElementById('botao-acao-topo');
  if (!botao) return;
  botao.addEventListener('click', () => {
    if (botao.classList.contains('funcao-editor')) {
      // Descobre qual aba está ativa
      const btnAtivo = document.querySelector('.nav-btn.active');
      const abaAtiva = btnAtivo ? btnAtivo.id : '';

      if (abaAtiva === 'btn-material') {
        abrirEditorMaterial();
      } else {
        abrirEditorCalendario();
      }
    }
    if (botao.classList.contains('funcao-manual')) {
      const _btnAtivoManual = document.querySelector(".nav-btn.active");
      abrirModalManual(_btnAtivoManual ? _btnAtivoManual.id : null);
    }
  });
})();


/* ══════════════════════════════════════════════════════════
   Event listeners — login
   ══════════════════════════════════════════════════════════ */
document.getElementById('form-login-admin').addEventListener('submit', (e) => {
  e.preventDefault();
  executarLoginRepre();
});

document.getElementById('botao-ajuda-login').addEventListener('click', () => {
  const modalSala = document.getElementById('modal-login-sala');
  recolherModal(modalSala, () => {
    abrirModalManual('login', () => {
      modalSala.classList.add('aberto');
    });
  });
});

document.getElementById('botao-ajuda-login-admin').addEventListener('click', evento => {
  recolherModal(modalLogin, () => {
    abrirModalManual('login', () => {
      if (!sessao && btnAdd.classList.contains('active')) abrirModalLogin(evento);
    });
  });
});

['campo-usuario-login', 'campo-senha-login'].forEach(id => {
  const el = document.getElementById(id);
  ['input', 'focus', 'click'].forEach(evt =>
    el.addEventListener(evt, limparErroLogin)
  );
});

/* ── Remove readonly dos dois campos juntos ao interagir com qualquer um ──
   Isso faz o Chrome mostrar a sugestão de credenciais e preencher ambos
   simultaneamente, em vez de preencher só o campo focado. */
(function inicializarReadonlyLogin() {
  const campoUser  = document.getElementById('campo-usuario-login');
  const campoSenha = document.getElementById('campo-senha-login');
  if (!campoUser || !campoSenha) return;

  function removerReadonly() {
    campoUser.removeAttribute('readonly');
    campoSenha.removeAttribute('readonly');
  }

  campoUser.addEventListener('focus',  removerReadonly, { once: true });
  campoSenha.addEventListener('focus', removerReadonly, { once: true });
  campoUser.addEventListener('click',  removerReadonly, { once: true });
  campoSenha.addEventListener('click', removerReadonly, { once: true });
})();


/* ══════════════════════════════════════════════════════════
   Camada de desfoque — overlay compartilhado entre abas
   ══════════════════════════════════════════════════════════ */
let camadaBorrao   = null;
let overlaysAbertos = 0;

function alternarCamadaDesfoque(abrir) {
  if (abrir) {
    overlaysAbertos++;
    if (!camadaBorrao) {
      camadaBorrao = document.createElement('div');
      camadaBorrao.className = 'camada-desfoque-fundo';
      camadaBorrao.addEventListener('click', () => {
        if (overlayViewer && overlayViewer.classList.contains('aberto')) {
          fecharVisualizador();
          return;
        }
      });
      document.body.appendChild(camadaBorrao);
    }
    return;
  }
  overlaysAbertos = Math.max(0, overlaysAbertos - 1);
  if (overlaysAbertos === 0 && camadaBorrao) {
    camadaBorrao.remove();
    camadaBorrao = null;
  }
}


/* ══════════════════════════════════════════════════════════
   CONTEÚDO DAS ABAS — renderizadores
   ══════════════════════════════════════════════════════════ */

function limparConteudo() {
  window._formState?.desmontar?.();
  window._formState = null;
  conteudoTipo.innerHTML = '';
  const ov = document.getElementById('overlay-fundo-calendario');
  if (ov) ov.remove();
  const pd = document.getElementById('painel-tarefas-dia');
  if (pd) pd.remove();
}


/* ── Aba "próximo" — painel de atividades próximas ─────── */

function montarPainelAtividadesProximas() {
  limparConteudo();

  conteudoTipo.innerHTML = `
    <div class="container-largura-total" id="area-painel-proximas">
      <aside class="painel-atividades-proximas" id="painel-atividades-proximas">
        <div class="lista-atividades-proximas" id="lista-atividades-proximas">
          <div class="mensagem-vazia" style="flex:1;display:flex;align-items:center;justify-content:center;min-height:200px;">${_criarIconeCarregandoHTML()}</div>
        </div>
      </aside>
    </div>
  `;

  const lista = document.getElementById('lista-atividades-proximas');
  carregamentoProximas = _comTempoMinimo(
    carregarDadosAtividades(),
    1700,
    function() {
      if (!lista.isConnected) return;
      atualizarCacheAtividadesProximas();
      renderizarListaAtividadesProximas();
    }
  );
}

// ── Lógica do painel próximo ─────────────────────────────
let proximasCasaCache = null;

function ordenarAtividadesProximas(a, b) {
  const da = Recorrencia.regra(a).inicio;
  const db = Recorrencia.regra(b).inicio;
  if (da !== db) return da - db;
  const prioridade = Number(b.prioridade === 'alta') - Number(a.prioridade === 'alta');
  if (prioridade) return prioridade;
  return (a.descricao_titulo || '').toLowerCase()
    .localeCompare((b.descricao_titulo || '').toLowerCase());
}

function atualizarCacheAtividadesProximas(idVinculado = null) {
  const hoje = hojeCivil();
  proximasCasaCache = (todosDados || [])
    .filter(item => {
      if (!item || !item.data) return false;
      // O link pode apontar para uma tarefa fora do filtro de prioridades.
      if (idVinculado != null && String(item.id) === String(idVinculado)) return true;
      return atividadeVisivel(item);
    })
    .map(item => Recorrencia.proxima(item, hoje))
    .filter(Boolean)
    .sort(ordenarAtividadesProximas);
}

// Os cards compartilham o observador. As transições de entrada e saída
// continuam intactas, só os efeitos contínuos fora da lista ficam parados.
const efeitosDosCards = new WeakMap();
const visibilidadeDosCards = new IntersectionObserver(entradas => {
  const retomar = [];
  const medir = [];
  const agora = document.timeline.currentTime;
  for (const {target: card, isIntersecting} of entradas) {
    const estado = efeitosDosCards.get(card);
    if (!card.isConnected) {
      visibilidadeDosCards.unobserve(card);
      continue;
    }
    if (isIntersecting) {
      if (estado.pausa != null) retomar.push([card, agora - estado.pausa]);
      estado.pausa = null;
      if (!estado.medido) medir.push(card);
    } else estado.pausa = agora;
    card.toggleAttribute('data-fora-da-lista', !isIntersecting);
  }
  if (medir.length) atualizarAlturasCardsAtividade(medir);
  for (const [card, tempo] of retomar) {
    for (const a of card.getAnimations({subtree:true})) {
      if (a.playState !== 'running' || !a.animationName || a.effect.getTiming().iterations !== Infinity) continue;
      if (a.currentTime !== null) a.currentTime += tempo;
    }
  }
}, {rootMargin:'48px', scrollMargin:'48px'});

function observarAnimacoesCard(card) {
  const pontos = card.querySelector('.card-pontos-tipo');
  const estado = {pausa: null, inicio: null, medido: false};
  efeitosDosCards.set(card, estado);
  // O atraso negativo é compartilhado pelos quatro pontos. Compensa só
  // o tempo recolhido, sem reiniciar o ciclo a cada abertura.
  pontos.addEventListener('transitionrun', e => {
    if (e.target !== pontos || e.propertyName !== 'transform') return;
    if (estado.inicio == null || !card.classList.contains('aberto')) return;
    const cor = pontos.firstElementChild.getAnimations().find(a => a.animationName?.startsWith('estagio-'));
    if (cor?.startTime != null) {
      pontos.style.setProperty('--fase-pontos', (estado.inicio - cor.startTime) + 'ms');
    }
  });
  pontos.setAttribute('data-recolhido', '');
  pontos.addEventListener('transitionend', e => {
    if (e.target === pontos && e.propertyName === 'transform' && !card.classList.contains('aberto')) {
      pontos.setAttribute('data-recolhido', '');
    }
  });
  visibilidadeDosCards.observe(card);
  return pontos;
}

function mostrarAutorNoCard(linha, nome, prefixo) {
  const autor = document.createElement('span');
  autor.className = 'nome-autor';
  autor.textContent = nomeComFuncao(nome || 'Desc.', prefixo);
  autor.dataset.dicaCorte = '';
  linha.replaceChildren(autor);
}

function definirTituloCard(card, texto) {
  const botao = card.querySelector('.card-titulo');
  botao.textContent = texto;
  const pontos = observarAnimacoesCard(card);
  const conteudo = card.querySelectorAll('.card-detalhes, .lista-anexos-card');
  const sincronizar = () => {
    const aberto = card.classList.contains('aberto');
    if (botao.getAttribute('aria-expanded') === String(aberto)) return;
    botao.setAttribute('aria-expanded', String(aberto));
    conteudo.forEach(el => { el.inert = !aberto; });
    if (aberto) pontos.removeAttribute('data-recolhido');
  };
  sincronizar();
  new MutationObserver(sincronizar).observe(card, { attributes: true, attributeFilter: ['class'] });
}

function mostrarTituloExtenso(card) {
  const botao = card.querySelector('.card-titulo');
  const texto = card.querySelector('.texto-detalhes');
  if (!texto || !botao) return;
  texto.querySelector('.titulo-completo')?.remove();
  if (botao.scrollWidth <= botao.clientWidth) return;
  // Preserva a altura do botão e torna o título inteiro legível na área com rolagem.
  const titulo = document.createElement('strong');
  titulo.className = 'titulo-completo';
  titulo.setAttribute('aria-hidden','true');
  titulo.textContent = botao.textContent;
  texto.prepend(titulo);
}

function _alternarDetalhesCard(card) {
  const detalhes = card.querySelector('.card-detalhes');
  if (!detalhes) return;
  if (card.classList.contains('aberto')) {
    // O conteúdo conserva sua caixa; somente o movimento e a opacidade fecham.
    card.classList.remove('aberto');
    return;
  }
  mostrarTituloExtenso(card);
  const altura = Math.min(detalhes.scrollHeight, _vhFixoEmPx(15));
  // A etiqueta e os quatro pontos começam originalmente no mesmo instante.
  const estado = efeitosDosCards.get(card);
  if (estado && estado.inicio == null) {
    const etiqueta = card.querySelector('.tag-tipo');
    estado.inicio = etiqueta?.getAnimations().find(a => a.animationName === 'border-breathing')?.startTime;
  }
  if (detalhes.scrollTop) detalhes.scrollTop = 0;
  card.style.setProperty('--detalhes-height', altura + 'px');
  detalhes.style.height = altura + 'px';
  card.classList.add('aberto');
}

function criarCardAtividadeProxima(item) {
  const card = document.createElement('div');
  if (item.id != null) card.dataset.itemId = String(item.id);
  const area = (normalizarTexto(item.area) === 'integrado' ? 'integrado' : normalizarTexto(item.area));
  const tipo = normalizarTexto(item.tipo);
  const temAnexo = item.anexo && item.arquivos && item.arquivos.length > 0;

  let htmlAnexos = '';
  if (temAnexo) {
    htmlAnexos = `
      <div class="lista-anexos-card">
        ${item.arquivos.map(p => {
          const nomeArquivo = (p || '').split('/').pop() || 'anexo';
          const ext = nomeArquivo.split('.').pop().toUpperCase().substring(0, 4);
          return `
            <button class="card-arquivo-anexo" type="button" data-path="${p}">
              <div class="icone-arquivo-anexo">${ext}</div>
              <div class="nome-arquivo-anexo" data-dica-corte>${nomeArquivo}</div>
              <div class="tamanho-arquivo-anexo">Anexo</div>
            </button>`;
        }).join('')}
      </div>`;
  }

  card.className = `card-atividade ${area} ${tipo} ${temAnexo ? 'estado-com-anexo' : ''}`;
  card.innerHTML = `
    <div class="tag-tipo ${tipo}">${item.data.substring(0, 5)}</div>
    <div class="card-materia">${item.area || 'GERAL'}</div>
    <div class="card-prof"></div>
    <button class="card-titulo" type="button"></button>
    <div class="card-pontos-tipo"><div id="p1"></div><div id="p2"></div><div id="p3"></div><div id="p4"></div></div>
    <div class="card-detalhes"><div class="texto-detalhes">${formatarTextoDescricao(item.descricao_detalhes || '')}</div></div>
    ${htmlAnexos}
  `;

  mostrarAutorNoCard(card.querySelector('.card-prof'), item.professor, item.prefixo_autor);
  window.datasAtividade.rotular(card,item,true);
  window.tiposAtividade.rotular(card,item.tipo,!!periodoJiesc(item));
  definirTituloCard(card, item.descricao_titulo || 'sem título');
  window.areaAtividade.rotular(card,item);
  card.querySelector('.card-titulo').addEventListener('click', function () {
    _alternarDetalhesCard(card);
  });

  if (temAnexo) {
    card.querySelectorAll('.card-arquivo-anexo').forEach(btn => {
      btn.addEventListener('click', async () => {
        try { await abrirAnexoNoVisualizador(btn.getAttribute('data-path')); }
        catch(e) { console.error(e); alert(e.message); }
      });
    });
  }

  return card;
}

function renderizarListaAtividadesProximas() {
  const lista = document.getElementById('lista-atividades-proximas');
  if (!lista) return;
  if (falhaAtividades) {
    lista.innerHTML = criarEstadoVazioHTML('erro');
    return;
  }
  if (!Array.isArray(proximasCasaCache)) {
    lista.innerHTML = `<div class="mensagem-vazia">${_criarIconeCarregandoHTML()}</div>`;
    return;
  }
  lista.innerHTML = '';
  if (proximasCasaCache.length === 0) {
    lista.innerHTML = criarEstadoVazioHTML('proximas');
    return;
  }
  lista.append(...guiaSala.priorizar(proximasCasaCache).map(criarCardAtividadeProxima));
}


/* ── Aba "calendário" — grade mensal e painel do dia ───── */

function cabecalhoEGradeCalendario() {
  return `<div class="container-painel" id="container-calendario-principal">
        <header>
          <div class="grupo-icones-navegacao">
            <span id="botao-mes-anterior">
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="26" height="26" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round">
                <path d="M15 6L9 12L15 18"/>
              </svg>
            </span>
            <p class="texto-mes-atual"></p>
            <span id="botao-mes-proximo">
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="26" height="26" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round">
                <path d="M9 6L15 12L9 18"/>
              </svg>
            </span>
          </div>
        </header>
        <div class="painel-calendario">
          <ul class="lista-cabecalho-semana">
            <li>D</li><li>S</li><li>T</li><li>Q</li><li>Q</li><li>S</li><li>S</li>
          </ul>
          <ul class="grade-dias-mes"></ul>
        </div>`;
}
function montarCalendario() {
  limparConteudo();

  conteudoTipo.innerHTML = `
    <div class="container-largura-total">
      ${cabecalhoEGradeCalendario()}
        <div id="painel-info-organizacao" style="display:none;"></div>
      </div>
    </div>

    <div class="painel-lateral-dia oculto" id="painel-tarefas-dia">
      <div class="fixo">
        <button class="botao-fechar-painel-calendario" id="botao-fechar-painel-dia">
          <svg class="icone-fechar" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" fill="none" stroke-linecap="round" stroke-linejoin="round">
            <path d="M18 6 6 18"/><path d="m6 6 12 12"/>
          </svg>
        </button>
        <div id="titulo-data-selecionada">Data</div>
      </div>

      <div class="local">
        <div class="seletor" id="seletor-local-tarefas"></div>
        <div class="grupo-botoes-local" role="group" aria-label="Prioridade">
          <button type="button" class="botao-opcao-local" id="opcao-prioridade-baixa" data-prioridade="baixa">baixa</button>
          <button type="button" class="botao-opcao-local" id="opcao-prioridade-alta" data-prioridade="alta">alta</button>
        </div>
      </div>

      <div id="lista-atividades-dia" class="conteudo-lista-atividades"></div>
    </div>
  `;

  // Resolve referências DOM
  containerDias        = conteudoTipo.querySelector('.grade-dias-mes');
  containerSemanas     = conteudoTipo.querySelector('.lista-cabecalho-semana');
  elementoDataAtual    = conteudoTipo.querySelector('.texto-mes-atual');
  btnAnteriorCal       = document.getElementById('botao-mes-anterior');
  btnProximoCal        = document.getElementById('botao-mes-proximo');
  btnFecharAba         = document.getElementById('botao-fechar-painel-dia');
  headerDataAba        = document.getElementById('titulo-data-selecionada');
  containerAtividades  = document.getElementById('lista-atividades-dia');
  seletorLocal         = document.getElementById('seletor-local-tarefas');
  botoesLocal          = document.querySelectorAll('#painel-tarefas-dia .botao-opcao-local');

  // Move painel e overlay para body — garante position:fixed sem clip do conteudo-tipo
  abaTarefas = document.getElementById('painel-tarefas-dia');
  document.body.appendChild(abaTarefas);

  overlayFundo = document.createElement('div');
  overlayFundo.id = 'overlay-fundo-calendario';
  overlayFundo.className = 'overlay';
  document.body.appendChild(overlayFundo);

  // Eventos
  habilitarBotao(btnAnteriorCal, 'Mês anterior');
  habilitarBotao(btnProximoCal, 'Próximo mês');
  btnFecharAba.setAttribute('aria-label', 'Fechar dia');
  abaTarefas.inert = true;
  btnAnteriorCal.addEventListener('click', () => navegarEntreMeses(-1));
  btnProximoCal .addEventListener('click', () => navegarEntreMeses(1));
  btnFecharAba  .addEventListener('click', fecharPainelDia);
  overlayFundo  .addEventListener('click', fecharPainelDia);

  for (const botao of botoesLocal) {
    botao.addEventListener('click', () => selecionarPrioridadeDia(botao.dataset.prioridade));
  }

  // Renderiza imediatamente sem dados, atualiza com eventos ao carregar
  renderizarCalendarioComEventos();
  const grade = containerDias;
  const retorno = diaAposEnvio;
  diaAposEnvio = null;
  carregamentoCalendario = carregarDadosAtividades().then(() => {
    if (!grade.isConnected || grade !== containerDias) return;
    const primeiraMarcacao = !grade.querySelector('.tem-tarefa');
    renderizarCalendarioComEventos();
    if (primeiraMarcacao && grade.querySelector('.tem-tarefa')) {
      // A grade foi recriada. Pinte o estado neutro antes de revelar as cores.
      grade.classList.add('preparando-marcadores');
      requestAnimationFrame(() => requestAnimationFrame(() => {
        grade.classList.remove('preparando-marcadores');
      }));
    }
    iniciarAnimacaoDiasMultiplos();
    if (retorno && !falhaAtividades) abrirPainelDia(retorno.dia, retorno.mes, retorno.data, retorno.prioridade);
    /* INÍCIO/FIM — Guia após dados carregados, inclusive em sala restaurada. */
    guiaSala.agendar();
  });
}

// ── Ciclo de cores ───────────────────────────────────────
function iniciarAnimacaoDiasMultiplos() {
  if (intervaloCicloCores) clearInterval(intervaloCicloCores);
  const tick = () => {
    if (document.hidden) return; // não processa quando a aba está em segundo plano
    document.querySelectorAll('.dia-com-multiplos-tipos').forEach((li) => {
      const tipos = JSON.parse(li.dataset.listaTipos);
      let idx = parseInt(li.dataset.indiceCor);
      li.classList.remove(`dia-${tipos[idx]}`);
      idx = (idx + 1) % tipos.length;
      li.classList.add(`dia-${tipos[idx]}`);
      li.dataset.indiceCor = idx;
    });
  };
  intervaloCicloCores = setInterval(tick, 3000);
}

// ── Lógica do calendário ─────────────────────────────────
function calcularSequenciaDiasSemana(primeiroDia) {
  const base = [0,1,2,3,4,5,6];
  const d = (primeiroDia - 3 + 7) % 7;
  return base.slice(d).concat(base.slice(0, d));
}

function renderizarCabecalhoSemana(ordemDias){return preencherSemana(ordemDias,containerSemanas);}
function preencherSemana(ordemDias,containerSemanas) {
  containerSemanas.innerHTML = ordemDias.map(i => `<li>${diasSemanaAbrev[i]}</li>`).join('');
}

function obterInformacoesMesAtual(){return informacoesParaMes(mesAtual,anoAtual);}
function informacoesParaMes(mesAtual,anoAtual) {
  return {
    primeiroDia:          new Date(anoAtual, mesAtual, 1).getDay(),
    ultimoDiaDoMes:       new Date(anoAtual, mesAtual + 1, 0).getDate(),
    ultimoDiaMesAnterior: new Date(anoAtual, mesAtual, 0).getDate()
  };
}

function obterClassesEAtributosDia(dia, mes, ano, _indiceAtividades) {
  const classes = [];
  let atributosExtras = {};
  const dataFormatada = formatarDataParaComparacao(dia, mes, ano);
  const atividadesDia = _indiceAtividades
    ? (_indiceAtividades[dataFormatada] || [])
    : todosDados.filter(t => atividadeNoDia(t,dataFormatada));
  const visiveis = atividadesDia.filter(atividadeVisivel);
  if (visiveis.length) {
    classes.push('tem-tarefa');
    const tiposPresentes = [...new Set(visiveis
      .map(a => normalizarTexto(a.tipo))
      .filter(window.tiposAtividade.valido))];
    if (tiposPresentes.length > 0) {
      classes.push(`dia-${tiposPresentes[0]}`);
      if (tiposPresentes.length > 1) {
        classes.push('dia-com-multiplos-tipos');
        atributosExtras = {
          'data-lista-tipos': JSON.stringify(tiposPresentes),
          'data-indice-cor': 0
        };
      }
    }
  }
  return { classes, atributosExtras, dataFormatada };
}

function gerarMarcacaoCompletaCalendario(ordemDias,infoMes){return marcarDiasDoMes(ordemDias,infoMes,mesAtual,anoAtual,todosDados);}
function marcarDiasDoMes(ordemDias, infoMes, mesAtual, anoAtual, todosDados) {
  const calendario = [];
  const { primeiroDia, ultimoDiaDoMes, ultimoDiaMesAnterior } = infoMes;
  const posicaoDia1 = ordemDias.indexOf(primeiroDia);
  const hoje = new Date();

  // Só expande períodos e séries dentro da grade, sem criar cópias permanentes.
  const _indiceAtividades = Object.create(null);
  const primeiro = Date.UTC(anoAtual, mesAtual, 1 - posicaoDia1);
  const totalDias = Math.max(35, posicaoDia1 + ultimoDiaDoMes);
  todosDados.forEach(t => {
    if (!t || !t.data) return;
    const regra = Recorrencia.regra(t);
    if (!regra.tipo && !regra.duracao) {
      (_indiceAtividades[t.data] ??= []).push(t);
      return;
    }
    for (let i = 0; i < totalDias; i++) {
      const dia = primeiro + i * 86400000;
      if (!Recorrencia.ocorre(t, dia)) continue;
      const data = new Date(dia);
      const chave = formatarDataParaComparacao(data.getUTCDate(), data.getUTCMonth(), data.getUTCFullYear());
      (_indiceAtividades[chave] ??= []).push(t);
    }
  });

  const anoAnt = mesAtual === 0  ? anoAtual - 1 : anoAtual;
  const mesAnt = mesAtual === 0  ? 11 : mesAtual - 1;
  for (let i = 0; i < posicaoDia1; i++) {
    const dia = ultimoDiaMesAnterior - (posicaoDia1 - 1 - i);
    const dados = obterClassesEAtributosDia(dia, mesAnt, anoAnt, _indiceAtividades);
    dados.classes.push('inativo');
    calendario.push({ dia, tipo:'anterior', classe:dados.classes.join(' '), dataCompleta:dados.dataFormatada, attrs:dados.atributosExtras });
  }

  for (let dia = 1; dia <= ultimoDiaDoMes; dia++) {
    const dados = obterClassesEAtributosDia(dia, mesAtual, anoAtual, _indiceAtividades);
    if (dia === hoje.getDate() && mesAtual === hoje.getMonth() && anoAtual === hoje.getFullYear())
      dados.classes.push('ativo');
    calendario.push({ dia, tipo:'atual', classe:dados.classes.join(' '), dataCompleta:dados.dataFormatada, attrs:dados.atributosExtras });
  }

  const anoProx = mesAtual === 11 ? anoAtual + 1 : anoAtual;
  const mesProx = mesAtual === 11 ? 0 : mesAtual + 1;
  let diaProx = 1;
  while (calendario.length < 35) {
    const dados = obterClassesEAtributosDia(diaProx, mesProx, anoProx, _indiceAtividades);
    dados.classes.push('inativo');
    calendario.push({ dia:diaProx, tipo:'proximo', classe:dados.classes.join(' '), dataCompleta:dados.dataFormatada, attrs:dados.atributosExtras });
    diaProx++;
  }
  return calendario;
}

function renderizarCalendario(calendario){return preencherGrade(calendario,containerDias);}
function preencherGrade(calendario,containerDias,preparar) {
  const frag = document.createDocumentFragment();
  calendario.forEach((celula) => {
    const li = document.createElement('li');
    li.className = celula.classe;
    li.textContent = celula.dia;
    li.dataset.dataCompleta = celula.dataCompleta;
    habilitarBotao(li, celula.dataCompleta + (li.classList.contains('tem-tarefa') ? ', com atividades' : ''));
    if(!preparar)li.addEventListener('keydown', e => {
      const passo = {ArrowLeft:-1, ArrowRight:1, ArrowUp:-7, ArrowDown:7}[e.key];
      if (!passo) return;
      e.preventDefault();
      const dias = [...li.parentElement.querySelectorAll('li')];
      dias[dias.indexOf(li) + passo]?.focus();
    });
    if (celula.attrs) {
      for (const key in celula.attrs) li.setAttribute(key, celula.attrs[key]);
    }
    if(preparar)preparar(li,celula);else li.addEventListener('click', (e) => {
      if (_interceptarCliqueCalendarioEditor(e)) return;
      let mes = mesAtual;
      if (celula.tipo === 'anterior') mes = mesAtual === 0  ? 11 : mesAtual - 1;
      if (celula.tipo === 'proximo')  mes = mesAtual === 11 ? 0  : mesAtual + 1;
      abrirPainelDia(celula.dia, mes, celula.dataCompleta);
    });
    frag.appendChild(li);
  });
  window.datasAtividade.trocarDias(containerDias,frag);
}

function renderizarCalendarioComEventos() {
  if(!filtroTipoManualTemporario)return renderizarCalendarioSemFiltroManual();
  const dadosOriginais=todosDados, filtroOriginal={..._filtroExibicao};
  try {
    todosDados=todosDados.filter(item=>normalizarTexto(item.tipo)===filtroTipoManualTemporario);
    Object.assign(_filtroExibicao,{baixa:true,alta:true});
    renderizarCalendarioSemFiltroManual();
  } finally { todosDados=dadosOriginais;Object.assign(_filtroExibicao,filtroOriginal); }
}
function renderizarCalendarioSemFiltroManual() {
  if (falhaAtividades) {
    elementoDataAtual.textContent = nomesMeses[mesAtual] + ' ' + anoAtual;
    containerSemanas.replaceChildren();
    containerDias.innerHTML = criarEstadoVazioHTML('erro');
    return;
  }
  const infoMes  = obterInformacoesMesAtual();
  const ordemDias = calcularSequenciaDiasSemana(infoMes.primeiroDia);
  renderizarCabecalhoSemana(ordemDias);
  renderizarCalendario(gerarMarcacaoCompletaCalendario(ordemDias, infoMes));
  elementoDataAtual.textContent = `${nomesMeses[mesAtual]} ${anoAtual}`;
}

function navegarEntreMesesSemAnimacao(dir) {
  mesAtual += dir;
  if (mesAtual < 0)  { mesAtual = 11; anoAtual--; }
  if (mesAtual > 11) { mesAtual = 0;  anoAtual++; }
  renderizarCalendarioComEventos();
  iniciarAnimacaoDiasMultiplos();
}

// ── Painel do dia ────────────────────────────────────────
function atividadesDaData(dataStr) {
  const referencia = dataCivilJiesc(dataStr);
  return todosDados.map(item => Recorrencia.noDia(item, referencia)).filter(Boolean);
}

function prioridadeInicialDia(itensDia) {
  if (!_filtroExibicao.alta) return 'baixa';
  if (!_filtroExibicao.baixa) return 'alta';
  if (!itensDia.length) return prioridadeSelecionadaDia;
  return itensDia.some(item => item.prioridade === 'alta') ? 'alta' : 'baixa';
}

function abrirPainelDia(dia, mes, dataStr, prioridade) {
  dataSelecionadaStr = dataStr;
  headerDataAba.textContent = `${dia} de ${nomesMeses[mes]}`;
  abaTarefas.inert = false;
  abaTarefas.classList.remove('oculto');
  overlayFundo.classList.add('visivel');
  const itensDia = atividadesDaData(dataStr);
  selecionarPrioridadeDia(prioridade || prioridadeInicialDia(itensDia), false);
  renderizarListaAtividadesDia(itensDia);
  if (document.activeElement?.closest('.grade-dias-mes')) btnFecharAba.focus({preventScroll:true});
}

function fecharPainelDia() {
  if (abaTarefas.contains(document.activeElement)) {
    containerDias?.querySelector('[data-data-completa="' + dataSelecionadaStr + '"]')?.focus({preventScroll:true});
  }
  abaTarefas.inert = true;
  abaTarefas.classList.add('oculto');
  overlayFundo.classList.remove('visivel');
  document.querySelectorAll('.card-atividade.aberto').forEach(c => c.classList.remove('aberto'));
}

function recolherDiaAntesDeNavegar() {
  if (!abaTarefas?.isConnected) return;
  if (!abaTarefas.classList.contains('oculto')) fecharPainelDia();
  return aguardarMovimentoModal(abaTarefas);
}

function selecionarPrioridadeDia(prioridade, render = true) {
  prioridadeSelecionadaDia = prioridade;
  seletorLocal.classList.toggle('marcador-local-casa', prioridade === 'alta');
  for (const botao of botoesLocal) {
    const ativa = botao.dataset.prioridade === prioridade;
    botao.classList.toggle('ativo', ativa);
    botao.setAttribute('aria-pressed', String(ativa));
  }
  if (render) renderizarListaAtividadesDia();
}

function renderizarListaAtividadesDia(itensDia = atividadesDaData(dataSelecionadaStr)) {
  containerAtividades.innerHTML = '';
  const itens = itensDia.filter(item => item.prioridade === prioridadeSelecionadaDia);
  if (itens.length === 0) {
    containerAtividades.innerHTML = criarEstadoVazioHTML(falhaAtividades ? 'erro' : 'atividades');
    return;
  }
  guiaSala.priorizar(itens.sort(ordenarAtividadesProximas)).forEach(item => criarCardAtividadeDia(item));
}

// ── Cards do dia ─────────────────────────────────────────
function criarCardAtividadeDia(item) {
  const card = document.createElement('div');
  const area = (normalizarTexto(item.area) === 'integrado' ? 'integrado' : normalizarTexto(item.area));
  const tipo = normalizarTexto(item.tipo);
  const temAnexo = item.anexo && item.arquivos && item.arquivos.length > 0;

  let htmlAnexos = '';
  if (temAnexo) {
    htmlAnexos = `
      <div class="lista-anexos-card">
        ${item.arquivos.map(p => {
          const nomeArquivo = (p || '').split('/').pop() || 'anexo';
          const ext = nomeArquivo.split('.').pop().toUpperCase().substring(0, 4);
          return `
            <button class="card-arquivo-anexo" type="button" data-path="${p}">
              <div class="icone-arquivo-anexo">${ext}</div>
              <div class="nome-arquivo-anexo" data-dica-corte>${nomeArquivo}</div>
              <div class="tamanho-arquivo-anexo">Anexo</div>
            </button>
          `;
        }).join('')}
      </div>
    `;
  }

  card.className = `card-atividade ${area} ${tipo} ${temAnexo ? 'estado-com-anexo' : ''}`;
  // Guarda o id do registro para o modo editar conseguir recuperar o item
  if (item.id != null) card.dataset.itemId = String(item.id);
  card.innerHTML = `
    <div class="tag-tipo ${tipo}">${item.tipo || 'Outros'}</div>
    <div class="card-materia">${item.area || 'GERAL'}</div>
    <div class="card-prof"></div>
    <button class="card-titulo" type="button"></button>
    <div class="card-pontos-tipo"><div id="p1"></div><div id="p2"></div><div id="p3"></div><div id="p4"></div></div>
    <div class="card-detalhes"><div class="texto-detalhes">${formatarTextoDescricao(item.descricao_detalhes || '')}</div></div>
    ${htmlAnexos}
  `;

  mostrarAutorNoCard(card.querySelector('.card-prof'), item.professor, item.prefixo_autor);
  window.datasAtividade.rotular(card,item);
  window.tiposAtividade.rotular(card,item.tipo);
  definirTituloCard(card, item.descricao_titulo || 'Sem título');
  window.areaAtividade.rotular(card,item);
  // Interceptação do editor (modos editar / apagar) — tem prioridade sobre tudo
  card.addEventListener('click', (e) => {
    _interceptarCliqueCalendarioEditor(e);
  }, true); // capture=true para rodar antes dos filhos

  card.querySelector('.card-titulo').addEventListener('click', function () {
    _alternarDetalhesCard(card);
  });

  if (temAnexo) {
    card.querySelectorAll('.card-arquivo-anexo').forEach(btn => {
      btn.addEventListener('click', async () => {
        try { await abrirAnexoNoVisualizador(btn.getAttribute('data-path')); }
        catch(e) { console.error(e); alert(e.message); }
      });
    });
  }

  containerAtividades.appendChild(card);
}

function atualizarAlturasCardsAtividade(cards = document.querySelectorAll('.card-atividade')) {
  const maxH = _vhFixoEmPx(15);
  // Todas as leituras vêm antes das escritas para não forçar layout por item.
  const medidas = [];
  for (const card of cards) {
    const estado = efeitosDosCards.get(card);
    if (estado) {
      // No redimensionamento, os itens fora da tela ficam para a próxima entrada.
      estado.medido = estado.pausa == null;
      if (!estado.medido) continue;
    }
    const detalhes = card.querySelector('.card-detalhes');
    if (!detalhes) continue;
    const anexos = card.querySelector('.lista-anexos-card');
    const altura = Math.min(detalhes.scrollHeight, maxH) + 'px';
    medidas.push({card, altura, anexos, rolagem: anexos && anexos.scrollWidth > anexos.clientWidth});
  }
  for (const {card, altura, anexos, rolagem} of medidas) {
    anexos?.classList.toggle('estado-scroll-horizontal', rolagem);
    if (card.style.getPropertyValue('--detalhes-height') !== altura) {
      card.style.setProperty('--detalhes-height', altura);
    }
  }
}

let _resizeTimer = null;
const observer = new ResizeObserver(() => {
  if (_resizeTimer) return;
  _resizeTimer = requestAnimationFrame(() => {
    _resizeTimer = null;
    atualizarAlturasCardsAtividade();
  });
});
observer.observe(document.body);




/* ╔══════════════════════════════════════════════════════════════╗
   ║                                                              ║
   ║   ░░░  P A R T E   3  —  I F R A M E / V I S U A L I Z A D O R  ░░░  ║
   ║                                                              ║
   ║   Visualizador de anexos embutido (overlay modal):          ║
   ║   • Calendário → pdf.js para PDFs renderizados em canvas    ║
   ║   • Próximo   → Office Online viewer via iframe             ║
   ║   • Demais abas futuras podem reutilizar abrirAnexoNoVisualizador() ║
   ║                                                              ║
   ║   Fluxo: clique no anexo → obterUrlAssinadaArquivo()        ║
   ║          → detecta extensão → escolhe estratégia de render  ║
   ║          → exibe no overlayViewer (criado sob demanda)       ║
   ║                                                              ║
   ╚══════════════════════════════════════════════════════════════╝ */


/* ══════════════════════════════════════════════════════════
   Estrutura do visualizador — criada sob demanda
   ══════════════════════════════════════════════════════════ */
let overlayViewer = null, viewerFrame = null, btnFecharViewer = null, btnBaixarViewer = null;

let leituraAnexo = null;
let focoAntesDoAnexo;
function cancelarLeituraAnexo() {
  leituraAnexo?.abort();
  leituraAnexo = null;
  btnBaixarViewer.disabled = true;
  btnBaixarViewer.onclick = null;
}
function fecharVisualizador(peloHistorico = false) {
  if (!overlayViewer?.classList.contains('aberto')) return;
  if (!peloHistorico && history.state?.anexo) {
    history.back();
    return;
  }
  cancelarLeituraAnexo();
  recolherModal(overlayViewer, () => viewerFrame.replaceChildren());
  document.body.style.overflow = '';
  focoAntesDoAnexo?.focus({preventScroll: true});
}

function garantirEstruturaVisualizador() {
  if (overlayViewer) return;

  overlayViewer = document.createElement('div');
  overlayViewer.id = 'overlay-visualizador-anexo';

  const box  = document.createElement('div'); box.classList.add('janela-visualizador');
  const topo = document.createElement('div'); topo.classList.add('barra-superior-visualizador');

  btnBaixarViewer = document.createElement('button');
  btnBaixarViewer.type = 'button';
  btnBaixarViewer.classList.add('botao-visualizador','botao-download-visualizador');
  btnBaixarViewer.innerHTML = `<svg class="icone-visualizador" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V3"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/></svg>`;

  btnFecharViewer = document.createElement('button');
  btnFecharViewer.type = 'button';
  btnFecharViewer.classList.add('botao-visualizador','botao-fechar-visualizador');
  btnFecharViewer.innerHTML = `<svg class="icone-visualizador" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>`;

  viewerFrame = document.createElement('div'); viewerFrame.classList.add('area-conteudo-visualizador');

  topo.appendChild(btnFecharViewer);
  topo.appendChild(btnBaixarViewer);
  box.appendChild(topo);
  box.appendChild(viewerFrame);
  overlayViewer.appendChild(box);
  document.body.appendChild(overlayViewer);

  btnBaixarViewer.setAttribute('aria-label', 'Baixar anexo');
  btnBaixarViewer.dataset.dica = 'baixar';
  btnFecharViewer.setAttribute('aria-label', 'Fechar visualizador');
  btnFecharViewer.addEventListener('click', () => fecharVisualizador());
  overlayViewer.addEventListener('click', e => { if (e.target === overlayViewer) fecharVisualizador(); });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') fecharVisualizador();
  });
}


/* ══════════════════════════════════════════════════════════
   Utilitários do visualizador
   ══════════════════════════════════════════════════════════ */
function obterExtensaoArquivoPorNome(nome) {
  const base = (nome || '').split('?')[0].split('#')[0];
  const p = base.split('.').pop();
  return p ? p.toLowerCase() : '';
}


/* ══════════════════════════════════════════════════════════
   Renderizadores por tipo de arquivo
   ══════════════════════════════════════════════════════════ */

// PDF — renderizado página a página via pdf.js (canvas)
async function renderizarPdfNoCanvasPdfjs(url, signal) {
  if (typeof pdfjsLib === 'undefined') {
    if (typeof window._carregarPdfJs === 'function') {
      await window._carregarPdfJs();
    } else {
      throw new Error('PDF.js não carregado.');
    }
  }
  if (signal.aborted) return;
  // Cancela a transferência pelo navegador sem encerrar o leitor durante a inicialização.
  const resposta = await fetch(url, { signal });
  if (!resposta.ok) throw new Error('Arquivo indisponível.');
  const dados = await resposta.arrayBuffer();
  if (signal.aborted) return;
  const tarefa = pdfjsLib.getDocument({ data: dados });
  let renderizacao;
  const cancelarPagina = () => renderizacao?.cancel();
  signal.addEventListener('abort', cancelarPagina, { once: true });
  try {
    const pdf = await tarefa.promise;
    if (signal.aborted) return;
    const pdfContainer = document.createElement('div');
    pdfContainer.classList.add('container-pdfjs');
    const largura = Math.max((viewerFrame.clientWidth || 0) - 24, 320);

    for (let n = 1; n <= pdf.numPages && !signal.aborted; n++) {
      const page = await pdf.getPage(n);
      if (signal.aborted) return;
      const vp = page.getViewport({ scale: largura / page.getViewport({scale:1}).width });
      const canvas = document.createElement('canvas');
      canvas.width = vp.width;
      canvas.height = vp.height;
      canvas.classList.add('pagina-pdfjs');
      renderizacao = page.render({ canvasContext: canvas.getContext('2d'), viewport: vp });
      await renderizacao.promise;
      renderizacao = null;
      if (signal.aborted) return;
      if (n === 1) viewerFrame.replaceChildren(pdfContainer);
      pdfContainer.appendChild(canvas);
    }
  } finally {
    signal.removeEventListener('abort', cancelarPagina);
    await tarefa.destroy();
  }
}


/* ══════════════════════════════════════════════════════════
   Ponto de entrada — abre qualquer tipo de anexo no viewer
   (usado pelo calendário, pelo painel próximo e pelas
    abas futuras — basta chamar abrirAnexoNoVisualizador(path))
   ══════════════════════════════════════════════════════════ */
async function abrirAnexoNoVisualizador(path, peloHistorico = false) {
  garantirEstruturaVisualizador();
  if (!peloHistorico && !overlayViewer.classList.contains('aberto')) {
    history.pushState({ ...history.state, anexo: path }, '', location.href);
  }
  cancelarLeituraAnexo();
  leituraAnexo = new AbortController();
  const {signal} = leituraAnexo;
  focoAntesDoAnexo = document.activeElement;
  overlayViewer.inert = false;
  const mostrarErro = mensagem => {
    if (signal.aborted) return;
    const erro = document.createElement('div');
    erro.className = 'estado-erro-visualizador';
    erro.textContent = mensagem;
    viewerFrame.replaceChildren(erro);
  };
  const nome = (path || '').split('/').pop() || 'anexo';
  const ext  = obterExtensaoArquivoPorNome(nome);

  overlayViewer.classList.add('aberto');
  viewerFrame.innerHTML = `<div class="estado-carregando-visualizador">${_criarIconeCarregandoHTML()}</div>`;
  btnFecharViewer.focus({ preventScroll: true });
  document.body.style.overflow = 'hidden';

  let url;
  const _tempoMinimo = new Promise(res => setTimeout(res, 1700));
  try {
    [url] = await Promise.all([obterUrlAssinadaArquivo(path, signal), _tempoMinimo]);
    if (signal.aborted) return;
    if (!url) throw new Error('Link indisponível.');
  } catch (e) {
    mostrarErro(e.message || 'Não foi possível carregar o anexo.');
    return;
  }

  btnBaixarViewer.disabled = false;
  btnBaixarViewer.onclick = () => {
    const a = document.createElement('a'); a.href = url; a.download = nome;
    document.body.appendChild(a); a.click(); a.remove();
  };

  // O indicador permanece até o leitor terminar a primeira página.
  if (ext === 'pdf') {
    try { await renderizarPdfNoCanvasPdfjs(url, signal); }
    catch(e) { mostrarErro('Erro ao abrir PDF. ' + (e.message || 'Tente novamente.')); }
    return;
  }

  viewerFrame.innerHTML = '';

  // Imagens — tag <img> nativa
  if (['png','jpg','jpeg','gif','webp','bmp','svg'].includes(ext)) {
    const img = document.createElement('img'); img.src = url; img.alt = nome;
    viewerFrame.appendChild(img); return;
  }

  // Office (doc/xls/ppt e variantes) — iframe via Office Online
  if (['doc','docx','xls','xlsx','ppt','pptx'].includes(ext)) {
    const iframe = document.createElement('iframe');
    iframe.src = `https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(url)}`;
    viewerFrame.appendChild(iframe); return;
  }

  // Fallback genérico — iframe direto (txt, csv, html, etc.)
  const iframe = document.createElement('iframe');
  iframe.src = url; viewerFrame.appendChild(iframe);
}

/* INÍCIO — Guia de primeiro acesso por sala (sem dependências externas). */
const guiaSala = (() => {
  const pausa = ms => new Promise(resolve => setTimeout(resolve, ms));
  const buscar = seletor => document.querySelector(seletor);
  const icone = caminho => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${caminho}"/></svg>`;
  let atual = null;
  let agendamento = 0;
  const concluidasNestaPagina = new Set();
  const versaoGuia = '2026-09-30-integrado-evento-v1';
  const chavePrimeiroGuia = `guiaPessoaConcluido_${versaoGuia}`;
  let pessoaConcluiuGuia = false;
  try { pessoaConcluiuGuia = localStorage.getItem(chavePrimeiroGuia) === '1'; } catch (_) {}
  const trocasTitulo = new WeakMap();
  // Temporário na prévia de revisão; o build --final não ativa esta opção.
  const permitirAnotacoes = () => document.documentElement.hasAttribute('data-guia-anotacoes');

  async function trocarTituloSuavemente(titulo, texto) {
    const anterior = trocasTitulo.get(titulo);
    anterior?.animacao?.cancel();
    const sincronizarScroll = () => {
      if(titulo.matches('.texto-detalhes')) titulo.closest('.card-atividade')?.classList.toggle('guia-detalhes-conceito', texto === 'orientações e detalhes.');
    };
    const troca = {texto};
    trocasTitulo.set(titulo,troca);
    // O nome do drive usa o fundo do próprio h2 recortado no texto.
    // Anima essa camada inteira sem transferir o preenchimento na primeira troca.
    let palavra = titulo.matches('.card-drive .dados-drive h2')
      ? titulo : titulo.querySelector('.guia-palavra-titulo');
    if (!palavra) {
      palavra = document.createElement('span');
      palavra.className = 'guia-palavra-titulo';
      palavra.textContent = titulo.textContent;
      titulo.replaceChildren(palavra);
    }
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      palavra.textContent = texto;
    window.paletaCard.atualizarTitulo(titulo);
    sincronizarScroll();
      return;
    }
    const animarPalavra = (frames, opcoes) => palavra.animate(frames,opcoes);
    troca.animacao = animarPalavra([
      {opacity:1,transform:'translateY(0)'},
      {opacity:0,transform:'translateY(-4px)'}
    ],{duration:120,easing:'ease-in',fill:'both'});
    await troca.animacao.finished.catch(() => {});
    if (trocasTitulo.get(titulo) !== troca) return;
    palavra.textContent = texto;
    window.paletaCard.atualizarTitulo(titulo);
    sincronizarScroll();
    troca.animacao.cancel();
    troca.animacao = animarPalavra([
      {opacity:0,transform:'translateY(4px)'},
      {opacity:1,transform:'translateY(0)'}
    ],{duration:180,easing:'ease-out',fill:'both'});
    await troca.animacao.finished.catch(() => {});
    if (trocasTitulo.get(titulo) === troca) troca.animacao.cancel();
  }

  function complementarDados() {
    if (!atual?.atividadeGuia || atual.encerrando || atual.chave !== chaveSala()) return;
    if (!todosDados.some(item => item.id === atual.atividadeGuia.id)) todosDados.push(atual.atividadeGuia);
  }

  function sortearCampoGuia(estado, campo) {
    const sorteio=estado.sorteiosGuia[campo];
    if (!sorteio.fila.length) {
      sorteio.fila=[...sorteio.opcoes];
      for (let i=sorteio.fila.length-1;i>0;i--) {
        const j=Math.floor(Math.random()*(i+1));
        [sorteio.fila[i],sorteio.fila[j]]=[sorteio.fila[j],sorteio.fila[i]];
      }
      if (sorteio.fila.length>1 && sorteio.fila[0]===sorteio.ultimo) {
        const j=1+Math.floor(Math.random()*(sorteio.fila.length-1));
        [sorteio.fila[0],sorteio.fila[j]]=[sorteio.fila[j],sorteio.fila[0]];
      }
    }
    return sorteio.ultimo=sorteio.fila.shift();
  }

  function criarAtividadeGuia(estado) {
    const amanha = new Date();
    amanha.setHours(12,0,0,0);
    amanha.setDate(amanha.getDate()+1);
    estado.calendarioOriginal = {mes:mesAtual,ano:anoAtual,alta:_filtroExibicao.alta};
    const professores = [...new Set(todosDados.map(item => item.professor).filter(Boolean))];
    estado.sorteiosGuia=Object.fromEntries(Object.entries({
      professor:professores.length ? professores : ['Marina Costa','Rafael Lima','Clara Alves','João Silva','Beatriz Rocha'],
      tipo:['Tarefa','Projeto','Teste','Prova','Evento'],
      area:['MATEMÁTICA','ITINERÁRIO','LINGUAGENS','HUMANAS','NATUREZA','INTEGRADO'],
      formato:['pdf','png','docx','pptx','xlsx']
    }).map(([campo,opcoes])=>[campo,{opcoes,fila:[],ultimo:null}]));
    const formato = sortearCampoGuia(estado,'formato');
    estado.atividadeGuia = {
      id:'guia-'+crypto.randomUUID(),sala_id:window._salaAtual.id,
      professor:sortearCampoGuia(estado,'professor'),
      tipo:sortearCampoGuia(estado,'tipo'),
      area:sortearCampoGuia(estado,'area'),
      prioridade:'alta',data:`${String(amanha.getDate()).padStart(2,'0')}/${String(amanha.getMonth()+1).padStart(2,'0')}/${amanha.getFullYear()}`,
      descricao_titulo:'Atividade Exemplo',
      descricao_detalhes:'Leitura das páginas 123 a 132, capítulo 12, livro 15. Sem necessidade de entrega.',
      anexo:true,arquivos:[`guia/exemplo.${formato}`]
    };
    atualizarAnexoGuia(estado,formato);
    complementarDados();
    mesAtual = amanha.getMonth(); anoAtual = amanha.getFullYear();
    _filtroExibicao.alta = true;
    renderizarCalendarioComEventos();
    atualizarCacheAtividadesProximas();
  }

  const nomesAnexosGuia={pdf:'roteiro.pdf',png:'lista.png',docx:'termos.docx',pptx:'conteudo.pptx',xlsx:'notas.xlsx'};
  function atualizarAnexoGuia(estado,formato) {
    estado.atividadeGuia.arquivos=[`guia/${nomesAnexosGuia[formato]}`];
    estado.anexoGuia=new URL(`anexos-guia/${nomesAnexosGuia[formato]}`,document.baseURI).href;
  }

  function chaveSala() {
    const sala = window._salaAtual;
    const identidade = [sala?.id, sala?.codigo, window._codigoSalaAtual]
      .find(valor => valor !== undefined && valor !== null && String(valor).trim());
    return sala && identidade !== undefined && identidade !== null && String(identidade).trim()
      ? `guiaSalaConcluido_${versaoGuia}_${String(identidade).trim()}` : null;
  }

  function concluido(chave) {
    try { return concluidasNestaPagina.has(chave) || localStorage.getItem(chave) === '1'; }
    catch (_) { return concluidasNestaPagina.has(chave); }
  }

  function visivel(el) {
    if (!el?.isConnected) return false;
    const rect = el.getBoundingClientRect();
    const css = getComputedStyle(el);
    return rect.width > 0 && rect.height > 0 && css.display !== 'none' &&
      css.visibility !== 'hidden' && Number(css.opacity) > 0.01;
  }

  // Esperas limitadas. Encerrar o guia invalida qualquer preparação pendente.
  async function esperar(teste, estado, limite = 2600) {
    const inicio = performance.now();
    do {
      if (estado && (atual !== estado || estado.chave !== chaveSala())) return null;
      const resultado = teste();
      if (resultado) return resultado;
      await pausa(60);
    } while (performance.now() - inicio < limite);
    return null;
  }

  function modalBloqueando() {
    return [...document.querySelectorAll('.modal-overlay, .overlay-visualizador')].some(el => {
      const css = getComputedStyle(el);
      return css.display !== 'none' && css.visibility !== 'hidden' && Number(css.opacity) > 0.01;
    }) || Boolean(buscar('#formu-all'));
  }

  async function agendar() {
    const chave = chaveSala();
    if (!chave || concluido(chave) || atual) return;
    const numero = ++agendamento;
    // Também cobre a animação de fechamento do código e o destino de notificações.
    await pausa(400);
    const pronto = await esperar(() => numero !== agendamento || chave !== chaveSala() ||
      (!modalBloqueando() && !_atividadeNotificacaoPendente && !_abrindoAtividadeNotificacao &&
       visivel(buscar('#conteudo-tipo'))), null, 6000);
    if (!pronto || numero !== agendamento || chave !== chaveSala() || atual || concluido(chave)) return;
    iniciar(chave);
  }

  async function trocarAba(id) {
    const botao = document.getElementById(id);
    if (!botao) return false;
    if (!botao.classList.contains('active')) {
      moverParaBtn(botao);
      atualizarNomeAba(id);
      fecharEditorCalendario();
      fecharEditorMaterial();
      await renderAbaAtiva(id);
      atualizarModoBotaoAcao(sessao ? 'admin' : 'aluno', id);
    }
    return true;
  }

  async function reabrir() {
    const chave = chaveSala();
    if (!chave || atual) return;
    const numero = ++agendamento;
    // Rever não apaga a conclusão anterior da sala.
    const pronto = await esperar(() => !buscar('#modal-manual-overlay') && !modalBloqueando(), null);
    if (!pronto || numero !== agendamento || chave !== chaveSala() || atual) return;
    iniciar(chave);
  }


  function fecharDemonstracao() {
    if (atual?.manualGuia) {
      recolherModal(atual.manualGuia, _removerModalManual);
      atual.manualGuia = null;
    }
    if (buscar('#painel-tarefas-dia:not(.oculto)')) fecharPainelDia();
    document.querySelectorAll('.card-material.material-aberto').forEach(el => el.classList.remove('material-aberto'));
    buscar('.painel-material')?.classList.remove('tem-aberto');
    _atualizarModoBotaoMaterial();
  }

  async function prepararDia(estado) {
    const aberto = buscar('#painel-tarefas-dia:not(.oculto)');
    if (aberto && estado.diaDemonstrado) return aberto;
    const calendario = buscar('#container-calendario-principal');
    if (!calendario) return null;
    // Somente dias reais do mês exibido. Prefere anexos para a demonstração seguinte.
    const dias = [...document.querySelectorAll('.grade-dias-mes li.tem-tarefa:not(.inativo)')];
    const comAnexo = dias.find(dia => todosDados.some(item => item.data === dia.dataset.dataCompleta &&
      item.anexo && item.arquivos?.length));
    const dia = dias.find(d => d.dataset.dataCompleta === estado.atividadeGuia?.data) || comAnexo || dias[0];
    estado.diaDemonstrado = dia?.dataset.dataCompleta || null;
    if (!dia) return calendario;
    const [d, m] = dia.dataset.dataCompleta.split('/').map(Number);
    abrirPainelDia(d, m - 1, dia.dataset.dataCompleta);
    acompanharAlvos(estado, [buscar('#painel-tarefas-dia')]);
    const anexo = todosDados.find(item => item.data === estado.diaDemonstrado && item.anexo && item.arquivos?.length);
    if (estado.atividadeGuia) selecionarPrioridadeDia('alta');
    else if (anexo) selecionarPrioridadeDia(anexo.prioridade);
    return atual === estado ? buscar('#painel-tarefas-dia') : null;
  }

  async function prepararMaterial(id, estado) {
    estado.driveExemploAtivo=id==='material-drive';
    if (id === 'material-plataformas') window.plataformas.abrir();
    if (estado.driveExemploAtivo && !estado.driveExemplo) {
      estado.driveExemplo={id:'guia-drive',area:sortearCampoGuia(estado,'area'),professor:sortearCampoGuia(estado,'professor'),link:''};
    }
    const card = buscar(`#${id}`) || await esperar(() => buscar(`#${id}`), estado);
    if (!card) return null;
    // Troca diretamente o card aberto, sem passar pelo estado recolhido.
    document.querySelectorAll('.card-material.material-aberto').forEach(el => {
      if (el !== card) el.classList.remove('material-aberto');
    });
    card.classList.add('material-aberto');
    buscar('.painel-material')?.classList.add('tem-aberto');
    acompanharAlvos(estado, [card]);
    const painel = card.closest('.painel-material');
    const largura = painel.getBoundingClientRect().width;
    // O painel tem a mesma caixa final em todos os materiais. Já inicia a
    // subida junto com a abertura, sem esperar a expansão terminar.
    if (estado.elevacao || (window.visualViewport?.width || innerWidth) < 3*largura+48) {
      elevarAlvo(estado, card);
    }
    _atualizarModoBotaoMaterial();
    _iniciarCardDrive();
    if (estado.drivesPainel !== painel) {
      estado.drivesPainel = painel;
      // Carrega durante o horário, antes da etapa do drive. Uma única leitura
      // também evita reconstruir a lista no meio da animação de abertura.
      estado.drivesCarregando = carregarDrives().then(() => {
        if (atual !== estado || !card.isConnected) return;
        _iniciarCardDrive();
        solicitarPosicao(estado);
      });
    }
    return card;
  }

  function notificacoesAtivas() {
    return 'Notification' in window && Notification.permission === 'granted' && _estadoNotificacoesAtual === true;
  }

  async function prepararNotificacoes(estado) {
    abrirModalManual('btn-config');
    estado.manualGuia = buscar('#modal-manual-overlay');
    const controle = estado.manualGuia?.querySelector('.manual-config-item.manual-config-item-notificacoes');
    if (controle) acompanharAlvos(estado, [controle]);
    return controle;
  }

  function textoNotificacoes() {
    if (notificacoesAtivas()) return '<p>As notificações já estão ativadas neste dispositivo.</p>';
    if ('Notification' in window && Notification.permission === 'denied') {
      return '<p>As notificações estão bloqueadas. Libere-as nas configurações do navegador para receber lembretes.</p>';
    }
    if (!('Notification' in window) || !('PushManager' in window) || !('serviceWorker' in navigator)) {
      return '<p>Este navegador não oferece suporte a notificações. Você pode concluir o guia normalmente.</p>';
    }
    return '<p>Ative as notificações para receber lembretes das atividades importantes da sua sala.</p>';
  }

  const etapas = [
    { aba: 'btn-calendario', titulo: 'Seu calendário', alvos: ['#container-calendario-principal'], botao: '#indicator',
      texto: () => '<p>Os dias coloridos têm atividades. Selecione um deles para ver os detalhes no painel do dia.</p>' },
    { aba: 'btn-calendario', titulo: 'As cores das atividades', alvos: ['#container-calendario-principal'],
      texto: () => '<div class="guia-cores-manual"></div>' },
    { aba: 'btn-calendario', titulo: 'Prioridade baixa ou alta', preparar: async estado => {
        const card = estado.cardDetalhesGuia;
        if (card?.isConnected) {
          const detalhes = card.querySelector('.card-detalhes');
          if (detalhes) { detalhes.style.height = '0px'; detalhes.scrollTop = 0; }
          card.classList.remove('aberto');
        }
        estado.cardDetalhesGuia = null;
        const painel = await prepararDia(estado);
        const exemplo = [...(painel?.querySelectorAll('.card-atividade') || [])].find(el => el.dataset.itemId === estado.atividadeGuia?.id);
        const titulo = exemplo?.querySelector('.card-titulo');
        if (titulo) {
          estado.conviteDia = {titulo,texto:trocasTitulo.get(titulo)?.texto || titulo.textContent};
          estado.conviteDia.inertes = [];
          for (let el=titulo;el;el=el.parentElement) {
            if (el.inert) { estado.conviteDia.inertes.push(el); el.inert=false; }
          }
          trocarTituloSuavemente(titulo,'clique aqui');
          exemplo.classList.add('guia-convite-dia');
        }
        return painel;
      },
      texto: () => '<p>Alterne entre baixa e alta para consultar as atividades de cada prioridade neste dia.</p>' },
    { aba: 'btn-calendario', titulo: 'Detalhes e anexos', preparar: async estado => {
        const painel = await prepararDia(estado);
        if (atual !== estado) return null;
        if (!estado.diaDemonstrado) return painel;
        const card = [...document.querySelectorAll('#lista-atividades-dia .card-atividade')].find(el => el.dataset.itemId === estado.atividadeGuia?.id) || buscar('#lista-atividades-dia .estado-com-anexo') || buscar('#lista-atividades-dia .card-atividade');
        if (card) {
          estado.cardDetalhesGuia = card;
          const detalhes = card.querySelector('.card-detalhes');
          card.classList.add('aberto');
          // Mede o conteúdo expandido, não a caixa de altura zero deixada ao voltar.
          let altura = 0;
          if (detalhes) {
            const anterior = detalhes.style.height;
            const transicao = detalhes.style.transition;
            detalhes.style.transition = 'none';
            detalhes.style.height = 'auto';
            altura = Math.min(detalhes.scrollHeight, _vhFixoEmPx(15) * 2.25);
            detalhes.style.height = anterior;
            void detalhes.offsetHeight;
            detalhes.style.transition = transicao;
          }
          acompanharAlvos(estado, [card]);
          card.style.setProperty('--detalhes-height', `${altura}px`);
          if (detalhes) detalhes.style.height = `${altura}px`;
        }
        return card || painel;
      }, texto: () => '<p>Clique no título para abrir ou fechar. Se houver anexos, abra-os pelo próprio card.</p>' },
    { aba: 'bnt-proximo', titulo: 'Atividades próximas', alvos: ['#painel-atividades-proximas'], botao: '#indicator',
      texto: () => '<p>A lista reúne atividades a partir de hoje, com as datas mais próximas primeiro.</p>' },
    { aba: 'btn-material', titulo: 'Carga horária', preparar: estado => prepararMaterial('material-horario', estado),
      texto: () => '<p>Confira a sequência de aulas de cada dia útil, com a aula e o professor correspondente.</p>' },
    { aba: 'btn-material', titulo: 'Drives e pastas', preparar: estado => prepararMaterial('material-drive', estado),
      texto: () => '<p>Já agora temos os drives acadêmicos disponibilizados pelos professores, ficando separados por área ou disciplina.</p>' },
    { aba: 'btn-material', titulo: 'Plataformas de acesso', preparar: estado => prepararMaterial('material-plataformas', estado),
      texto: () => '<p>aqui ficam os acessos da sala. quem administra pode usar o lápis para adicionar, editar ou apagar plataformas.</p><p>ao selecionar uma plataforma, uma confirmação aparece antes de abrir o site.</p>' },
    { aba: 'btn-config', titulo: 'Escolha o que aparece', alvos: ['.tema-container-exibicao'], botao: '#indicator',
      texto: () => '<p>Escolha quais prioridades aparecem no calendário e em Atividades próximas. Você pode manter uma ou as duas ativas.</p>' },
    { aba: 'btn-config', titulo: 'Do seu jeito', alvos: ['.tema-container-aparencia'],
      texto: () => '<p>Os controles superiores mudam o estilo visual da interface.</p><p>Na paleta, escolha a cor principal do Quadro Digital. Suas preferências são mantidas durante o seu uso. Tente alterar agora!</p>' },
    { aba: 'btn-config', titulo: 'Receba lembretes', preparar: prepararNotificacoes, manualNotificacoes: true,
      texto: () => '<p>Ative as notificações para receber lembretes das atividades importantes da sua sala.</p>' },
    { titulo: 'Tudo pronto!', final: true, texto: estado => '<p>Tudo pronto! Agora você já pode usar o Quadro Digital.</p>' + (estado.aviso ? `<p class="guia-aviso">${estado.aviso}</p>` : '') }
  ];

  // Destaque por recorte: o conteúdo visto é sempre o nó original do site.
  // Não há clone, screenshot, portal, dialog ou remontagem do elemento em foco.
  function restaurarDestaques(estado) {
    estado.molduras.forEach(el => el.remove());
    estado.molduras = [];
  }

  function contornoArredondado(el, r) {
    const css = getComputedStyle(el);
    const sx = r.width / (el.offsetWidth || r.width), sy = r.height / (el.offsetHeight || r.height);
    const raio = prop => {
      const valores = css[prop].split(' ');
      const px = (valor, base) => valor.endsWith('%') ? parseFloat(valor) / 100 * base : parseFloat(valor) || 0;
      return [Math.min(r.width / 2, px(valores[0], el.offsetWidth) * sx),
        Math.min(r.height / 2, px(valores[1] || valores[0], el.offsetHeight) * sy)];
    };
    const [tl, tr, br, bl] = ['borderTopLeftRadius','borderTopRightRadius','borderBottomRightRadius','borderBottomLeftRadius'].map(raio);
    const {left:x, top:y, right:b, bottom:d} = r;
    const arco = (raios, dx, dy) => raios[0] && raios[1] ? `A${raios[0]} ${raios[1]} 0 0 1 ${dx} ${dy}` : `L${dx} ${dy}`;
    return { caminho: `M${x+tl[0]} ${y}H${b-tr[0]}${arco(tr,b,y+tr[1])}V${d-br[1]}${arco(br,b-br[0],d)}H${x+bl[0]}${arco(bl,x,d-bl[1])}V${y+tl[1]}${arco(tl,x+tl[0],y)}Z`,
      raio: `${tl[0]}px ${tr[0]}px ${br[0]}px ${bl[0]}px / ${tl[1]}px ${tr[1]}px ${br[1]}px ${bl[1]}px` };
  }

  // A elevação usa uma animação aditiva: não altera os estilos originais.
  function margemSuperiorGuia() {
    const escala = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--escala-altura-interface')) || 1;
    return (window.visualViewport?.offsetTop || 0) + 35.5*(.8+.2*escala);
  }

  function restaurarCamadas(estado) {
    estado.camadas?.forEach(animacao => animacao.cancel());
    estado.camadas = [];
    estado.recortesTopo?.forEach(recorte => recorte.animacao?.cancel());
    estado.recortesTopo = new Map();
  }

  function destacarCamadas(estado) {
    restaurarCamadas(estado);
    const elementos = new Set();
    // Eleva também os contextos ancestrais, sem remontar ou duplicar o item.
    estado.fontes.forEach(fonte => {
      for (let el=fonte; el && el!==document.body; el=el.parentElement) {
        const css=getComputedStyle(el);
        // O símbolo está em outro SVG, acima da bola. Subir o conjunto preserva essa ordem.
        if (el.id === 'indicator') continue;
        if (css.position!=='static' || css.transform!=='none' || css.isolation==='isolate') elementos.add(el);
      }
    });
    const barra = estado.fontes.find(el => el.id === 'indicator')?.closest('.navbar-wrapper');
    elementos.forEach(el => {
      const zIndex = el === barra ? '2147483647' : '2147483645';
      estado.camadas.push(el.animate([{zIndex}, {zIndex}], {duration:1, fill:'both'}));
    });
    barra?.querySelectorAll('.bar, #na-barra').forEach(camada => {
      const efeito = {filter:'blur(5px) brightness(.78)'};
      estado.camadas.push(camada.animate([efeito, efeito], {duration:1, fill:'both'}));
    });
  }

  async function restaurarElevacao(estado, suave = true) {
    const elevacao = estado.elevacao;
    if (!elevacao) return;
    estado.elevacao = null;
    const progresso = elevacao.animacao.effect.getComputedTiming().progress || 0;
    const deslocamento = elevacao.inicio + (elevacao.destino-elevacao.inicio)*progresso;
    elevacao.animacao.cancel();
    estado.fontes = estado.fontesCompletas || estado.fontes;
    if (!suave || !elevacao.elemento.isConnected || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const volta = elevacao.elemento.animate([
      {translate:'0 ' + deslocamento + 'px'}, {translate:'0 0px'}
    ], {duration:220,easing:'cubic-bezier(.4,0,.2,1)',composite:'add'});
    await volta.finished.catch(() => {});
    volta.cancel();
  }

  function elevarAlvo(estado, principal) {
    const anterior = estado.elevacao;
    if (anterior?.animacao.playState === 'running') return;
    const elemento = anterior?.elemento || principal.closest(
      '.painel-lateral-dia, .container-painel, .painel-material, .container-configurar, .painel-atividades-proximas'
    ) || principal;
    const pai = elemento.parentElement;
    const escalaPai = pai?.offsetHeight ? pai.getBoundingClientRect().height/pai.offsetHeight : 1;
    const fator = escalaPai > 0 ? escalaPai : 1;
    const atualY = anterior?.destino || 0;
    const baseSuperior = elemento.getBoundingClientRect().top-atualY*fator;
    const topoTela = margemSuperiorGuia();
    const subidaMaxima = Math.max(0,baseSuperior-topoTela);
    // Quando necessário, sobe até a margem superior; nunca para no meio.
    const destino = -subidaMaxima/fator;
    if (anterior && Math.abs(destino-atualY)<.5) return;
    anterior?.animacao.cancel();
    const animacao = elemento.animate([
      {translate:'0 ' + atualY + 'px'}, {translate:'0 ' + destino + 'px'}
    ], {duration:matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 220,
      easing:'cubic-bezier(.4,0,.2,1)',fill:'both',composite:'add'});
    estado.elevacao = {elemento,animacao,inicio:atualY,destino};
    if (!anterior) estado.fontesCompletas = [...estado.fontes];
    // Nesta situação, o foco permanece no conteúdo; a navegação fica sob o fundo.
    estado.fontes = [principal];
    solicitarPosicao(estado);
  }

  function faixaDia(estado) {
    if (estado.indice !== 2) return null;
    const painel = estado.fontes.find(el => el?.matches('.painel-lateral-dia'));
    const lista = painel?.querySelector('#lista-atividades-dia');
    if (!lista || !visivel(painel)) return null;
    const r = painel.getBoundingClientRect(), l = lista.getBoundingClientRect();
    const meio = Math.max(r.top, Math.min(r.bottom, (l.top + Math.min(l.bottom,r.bottom))/2));
    return {painel,r,meio};
  }

  function areaProtegida(estado, el) {
    const faixa = faixaDia(estado), r = el.getBoundingClientRect();
    return faixa?.painel === el ? {left:r.left,right:r.right,top:r.top,bottom:faixa.meio,width:r.width} : r;
  }

  function posicionar(estado) {
    if (atual !== estado || estado.preparando || estado.reajustandoElevacao) return;
    const vv = window.visualViewport;
    const w = vv?.width || innerWidth, h = vv?.height || innerHeight;
    const ox = vv?.offsetLeft || 0, oy = vv?.offsetTop || 0;
    const margem = 10, margemVertical = margemSuperiorGuia()-oy, gap = 14, cartao = estado.cartao;
    const areaAtual = [w,h,ox,oy].join(':');
    if (estado.elevacao && estado.areaElevacao !== areaAtual) {
      estado.reajustandoElevacao = true;
      cartao.style.visibility = 'hidden';
      restaurarElevacao(estado).then(() => {
        estado.reajustandoElevacao = false;
        if (atual === estado) { estado.cartaoPendente = true; solicitarPosicao(estado); }
      });
      return;
    }
    estado.areaElevacao = areaAtual;
    const escala = parseFloat(getComputedStyle(cartao).scale) || 1;
    const texto = cartao.querySelector('.guia-texto');
    texto.classList.remove('guia-rolagem-curta');
    cartao.classList.remove('guia-compacto','guia-minimo','guia-espaco-curto');
    const escalaSite = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--escala-altura-interface')) || 1;
    // A largura visível acompanha os painéis de 350px, sem alterar fonte ou escala do modal.
    cartao.style.width = Math.min(350*escalaSite,w-2*margem)/escala + 'px';
    // Apenas o limite físico da janela pode exigir rolagem, nunca o espaço do alvo.
    cartao.style.maxHeight = (h-2*margemVertical)/escala + 'px';
    // Mede o layout final, sem incluir a escala da animação de surgimento.
    const largura = cartao.offsetWidth*escala, altura = cartao.offsetHeight*escala;
    const fontes = estado.fontes.filter(visivel);
    const retangulos = fontes.map(el => areaProtegida(estado,el));
    const alvo = retangulos[0];
    const limites = {left:ox+margem,top:oy+margemVertical,right:ox+w-margem,bottom:oy+h-margemVertical};
    const abrirEspacoAbaixo = () => {
      const elemento = estado.elevacao?.elemento || fontes[0].closest(
        '.painel-lateral-dia, .container-painel, .painel-material, .container-configurar, .painel-atividades-proximas'
      ) || fontes[0];
      // Espaço real após subir o painel até a margem, sem cortar sua parte superior.
      const trechoAteAlvo = alvo.bottom-elemento.getBoundingClientRect().top;
      const disponivel = Math.max(0,limites.bottom-margemSuperiorGuia()-trechoAteAlvo-gap);
      cartao.classList.toggle('guia-espaco-curto',disponivel < 210*escala);
      cartao.style.maxHeight = Math.min(altura,disponivel)/escala+'px';
      const alturaFinal = cartao.offsetHeight*escala;
      const y = limites.bottom-alturaFinal;
      elevarAlvo(estado,fontes[0]);
      return y;
    };
    let cx, cy;
    const faixa = faixaDia(estado);
    if (faixa) {
      // A explicação pode ocupar a metade suavizada, sem deslocar o painel.
      const topo = Math.max(limites.top,faixa.meio+gap);
      const disponivel = Math.max(0,limites.bottom-topo);
      cartao.classList.toggle('guia-espaco-curto',disponivel < 210*escala);
      cartao.style.maxHeight = disponivel/escala+'px';
      cx = Math.max(limites.left,Math.min(limites.right-largura,faixa.r.left+(faixa.r.width-largura)/2));
      cy = Math.max(topo,limites.bottom-cartao.offsetHeight*escala);
    } else if (estado.elevacao) {
      cy = abrirEspacoAbaixo();
      cx = limites.left+(w-2*margem-largura)/2;
    } else {
      const xs = [limites.left,limites.right], ys = [limites.top,limites.bottom];
      const limitar = (n,min,max) => Math.max(min,Math.min(max,n));
      retangulos.forEach(r => {
        xs.push(limitar(r.left-gap,limites.left,limites.right),limitar(r.right+gap,limites.left,limites.right));
        ys.push(limitar(r.top-gap,limites.top,limites.bottom),limitar(r.bottom+gap,limites.top,limites.bottom));
      });
      const espacos = [];
      for (const left of xs) for (const right of xs) for (const top of ys) for (const bottom of ys) {
        if (right-left < largura-.05 || bottom-top < altura-.05) continue;
        if (retangulos.some(r => left<r.right+gap && right>r.left-gap && top<r.bottom+gap && bottom>r.top-gap)) continue;
        const lado = !alvo ? 'centro' : left>=alvo.right ? 'direita' : right<=alvo.left ? 'esquerda' : top>=alvo.bottom ? 'baixo' : 'cima';
        espacos.push({left,right,top,bottom,lado});
      }
      espacos.sort((a,b) => Number(b.lado===estado.ladoCartao)-Number(a.lado===estado.ladoCartao));
      const e = espacos[0];
      if (!e && alvo) {
        cy = abrirEspacoAbaixo();
        cx = limites.left+(w-2*margem-largura)/2;
      } else {
        const area = e || limites;
        cx = alvo ? limitar(alvo.left+(alvo.width-largura)/2,area.left,area.right-largura) : area.left+(area.right-area.left-largura)/2;
        cy = alvo ? limitar(alvo.top,area.top,area.bottom-altura) : area.top+(area.bottom-area.top-altura)/2;
        if(e?.lado==='direita') cx=e.left;
        if(e?.lado==='esquerda') cx=e.right-largura;
        if(e?.lado==='baixo') cy=e.top;
        if(e?.lado==='cima') cy=e.bottom-altura;
        const antiga = estado.posicaoCartao;
        if(antiga?.alvo===fontes[0] && antiga.lado===e?.lado && antiga.x>=area.left && antiga.x+largura<=area.right && antiga.y>=area.top && antiga.y+altura<=area.bottom) {
          cx=antiga.x; cy=antiga.y;
        }
        estado.ladoCartao=e?.lado;
      }
    }
    estado.posicaoCartao={x:cx,y:cy,alvo:fontes[0],lado:estado.ladoCartao};
    // Mantém ao menos uma linha inteira legível dentro da área rolável curta.
    texto.classList.toggle('guia-rolagem-curta',texto.clientHeight < 70 && texto.scrollHeight > texto.clientHeight);
    // A explicação aparece quando o item já liberou sua área de leitura.
    Object.assign(cartao.style,{left:cx+'px',top:cy+'px',visibility:estado.elevacao?.animacao.playState==='running' ? 'hidden' : 'visible'});
    estado.cartaoPendente = Boolean(estado.elevacao?.animacao.playState==='running');
    if (!estado.cartaoPendente && estado.animarEntrada) {
      estado.animarEntrada = false;
      animarModalGuia(estado, true);
    }
    if (estado.focarCartao && !estado.cartaoPendente) {
      estado.focarCartao=false;
      cartao.querySelector('.guia-titulo').focus({preventScroll:true});
    }
  }

  function animarModalGuia(estado, entrar) {
    const c = estado.cartao;
    estado.animacoesSetas?.forEach(a=>a.cancel());
    estado.animacoesSetas=[...c.querySelectorAll('.guia-navegacao svg')].map(svg=>svg.animate(
      entrar ? [{opacity:0,translate:'0 2px'},{opacity:1,translate:'0 0'}] : [{opacity:1,translate:'0 0'},{opacity:0,translate:'0 -2px'}],
      {duration:matchMedia('(prefers-reduced-motion: reduce)').matches?0:140,easing:'ease-in-out',fill:'both'}
    ));
    if (!entrar) estado.animacaoVisto?.cancel();
    c.classList.toggle('oculto', !entrar);
    const movimento = aguardarMovimentoModal(c);
    estado.movimentoModal = movimento;
    if (entrar && etapas[estado.indice]?.final) {
      movimento.then(() => {
        if (atual !== estado || estado.encerrando || estado.preparando || estado.movimentoModal !== movimento) return;
        estado.animacaoVisto?.cancel();
        const reduzir = matchMedia('(prefers-reduced-motion: reduce)').matches;
        estado.animacaoVisto = c.querySelector('.guia-proximo path').animate([
          {d:'path("M9 18 L15 12 L9 6")'}, {d:'path("M5 12 L10 17 L20 6")'}
        ], {duration:reduzir ? 0 : 450,delay:reduzir ? 0 : 200,easing:'cubic-bezier(.4,0,.2,1)',fill:'both'});
      }).catch(() => {});
    }
    return movimento;
  }

  function atualizarRecorte(estado) {
    const faixa = faixaDia(estado);
    if (faixa) {
      if (!estado.blurDia) {
        estado.blurDia = document.createElement('div');
        estado.blurDia.className = 'guia-dia-gradiente';
        estado.blurDia.setAttribute('aria-hidden','true');
        estado.dialogo.insertBefore(estado.blurDia,estado.cartao);
      }
      const {r,meio,painel} = faixa;
      Object.assign(estado.blurDia.style,{display:'block',left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px',borderRadius:contornoArredondado(painel,r).raio});
      estado.blurDia.style.setProperty('--inicio-blur',Math.max(0,meio-r.top-24)+'px');
      estado.blurDia.style.setProperty('--fim-blur',Math.min(r.height,meio-r.top+64)+'px');
    } else if (estado.blurDia) estado.blurDia.style.display = 'none';
    const fontes = estado.fontes.filter(visivel);
    const formas = fontes.map(el => {
      const r = el.getBoundingClientRect();
      const navbar = el.id === 'indicator';
      return { r, navbar, contorno: contornoArredondado(el, r) };
    });
    // Os painéis originais são translúcidos: z-index sozinho não esconde o
    // cabeçalho atrás deles. Recorta apenas o trecho coberto, sem mudar o alvo.
    estado.recortesTopo ||= new Map();
    for (const titulo of document.querySelectorAll('.topo-geral, #botao-acao-topo')) {
      const recorte = estado.recortesTopo.get(titulo) || {};
      estado.recortesTopo.set(titulo, recorte);
      const t = titulo.getBoundingClientRect();
      const sx = t.width / (titulo.offsetWidth || t.width);
      const sy = t.height / (titulo.offsetHeight || t.height);
      let caminhoTitulo = 'M-10000 -10000H10000V10000H-10000Z';
      let coberto = titulo.matches('#botao-acao-topo') && [4,5,6,7].includes(estado.indice);
      const margemTopo = titulo.matches('#botao-acao-topo') ? 24 : 0;
      formas.forEach(({r}) => {
        if (r.left < t.right+margemTopo && r.right > t.left-margemTopo && r.top < t.bottom+margemTopo && r.bottom > t.top-margemTopo) {
          const x = (r.left-t.left-6)/sx, y = (r.top-t.top-6)/sy;
          const right = (r.right-t.left+6)/sx, bottom = (r.bottom-t.top+6)/sy;
          caminhoTitulo += `M${x} ${y}H${right}V${bottom}H${x}Z`;
          coberto = true;
        }
      });
      if (!coberto) {
        recorte.animacao?.cancel();
        recorte.animacao = null;
        recorte.caminho = null;
      } else if (recorte.caminho !== caminhoTitulo) {
        const frames = titulo.matches('#botao-acao-topo')
          ? [{opacity:0},{opacity:0}]
          : [{clipPath:`path(evenodd, "${caminhoTitulo}")`},{clipPath:`path(evenodd, "${caminhoTitulo}")`}];
        if (recorte.animacao) recorte.animacao.effect.setKeyframes(frames);
        else recorte.animacao = titulo.animate(frames,{duration:1,fill:'both'});
        recorte.caminho = caminhoTitulo;
      }
    }
    let caminho = `M0 0H${innerWidth}V${innerHeight}H0Z`;
    formas.forEach(({contorno,navbar}) => { if(!navbar) caminho += contorno.caminho; });
    if (estado.ultimoRecorte === caminho) return false;
    estado.ultimoRecorte = caminho;
    formas.forEach(({r, contorno, navbar}, i) => {
      let moldura = estado.molduras[i];
      if (!moldura) {
        moldura = document.createElement('div');
        moldura.className = 'guia-destaque';
        moldura.setAttribute('aria-hidden','true');
        estado.dialogo.insertBefore(moldura,estado.cartao);
        estado.molduras.push(moldura);
      }
      Object.assign(moldura.style,{left:`${r.left}px`,top:`${r.top}px`,width:`${r.width}px`,height:`${r.height}px`,borderRadius:contorno.raio});
      moldura.style.display=navbar ? 'none' : '';
    });
    while (estado.molduras.length > formas.length) estado.molduras.pop().remove();
    // Caminho vetorial direto: dispensa criar/decodificar uma imagem SVG por quadro.
    estado.fundo.style.clipPath = `path(evenodd, "${caminho}")`;
    return true;
  }

  function acompanharAlvos(estado, fontes) {
    if (atual !== estado) return;
    estado.fontes = fontes.filter(Boolean);
    destacarCamadas(estado);
    estado.ultimoRecorte = null;
    atualizarRecorte(estado);
    solicitarPosicao(estado);
  }

  function atualizarDestaques(estado) {
    atualizarRecorte(estado);
    estado.cartaoPendente = true;
    solicitarPosicao(estado);
  }

  function solicitarPosicao(estado, duracao = 1800) {
    if (atual !== estado || estado.encerrando) return;
    estado.acompanharAte = Math.max(estado.acompanharAte || 0, performance.now() + duracao);
    if (estado.frame) return;
    // ResizeObserver não acompanha transformações; segue a geometria real
    // durante a transição e para sozinho quando a janela de movimento termina.
    const acompanhar = () => {
      estado.frame = 0;
      if (atual !== estado) return;
      if (estado.chave !== chaveSala()) { encerrar(false, false); return; }
      atualizarRecorte(estado);
      // O blur acompanha cada quadro. A explicação só é posicionada quando
      // a geometria para, sem perseguir os tamanhos intermediários da animação.
      const geometria = [innerWidth,innerHeight,window.visualViewport?.width,
        window.visualViewport?.height,window.visualViewport?.offsetLeft,window.visualViewport?.offsetTop,
        ...estado.fontes.filter(visivel).flatMap(el => {
          const r = el.getBoundingClientRect();
          return [r.x,r.y,r.width,r.height].map(n => Math.round(n*2)/2);
        })].join(':');
      const agora = performance.now();
      if (geometria !== estado.geometriaCartao) {
        estado.geometriaCartao = geometria;
        estado.geometriaMudouEm = agora;
        estado.cartaoPendente = true;
      }
      // Conteúdo assíncrono pode crescer depois da primeira medição. Nunca
      // deixa uma explicação visível sobre o alvo durante esse crescimento.
      const r = estado.cartao.getBoundingClientRect();
      const colisao = estado.fontes.filter(visivel).some(el => {
        const t = areaProtegida(estado,el);
        return r.left < t.right+10 && r.right > t.left-10 && r.top < t.bottom+10 && r.bottom > t.top-10;
      });
      if (colisao) {
        estado.cartao.style.visibility = 'hidden';
        estado.cartaoPendente = true;
      }
      if (!estado.preparando && estado.cartaoPendente && agora-estado.geometriaMudouEm >= 32) posicionar(estado);
      if (performance.now() < estado.acompanharAte || (!estado.preparando && estado.cartaoPendente)) estado.frame = requestAnimationFrame(acompanhar);
    };
    estado.frame = requestAnimationFrame(acompanhar);
  }

  function pararCores(estado) {
    clearTimeout(estado.timerCores);
    if (estado.bolaCalendarioGuia) {
      const {el,classes,indice}=estado.bolaCalendarioGuia;
      el.className=classes;
      if (indice===undefined) delete el.dataset.indiceCor;
      else el.dataset.indiceCor=indice;
      estado.bolaCalendarioGuia=null;
    }
    estado.cicloCores = null;
    estado.animacoesCores?.forEach(a => a.cancel());
    estado.animacoesCores = [];
  }

  function iniciarCores(estado) {
    const host = estado.cartao.querySelector('.guia-cores-manual');
    if (!host) return;
    const template = document.createElement('template');
    template.innerHTML = _htmlConteudoManual('btn-calendario');
    host.append(template.content.querySelector('.painel-manual-calendario'));
    _popularContadoresManuais(host);
    const itens = [...host.querySelectorAll('.manual-atividade')];
    let indice = 0;
    let quantidade = 0;
    let bolaNaEsquerda = false;
    const dia=[...document.querySelectorAll('.grade-dias-mes li:not(.inativo)')]
      .find(el=>el.dataset.dataCompleta===estado.atividadeGuia?.data);
    if (dia) {
      estado.bolaCalendarioGuia={el:dia,classes:dia.className,indice:dia.dataset.indiceCor};
      dia.classList.remove('dia-com-multiplos-tipos');
    }
    const reduzir = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const ciclo = {};
    estado.cicloCores = ciclo;
    const exibir = () => {
      itens.forEach((item,i) => {
        item.hidden = i !== indice;
        item.style.flexDirection = bolaNaEsquerda ? 'row-reverse' : 'row';
        item.querySelector('.n-quantidade-manual').textContent=String(quantidade);
      });
      if (dia) {
        const tipos=itens.map(item=>item.id.replace('manual-',''));
        dia.classList.remove(...tipos.map(tipo=>'dia-'+tipo));
        dia.classList.add('dia-'+tipos[indice%tipos.length]);
      }
    };
    const agendar = () => { estado.timerCores = setTimeout(trocar,1200); };
    const animar = async (el,frames) => {
      const a = el.animate(frames,{duration:reduzir ? 0 : 360,easing:'cubic-bezier(.4,0,.2,1)',fill:'both'});
      estado.animacoesCores.push(a);
      await a.finished.catch(() => {});
    };
    const trocar = async () => {
      if (estado.cicloCores !== ciclo) return;
      const item = itens[indice], bola = item.querySelector('.quantidade-atividade');
      const nome = item.querySelector('.t-nome-tipo-manual');
      const percurso = Math.max(0,item.getBoundingClientRect().width /
        (estado.cartao.getBoundingClientRect().width / estado.cartao.offsetWidth) -
        bola.offsetWidth-2*parseFloat(getComputedStyle(item).paddingLeft));
      const numero = bola.querySelector('.n-quantidade-manual');
      const sombraAnterior = getComputedStyle(bola).boxShadow;
      const fundoAnterior = getComputedStyle(item).boxShadow;
      await Promise.all([
        // translate independente não é encurtado pela escala .925 do hover.
        animar(bola,[{translate:'0px'},{translate:`${bolaNaEsquerda ? percurso : -percurso}px`}]),
        animar(numero,[{opacity:1,transform:'translateY(0)'},{opacity:0,transform:'translateY(-7px)'}]),
        animar(nome,[{opacity:1,transform:'translateX(0)'},{opacity:0,transform:'translateX(-12px)'}])
      ]);
      if (estado.cicloCores !== ciclo) return;
      estado.animacoesCores.forEach(a => a.cancel()); estado.animacoesCores = [];
      indice = (indice+1)%itens.length;
      quantidade = (quantidade+1)%10;
      bolaNaEsquerda = !bolaNaEsquerda;
      exibir();
      const proximo = itens[indice];
      const novaBola = proximo.querySelector('.quantidade-atividade');
      await Promise.all([
        animar(novaBola,[{boxShadow:sombraAnterior},{boxShadow:getComputedStyle(novaBola).boxShadow}]),
        animar(proximo,[{boxShadow:fundoAnterior},{boxShadow:getComputedStyle(proximo).boxShadow}]),
        animar(novaBola.querySelector('.n-quantidade-manual'),[{opacity:0,transform:'translateY(7px)'},{opacity:1,transform:'translateY(0)'}]),
        animar(proximo.querySelector('.t-nome-tipo-manual'),[{opacity:0,transform:'translateX(12px)'},{opacity:1,transform:'translateX(0)'}])
      ]);
      if (estado.cicloCores !== ciclo) return;
      estado.animacoesCores.forEach(a => a.cancel()); estado.animacoesCores = [];
      agendar();
    };
    exibir(); agendar();
  }

  function pararRotulos(estado) {
    clearTimeout(estado.timerRotulos);
    clearTimeout(estado.timerAguardarRotulos);
    estado.cardRotulos?.classList.remove('guia-cores-sincronizadas','guia-detalhes-conceito');
    estado.cardRotulos=null;
    estado.rotulosGuia?.forEach(({el,original}) => trocarTituloSuavemente(el,original));
    estado.rotulosGuia=null;
  }

  function iniciarRotulos(estado) {
    if (etapas[estado.indice]?.titulo==='Drives e pastas') {
      iniciarRotulosDrive(estado);
      return;
    }
    if (![2,3,4].includes(estado.indice)) return;
    const proximas=estado.indice===4;
    const card=proximas
      ? [...document.querySelectorAll('#painel-atividades-proximas .card-atividade')].find(el=>el.dataset.itemId===estado.atividadeGuia?.id)
      : estado.indice===2 ? estado.conviteDia?.titulo.closest('.card-atividade') : estado.cardDetalhesGuia;
    if (!card) {
      if (proximas) estado.timerAguardarRotulos=setTimeout(() => {
        if (atual===estado && !estado.preparando && !estado.encerrando) iniciarRotulos(estado);
      },100);
      return;
    }
    estado.cardRotulos=card;
    card.classList.add('guia-cores-sincronizadas');
    estado.rotulosGuia=[['.card-materia','CONHECIMENTO'],['.tag-tipo',proximas ? 'Data' : 'Tipo'],['.card-titulo','título'],['.card-prof','Aplicador'],['.nome-arquivo-anexo','arquivo'],['.texto-detalhes','orientações e detalhes.']]
      .filter(([seletor]) => estado.indice !== 2 || seletor !== '.card-titulo')
      .filter(([seletor]) => estado.indice === 3 || seletor !== '.texto-detalhes')
      .map(([seletor,rotulo]) => {
        const el=card.querySelector(seletor);
        if (!el) return null;
        const original=trocasTitulo.get(el)?.texto || el.textContent;
        const texto=original;
        return {el,seletor,rotulo,texto,original};
      }).filter(Boolean);
    let mostrarRotulo=false;
    const oscilar = () => {
      if (atual!==estado || estado.preparando || estado.encerrando || estado.cardRotulos!==card) return;
      if (!card.isConnected) {
        pararRotulos(estado);
        if (atual===estado && !estado.preparando && !estado.encerrando) iniciarRotulos(estado);
        return;
      }
      mostrarRotulo=!mostrarRotulo;
      estado.rotulosGuia?.forEach(({el,rotulo,texto}) => trocarTituloSuavemente(el,mostrarRotulo ? rotulo : texto));
      if (mostrarRotulo) {
        // Cores e texto começam no mesmo quadro e terminam em 300ms.
          if (!estado.rotulosGuia || !card.isConnected) return;
          const item=estado.atividadeGuia;
          const tipoAnterior=normalizarTexto(item.tipo), areaAnterior=normalizarTexto(item.area);
          for (const campo of ['tipo','area','professor']) item[campo]=sortearCampoGuia(estado,campo);
          card.classList.remove(tipoAnterior,areaAnterior);
          card.classList.add(normalizarTexto(item.tipo),normalizarTexto(item.area));
          window.areaAtividade.rotular(card,item);
          const tag=card.querySelector('.tag-tipo');
          tag?.classList.remove(tipoAnterior);
          tag?.classList.add(normalizarTexto(item.tipo));
          const formato=sortearCampoGuia(estado,'formato');
          atualizarAnexoGuia(estado,formato);
          const arquivo=card.querySelector('.card-arquivo-anexo');
          if (arquivo) {
            arquivo.dataset.path=item.arquivos[0];
            trocarTituloSuavemente(arquivo.querySelector('.icone-arquivo-anexo'),formato.toUpperCase());
          }
          const valores={'.card-materia':item.area,'.tag-tipo':proximas ? item.data.substring(0,5) : item.tipo,'.card-prof':'Prof. '+item.professor,'.nome-arquivo-anexo':nomesAnexosGuia[formato]};
          estado.rotulosGuia.forEach(rotulo => {
            if (valores[rotulo.seletor]) rotulo.original=rotulo.texto=valores[rotulo.seletor];
          });
          atualizarCacheAtividadesProximas();
      }
      estado.timerRotulos=setTimeout(oscilar,mostrarRotulo ? 1200 : 1800);
    };
    estado.timerRotulos=setTimeout(oscilar,1800);
  }

  function iniciarRotulosDrive(estado) {
    const card=buscar('#lista-drives .card-drive');
    if (!card) {
      estado.timerAguardarRotulos=setTimeout(()=>{
        if(atual===estado && !estado.preparando && estado.driveExemploAtivo) iniciarRotulosDrive(estado);
      },100);
      return;
    }
    estado.cardRotulos=card;
    card.classList.add('guia-cores-sincronizadas');
    estado.rotulosGuia=[['.area-drive h2','CONHECIMENTO'],['.dados-drive h2','Aplicador']].map(([seletor,rotulo])=>{
      const el=card.querySelector(seletor);
      return {el,rotulo,original:el.textContent,texto:el.textContent,seletor};
    });
    let conceito=false;
    const oscilar=()=>{
      if(atual!==estado || estado.preparando || estado.encerrando) return;
      if(!card.isConnected) {pararRotulos(estado);iniciarRotulosDrive(estado);return;}
      conceito=!conceito;
      estado.rotulosGuia.forEach(({el,rotulo,texto})=>trocarTituloSuavemente(el,conceito?rotulo:texto));
      if(conceito) {
        const d=estado.driveExemplo;
        card.classList.remove('drive-'+normalizarTexto(d.area));
        d.area=sortearCampoGuia(estado,'area');
        d.professor=sortearCampoGuia(estado,'professor');
        card.classList.add('drive-'+normalizarTexto(d.area));
        window.paletaCard.aplicarBanner(card.querySelector('.area-drive'), normalizarTexto(d.area) === 'integrado' ? window.paletaCard.integrado : []);
        estado.rotulosGuia.forEach(r=>{r.original=r.texto=r.seletor==='.area-drive h2'?d.area:'Prof. '+d.professor;});
      }
      estado.timerRotulos=setTimeout(oscilar,conceito?1200:1800);
    };
    estado.timerRotulos=setTimeout(oscilar,1800);
  }

  function atualizarCartao(estado, etapa) {
    pararCores(estado);
    estado.animacaoVisto?.cancel();
    estado.chaveMedida = null;
    const barra = estado.cartao.querySelector('.guia-barra');
    barra.setAttribute('aria-valuemax', etapas.length);
    barra.setAttribute('aria-valuenow', estado.indice + 1);
    barra.setAttribute('aria-valuetext', `Etapa ${estado.indice + 1} de ${etapas.length}`);
    estado.cartao.querySelector('.guia-barra-preenchimento').style.width = `${(estado.indice+1)/etapas.length*100}%`;
    estado.cartao.querySelector('.guia-titulo').textContent = etapa.titulo;
    estado.cartao.querySelector('.guia-texto').innerHTML = `<h3 class="guia-titulo-inline">${etapa.titulo}</h3>` + etapa.texto(estado);
    const voltar = estado.cartao.querySelector('.guia-voltar');
    const primeira = estado.historico.length === 0;
    estado.cartao.classList.toggle('guia-primeira', primeira);
    estado.cartao.classList.toggle('guia-ultima', Boolean(etapa.final));
    voltar.disabled = primeira;
    voltar.setAttribute('aria-hidden', String(primeira));
    const proximo = estado.cartao.querySelector('.guia-proximo');
    proximo.setAttribute('aria-label', etapa.final ? 'Começar a usar o site' : 'Próxima etapa');
    proximo.hidden = Boolean(estado.indice === 2 && estado.conviteDia || etapa.notificacoes && !notificacoesAtivas());
    estado.cartao.querySelector('.guia-acoes').hidden = !etapa.notificacoes || notificacoesAtivas();
    const ativar = estado.cartao.querySelector('.guia-ativar');
    ativar.textContent = 'ativar notificações';
    ativar.disabled = false;
    estado.cartao.querySelector('.guia-texto').scrollTop = 0;
    iniciarCores(estado);
    iniciarRotulos(estado);
  }

  function restaurarConviteDia(estado) {
    if (!estado.conviteDia) return;
    const {titulo,texto} = estado.conviteDia;
    estado.conviteDia.inertes.forEach(el => { el.inert=true; });
    trocarTituloSuavemente(titulo,texto);
    titulo.closest('.card-atividade')?.classList.remove('guia-convite-dia');
    estado.conviteDia = null;
  }

  function restaurarCliqueCalendario(estado) {
    estado.inertesAparencia?.forEach(([el,valor])=>{el.inert=valor;});
    estado.inertesAparencia=null;
    estado.painelInterativo=null;
    estado.inertesCalendario?.forEach(el=>{el.inert=true;});
    estado.inertesCalendario=null;
  }

  function liberarCliqueCalendario(estado) {
    if (etapas[estado.indice]?.alvos?.[0]==='.tema-container-aparencia') {
      const painel=buscar('.tema-container-aparencia');
      estado.painelInterativo=painel;
      estado.inertesAparencia=[];
      for(let el=painel;el && el!==document.body;el=el.parentElement) {
        if(el.inert) {estado.inertesAparencia.push([el,true]);el.inert=false;}
        for(const irmao of el.parentElement?.children || []) {
          if(!permitirAnotacoes() && irmao!==el && irmao!==estado.dialogo && !irmao.inert) {
            estado.inertesAparencia.push([irmao,false]);irmao.inert=true;
          }
        }
      }
    }
    if (estado.indice!==0) return;
    const dia=[...document.querySelectorAll('.grade-dias-mes li:not(.inativo)')]
      .find(el=>el.dataset.dataCompleta===estado.atividadeGuia?.data);
    estado.inertesCalendario=[];
    for(let el=dia;el;el=el.parentElement) {
      if(el.inert) {estado.inertesCalendario.push(el);el.inert=false;}
    }
  }

  async function mostrarEtapa(indice, voltando = false) {
    const estado = atual;
    if (!estado || estado.preparando) return;
    if (estado.chave !== chaveSala()) { encerrar(false, false); return; }
    estado.preparando = true;
    pararRotulos(estado);
    if(estado.driveExemploAtivo) {estado.driveExemploAtivo=false;_iniciarCardDrive();}
    if (getComputedStyle(estado.cartao).visibility !== 'hidden') await animarModalGuia(estado, false);
    if (atual !== estado || estado.encerrando) return;
    restaurarConviteDia(estado);
    restaurarCliqueCalendario(estado);
    estado.animarEntrada = true;
    estado.animacaoTamanho?.cancel();
    estado.cartao.style.visibility = 'hidden';
    estado.cartao.classList.add('guia-carregando');
    estado.cartao.setAttribute('aria-busy', 'true');
    estado.cartao.querySelector('.guia-proximo').disabled = true;
    estado.cartao.querySelector('.guia-voltar').disabled = true;
    estado.observador?.disconnect();
    estado.tamanho?.disconnect();
    const mesmaFonte = etapas[indice]?.alvos?.[0] && buscar(etapas[indice].alvos[0]) === estado.fontes[0];
    const mesmosMateriais = etapas[indice]?.aba === 'btn-material' &&
      etapas[estado.indice]?.aba === 'btn-material';
    const mesmoDia = [2,3].includes(indice) && [2,3].includes(estado.indice);
    const mesmaConfiguracao = [8,9].includes(indice) && [8,9].includes(estado.indice);
    // O retorno do alvo anterior ocorre junto com a preparação do próximo.
    // Etapas sobre o mesmo item conservam a posição já resolvida.
    const retorno = indice !== 2 && (mesmaFonte || mesmosMateriais || mesmoDia || mesmaConfiguracao) ? Promise.resolve() : restaurarElevacao(estado);
    if (!mesmaFonte && !mesmosMateriais && !mesmoDia && !mesmaConfiguracao) {
      restaurarCamadas(estado);
      estado.fontesCompletas = null;
    }
    const anterior = estado.indice;
    const direcao = voltando ? -1 : 1;
    let etapa, fontes;
    while (indice >= 0 && indice < etapas.length) {
      etapa = etapas[indice];
      if (!mesmaFonte && !mesmosMateriais && !mesmoDia && !mesmaConfiguracao) fecharDemonstracao();
      fontes = [];
      if (etapa.final) break;
      if (await trocarAba(etapa.aba)) {
        const seletorInicial = etapa.alvos?.[0];
        if (seletorInicial) acompanharAlvos(estado, [buscar(seletorInicial), etapa.botao && buscar(etapa.botao)]);
        if (atual !== estado) return;
        if (etapa.aguardar) await esperar(etapa.aguardar, estado);
        if (etapa.preparar) {
          const alvo = await etapa.preparar(estado);
          // A transição pode começar com opacidade zero; isso não é uma etapa ausente.
          if (alvo && await esperar(() => visivel(alvo), estado)) fontes.push(alvo);
        } else {
          const alvo = await esperar(() => etapa.alvos.map(buscar).find(visivel), estado);
          if (alvo) fontes.push(alvo);
        }
        if (fontes.length) {
          const botao = etapa.botao && buscar(etapa.botao);
          if (visivel(botao)) fontes.push(botao);
          break;
        }
      }
      if (atual !== estado) return;
      indice += direcao; // Elemento ausente: pula somente esta explicação.
    }
    await retorno;
    if (atual !== estado) return;
    if (indice < 0) { estado.preparando = false; mostrarEtapa(0); return; }
    if (indice >= etapas.length) { estado.preparando = false; return; }
    if (!voltando && anterior >= 0 && anterior !== indice) estado.historico.push(anterior);
    if (atual !== estado) return;
    estado.indice = indice;
    liberarCliqueCalendario(estado);
    estado.fontes = fontes;
    destacarCamadas(estado);
    atualizarCartao(estado, etapa);
    estado.preparando = false;
    estado.cartao.classList.remove('guia-carregando');
    estado.cartao.setAttribute('aria-busy', 'false');
    estado.cartao.querySelector('.guia-proximo').disabled = false;
    estado.cartao.querySelector('.guia-voltar').disabled = estado.historico.length === 0;
    atualizarDestaques(estado);
    fontes.forEach(el => estado.observador.observe(el, { childList: true, subtree: true, characterData: true }));
    fontes.forEach(el => estado.tamanho.observe(el));
    estado.focarCartao = true;
  }

  async function ativarNotificacoes() {
    const estado = atual;
    if (!estado || estado.ativando) return;
    estado.ativando = true;
    const btn = estado.cartao.querySelector('.guia-ativar');
    btn.disabled = true;
    btn.textContent = 'ativando…';
    try {
      // Único ponto de ativação: o clique explícito, usando a rotina do projeto.
      const ativa = await _ativarNotificacoesNoDispositivo();
      _definirEstadoNotificacoesAtual(ativa);
      if (!ativa) estado.aviso = 'Notification' in window && Notification.permission === 'denied'
        ? 'Para receber lembretes, libere as notificações nas configurações do navegador.'
        : 'As notificações não foram ativadas. Você pode tentar novamente pelo controle de notificações do site.';
    } catch (_) {
      estado.aviso = 'Não foi possível ativar as notificações agora. Você pode tentar novamente pelo controle de notificações do site.';
    } finally {
      estado.ativando = false;
      if (atual === estado && etapas[estado.indice]?.notificacoes) mostrarEtapa(etapas.length - 1);
    }
  }

  function iniciar(chave) {
    const estado = { chave, podePular: pessoaConcluiuGuia, indice: -1, historico: [], fontes: [], molduras: [], preparando: false, frame: 0,
      abaOriginal: buscar('.nav-btn.active')?.id || 'btn-calendario', focoOriginal: document.activeElement,
      scrollX, scrollY, prioridadeOriginal: prioridadeSelecionadaDia, dataOriginal: dataSelecionadaStr,
      diaOriginalAberto: Boolean(buscar('#painel-tarefas-dia:not(.oculto)')), aviso: '' };
    const dialogo = document.createElement('div');
    dialogo.id = 'guia-sala';
    dialogo.setAttribute('role', 'region');
    dialogo.setAttribute('aria-label', 'Guia de primeiro acesso');
    dialogo.setAttribute('aria-describedby', 'guia-sala-texto');
    dialogo.innerHTML = `<div class="guia-fundo"></div><section class="guia-cartao oculto" style="visibility:hidden">
      <header class="guia-cabecalho">
        <button type="button" class="guia-pular fechar" aria-label="Pular guia"><svg class="icone-fechar" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg></button>
        <h2 class="guia-titulo" id="guia-sala-titulo" tabindex="-1"></h2>
      </header>
      <div class="guia-barra" role="progressbar" aria-label="Progresso do guia" aria-valuemin="0" aria-valuemax="${etapas.length}" aria-valuenow="1"><span class="guia-barra-preenchimento"></span></div>
      <div class="guia-texto" id="guia-sala-texto" tabindex="0"></div>
      <div class="guia-controles"><div class="guia-acoes" hidden>
        <button type="button" class="guia-ativar">ativar notificações</button>
        <button type="button" class="guia-agora-nao">agora não</button>
      </div><div class="guia-navegacao">
        <button type="button" class="guia-voltar modal-confirmacao-cancelar" aria-label="Etapa anterior">${icone('m15 18-6-6 6-6')}</button>
        <button type="button" class="guia-proximo modal-confirmacao-confirmar" aria-label="Próxima etapa">${icone('M9 18 L15 12 L9 6')}</button>
      </div></div>
    </section>`;
    document.body.appendChild(dialogo);
    estado.dialogo = dialogo;
    estado.fundo = dialogo.querySelector('.guia-fundo');
    estado.cartao = dialogo.querySelector('.guia-cartao');
    // A explicação fica na camada superior nativa, inclusive acima da navbar.
    estado.cartao.setAttribute('popover','manual');
    estado.cartao.showPopover();
    estado.cartao.setAttribute('role', 'dialog');
    estado.cartao.setAttribute('aria-modal', 'true');
    estado.cartao.setAttribute('aria-labelledby', 'guia-sala-titulo');
    estado.cartao.setAttribute('aria-describedby', 'guia-sala-texto');
    estado.observador = new MutationObserver(() => solicitarPosicao(estado, 100));
    estado.tamanho = new ResizeObserver(() => solicitarPosicao(estado, 100));
    estado.eventos = new AbortController();
    const { signal } = estado.eventos;
    atual = estado;
    criarAtividadeGuia(estado);
    // O cartão explica; a camada de foco revela somente elementos reais do site.
    estado.inertes = [...document.body.children].filter(el => el !== dialogo).map(el => [el, el.inert]);
    if (!permitirAnotacoes()) estado.inertes.forEach(([el]) => { el.inert = true; });
    const pular = dialogo.querySelector('.guia-pular');
    pular.hidden = !estado.podePular;
    pular.addEventListener('click', () => { if (estado.podePular) encerrar(true); }, { signal });
    dialogo.querySelector('.guia-proximo').addEventListener('click', () => {
      if (etapas[estado.indice]?.final) encerrar(true);
      else mostrarEtapa(estado.indice + 1);
    }, { signal });
    dialogo.querySelector('.guia-voltar').addEventListener('click', () => {
      if (!estado.preparando && estado.historico.length) mostrarEtapa(estado.historico.pop(), true);
    }, { signal });
    dialogo.querySelector('.guia-agora-nao').addEventListener('click', () => mostrarEtapa(etapas.length - 1), { signal });
    dialogo.querySelector('.guia-ativar').addEventListener('click', ativarNotificacoes, { signal });
    window.addEventListener('keydown', e => {
      if (permitirAnotacoes()) return;
      if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); if (estado.podePular) encerrar(true); }
      else if (e.key === 'Tab') {
        const botoes = [...estado.cartao.querySelectorAll('button, [tabindex="0"]'),
          ...(estado.painelInterativo ? estado.painelInterativo.querySelectorAll('button, input, select, [tabindex="0"]') : []),
          ...(estado.conviteDia ? [estado.conviteDia.titulo] : []),
          ...(estado.manualGuia ? estado.manualGuia.querySelectorAll('#botao-notificacoes') : [])].filter(el => !el.disabled && visivel(el));
        if (!botoes.length) return;
        const primeiro = botoes[0], ultimo = botoes[botoes.length - 1];
        if (e.shiftKey && (document.activeElement === primeiro || !botoes.includes(document.activeElement))) {
          e.preventDefault(); ultimo.focus();
        } else if (!e.shiftKey && (document.activeElement === ultimo || !botoes.includes(document.activeElement))) {
          e.preventDefault(); primeiro.focus();
        }
      }
    }, { capture: true, signal });
    // Bloqueia inclusive cliques programáticos nos controles originais enquanto
    // demonstra os elementos. Os controles de navegação do guia são a única exceção.
    const bloquear = e => {
      if (permitirAnotacoes()) return;
      if (!estado.preparando && estado.painelInterativo?.contains(e.target)) return;
      const dia=e.target.closest?.('.grade-dias-mes li.tem-tarefa');
      if (estado.indice===0 && !estado.preparando && dia) {
        if(e.type==='click') {
          e.preventDefault(); e.stopImmediatePropagation();
          mostrarEtapa(1);
        }
        return;
      }
      if (estado.indice === 2 && !estado.preparando && estado.conviteDia?.titulo.contains(e.target)) {
        if (e.type === 'click') {
          e.preventDefault(); e.stopImmediatePropagation();
          mostrarEtapa(3);
        }
        return;
      }
      if (estado.manualGuia && e.target.closest?.('#botao-notificacoes')) return;
      if (!estado.cartao.contains(e.target)) { e.preventDefault(); e.stopImmediatePropagation(); }
    };
    ['click', 'pointerdown', 'dblclick', 'contextmenu'].forEach(tipo =>
      window.addEventListener(tipo, bloquear, { capture: true, signal }));
    const bloquearRolagem = e => {
      if (permitirAnotacoes()) return;
      if (!estado.preparando && estado.painelInterativo?.contains(e.target)) return;
      if (!estado.cartao.contains(e.target)) e.preventDefault();
    };
    window.addEventListener('wheel', bloquearRolagem, { passive: false, signal });
    window.addEventListener('touchmove', bloquearRolagem, { passive: false, signal });
    window.addEventListener('resize', () => solicitarPosicao(estado), { signal });
    window.addEventListener('orientationchange', () => solicitarPosicao(estado), { signal });
    ['transitionrun', 'transitionend', 'transitioncancel', 'animationstart', 'animationend'].forEach(tipo => document.addEventListener(tipo, e => {
      // Cores, brilho e opacidade não alteram o recorte do guia.
      // Acompanha somente animações que podem mover ou redimensionar o alvo.
      if (e.type.startsWith('transition') && !/^(transform|translate|scale|rotate|width|height|max-height|min-height|top|left|right|bottom|margin.*|padding.*|flex.*|grid.*)$/.test(e.propertyName)) return;
      if (e.target.closest?.('.blob, .paleta-fundo, .paleta-efeitos')) return;
      if (e.type.startsWith('animation') && /paleta|blob|brilho|ponto|cor|gradiente/i.test(e.animationName)) return;
      if (estado.fontes.some(el => el === e.target || el.contains(e.target) || e.target.contains?.(el))) solicitarPosicao(estado);
    }, { capture: true, signal }));
    document.addEventListener('scroll', e => { if (!estado.dialogo.contains(e.target)) solicitarPosicao(estado); }, { capture: true, signal });
    window.visualViewport?.addEventListener('resize', () => solicitarPosicao(estado), { signal });
    window.visualViewport?.addEventListener('scroll', () => solicitarPosicao(estado), { signal });
    window.addEventListener('pagehide', () => encerrar(false, false), { signal });
    mostrarEtapa(0);
  }

  async function encerrar(registrar = true, restaurar = true) {
    const estado = atual;
    if (!estado || estado.encerrando) return;
    estado.encerrando = true;
    if(estado.driveExemploAtivo) {estado.driveExemploAtivo=false;_iniciarCardDrive();}
    restaurarCliqueCalendario(estado);
    pararRotulos(estado);
    restaurarConviteDia(estado);
    pararCores(estado);
    estado.preparando = true;
    if (estado.frame) cancelAnimationFrame(estado.frame);
    estado.frame = 0;
    if (restaurar && getComputedStyle(estado.cartao).visibility !== 'hidden') await animarModalGuia(estado, false);
    if (estado.manualGuia) {
      recolherModal(estado.manualGuia, _removerModalManual);
      estado.manualGuia = null;
    }
    todosDados = todosDados.filter(item => item.id !== estado.atividadeGuia?.id);
    if (estado.anexoGuia) URL.revokeObjectURL(estado.anexoGuia);
    if (estado.chave === chaveSala() && estado.calendarioOriginal) {
      mesAtual = estado.calendarioOriginal.mes;
      anoAtual = estado.calendarioOriginal.ano;
      _filtroExibicao.alta = estado.calendarioOriginal.alta;
      atualizarCacheAtividadesProximas();
      renderizarCalendarioComEventos();
    }
    atual = null;
    ++agendamento;
    estado.eventos.abort();
    estado.observador.disconnect();
    estado.tamanho.disconnect();
    if (estado.frame) cancelAnimationFrame(estado.frame);
    estado.animacaoTamanho?.cancel();
    restaurarDestaques(estado);
    restaurarElevacao(estado, restaurar).finally(() => restaurarCamadas(estado));
    estado.inertes.forEach(([el, anterior]) => { el.inert = anterior; });
    estado.dialogo.remove();
    if (registrar) {
      pessoaConcluiuGuia = true;
      try { localStorage.setItem(chavePrimeiroGuia, '1'); } catch (_) {}
      concluidasNestaPagina.add(estado.chave);
      try { localStorage.setItem(estado.chave, '1'); } catch (_) {}
    }
    if (restaurar && estado.chave === chaveSala()) {
      fecharDemonstracao();
      trocarAba(estado.abaOriginal);
      prioridadeSelecionadaDia = estado.prioridadeOriginal;
      dataSelecionadaStr = estado.dataOriginal;
      if (estado.diaOriginalAberto && estado.abaOriginal === 'btn-calendario' && estado.dataOriginal) {
        const [dia, mes] = estado.dataOriginal.split('/').map(Number);
        abrirPainelDia(dia, mes - 1, estado.dataOriginal);
        selecionarPrioridadeDia(estado.prioridadeOriginal);
      }
      window.scrollTo({ left: estado.scrollX, top: estado.scrollY, behavior: 'instant' });
      const foco = estado.focoOriginal?.isConnected && visivel(estado.focoOriginal)
        ? estado.focoOriginal : document.getElementById(estado.abaOriginal);
      foco?.focus({ preventScroll: true });
    }
  }

  return { agendar, encerrar, reabrir, complementarDados,
    priorizar: itens => atual?.atividadeGuia && !atual.encerrando
      ? [...itens.filter(item=>item.id===atual.atividadeGuia.id),...itens.filter(item=>item.id!==atual.atividadeGuia.id)] : itens,
    drives: originais => atual?.driveExemploAtivo ? [atual.driveExemplo,...originais.filter(item=>item.id!==atual.driveExemplo.id)] : originais,
    urlAnexo: path => atual?.atividadeGuia?.arquivos.includes(path) ? atual.anexoGuia : null };
})();
/* FIM — Guia de primeiro acesso por sala. */


// Área e data saem e entram no mesmo quadro, na proporção das setas da data.
function temposDeslizador(el) {
  const total = Number(getComputedStyle(el).getPropertyValue('--tempo-deslizador-ms'));
  const saida = Math.round(total * 120 / 340);
  return {total, saida, entrada:total - saida};
}

const trocasPalavrasEditor=new WeakMap();
function trocarPalavraEditor(el,texto,indice,animar=true) {
 const anterior=trocasPalavrasEditor.get(el);anterior?.animacao?.cancel();
 const estado={indice};trocasPalavrasEditor.set(el,estado);
 if(!animar)return;
 if(!anterior||anterior.indice===indice||matchMedia('(prefers-reduced-motion: reduce)').matches){el.value=texto;return;}
 const sentido=indice>anterior.indice?1:-1;
 const limpeza=el.closest('#formu.limpando');
 const {saida,entrada}=limpeza ? temposDeslizador(el) : {saida:110,entrada:170};
 estado.animacao=el.animate([{opacity:1,translate:'0px'},{opacity:0,translate:sentido*12+'px'}],{duration:saida,easing:'ease-in',fill:'forwards'});
 estado.animacao.finished.then(()=>{
 if(trocasPalavrasEditor.get(el)!==estado)return;
 const inicio=estado.animacao.startTime;
 el.value=texto;estado.animacao.cancel();
 estado.animacao=el.animate([{opacity:0,translate:-sentido*12+'px'},{opacity:1,translate:'0px'}],{duration:entrada,easing:'ease-out'});
 if(limpeza && inicio!=null) estado.animacao.startTime=inicio+saida;
 }).catch(()=>{});
}
/* Representantes alternam ajuda/editor no mesmo contexto. */
(() => {
 const botao=document.getElementById('botao-acao-topo');if(!botao)return;
 const preferencias=new Map();
 const contexto=()=>{
  if(!sessao)return null;
  const aba=document.querySelector('.nav-btn.active')?.id;
  if(aba==='btn-calendario')return aba;
  if(aba==='btn-material'){
   const aberto=document.querySelector('#material-horario.material-aberto, #material-drive.material-aberto, #material-plataformas.material-aberto');
   return aberto ? aberto.id : null;
  }
  return null;
 };
 const aplicar=()=>{
  const chave=contexto();if(!chave||!preferencias.has(chave))return;
  const modo=preferencias.get(chave);
  botao.classList.toggle('funcao-editor',modo==='editor');botao.classList.toggle('funcao-manual',modo==='manual');
  rotularAcaoTopo();
 };
 const atualizar=atualizarModoBotaoAcao;
 atualizarModoBotaoAcao=function(...args){atualizar(...args);aplicar();};
 const materiais=_atualizarModoBotaoMaterial;
 _atualizarModoBotaoMaterial=function(...args){materiais(...args);aplicar();};
 const alternar=()=>{
  const chave=contexto();if(!chave)return false;
  const modo=botao.classList.contains('funcao-editor')?'manual':'editor';
  preferencias.set(chave,modo);
  if(modo==='manual'){fecharEditorCalendario();fecharEditorMaterial();}
  aplicar();return true;
 };
 let timer=null,suprimirClique=false,origem=null;
 const cancelar=()=>{clearTimeout(timer);timer=null;origem=null;};
 botao.addEventListener('contextmenu',e=>{cancelar();if(alternar()){e.preventDefault();e.stopPropagation();}});
 botao.addEventListener('pointerdown',e=>{
  if(e.button!==0||!contexto())return;
  cancelar();suprimirClique=false;origem={x:e.clientX,y:e.clientY};
  timer=setTimeout(()=>{if(alternar())suprimirClique=true;timer=null;},1800);
 });
 botao.addEventListener('pointermove',e=>{if(origem&&Math.hypot(e.clientX-origem.x,e.clientY-origem.y)>12)cancelar();});
 for(const evento of ['pointerup','pointercancel','pointerleave'])botao.addEventListener(evento,cancelar);
 botao.addEventListener('click',e=>{if(!suprimirClique)return;suprimirClique=false;e.preventDefault();e.stopImmediatePropagation();},true);
})();




let animacoesTrocaMes=[];
function navegarEntreMeses(dir) {
 const painel=document.querySelector('#container-calendario-principal');
 if(!painel){navegarEntreMesesSemAnimacao(dir);return;}
 animarCalendario(painel,dir,()=>navegarEntreMesesSemAnimacao(dir),animacoesTrocaMes);
}
function animarCalendario(painel,dir,redesenhar,animacoesTrocaMes){
 const semanaAnterior=[...painel.querySelectorAll('.lista-cabecalho-semana li')].map(el=>el.textContent);

 const antigos=[...painel.querySelectorAll('.grade-dias-mes li')].map(el=>{
  const numero=el.querySelector('.numero-mes-transicao'),c=getComputedStyle(el),texto=numero?getComputedStyle(numero):c;
  const recorteTexto=texto.backgroundClip==='text'||texto.webkitBackgroundClip==='text';
  // Nos dias inativos, o background pinta a letra, não a superfície do dia.
  return {numero:numero?.textContent||el.textContent,backgroundColor:el.classList.contains('inativo')?'rgba(0, 0, 0, 0)':c.backgroundColor,color:recorteTexto?texto.backgroundColor:texto.color,boxShadow:c.boxShadow};
 });
 animacoesTrocaMes.forEach(a=>a.cancel());animacoesTrocaMes.length=0;
 redesenhar();
 if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 const mudouSemana=[...painel.querySelectorAll(".lista-cabecalho-semana li")].some((li,i)=>li.textContent!==semanaAnterior[i]);
 const nome=painel.querySelector('.texto-mes-atual');
 animacoesTrocaMes.push(nome.animate([{opacity:0,translate:(dir*10)+'px'},{opacity:1,translate:'0px'}],{duration:220,easing:'ease-out'}));
 painel.querySelectorAll('.lista-cabecalho-semana li').forEach((el,i)=>{
  if(!mudouSemana)return;
  animacoesTrocaMes.push(el.animate([{opacity:0,translate:(dir*6)+'px'},{opacity:1,translate:'0px'}],{duration:220,easing:'ease-out'}));
 });
 painel.querySelectorAll('.grade-dias-mes li').forEach((el,i)=>{
  const antigo=antigos[i];if(!antigo)return;const c=getComputedStyle(el);
  if(!el.classList.contains('inativo')) {
   const destino={fundo:c.backgroundColor,letra:c.color};
   el.style.setProperty('--cal-fundo-transicao',destino.fundo);el.style.setProperty('--cal-letra-transicao',destino.letra);
   el.classList.add('dia-cor-transicao');
   const cor=el.animate([{'--cal-fundo-transicao':antigo.backgroundColor,'--cal-letra-transicao':antigo.color},{'--cal-fundo-transicao':destino.fundo,'--cal-letra-transicao':destino.letra}],{duration:240,easing:'ease-out'});
   animacoesTrocaMes.push(cor);
   cor.finished.then(()=>el.classList.remove('dia-cor-transicao')).catch(()=>{});
  }
  if(antigo.numero===el.textContent)return;
  const numero=document.createElement('span');numero.className='numero-mes-transicao';numero.textContent=el.textContent;el.replaceChildren(numero);
  const fade=numero.animate([{opacity:0},{opacity:1}],{duration:220,easing:'ease-out'});
  animacoesTrocaMes.push(fade);
 });
}

(() => {
 const posicionar=()=>{
  const modal=document.querySelector('#modal-manual-overlay > .modal-manual');if(!modal)return;
  const calendario=document.querySelector('#container-calendario-principal');
  const r=calendario?.getBoundingClientRect();
  modal.style.left=(r&&r.width?r.left+r.width/2:innerWidth/2)+'px';
  modal.style.top=(r&&r.height?r.top+r.height/2:innerHeight*.4775)+'px';
 };
 new MutationObserver(posicionar).observe(document.body,{childList:true,subtree:true});
 window.addEventListener('resize',posicionar);
})();


var filtroTipoManualTemporario=null;
let timerFiltroTipoManual=null;
let versaoFiltroTipoManual=0;
function aplicarFiltroTipoManual(tipo) {
 clearTimeout(timerFiltroTipoManual);
 filtroTipoManualTemporario=tipo;
 const calendario=document.querySelector('#container-calendario-principal');
 calendario?.style.setProperty('--cor-exposicao-tipo', `var(--cor-tipo-${tipo},var(--cor-${tipo}))`);
 calendario?.classList.add('calendario-exposicao-tipo');
 renderizarExposicaoTiposSuavemente();iniciarAnimacaoDiasMultiplos();
 timerFiltroTipoManual=setTimeout(()=>{
  filtroTipoManualTemporario=null;
  calendario?.classList.remove('calendario-exposicao-tipo');
  if(document.querySelector('#container-calendario-principal')){renderizarExposicaoTiposSuavemente();iniciarAnimacaoDiasMultiplos();}
 },2400);
}
function vincularTiposManualExtra(root,fechar) {
 root.querySelectorAll('.manual-atividade').forEach(item=>{
  item.setAttribute('role','button');item.tabIndex=0;
  const acionar=()=>{
   const tipo=item.id.replace('manual-','');
   const total=todosDados.filter(a=>normalizarTexto(a.tipo)===tipo).length;
   const numero=item.querySelector('.n-quantidade-manual');
   numero.animate([{opacity:1,translate:'0px'},{opacity:0,translate:'0 -4px'}],{duration:100,easing:'ease-in'});
   const versao=++versaoFiltroTipoManual;
   setTimeout(()=>{if(versao!==versaoFiltroTipoManual||!item.isConnected)return;numero.textContent=String(total);numero.animate([{opacity:0,translate:'0 4px'},{opacity:1,translate:'0px'}],{duration:160,easing:'ease-out'});},100);
   setTimeout(async()=>{
    if(versao!==versaoFiltroTipoManual||!item.isConnected)return;
    await fechar();
    if(versao===versaoFiltroTipoManual)aplicarFiltroTipoManual(tipo);
   },1460);
  };
  item.addEventListener('click',acionar);
  item.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();acionar();}});
 });
}


function renderizarExposicaoTiposSuavemente() {
 const anteriores=new Map([...document.querySelectorAll('.grade-dias-mes li')].map(el=>[el.dataset.dataCompleta,el]));
 renderizarCalendarioComEventos();
 document.querySelectorAll('.grade-dias-mes li').forEach(novo=>{
  const antigo=anteriores.get(novo.dataset.dataCompleta);if(!antigo)return;
  const classe=novo.className,atributos=[...novo.attributes].map(a=>[a.name,a.value]);
  novo.replaceWith(antigo);
  void antigo.getBoundingClientRect();
  antigo.className=classe;
  [...antigo.attributes].filter(a=>a.name.startsWith('data-')).forEach(a=>antigo.removeAttribute(a.name));
  atributos.filter(([nome])=>nome.startsWith('data-')).forEach(([nome,valor])=>antigo.setAttribute(nome,valor));
 });
}



// Links de detalhes usam a mesma confirmação nativa dos acessos externos.
document.addEventListener('click',event=>{
 const link=event.target.closest?.('.card-atividade .card-detalhes a[href]');
 if(!link)return;
 const url=new URL(link.href,document.baseURI);
 if(!['https:','http:'].includes(url.protocol))return;
 event.preventDefault();event.stopPropagation();
 const card=link.closest('.card-atividade');
 const item=todosDados.find(item=>String(item.id)===card.dataset.itemId);
 const titulo=item?.descricao_titulo || card.querySelector('.card-titulo')?.textContent.trim() || 'Atividade';
 _exibirConfirmacaoAcessarPlataforma(url.href,url.hostname);
 const modal=_overlayAcessarPlataforma.querySelector('.modal-confirmacao-acessar');
 modal.classList.add('confirmacao-link-atividade');
 const cabecalho=modal.querySelector('.texto-acessar-confirmacao > h2');
 cabecalho.textContent=titulo;
},true);
