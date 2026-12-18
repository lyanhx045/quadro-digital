const CACHE = 'quadro-010167041c7a';

const ARQUIVOS_OFFLINE = [
  '/Vexa.ttf?v=5c94e617cc8e',
  '/card-paleta.css?v=9824c9d0dfe2',
  '/card-paleta.js?v=d6ce75666950',
  '/plataformas.js?v=e9148e4f2a99',
  '/rascunhos.js?v=cc12cb6606c7',
  '/giro-mais.js?v=8e419a527ffd',
  '/dicas.js?v=43f3d1a65d26',
  '/dicas.css?v=d14dee76b87e',
  '/recorrencia.js?v=0876d8e292a2',
  '/periodo.css?v=953876e96324',
  '/aparencia.css?v=02147714a1b9',
  '/tipo.css?v=aa50a90b9364',
  '/aparencia.js?v=fee43d556ab8',
  '/area.js?v=02e73cd1a38f',
  '/tipo.js?v=f6202994d5ca',
  '/periodo.js?v=f7a09f376da0',
  '/chocolate-atividade.js?v=08e60a540ac4',
  '/chocolate-atividade.css?v=ef7a657c571d',
  '/chocolate-sabores.js?v=425675ea6340',
  '/chocolate-gotas.js?v=dc3114e30945',
  '/jiesc-atividade.css?v=f9ac19acb904',
  '/jiesc-atividade.js?v=c658d1e7d087',
  '/minecraft-texturas/tuff.png',
  '/minecraft-texturas/stone_granite.png',
  '/minecraft-texturas/stone_andesite.png',
  '/minecraft-texturas/stone.png',
  '/minecraft-texturas/redstone_ore.png',
  '/minecraft-texturas/lapis_ore.png',
  '/minecraft-texturas/iron_ore.png',
  '/minecraft-texturas/gravel.png',
  '/minecraft-texturas/grass_side_carried.png',
  '/minecraft-texturas/gold_ore.png',
  '/minecraft-texturas/dirt.png',
  '/minecraft-texturas/diamond_ore.png',
  '/minecraft-texturas/deepslate_iron_ore.png',
  '/minecraft-texturas/deepslate_diamond_ore.png',
  '/minecraft-texturas/deepslate.png',
  '/minecraft-texturas/copper_ore.png',
  '/minecraft-texturas/coal_ore.png',
  '/minecraft-texturas/bedrock.png',
  '/pixel-efeito.js?v=05a370d4de77',
  '/pixel-efeito.css?v=cdb0c3ec6864',
  '/minecraft-atividade.js?v=2cc7a7424e22',
  '/minecraft-atividade.css?v=b23870f26a04',
  '/halloween-atividade.css?v=05a13252ba4a',
  '/halloween-atividade.js?v=bb4a90a3fea1',
  '/navegacao-links.js?v=25b4caa2f9b0',
  '/mencoes-atividades.css?v=6f1f7a19b67f',
  '/mencoes-atividades.js?v=9478d2496d89',
  '/horario-professores.css?v=6ff3cb13e060',
  '/horario-professores.js?v=7247056a5fa5',
  '/index.html',
  '/index.css?v=5664c6c8ddee',
  '/index.js?v=8e73b95ee2c0',
  '/manifest.json',
  '/icons/notificacao-192.png',
  '/anexos-guia/conteudo.pptx',
  '/anexos-guia/lista.png',
  '/anexos-guia/notas.xlsx',
  '/anexos-guia/roteiro.pdf',
  '/anexos-guia/termos.docx'
];

async function fecharNotificacoesExibidas(atividadeId = null) {
  if (typeof self.registration.getNotifications !== 'function') return;

  const notificacoes = await self.registration.getNotifications();

  notificacoes.forEach(notificacao => {
    const idNotificacao = String(notificacao.data?.atividadeId || '');
    if (atividadeId === null || idNotificacao === String(atividadeId)) {
      notificacao.close();
    }
  });
}

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE).then(async cache => {
      for (const arquivo of ARQUIVOS_OFFLINE) {
        const resposta = await fetch(arquivo, {
          cache: 'no-store'
        });

        if (resposta.ok) {
          await cache.put(arquivo, resposta);
        }
      }
    })
  );

  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(
    (async () => {
      const cachesExistentes = await caches.keys();

      await Promise.all(
        cachesExistentes
          .filter(nome => nome.startsWith('quadro-') && nome !== CACHE)
          .map(nome => caches.delete(nome))
      );

      await fecharNotificacoesExibidas();

      await self.clients.claim();
    })()
  );
});

