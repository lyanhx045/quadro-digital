require('dotenv').config();

const http = require('http');
const fs = require('fs');
const path = require('path');
const { IncomingForm } = require('formidable');
const { createClient } = require('@supabase/supabase-js');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const webpush = require('web-push');
const Recorrencia = require('./recorrencia.js');

const PORT = process.env.PORT || 3000;
const RAIZ = __dirname;
const BUCKET = 'anexos';
const FUSO_NOTIFICACOES = 'America/Sao_Paulo';

const VAPID_PUBLIC_KEY = String(process.env.VAPID_PUBLIC_KEY || '').trim();
const VAPID_PRIVATE_KEY = String(process.env.VAPID_PRIVATE_KEY || '').trim();
const NOTIFICACOES_CRON_SECRET = String(
  process.env.NOTIFICACOES_CRON_SECRET || ''
).trim();
const VAPID_SUBJECT = String(
  process.env.VAPID_SUBJECT ||
  process.env.SITE_URL ||
  'mailto:admin@quadro-digital.local'
).trim();

let notificacoesConfiguradas = Boolean(VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY);

if (notificacoesConfiguradas) {
  try {
    webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);
  } catch (erro) {
    notificacoesConfiguradas = false;
    console.error('[notificacoes] Chaves VAPID inválidas:', erro.message);
  }
}

// Conecta no Supabase com as variáveis de ambiente
const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

const COOKIE_ADMIN = process.env.NOME_COOKIE_ADMIN || 'sessao_admin';
const DURACAO_SESSAO = 30 * 24 * 60 * 60; // segundos após a última abertura
const validadeSessao = () => new Date(Date.now() + DURACAO_SESSAO * 1000).toISOString();
const hashSessao = token => crypto.createHash('sha256').update(token).digest('hex');

function lerCookies(req) {
  const cookies = {};

  String(req.headers.cookie || '').split(';').forEach(parte => {
    const separador = parte.indexOf('=');
    if (separador === -1) return;

    const nome = parte.slice(0, separador).trim();
    const valor = parte.slice(separador + 1).trim();

    if (nome) cookies[nome] = valor;
  });

  return cookies;
}

function tokenAdmin(req) {
  const token = lerCookies(req)[COOKIE_ADMIN];
  return /^[A-Za-z0-9_-]{43}$/.test(token || '') ? token : null;
}

function cookieAdmin(token = '') {
  const seguro = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  return [
    `${COOKIE_ADMIN}=${token}`,
    'HttpOnly',
    'Path=/',
    'SameSite=Strict',
    `Max-Age=${token ? DURACAO_SESSAO : 0}`,
  ].join('; ') + seguro;
}

async function revogarSessao(req) {
  const token = tokenAdmin(req);
  if (!token) return;
  const { error } = await supabase.from('sessoes_admin')
    .delete().eq('token_hash', hashSessao(token));
  if (error) throw error;
}

async function iniciarSessao(req, res, usuario, salaId) {
  await revogarSessao(req);
  const token = crypto.randomBytes(32).toString('base64url');
  const { error } = await supabase.from('sessoes_admin').insert({
    token_hash: hashSessao(token),
    usuario_id: usuario.id,
    sala_id: salaId,
    expira_em: validadeSessao(),
  });
  if (error) throw error;
  res.setHeader('Set-Cookie', cookieAdmin(token));
}

// A renovação só alcança uma sessão ainda válida na mesma sala.
// Revogar a linha impede que outra aba ou uma resposta atrasada a reative.
async function obterSessaoAdmin(req, salaParaRenovar = null) {
  const token = tokenAdmin(req);
  if (!token) return null;
  const tabela = supabase.from('sessoes_admin');
  const busca = salaParaRenovar === null
    ? tabela.select('sala_id')
    : tabela.update({ expira_em: validadeSessao() }).eq('sala_id', salaParaRenovar)
        .select('sala_id, usuarios(id, username, role)');
  const { data, error } = await busca.eq('token_hash', hashSessao(token))
    .gt('expira_em', new Date().toISOString()).maybeSingle();
  if (error) throw error;
  return data;
}

function falhaSessao(res) {
  return responderJson(res, 503, { error: 'Serviço de sessão indisponível. Tente novamente.' });
}

function restringirQueryASala(query, req) {
  return query.eq('sala_id', req.sessaoAdmin.sala_id);
}

// Apenas a versão antiga do formulário envia a posição do seletor.
const AREAS_ANTIGAS = ['MATEMÁTICA', 'ITINERÁRIO', 'LINGUAGENS', 'HUMANAS', 'NATUREZA', 'INTEGRADO'];
const TIPOS_GERAIS = new Set(['Tarefa', 'Projeto', 'Teste', 'Prova', 'Evento']);
const TIPO_TURMA = /^tp-[0-9a-f]{16}$/;
const COR_HEX = /^#[0-9a-f]{6}$/i;
const CAMPOS_TIPO = 'id, tipo_base, nome, nome_curto, cor';
const CAMPOS_AVISO = 'id, area, nome_area, tipo, tipos_atividade(nome,nome_curto), data, data_fim, prioridade, local, descricao_titulo, descricao_detalhes, sala_id';

function responderJson(res, status, objeto) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(JSON.stringify(objeto));
}

function salaAutorizada(req, solicitada) {
  const id = Number(req.sessaoAdmin?.sala_id);
  if (!Number.isSafeInteger(id) || id <= 0 || (solicitada != null && Number(solicitada) !== id)) return null;
  return id;
}

// Salvar apenas os outros campos mantém o estado que já está no banco.
function camposArquivamento({arquivado}) {
  if (arquivado === undefined) return {};
  if (typeof arquivado !== 'boolean') throw new Error('estado de arquivamento inválido');
  return {arquivado};
}

function camposArea({ area, nome_area, cor_area, cores_area }) {
  if (!AREAS_ANTIGAS.includes(area) && area !== 'EXTRA') throw new Error('Área inválida.');
  if (nome_area != null && typeof nome_area !== 'string') throw new Error('Nome de área inválido.');
  const nome = nome_area?.normalize('NFC').trim().toLocaleUpperCase('pt-BR');
  const resultado = { area };
  if (nome_area !== undefined) resultado.nome_area = nome && nome !== area ? nome : null;
  if (cor_area === undefined && cores_area === undefined) return resultado;

  // Mantém espaços internos, por exemplo a primeira e a quarta cores.
  let cores = cores_area ?? cor_area;
  if (cores == null || cores === '' || cores === 'cinza') cores = [];
  else if (typeof cores === 'string') cores = cores.split(',');
  if (!Array.isArray(cores) || cores.length > 4) throw new Error('Paleta de área inválida.');
  const paleta = cores.map(cor => {
    if (cor == null || cor === '') return null;
    if (typeof cor !== 'string' || !COR_HEX.test(cor)) throw new Error('Cor de área inválida.');
    return cor.toUpperCase();
  });
  while (paleta.length && !paleta.at(-1)) paleta.pop();
  if (paleta.length && (!paleta[0] || area !== 'EXTRA')) throw new Error('Paleta de área inválida.');
  resultado.cores_area = paleta.length ? paleta : null;
  return resultado;
}

function areaParaCliente(item) {
  return {
    area: item.area,
    nome_area: item.nome_area,
    cor_area: item.cores_area?.join(',') || null,
  };
}

function dataCivilValida(data) {
  if (typeof data !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(data) || data < '2020-01-01') return false;
  const valor = Date.parse(data + 'T00:00:00Z');
  return Number.isFinite(valor) && new Date(valor).toISOString().slice(0, 10) === data;
}

