// Galeria do cliente
(function () {
  const C = G.C;
  const $ = (id) => document.getElementById(id);
  const DPR = Math.min(window.devicePixelRatio || 1, 2);
  const TAMANHOS = [400, 600, 800, 1200, 1600, 2000, 2400];
  const tamanho = (px) => TAMANHOS.find((t) => t >= px) || 2400;

  let galeria = null;
  let fotos = [];

  document.querySelectorAll('[data-marca]').forEach(G.marca);

  // ------------------------------------------------------------
  // Carregamento
  // ------------------------------------------------------------
  const id = new URLSearchParams(location.search).get('g');

  async function iniciar() {
    try {
      if (!id) throw new Error('galeria_nao_encontrada');
      let dados;
      if (id === 'demo') {
        dados = demo();
      } else {
        const ehAdmin = !!localStorage.getItem('galeria_admin');
        dados = (await G.apiGet({ action: 'gallery', id, nao_contar: ehAdmin ? '1' : '0' })).galeria;
      }
      galeria = dados;
      fotos = dados.fotos || [];
      await montar();
    } catch (e) {
      mostrarErro(G.mensagemErro(e));
    }
  }

  function mostrarErro(texto) {
    $('carregando').classList.add('saindo');
    $('erro').hidden = false;
    $('erro-texto').textContent = texto;
    if (C.WHATSAPP) {
      const a = $('erro-contato');
      a.hidden = false;
      a.href = 'https://wa.me/' + C.WHATSAPP + '?text=' +
        encodeURIComponent('Olá! Estou tentando acessar minha galeria de fotos: ' + location.href);
    }
  }

  // ------------------------------------------------------------
  // Montagem da página
  // ------------------------------------------------------------
  async function montar() {
    document.title = galeria.cliente + (C.FOTOGRAFO ? ' · ' + C.FOTOGRAFO : '');

    $('capa-cliente').textContent = galeria.cliente;
    $('barra-titulo').textContent = galeria.cliente;
    const sub = [galeria.titulo, G.formatarData(galeria.data)].filter(Boolean).join('  ·  ');
    $('capa-sub').textContent = sub;
    $('capa-sub').hidden = !sub;

    const pasta = galeria.pasta_url || '#';
    ['capa-baixar', 'barra-baixar'].forEach((k) => { $(k).href = pasta; });

    if (galeria.mensagem) {
      $('mensagem').hidden = false;
      $('mensagem-texto').textContent = galeria.mensagem;
      $('mensagem-assinatura').textContent = '— ' + (C.FOTOGRAFO || '');
    }

    $('contagem').textContent = fotos.length + (fotos.length === 1 ? ' foto' : ' fotos');
    montarRodape();
    montarGrade();

    // Capa: espera a imagem carregar (ou 4s) para revelar a página
    const capaFoto = fotos.find((f) => f.id === galeria.capa) || (galeria.capa ? { id: galeria.capa } : fotos[0]);
    const img = $('capa-img');
    if (capaFoto) {
      const larg = tamanho(Math.max(innerWidth, innerHeight * 1.2) * DPR);
      G.comFallback(img, capaFoto, larg);
      await new Promise((ok) => {
        const t = setTimeout(ok, 4000);
        img.onload = img.onerror = () => { clearTimeout(t); ok(); };
        img.src = G.imgUrl(capaFoto, larg);
      });
      img.classList.add('ok');
    }

    ['capa', 'fotos', 'rodape'].forEach((k) => { $(k).hidden = false; });
    $('barra').hidden = false;
    layout();
    $('carregando').classList.add('saindo');
    setTimeout(() => $('carregando').remove(), 700);

    // Barra superior aparece quando a capa sai da tela
    new IntersectionObserver(([e]) => {
      $('barra').classList.toggle('visivel', !e.isIntersecting);
    }, { threshold: 0.05 }).observe($('capa'));
  }

  function montarRodape() {
    $('rodape-assinatura').textContent = C.ASSINATURA || '';
    const links = [];
    if (C.INSTAGRAM) {
      links.push('<a href="https://instagram.com/' + encodeURIComponent(C.INSTAGRAM) +
        '" target="_blank" rel="noopener">Instagram · @' + G.esc(C.INSTAGRAM) + '</a>');
    }
    if (C.WHATSAPP) {
      links.push('<a href="https://wa.me/' + encodeURIComponent(C.WHATSAPP) +
        '" target="_blank" rel="noopener">WhatsApp</a>');
    }
    $('rodape-links').innerHTML = links.join('');
  }

  // ------------------------------------------------------------
  // Grade "justificada" (linhas com a mesma altura, sem cortar as fotos)
  // ------------------------------------------------------------
  const grade = $('grade');
  let itens = [];

  function proporcao(f) {
    if (f.w && f.h) return f.w / f.h;
    return f._r || 1.5;
  }

  function montarGrade() {
    const frag = document.createDocumentFragment();
    itens = fotos.map((f, i) => {
      const a = document.createElement('a');
      a.className = 'item';
      a.href = '#';
      a.setAttribute('aria-label', 'Abrir foto ' + (i + 1));
      a.addEventListener('click', (ev) => { ev.preventDefault(); abrir(i); });

      const img = document.createElement('img');
      img.loading = 'lazy';
      img.decoding = 'async';
      img.alt = '';
      img.addEventListener('load', () => {
        img.classList.add('ok');
        // Sem largura/altura vindas do Drive: descobre pela própria imagem e reorganiza
        if (!(f.w && f.h) && img.naturalWidth) {
          const r = img.naturalWidth / img.naturalHeight;
          if (Math.abs(r - proporcao(f)) > 0.02) { f._r = r; agendarLayout(); }
        }
      });
      a.appendChild(img);
      frag.appendChild(a);
      return { a, img, f };
    });
    grade.appendChild(frag);
  }

  function layout() {
    const W = grade.clientWidth;
    if (!W) return;
    const gap = W < 600 ? 4 : 8;
    const alvo = W < 600 ? 170 : W < 1100 ? 250 : 320;

    let y = 0;
    let linha = [];
    let soma = 0;

    const posicionar = (lista, h) => {
      let x = 0;
      lista.forEach((it) => {
        const w = proporcao(it.f) * h;
        const esq = Math.round(x);
        const larg = Math.round(x + w) - esq;
        Object.assign(it.a.style, {
          left: esq + 'px', top: Math.round(y) + 'px',
          width: larg + 'px', height: Math.round(h) + 'px'
        });
        // Escolhe o tamanho da miniatura (só aumenta, nunca diminui)
        const precisa = tamanho(larg * DPR);
        if (!it.tam || precisa > it.tam) {
          it.tam = precisa;
          G.comFallback(it.img, it.f, precisa);
          it.img.src = G.imgUrl(it.f, precisa);
          it.f._src = it.img.src;
        }
        x += w + gap;
      });
      y += h + gap;
    };

    itens.forEach((it) => {
      linha.push(it);
      soma += proporcao(it.f);
      const largura = soma * alvo + gap * (linha.length - 1);
      if (largura >= W) {
        const h = (W - gap * (linha.length - 1)) / soma;
        posicionar(linha, h);
        linha = []; soma = 0;
      }
    });
    if (linha.length) posicionar(linha, alvo); // última linha não é esticada

    grade.style.height = Math.max(0, y - gap) + 'px';
  }

  let timerLayout = null;
  function agendarLayout() {
    clearTimeout(timerLayout);
    timerLayout = setTimeout(layout, 120);
  }
  let ultimaLargura = 0;
  window.addEventListener('resize', () => {
    if (grade.clientWidth !== ultimaLargura) { ultimaLargura = grade.clientWidth; agendarLayout(); }
  });

  // ------------------------------------------------------------
  // Visualizador em tela cheia
  // ------------------------------------------------------------
  const lb = $('lightbox');
  const lbImg = $('lb-img');
  let atual = -1;
  let aberto = false;
  lbImg.referrerPolicy = 'no-referrer';
  lbImg.addEventListener('error', () => {
    const f = fotos[atual];
    if (f && !f.demo && lbImg.src.indexOf('lh3.') === -1) lbImg.src = G.imgUrlAlternativa(f, tamanhoGrande());
  });

  function tamanhoGrande() { return tamanho(Math.max(innerWidth, innerHeight) * DPR); }

  function abrir(i) {
    atual = i;
    if (!aberto) {
      aberto = true;
      lb.hidden = false;
      requestAnimationFrame(() => lb.classList.add('aberto'));
      document.body.classList.add('sem-rolagem');
      history.pushState({ lightbox: true }, '');
    }
    mostrar();
  }

  function fecharInterface() {
    aberto = false;
    lb.classList.remove('aberto');
    document.body.classList.remove('sem-rolagem');
    setTimeout(() => { if (!aberto) { lb.hidden = true; lbImg.removeAttribute('src'); } }, 250);
  }

  function fechar() { if (aberto) history.back(); }
  window.addEventListener('popstate', () => { if (aberto) fecharInterface(); });

  function mostrar() {
    const f = fotos[atual];
    $('lb-contador').textContent = (atual + 1) + ' / ' + fotos.length;
    $('lb-baixar').href = G.downloadUrl(f);

    // Mostra primeiro a miniatura (já em cache) e troca pela grande quando carregar
    lbImg.classList.remove('nitida');
    lbImg.src = f._src || G.imgUrl(f, 800);
    const grande = G.imgUrl(f, tamanhoGrande());
    const pre = new Image();
    pre.referrerPolicy = 'no-referrer';
    const alvo = atual;
    pre.onload = () => { if (atual === alvo) { lbImg.src = grande; lbImg.classList.add('nitida'); } };
    pre.src = grande;

    // Pré-carrega as vizinhas
    [atual + 1, atual - 1].forEach((j) => {
      if (fotos[j]) { const p = new Image(); p.referrerPolicy = 'no-referrer'; p.src = G.imgUrl(fotos[j], tamanhoGrande()); }
    });

    $('lb-ant').disabled = atual === 0;
    $('lb-prox').disabled = atual === fotos.length - 1;
  }

  const anterior = () => { if (atual > 0) { atual--; mostrar(); } };
  const proxima = () => { if (atual < fotos.length - 1) { atual++; mostrar(); } };

  $('lb-fechar').addEventListener('click', fechar);
  $('lb-ant').addEventListener('click', anterior);
  $('lb-prox').addEventListener('click', proxima);
  $('lb-palco').addEventListener('click', (e) => { if (e.target.id === 'lb-palco') fechar(); });

  document.addEventListener('keydown', (e) => {
    if (!aberto) return;
    if (e.key === 'Escape') fechar();
    else if (e.key === 'ArrowLeft') anterior();
    else if (e.key === 'ArrowRight') proxima();
  });

  // Deslizar no celular
  let toqueX = null, toqueY = null;
  lb.addEventListener('touchstart', (e) => {
    toqueX = e.touches[0].clientX; toqueY = e.touches[0].clientY;
  }, { passive: true });
  lb.addEventListener('touchend', (e) => {
    if (toqueX === null) return;
    const dx = e.changedTouches[0].clientX - toqueX;
    const dy = e.changedTouches[0].clientY - toqueY;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) { dx < 0 ? proxima() : anterior(); }
    else if (dy > 90 && Math.abs(dy) > Math.abs(dx)) { fechar(); }
    toqueX = toqueY = null;
  }, { passive: true });

  // ------------------------------------------------------------
  // Galeria de demonstração: abra index.html?g=demo
  // ------------------------------------------------------------
  function demo() {
    const ids = [1015, 1016, 1018, 1019, 1020, 1021, 1022, 1024, 1025, 1026, 1027, 1028,
      1029, 1031, 1033, 1035, 1036, 1037, 1038, 1039, 1040, 1041, 1043, 1044];
    const formatos = [[3, 2], [2, 3], [3, 2], [4, 5], [3, 2], [2, 3], [16, 9], [3, 2], [2, 3], [1, 1], [3, 2], [2, 3]];
    return {
      cliente: 'Marina & Rafael',
      titulo: 'Ensaio pré-casamento',
      data: '2026-11-22',
      mensagem: 'Foi um prazer enorme fotografar vocês. Espero que cada foto traga de volta a leveza daquela tarde. Com carinho!',
      capa: 'p1015',
      pasta_url: '#',
      fotos: ids.map((pid, i) => {
        const [w, h] = formatos[i % formatos.length];
        return {
          id: 'p' + pid, nome: 'foto-' + (i + 1) + '.jpg', w: w * 1000, h: h * 1000,
          demo: (larg) => 'https://picsum.photos/id/' + pid + '/' + larg + '/' + Math.round(larg * h / w)
        };
      })
    };
  }

  iniciar();
})();
