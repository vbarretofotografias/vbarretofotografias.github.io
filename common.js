// Funções compartilhadas pela galeria e pelo painel.
(function () {
  const C = window.CONFIG || {};

  const ERROS = {
    galeria_nao_encontrada: 'Não encontramos esta galeria. Confira se o link está completo.',
    galeria_indisponivel: 'Esta galeria não está disponível no momento.',
    senha_incorreta: 'Senha incorreta.',
    cliente_obrigatorio: 'Informe o nome do cliente.',
    link_pasta_invalido: 'O link da pasta do Drive não parece válido. Copie o link da pasta (não de uma foto).',
    pasta_inacessivel: 'Não consegui abrir essa pasta. Ela precisa estar dentro da pasta compartilhada com a conta do site (como Editor).',
    nao_foi_possivel_compartilhar: 'Não consegui compartilhar a pasta. Verifique se a conta é dona da pasta.',
    pasta_sem_fotos: 'A pasta não tem fotos (JPG, PNG…). Confira se escolheu a pasta certa.',
    acao_invalida: 'Ação inválida.',
    sem_config: 'O site ainda não foi configurado: falta colar a URL do Apps Script em config.js.',
    rede: 'Não foi possível conectar. Verifique sua internet e tente de novo.'
  };

  function configurado() {
    return !!C.API_URL && /^https:\/\//.test(C.API_URL);
  }

  async function apiGet(params) {
    if (!configurado()) throw new Error('sem_config');
    const url = C.API_URL + '?' + new URLSearchParams(params).toString();
    let r;
    try { r = await fetch(url, { redirect: 'follow' }); } catch (e) { throw new Error('rede'); }
    const data = await r.json().catch(() => ({ ok: false, error: 'rede' }));
    if (!data.ok) throw new Error(data.error || 'rede');
    return data;
  }

  // POST sem cabeçalho Content-Type personalizado = sem "preflight" de CORS (o Apps Script não responde a ele)
  async function apiPost(body) {
    if (!configurado()) throw new Error('sem_config');
    let r;
    try {
      r = await fetch(C.API_URL, { method: 'POST', body: JSON.stringify(body), redirect: 'follow' });
    } catch (e) { throw new Error('rede'); }
    const data = await r.json().catch(() => ({ ok: false, error: 'rede' }));
    if (!data.ok) throw new Error(data.error || 'rede');
    return data;
  }

  function mensagemErro(e) {
    const k = (e && e.message) || String(e);
    return ERROS[k] || ('Erro: ' + k);
  }

  // URLs das imagens no Drive (a pasta precisa estar como "qualquer pessoa com o link").
  // Há dois endereços que o Google serve; se o primeiro falhar, o site passa a usar o segundo.
  let usarAlternativa = false;
  const idDe = (foto) => (typeof foto === 'string' ? foto : foto.id);

  function imgUrlAlternativa(foto, largura) {
    return 'https://lh3.googleusercontent.com/d/' + encodeURIComponent(idDe(foto)) + '=w' + largura;
  }
  function imgUrl(foto, largura) {
    if (foto && foto.demo) return foto.demo(largura);
    if (usarAlternativa) return imgUrlAlternativa(foto, largura);
    return 'https://drive.google.com/thumbnail?id=' + encodeURIComponent(idDe(foto)) + '&sz=w' + largura;
  }
  function downloadUrl(foto) {
    if (foto && foto.demo) return foto.demo(2400);
    return 'https://drive.google.com/uc?export=download&id=' + encodeURIComponent(idDe(foto));
  }

  // Prepara um <img>: se a 1ª URL falhar, tenta a alternativa uma vez
  function comFallback(img, foto, largura) {
    img.referrerPolicy = 'no-referrer';
    img.dataset.larg = largura;
    if (img.dataset.fb) return;
    img.dataset.fb = '1';
    img.addEventListener('error', () => {
      if (img.dataset.tentouAlt || (foto && foto.demo)) return;
      img.dataset.tentouAlt = '1';
      usarAlternativa = true;
      img.src = imgUrlAlternativa(foto, img.dataset.larg);
    });
  }

  function formatarData(iso) {
    if (!iso) return '';
    const m = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return iso;
    const meses = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho',
      'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
    return Number(m[3]) + ' de ' + meses[Number(m[2]) - 1] + ' de ' + m[1];
  }

  function tempoRelativo(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (isNaN(d)) return '';
    const s = (Date.now() - d.getTime()) / 1000;
    if (s < 60) return 'agora há pouco';
    if (s < 3600) return 'há ' + Math.floor(s / 60) + ' min';
    if (s < 86400) return 'há ' + Math.floor(s / 3600) + ' h';
    const dias = Math.floor(s / 86400);
    if (dias === 1) return 'ontem';
    if (dias < 30) return 'há ' + dias + ' dias';
    return d.toLocaleDateString('pt-BR');
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  }

  function toast(texto, tipo) {
    let box = document.querySelector('.toasts');
    if (!box) { box = document.createElement('div'); box.className = 'toasts'; document.body.appendChild(box); }
    const t = document.createElement('div');
    t.className = 'toast' + (tipo ? ' toast-' + tipo : '');
    t.textContent = texto;
    box.appendChild(t);
    requestAnimationFrame(() => t.classList.add('show'));
    setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 300); }, 3200);
  }

  function marca(el) {
    if (!el) return;
    if (C.LOGO) {
      el.innerHTML = '<img src="' + esc(C.LOGO) + '" alt="' + esc(C.FOTOGRAFO) + '">';
    } else {
      el.textContent = C.FOTOGRAFO || '';
    }
  }

  window.G = {
    C, configurado, apiGet, apiPost, mensagemErro,
    imgUrl, imgUrlAlternativa, downloadUrl, comFallback,
    formatarData, tempoRelativo, esc, toast, marca
  };
})();
