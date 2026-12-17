// Painel do fotógrafo
(function () {
  const C = G.C;
  const $ = (id) => document.getElementById(id);
  const CHAVE = 'galeria_admin';

  let senha = localStorage.getItem(CHAVE) || '';
  let galerias = [];
  let editando = null; // id da galeria em edição (null = nova)

  document.querySelectorAll('[data-marca]').forEach(G.marca);

  const api = (action, dados) => G.apiPost(Object.assign({ action, senha }, dados || {}));

  function linkDa(g) {
    return new URL('./', location.href).href + '?g=' + encodeURIComponent(g.id);
  }

  function linkWhats(g) {
    const texto = (C.MENSAGEM_WHATSAPP || '{link}')
      .replace(/\{cliente\}/g, g.cliente)
      .replace(/\{link\}/g, linkDa(g));
    return 'https://wa.me/?text=' + encodeURIComponent(texto);
  }

  // ------------------------------------------------------------
  // Login
  // ------------------------------------------------------------
  async function iniciar() {
    if (!G.configurado()) {
      mostrarLogin();
      $('login-erro').textContent = G.mensagemErro(new Error('sem_config'));
      return;
    }
    if (!senha) return mostrarLogin();
    try {
      await carregar();
      mostrarPainel();
    } catch (e) {
      if (e.message === 'senha_incorreta') { sair(); return; }
      mostrarPainel();
      G.toast(G.mensagemErro(e), 'erro');
    }
  }

  function mostrarLogin() {
    $('painel').hidden = true;
    $('login').hidden = false;
    setTimeout(() => $('senha').focus(), 50);
  }
  function mostrarPainel() {
    $('login').hidden = true;
    $('painel').hidden = false;
  }

  $('form-login').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('btn-entrar');
    $('login-erro').textContent = '';
    btn.disabled = true; btn.textContent = 'Entrando…';
    try {
      senha = $('senha').value;
      await api('login');
      localStorage.setItem(CHAVE, senha);
      mostrarPainel();
      await carregar();
    } catch (err) {
      senha = '';
      $('login-erro').textContent = G.mensagemErro(err);
    } finally {
      btn.disabled = false; btn.textContent = 'Entrar';
    }
  });

  function sair() {
    senha = '';
    localStorage.removeItem(CHAVE);
    $('senha').value = '';
    mostrarLogin();
  }
  $('btn-sair').addEventListener('click', sair);

  // ------------------------------------------------------------
  // Lista de galerias
  // ------------------------------------------------------------
  async function carregar() {
    $('lista').innerHTML = '<div class="carregando-lista"><div class="spinner escuro"></div>Carregando galerias…</div>';
    const r = await api('list');
    galerias = r.galerias || [];
    renderizar();
  }

  function renderizar() {
    const termo = $('busca').value.trim().toLowerCase();
    const lista = galerias.filter((g) =>
      !termo || (g.cliente + ' ' + g.titulo).toLowerCase().includes(termo));

    $('resumo').textContent = galerias.length
      ? galerias.length + (galerias.length === 1 ? ' galeria' : ' galerias') : '';
    $('vazio').hidden = galerias.length > 0;
    $('lista').innerHTML = lista.map(cartao).join('') ||
      (galerias.length ? '<p class="sem-resultado">Nenhuma galeria encontrada para “' + G.esc(termo) + '”.</p>' : '');
  }

  function cartao(g) {
    const sub = [g.titulo, G.formatarData(g.data)].filter(Boolean).join(' · ');
    const visto = g.acessos
      ? g.acessos + (g.acessos === 1 ? ' acesso' : ' acessos') + ' · último ' + G.tempoRelativo(g.ultimo_acesso)
      : 'ainda não acessada';
    const capa = g.capa_id ? G.imgUrl(g.capa_id, 600) : '';
    return `
      <article class="cartao${g.ativo ? '' : ' desativado'}" data-id="${G.esc(g.id)}">
        <a class="cartao-capa" href="${G.esc(linkDa(g))}" target="_blank" rel="noopener" title="Abrir galeria">
          ${capa ? `<img src="${G.esc(capa)}" alt="" loading="lazy" referrerpolicy="no-referrer"
                      onerror="if(!this.dataset.alt){this.dataset.alt=1;this.src='${G.esc(G.imgUrlAlternativa(g.capa_id, 600))}'}">` : ''}
        </a>
        <div class="cartao-info">
          <div class="cartao-topo">
            <h3>${G.esc(g.cliente)}</h3>
            <span class="selo ${g.ativo ? 'selo-ativo' : 'selo-off'}">${g.ativo ? 'No ar' : 'Desativada'}</span>
          </div>
          ${sub ? `<p class="cartao-sub">${G.esc(sub)}</p>` : ''}
          <p class="cartao-meta">${g.total_fotos} fotos · ${G.esc(visto)}</p>
          <div class="cartao-acoes">
            <a class="btn btn-pequeno btn-whats" href="${G.esc(linkWhats(g))}" target="_blank" rel="noopener">WhatsApp</a>
            <button class="btn btn-pequeno" data-acao="copiar">Copiar link</button>
            <button class="btn btn-pequeno btn-contorno-escuro" data-acao="editar">Editar</button>
          </div>
          <div class="cartao-mais">
            <button data-acao="capa">Trocar capa</button>
            <button data-acao="atualizar">Atualizar fotos</button>
            <button data-acao="ativar">${g.ativo ? 'Desativar' : 'Reativar'}</button>
            <button data-acao="excluir" class="perigo">Excluir</button>
          </div>
        </div>
      </article>`;
  }

  $('busca').addEventListener('input', renderizar);

  $('lista').addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-acao]');
    if (!btn) return;
    const id = btn.closest('.cartao').dataset.id;
    const g = galerias.find((x) => x.id === id);
    if (!g) return;
    const acao = btn.dataset.acao;

    if (acao === 'copiar') return copiar(linkDa(g));
    if (acao === 'editar') return abrirForm(g);
    if (acao === 'capa') return abrirCapa(g);

    if (acao === 'excluir') {
      const ok = confirm('Excluir a galeria de “' + g.cliente + '”?\n\nO link deixa de funcionar. ' +
        'As fotos continuam no seu Google Drive — nada é apagado lá.');
      if (!ok) return;
      return executar(btn, async () => {
        await api('delete', { id });
        galerias = galerias.filter((x) => x.id !== id);
        renderizar();
        G.toast('Galeria excluída');
      });
    }
    if (acao === 'ativar') {
      return executar(btn, async () => {
        const r = await api('update', { id, ativo: !g.ativo });
        substituir(r.galeria);
        G.toast(r.galeria.ativo ? 'Galeria no ar novamente' : 'Galeria desativada — o link mostra "indisponível"');
      });
    }
    if (acao === 'atualizar') {
      return executar(btn, async () => {
        const r = await api('refresh', { id });
        substituir(r.galeria);
        G.toast('Pronto: ' + r.galeria.total_fotos + ' fotos na galeria');
      });
    }
  });

  async function executar(btn, fn) {
    const texto = btn.textContent;
    btn.disabled = true; btn.textContent = '…';
    try { await fn(); } catch (err) { G.toast(G.mensagemErro(err), 'erro'); if (err.message === 'senha_incorreta') sair(); }
    finally { btn.disabled = false; btn.textContent = texto; }
  }

  function substituir(g) {
    const i = galerias.findIndex((x) => x.id === g.id);
    if (i >= 0) galerias[i] = g; else galerias.unshift(g);
    renderizar();
  }

  async function copiar(texto) {
    try {
      await navigator.clipboard.writeText(texto);
    } catch (_) {
      const t = document.createElement('textarea');
      t.value = texto; document.body.appendChild(t); t.select();
      document.execCommand('copy'); t.remove();
    }
    G.toast('Link copiado!');
  }

  // ------------------------------------------------------------
  // Modais
  // ------------------------------------------------------------
  function abrirModal(id) {
    const m = $(id);
    m.hidden = false;
    requestAnimationFrame(() => m.classList.add('aberto'));
    document.body.classList.add('sem-rolagem');
  }
  function fecharModal(m) {
    m.classList.remove('aberto');
    document.body.classList.remove('sem-rolagem');
    setTimeout(() => { m.hidden = true; }, 200);
  }
  document.querySelectorAll('.modal').forEach((m) => {
    m.addEventListener('click', (e) => {
      if (e.target === m || e.target.closest('[data-fechar]')) fecharModal(m);
    });
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') document.querySelectorAll('.modal.aberto').forEach(fecharModal);
  });

  // ---------- Formulário ----------
  const form = $('form-galeria');

  function abrirForm(g) {
    editando = g ? g.id : null;
    form.reset();
    $('form-erro').textContent = '';
    $('form-titulo').textContent = g ? 'Editar galeria' : 'Nova galeria';
    $('form-salvar').textContent = g ? 'Salvar' : 'Criar galeria';
    if (g) {
      form.cliente.value = g.cliente;
      form.titulo.value = g.titulo;
      form.data.value = /^\d{4}-\d{2}-\d{2}$/.test(g.data) ? g.data : '';
      form.pasta.value = 'https://drive.google.com/drive/folders/' + g.pasta_id;
      form.mensagem.value = g.mensagem;
    }
    abrirModal('modal-form');
    setTimeout(() => form.cliente.focus(), 80);
  }
  $('btn-nova').addEventListener('click', () => abrirForm(null));

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const dados = {
      cliente: form.cliente.value.trim(),
      titulo: form.titulo.value.trim(),
      data: form.data.value,
      pasta: form.pasta.value.trim(),
      mensagem: form.mensagem.value.trim()
    };
    if (!dados.cliente) { $('form-erro').textContent = 'Informe o nome do cliente.'; return; }
    if (!dados.pasta) { $('form-erro').textContent = 'Cole o link da pasta do Google Drive.'; return; }

    const btn = $('form-salvar');
    const textoOriginal = btn.textContent;
    btn.disabled = true;
    btn.textContent = editando ? 'Salvando…' : 'Lendo as fotos…';
    $('form-erro').textContent = '';
    try {
      if (editando) {
        const r = await api('update', Object.assign({ id: editando }, dados));
        substituir(r.galeria);
        fecharModal($('modal-form'));
        G.toast('Alterações salvas');
      } else {
        const r = await api('create', dados);
        substituir(r.galeria);
        fecharModal($('modal-form'));
        mostrarLink(r.galeria, true);
      }
    } catch (err) {
      $('form-erro').textContent = G.mensagemErro(err);
      if (err.message === 'senha_incorreta') sair();
    } finally {
      btn.disabled = false; btn.textContent = textoOriginal;
    }
  });

  // ---------- Link pronto ----------
  function mostrarLink(g, nova) {
    $('link-titulo').textContent = nova ? 'Galeria pronta!' : 'Link da galeria';
    $('link-desc').textContent = g.cliente + ' · ' + g.total_fotos + ' fotos. Agora é só enviar o link para o cliente.';
    $('link-input').value = linkDa(g);
    $('link-whats').href = linkWhats(g);
    $('link-abrir').href = linkDa(g);
    abrirModal('modal-link');
  }
  $('link-copiar').addEventListener('click', () => copiar($('link-input').value));
  $('link-input').addEventListener('focus', (e) => e.target.select());

  // ---------- Capa ----------
  async function abrirCapa(g) {
    const box = $('capa-grade');
    box.innerHTML = '<div class="carregando-lista"><div class="spinner escuro"></div>Carregando fotos…</div>';
    abrirModal('modal-capa');
    try {
      const r = await api('photos', { id: g.id });
      box.innerHTML = r.fotos.map((f) => `
        <button class="capa-opcao${f.id === g.capa_id ? ' escolhida' : ''}" data-foto="${G.esc(f.id)}" title="${G.esc(f.nome)}">
          <img src="${G.esc(G.imgUrl(f, 400))}" alt="" loading="lazy" referrerpolicy="no-referrer"
               onerror="if(!this.dataset.alt){this.dataset.alt=1;this.src='${G.esc(G.imgUrlAlternativa(f, 400))}'}">
        </button>`).join('');
      box.onclick = async (e) => {
        const b = e.target.closest('[data-foto]');
        if (!b) return;
        box.querySelectorAll('.capa-opcao').forEach((x) => x.classList.toggle('escolhida', x === b));
        try {
          const r2 = await api('update', { id: g.id, capa_id: b.dataset.foto });
          substituir(r2.galeria);
          fecharModal($('modal-capa'));
          G.toast('Capa atualizada');
        } catch (err) { G.toast(G.mensagemErro(err), 'erro'); }
      };
    } catch (err) {
      box.innerHTML = '<p class="form-erro">' + G.esc(G.mensagemErro(err)) + '</p>';
    }
  }

  iniciar();
})();
