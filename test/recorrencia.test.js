const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../recorrencia.js');

function atividade(data, comando, data_fim = null) {
  return { id: 7, data, data_fim, descricao_detalhes: comando + '\nConferir o material.' };
}

test('reconhece comandos inteiros nos detalhes e preserva o restante do texto', () => {
  assert.equal(R.frequencia('Anotar !SeMaNaL.'), 'semanal');
  assert.equal(R.frequencia('!anualmente !mensalidade !semanal_2 https://teste.org/!anual'), null);
  assert.equal(R.frequencia('!mensal !anual'), 'mensal');
  assert.equal(R.semComandos('!mensal\n!halloween\nRevisão !MENSAL de conteúdo'), '!halloween\nRevisão de conteúdo');
  assert.equal(R.semComandos('!anual\n !mensal !semanal '), '');
  assert.equal(R.semComandos('Manter  espaços\nem outra linha'), 'Manter  espaços\nem outra linha');
});

test('o ponto sem descrição preserva a repetição e os anexos nas próximas ocorrências', () => {
  const item = { id: 7, data: '2026-12-18', descricao_detalhes: '.', anexo: true, arquivos: ['guia.pdf'] };
  const amanha = R.dia('2026-12-19');
  assert.equal(R.proxima(item, amanha), null);
  for (const [comando, data] of [['!anual', '2027-12-18'], ['!mensal', '2027-01-18'], ['!semanal', '2026-12-25']]) {
    item.descricao_detalhes = '. ' + comando;
    const proxima = R.proxima(item, amanha);
    assert.equal(proxima.data, data);
    assert.equal(proxima.descricao_detalhes, item.descricao_detalhes);
    assert.equal(R.semComandos(proxima.descricao_detalhes), '.');
    assert.deepEqual(R.noDia(item, R.dia(data)).arquivos, item.arquivos);
  }
});

test('uma atividade simples não se repete, e o período termina no último dia inclusive', () => {
  const item = atividade('2026-12-29', '', '2027-01-02');
  assert.equal(R.noDia(item, R.dia('2026-12-28')), null);
  assert.equal(R.noDia(item, R.dia('2026-12-29')), item);
  assert.equal(R.noDia(item, R.dia('2027-01-02')), item);
  assert.equal(R.proxima(item, R.dia('2027-01-03')), null);
  assert.equal(R.proxima(atividade('2025-01-01', ''), R.dia('2026-01-01')), null);
});

test('semanal mantém o dia da semana, o id e a data inicial para edição', () => {
  const item = Object.freeze(atividade('28/12/2026', '!semanal'));
  assert.equal(R.noDia(item, R.dia('21/12/2026')), null);
  assert.equal(R.noDia(item, R.dia('29/12/2026')), null);
  assert.equal(R.noDia(item, R.dia('04/01/2027')).id, item.id);
  assert.equal(R.proxima(item, R.dia('29/12/2026')).data, '04/01/2027');
  assert.equal(item.data, '28/12/2026');
});

test('mensal pula datas inexistentes e não desloca as repetições seguintes', () => {
  const item = atividade('2026-01-31', '!mensal');
  for (const data of ['2026-02-28', '2026-03-01', '2026-04-30']) {
    assert.equal(R.noDia(item, R.dia(data)), null);
  }
  assert.equal(R.proxima(item, R.dia('2026-02-01')).data, '2026-03-31');
  assert.equal(R.proxima(item, R.dia('2026-04-01')).data, '2026-05-31');
  assert.equal(R.proxima(item, R.dia('2026-12-01')).data, '2026-12-31');
});

test('anual usa dia e mês também antes do cadastro, sem duplicar ou mudar a origem', () => {
  const item = Object.freeze({ id: 7, data: '18/12/2031', descricao_detalhes: '. !anual' });
  for (const ano of ['0001', '2019', '2020', '2030', '2031', '2032', '9999']) {
    const data = '18/12/' + ano;
    const ocorrencia = R.noDia(item, R.dia(data));
    assert.equal(ocorrencia?.data, data);
    assert.equal(ocorrencia.id, item.id);
    assert.equal(R.ocorre(item, R.dia(data)), true);
    assert.equal(R.ocorre(item, R.dia('17/12/' + ano)), false);
  }
  assert.equal(R.proxima(item, R.dia('2025-12-19'), false).data, '18/12/2026');
  assert.equal(R.noDia(item, R.dia(item.data)), item);
  assert.equal(item.data, '18/12/2031');
});

test('atividades simples, mensais e semanais conservam a data de início', () => {
  for (const comando of ['', '!semanal', '!mensal']) {
    const item = atividade('2031-12-18', comando);
    const antes = R.dia('2024-12-18');
    assert.equal(R.noDia(item, antes), null);
    assert.equal(R.proxima(item, antes), item);
  }
});

test('anual de 29/02 respeita os anos bissextos e os séculos', () => {
  const item = atividade('2024-02-29', '!ANUAL');
  assert.equal(R.noDia(item, R.dia('2020-02-29')).data, '2020-02-29');
  assert.equal(R.noDia(item, R.dia('2021-03-01')), null);
  assert.equal(R.proxima(item, R.dia('2017-02-28')).data, '2020-02-29');
  assert.equal(R.proxima(item, R.dia('2025-02-28')).data, '2028-02-29');
  assert.equal(R.noDia(item, R.dia('2025-03-01')), null);
  assert.equal(R.proxima(item, R.dia('2097-01-01')).data, '2104-02-29');
  assert.equal(R.proxima(item, R.dia('9999-01-01')), null);
});

test('a duração atravessa o mês e o ano, sem reiniciar o período a cada dia', () => {
  const item = atividade('29/12/2025', '!anual', '2026-01-04');
  const anterior = R.noDia(item, R.dia('02/01/2025'));
  assert.equal(anterior.data, '29/12/2024');
  assert.equal(anterior.data_fim, '2025-01-04');
  assert.equal(R.noDia(item, R.dia('05/01/2025')), null);
  assert.equal(R.proxima(item, R.dia('02/01/2025'), false).data, '29/12/2025');
  const atual = R.noDia(item, R.dia('02/01/2027'));
  assert.equal(atual.data, '29/12/2026');
  assert.equal(atual.data_fim, '2027-01-04');
  assert.equal(R.noDia(item, R.dia('05/01/2027')), null);
  assert.equal(R.proxima(item, R.dia('02/01/2027')).data, atual.data);
  assert.equal(R.proxima(item, R.dia('02/01/2027'), false).data, '29/12/2027');
});

test('períodos semanais sobrepostos escolhem a ocorrência mais recente', () => {
  const item = atividade('2026-12-14', '!semanal', '2026-12-27');
  const atual = R.noDia(item, R.dia('2026-12-22'));
  assert.equal(atual.data, '2026-12-21');
  assert.equal(atual.data_fim, '2027-01-03');
  assert.equal(R.proxima(item, R.dia('2026-12-22'), false).data, '2026-12-28');
});

test('editar ou retirar o comando recalcula a mesma atividade', () => {
  const item = atividade('2026-12-14', '!semanal');
  const referencia = R.dia('2026-12-21');
  assert.ok(R.ocorre(item, referencia));
  item.descricao_detalhes = '!mensal';
  assert.equal(R.proxima(item, referencia).data, '2027-01-14');
  item.descricao_detalhes = '';
  assert.equal(R.proxima(item, referencia), null);
  item.data = '2026-12-21';
  assert.ok(R.ocorre(item, referencia));
});
