// Data da atividade. Os valores da edição ficam separados até tocar em Aplicar.
(() => {
  'use strict';

  const DIA = 86400000;
  const LIMITE = 14;
  const ANO_MINIMO = 2020;
  const ANO_MAXIMO = 9999; // Limite do formato DD/MM/AAAA.
  const PRIMEIRA_DATA = Date.UTC(ANO_MINIMO,0,1);
  const ULTIMA_DATA = Date.UTC(ANO_MAXIMO,11,31);
  const ano = d => new Date(d).getUTCFullYear();
  const dias = (a,b) => 1 + (b-a) / DIA;
  const anoPermitido = a => Number.isInteger(a) && a>=ANO_MINIMO && a<=ANO_MAXIMO;
  const dataPermitida = d => Number.isFinite(d) && anoPermitido(ano(d));
  const avisoAno = 'Use um ano a partir de '+ANO_MINIMO+'.';
  const fimMaximo = inicio => Math.min(inicio+(LIMITE-1)*DIA,ULTIMA_DATA);
  const periodoValido = (a,b) => dataPermitida(a) && dataPermitida(b) && b>a && b<=fimMaximo(a);
  const id = s => document.getElementById(s);
  const deISO = str => str ? dataCivilJiesc(str.split('-').reverse().join('/')) : null;
  const iso = d => d == null ? '' : new Date(d).toISOString().slice(0,10);
  const br = d => iso(d).split('-').reverse().join('/');
  const mes = d => new Date(d).getUTCMonth();
  const dia = d => new Date(d).getUTCDate();
  const mesInicial = d => Date.UTC(ano(d),mes(d),1);
  const somaMes = (d,i) => Date.UTC(ano(d),mes(d)+i,1);
  const extenso = new Intl.DateTimeFormat('pt-BR',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'UTC'});
  const hoje = () => {
    const agora=new Date();
    return Date.UTC(agora.getFullYear(),agora.getMonth(),agora.getDate());
  };
  function dataCurta(a,b,repeticao) {
    const rotulo=rotuloPeriodoJiesc({data:br(a),data_fim:iso(b)});
    if (repeticao==='mensal') return rotulo.replace(/\/\d{2}/g,'/XX')+'/XXXX';
    return repeticao==='anual' ? rotulo+'/XXXX' : rotulo;
  }
  const avisoLimite = 'O limite é de '+LIMITE+' dias.';

  function rotular(card, item, proxima=false) {
    const rotulo = rotuloPeriodoJiesc(item);
    const linha = card.querySelector('.card-prof');
    if (!rotulo || !linha) return;
    const nome = linha.querySelector('.dt-prof')?.textContent || linha.textContent;
    const prof = document.createElement('span'), periodo=document.createElement('span');
    prof.className='dt-prof';
    prof.textContent=nome;
    prof.dataset.dicaCorte='';
    periodo.className='dt-periodo';
    periodo.textContent=rotulo;
    periodo.dataset.dica=item.data+' a '+br(deISO(item.data_fim));
    periodo.setAttribute('aria-label','De '+periodo.dataset.dica);
    linha.replaceChildren(prof,periodo);
    if (proxima) card.querySelector('.tag-tipo').textContent=item.tipo||'Outros';
  }

  function datasAtuais() {
    return [dataCivilJiesc(dataFormularioJiesc()),deISO(id('data-fim')?.value)];
  }
  function validar(dados) {
    const inicio=dataCivilJiesc(dataFormularioJiesc(dados));
    return dados.data_fim ? periodoValido(inicio,deISO(dados.data_fim)) : dataPermitida(inicio);
  }

  function animacaoHoje(el){
    return el?.getAnimations({subtree:true}).find(a=>a.animationName==='dt-surgir-hoje');
  }

  function recolherHoje(painel,tempoDisponivel){
    const animacao=animacaoHoje(painel.querySelector('.grade-dias-mes li.ativo'));
    if(!animacao)return;
    if(!animacao.currentTime){animacao.pause();return;}
    const {duration}=animacao.effect.getTiming();
    animacao.playbackRate=-duration/(tempoDisponivel||duration);
    animacao.play();
  }

  function trocarDias(grade,fragmento){
    const anterior=grade.querySelector('li.ativo');
    const atual=fragmento.querySelector('li.ativo');
    const saindo=grade.classList.contains('dt-recolhendo-hoje');
    if(matchMedia('(prefers-reduced-motion: reduce)').matches){
      grade.classList.remove('dt-recolhendo-hoje');
      grade.replaceChildren(fragmento);
      return;
    }
    if(!anterior&&!atual){
      grade.replaceChildren(fragmento);
      return;
    }
    // Preserve o ponto exato da animação quando a navegação for invertida.
    const anteriorAnimado=animacaoHoje(anterior||(saindo?grade:null));
    const duracao=anteriorAnimado?.effect.getTiming().duration;
    const instante=anteriorAnimado?Math.min(anteriorAnimado.currentTime,duracao):null;
    if(anterior&&!atual){
      const caixa=grade.getBoundingClientRect(), dia=anterior.getBoundingClientRect();
      if(caixa.width&&caixa.height){
        const lado=getComputedStyle(anterior).width;
        const sombra=getComputedStyle(anterior,'::before').boxShadow;
        grade.style.setProperty('--dt-hoje-x',(dia.left-caixa.left)/caixa.width*100+'%');
        grade.style.setProperty('--dt-hoje-y',(dia.top-caixa.top)/caixa.height*100+'%');
        grade.style.setProperty('--dt-hoje-lado',lado);
        grade.style.setProperty('--dt-hoje-sombra',sombra);
        grade.classList.add('dt-recolhendo-hoje');
      }
    }else if(saindo){
      grade.classList.remove('dt-recolhendo-hoje');
    }
    grade.replaceChildren(fragmento);
    if(!anterior&&!saindo)return;
    const nova=animacaoHoje(atual||grade);
    if(!nova)return;
    if(instante!=null){
      const progresso=anterior&&atual?instante:duracao-instante;
      nova.startTime=document.timeline.currentTime-progresso;
    }
    if(!atual)nova.onfinish=()=>grade.classList.remove('dt-recolhendo-hoje');
  }

  // As setas e a limpeza usam a mesma saída e entrada horizontal dos números.
  function animarTrocaData(anterior, destinos, sentido, tempos = {saida:120, entrada:220}) {
    const deslocamento = -sentido * 12;
    anterior.setAttribute('aria-hidden', 'true');
    anterior.tabIndex = -1;
    const saida = anterior.animate([
      {opacity:1, translate:'0px'}, {opacity:0, translate:deslocamento + 'px'}
    ], {duration:tempos.saida, easing:'ease-in', fill:'both'});
    const remover = () => anterior.remove();
    saida.finished.then(remover, remover);
    const entradas = Array.from(destinos, el => el.animate([
      {opacity:0, translate:-deslocamento + 'px'}, {opacity:1, translate:'0px'}
    ], {delay:tempos.saida, duration:tempos.entrada, easing:'ease-out', fill:'backwards'}));
    return [saida, ...entradas];
  }

  function animarNumeros(campos, anteriores, sentido, tempos) {
    const animacoes = [];
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return animacoes;
    campos.forEach((campo, i) => {
      if (campo.value === anteriores[i] || campo.hasAttribute('data-mascarado')) return;
      campo.getAnimations().forEach(a => a.cancel());
      const slot = campo.parentElement;
      slot.querySelectorAll('.numero-data-anterior').forEach(el => el.remove());
      const copia = campo.cloneNode();
      copia.removeAttribute('id');
      copia.removeAttribute('name');
      copia.className = 'numero-data-anterior';
      copia.value = anteriores[i];
      copia.readOnly = true;
      slot.append(copia);
      animacoes.push(...animarTrocaData(copia, [campo], sentido, tempos));
    });
    return animacoes;
  }

  function instalar(item) {
    const form=id('formu'), campo=form?.querySelector('.campo-data');
    if (!campo || campo.querySelector('.dt-abrir')) return;
    const input=campo.querySelector('.entrada-data');
    const campos=['dia','mes','ano'].map(id);
    const detalhes=form.querySelector('#entrada-detalhes');
    let repeticao=null;
    const fim=document.createElement('input');
    fim.type='hidden';fim.name='data_fim';fim.id='data-fim';
    fim.value=item?.data_fim||'';
    const abrir=document.createElement('button');
    abrir.type='button';abrir.className='dt-abrir editor-cal-btn';
    const aba=id('btn-calendario');
    const indice=[...document.querySelectorAll('.navbar-wrapper .nav-btn')].indexOf(aba);
    const icone=(aba.querySelector('svg')||id('trilha-'+indice).querySelector('svg')).cloneNode(true);
    icone.removeAttribute('x');icone.removeAttribute('y');
    icone.setAttribute('aria-hidden','true');
    abrir.append(icone);
    abrir.setAttribute('aria-haspopup','dialog');
    const resumo=document.createElement('button');
    resumo.type='button';resumo.className='dt-resumo';
    resumo.setAttribute('aria-haspopup','dialog');
    resumo.innerHTML='<span class="dt-rotulo"></span><span class="dt-dias"></span>';
    input.append(resumo);
    input.before(abrir);
    campo.append(fim);
    // A máscara é só visual. Os inputs guardam a data inicial para editar, salvar e validar.
    function atualizarRepeticao() {
      const tipo=Recorrencia.frequencia(detalhes.value);
      const nova=tipo==='mensal'||tipo==='anual' ? tipo : null;
      if (nova===repeticao) return;
      repeticao=nova;
      for (const el of campos.slice(1)) {
        const ocultar=repeticao==='mensal'||(repeticao==='anual'&&el.id==='ano');
        el.toggleAttribute('data-mascarado',ocultar);
        if (ocultar) el.setAttribute('aria-description','Repetição '+repeticao+'. Edite a data de referência.');
        else el.removeAttribute('aria-description');
      }
      resumo.classList.toggle('dt-recorrente',!!repeticao);
      desenhar();
    }
    detalhes.addEventListener('input',atualizarRepeticao);
    atualizarRepeticao();
    function desenhar() {
      const [a,b]=datasAtuais();
      const periodo=periodoValido(a,b);
      campo.classList.toggle('dt-intervalo',periodo);
      abrir.classList.toggle('ativo',periodo);
      resumo.hidden=!periodo;
      for (const campo of campos) campo.tabIndex=periodo?-1:0;
      abrir.dataset.dica=periodo?'editar período':'escolher data';
      abrir.setAttribute('aria-label',periodo?'Editar período':'Escolher data única ou múltipla');
      if (periodo) {
        const curto=dataCurta(a,b,repeticao);
        resumo.querySelector('.dt-rotulo').textContent=curto;
        resumo.querySelector('.dt-dias').textContent=dias(a,b)+' dias';
        resumo.classList.toggle('dt-meses',mes(a)!==mes(b));
        resumo.dataset.dica=repeticao ? curto : br(a)+' a '+br(b);
        resumo.setAttribute('aria-label','Editar período de '+br(a)+' a '+br(b)+', '+dias(a,b)+' dias');
      }
      for(const seta of input.querySelectorAll('.seta-data')){
        const anterior=seta.classList.contains('data-anterior');
        seta.setAttribute('aria-label',periodo?(anterior?'Antecipar período em um dia':'Adiar período em um dia'):(anterior?'Dia anterior':'Próximo dia'));
        seta.disabled=periodo&&(anterior?a===PRIMEIRA_DATA:b===ULTIMA_DATA);
      }
    }
    function salvar(a,b) {
      fim.value=iso(b);
      const partes=br(a).split('/');
      campos.forEach((el,i)=>{el.value=partes[i]||'';});
      campo.classList.remove('erro-envio');
      input.querySelectorAll('.separador').forEach(el=>el.classList.toggle('sem-data',a==null));
      desenhar();
      fim.dispatchEvent(new Event('change',{bubbles:true}));
      campos[2].dispatchEvent(new Event('input',{bubbles:true}));
      campos[2].dispatchEvent(new Event('change',{bubbles:true}));
    }
    function abrirJanela(e){
      const [a,b]=datasAtuais();
      selecionarData({a,b,salvar,origem:e?.currentTarget||abrir});
    }
    abrir.addEventListener('click',abrirJanela);
    resumo.addEventListener('click',abrirJanela);
    // O modo de um dia conserva as setas e a digitação nativas do Quadro.
    input.addEventListener('click',event=>{
      const seta=event.target.closest('.seta-data');
      if(!seta||!fim.value)return;
      event.preventDefault();event.stopPropagation();
      const [a,b]=datasAtuais();
      const passo= seta.classList.contains('data-anterior') ? -DIA : DIA;
      if(!periodoValido(a+passo,b+passo))return;
      salvar(a+passo,b+passo);
      if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
        const x=passo<0?-6:6;
        resumo.animate([{opacity:0.3,translate:x+'px 0'},{opacity:1,translate:'0 0'}],{duration:210,easing:'ease-out'});
      }
    },true);
    if (item) salvar(dataCivilJiesc(item.data), deISO(item.data_fim));
    else if (campos.every(c=>!c.value)) salvar(hoje(),null);
    // As setas de navegação são acrescentadas pelo módulo de menções após a montagem.
    requestAnimationFrame(() => { if (campo.isConnected) desenhar(); });
    // Preserve inclusive datas incompletas enquanto o usuário alterna entre atividades.
    return (dados, tempos) => {
      const transicao = tempos && !matchMedia('(prefers-reduced-motion: reduce)').matches;
      const anteriores = transicao && campos.map(el => el.value);
      const periodo = transicao && !resumo.hidden ? resumo.cloneNode(true) : null;
      const sentido = transicao && dataCivilJiesc(dataFormularioJiesc(dados)) < datasAtuais()[0] ? -1 : 1;
      fim.value=dados.data_fim;
      input.querySelectorAll('.numero-data-anterior').forEach(el=>el.remove());
      for (const el of campos) {
        el.getAnimations().forEach(animacao=>animacao.cancel());
        el.value=dados[el.id];
      }
      input.querySelectorAll('.separador').forEach(el=>el.classList.toggle('sem-data',!campos.some(c=>c.value)));
      desenhar();
      if (!transicao) return [];
      if (periodo) {
        // O período inteiro dá lugar à data única, sem deslocar os botões.
        input.append(periodo);
        return animarTrocaData(periodo, input.querySelectorAll('.numero-data-slot, .separador'), sentido, tempos);
      }
      return animarNumeros(campos, anteriores, sentido, tempos);
    };
  }

  // A área extra e a data usam o mesmo painel e o mesmo ciclo de foco e animação.
  function criarPainelAtividade(chave, titulo, origem, conteudo, aoFechar) {
    const dlg=document.createElement('dialog');
    dlg.id=chave+'-modal';
    dlg.className='painel-lateral-dia painel-atividade oculto';
    dlg.setAttribute('aria-labelledby',chave+'-titulo');
    dlg.innerHTML='<div class="dt-painel">'+
      '<div class="fixo dt-topo">'+
      '<button type="button" class="botao-fechar-painel-calendario dt-fechar" aria-label="Fechar sem aplicar">'+
      '<svg class="icone-fechar" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg></button>'+
      '<h2 class="dt-titulo" tabindex="-1" autofocus></h2></div>'+conteudo+'</div>';
    const cabecalho=dlg.querySelector('.dt-titulo');
    cabecalho.id=chave+'-titulo';
    cabecalho.textContent=titulo;
    document.body.append(dlg);
    function fechar(confirmar=false) {
      if(dlg.classList.contains('oculto') || dlg.hasAttribute('aria-busy'))return;
      if(aoFechar(confirmar)===false)return;
      dlg.classList.add('oculto');
      dlg.querySelector('.dt-painel').inert=true;
      const retirar=()=>{
        dlg.close();
        dlg.remove();
        const foco=origem.isConnected&&!origem.hidden?origem:origem.closest('li')?.querySelector('.dt-abrir');
        foco?.focus({preventScroll:true});
      };
      aguardarMovimentoModal(dlg).then(retirar);
    }
    dlg.querySelector('.dt-fechar').addEventListener('click',()=>fechar());
    dlg.addEventListener('cancel',e=>{e.preventDefault();fechar()});
    dlg.addEventListener('click',e=>{
      if(e.target!==dlg)return;
      const r=dlg.getBoundingClientRect();
      if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)fechar();
    });
    function abrir(preparar) {
      dlg.showModal();
      preparar?.();
      dlg.getBoundingClientRect();
      dlg.classList.remove('oculto');
    }
    return {dlg, abrir, fechar};
  }

  function selecionarData({a,b,salvar,origem}) {
    if(document.querySelector('dialog.painel-atividade')) return;
    const conteudo=
      '<div class="local dt-modos" role="group" aria-label="Duração da atividade">'+
      '<div class="seletor" aria-hidden="true"></div>'+
      '<div class="grupo-botoes-local">'+
      '<button type="button" class="botao-opcao-local" data-modo="dia">Única</button>'+
      '<button type="button" class="botao-opcao-local" data-modo="periodo">Múltipla</button></div></div>'+
      '<div class="dt-datas">'+
      '<label><span id="dt-label-a">Início</span><input id="dt-a" type="text" placeholder="DD/MM/AAAA" inputmode="numeric" autocomplete="off" maxlength="10" aria-describedby="dt-aviso"></label>'+
      '<span class="dt-ate" aria-hidden="true"></span>'+
      '<label><span>Fim</span><input id="dt-b" type="text" placeholder="DD/MM/AAAA" inputmode="numeric" autocomplete="off" maxlength="10" aria-describedby="dt-aviso"></label>'+
      '</div>'+
      '<div class="dt-folha conteudo-lista-atividades">'+cabecalhoEGradeCalendario().replace(/ id="[^"]+"/g,'')+'</div></div>'+
      '<div class="dt-rodape"><div id="dt-aviso" class="dt-aviso" aria-live="polite"><strong></strong><small></small></div><button type="button" class="dt-aplicar">Aplicar</button></div>';
    const {dlg,abrir,fechar:fecharJanela}=criarPainelAtividade('dt','Data da atividade',origem,conteudo,confirmar=>{
      recolherHoje(dlg);
      observador.disconnect();
      pararMovimento();
      if(confirmar)salvar(inicio,periodo?fim:null);
    });
    const q=s=>dlg.querySelector(s);
    const seta=document.querySelector('.campo-data .data-proxima svg');
    if(seta)q('.dt-ate').append(seta.cloneNode(true));
    const painel=q('.container-painel'), grade=q('.grade-dias-mes'), semana=q('.lista-cabecalho-semana');
    const [esquerda,direita]=painel.querySelectorAll('.grupo-icones-navegacao > span');
    esquerda.classList.add('dt-voltar');direita.classList.add('dt-avancar');
    habilitarBotao(esquerda,'Mês anterior');
    habilitarBotao(direita,'Próximo mês');
    q('.texto-mes-atual').setAttribute('aria-live','polite');
    grade.classList.add('dt-grade');
    grade.setAttribute('aria-label','Dias do mês');
    semana.setAttribute('aria-hidden','true');
    const transicoes=[], faixas=[];
    dlg.coresDoPeriodo=[];
    const espaco=q('.dt-folha'), rodape=q('.dt-rodape');
    const dimensionar=()=>{
      if(!painel.offsetWidth)return;
      // Aplicar acompanha a largura de repouso do seletor, sem seguir o quique.
      const base=getComputedStyle(marcador), trilho=getComputedStyle(modos);
      const largura=parseFloat(base.width), zoom=1.25, deslocamento=.975;
      const fim=parseFloat(trilho.borderLeftWidth)+largura*(deslocamento+zoom);
      rodape.style.setProperty('--dt-largura-acao',largura*zoom+'px');
      rodape.style.setProperty('--dt-recuo-acao',Math.max(0,parseFloat(trilho.width)-fim)+'px');
      const escala=espaco.clientWidth/painel.offsetWidth;
      painel.style.setProperty('--dt-escala',escala);
      espaco.style.height=(painel.offsetHeight*escala)+'px';
    };
    const observador=new ResizeObserver(dimensionar);
    const editando=id('formu')?.dataset.itemIdEdicao;
    const atividades=todosDados.filter(item=>!editando||String(item.id)!==editando);
    const escolhido=normalizarTexto(id('input-tipo-valor')?.value);
    const tipo=window.tiposAtividade.valido(escolhido)?escolhido:'neutro';
    grade.classList.toggle('dt-sem-tipo',tipo==='neutro');
    const campos=[id('dt-a'),id('dt-b')], aplicar=q('.dt-aplicar');
    const modos=q('.dt-modos'), marcador=modos.querySelector('.seletor');
    const botoes=[...modos.querySelectorAll('[data-modo]')];
    const agora=hoje(), reduzir=matchMedia('(prefers-reduced-motion: reduce)').matches;
    let periodo=b!=null, alvo=null;
    let referencia=dataPermitida(a)?a:agora;
    let visivel=mesInicial(referencia);
    let inicio=a,fim=b;
    let avisoTemporario='';
    campos[0].value=br(a);
    campos[1].value=br(b);

    function erro() {
      if(inicio==null)return campos[0].value?'Data inicial inválida':'';
      if(!dataPermitida(inicio))return avisoAno;
      if(!periodo)return '';
      if(fim==null)return campos[1].value?'Data final inválida':'';
      if(!dataPermitida(fim))return avisoAno;
      if(fim===inicio)return 'Use a opção “Única”.';
      if(fim<inicio)return 'O fim deve vir após o início.';
      if(dias(inicio,fim)>LIMITE)return avisoLimite;
      return '';
    }
    const completo=()=>inicio!=null&&(!periodo||fim!=null)&&!erro();
    const aviso=q('#dt-aviso'), linhas=[...aviso.children];
    const entradas=new Map();
    function atualizarAviso(textos,problema){
      const alteradas=linhas.map((linha,i)=>linha.textContent!==textos[i]);
      if(!alteradas.some(Boolean))return;
      const animar=!reduzir&&!dlg.classList.contains('oculto');
      // A cópia sai da mesma célula sem duplicar o aviso para o leitor de tela.
      if(animar){
        rodape.querySelector('.dt-aviso[aria-hidden]')?.remove();
        const anterior=aviso.cloneNode(true);
        anterior.removeAttribute('id');
        anterior.removeAttribute('aria-live');
        anterior.setAttribute('aria-hidden','true');
        linhas.forEach((linha,i)=>{
          const copia=anterior.children[i];
          if(!alteradas[i])copia.style.visibility='hidden';
          else if(entradas.has(linha)){
            const {opacity,transform}=getComputedStyle(linha);
            copia.style.opacity=opacity;
            copia.style.transform=transform;
          }
        });
        aviso.before(anterior);
        anterior.animate([{opacity:1,translate:'0 0'},{opacity:0,translate:'0 -3px'}],
          {duration:100,easing:'ease-in',fill:'forwards'}).onfinish=()=>anterior.remove();
      }
      aviso.classList.toggle('dt-erro',!!problema);
      aviso.classList.toggle('dt-pendente',aplicar.disabled&&!problema);
      linhas.forEach((linha,i)=>{
        if(!alteradas[i])return;
        entradas.get(linha)?.cancel();
        entradas.delete(linha);
        linha.textContent=textos[i];
        if(!animar||!textos[i])return;
        const entrada=linha.animate([{opacity:0,transform:'translateY(4px)'},{opacity:1,transform:'none'}],
          {duration:180,delay:60,easing:'cubic-bezier(.2,0,.2,1)',fill:'backwards'});
        entradas.set(linha,entrada);
        entrada.onfinish=()=>entradas.delete(linha);
      });
    }
    function mensagem(){
      const problema=erro()||avisoTemporario;
      const pedindoFim=periodo&&inicio!=null&&fim==null;
      const valido=completo();
      let primeira=periodo?'Escolha o início':'Escolha o dia',segunda=periodo?'Até 14 dias':'';
      if(problema){
        primeira=problema;
        if(dataPermitida(inicio)&&periodo)segunda='Até '+br(fimMaximo(inicio)).slice(0,5);
        else segunda='';
      }else if(pedindoFim){
        primeira='Escolha o fim';
        segunda='Até '+br(fimMaximo(inicio)).slice(0,5)+' · 14 dias';
      }else if(valido){
        primeira=periodo?dias(inicio,fim)+' dias':'1 dia';
        segunda=periodo?'Limite de 14 dias':extenso.format(inicio).split(',')[0];
      }
      aplicar.disabled=!valido||!!avisoTemporario;
      atualizarAviso([primeira,segunda],problema);
      campos[0].setAttribute('aria-invalid',String(!!campos[0].value&&!dataPermitida(inicio)));
      campos[1].setAttribute('aria-invalid',String(!!campos[1].value&&!!erro()&&dataPermitida(inicio)&&periodo));
    }
    const esperaFim=()=>periodo && dataPermitida(inicio) && (alvo===1||(!fim&&alvo!==0));
    const habilitarSeta=(botao,ativa)=>{
      botao.setAttribute('aria-disabled',String(!ativa));
      botao.tabIndex=ativa?0:-1;
    };
    function prepararDia(el,celula){
      const d=dataCivilJiesc(celula.dataCompleta);
      el.dataset.t=d;
      el.dataset.data=celula.dataCompleta;
      if(!dataPermitida(d))el.setAttribute('aria-disabled','true');
      el.setAttribute('aria-label',d==null?celula.dataCompleta:extenso.format(d));
      if(d===agora)el.setAttribute('aria-current','date');
    }
    // Guarda as pontas na escala da grade. Uma nova interação começa na
    // posição já desenhada, mesmo durante um movimento anterior.
    let trechos=new Map(), quadro=0;
    function pararMovimento(){
      cancelAnimationFrame(quadro);
      grade.querySelectorAll('.dt-retirando').forEach(svg=>svg.remove());
      trechos.clear();
    }
    function desenharPeriodo(marcacao,dados,atividade,mudouMes){
      cancelAnimationFrame(quadro);
      if(mudouMes||reduzir)pararMovimento();
      const animar=!mudouMes&&!reduzir;
      const novos=new Map();
      function compor(svg,indices,rascunho,brilho,fundo,focos,recorte,gradiente){
        const grupo=document.createElementNS(svg.namespaceURI,'g');
        grupo.append(brilho,fundo,focos);
        svg.append(grupo);
        if(!rascunho){grupo.classList.add('dt-faixa-existente');return}
        grupo.classList.add('dt-trecho');
        const primeiro=dataCivilJiesc(marcacao[indices[0]].dataCompleta);
        const ultimo=dataCivilJiesc(marcacao[indices.at(-1)].dataCompleta);
        // O dia atual divide uma linha em duas partes independentes.
        const chave=Math.floor(indices[0]/7)+'/'+(primeiro>agora);
        const largura=svg.viewBox.baseVal.width;
        const x=Number(fundo.getAttribute('x')),w=Number(fundo.getAttribute('width'));
        const diametro=Number(fundo.getAttribute('height'))/largura;
        const destino={a:x/largura,b:(x+w)/largura,op:1};
        const anterior=trechos.get(chave);
        const direita=ultimo<primeiroAnterior;
        const origem=anterior?.atual||encolhido(destino,diametro,direita);
        const parte={grupo,svg,formas:[brilho,fundo,recorte],largura,diametro,primeiro,ultimo,
          origem,destino,atual:destino};
        // O gradiente não acompanha a largura animada. Cada cor fica no seu dia.
        gradiente.setAttribute('gradientUnits','userSpaceOnUse');
        gradiente.setAttribute('x1',x);
        gradiente.setAttribute('x2',x+w);
        novos.set(chave,parte);
      }
      const primeiroAnterior=trechos.size?Math.min(...Array.from(trechos.values(),p=>p.primeiro)):inicio;
      pintarFaixasCalendario(marcacao,grade,dados,dlg.coresDoPeriodo,{atividade,compor});
      if(!animar){trechos=novos;return}

      // Conserva a linha que está saindo até ela terminar de encolher.
      for(const [chave,parte] of trechos){
        // Uma faixa cancelada antes do primeiro quadro ainda é invisível.
        if(novos.has(chave)||parte.atual.op===0){
          parte.grupo.remove();
          if(parte.saindo&&!parte.svg.querySelector('.dt-trecho'))parte.svg.remove();
          continue;
        }
        const {svg,atual,diametro,ultimo}=parte;
        if(!svg.isConnected){
          svg.querySelectorAll('.dt-faixa-existente').forEach(g=>g.remove());
          svg.classList.replace('jiesc-faixas','jiesc-faixas-saindo');
          svg.classList.add('dt-retirando');
          grade.append(svg);
        }
        parte.saindo=true;
        parte.origem=atual;
        parte.destino=encolhido(atual,diametro,inicio!=null&&ultimo<inicio);
        novos.set(chave,parte);
      }
      trechos=novos;
      const mover=Array.from(novos.values()).filter(({origem:o,destino:d})=>
        Math.abs(o.a-d.a)+Math.abs(o.b-d.b)>.0001||o.op!==d.op);
      if(!mover.length)return;
      const duracao=240,comeco=performance.now();
      function animarPontas(tempo){
        const t=Math.max(0,Math.min(1,(tempo-comeco)/duracao));
        const fracao=1-(1-t)**3;
        for(const parte of mover){
          const {origem:o,destino:d,largura,formas,grupo}=parte;
          const a=o.a+(d.a-o.a)*fracao,b=o.b+(d.b-o.b)*fracao,op=o.op+(d.op-o.op)*fracao;
          parte.atual={a,b,op};
          for(const forma of formas){
            forma.setAttribute('x',a*largura);
            forma.setAttribute('width',(b-a)*largura);
          }
          if(o.op!==d.op)grupo.style.opacity=op;
        }
        if(t<1){quadro=requestAnimationFrame(animarPontas);return}
        for(const [chave,parte] of trechos){
          if(parte.saindo){parte.svg.remove();trechos.delete(chave)}
        }
      }
      animarPontas(comeco);
    }
    function encolhido(alvo,diametro,direita){
      const a=direita?alvo.b-diametro:alvo.a;
      return {a,b:a+diametro,op:0};
    }
    let ultimaPintura='';
    function colorir(hover=null) {
      if(grade.dataset.mes===String(visivel)&&campos.some(c=>c===document.activeElement&&c.value.length>0&&c.value.length<10))return;
      const ateFixo=periodo&&completo()?fim:inicio;
      const antecipar=esperaFim() && periodoValido(inicio,hover);
      const ate=antecipar?hover:ateFixo;
      const chave=[visivel,inicio,ate].join('/');
      if(ultimaPintura===chave){
        // Confirmar a prévia do ponteiro não reinicia o movimento.
        if(hover==null)for(const el of grade.querySelectorAll('li')){
          el.setAttribute('aria-pressed',String(el.classList.contains('dt-selecionado')));
        }
        return;
      }
      ultimaPintura=chave;
      const incluir=dataPermitida(inicio);
      const rascunho=incluir?{
        // A seleção deve continuar visível mesmo com a prioridade oculta no calendário.
        tipo,rascunho:true,data:br(inicio),data_fim:ate>inicio?iso(ate):null
      }:null;
      const dados=rascunho?[rascunho,...atividades]:atividades;
      const info=informacoesParaMes(mes(visivel),ano(visivel));
      const ordem=calcularSequenciaDiasSemana(info.primeiroDia);
      const marcacao=marcarDiasDoMes(ordem,info,mes(visivel),ano(visivel),dados);
      const mudouMes=grade.dataset.mes!==String(visivel);
      if(mudouMes){
        grade.dataset.mes=visivel;
        q('.texto-mes-atual').textContent=nomesMeses[mes(visivel)]+' '+ano(visivel);
        preencherSemana(ordem,semana);
        preencherGrade(marcacao,grade,prepararDia);
      }
      // Reaproveita os 35 elementos ao mover o ponteiro ou ajustar as datas.
      // Assim o foco e a posição do dia sob o ponteiro permanecem estáveis.
      const celulas=grade.querySelectorAll('li');
      marcacao.forEach((celula,i)=>{
        const el=celulas[i],d=Number(el.dataset.t);
        if(!mudouMes){
          el.removeAttribute('data-lista-tipos');
          el.removeAttribute('data-indice-cor');
          el.removeAttribute('data-jiesc-tipos');
          for(const [k,v] of Object.entries(celula.attrs||{}))el.setAttribute(k,v);
        }
        el.className=(celula.classe+' dt-dia').trim();
        el.classList.toggle('dt-fora',celula.tipo!=='atual');
        el.classList.toggle('dt-selecionado',incluir&&d>=inicio&&d<=ate);
        el.setAttribute('aria-pressed',String(incluir&&d>=inicio&&d<=ateFixo));
        el.tabIndex=d===referencia?0:-1;
      });
      desenharPeriodo(marcacao,dados,rascunho,mudouMes);
    }
    function render(movimento=0) {
      dlg.classList.toggle('dt-intervalo',periodo);
      marcador.classList.toggle('marcador-local-casa',periodo);
      botoes.forEach((btn,i)=>{
        const ativo=periodo===(i===1);
        btn.classList.toggle('ativo',ativo);
        btn.setAttribute('aria-pressed',String(ativo));
      });
      id('dt-label-a').textContent=periodo?'Início':'Data';
      campos[1].disabled=!periodo;
      campos.forEach((c,i)=>c.parentElement.classList.toggle('dt-destino',alvo===i||alvo==null&&(i===0?inicio==null:esperaFim())));
      mensagem();
      habilitarSeta(esquerda,visivel>PRIMEIRA_DATA);
      habilitarSeta(direita,visivel<mesInicial(ULTIMA_DATA));
      if(mesInicial(referencia)!==visivel)referencia=visivel;
      const anterior=Number(grade.dataset.mes);
      if(anterior && anterior!==visivel && !reduzir){
        const dir=movimento||Math.sign(visivel-anterior);
        animarFaixasCalendario(grade,dir,()=>animarCalendario(painel,dir,()=>colorir(),transicoes),faixas);
      }else colorir();
      for(const el of grade.querySelectorAll('li'))el.tabIndex=Number(el.dataset.t)===referencia?0:-1;
    }
    function alterarMes(sentido){
      if((sentido<0?esquerda:direita).getAttribute('aria-disabled')==='true')return;
      const nova=somaMes(visivel,sentido);
      referencia=Math.min(nova+(dia(referencia)-1)*DIA,somaMes(nova,1)-DIA);
      visivel=nova;render(sentido);
    }
    function selecionar(d) {
      if(!dataPermitida(d))return;
      avisoTemporario='';
      if(esperaFim()){
        if(d<=inicio || dias(inicio,d)>LIMITE){
          avisoTemporario=d===inicio?'Escolha um dia posterior.':d<inicio?'O fim vem após o início.':avisoLimite;
          mensagem();return;
        }
        fim=d;alvo=null;
      }else{
        const manter=alvo===0&&periodo&&periodoValido(d,fim);
        inicio=d;
        if(!manter)fim=null;
        alvo=periodo&&!manter?1:null;
      }
      campos[0].value=br(inicio);campos[1].value=br(fim);
      referencia=d;
      const atual=visivel;
      visivel=mesInicial(d);
      const teclado=grade.contains(document.activeElement)&&document.activeElement.matches(':focus-visible');
      render(Math.sign(visivel-atual));
      if(teclado)grade.querySelector('[tabindex="0"]')?.focus({preventScroll:true});
    }


    botoes.forEach((btn,i)=>btn.addEventListener('click',()=>{
      if(periodo===(i===1))return;
      if(!reduzir)modos.classList.add('dt-alternando');
      periodo=i===1;
      avisoTemporario='';
      alvo=periodo && inicio!=null && fim==null?1:null;
      if(!periodo){
        referencia=dataPermitida(inicio)?inicio:agora;
        visivel=mesInicial(referencia);
      }
      render();
    }));
    campos.forEach((el,i)=>{
      el.addEventListener('focus',()=>{
        alvo=i;
        avisoTemporario='';
        const selecionado=i===0?inicio:fim;
        if(dataPermitida(selecionado)){
          referencia=selecionado;visivel=mesInicial(selecionado);
        }
        render();
        el.select();
      });
      el.addEventListener('input',()=>{
        avisoTemporario='';
        let cursor=el.value.slice(0,el.selectionStart).replace(/\D/g,'').length;
        const digitos=el.value.replace(/\D/g,'').slice(0,8);
        el.value=digitos.replace(/^(\d{2})(\d)/,'$1/$2').replace(/^(\d{2}\/\d{2})(\d)/,'$1/$2');
        cursor+=Number(cursor>2)+Number(cursor>4);
        el.setSelectionRange(cursor,cursor);
        const d=dataCivilJiesc(el.value);
        if(i===0){
          inicio=d;
          if(!periodo){fim=null;campos[1].value='';}
        }else fim=d;
        if(dataPermitida(d)){
          referencia=d;visivel=mesInicial(d);
        }
        render();
      });
      el.addEventListener('keydown',e=>{
        if(e.key!=='Enter')return;
        e.preventDefault();
        if(i===0&&periodo&&dataPermitida(inicio))campos[1].focus();
        else if(!aplicar.disabled)aplicarDatas();
      });
    });
    esquerda.addEventListener('click',()=>alterarMes(-1));
    direita.addEventListener('click',()=>alterarMes(1));
    grade.addEventListener('click',e=>{
      const btn=e.target.closest('.dt-dia');
      if(btn)selecionar(Number(btn.dataset.t));
    });
    grade.addEventListener('pointerover',e=>{
      if(e.pointerType==='touch'||!esperaFim())return;
      const btn=e.target.closest('.dt-dia');
      if(btn)colorir(Number(btn.dataset.t));
    });
    grade.addEventListener('pointerleave',()=>{if(esperaFim())colorir()});
    grade.addEventListener('keydown',e=>{
      if(!e.target.matches('.dt-dia'))return;
      const d=Number(e.target.dataset.t), semana=[...grade.children].indexOf(e.target)%7;
      const setas={ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7,Home:-semana,End:6-semana};
      if(e.key==='PageUp'||e.key==='PageDown'){
        e.preventDefault();
        (e.key==='PageUp'?esquerda:direita).click();
      }else if(Object.hasOwn(setas,e.key)){
        e.preventDefault();
        const prox=d+setas[e.key]*DIA;
        const novoMes=mesInicial(prox);
        if(novoMes<visivel&&esquerda.getAttribute('aria-disabled')==='true'||novoMes>visivel&&direita.getAttribute('aria-disabled')==='true')return;
        const sentido=Math.sign(novoMes-visivel);
        referencia=prox;
        visivel=novoMes;
        render(sentido);
      }else return;
      grade.querySelector('[tabindex="0"]')?.focus({preventScroll:true});
      if(esperaFim())colorir(referencia);
    });
    function aplicarDatas(){
      if(completo()&&!aplicar.disabled)fecharJanela(true);
    }
    aplicar.addEventListener('click',aplicarDatas);
    abrir(()=>{
      dimensionar();
      render();
      dimensionar();
      observador.observe(espaco);
      observador.observe(painel);
      observador.observe(marcador);
    });
  }
  window.criarPainelAtividade=criarPainelAtividade;
  window.datasAtividade={instalar,validar,rotular,anoPermitido,avisoAno,trocarDias,recolherHoje,animarNumeros};
})();
