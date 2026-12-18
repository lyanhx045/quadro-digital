// Datas civis em UTC. A mesma regra atende ao calendário e aos lembretes do servidor.
const Recorrencia = (() => {
  const DIA = 86400000;
  const LIMITE = Date.UTC(9999, 11, 31);
  const regras = new WeakMap();
  // Só reconhece palavras inteiras. Não consome o prefixo de uma URL ou de outra palavra.
  const comando = /(^|[\s(*[,;])!(semanal|mensal|anual)(?=$|[\s.,;:!?*)\]])/gi;

  function frequencia(texto) {
    if (!texto || !texto.includes('!')) return null;
    return texto.matchAll(comando).next().value?.[2].toLowerCase() || null;
  }

  function semComandos(texto) {
    if (!frequencia(texto)) return texto;
    return texto.split(/\r?\n/).flatMap(linha => {
      const limpa = linha.replace(comando, '$1');
      if (limpa === linha) return [linha];
      return limpa.trim() ? [limpa.trim().replace(/[ \t]{2,}/g, ' ')] : [];
    }).join('\n').trim();
  }

  function destacar(textoEscapado) {
    return textoEscapado.replace(comando, '$1<span class="comando-recorrencia">!$2</span>');
  }

  function dia(texto) {
    if (typeof texto !== 'string') return null;
    const iso = texto.replace(/^(\d{2})\/(\d{2})\/(\d{4})$/, '$3-$2-$1');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso) || iso.startsWith('0000')) return null;
    const t = Date.parse(iso + 'T00:00:00Z');
    return Number.isFinite(t) && dataISO(t) === iso ? t : null;
  }

  const dataISO = t => new Date(t).toISOString().slice(0, 10);
  const dataBR = t => dataISO(t).split('-').reverse().join('/');

  function regra(item) {
    const {data, data_fim, descricao_detalhes} = item;
    const anterior = regras.get(item);
    if (anterior && anterior.data === data && anterior.data_fim === data_fim &&
        anterior.descricao_detalhes === descricao_detalhes) return anterior;
    const inicio = dia(data);
    const fim = dia(data_fim);
    const duracao = inicio != null && fim > inicio && fim - inicio <= 13 * DIA ? fim - inicio : 0;
    const valor = {data, data_fim, descricao_detalhes, inicio, duracao, tipo: frequencia(descricao_detalhes)};
    regras.set(item, valor);
    return valor;
  }

  // Salta diretamente para a semana, mês ou ano consultado, mesmo para séries antigas.
  function primeiroInicio(regra, referencia) {
    const {inicio, tipo, duracao} = regra;
    if (inicio == null || referencia == null || referencia > LIMITE) return null;
    // A data anual fixa o dia e o mês, sem limitar o primeiro ano da série.
    if (referencia <= inicio && tipo !== 'anual') return inicio;
    if (!tipo) return null;
    if (tipo === 'semanal') {
      const t = inicio + Math.ceil((referencia - inicio) / (7 * DIA)) * 7 * DIA;
      return t + duracao <= LIMITE ? t : null;
    }

    const candidata = new Date(inicio);
    const alvo = new Date(referencia);
    const diaOriginal = candidata.getUTCDate();
    const anual = tipo === 'anual';
    let ano = Math.max(1, alvo.getUTCFullYear());
    let mes = anual ? candidata.getUTCMonth() : alvo.getUTCMonth();
    while (ano <= 9999) {
      const t = candidata.setUTCFullYear(ano, mes, diaOriginal);
      // Descarte datas normalizadas, como 31/04 ou 29/02 em ano não bissexto.
      if (t >= referencia && candidata.getUTCDate() === diaOriginal) {
        return t + duracao <= LIMITE ? t : null;
      }
      if (anual) ano++;
      else if (++mes === 12) { mes = 0; ano++; }
    }
    return null;
  }

  function inicioEm(r, referencia) {
    if (referencia == null || r.inicio == null) return null;
    // Em períodos semanais sobrepostos, mostre uma só vez a ocorrência mais recente.
    const alcance = r.tipo === 'semanal' ? Math.min(r.duracao, 6 * DIA) : r.duracao;
    const t = primeiroInicio(r, referencia - alcance);
    return t != null && t <= referencia ? t : null;
  }

  function projetar(item, r, inicio) {
    if (inicio == null) return null;
    if (inicio === r.inicio) return item;
    // A edição e a exclusão usam o id da série. As datas projetadas são só para exibição.
    return {
      ...item,
      data: item.data.includes('/') ? dataBR(inicio) : dataISO(inicio),
      data_fim: r.duracao ? dataISO(inicio + r.duracao) : null,
    };
  }

  function noDia(item, referencia) {
    const r = regra(item);
    return projetar(item, r, inicioEm(r, referencia));
  }

  function proxima(item, referencia, incluirEmAndamento = true) {
    const r = regra(item);
    const atual = incluirEmAndamento ? inicioEm(r, referencia) : null;
    return projetar(item, r, atual ?? primeiroInicio(r, referencia));
  }

  function ocorre(item, referencia) {
    return inicioEm(regra(item), referencia) != null;
  }

  return {frequencia, semComandos, destacar, dia, regra, ocorre, noDia, proxima};
})();

if (typeof module !== 'undefined' && module.exports) module.exports = Recorrencia;