function camposAtividade(campos, anterior = {}) {
  const area = campos.area ?? anterior.area;
  const tipo = campos.tipo ?? anterior.tipo;
  const data = campos.data ?? anterior.data;
  const fim = campos.data_fim === undefined ? anterior.data_fim
    : campos.data_fim === '' ? null : campos.data_fim;
  const prioridade = campos.prioridade ?? (
    campos.local === 'casa' ? 'alta' : campos.local === 'sala' ? 'baixa' : anterior.prioridade
  );
  if (!dataCivilValida(data) || (fim != null && (
    !dataCivilValida(fim) || fim <= data || Date.parse(fim) - Date.parse(data) > 13 * 86400000
  ))) throw new Error('Use datas válidas a partir de 2020 e um período de até 14 dias.');
  if (!['alta', 'baixa'].includes(prioridade)) throw new Error('Prioridade inválida.');
  if (typeof tipo !== 'string' || (!TIPOS_GERAIS.has(tipo) && !TIPO_TURMA.test(tipo))) {
    throw new Error('Tipo inválido.');
  }
  const dados = {
    ...camposArea({ ...campos, area }),
    tipo, data, data_fim: fim ?? null, prioridade,
  };
  for (const chave of ['descricao_titulo', 'descricao_detalhes']) {
    if (campos[chave] === undefined) continue;
    if (typeof campos[chave] !== 'string') throw new Error('Descrição inválida.');
    dados[chave] = campos[chave];
  }
  return dados;
}

// Antes do seletor de período, a data final vinha na descrição.
// A leitura não altera o texto armazenado nem cria um período a partir dele.
function detalhesParaCliente(item) {
  const texto = item.descricao_detalhes;
  if (!item.data_fim || !texto || texto.match(/!jiesc\([^)]*\)/gi)?.length !== 1) return texto;
  const data = item.data_fim.split('-').reverse().join('/');
  const comando = /!jiesc\((\d{2}\/\d{2}\/\d{4})\)/i.exec(texto);
  return comando?.[1] === data ? texto.replace(comando[0], '').trim() : texto;
}

async function camposAutor(campos, parcial = false) {
  const funcao = {};
  if (campos.prefixo_autor !== undefined) {
    if (typeof campos.prefixo_autor !== 'string') throw new Error('Cargo inválido.');
    const prefixo = campos.prefixo_autor.normalize('NFC').trim().replace(/\s+/gu, ' ');
    if (Array.from(prefixo).length > 20) throw new Error('O cargo aceita até 20 caracteres.');
    funcao.prefixo_autor = prefixo;
  }
  if (parcial && !('professor' in campos || 'professor_id' in campos)) return funcao;
  const nome = typeof campos.professor === 'string'
    ? campos.professor.normalize('NFC').trim().replace(/\s+/gu, ' ')
    : '';
  if (Array.from(nome).length > 20) {
    // Nomes antigos podem ser reutilizados sem criar uma cópia truncada.
    const {data, error} = await supabase.from('professores').select('id')
      .eq('nome', campos.professor.trim()).maybeSingle();
    if (error || !data) throw new Error('O campo De aceita até 20 caracteres.');
    return { ...funcao, professor_id: data.id };
  }
  if (nome) {
    // O banco resolve o id na mesma transação do cadastro. Incluir professor_id
    // faz o upsert do horário usar o id resolvido também quando a aula já existe.
    return { ...funcao, autor_entrada: nome, professor_id: null };
  }
  if (campos.professor_id != null && campos.professor_id !== '') {
    const id = Number(campos.professor_id);
    if (!Number.isSafeInteger(id) || id < 1) throw new Error('Autor inválido.');
    return { ...funcao, professor_id: id };
  }
  throw new Error('Informe um nome no campo De.');
}

// As atividades mantêm seus identificadores, inclusive antes da primeira edição.
function tipoParaCliente({id, tipo_base, ...campos}) {
  return {id: tipo_base || id, ...campos};
}

async function salvarTipoTurma(req, res, id) {
  try {
    const campos = await lerCorpoJson(req);
    const sala_id = salaAutorizada(req, campos.sala_id);
    if (!sala_id) return responderJson(res, 403, {error: 'Turma não autorizada.'});
    const inicial = TIPOS_GERAIS.has(id);
    if (id != null && !inicial && !TIPO_TURMA.test(id)) return responderJson(res, 400, {error: 'Tipo inválido.'});
    const limparNome = valor => typeof valor === 'string' ? valor.trim().replace(/\s+/g, ' ').normalize('NFC') : '';
    const nome = limparNome(campos.nome);
    const nome_curto = limparNome(campos.nome_curto);
    const cor = typeof campos.cor === 'string' ? campos.cor.toUpperCase() : '';
    const reservado = nome.toLocaleLowerCase('pt-BR');
    if (['selecione', 'criar tipo'].includes(reservado) ||
        [...TIPOS_GERAIS].some(tipo => tipo !== id && tipo.toLowerCase() === reservado)) {
      return responderJson(res, 409, {error: 'Essa categoria já está em uso.'});
    }
    if (!nome || !nome_curto) return responderJson(res, 400, {error: 'Informe a categoria e a tag.'});
    if (nome.length > 20) {
      const original = inicial && await supabase.from('tipos_atividade').select('nome').eq('id',id).maybeSingle();
      if (nome !== original?.data?.nome) return responderJson(res, 400, {error: 'A categoria aceita até 20 caracteres.'});
    }
    if (nome_curto.length > 8) return responderJson(res, 400, {error: 'A tag aceita até 8 caracteres.'});
    if (!COR_HEX.test(cor)) return responderJson(res, 400, {error: 'Informe uma cor válida.'});
    const valores = { nome, nome_curto, cor };
    let resultado;
    if (id != null) {
      const alterar = supabase.from('tipos_atividade').update(valores).eq('sala_id', sala_id);
      const query = inicial ? alterar.eq('tipo_base', id) : alterar.eq('id', id).is('tipo_base', null);
      resultado = await query.select(CAMPOS_TIPO).maybeSingle();
    }
    if (id == null || (inicial && !resultado.data && !resultado.error)) {
      resultado = await supabase.from('tipos_atividade').insert({
        id: 'tp-' + crypto.randomBytes(8).toString('hex'), sala_id, tipo_base: inicial ? id : null, ...valores
      }).select(CAMPOS_TIPO).maybeSingle();
    }
    const {data, error} = resultado;
    if (error?.code === '23505') return responderJson(res, 409, {error: 'Essa categoria já está em uso.'});
    if (error) return responderJson(res, 500, {error: 'Não foi possível salvar o tipo.'});
    if (!data) return responderJson(res, 404, {error: 'Tipo não encontrado nesta turma.'});
    return responderJson(res, id == null ? 201 : 200, tipoParaCliente(data));
  } catch {
    return responderJson(res, 400, {error: 'Não foi possível salvar o tipo.'});
  }
}

