function rotuloPeriodoJiesc(item){
 const p=periodoJiesc(item);if(!p)return '';
 const inicio=new Date(p.inicio),fim=new Date(p.fim),dois=n=>String(n).padStart(2,'0');
 const data=d=>dois(d.getUTCDate())+'/'+dois(d.getUTCMonth()+1);
 return (inicio.getUTCMonth()===fim.getUTCMonth()?dois(inicio.getUTCDate()):data(inicio))+' a '+data(fim);
}
(() => {
 const ns='http://www.w3.org/2000/svg';let seq=0;const coresDias=[];
 function atualizarCorDia(d){
  const secundario=d.outros.length?d.outros[d.indice%d.outros.length]:d.base;
  const sufixo=d.cell.classList.contains('inativo')?'-inativo':'';
  const sobreposto=d.rascunho&&secundario!==d.base;
  const pesoOriginal=d.stop?.parentElement?.localName==='radialGradient'?15:50;
  const pesoBase=sobreposto?'calc(100% - '+(100-pesoOriginal)+'% * var(--dt-opacidade-letra))':pesoOriginal+'%';
  d.stop?.style.setProperty('stop-color',sobreposto?'color-mix(in srgb, rgb(var(--jiesc-fundo-'+secundario+')) calc(100% * var(--dt-opacidade-fundo)), rgb(var(--jiesc-fundo-'+d.base+')))':`rgb(var(--jiesc-fundo-${secundario}))`);
  if(!d.rascunho&&d.cell.classList.contains('dt-selecionado'))return;
  d.cell.dataset.jiescTipos=d.base+','+secundario;
  d.cell.style.setProperty('--jiesc-brilho',`color-mix(in srgb, rgb(var(--jiesc-fundo-${d.base})) 50%, rgb(var(--jiesc-fundo-${secundario})))`);
  d.cell.style.setProperty('--jiesc-letra',`color-mix(in srgb, rgb(var(--jiesc-texto-${d.base}${sufixo})) ${pesoBase}, rgb(var(--jiesc-texto-${secundario}${sufixo})))`);
 }
 setInterval(()=>{if(document.hidden)return;for(const d of coresDias.concat(document.getElementById("dt-modal")?.coresDoPeriodo||[])){if(d.outros.length>1){d.indice++;atualizarCorDia(d);}}},3000);
 window.desenharFaixasJiesc=function(calendario){
  return pintarFaixasCalendario(calendario,containerDias,todosDados,coresDias);
 };
 window.pintarFaixasCalendario=function(calendario,grade,todosDados,coresDias,previa){
  if(!grade?.isConnected || !grade.clientWidth || !grade.clientHeight || falhaAtividades)return;
  grade.querySelector('.jiesc-faixas')?.remove();const anteriores=new Map(coresDias.map(d=>[d.cell.dataset.dataCompleta,d.indice]));coresDias.length=0;
  const cells=[...grade.children].filter(el=>el.tagName==='LI');cells.forEach(c=>c.classList.remove('jiesc-dia'));
  const visivel=atividadeVisivel;
  function agrupar(periodos){
  const grupos=[];let grupo=[];
  calendario.forEach((cell,i)=>{const atuais=periodos.filter(a=>atividadeNoDia(a,cell.dataCompleta));const anterior=i?periodos.filter(a=>atividadeNoDia(a,calendario[i-1].dataCompleta)):[];
   const pode=atuais.length&&!cells[i]?.classList.contains('ativo');
   const conecta=pode&&i%7!==0&&grupo.length&&cell.tipo===calendario[i-1].tipo&&atuais.some(a=>anterior.includes(a));
   if(!conecta&&grupo.length){grupos.push(grupo);grupo=[];}if(pode){grupo.push(i);cells[i].classList.add('jiesc-dia');}
  });if(grupo.length)grupos.push(grupo);
   return grupos.map(indices=>({indices,periodos}));
  }
  const grupos=agrupar(todosDados.filter(a=>a!==previa?.atividade&&periodoJiesc(a)&&visivel(a)));
  if(previa?.atividade)grupos.push(...agrupar([previa.atividade]));
  if(!grupos.length)return;
  const svg=document.createElementNS(ns,'svg');svg.classList.add('jiesc-faixas');svg.setAttribute('aria-hidden','true');const defs=document.createElementNS(ns,'defs');svg.append(defs);grade.append(svg);
  const bounds=grade.getBoundingClientRect();svg.setAttribute('viewBox',`0 0 ${bounds.width} ${bounds.height}`);
  for(const {indices,periodos} of grupos){const rascunho=periodos[0]===previa?.atividade;const first=cells[indices[0]].getBoundingClientRect(),last=cells[indices.at(-1)].getBoundingClientRect(),x=first.left-bounds.left,y=first.top-bounds.top,w=last.right-first.left,h=first.height;
   if(!(w>0 && h>0))continue;
   const grad=document.createElementNS(ns,'linearGradient'),id='jiesc-grad-'+(++seq),centros=[];grad.id=id;grad.setAttribute('x2','100%');
   for(const i of indices){
    const atividades=todosDados.filter(a=>(rascunho||a!==previa?.atividade)&&atividadeNoDia(a,calendario[i].dataCompleta)&&visivel(a));
    const base=normalizarTexto(periodos.find(a=>atividadeNoDia(a,calendario[i].dataCompleta)).tipo);
    const outros=[...new Set(atividades.map(a=>normalizarTexto(a.tipo)))].filter(t=>t!==base&&window.tiposAtividade.valido(t));
    const r=cells[i].getBoundingClientRect(),centro=r.left+r.width/2-first.left;
    const stop=(pos,tipo)=>{const el=document.createElementNS(ns,'stop');el.setAttribute('offset',Math.max(0,Math.min(1,pos/w)));el.style.stopColor=`rgb(var(--jiesc-fundo-${tipo}))`;grad.append(el);return el;};
    let variavel;
    if(indices.length>1&&i===indices[0]){variavel=stop(centro-h/3,base);stop(centro+h/3,base);}
    else if(indices.length>1&&i===indices.at(-1)){stop(centro-h/3,base);variavel=stop(centro+h/3,base);}
    else{
     stop(centro-h/2,base);stop(centro+h/2,base);
     const radial=document.createElementNS(ns,'radialGradient'),radialId='jiesc-centro-'+(++seq);radial.id=radialId;
     variavel=document.createElementNS(ns,'stop');variavel.setAttribute('offset','.15');
     const borda=document.createElementNS(ns,'stop');borda.setAttribute('offset','1');borda.setAttribute('stop-opacity','0');borda.style.stopColor=`rgb(var(--jiesc-fundo-${base}))`;
     radial.append(variavel,borda);defs.append(radial);
     const foco=document.createElementNS(ns,'ellipse');for(const [k,v]of Object.entries({cx:x+centro,cy:y+h/2,rx:h*.9,ry:h*1.5,fill:`url(#${radialId})`}))foco.setAttribute(k,v);centros.push(foco);
    }
    const d={cell:cells[i],base,outros,rascunho,indice:anteriores.get(calendario[i].dataCompleta)||0,stop:variavel};coresDias.push(d);atualizarCorDia(d);
    // O ciclo comum não deve disputar a cor fixa do JIESC.
    cells[i].classList.remove('dia-com-multiplos-tipos');
   }
   defs.append(grad);
   if(!cells[indices[0]].classList.contains('inativo')){
    const rect=document.createElementNS(ns,'rect');for(const [k,v]of Object.entries({x,y,width:w,height:h,rx:h/2,fill:`url(#${id})`}))rect.setAttribute(k,v);const brilho=rect.cloneNode();brilho.classList.add('jiesc-faixa-brilho');const recorte=document.createElementNS(ns,'clipPath');recorte.id=id+'-recorte';recorte.append(rect.cloneNode());defs.append(recorte);const focos=document.createElementNS(ns,'g');focos.setAttribute('clip-path',`url(#${recorte.id})`);focos.append(...centros);if(previa)previa.compor(svg,indices,rascunho,brilho,rect,focos,recorte.firstChild,grad);else svg.append(brilho,rect,focos);
   }
  }
 };
 const observarGrade=new ResizeObserver(()=>{
  if(window._ultimoCalendarioJiesc)desenharFaixasJiesc(window._ultimoCalendarioJiesc);
 });
 const render=renderizarCalendario;
 renderizarCalendario=function(calendario){
  render(calendario);
  window._ultimoCalendarioJiesc=calendario;
  observarGrade.disconnect();
  observarGrade.observe(containerDias);
  desenharFaixasJiesc(calendario);
 };
 const navegar=navegarEntreMeses;let trocaFaixas=[];
 navegarEntreMeses=function(dir){return animarFaixasCalendario(containerDias,dir,()=>navegar(dir),trocaFaixas);};
 window.animarFaixasCalendario=function(containerDias,dir,redesenhar,trocaFaixas){
  trocaFaixas.forEach(({animacao,elemento,antigo})=>{animacao.cancel();if(antigo)elemento.remove();});trocaFaixas.length=0;
  const faixa=containerDias?.querySelector('.jiesc-faixas');
  const opacidade=faixa?Number(getComputedStyle(faixa).opacity):0;
  const anterior=opacidade>0?faixa.cloneNode(true):null;
  const resultado=redesenhar();
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)return resultado;
  const atual=containerDias?.querySelector('.jiesc-faixas');
  const animar=(elemento,frames,antigo)=>{const animacao=elemento.animate(frames,{duration:240,easing:'ease-out',fill:'both'});const registro={animacao,elemento,antigo};trocaFaixas.push(registro);animacao.finished.then(()=>{if(antigo)elemento.remove();animacao.cancel();const i=trocaFaixas.indexOf(registro);if(i>=0)trocaFaixas.splice(i,1);}).catch(()=>{});};
  if(anterior){anterior.classList.replace('jiesc-faixas','jiesc-faixas-saindo');containerDias.append(anterior);animar(anterior,[{opacity:opacidade,translate:'0px'},{opacity:0,translate:(-dir*6)+'px'}],true);}
  if(atual)animar(atual,[{opacity:0,translate:(dir*6)+'px'},{opacity:1,translate:'0px'}],false);
  return resultado;
 };

})();
