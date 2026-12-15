(() => {
 const bases=['atividades-proximas','carga-horaria','plataformas','configuracoes','calendario','drives','material'];
 const abas={material:'btn-material',calendario:'btn-calendario','atividades-proximas':'bnt-proximo','carga-horaria':'btn-material',drives:'btn-material',plataformas:'btn-material',configuracoes:'btn-config'};
 const materiais={'carga-horaria':'material-horario',drives:'material-drive',plataformas:'material-plataformas'};
 let restaurando=false,pendente=location.pathname!=='/',confirmacao=null,timer=0;
 const visivel=el=>el&&!el.hidden&&!el.classList.contains('oculto')&&getComputedStyle(el).display!=='none';
 const ordemAbertura=new WeakMap();
 let ordem=0;
 document.addEventListener('click',evento=>{
  const card=evento.target.closest?.('.card-titulo')?.closest('.card-atividade.aberto');
  if(card)ordemAbertura.set(card,++ordem);
 });
 const manualAberto=()=>document.querySelector('#modal-manual-overlay.aberto:not(.saindo)');
 function estado(){
  const aba=document.querySelector('.nav-btn.active')?.id;
  let base=Object.keys(abas).find(k=>abas[k]===aba)||'calendario';
  if(aba==='btn-material')base=Object.keys(materiais).find(k=>document.getElementById(materiais[k])?.classList.contains('material-aberto'))||'material';
  let caminho=aba==='btn-material'&&base!=='material'?'material-'+base:base,dia='';
  if(base==='calendario'&&visivel(document.querySelector('#painel-tarefas-dia'))){caminho+='-'+prioridadeSelecionadaDia;dia=dataSelecionadaStr;}
  const seletor=base==='calendario'?'#lista-atividades-dia':base==='atividades-proximas'?'#lista-atividades-proximas':null;
  const abertos=seletor?[...document.querySelectorAll(seletor+' .card-atividade.aberto')]:[];
  const card=abertos.sort((a,b)=>(ordemAbertura.get(b)||0)-(ordemAbertura.get(a)||0))[0];
  if(card){
   const item=todosDados.find(a=>String(a.id)===card.dataset.itemId);
   if(item){
    caminho=base+'-'+item.prioridade+'-'+item.id;
    if(!periodoJiesc(item)&&!Recorrencia.regra(item).tipo)dia='';
   }
  }
  if(confirmacao){const el=(confirmacao.tipo==='drives'?_overlayAcessarDrive:_overlayAcessarPlataforma);if(el?.classList.contains('aberto')){caminho='material-'+confirmacao.tipo+'-'+confirmacao.id;dia='';}else confirmacao=null;}
  if(manualAberto()||document.querySelector('.horario-professores'))caminho+='-funcao-de-uso';
  return {caminho:'/'+caminho,dia};
 }
 function atualizar(){
  if(restaurando||pendente||!window._salaAtual||history.state?.anexo)return;
  const s=estado(),url=new URL(location.href);
  url.pathname=s.caminho;
  url.searchParams.delete('dia');
  if(s.dia)url.searchParams.set('dia',s.dia.replaceAll('/','-'));
  if(url.pathname+url.search!==location.pathname+location.search){
   const previa=!!document.querySelector('#formu')&&s.caminho.endsWith('-funcao-de-uso');
   history.pushState(previa?{previa:true}:{},'',url.pathname+url.search);
  }
 }
 function agendar(){if(timer)return;timer=setTimeout(()=>{timer=0;atualizar();},100);}
 const driveOriginal=_exibirConfirmacaoAcessarDrive;
 _exibirConfirmacaoAcessarDrive=function(link,...args){const item=_drives.find(d=>d.link===link);confirmacao=item?{tipo:'drives',id:item.id}:null;const r=driveOriginal(link,...args);agendar();return r;};
 const portalOriginal=_exibirConfirmacaoAcessarPlataforma;
 _exibirConfirmacaoAcessarPlataforma=function(link,...args){const id=link==='https://www.sesieducacao.com.br/publico/index.php'?'portal-1':link==='https://sesigoias.com.br/portal-aluno/'?'portal-2':null;confirmacao=id?{tipo:'plataformas',id}:null;const r=portalOriginal(link,...args);agendar();return r;};
 const esperar=async teste=>{for(let i=0;i<60;i++){if(teste())return true;await new Promise(r=>setTimeout(r,50));}return false;};
 async function restaurar(entrada){
  if(restaurando||!window._salaAtual)return;
  let caminho=decodeURIComponent(location.pathname).replace(/^\/+|\/+$/g,'');
  if(caminho.startsWith('material-')&&!caminho.startsWith('material-funcao-de-uso'))caminho=caminho.slice('material-'.length);
  const base=bases.find(b=>caminho===b||caminho.startsWith(b+'-'));if(!base){pendente=false;return;}
  entrada?.preventDefault();
  restaurando=true;pendente=false;
  try{
   document.querySelectorAll('.card-atividade.aberto').forEach(el=>el.classList.remove('aberto'));
   if(abaTarefas)fecharPainelDia();document.getElementById('botao-fechar-manual')?.click();document.querySelector('.horario-professores .fechar')?.click();
   for(const el of [_overlayAcessarDrive,_overlayAcessarPlataforma]){if(el)_fecharModalConfirmacao(el);}confirmacao=null;
   resetarEditorCalendario();
   resetarEditorMaterial();
   const btn=document.getElementById(abas[base]);moverParaBtn(btn);atualizarNomeAbaSemTransicao(btn.id);renderAbaAtivaSemTransicao(btn.id);atualizarModoBotaoAcao(sessao?'admin':'aluno',btn.id);
   if(materiais[base]){await esperar(()=>document.getElementById(materiais[base]));const material=document.getElementById(materiais[base]);if(material&&!material.classList.contains('material-aberto'))material.querySelector('.parte-fixa-material')?.click();}
   const manual=caminho.endsWith('-funcao-de-uso');let sufixo=caminho.slice(base.length).replace(/^-/, '').replace(/-?funcao-de-uso$/,'');
   if(base==='calendario'||base==='atividades-proximas'){
    const m=sufixo.match(/^(baixa|alta|casa|sala)(?:-(.+))?$/);
    if(m){
     await (base==='calendario'?carregamentoCalendario:carregamentoProximas);
     if(pendente||!btn.classList.contains('active')||falhaAtividades)return;
     const item=m[2]?todosDados.find(a=>String(a.id)===m[2]):null;
     if(base==='calendario'){
      const consulta=new URL(location.href).searchParams.get('dia')?.replaceAll('-','/');
      const hoje=new Date();
      const data=consulta && dataCivilJiesc(consulta)!==null && (!item||atividadeNoDia(item,consulta))
        ? consulta : item?dataParaAbrirAtividade(item):formatarDataParaComparacao(hoje.getDate(),hoje.getMonth(),hoje.getFullYear());
      const [d,mes,ano]=data.split('/').map(Number);
      mesAtual=mes-1;
      anoAtual=ano;
      renderizarCalendarioComEventos();
      abrirPainelDia(d,mes-1,data,item?.prioridade || prioridadeDoLink(m[1]));
     }else if(item&&!proximasCasaCache?.some(a=>a.id===item.id)){
      atualizarCacheAtividadesProximas(item.id);
      renderizarListaAtividadesProximas();
     }
     if(item){
      const card=document.querySelector('.card-atividade[data-item-id="'+CSS.escape(String(item.id))+'"]');
      card?.querySelector('.card-titulo')?.click();
      card?.scrollIntoView({block:'nearest'});
     }
    }
   }else if(base==='drives'&&sufixo){await carregarDrives();const item=_drives.find(d=>String(d.id)===sufixo);if(item)_exibirConfirmacaoAcessarDrive(item.link,nomeComFuncao(item.professor,item.prefixo_autor)+' ('+(item.nome_area||item.area)+')',item.area,item.cor_area);}
   else if(base==='plataformas'&&sufixo){const portais={'portal-1':['https://www.sesieducacao.com.br/publico/index.php','Portal SESI Educação'],'portal-2':['https://sesigoias.com.br/portal-aluno/','Portal do Estudante']};if(portais[sufixo])_exibirConfirmacaoAcessarPlataforma(...portais[sufixo]);}
   if(manual && base==='calendario') {
     await carregamentoCalendario;
     if(pendente || !btn.classList.contains('active')) return;
   }
   if(manual)abrirModalManual(btn.id);
  }finally{restaurando=false;if(pendente)restaurar();}
 }
 document.addEventListener('DOMContentLoaded',()=>{
   document.addEventListener('sala-identificada', e=>{if(pendente)restaurar(e);});
   new MutationObserver(agendar).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['class']});
   if(history.state?.anexo)history.replaceState(null,'',location.href);
   document.addEventListener('click',agendar);
   window.addEventListener('popstate',e=>{
    if(e.state?.anexo){abrirAnexoNoVisualizador(e.state.anexo,true);return;}
    if(overlayViewer?.classList.contains('aberto')){fecharVisualizador(true);return;}
    if(document.querySelector('#formu') && document.querySelector('#botao-navbar-adicionar.active')){
     const manual=manualAberto();
     if(manual && !location.pathname.endsWith('-funcao-de-uso')){
      manual.querySelector('#botao-fechar-manual')?.click();
      return;
     }
     if(e.state?.previa && !manual){
      abrirModalManual('botao-navbar-adicionar');
      return;
     }
    }
    pendente=true;restaurar();
   });
  if(pendente)restaurar();else agendar();
 },{once:true});
})();