// Converte data do formulário (dd/mm/aaaa) para ISO (aaaa-mm-dd) antes de salvar
function converterDataBrParaIso(d, m, a) {
  if (!d || !m || !a) return null;
  return `${a}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/* ============================================================
   NOTIFICAÇÕES PUSH
   ============================================================ */

const formatadorDataHoraBrasil = new Intl.DateTimeFormat('en-CA', {
  timeZone: FUSO_NOTIFICACOES,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

function lerCorpoJson(req, limite = 64 * 1024) {
  return new Promise((resolve, reject) => {
    let corpo = '';
    let excedeuLimite = false;

    req.on('data', parte => {
      if (excedeuLimite) return;
      corpo += parte;
      if (Buffer.byteLength(corpo) > limite) excedeuLimite = true;
    });

    req.on('end', () => {
      if (excedeuLimite) {
        reject(new Error('Corpo da requisição muito grande'));
        return;
      }

      try {
        resolve(corpo ? JSON.parse(corpo) : {});
      } catch (erro) {
        reject(new Error('JSON inválido: ' + erro.message));
      }
    });

    req.on('error', reject);
  });
}

function obterPartesDataHoraBrasil(data = new Date()) {
  const partes = {};

  formatadorDataHoraBrasil.formatToParts(data).forEach(parte => {
    if (parte.type !== 'literal') partes[parte.type] = parte.value;
  });

  return {
    data: `${partes.year}-${partes.month}-${partes.day}`,
    hora: Number(partes.hour),
    minuto: Number(partes.minute),
  };
}

function normalizarDataIso(valor) {
  const data = String(valor || '').slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(data) ? data : null;
}

function adicionarDiasDataIso(dataIso, quantidade) {
  const dataNormalizada = normalizarDataIso(dataIso);
  if (!dataNormalizada) return null;

  const [ano, mes, dia] = dataNormalizada.split('-').map(Number);
  const data = new Date(Date.UTC(ano, mes - 1, dia + quantidade));
  return data.toISOString().slice(0, 10);
}

function formatarDataCurta(dataIso) {
  const dataNormalizada = normalizarDataIso(dataIso);
  if (!dataNormalizada) return '';
  const [ano, mes, dia] = dataNormalizada.split('-');
  return `${dia}/${mes}`;
}

function normalizarTextoNotificacao(valor) {
  return String(valor || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

function obterTipoNotificacao(atividade) {
  const tipo = normalizarTextoNotificacao(atividade?.tipo);
  return ['prova', 'teste', 'projeto', 'tarefa', 'evento'].includes(tipo)
    ? tipo
    : 'tarefa';
}

function formatarDisciplinaNotificacao(valor) {
  const texto = String(valor || 'GERAL').trim().toLocaleLowerCase('pt-BR');
  return texto.replace(/(^|[\s-])([a-záàâãéèêíïóôõöúç])/giu, (_, inicio, letra) => {
    return inicio + letra.toLocaleUpperCase('pt-BR');
  });
}

function limitarTextoNotificacao(valor, limite) {
  const texto = String(valor || '').replace(/\s+/g, ' ').trim();
  if (texto.length <= limite) return texto;
  return texto.slice(0, Math.max(0, limite - 1)).trimEnd() + '…';
}

function criarTextoNotificacao(atividade, evento, opcoes = {}) {
  const tipo = obterTipoNotificacao(atividade);
  const prioridade = atividade.prioridade || (atividade.local === 'casa' ? 'alta' : 'baixa');
  const disciplina = formatarDisciplinaNotificacao(atividade.nome_area || atividade.area);
  const personalizado = opcoes.tagTurma || (TIPO_TURMA.test(atividade.tipo) &&
    (atividade.tipos_atividade?.nome_curto || atividade.tipos_atividade?.nome));
  const periodo = item => formatarDataCurta(item.data) + (item.data_fim ? ' a ' + formatarDataCurta(item.data_fim) : '');
  const descricao = limitarTextoNotificacao(
    atividade.descricao_titulo || 'Sem título',
    90
  );

  const titulosPublicacao = {
    prova: 'Nova prova',
    evento: 'Novo evento',
    teste: 'Novo teste',
    projeto: 'Novo projeto',
    tarefa: 'Nova tarefa',
  };

  const titulosAlteracao = {
    prova: 'Data da prova alterada',
    evento: 'Data do evento alterada',
    teste: 'Data do teste alterada',
    projeto: 'Data do projeto alterada',
    tarefa: 'Data da tarefa alterada',
  };

  const titulosCancelamento = {
    prova: 'Prova cancelada',
    evento: 'Evento cancelado',
    teste: 'Teste cancelado',
    projeto: 'Projeto cancelado',
    tarefa: 'Tarefa cancelada',
  };

  const titulosAmanha = {
    prova: 'Prova amanhã',
    evento: 'Evento amanhã',
    teste: 'Teste amanhã',
    projeto: 'Projeto para amanhã',
    tarefa: 'Tarefa para amanhã',
  };

  let titulo;
  let dataTexto = periodo(atividade);

  if (evento === 'publicacao') {
    titulo = personalizado || titulosPublicacao[tipo];
  } else if (evento === 'prova-3-dias') {
    titulo = (personalizado || 'Prova') + ' em 3 dias';
  } else if (evento === 'lembrete-1-dia') {
    titulo = personalizado ? personalizado + ' amanhã' : titulosAmanha[tipo];
  } else if (evento === 'alteracao-data') {
    titulo = personalizado ? 'Data alterada • ' + personalizado : titulosAlteracao[tipo];
    dataTexto = periodo(opcoes.anterior) + " → " + periodo(atividade);
  } else {
    titulo = personalizado ? 'Cancelamento • ' + personalizado : titulosCancelamento[tipo];
  }

  return {
    titulo: `${titulo} • prioridade ${prioridade}`,
    subtitulo: `${disciplina} — ${descricao} • ${dataTexto}`,
  };
}

async function listarInscricoesDaSala(salaId) {
  const { data, error } = await supabase
    .from('notificacoes_inscricoes')
    .select('id, endpoint, p256dh, auth')
    .eq('sala_id', salaId);

  if (error) throw error;
  return data || [];
}

async function removerInscricaoExpirada(id) {
  const { error } = await supabase
    .from('notificacoes_inscricoes')
    .delete()
    .eq('id', id);

  if (error) {
    console.error('[notificacoes] Falha ao remover inscrição expirada:', error.message);
  }
}

async function enviarNotificacaoDaAtividade(atividade, evento, opcoes = {}) {
  if (!notificacoesConfiguradas) return { enviadas: 0, falhas: 0 };

  const salaId = Number(atividade.sala_id);
  if (!Number.isInteger(salaId) || salaId <= 0) {
    return { enviadas: 0, falhas: 0 };
  }

  const inscricoes = await listarInscricoesDaSala(salaId);
  if (inscricoes.length === 0) return { enviadas: 0, falhas: 0 };

  if (TIPOS_GERAIS.has(atividade.tipo)) {
    const {data} = await supabase.from('tipos_atividade').select('nome_curto')
      .eq('sala_id', salaId).eq('tipo_base', atividade.tipo).maybeSingle();
    if (data?.nome_curto && data.nome_curto !== atividade.tipo) opcoes = {...opcoes, tagTurma: data.nome_curto};
  }
  const texto = criarTextoNotificacao(atividade, evento, opcoes);
  const atividadeId = String(atividade.id);
  const parametros = new URLSearchParams({atividade: atividadeId, sala: String(salaId)});
  const ocorrencia = Recorrencia.regra(atividade).tipo ? atividade.data : undefined;
  if (ocorrencia) parametros.set('ocorrencia', ocorrencia);
  const payload = JSON.stringify({
    title: texto.titulo,
    body: texto.subtitulo,
    icon: '/icons/notificacao-192.png',
    tag: `atividade-${atividadeId}`,
    data: {
      atividadeId,
      salaId,
      ocorrencia,
      url: '/?' + parametros,
    },
  });

  const resultados = await Promise.allSettled(inscricoes.map(async inscricao => {
    try {
      await webpush.sendNotification({
        endpoint: inscricao.endpoint,
        keys: {
          p256dh: inscricao.p256dh,
          auth: inscricao.auth,
        },
      }, payload, {
        TTL: 24 * 60 * 60,
        urgency: 'normal',
      });

      return true;
    } catch (erro) {
      if (erro?.statusCode === 404 || erro?.statusCode === 410) {
        await removerInscricaoExpirada(inscricao.id);
        return false;
      }

      throw erro;
    }
  }));

  let enviadas = 0;
  let falhas = 0;

  resultados.forEach(resultado => {
    if (resultado.status === 'fulfilled' && resultado.value) {
      enviadas += 1;
    } else {
      falhas += 1;
      if (resultado.status === 'rejected') {
        console.error('[notificacoes] Falha no envio:', resultado.reason?.message || resultado.reason);
      }
    }
  });

  return { enviadas, falhas };
}

async function registrarEventoUnico(atividadeId, evento, dataReferencia) {
  const { error } = await supabase
    .from('notificacoes_eventos')
    .insert([{
      atividade_id: String(atividadeId),
      evento,
      data_referencia: dataReferencia,
    }]);

  if (!error) return true;
  if (error.code === '23505') return false;
  throw error;
}

async function eventoFoiRegistrado(atividadeId, evento, dataReferencia) {
  let query = supabase
    .from('notificacoes_eventos')
    .select('id')
    .eq('atividade_id', String(atividadeId))
    .eq('evento', evento)
    .limit(1);

  if (dataReferencia) query = query.eq('data_referencia', dataReferencia);

  const { data, error } = await query;
  if (error) throw error;
  return Array.isArray(data) && data.length > 0;
}

async function marcarAtividadeAnunciada(atividade) {
  const data = normalizarDataIso(atividade.data);
  if (!data) return;

  try {
    await registrarEventoUnico(atividade.id, 'anuncio', data);
  } catch (erro) {
    console.error('[notificacoes] Falha ao registrar anúncio:', erro.message);
  }
}

function deveNotificarPublicacao(atividade) {
  const dataAtividade = normalizarDataIso(atividade.data);
  if (!dataAtividade) return false;

  const hoje = obterPartesDataHoraBrasil().data;
  if (dataAtividade < hoje) return false;

  if (dataAtividade === hoje && atividade.prioridade === 'baixa') return false;

  return true;
}

function atividadeParaAviso(item, hoje) {
  if (!Recorrencia.regra(item).tipo) return item;
  return Recorrencia.proxima(item, Recorrencia.dia(hoje), false);
}

async function processarPublicacaoAtividade(item) {
  const hoje = obterPartesDataHoraBrasil().data;
  const atividade = atividadeParaAviso(item, hoje);
  if (!atividade) return;

  try {
    await registrarEventoUnico(atividade.id, 'publicacao', hoje);
  } catch (erro) {
    console.error('[notificacoes] Falha ao registrar publicação:', erro.message);
  }

  if (!deveNotificarPublicacao(atividade)) return;

  await marcarAtividadeAnunciada(atividade);
  await enviarNotificacaoDaAtividade(atividade, 'publicacao');
}

async function processarAlteracaoData(anterior, atual) {
  const hoje = obterPartesDataHoraBrasil().data;
  const atividadeAtual = atividadeParaAviso(atual, hoje);
  if (!atividadeAtual) return;
  const atividadeAnterior = atividadeParaAviso(anterior, hoje) || anterior;
  const dataAnterior = normalizarDataIso(atividadeAnterior.data);
  const dataAtual = normalizarDataIso(atividadeAtual.data);

  if (!dataAnterior || !dataAtual || (dataAnterior === dataAtual && atividadeAnterior.data_fim === atividadeAtual.data_fim)) return;

  if (dataAtual < hoje) return;

  await marcarAtividadeAnunciada(atividadeAtual);
  await enviarNotificacaoDaAtividade(atividadeAtual, 'alteracao-data', {
    anterior: atividadeAnterior,
  });
}

async function processarCancelamentoAtividade(item, atividadeAnunciada) {
  const hoje = obterPartesDataHoraBrasil().data;
  const atividade = atividadeParaAviso(item, hoje);
  if (!atividade) return;
  const dataAtividade = normalizarDataIso(atividade.data);
  if (!dataAtividade) return;

  if (dataAtividade < hoje) return;

  const deveAvisar = dataAtividade > hoje || atividadeAnunciada;
  if (!deveAvisar) return;

  await enviarNotificacaoDaAtividade(atividade, 'cancelamento');
}

async function limparEventosDaAtividade(atividadeId) {
  const { error } = await supabase
    .from('notificacoes_eventos')
    .delete()
    .eq('atividade_id', String(atividadeId));

  if (error) {
    console.error('[notificacoes] Falha ao limpar eventos:', error.message);
  }
}

let processamentoLembretesEmAndamento = false;
let dataUltimaLimpezaEventos = null;

async function enviarLembreteUnico(atividade, evento, hoje) {
  if (await eventoFoiRegistrado(atividade.id, 'publicacao', hoje)) return;

  const reservado = await registrarEventoUnico(atividade.id, evento, hoje);
  if (!reservado) return;

  await marcarAtividadeAnunciada(atividade);
  await enviarNotificacaoDaAtividade(atividade, evento);
}

async function* atividadesParaLembrete(amanha, daquiTresDias) {
  // O ano cadastrado pode estar no futuro. Só avisamos ocorrências de amanhã ou em três dias.
  const filtro = [
    `data.in.(${amanha},${daquiTresDias})`,
    `and(data.lte.${daquiTresDias},or(descricao_detalhes.ilike.*!semanal*,descricao_detalhes.ilike.*!mensal*))`,
    'descricao_detalhes.ilike.*!anual*',
  ].join(',');
  const referencia = Recorrencia.dia(amanha);
  const lote = 500;
  for (let inicio = 0; ; inicio += lote) {
    const {data, error} = await supabase.from('atividades').select(CAMPOS_AVISO)
      .or(filtro).order('id').range(inicio, inicio + lote - 1);
    if (error) throw error;
    for (const item of data) {
      const atividade = Recorrencia.proxima(item, referencia, false);
      if (atividade && (atividade.data === amanha || atividade.data === daquiTresDias)) yield atividade;
    }
    if (data.length < lote) break;
  }
}

async function processarLembretesAgendados() {
  if (!notificacoesConfiguradas || processamentoLembretesEmAndamento) return;

  const agoraBrasil = obterPartesDataHoraBrasil();
  if (agoraBrasil.hora < 18) return;

  processamentoLembretesEmAndamento = true;

  try {
    const hoje = agoraBrasil.data;
    const amanha = adicionarDiasDataIso(hoje, 1);
    const daquiTresDias = adicionarDiasDataIso(hoje, 3);

    for await (const atividade of atividadesParaLembrete(amanha, daquiTresDias)) {
      const dataAtividade = normalizarDataIso(atividade.data);
      const tipo = obterTipoNotificacao(atividade);

      if (dataAtividade === daquiTresDias && tipo === 'prova') {
        await enviarLembreteUnico(atividade, 'prova-3-dias', hoje);
      }

      if (dataAtividade === amanha) {
        await enviarLembreteUnico(atividade, 'lembrete-1-dia', hoje);
      }
    }

    if (dataUltimaLimpezaEventos !== hoje) {
      dataUltimaLimpezaEventos = hoje;
      const limite = adicionarDiasDataIso(hoje, -45);
      const { error: erroLimpeza } = await supabase
        .from('notificacoes_eventos')
        .delete()
        .lt('data_referencia', limite);

      if (erroLimpeza) {
        console.error('[notificacoes] Falha na limpeza de eventos:', erroLimpeza.message);
      }
    }
  } catch (erro) {
    console.error('[notificacoes] Falha ao processar lembretes:', erro.message);
  } finally {
    processamentoLembretesEmAndamento = false;
  }
}

// Determina Content-Type pelo tipo de arquivo
function obterMimeTypePorExtensao(ext) {
  const types = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.svg': 'image/svg+xml',
    '.ttf': 'font/ttf',
    '.ico': 'image/x-icon'
  };
  return types[ext] || 'application/octet-stream';
}

// Descobre o endereço público usado nos metadados, robots.txt e sitemap.
// Na hospedagem, SITE_URL pode ser definido como https://seu-dominio.com.br.
function obterUrlPublica(req) {
  const urlConfigurada = String(process.env.SITE_URL || '').trim();

  if (urlConfigurada) {
    try {
      const url = new URL(urlConfigurada);

      if (url.protocol === 'http:' || url.protocol === 'https:') {
        return url.toString().replace(/\/+$/, '');
      }
    } catch (_) {}
  }

  const protocoloEncaminhado = String(req.headers['x-forwarded-proto'] || '')
    .split(',')[0]
    .trim();

  const protocolo =
    protocoloEncaminhado === 'http' || protocoloEncaminhado === 'https'
      ? protocoloEncaminhado
      : (req.socket.encrypted || process.env.NODE_ENV === 'production' ? 'https' : 'http');

  const host = String(
    req.headers['x-forwarded-host'] ||
    req.headers.host ||
    `localhost:${PORT}`
  ).split(',')[0].trim();

  if (!/^[a-z0-9.-]+(?::\d+)?$/i.test(host)) {
    return `http://localhost:${PORT}`;
  }

  return `${protocolo}://${host}`;
}

