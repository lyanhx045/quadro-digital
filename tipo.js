// Tipos compartilhados pela turma. Um nome nunca é usado para montar HTML ou CSS.
window.tiposAtividade = (() => {
  'use strict';
  const iniciais=['Tarefa','Projeto','Teste','Prova','Evento'];
  const padrao=iniciais.map(id=>id.toLowerCase());
  const proprios=new Map();
  const limpar=nome=>nome.trim().replace(/\s+/g,' ').normalize('NFC');
  const chaveNome=nome=>normalizarTexto(limpar(nome));
  const nomeCurto=tipo=>tipo.nome_curto || tipo.nome;
  const chaves=()=>[...new Set([...padrao,...proprios.keys()])];
  const corInicial=id=>window.corPersonalizada.hex(getComputedStyle(document.documentElement)
    .getPropertyValue('--cor-'+id).split(',').map(Number));
  // A ordenação estável parte sempre do catálogo, não da última área aberta.
  const porQuantidade=(totais={})=>chaves().sort((a,b)=>(totais[b] ?? 0)-(totais[a] ?? 0));
  let turma, estilos, fecharAnterior, atualizarFormulario;

  function valido(valor) {
    const id=normalizarTexto(valor);
    return padrao.includes(id) || proprios.has(id);
  }

  function ordenarLista(lista,linhas) {
    if (linhas.length!==lista.childElementCount || linhas.some((el,i)=>el!==lista.children[i])) {
      lista.replaceChildren(...linhas);
    }
  }
  function contarUsos() {
    // Uma ocorrência por atividade da turma, mesmo quando ocupa vários dias.
    const totais=Object.fromEntries(chaves().map(id=>[id,0]));
    for (const item of todosDados) {
      const tipo=normalizarTexto(item.tipo);
      if (!item.rascunho && Object.hasOwn(totais,tipo)) totais[tipo]++;
    }
    return totais;
  }
  function ordenarPorUso(opcoes) {
    const totais=window.areaAtividade.usosPorTipo(opcoes.closest('form'));
    const botoes=new Map(Array.from(opcoes.children,el=>[normalizarTexto(el.dataset.valor),el]));
    ordenarLista(opcoes,porQuantidade(totais).map(id=>botoes.get(id)).filter(Boolean));
  }

  // O mesmo tom dá origem ao fundo, texto, contorno e brilho da atividade.
  function tons(cor) {
    const canais=window.corPersonalizada.canais(cor);
    const mistura=(alvo,peso)=>canais.map(c=>Math.round(c+(alvo-c)*peso)).join(',');
    const luminancia=canais.reduce((s,c,i)=>{
      const f=c/255;
      return s+[.2126,.7152,.0722][i]*(f<=.04045?f/12.92:((f+.055)/1.055)**2.4);
    },0);
    return {
      base:canais.join(','), brilho:mistura(255,.48), suave:mistura(255,.67), claro:mistura(255,.85),
      escuro:mistura(0,.25), tinta:mistura(0,luminancia>.16 ? .35 : .08),
      contraste:luminancia>.18?'#101318':'#fff'
    };
  }
  function regras(tipo) {
    const id=normalizarTexto(tipo.id), cor=tipo.cor;
    // Renomear apenas a categoria ou a tag preserva os tons exatos do tema.
    if (padrao.includes(id) && cor===corInicial(id)) return '';
    const c=tons(cor);
    return `:root {
      --cor-tipo-${id}:${c.base};
      --jiesc-fundo-${id}:${c.suave};
      --jiesc-texto-${id}:${c.tinta};
      --jiesc-texto-${id}-inativo:${c.escuro};
    }
    :root:has(#cfg-tema-escuro:not(:empty), #halloween-tema-temporario:not(:empty)) {
      --jiesc-fundo-${id}:${c.escuro};
      --jiesc-texto-${id}:${c.suave};
      --jiesc-texto-${id}-inativo:${c.suave};
    }
    .grade-dias-mes .dia-${id} {
      --rgb1:var(--jiesc-texto-${id}) !important;
      --rgb2:var(--jiesc-fundo-${id}) !important;
    }
    .opcao.${id}, .card-atividade.${id} {
      --cor-op:${c.tinta};
      --cor-op-claro:${c.suave};
      --brilho-tipo:${c.brilho};
      --cor-escura:rgb(${c.escuro});
      --cor:rgb(${c.base});
      --cor-clara:rgb(${c.suave});
      --cor-mais-clara:rgb(${c.claro});
      --letra-etiqueta:${c.contraste};
    }`;
  }
  function atualizarCores() {
    if (!estilos) {
      estilos=document.createElement('style');
      estilos.id='tons-tipos-turma';
      document.head.append(estilos);
    }
    estilos.textContent=[...proprios.values()].map(regras).join('\n');
  }
  function tipoValido(tipo) {
    return tipo && (iniciais.includes(tipo.id) || /^tp-[0-9a-f]{16}$/.test(tipo.id)) && typeof tipo.nome === 'string' &&
      limpar(tipo.nome) && /^#[a-f0-9]{6}$/i.test(tipo.cor) &&
      (tipo.nome_curto == null || (typeof tipo.nome_curto === 'string' && !!limpar(tipo.nome_curto)));
  }
  function lerCatalogo(tipos) {
    turma = window._salaAtual?.id;
    proprios.clear();
    for (const tipo of tipos) if (tipoValido(tipo)) proprios.set(normalizarTexto(tipo.id), tipo);
    atualizarCores();
    atualizarFormulario?.();
  }

  async function salvarTipo(anterior, nomes, cor, dlg) {
    const sala_id = window._salaAtual?.id;
    const rota = '/api/tipos-atividade' + (anterior ? '/' + anterior.id : '');
    const aviso = dlg.querySelector('#tipo-aviso');
    aviso.textContent = 'Salvando…';
    try {
      const resposta = await fetch(rota, {
        method: anterior ? 'PUT' : 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({sala_id, ...nomes, cor}),
        signal: AbortSignal.timeout(20000),
      });
      const tipo = await resposta.json();
      if (!resposta.ok) {
        aviso.textContent = resposta.status === 401 ? 'Entre novamente para salvar.' :
          tipo.error || 'Não foi possível salvar o tipo.';
        return null;
      }
      if (sala_id !== window._salaAtual?.id || !tipoValido(tipo)) {
        aviso.textContent = 'Não foi possível confirmar o tipo.';
        return null;
      }
      proprios.set(normalizarTexto(tipo.id), tipo);
      atualizarCores();
      return tipo;
    } catch {
      aviso.textContent = 'Envio não confirmado. Tente novamente.';
      return null;
    }
  }

  function editarTipo(origem,existentes,anterior,aoSalvar) {
    const chave=normalizarTexto(anterior?.id);
    const reservados=new Set(['selecione','criar tipo',...padrao.filter(id=>id!==chave),...existentes.map(chaveNome)]);
    const nomes=dlg=>({
      nome:limpar(dlg.querySelector('#tipo-nome').value),
      nome_curto:limpar(dlg.querySelector('#tipo-nome-curto').value),
    });
    const tema=getComputedStyle(origem).getPropertyValue('--cor-principal-claro');
    const usos=anterior ? contarUsos()[chave] : 0;
    const avisoUso=usos ? 'Atualiza '+usos+(usos===1?' atividade.':' atividades.') : '';
    window.corPersonalizada.escolherTipo(origem,{
      titulo:anterior ? 'Editar tipo' : 'Criar tipo',
      inicial:anterior ? window.corPersonalizada.canais(anterior.cor) : tema.split(',').map(Number),
      manterInicial:!!anterior,
      antes:'<div class="tipo-entrada">'+
        '<input id="tipo-nome" type="text" maxlength="20" required aria-label="Categoria" placeholder="Categoria" autocomplete="off" enterkeyhint="next" aria-describedby="tipo-aviso">'+
        '<input id="tipo-nome-curto" type="text" maxlength="8" required aria-label="Tag" placeholder="Tag" autocomplete="off" enterkeyhint="done" aria-describedby="tipo-aviso">'+
        '<span id="tipo-aviso" role="status"></span></div>',
      preparar(dlg,validar) {
        const entrada=dlg.querySelector('.tipo-entrada');
        const campo=dlg.querySelector('#tipo-nome');
        const curto=dlg.querySelector('#tipo-nome-curto');
        const confirmar=dlg.querySelector('.dt-aplicar');
        campo.value=anterior?.nome ?? '';
        curto.value=anterior ? nomeCurto(anterior) : '';
        confirmar.textContent=anterior ? 'Salvar' : 'Criar';
        entrada.addEventListener('input',validar);
        entrada.addEventListener('keydown',e=>{
          if (e.key!=='Enter' || e.isComposing) return;
          e.preventDefault();
          if (e.target===campo) curto.focus();
          else confirmar.click();
        });
      },
      validar(dlg) {
        const campo=dlg.querySelector('#tipo-nome'),aviso=dlg.querySelector('#tipo-aviso');
        const curto=dlg.querySelector('#tipo-nome-curto');
        const {nome,nome_curto}=nomes(dlg);
        // Valores de tipos antigos, preenchidos via JavaScript, podem exceder maxlength.
        const legado=padrao.includes(chave) && nome===anterior.nome;
        const erroNome=nome.length>campo.maxLength && !legado ? 'A categoria aceita até 20 caracteres.' :
          reservados.has(chaveNome(nome)) ? 'Essa categoria já está em uso.' :
          (campo.value && !nome ? 'Digite a categoria.' : '');
        const erroCurto=nome_curto.length>curto.maxLength ? 'A tag aceita até 8 caracteres.' :
          (curto.value && !nome_curto ? 'Digite a tag.' : '');
        const orientacao=erroNome || erroCurto || avisoUso;
        if (aviso.textContent!==orientacao) aviso.textContent=orientacao;
        campo.setAttribute('aria-invalid',String(Boolean(erroNome)));
        curto.setAttribute('aria-invalid',String(Boolean(erroCurto)));
        return Boolean(nome && nome_curto && !erroNome && !erroCurto);
      },
      visualizar([cor],dlg) {
        const {escuro,suave,tinta,brilho}=tons(cor);
        dlg.style.setProperty('--tipo-escuro',escuro);
        dlg.style.setProperty('--tipo-claro',suave);
        dlg.style.setProperty('--tipo-tinta',tinta);
        dlg.style.setProperty('--brilho-tipo',brilho);
      },
      async aplicar([cor],dlg) {
        const tipo = await salvarTipo(anterior,nomes(dlg),cor,dlg);
        if (!tipo) return false;
        aoSalvar(tipo);
        return true;
      }
    });
  }

  // Um toque curto continua sendo um clique. O gesto não captura o ponteiro,
  // para que o navegador possa começar a rolar a lista normalmente.
  function habilitarEdicao(externo,opcoes,obterOpcao,editar) {
    const duracao=3000;
    externo.style.setProperty('--tempo-editar-tipo',duracao+'ms');
    let cancelar=()=>{}, ignorarClique=false;
    function iniciar(e) {
      const teclado=e.type==='keydown';
      if (teclado && e.key!==' ') return;
      if (!teclado) ignorarClique=false;
      const alvo=e.target.closest('.opcao, #menu-interno');
      const opcao=obterOpcao(alvo);
      if (!opcao) return;
      if (teclado) {
        e.preventDefault();
        e.stopPropagation();
        if (e.repeat) return;
      } else if (e.button!==0 || !e.isPrimary) return;
      cancelar();
      const eventos=new AbortController();
      const {signal}=eventos;
      const encerrar=()=>{
        clearTimeout(timer);
        eventos.abort();
        alvo.removeAttribute('data-segurando');
        cancelar=()=>{};
      };
      const timer=setTimeout(()=>{
        encerrar();
        if (!alvo.isConnected || alvo.closest('[inert]') || obterOpcao(alvo)!==opcao) return;
        ignorarClique=!teclado;
        editar(opcao);
      },duracao);
      cancelar=encerrar;
      alvo.setAttribute('data-segurando','');
      window.addEventListener('blur',encerrar,{signal});
      window.addEventListener('pointerdown',encerrar,{signal,capture:true});
      document.addEventListener('visibilitychange',encerrar,{signal});
      opcoes.addEventListener('scroll',encerrar,{signal,passive:true});
      if (teclado) {
        alvo.addEventListener('blur',encerrar,{signal});
        alvo.addEventListener('keyup',ev=>{
          if (ev.key!==' ') return;
          encerrar();
          alvo.click();
        },{signal});
      } else {
        const mover=ev=>{
          if (ev.pointerId===e.pointerId && Math.hypot(ev.clientX-e.clientX,ev.clientY-e.clientY)>10) encerrar();
        };
        window.addEventListener('pointermove',mover,{signal,passive:true});
        window.addEventListener('pointerup',encerrar,{signal,capture:true});
        window.addEventListener('pointercancel',encerrar,{signal,capture:true});
        alvo.addEventListener('pointerleave',encerrar,{signal});
      }
    }
    externo.addEventListener('pointerdown',iniciar);
    externo.addEventListener('keydown',iniciar,true);
    externo.addEventListener('contextmenu',e=>{
      if (obterOpcao(e.target.closest('.opcao, #menu-interno'))) e.preventDefault();
    });
    // No toque, o clique sintetizado ao soltar pode cair no diálogo já aberto.
    externo.addEventListener('touchend',e=>{
      if (ignorarClique && e.cancelable) e.preventDefault();
    },{capture:true,passive:false});
    externo.addEventListener('click',e=>{
      if (!ignorarClique || !e.detail) return;
      ignorarClique=false;
      e.preventDefault();
      e.stopImmediatePropagation();
    },true);
    return ()=>cancelar();
  }

  function instalar(item) {
    fecharAnterior?.();
    atualizarFormulario = null;
    if (turma !== window._salaAtual?.id) lerCatalogo([]);
    const externo=document.getElementById('menu-externo');
    const botao=externo.querySelector('#menu-interno');
    const campo=document.getElementById('input-tipo-valor');
    const texto=botao.querySelector('#texto-selecao');
    const lista=externo.querySelector('#lista-opcoes');
    const opcoes=document.createElement('div');
    opcoes.className='tipo-escolhas';
    opcoes.append(...lista.children);
    const originais=new Map();
    const novo=document.createElement('button');
    novo.type='button';
    novo.id='tipo-criar';
    novo.setAttribute('aria-haspopup','dialog');
    const mais=document.querySelector('#botao-adicionar-descricao svg').cloneNode(true);
    mais.setAttribute('aria-hidden','true');
    novo.append(mais,'Criar tipo');
    lista.replaceChildren(opcoes,novo);
    habilitarBotao(botao);
    botao.setAttribute('aria-controls',lista.id);
    botao.setAttribute('aria-expanded','false');
    lista.inert=true;
    let selecionada;
    const opcoesAtivas=()=>[...opcoes.children].filter(o=>!o.hidden).concat(novo);
    const dica='Segure por 3 segundos para editar o tipo.';
    const cancelarPressao=habilitarEdicao(externo,opcoes,alvo=>alvo===botao ? selecionada : alvo,abrirEditor);

    function fora(e) { if (!externo.contains(e.target)) fechar(); }
    function fechar() {
      cancelarPressao();
      document.removeEventListener('pointerdown',fora,true);
      botao.setAttribute('aria-expanded','false');
      lista.inert=true;
      externo.classList.remove('ativo');
    }
    fecharAnterior=fechar;
    function abrir() {
      if (!lista.inert) return;
      ordenarPorUso(opcoes);
      // A opção clicada permanece visível até a lista terminar de recolher.
      for (const opcao of opcoes.children) opcao.hidden=opcao===selecionada;
      lista.inert=false;
      externo.classList.add('ativo');
      botao.setAttribute('aria-expanded','true');
      opcoes.scrollTop=0;
      document.addEventListener('pointerdown',fora,true);
    }
    function selecionar(opcao) {
      selecionada=opcao;
      campo.value=opcao.dataset.valor;
      texto.textContent=opcao.textContent;
      botao.dataset.dica='segure para editar';
      botao.setAttribute('aria-description',dica);
      const estilo=getComputedStyle(opcao);
      botao.style.setProperty('--brilho-tipo',estilo.getPropertyValue('--brilho-tipo'));
      for (const chave of ['--cor-op','--cor-op-claro']) {
        externo.style.setProperty(chave,estilo.getPropertyValue(chave));
      }
      externo.classList.add('tipo-definido');
      externo.closest('.campo-tipo').classList.remove('erro-envio');
      campo.dispatchEvent(new Event('change',{bubbles:true}));
    }
    function rotularOpcao(opcao,nome) {
      opcao.firstElementChild.textContent=nome;
      opcao.dataset.dica='segure para editar';
      opcao.setAttribute('aria-description',dica);
    }
    function adicionarOpcao({id,nome}) {
      const opcao=document.createElement('div');
      opcao.className='opcao opcao-personalizada '+id;
      opcao.dataset.valor=id;
      const rotulo=document.createElement('span');
      rotulo.id='texto-opcao-'+id;
      opcao.append(rotulo);
      rotularOpcao(opcao,nome);
      habilitarBotao(opcao);
      opcoes.append(opcao);
      return opcao;
    }
    function abrirEditor(opcao=null) {
      const id=opcao?.dataset.valor;
      const anterior=proprios.get(normalizarTexto(id)) || originais.get(id);
      const existentes=[...opcoes.children].filter(o=>o!==opcao).map(o=>o.textContent);
      botao.focus({preventScroll:true});
      fechar();
      editarTipo(botao,existentes,anterior,tipo=>{
        if (!opcao) return selecionar(adicionarOpcao(tipo));
        rotularOpcao(opcao,tipo.nome);
        if (opcao===selecionada) selecionar(opcao);
      });
    }
    for (const opcao of opcoes.children) {
      const id=opcao.dataset.valor, chave=normalizarTexto(id);
      originais.set(id,{id,nome:opcao.textContent,nome_curto:id,cor:corInicial(chave)});
      opcao.classList.add(chave);
      rotularOpcao(opcao,opcao.textContent);
      habilitarBotao(opcao);
    }
    atualizarFormulario = () => {
      if (!externo.isConnected) return;
      const existentes = new Map(Array.from(opcoes.children, opcao => [opcao.dataset.valor,opcao]));
      for (const tipo of proprios.values()) {
        const opcao = existentes.get(tipo.id);
        if (opcao) rotularOpcao(opcao,tipo.nome);
        else adicionarOpcao(tipo);
      }
      const valor = selecionada?.dataset.valor || (campo.value !== 'selecione' && campo.value) || item?.tipo;
      const atual = [...opcoes.children].find(o=>o.dataset.valor===valor);
      if (atual) selecionar(atual);
    };
    atualizarFormulario();

    botao.addEventListener('click', e=>{
      if (!lista.inert) return fechar();
      abrir();
      if (!e.detail) opcoesAtivas()[0].focus({preventScroll:true});
    });
    externo.addEventListener('keydown',e=>{
      if (e.key==='Escape' && !lista.inert) {
        e.stopPropagation();
        botao.focus({preventScroll:true});
        fechar();
        return;
      }
      if (!['ArrowDown','ArrowUp','Home','End'].includes(e.key)) return;
      e.preventDefault();
      abrir();
      const itens=opcoesAtivas();
      const pos=itens.indexOf(e.target);
      const proximo=e.key==='Home'?0:e.key==='End'?itens.length-1:
        e.key==='ArrowUp'?(pos<=0?itens.length-1:pos-1):(pos+1)%itens.length;
      itens[proximo].focus();
    });
    externo.addEventListener('focusout',e=>{
      if (e.relatedTarget && !externo.contains(e.relatedTarget)) fechar();
    });
    opcoes.addEventListener('click',e=>{
      const opcao=e.target.closest('.opcao');
      if (!opcao) return;
      botao.focus({preventScroll:true});
      fechar();
      selecionar(opcao);
    });
    novo.addEventListener('click',()=>abrirEditor());
    return valor => {
      fechar();
      const opcao=[...opcoes.children].find(o=>o.dataset.valor===valor);
      if (opcao) return selecionar(opcao);
      selecionada=null;
      // O catálogo da sala pode chegar depois do rascunho.
      campo.value=valor || 'selecione';
      texto.textContent='selecione';
      delete botao.dataset.dica;
      botao.removeAttribute('aria-description');
      botao.style.removeProperty('--brilho-tipo');
      externo.style.removeProperty('--cor-op');
      externo.style.removeProperty('--cor-op-claro');
      externo.classList.remove('tipo-definido');
    };
  }

  function rotular(card,valor,mostrarNome=true) {
    const tipo=proprios.get(normalizarTexto(valor));
    card.toggleAttribute('data-tipo-personalizado',!!tipo);
    const etiqueta=card.querySelector('.tag-tipo');
    if (!tipo) {
      if (valor && valido(valor)) etiqueta.dataset.dica = valor;
      else delete etiqueta.dataset.dica;
      etiqueta.removeAttribute('aria-label');
      return;
    }
    // Quando a tag é editável, a matéria também precisa caber ao lado dela.
    const area=card.querySelector('.card-materia');
    if (area && !area.childElementCount) {
      const nome=document.createElement('span');
      nome.className='nome-area-personalizado';
      nome.textContent=area.textContent;
      nome.dataset.dicaCorte='';
      nome.style.setProperty('--letras-area',nome.textContent.length || 1);
      area.replaceChildren(nome);
    }
    if (mostrarNome) etiqueta.textContent=nomeCurto(tipo);
    etiqueta.dataset.dica=tipo.nome;
    etiqueta.setAttribute('aria-label',etiqueta.textContent===tipo.nome ? tipo.nome : tipo.nome+', '+etiqueta.textContent);
  }
  function atualizarManual(root,contagem) {
    const painel=root.querySelector('.painel-manual-calendario');
    if (!painel) return;
    const existentes=new Map(Array.from(painel.children,linha=>[linha.id,linha]));
    // O guia animado usa o mesmo HTML, mas percorre só os cinco exemplos fixos.
    const ordem=painel.closest('#lista-manual') ? porQuantidade(contagem) : padrao;
    const linhas=ordem.map(id=>{
      let linha=existentes.get('manual-'+id);
      if (!linha) {
        linha=existentes.get('manual-evento').cloneNode(true);
        linha.id='manual-'+id;
      }
      linha.style.setProperty('--cor-manual-tipo','var(--cor-tipo-'+id+',var(--cor-'+id+'))');
      const nome=proprios.get(id)?.nome;
      const rotulo=linha.querySelector('.t-nome-tipo-manual');
      if (nome && rotulo.textContent!==nome) {
        rotulo.textContent=nome;
        rotulo.dataset.dicaCorte='';
      }
      linha.querySelector('.n-quantidade-manual').textContent=contagem[id];
      return linha;
    });
    ordenarLista(painel,linhas);
  }
  return {instalar, valido, chaves, lerCatalogo, rotular, atualizarManual};
})();
