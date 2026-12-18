// uma camada de cor por card. o brilho é compartilhado e cada título tem seu recorte.
window.paletaCard = (() => {
  let contador = 0;
  const montados = new WeakMap();
  const integrado = ['matematica','itinerario','linguagens','humanas','natureza']
    .map(area => 'rgb(var(--cor-' + area + '))');
  const modelo = document.createElement('template');
  modelo.innerHTML = `
    <svg class="paleta-efeitos" aria-hidden="true" focusable="false">
      <mask x="0" y="0" width="100%" height="100%" maskUnits="userSpaceOnUse">
        <rect width="100%" height="100%" fill="white"/>
        <text x="50%" y="50%" dy="-.25" text-anchor="middle" dominant-baseline="central" fill="black"></text>
      </mask>
    </svg>
    <div class="paleta-fundo" aria-hidden="true"><i></i><i></i><i></i></div>
    <div class="paleta-frente"></div>`;

  function prepararLuz() {
    if (document.getElementById('luz-paleta')) return;
    document.body.insertAdjacentHTML('beforeend', `
      <svg style="position:absolute;width:0;height:0;pointer-events:none" aria-hidden="true" focusable="false">
        <filter id="luz-paleta" x="-15%" y="-40%" width="130%" height="180%" color-interpolation-filters="sRGB">
          <feGaussianBlur stdDeviation="10"/>
          <feComponentTransfer result="luz"><feFuncA type="linear" slope=".75"/></feComponentTransfer>
          <feComposite in="SourceGraphic" in2="luz" operator="over"/>
        </filter>
      </svg>`);
  }

  function alinhar(titulo) {
    const card = titulo.closest('.card-atividade');
    const estado = montados.get(card);
    if (!estado || !titulo.clientWidth) return;
    const {recorte} = estado;
    const estilo = getComputedStyle(titulo);
    const limite = titulo.clientWidth - parseFloat(estilo.paddingLeft) - parseFloat(estilo.paddingRight);
    const nome = titulo.textContent.trim().replace(/\s+/g, ' ');
    recorte.textContent = nome;
    if (recorte.getComputedTextLength() <= limite) return;
    // medir só os prefixos necessários, sem cortar emojis nem caracteres compostos.
    const letras = segmentos ? Array.from(segmentos.segment(nome), parte => parte.segment) : Array.from(nome);
    let inicio = 0, fim = letras.length;
    while (inicio < fim) {
      const meio = Math.ceil((inicio + fim) / 2);
      recorte.textContent = letras.slice(0, meio).join('').trimEnd() + '…';
      if (recorte.getComputedTextLength() > limite) fim = meio - 1;
      else inicio = meio;
    }
    recorte.textContent = letras.slice(0, inicio).join('').trimEnd() + '…';
  }

  const segmentos = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('pt-BR') : null;
  const medidas = new ResizeObserver(entradas => {
    for (const entrada of entradas) alinhar(entrada.target);
  });

  function atualizarTitulo(titulo) {
    if (titulo?.classList.contains('card-titulo')) alinhar(titulo);
  }

  function montar(card) {
    prepararLuz();
    const [svg, fundo, frente] = modelo.content.cloneNode(true).children;
    const mascara = svg.querySelector('mask');
    const recorte = mascara.querySelector('text');
    const titulo = card.querySelector('.card-titulo');
    mascara.id = 'letras-paleta-' + (++contador);
    frente.style.setProperty('--recorte-paleta', 'url(#' + mascara.id + ')');
    frente.append(...card.childNodes);
    card.append(svg, fundo, frente);
    const estado = {svg, fundo, frente, recorte, titulo};
    montados.set(card, estado);
    medidas.observe(titulo);
    return estado;
  }

  function colorir(elemento, estado, cores) {
    const chave = cores.join('|');
    if (estado.chave === chave) return;
    estado.chave = chave;
    elemento.dataset.paleta = cores.length;
    cores.forEach((cor, i) => estado.fundo.style.setProperty('--tinta-' + (i + 1), cor));
    for (let i = cores.length + 1; i <= 5; i++) estado.fundo.style.removeProperty('--tinta-' + i);
  }

  // os banners usam apenas o fundo. o nome continua sendo texto normal.
  const visibilidade = new IntersectionObserver(entradas => {
    for (const {target, isIntersecting} of entradas) {
      if (!target.isConnected) visibilidade.unobserve(target);
      else target.toggleAttribute('data-fora-da-lista', !isIntersecting);
    }
  });
  function aplicarBanner(banner, cores) {
    let estado = montados.get(banner);
    if (cores.length < 2) {
      if (!estado) return;
      visibilidade.unobserve(banner);
      estado.fundo.remove();
      banner.removeAttribute('data-paleta');
      banner.removeAttribute('data-fora-da-lista');
      montados.delete(banner);
      return;
    }
    if (!estado) {
      prepararLuz();
      const fundo = modelo.content.querySelector('.paleta-fundo').cloneNode(true);
      banner.prepend(fundo);
      estado = {fundo};
      montados.set(banner, estado);
      visibilidade.observe(banner);
    }
    colorir(banner, estado, cores);
  }

  // cores já validadas, sem posições vazias. aceitar uma cor só restaura o card simples.
  function aplicar(card, cores) {
    let estado = montados.get(card);
    if (cores.length < 2) {
      if (!estado) return;
      medidas.unobserve(estado.titulo);
      estado.frente.replaceWith(...estado.frente.childNodes);
      estado.fundo.remove();
      estado.svg.remove();
      card.removeAttribute('data-paleta');
      montados.delete(card);
      return;
    }
    estado ??= montar(card);
    const {recorte, titulo} = estado;
    colorir(card, estado, cores);
    if (estado.nome !== titulo.textContent) {
      estado.nome = titulo.textContent;
      recorte.textContent = estado.nome.trim();
      if (titulo.isConnected) alinhar(titulo);
    }
  }

  return {aplicar, aplicarBanner, integrado, atualizarTitulo};
})();