function escaparXml(valor) {
  return String(valor)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function servirRobotsTxt(req, res) {
  const urlPublica = obterUrlPublica(req);
  const conteudo = [
    'User-agent: *',
    'Allow: /',
    'Disallow: /api/',
    '',
    `Sitemap: ${urlPublica}/sitemap.xml`,
    '',
  ].join('\n');

  res.writeHead(200, {
    'Content-Type': 'text/plain; charset=utf-8',
    'Cache-Control': 'public, max-age=3600',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(conteudo);
}

function servirSitemapXml(req, res) {
  const urlPublica = obterUrlPublica(req);
  let ultimaAlteracao = new Date().toISOString().slice(0, 10);

  try {
    ultimaAlteracao = fs
      .statSync(path.join(RAIZ, 'index.html'))
      .mtime
      .toISOString()
      .slice(0, 10);
  } catch (_) {}

  const conteudo = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    '  <url>',
    `    <loc>${escaparXml(`${urlPublica}/`)}</loc>`,
    `    <lastmod>${ultimaAlteracao}</lastmod>`,
    '  </url>',
    '</urlset>',
    '',
  ].join('\n');

  res.writeHead(200, {
    'Content-Type': 'application/xml; charset=utf-8',
    'Cache-Control': 'public, max-age=3600',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(conteudo);
}

// Apenas recursos do aplicativo. Código do servidor, banco e testes ficam privados.
const RECURSO_PUBLICO = /^\/(?:index\.html|google[a-f0-9]+\.html|manifest\.json|Vexa\.ttf|(?!server\.js$)[a-z0-9-]+\.(?:js|css)|(?:icons|minecraft-texturas)\/[\w-]+\.png|anexos-guia\/[\w-]+\.(?:png|pdf|docx|xlsx|pptx))$/;

// Serve arquivos estáticos (HTML/CSS/JS) da pasta
function servirArquivoEstatico(req, res) {
  const caminhoOriginal = req.url.split('?')[0];
  let urlPath = caminhoOriginal === '/' ? '/index.html' : caminhoOriginal;
  if(/^\/(?:material|calendario|atividades-proximas|carga-horaria|drives|plataformas|configuracoes)(?:-[a-zA-Z0-9-]+)?\/?$/.test(urlPath))urlPath='/index.html';

  if (urlPath === '/robots.txt') {
    return servirRobotsTxt(req, res);
  }

  if (urlPath === '/sitemap.xml') {
    return servirSitemapXml(req, res);
  }

  if (!RECURSO_PUBLICO.test(urlPath)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('Acesso não permitido.');
  }

  const filePath = path.join(RAIZ, urlPath);
  const ext = path.extname(filePath).toLowerCase();

  fs.readFile(filePath, (err, content) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('Arquivo não encontrado: ' + urlPath);
    }
    const headers = {
      'Content-Type': obterMimeTypePorExtensao(ext)
    };

    let conteudoFinal = content;

    if (urlPath === '/index.html') {
      conteudoFinal = Buffer.from(
        content
          .toString('utf8')
          .replaceAll('__URL_PUBLICA__', obterUrlPublica(req)),
        'utf8'
      );
    }

    if (urlPath === '/sw.js') {
      headers['Cache-Control'] = 'no-store, no-cache, must-revalidate';
      headers['Pragma'] = 'no-cache';
      headers['Expires'] = '0';
    }

    if (
      urlPath === '/index.html' ||
      urlPath === '/index.css' ||
      urlPath === '/index.js'
    ) {
      headers['Cache-Control'] = 'no-cache, must-revalidate';
    }

    res.writeHead(200, headers);
    res.end(conteudoFinal);
  });
}

function linkDriveValido(valor) {
  if (typeof valor !== 'string' || !/^https?:\/\/[^/?#\\]/i.test(valor) || /[\s\\]/.test(valor)) return false;
  try {
    const host = new URL(valor).hostname;
    return !!host && !host.startsWith('.') && !host.includes('..');
  } catch {
    return false;
  }
}

// Limpa nome do arquivo (sem caminho e sem acentos)
function limparNomeArquivo(nome) {
  const base = path.basename(nome || 'arquivo');
  return base
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\w.\-]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');
}

// Servidor HTTP
const server = http.createServer(async (req, res) => {
  const urlPath = (req.url || '').split('?')[0];

  // --- API: login da sala (POST /api/sala/login)
  if (req.method === 'POST' && urlPath === '/api/sala/login') {
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', async () => {
      try {
        const { codigo, sala_id } = JSON.parse(body);
        if (!codigo) {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          return res.end(JSON.stringify({ error: 'Código obrigatório' }));
        }
        const { data, error } = await supabase
          .from('salas')
          .select('id, nome, codigo')
          .eq('codigo', codigo.trim())
          .maybeSingle();
        if (error) {
          res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
          return res.end(JSON.stringify({ error: error.message }));
        }
        if (!data) {
          res.writeHead(401, { 'Content-Type': 'application/json; charset=utf-8' });
          return res.end(JSON.stringify({ error: 'Código inválido' }));
        }
        if (sala_id != null && Number(sala_id) !== Number(data.id)) {
          return responderJson(res, 403, { error: 'Código da sala da atividade incorreto.' });
        }
        try {
          await revogarSessao(req);
        } catch {
          return falhaSessao(res);
        }
        res.setHeader('Set-Cookie', cookieAdmin());
        return responderJson(res, 200, { id: data.id, nome: data.nome, codigo: data.codigo });
      } catch (e) {
        res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({ error: 'JSON inválido: ' + e.message }));
      }
    });
    return;
  }

  // --- API: login do representante/admin (POST /api/login)
  if (req.method === 'POST' && urlPath === '/api/login') {
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', async () => {
      try {
        const { username, senha, sala_id } = JSON.parse(body);

        if (!username) {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          return res.end(JSON.stringify({ error: 'usuario_nao_encontrado' }));
        }

        const { data, error } = await supabase
          .from('usuarios')
          .select('id, username, senha_hash, role, sala_id')
          .eq('username', username.trim())
          .single();

        if (error || !data) {
          res.writeHead(401, { 'Content-Type': 'application/json; charset=utf-8' });
          return res.end(JSON.stringify({ error: 'usuario_nao_encontrado' }));
        }

        if (!senha) {
          res.writeHead(401, { 'Content-Type': 'application/json; charset=utf-8' });
          return res.end(JSON.stringify({ error: 'senha_incorreta' }));
        }

        const hashDoBanco = String(data.senha_hash).trim();
        const senhaValida = bcrypt.compareSync(senha, hashDoBanco);

        if (!senhaValida) {
          res.writeHead(401, { 'Content-Type': 'application/json; charset=utf-8' });
          return res.end(JSON.stringify({ error: 'senha_incorreta' }));
        }

        const salaIdUsuario = Number(data.sala_id);
        const salaIdAtual = Number(sala_id);

        if (!Number.isSafeInteger(salaIdAtual) || salaIdAtual <= 0 || data.sala_id == null ||
            (salaIdUsuario !== 0 && salaIdUsuario !== salaIdAtual)) {
          res.writeHead(401, { 'Content-Type': 'application/json; charset=utf-8' });
          return res.end(JSON.stringify({ error: 'usuario_nao_encontrado' }));
        }

        try {
          await iniciarSessao(req, res, data, salaIdAtual);
        } catch {
          return falhaSessao(res);
        }
        return responderJson(res, 200, {
          id: data.id, username: data.username, role: data.role, sala_id: salaIdAtual,
        });

      } catch (e) {
        res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({ error: 'JSON inválido: ' + e.message }));
      }
    });
    return;
  }

  if (req.method === 'POST' && urlPath === '/api/sessao') {
    const salaId = Number(new URL(req.url, 'http://localhost').searchParams.get('sala_id'));
    if (!Number.isSafeInteger(salaId) || salaId <= 0) {
      return responderJson(res, 400, { error: 'Sala inválida.' });
    }
    try {
      const sessao = await obterSessaoAdmin(req, salaId);
      if (!sessao?.usuarios) return responderJson(res, 200, { usuario: null });
      res.setHeader('Set-Cookie', cookieAdmin(tokenAdmin(req)));
      return responderJson(res, 200, { usuario: { ...sessao.usuarios, sala_id: sessao.sala_id } });
    } catch {
      return falhaSessao(res);
    }
  }

  if (req.method === 'POST' && urlPath === '/api/logout') {
    try {
      await revogarSessao(req);
      res.setHeader('Set-Cookie', cookieAdmin());
      return responderJson(res, 200, { ok: true });
    } catch {
      return falhaSessao(res);
    }
  }

  // --- API: configuração pública das notificações
  if (req.method === 'GET' && urlPath === '/api/notificacoes/config') {
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    });

    return res.end(JSON.stringify({
      disponivel: notificacoesConfiguradas,
      publicKey: notificacoesConfiguradas ? VAPID_PUBLIC_KEY : null,
    }));
  }

  // --- API: acionada diariamente pelo pg_cron do Supabase às 18:00
  if (
    req.method === 'POST' &&
    urlPath === '/api/notificacoes/processar-lembretes'
  ) {
    const autorizacao = String(req.headers.authorization || '');
    const tokenRecebido = autorizacao.startsWith('Bearer ')
      ? autorizacao.slice(7)
      : '';
    const recebido = Buffer.from(tokenRecebido);
    const esperado = Buffer.from(NOTIFICACOES_CRON_SECRET);
    const autorizado = Boolean(
      NOTIFICACOES_CRON_SECRET &&
      recebido.length === esperado.length &&
      crypto.timingSafeEqual(recebido, esperado)
    );

    if (!autorizado) {
      res.writeHead(401, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ error: 'Não autorizado' }));
    }

    await processarLembretesAgendados();

    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    });
    return res.end(JSON.stringify({ ok: true }));
  }

  // --- API: vincular este navegador à sala atual
  if (req.method === 'POST' && urlPath === '/api/notificacoes/inscricao') {
    try {
      if (!notificacoesConfiguradas) {
        res.writeHead(503, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({ error: 'Notificações indisponíveis' }));
      }

      const corpo = await lerCorpoJson(req);
      const salaId = Number(corpo.sala_id);
      const codigo = String(corpo.codigo || '').trim();
      const inscricao = corpo.subscription || {};
      const endpoint = String(inscricao.endpoint || '').trim();
      const p256dh = String(inscricao.keys?.p256dh || '').trim();
      const auth = String(inscricao.keys?.auth || '').trim();

      if (
        !Number.isInteger(salaId) ||
        salaId <= 0 ||
        !codigo ||
        !endpoint.startsWith('https://') ||
        endpoint.length > 4096 ||
        !p256dh ||
        !auth
      ) {
        res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({ error: 'Inscrição inválida' }));
      }

      const { data: sala, error: erroSala } = await supabase
        .from('salas')
        .select('id')
        .eq('id', salaId)
        .eq('codigo', codigo)
        .maybeSingle();

      if (erroSala) throw erroSala;

      if (!sala) {
        res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({ error: 'Sala não autorizada' }));
      }

      const agora = new Date().toISOString();
      const { error } = await supabase
        .from('notificacoes_inscricoes')
        .upsert([{
          endpoint,
          p256dh,
          auth,
          sala_id: salaId,
          atualizado_em: agora,
        }], {
          onConflict: 'endpoint',
        });

      if (error) throw error;

      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      return res.end(JSON.stringify({ ok: true }));
    } catch (erro) {
      res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ error: erro.message }));
    }
  }

  // --- API: remover a inscrição deste navegador
  if (req.method === 'POST' && urlPath === '/api/notificacoes/desativar') {
    try {
      const corpo = await lerCorpoJson(req);
      const endpoint = String(corpo.endpoint || '').trim();

      if (!endpoint || endpoint.length > 4096) {
        res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({ error: 'Endpoint inválido' }));
      }

      const { error } = await supabase
        .from('notificacoes_inscricoes')
        .delete()
        .eq('endpoint', endpoint);

      if (error) throw error;

      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      return res.end(JSON.stringify({ ok: true }));
    } catch (erro) {
      res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ error: erro.message }));
    }
  }

  const metodoProtegido = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method);

  if (metodoProtegido) {
    try {
      req.sessaoAdmin = await obterSessaoAdmin(req);
      if (!req.sessaoAdmin) return responderJson(res, 401, { error: 'Não autorizado' });
    } catch {
      return falhaSessao(res);
    }
  }

  // --- API: gerar link temporário para um anexo (GET /api/anexo?path=...)
  if (req.method === 'GET' && urlPath === '/api/anexo') {
    try {
      const u = new URL(req.url, `http://localhost:${PORT}`);
      const filePath = u.searchParams.get('path');
      if (!filePath) {
        res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({ error: 'Parâmetro "path" é obrigatório' }));
      }
      const { data, error } = await supabase
        .storage
        .from(BUCKET)
        .createSignedUrl(filePath, 120);
      if (error) {
        res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({ error: error.message }));
      }
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ url: data.signedUrl }));
    } catch (e) {
      res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ error: e.message }));
    }
  }

  if (req.method === 'POST' && urlPath === '/api/tipos-atividade') {
    return salvarTipoTurma(req, res);
  }
  if (req.method === 'PUT' && urlPath.startsWith('/api/tipos-atividade/')) {
    return salvarTipoTurma(req, res, urlPath.slice('/api/tipos-atividade/'.length));
  }

  // O catálogo inclui também os tipos criados e ainda sem atividades.
  if (req.method === 'GET' && urlPath === '/api/atividades') {
    try {
      const params = new URL(req.url, 'http://localhost').searchParams;
      const salaId = Number(params.get('sala_id'));
      const incluirCatalogo = params.get('catalogo') === '1';
      if ((incluirCatalogo || params.has('sala_id')) && (!Number.isSafeInteger(salaId) || salaId < 1)) {
        return responderJson(res, 400, { error: 'Informe uma turma válida.' });
      }
      let query = supabase.from('atividades').select('*, professores(nome)');
      if (salaId) query = query.eq('sala_id', salaId);
      const [lista, tipos, areas] = await Promise.all([
        query,
        incluirCatalogo && supabase.from('tipos_atividade').select(CAMPOS_TIPO)
          .eq('sala_id', salaId).order('nome'),
        incluirCatalogo && supabase.from('areas_conhecimento').select('codigo').order('ordem'),
      ]);
      if (lista.error || tipos.error || areas.error) {
        return responderJson(res, 500, { error: 'Não foi possível consultar as atividades.' });
      }
      const atividades = (lista.data || []).map(({ professores, autor_entrada, ...item }) => ({
        ...item,
        ...areaParaCliente(item),
        professor: professores?.nome ?? null,
        descricao_detalhes: incluirCatalogo ? detalhesParaCliente(item) : item.descricao_detalhes,
      }));
      if (!incluirCatalogo) return responderJson(res, 200, atividades);
      return responderJson(res, 200, {
        atividades, tipos: tipos.data.map(tipoParaCliente), areas: areas.data.map(area => area.codigo),
      });
    } catch {
      return responderJson(res, 500, { error: 'Não foi possível carregar o calendário.' });
    }
  }

  // --- API: listar grade de aulas (GET /api/grade-aulas)
  if (req.method === 'GET' && urlPath === '/api/grade-aulas') {
    try {
      const u = new URL(req.url, `http://localhost:${PORT}`);
      const salaId = u.searchParams.get('sala_id');
      let query = supabase
        .from('grade_aulas')
        .select('sala_id, dia_semana, posicao, professor_id, prefixo_autor, area, nome_area, cores_area, professores(nome), salas(nome)')
        .order('dia_semana')
        .order('posicao');
      if (salaId) query = query.eq('sala_id', parseInt(salaId, 10));
      const { data, error } = await query;
      if (error) {
        res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({ error: error.message }));
      }
      // Resolve professor_id → professor (nome) para compatibilidade com o front-end
      const resultado = (data || []).map(r => ({
        sala_id:      r.sala_id,
        sala_nome:    r.salas?.nome ?? null,
        dia_semana:   r.dia_semana,
        posicao:      r.posicao,
        ...areaParaCliente(r),
        professor_id: r.professor_id,
        professor:    r.professores?.nome ?? null,
        prefixo_autor: r.prefixo_autor,
      }));
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify(resultado));
    } catch (e) {
      res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ error: e.message }));
    }
  }

  // plataformas de cada sala. as escritas já passam pela sessão administrativa.
  const plataforma = urlPath.match(/^\/api\/plataformas(?:\/(portal-[\da-f-]+))?$/);
  if (plataforma) {
    const id = plataforma[1];
    const colunas = 'id,nome,descricao,link,area,nome_area,cores_area,arquivado';
    const paraCliente = item => ({
      id:item.id, nome:item.nome, descricao:item.descricao, link:item.link, arquivado:item.arquivado, ...areaParaCliente(item),
    });
    const falha = () => responderJson(res, 500, {error: 'não foi possível atualizar as plataformas'});
    try {
      if (req.method === 'GET' && !id) {
        const sala = Number(new URL(req.url, 'http://localhost').searchParams.get('sala_id'));
        if (!Number.isSafeInteger(sala) || sala <= 0) return responderJson(res, 400, {error: 'sala inválida'});
        const {data, error} = await supabase.from('plataformas').select(colunas)
          .eq('sala_id', sala).order('criado_em').order('id');
        if (error) return falha();
        return responderJson(res, 200, data.map(paraCliente));
      }
      const apagar = req.method === 'DELETE';
      if (!(id ? apagar || req.method === 'PUT' : req.method === 'POST')) {
        return responderJson(res, 405, {error: 'método inválido'});
      }
      const campos = apagar ? {} : await lerCorpoJson(req);
      const sala_id = salaAutorizada(req, campos.sala_id);
      if (!sala_id) return responderJson(res, 403, {error: 'sala não autorizada'});
      const tabela = supabase.from('plataformas');
      let operacao;
      if (apagar) {
        operacao = tabela.delete();
      } else {
        const nome = typeof campos.nome === 'string' ? campos.nome.trim().replace(/\s+/g, ' ') : '';
        const descricao = typeof campos.descricao === 'string' ? campos.descricao.trim() : '';
        const link = typeof campos.link === 'string' ? campos.link.trim() : '';
        if (!nome || nome.length > 60 || !descricao || descricao.length > 100 || !linkDriveValido(link) ||
            link.length > 2048 || new URL(link).username || new URL(link).password) {
          return responderJson(res, 400, {error: 'confira o nome, a descrição e o endereço'});
        }
        const dados = {nome, descricao, link, nome_area:null, cores_area:null, ...camposArea(campos), ...camposArquivamento(campos)};
        operacao = id ? tabela.update(dados) : tabela.insert({...dados, sala_id});
      }
      if (id) operacao = operacao.eq('sala_id', sala_id).eq('id', id);
      const {data, error} = await operacao.select(colunas).maybeSingle();
      if (error) return falha();
      if (!data) return responderJson(res, 404, {error: 'plataforma não encontrada nesta sala'});
      return responderJson(res, id ? 200 : 201, apagar ? {ok:true} : paraCliente(data));
    } catch {
      return responderJson(res, 400, {error: 'dados de plataforma inválidos'});
    }
  }

  // --- API: listar drives (GET /api/drives)
  if (req.method === 'GET' && urlPath === '/api/drives') {
    try {
      const u = new URL(req.url, `http://localhost:${PORT}`);
      const salaId = u.searchParams.get('sala_id');
      let query = supabase
        .from('drives')
        .select('id, area, nome_area, cores_area, professor_id, prefixo_autor, link, arquivado, professores(nome)')
        .order('area').order('id');
      if (salaId) query = query.eq('sala_id', parseInt(salaId, 10));
      const { data, error } = await query;
      if (error) {
        res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({ error: error.message }));
      }
      // Resolve professor_id → professor (nome) para compatibilidade com o front-end
      const resultado = (data || []).map(d => ({
        id:           d.id,
        ...areaParaCliente(d),
        link:         d.link,
        arquivado:    d.arquivado,
        professor_id: d.professor_id,
        professor:    d.professores?.nome ?? null,
        prefixo_autor: d.prefixo_autor,
      }));
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify(resultado));
    } catch (e) {
      res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ error: e.message }));
    }
  }


  // Horários e drives compartilham a área personalizada e o autor.
  const gravarHorario = req.method === 'PUT' && urlPath === '/api/grade-aulas';
  const criarDrive = req.method === 'POST' && urlPath === '/api/drives';
  const editarDrive = req.method === 'PUT' && urlPath.startsWith('/api/drives/');
  if (gravarHorario || criarDrive || editarDrive) {
    try {
      const campos = await lerCorpoJson(req);
      const sala_id = salaAutorizada(req, campos.sala_id);
      if (!sala_id) return responderJson(res, 403, {error: 'Sala não autorizada'});
      const valores = camposArea(campos);
      Object.assign(valores, await camposAutor(campos, editarDrive));
      if (gravarHorario) {
        const {dia_semana, posicao} = campos;
        if (!Number.isInteger(dia_semana) || dia_semana < 1 || dia_semana > 5 ||
            !Number.isInteger(posicao) || posicao < 1 || posicao > 6) {
          return responderJson(res, 400, {error: 'Horário inválido.'});
        }
        const {error} = await supabase.from('grade_aulas').upsert(
          {sala_id, dia_semana, posicao, ...valores},
          {onConflict: 'sala_id,dia_semana,posicao'}
        );
        if (error) return responderJson(res, 500, {error: 'Não foi possível salvar o horário.'});
        return responderJson(res, 200, {ok: true});
      }

      if (!linkDriveValido(campos.link)) return responderJson(res, 400, {error: 'Endereço de drive inválido.'});
      valores.link = campos.link;
      Object.assign(valores, camposArquivamento(campos));
      const drives = supabase.from('drives');
      const query = criarDrive
        ? drives.insert({...valores, sala_id})
        : drives.update(valores).eq('id', urlPath.split('/').pop()).eq('sala_id', sala_id);
      const {data, error} = await query
        .select('id, area, nome_area, cores_area, professor_id, prefixo_autor, link, arquivado, criado_em, sala_id').maybeSingle();
      if (error) return responderJson(res, 500, {error: 'Não foi possível salvar o drive.'});
      if (!data) return responderJson(res, 404, {error: 'Drive não encontrado nesta sala'});
      return responderJson(res, 200, criarDrive ? data : {ok: true});
    } catch (e) {
      return responderJson(res, 400, {error: e.message});
    }
  }

  // --- API: apagar drive (DELETE /api/drives/:id)
  if (req.method === 'DELETE' && urlPath.startsWith('/api/drives/')) {
    try {
      const id = urlPath.split('/').pop();

      let query = supabase
        .from('drives')
        .delete()
        .eq('id', id);

      query = restringirQueryASala(query, req);

      const { data, error } = await query
        .select('id')
        .maybeSingle();

      if (error) {
        res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({ error: error.message }));
      }

      if (!data) {
        res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({ error: 'Drive não encontrado nesta sala' }));
      }

      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ ok: true }));
    } catch (e) {
      res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ error: e.message }));
    }
  }

  // Os nomes são compartilhados. Apenas os vínculos podem criá-los ou removê-los.
  if (urlPath === '/api/professores' || urlPath.startsWith('/api/professores/')) {
    if (req.method !== 'GET') {
      res.setHeader('Allow', 'GET');
      return responderJson(res, 405, {error: 'Edite o campo De na atividade, no drive ou no horário.'});
    }
    if (urlPath !== '/api/professores') return responderJson(res, 404, {error: 'Rota não encontrada.'});
    try {
      const {data, error} = await supabase.from('professores').select('id, nome, ativo, ultimo_prefixo').order('nome');
      if (error) throw error;
      return responderJson(res, 200, data || []);
    } catch {
      return responderJson(res, 500, {error: 'Não foi possível carregar os nomes.'});
    }
  }

  // Arquivos estáticos (HTML, CSS, JS)
  if (req.method === 'GET') {
    return servirArquivoEstatico(req, res);
  }

  // --- API: apagar atividade (DELETE /api/atividades/:id)
  if (req.method === 'DELETE' && urlPath.startsWith('/api/atividades/')) {
    try {
      const id = urlPath.split('/').pop();

      let queryAtividade = supabase
        .from('atividades')
        .select(CAMPOS_AVISO)
        .eq('id', id);

      queryAtividade = restringirQueryASala(queryAtividade, req);

      const { data: atividade, error: erroAtividade } = await queryAtividade
        .maybeSingle();

      if (erroAtividade) {
        res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({ error: erroAtividade.message }));
      }

      if (!atividade) {
        res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({ error: 'Atividade não encontrada nesta sala' }));
      }

      let atividadeAnunciada = false;

      try {
        atividadeAnunciada = await eventoFoiRegistrado(id, 'anuncio');
      } catch (erro) {
        console.error('[notificacoes] Falha ao consultar anúncio:', erro.message);
      }

      let query = supabase
        .from('atividades')
        .delete()
        .eq('id', id);

      query = restringirQueryASala(query, req);

      const { data, error } = await query
        .select('id')
        .maybeSingle();

      if (error) {
        res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({ error: error.message }));
      }

      if (!data) {
        res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({ error: 'Atividade não encontrada nesta sala' }));
      }

      try {
        await processarCancelamentoAtividade(atividade, atividadeAnunciada);
      } catch (erro) {
        console.error('[notificacoes] Falha ao avisar cancelamento:', erro.message);
      }

      await limparEventosDaAtividade(id);

      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ ok: true }));
    } catch (e) {
      res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ error: e.message }));
    }
  }

  // --- API: atualizar anexos de uma atividade (POST /api/atividades/:id/anexos)
  if (req.method === 'POST' && /^\/api\/atividades\/[^/]+\/anexos$/.test(urlPath)) {
    const id = urlPath.split('/')[3];

    let queryAtividade = supabase
      .from('atividades')
      .select('id')
      .eq('id', id);

    queryAtividade = restringirQueryASala(queryAtividade, req);

    const {
      data: atividadePermitida,
      error: erroAtividade,
    } = await queryAtividade.maybeSingle();

    if (erroAtividade) {
      res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ error: erroAtividade.message }));
    }

    if (!atividadePermitida) {
      res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ error: 'Atividade não encontrada nesta sala' }));
    }

    const form = new IncomingForm({ multiples: true, keepExtensions: true, allowEmptyFiles: true, minFileSize: 0 });
    form.parse(req, async (err, fields, files) => {
      if (err) {
        res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({ error: err.message }));
      }
      const get = v => Array.isArray(v) ? v[0] : v;
      let arquivosFinais = [];
      try { arquivosFinais = JSON.parse(get(fields['_anexos_existentes']) || '[]'); } catch(_) {}

      let lista = files['arquivo'];
      if (lista) {
        if (!Array.isArray(lista)) lista = [lista];
        for (const f of lista) {
          if (!f || !f.size || f.size <= 0) continue;
          const nomeOriginal = limparNomeArquivo(f.originalFilename || f.name || 'arquivo');
          const destino = `uploads/${Date.now()}-${nomeOriginal}`;
          let buffer;
          try { buffer = fs.readFileSync(f.filepath || f.path); }
          catch (e) {
            res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
            return res.end(JSON.stringify({ error: 'Erro lendo arquivo: ' + e.message }));
          }
          const { error: upErr } = await supabase.storage.from(BUCKET).upload(destino, buffer, {
            contentType: f.mimetype || 'application/octet-stream', upsert: false,
          });
          if (upErr) {
            res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
            return res.end(JSON.stringify({ error: 'Erro upload: ' + upErr.message }));
          }
          arquivosFinais.push(destino);
        }
      }

      const { error: dbErr } = await supabase.from('atividades').update({
        arquivos: arquivosFinais,
        anexo: arquivosFinais.length > 0,
      }).eq('id', id);
      if (dbErr) {
        res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({ error: dbErr.message }));
      }
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ ok: true }));
    });
    return;
  }

  // --- API: editar atividade (PUT /api/atividades/:id)
  if (req.method === 'PUT' && urlPath.startsWith('/api/atividades/')) {
    try {
      const id = urlPath.split('/').pop();
      const campos = await lerCorpoJson(req, 1024 * 1024);
      const consulta = supabase.from('atividades').select(CAMPOS_AVISO).eq('id', id);
      const {data: anterior, error: erroBusca} = await restringirQueryASala(consulta, req).maybeSingle();
      if (erroBusca) return responderJson(res, 500, {error: 'Erro ao localizar atividade.'});
      if (!anterior) return responderJson(res, 404, {error: 'Atividade não encontrada nesta sala'});

      const valores = camposAtividade(campos, anterior);
      Object.assign(valores, await camposAutor(campos, true));
      const {data, error} = await supabase.from('atividades').update(valores)
        .eq('id', id).eq('sala_id', anterior.sala_id).select(CAMPOS_AVISO).maybeSingle();
      if (error) return responderJson(res, error.code === '23503' ? 400 : 500, {error: 'Erro ao editar atividade.'});
      if (!data) return responderJson(res, 404, {error: 'Atividade não encontrada nesta sala'});
      try {
        await processarAlteracaoData(anterior, data);
      } catch (erro) {
        console.error('[notificacoes] Falha ao avisar alteração de data:', erro.message);
      }
      return responderJson(res, 200, {ok: true});
    } catch (e) {
      return responderJson(res, 400, {error: e.message});
    }
  }

  // --- POST: recebe formulário e grava no Supabase
  if (req.method === 'POST' && urlPath === '/') {
    const form = new IncomingForm({
      multiples: true,
      keepExtensions: true,
      allowEmptyFiles: true,
      minFileSize: 0
    });

    form.parse(req, async (err, fields, files) => {
      if (err) {
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
        return res.end('Erro no formulário: ' + err.message);
      }

      const get = (v) => (Array.isArray(v) ? v[0] : v);

      const campo = nome => get(fields[nome]);
      const sala_id = salaAutorizada(req, campo('sala_id'));
      if (!sala_id) return responderJson(res, 403, {error: 'Sala não autorizada'});
      let novoRegistro;
      try {
        const valores = camposAtividade({
          area: campo('area') ?? AREAS_ANTIGAS[Number(campo('deslizador'))],
          nome_area: campo('nome_area'),
          cor_area: campo('cor_area'),
          tipo: campo('tipo'),
          data: converterDataBrParaIso(campo('dia'), campo('mes'), campo('ano')),
          data_fim: campo('data_fim'),
          prioridade: campo('prioridade') ?? (campo('chave-local') === 'on' ? 'alta' : 'baixa'),
          descricao_titulo: campo('entrada-titulo') || '',
          descricao_detalhes: campo('entrada-detalhes') || '',
        });
        if (TIPO_TURMA.test(valores.tipo)) {
          const {data, error} = await supabase.from('tipos_atividade').select('id')
            .eq('id', valores.tipo).eq('sala_id', sala_id).is('tipo_base', null).maybeSingle();
          if (error) return responderJson(res, 500, {error: 'Erro ao consultar tipo.'});
          if (!data) return responderJson(res, 400, {error: 'Tipo indisponível nesta turma.'});
        }
        const autor = await camposAutor({
          professor: campo('entrada-professor'), professor_id: campo('professor-id'),
          prefixo_autor: campo('prefixo_autor'),
        });
        novoRegistro = {...valores, ...autor, sala_id, anexo: false, arquivos: []};
      } catch (erro) {
        return responderJson(res, 400, {error: erro.message});
      }

      let lista = files['arquivo'];
      if (lista) {
        if (!Array.isArray(lista)) lista = [lista];
        for (const f of lista) {
          if (!f || !f.size || f.size <= 0) continue;

          const caminhoTemp = f.filepath || f.path;
          const nomeOriginal = limparNomeArquivo(f.originalFilename || f.name || 'arquivo');
          const destino = `uploads/${Date.now()}-${nomeOriginal}`;

          let buffer;
          try {
            buffer = fs.readFileSync(caminhoTemp);
          } catch (e) {
            res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
            return res.end('Erro lendo arquivo temporário: ' + e.message);
          }

          const { error: upErr } = await supabase
            .storage
            .from(BUCKET)
            .upload(destino, buffer, {
              contentType: f.mimetype || 'application/octet-stream',
              upsert: false
            });

          if (upErr) {
            res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
            return res.end('Erro upload: ' + upErr.message);
          }

          novoRegistro.anexo = true;
          novoRegistro.arquivos.push(destino);
        }
      }

      const { data: atividadeCriada, error: dbErr } = await supabase
        .from('atividades')
        .insert([novoRegistro])
        .select(CAMPOS_AVISO)
        .single();

      if (dbErr) {
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
        return res.end('Erro banco: ' + dbErr.message);
      }

      try {
        await processarPublicacaoAtividade(atividadeCriada);
      } catch (erro) {
        console.error('[notificacoes] Falha ao avisar publicação:', erro.message);
      }

      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(`
        <h1 style="font-family:sans-serif;color:#1d8b56;text-align:center;margin-top:20vh">
          Salvo no Supabase com arquivo!
        </h1>
        <script>setTimeout(() => location.href = '/', 1500)</script>
      `);
    });
    return;
  }

  res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Método não permitido');
});

server.listen(PORT, () => {
  console.log(`Servidor rodando → http://localhost:${PORT}`);

  if (notificacoesConfiguradas) {
    const inicioLembretes = setTimeout(processarLembretesAgendados, 5000);
    inicioLembretes.unref?.();

    const intervaloLembretes = setInterval(processarLembretesAgendados, 60 * 1000);
    intervaloLembretes.unref?.();
  } else {
    console.warn('[notificacoes] Configure VAPID_PUBLIC_KEY e VAPID_PRIVATE_KEY no Render.');
  }
});