self.addEventListener('push', event => {
  let dados = {};

  try {
    dados = event.data ? event.data.json() : {};
  } catch (_) {
    dados = {
      title: 'Quadro Digital',
      body: event.data ? event.data.text() : '',
    };
  }

  const title = dados.title || 'Quadro Digital';
  const options = {
    body: dados.body || '',
    icon: dados.icon || '/icons/notificacao-192.png',
    tag: dados.tag,
    data: dados.data || {},
  };

  event.waitUntil((async () => {
    const atividadeId = String(options.data.atividadeId || '');

    if (atividadeId) {
      await fecharNotificacoesExibidas(atividadeId);
    }

    await self.registration.showNotification(title, options);
  })());
});

self.addEventListener('notificationclick', event => {
  event.notification.close();

  const dados = event.notification.data || {};
  const atividadeId = String(dados.atividadeId || '');
  const salaId = Number(dados.salaId);
  const destinoValido = Boolean(
    atividadeId && Number.isInteger(salaId) && salaId > 0
  );
  let destino = new URL('/', self.location.origin).href;

  if (destinoValido) {
    try {
      destino = new URL(dados.url || '/', self.location.origin).href;
    } catch (_) {}
  }

  event.waitUntil((async () => {
    try {
      if (atividadeId) await fecharNotificacoesExibidas(atividadeId);

      const janelas = await self.clients.matchAll({
        type: 'window',
        includeUncontrolled: true,
      });

      const janelaDoSite = janelas.find(janela => {
        return new URL(janela.url).origin === self.location.origin;
      });

      if (janelaDoSite) {
        await janelaDoSite.focus();

        if (destinoValido) {
          janelaDoSite.postMessage({
            type: 'abrir-atividade',
            atividadeId,
            salaId,
            ocorrencia: dados.ocorrencia,
          });
        } else {
          janelaDoSite.postMessage({ type: 'abrir-calendario' });
        }

        return;
      }

      await self.clients.openWindow(destino);
    } catch (_) {
      await self.clients.openWindow(new URL('/', self.location.origin).href);
    }
  })());
});

self.addEventListener('fetch', event => {
  const requisicao = event.request;

  if (requisicao.method !== 'GET') return;

  const url = new URL(requisicao.url);

  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;

  const arquivoPrincipal =
    requisicao.mode === 'navigate' ||
    url.pathname === '/' ||
    url.pathname === '/index.html' ||
    url.pathname === '/index.css' ||
    url.pathname === '/index.js';

  if (arquivoPrincipal) {
    event.respondWith(
      (async () => {
        try {
          const respostaNova = await fetch(requisicao, {
            cache: 'no-store'
          });

          if (respostaNova.ok) {
            const cache = await caches.open(CACHE);
            await cache.put(requisicao, respostaNova.clone());
          } else if (requisicao.mode === 'navigate') {
            const paginaInicial = await caches.match('/index.html');
            if (paginaInicial) return paginaInicial;
          }

          return respostaNova;
        } catch {
          const respostaSalva = await caches.match(requisicao, {
            ignoreSearch: true
          });

          if (respostaSalva) return respostaSalva;

          if (requisicao.mode === 'navigate') {
            return caches.match('/index.html');
          }

          return Response.error();
        }
      })()
    );

    return;
  }

  event.respondWith(
    caches.match(requisicao).then(respostaSalva => {
      if (respostaSalva) return respostaSalva;

      return fetch(requisicao).then(async respostaNova => {
        if (respostaNova.ok) {
          const cache = await caches.open(CACHE);
          await cache.put(requisicao, respostaNova.clone());
        }

        return respostaNova;
      });
    })
  );
});



