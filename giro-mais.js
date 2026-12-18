// Movimento do +, compartilhado pela barra e pela prévia de animações.
const giroMais = (() => {
  'use strict';
  const pi = Math.PI, volta = 2 * pi;
  const duracao = 2600, posMs = 400;
  const alturaMare = .9, inclinacaoMare = .05, faseMare = volta * 2;
  const limitar = n => Math.min(1, Math.max(0, n));
  function suave(de, ate, t) {
    const x = limitar((t - de) / (ate - de));
    return x * x * (3 - 2 * x);
  }

  // A rotação cruza o eixo de repouso na velocidade máxima quando o gesto
  // termina. Desconte a inclinação da maré para preservar a velocidade real.
  const repouso = 2.5 * volta, pico = 2.25 * volta, limite = pi / 4;
  const segundos = duracao / 1000;
  const partida = .1 * volta * segundos;
  const arcoGiro = repouso - partida;
  const expoente = (pico * segundos - partida - inclinacaoMare * faseMare) / arcoGiro;

  // A velocidade cai de pico até zero como 1 - u³. A integral percorre
  // exatamente 45° e a aceleração no extremo coincide com a do pêndulo.
  const inercia = 4 * limite / (3 * pico);
  const amortecimento = 9.5;
  const frequencia = Math.sqrt((2 / inercia) ** 2 - amortecimento ** 2);

  function pendulo(t, desvio, velocidade, perda, ritmo) {
    const impulso = (velocidade + perda * desvio) / ritmo;
    return Math.exp(-perda * t) * (desvio * Math.cos(ritmo * t) + impulso * Math.sin(ritmo * t));
  }

  function escalaDaBola(t, aposMs) {
    // A entrada ultrapassa um pouco a redução de 18% e se acomoda nela.
    const ms = t * duracao;
    const entrada = ms < 400 ? pendulo(ms / 1000, 1, 0, 10.5, 22) * (1 - suave(260, 400, ms)) : 0;
    const reducao = .18 * (1 - entrada);
    if (t < 1 || aposMs <= 0) return 1 - reducao;

    // No fim do gesto, a compressão acompanha o + até ele mudar de sentido.
    const virada = inercia * 1000;
    const carga = 1 + .2 * suave(0, virada, aposMs);
    const u = limitar((aposMs - virada) / (posMs - virada));
    // O quadrado da oscilação cria um repique menor sem ultrapassar o tamanho original.
    const perda = .28;
    const fase = u * (1.5 * pi + Math.atan(perda));
    return 1 - reducao * carga * pendulo(fase, 1, 0, perda, 1) ** 2;
  }

  function giroFlutuante(t, aposMs) {
    if (t < 1) {
      return partida * t + arcoGiro * t ** expoente + inclinacaoMare * Math.sin(faseMare * t);
    }
    const s = aposMs / 1000;
    if (s < inercia) {
      const u = s / inercia;
      return repouso + limite * u * (4 - u ** 3) / 3;
    }
    // Um único balanço amortecido, sem pausa nem inversões programadas.
    const fim = 1 - suave(.84, 1, aposMs / posMs);
    return repouso + pendulo(s - inercia, limite, 0, amortecimento, frequencia) * fim;
  }

  function balancoDaMare(t, aposMs) {
    const amplitude = (1 - limitar(aposMs / posMs)) ** 2;
    return amplitude * Math.sin((t + aposMs / duracao) * faseMare);
  }

  // Siga o ponteiro em até três diâmetros por segundo, com uma folga para
  // pequenas oscilações. A distância total de um arraste lento é livre.
  function acompanhar(origem, diametro, recuar, retomar) {
    let x = origem.clientX, y = origem.clientY, anterior = origem.timeStamp;
    const margem = Math.max(8, diametro * .18);
    let retomada, bloqueadoAte = 0;
    // Os prazos só valem para este contato. Prevalece o fim mais distante.
    function bloquear(ms) {
      const fim = performance.now() + ms;
      if (fim <= bloqueadoAte) return;
      bloqueadoAte = fim;
      if (!retomada) recuar();
      clearTimeout(retomada);
      // Retome também se o ponteiro parar de emitir eventos.
      retomada = setTimeout(() => {
        retomada = null;
        retomar();
      }, ms);
    }
    function mover(evento) {
      const intervalo = Math.min(100, Math.max(0, evento.timeStamp - anterior));
      anterior = evento.timeStamp;
      const passo = diametro * 3 * intervalo / 1000;
      const dx = evento.clientX - x, dy = evento.clientY - y;
      const distancia = Math.hypot(dx, dy);
      if (distancia > passo + margem) {
        // Meça a desaceleração a partir da nova posição, mesmo longe da origem.
        x = evento.clientX;
        y = evento.clientY;
        bloquear(800);
        return;
      }
      const fracao = Math.min(1, passo / (distancia || 1));
      x += dx * fracao;
      y += dy * fracao;
    }
    return {mover, voltarAoMais:() => bloquear(1200), encerrar:() => clearTimeout(retomada)};
  }

  // A bolinha abre espaço para o anel sem redimensionar o canvas.
  function prepararAnel(alvo) {
    const anel = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    anel.setAttribute('class', 'anel-giro');
    anel.setAttribute('viewBox', '0 0 64 64');
    anel.setAttribute('aria-hidden', 'true');
    anel.setAttribute('focusable', 'false');
    anel.innerHTML = `
      <g transform="translate(32 32) rotate(-90)">
        <circle class="anel-trilha" r="36.5"/>
        <circle class="anel-progresso" r="36.5" pathLength="1" stroke-dasharray="1 1"/>
      </g>`;
    const arco = anel.querySelector('.anel-progresso');
    alvo.append(anel);
    return (t, aposMs, reduzir = false) => {
      const saida = Math.max(0, (aposMs - 80) / (posMs - 80));
      const u = Math.min(1, t * duracao / 220) * (1 - Math.min(1, saida));
      const intensidade = u * u * (3 - 2 * u);
      const escala = reduzir ? 1 : escalaDaBola(t, aposMs);
      alvo.style.setProperty('--escala-bola', escala);
      anel.style.opacity = intensidade;
      arco.style.strokeDashoffset = 1 - t;
      if (!intensidade) return;
      const pulso = reduzir ? 0 : Math.sin(t * Math.PI) ** 2;
      anel.style.transform = 'scale(' + escala * (1 + .025 * pulso) + ')';
      arco.style.strokeWidth = 3.6 + pulso;
      arco.style.strokeOpacity = .8 - .3 * pulso;
    };
  }

  return {
    duracao, posMs, velocidadeVolta: 1.5, alturaMare, inclinacaoMare,
    balancoDaMare, giroFlutuante, escalaDaBola, prepararAnel, acompanhar
  };
})();
