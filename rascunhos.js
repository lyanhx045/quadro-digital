// Os campos são gravados já no evento de entrada. Anexos ficam no IndexedDB,
// fora do limite de tamanho do localStorage e sem recodificar arquivos em texto.
window.rascunhosAtividade = (() => {
  const memoria = new Map();
  const ids = new WeakMap();
  let conexao;

  function abrirBanco() {
    if (!conexao) {
      conexao = new Promise((resolve, reject) => {
        const pedido = indexedDB.open('quadro-rascunhos', 1);
        pedido.onupgradeneeded = () => pedido.result.createObjectStore('anexos');
        pedido.onerror = () => reject(pedido.error);
        pedido.onsuccess = () => {
          const banco = pedido.result;
          banco.onversionchange = () => { banco.close(); conexao = null; };
          resolve(banco);
        };
      }).catch(erro => { conexao = null; throw erro; });
    }
    return conexao;
  }

  async function acessarArquivos(modo, executar) {
    const banco = await abrirBanco();
    return new Promise((resolve, reject) => {
      const transacao = banco.transaction('anexos', modo);
      const resultado = executar(transacao.objectStore('anexos'));
      transacao.oncomplete = () => resolve(resultado?.result);
      transacao.onabort = () => reject(transacao.error);
    });
  }

  const prefixo = (sala, usuario) => 'quadro:rascunho:v1:' + sala + ':' + usuario + ':';

  function iniciais() {
    const hoje = new Date();
    return {
      'entrada-professor':'', prefixo_autor:'',
      area:window.areaAtividade.nomes[0], nome_area:'', cor_area:'',
      prioridade:'baixa', tipo:'selecione',
      dia:String(hoje.getDate()).padStart(2, '0'), mes:String(hoje.getMonth()+1).padStart(2, '0'),
      ano:String(hoje.getFullYear()), data_fim:'',
      'entrada-titulo':'', 'entrada-detalhes':''
    };
  }

  // Alternar nome/cargo ou expandir o editor não preenche o formulário.
  function temDados(atividades, padrao = iniciais()) {
    if (!atividades?.length) return false;
    const {dados, arquivos, edicao} = atividades[0];
    if (atividades.length > 1 || arquivos.length || edicao) return true;
    return Object.keys(padrao).some(campo => (dados[campo] || '').trim() !== padrao[campo]);
  }

  // Uma edição interrompida não sobrescreve o formulário de criação.
  function edicaoPendente(sala, usuario) {
    if (!sala || !usuario) return null;
    try { return localStorage.getItem(prefixo(sala, usuario) + 'edicao'); }
    catch { return null; }
  }

  function selecionarEdicao(sala, usuario, id) {
    if (!sala || !usuario || !id) return;
    // O app pode ser fechado durante a transição, antes de montar o formulário.
    try { localStorage.setItem(prefixo(sala, usuario) + 'edicao', String(id)); }
    catch { /* Ao montar o formulário, salvar() tenta de novo e avisa se falhar. */ }
  }

  function abrir(sala, usuario, item) {
    if (!sala || !usuario) return null;
    const base = prefixo(sala, usuario);
    const chave = base + (item?.id ?? 'novo');
    const faixa = () => IDBKeyRange.bound([chave, ''], [chave, '\uffff']);
    let ultimoTexto;
    let anteriores = new Set();

    function ler() {
      let texto;
      try { texto = localStorage.getItem(chave); } catch {}
      const copia = memoria.get(chave);
      if (copia && (copia.local || copia.texto === texto)) return copia.valor;
      memoria.delete(chave);
      if (!texto) return null;
      try {
        const valor = JSON.parse(texto);
        if (!Array.isArray(valor.atividades) || !valor.atividades[valor.currentIndex] ||
            !valor.atividades.every(a => a.dados && Array.isArray(a.arquivos) &&
              window.areaAtividade.nomes.includes(a.dados.area))) return null;
        return valor;
      } catch { return null; }
    }

    async function restaurar() {
      const valor = ler();
      if (!valor) return null;
      const lista = valor.atividades.flatMap(a => a.arquivos);
      let arquivos = memoria.get(chave)?.arquivos || new Map();
      let faltando = false;
      if (lista.some(a => a.id && !arquivos.has(a.id))) {
        try {
          const salvos = await acessarArquivos('readonly', loja => loja.getAll(faixa()));
          for (const {id, arquivo} of salvos) arquivos.set(id, arquivo);
        } catch (erro) { console.warn('Falha ao ler anexos do rascunho.', erro); }
      }
      const atividades = valor.atividades.map(a => ({
        dados: {...a.dados},
        edicao: a.edicao ? item : null,
        rolagem: a.rolagem,
        erros: [],
        arquivos: a.arquivos.map(ref => {
          if (ref.caminho && item?.arquivos?.includes(ref.caminho)) {
            return {_existente:true, _path:ref.caminho, name:ref.caminho.split('/').pop(), size:1};
          }
          const arquivo = arquivos.get(ref.id);
          if (!arquivo) { faltando = true; return null; }
          ids.set(arquivo, ref.id);
          anteriores.add(ref.id);
          return arquivo;
        }).filter(Boolean)
      }));
      return {...valor, atividades, faltando};
    }

    function salvar(state, editarCargo, avisar) {
      const arquivos = new Map();
      const atividades = state.atividades.map(a => ({
        dados:a.dados, rolagem:a.rolagem, edicao:!!a.edicao,
        arquivos:a.arquivos.map(arquivo => {
          if (arquivo._existente) return {caminho:arquivo._path};
          if (!ids.has(arquivo)) ids.set(arquivo, crypto.randomUUID());
          const id = ids.get(arquivo);
          arquivos.set(id, arquivo);
          return {id};
        })
      }));
      const valor = {
        atividades, currentIndex:state.currentIndex, userWantsExpanded:state.userWantsExpanded,
        editarCargo, mencoes:window.mencoesRascunho?.listar(atividades),
        anexosOriginais:item?.arquivos
      };
      const texto = JSON.stringify(valor);
      if (texto === ultimoTexto) return;
      ultimoTexto = texto;
      const novos = [...arquivos.keys()].filter(id => !anteriores.has(id));
      const removidos = [...anteriores].filter(id => !arquivos.has(id));
      anteriores = new Set(arquivos.keys());
      // Guarda também a cópia da sessão para mudanças de aba durante uma escrita.
      const copia = {texto, valor, arquivos};
      memoria.set(chave, copia);
      try {
        localStorage.setItem(chave, texto);
        // Um formulário novo aberto em outra aba não encerra uma edição.
        if (item) localStorage.setItem(base + 'edicao', String(item.id));
      } catch { copia.local = true; avisar('campos'); }
      if (!novos.length && !removidos.length) return;
      acessarArquivos('readwrite', loja => {
        for (const id of novos) loja.put({id, arquivo:arquivos.get(id)}, [chave, id]);
        for (const id of removidos) loja.delete([chave, id]);
      }).catch(erro => {
        console.warn('Falha ao guardar anexos do rascunho.', erro);
        avisar('anexos');
      });
    }

    function esquecer() {
      ultimoTexto = undefined;
      anteriores.clear();
      memoria.delete(chave);
    }

    function limpar() {
      esquecer();
      try {
        if (item && edicaoPendente(sala, usuario) === String(item.id)) localStorage.removeItem(base + 'edicao');
        localStorage.removeItem(chave);
      } catch {}
      acessarArquivos('readwrite', loja => { loja.delete(faixa()); })
        .catch(erro => console.warn('Falha ao remover anexos do rascunho.', erro));
    }
    // Se o catálogo falhar, preserve o destino da edição e os anexos já publicados.
    function referenciaEdicao() {
      const salvo = ler();
      if (!item || !salvo) return null;
      const arquivos = salvo.anexosOriginais ?? salvo.atividades.flatMap(a => a.arquivos.map(f => f.caminho).filter(Boolean));
      return {id:item.id, arquivos:[...new Set(arquivos)]};
    }
    function posicao() {
      const salvo = ler();
      if (!salvo) return null;
      return {total:salvo.atividades.length, indice:salvo.currentIndex, edicao:salvo.atividades[0].edicao};
    }
    return {chave, restaurar, salvar, limpar, esquecer, referenciaEdicao, posicao, preenchido:() => temDados(ler()?.atividades)};
  }
  return {abrir, selecionarEdicao, edicaoPendente, iniciais, temDados};
})();
