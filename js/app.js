/* ============================================================
   MADELOTUS — app.js  (vanilla JS, sem dependências)
   Catálogo + filtros + modal + WhatsApp
   ============================================================ */
(function () {
  'use strict';

  // Modelo de preço: preco_base = preço da PEÇA (móvel). A almofada (comum/externa)
  // é ADICIONAL/OPCIONAL no modal — total = peça + almofada escolhida.

  // ---- Config ----
  var WA_PHONE = '5544999999999';

  // ---- Dados (vêm de data/products-data.js) ----
  var PRODUCTS = (window.PRODUCTS || []).slice();
  var CATEGORIAS = (window.CATEGORIAS || []).slice();

  // ---- Helpers ----
  function toNumber(v) {
    if (v === null || v === undefined || v === '') return null;
    var n = parseFloat(String(v).replace(',', '.'));
    return isNaN(n) ? null : n;
  }

  function brl(n) {
    if (n === null || n === undefined) return '—';
    return 'R$ ' + Number(n).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  // Preço da PEÇA (estrutura/móvel) — menor "sem"/"preco_sem" disponível.
  // NUNCA usa comum/externa (que são a almofada adicional).
  function pecaPrice(p) {
    var cands = [];
    var pa = p.precos_almofada || {};
    var s = toNumber(pa.sem); if (s !== null) cands.push(s);
    (p.variacoes || []).forEach(function (v) {
      var vs = toNumber(v.preco_sem); if (vs !== null) cands.push(vs);
    });
    return cands.length ? Math.min.apply(null, cands) : null;
  }

  // Preço "a partir de" (card/filtro): preco_base dos dados (já é a peça); senão a peça calculada.
  // Último recurso (produtos cuja única precificação é a própria almofada, ex.: almofadas
  // decorativas): o menor comum/externa — nunca aplicado a móveis, que têm peça.
  function basePrice(p) {
    var b = toNumber(p.preco_base);
    if (b !== null) return b;
    var peca = pecaPrice(p);
    if (peca !== null) return peca;
    var pa = p.precos_almofada || {};
    var alt = [];
    ['comum', 'externa'].forEach(function (k) { var v = toNumber(pa[k]); if (v !== null) alt.push(v); });
    return alt.length ? Math.min.apply(null, alt) : null;
  }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function slugify(str) {
    return String(str).normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  }

  function waLink(nome, suffix) {
    var txt = 'Olá! Tenho interesse no produto: ' + nome;
    if (suffix) txt += ' ' + suffix;
    txt += ' — gostaria de um orçamento.';
    return 'https://wa.me/' + WA_PHONE + '?text=' + encodeURIComponent(txt);
  }

  // Normaliza busca (sem acento, minúsculo)
  function norm(s) {
    return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  }

  // Pré-computa campos derivados
  PRODUCTS.forEach(function (p) {
    p._base = basePrice(p);
    p._search = norm(p.nome + ' ' + p.categoria + ' ' + (p.ficha || ''));
  });

  // Faixa de preço global
  var allPrices = PRODUCTS.map(function (p) { return p._base; }).filter(function (n) { return n !== null; });
  var PRICE_MIN = allPrices.length ? Math.floor(Math.min.apply(null, allPrices)) : 0;
  var PRICE_MAX = allPrices.length ? Math.ceil(Math.max.apply(null, allPrices)) : 5000;

  // ============================================================
  // ESTADO DOS FILTROS
  // ============================================================
  var state = {
    categoria: 'todas',
    q: '',
    min: PRICE_MIN,
    max: PRICE_MAX
  };

  // ============================================================
  // RENDER: chips de categoria
  // ============================================================
  function renderCats() {
    var wrap = document.getElementById('catChips');
    if (!wrap) return;
    var html = '<button class="chip active" data-cat="todas">Todos<span class="count">' + PRODUCTS.length + '</span></button>';
    CATEGORIAS.forEach(function (c) {
      html += '<button class="chip" data-cat="' + esc(c.slug) + '">' + esc(c.categoria) +
        '<span class="count">' + c.produtos + '</span></button>';
    });
    wrap.innerHTML = html;
    wrap.addEventListener('click', function (e) {
      var b = e.target.closest('.chip'); if (!b) return;
      state.categoria = b.getAttribute('data-cat');
      syncCategoryUI();
      applyFilters();
      // rola até o catálogo
      var cat = document.getElementById('catalogo');
      if (cat) { var y = cat.getBoundingClientRect().top + window.pageYOffset - 90; window.scrollTo({ top: y, behavior: 'smooth' }); }
    });
  }

  // Preenche o <select> de categoria da toolbar
  function fillCategorySelect() {
    var sel = document.getElementById('filterCat');
    if (!sel) return;
    var html = '<option value="todas">Todas as categorias</option>';
    CATEGORIAS.forEach(function (c) {
      html += '<option value="' + esc(c.slug) + '">' + esc(c.categoria) + ' (' + c.produtos + ')</option>';
    });
    sel.innerHTML = html;
    sel.addEventListener('change', function () {
      state.categoria = sel.value;
      syncCategoryUI();
      applyFilters();
    });
  }

  function syncCategoryUI() {
    // chips
    document.querySelectorAll('#catChips .chip').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-cat') === state.categoria);
    });
    // select
    var sel = document.getElementById('filterCat');
    if (sel && sel.value !== state.categoria) sel.value = state.categoria;
  }

  // ============================================================
  // FILTRO + RENDER da grade
  // ============================================================
  function filtered() {
    return PRODUCTS.filter(function (p) {
      if (state.categoria !== 'todas' && slugify(p.categoria) !== state.categoria) return false;
      if (state.q && p._search.indexOf(norm(state.q)) === -1) return false;
      var b = p._base;
      if (b !== null) {
        if (b < state.min || b > state.max) return false;
      }
      return true;
    });
  }

  function cardHTML(p, i) {
    var foto = (p.fotos && p.fotos[0]) ? p.fotos[0] : '';
    var price = p._base !== null ? brl(p._base) : 'Sob consulta';
    return '' +
      '<article class="card" data-slug="' + esc(p.slug) + '" style="animation-delay:' + Math.min(i * 20, 400) + 'ms">' +
        '<div class="card__media">' +
          '<span class="card__cat">' + esc(p.categoria) + '</span>' +
          '<img loading="lazy" src="' + esc(foto) + '" alt="' + esc(p.nome) + '" onerror="this.style.opacity=.15">' +
          '<div class="card__quick"><span>Ver detalhes</span></div>' +
        '</div>' +
        '<div class="card__body">' +
          '<h3 class="card__name">' + esc(p.nome) + '</h3>' +
          '<div class="card__price"><span class="from">a partir de</span><span class="val">' + price + '</span></div>' +
          '<div class="card__foot">' +
            '<a class="card__wa" href="' + waLink(p.nome) + '" target="_blank" rel="noopener" data-nowmodal>' +
              waIconSVG(16) + ' Pedir' +
            '</a>' +
          '</div>' +
        '</div>' +
      '</article>';
  }

  function applyFilters() {
    var grid = document.getElementById('grid');
    var list = filtered();

    // contador
    var countEl = document.getElementById('resultCount');
    if (countEl) countEl.innerHTML = '<b>' + list.length + '</b> ' + (list.length === 1 ? 'produto' : 'produtos');

    if (!grid) return;
    if (!list.length) {
      grid.innerHTML =
        '<div class="empty" style="grid-column:1/-1">' +
          '<svg viewBox="0 0 24 24" fill="none" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>' +
          '<h3>Nenhum produto encontrado</h3>' +
          '<p>Ajuste os filtros ou limpe a busca para ver mais opções.</p>' +
        '</div>';
      return;
    }
    grid.innerHTML = list.map(cardHTML).join('');
  }

  // Clique no card -> abre modal (mas não se clicou no botão WhatsApp)
  function bindGridClicks() {
    var grid = document.getElementById('grid');
    if (!grid) return;
    grid.addEventListener('click', function (e) {
      if (e.target.closest('[data-nowmodal]')) return; // botão WA
      var card = e.target.closest('.card'); if (!card) return;
      openModal(card.getAttribute('data-slug'));
    });
  }

  // ============================================================
  // BUSCA (header + toolbar sincronizados)
  // ============================================================
  function bindSearch() {
    var inputs = [document.getElementById('searchHeader'), document.getElementById('searchToolbar')].filter(Boolean);
    inputs.forEach(function (inp) {
      inp.addEventListener('input', function () {
        state.q = inp.value;
        // sincroniza o outro campo
        inputs.forEach(function (other) { if (other !== inp) other.value = inp.value; });
        applyFilters();
      });
    });
  }

  // ============================================================
  // RANGE DE PREÇO (dual slider)
  // ============================================================
  function bindPriceRange() {
    var lo = document.getElementById('priceMin');
    var hi = document.getElementById('priceMax');
    var fill = document.getElementById('priceFill');
    var lblLo = document.getElementById('priceLblMin');
    var lblHi = document.getElementById('priceLblMax');
    if (!lo || !hi) return;

    [lo, hi].forEach(function (s) { s.min = PRICE_MIN; s.max = PRICE_MAX; });
    lo.value = PRICE_MIN; hi.value = PRICE_MAX;

    function update() {
      var a = parseInt(lo.value, 10);
      var b = parseInt(hi.value, 10);
      if (a > b) { // impede cruzar
        if (this === lo) { a = b; lo.value = b; }
        else { b = a; hi.value = a; }
      }
      state.min = a; state.max = b;
      var range = PRICE_MAX - PRICE_MIN || 1;
      var left = ((a - PRICE_MIN) / range) * 100;
      var right = ((b - PRICE_MIN) / range) * 100;
      if (fill) { fill.style.left = left + '%'; fill.style.width = (right - left) + '%'; }
      if (lblLo) lblLo.textContent = brl(a);
      if (lblHi) lblHi.textContent = brl(b);
      applyFilters();
    }
    lo.addEventListener('input', update);
    hi.addEventListener('input', update);
    update.call(hi);
  }

  // ============================================================
  // LIMPAR FILTROS
  // ============================================================
  function bindClear() {
    var btn = document.getElementById('clearFilters');
    if (!btn) return;
    btn.addEventListener('click', function () {
      state.categoria = 'todas'; state.q = ''; state.min = PRICE_MIN; state.max = PRICE_MAX;
      var sh = document.getElementById('searchHeader'); if (sh) sh.value = '';
      var st = document.getElementById('searchToolbar'); if (st) st.value = '';
      var lo = document.getElementById('priceMin'); var hi = document.getElementById('priceMax');
      if (lo) lo.value = PRICE_MIN; if (hi) hi.value = PRICE_MAX;
      var fill = document.getElementById('priceFill'); if (fill) { fill.style.left = '0%'; fill.style.width = '100%'; }
      var lblLo = document.getElementById('priceLblMin'); if (lblLo) lblLo.textContent = brl(PRICE_MIN);
      var lblHi = document.getElementById('priceLblMax'); if (lblHi) lblHi.textContent = brl(PRICE_MAX);
      syncCategoryUI();
      applyFilters();
    });
  }

  // ============================================================
  // MODAL DE DETALHE
  // ============================================================
  var modalState = { product: null, gallery: [], idx: 0, option: null, peca: null, opts: [] };

  var ALMOFADA_META = {
    sem:     { label: 'Sem almofada',                 desc: 'Somente a estrutura' },
    comum:   { label: 'Espuma comum + Acquablock',    desc: 'Conforto e proteção contra umidade' },
    externa: { label: 'Espuma externa + poliéster',   desc: 'Alta resistência para área externa' }
  };

  function optionLabel(key) {
    return ALMOFADA_META[key] ? ALMOFADA_META[key].label : '';
  }

  // Opções de almofada.
  //  - peca != null  => almofada é ADICIONAL: "Sem almofada" (+0) + extras (+comum/+externa).
  //  - peca == null  => produto É a almofada (ex.: almofada decorativa): comum/externa viram VARIANTES.
  function almofadaOptions(p, peca) {
    var pa = p.precos_almofada || {};
    var comum = toNumber(pa.comum), externa = toNumber(pa.externa);
    var opts = [];
    if (peca !== null) {
      if (comum === null && externa === null) return []; // não há almofada opcional -> sem seletor
      opts.push({ key: 'sem', delta: 0, isAddon: true });
      if (comum !== null) opts.push({ key: 'comum', delta: comum, isAddon: true });
      if (externa !== null) opts.push({ key: 'externa', delta: externa, isAddon: true });
      return opts;
    }
    if (comum !== null) opts.push({ key: 'comum', price: comum, isAddon: false });
    if (externa !== null) opts.push({ key: 'externa', price: externa, isAddon: false });
    return opts.length > 1 ? opts : []; // 1 variante só -> preço já é o base, sem seletor
  }

  // Valor adicional da almofada escolhida (0 = sem almofada). null quando não há peça (modo variante).
  function addonAmount() {
    if (modalState.peca === null) return null;
    var pa = modalState.product.precos_almofada || {};
    if (modalState.option === 'comum') return toNumber(pa.comum) || 0;
    if (modalState.option === 'externa') return toNumber(pa.externa) || 0;
    return 0; // 'sem'
  }

  // Mini-detalhe "Peça R$X + Almofada R$Y = R$Z" (só quando há almofada adicional escolhida).
  function breakdownHTML() {
    if (modalState.peca === null) return '';
    var amt = addonAmount();
    if (!amt) return '';
    return 'Peça ' + brl(modalState.peca) + ' + Almofada ' + brl(amt) + ' = <b>' + brl(modalState.peca + amt) + '</b>';
  }

  // Sufixo da mensagem de WhatsApp conforme a escolha da almofada.
  function waSuffix() {
    if (!modalState.opts.length) return '';
    var pa = modalState.product.precos_almofada || {};
    if (modalState.peca !== null) {
      if (!modalState.option || modalState.option === 'sem') return '(sem almofada)';
      var amt = addonAmount();
      return '+ almofada ' + optionLabel(modalState.option) + ' (+' + brl(amt) + ') — total ' + brl(modalState.peca + amt);
    }
    var pr = toNumber(pa[modalState.option]);
    return '(' + optionLabel(modalState.option) + (pr !== null ? ' — total ' + brl(pr) : '') + ')';
  }

  function openModal(slug) {
    var p = PRODUCTS.filter(function (x) { return x.slug === slug; })[0];
    if (!p) return;
    modalState.product = p;
    modalState.gallery = (p.fotos && p.fotos.length) ? p.fotos.slice() : [];
    modalState.idx = 0;

    // preço da peça + opções de almofada (adicional/opcional)
    modalState.peca = pecaPrice(p);
    modalState.opts = almofadaOptions(p, modalState.peca);
    if (modalState.opts.length) {
      // modo adicional: começa em "Sem almofada"; modo variante (sem peça): 1ª opção (mais barata)
      modalState.option = modalState.peca !== null ? 'sem' : modalState.opts[0].key;
    } else {
      modalState.option = null;
    }

    renderModal();
    var modal = document.getElementById('modal');
    modal.classList.add('open');
    document.body.classList.add('no-scroll');
  }

  function closeModal() {
    var modal = document.getElementById('modal');
    modal.classList.remove('open');
    document.body.classList.remove('no-scroll');
  }

  function galleryMainHTML() {
    var g = modalState.gallery;
    var src = g.length ? g[modalState.idx] : '';
    var multi = g.length > 1;
    return '' +
      '<div class="gallery__main">' +
        (multi ? '<button class="gallery__nav prev" id="galPrev" aria-label="Anterior">' + chevron('left') + '</button>' : '') +
        '<img id="galImg" src="' + esc(src) + '" alt="' + esc(modalState.product.nome) + '" onerror="this.style.opacity=.15">' +
        (multi ? '<button class="gallery__nav next" id="galNext" aria-label="Próxima">' + chevron('right') + '</button>' : '') +
      '</div>' +
      (multi ?
        '<div class="gallery__thumbs" id="galThumbs">' +
          g.map(function (src, i) {
            return '<img src="' + esc(src) + '" data-i="' + i + '" class="' + (i === modalState.idx ? 'active' : '') + '" alt="foto ' + (i + 1) + '" onerror="this.style.opacity=.1">';
          }).join('') +
        '</div>' : '');
  }

  function optionsHTML() {
    var opts = modalState.opts;
    if (!opts.length) return ''; // sem opções -> sem seletor (preço = só a peça)
    var addonMode = modalState.peca !== null;
    var title = addonMode ? 'Almofada (opcional)' : 'Revestimento';
    var html = '<div class="detail__block"><div class="detail__label">' + title + '</div><div class="opts">';
    opts.forEach(function (o) {
      var m = ALMOFADA_META[o.key];
      var priceTxt = addonMode ? ('+ ' + brl(o.delta || 0)) : brl(o.price);
      html += '<label class="opt' + (o.key === modalState.option ? ' selected' : '') + '" data-opt="' + o.key + '">' +
                '<span class="opt__radio"></span>' +
                '<span class="opt__info"><b>' + esc(m.label) + '</b><small>' + esc(m.desc) + '</small></span>' +
                '<span class="opt__price">' + priceTxt + '</span>' +
              '</label>';
    });
    html += '</div></div>';
    return html;
  }

  function measuresHTML() {
    var p = modalState.product;
    var vs = p.variacoes || [];
    if (!vs.length) return '';
    // se só há 1 variação sem medida útil, ainda mostramos
    var rows = vs.map(function (v) {
      var pr = toNumber(v.preco_sem);
      if (pr === null) pr = toNumber(v.preco_comum);
      if (pr === null) pr = toNumber(v.preco_externa);
      var med = v.medidas && String(v.medidas).trim() ? v.medidas : 'Padrão';
      return '<div class="measure"><span>' + esc(med) + '</span>' +
             (pr !== null ? '<b>' + brl(pr) + '</b>' : '') + '</div>';
    }).join('');
    return '<div class="detail__block"><div class="detail__label">Medidas disponíveis</div><div class="measures">' + rows + '</div></div>';
  }

  // Total ao vivo = peça + almofada selecionada (modo adicional); ou preço da variante (modo variante).
  function currentPrice() {
    var p = modalState.product;
    var pa = p.precos_almofada || {};
    if (modalState.peca !== null) {
      return modalState.peca + (addonAmount() || 0);
    }
    if (modalState.option && toNumber(pa[modalState.option]) !== null) {
      return toNumber(pa[modalState.option]);
    }
    return p._base;
  }

  function renderModal() {
    var p = modalState.product;
    var dialog = document.getElementById('modalDialog');
    var price = currentPrice();
    var showTotal = modalState.opts.length && modalState.peca !== null;

    dialog.innerHTML =
      '<button class="modal__close" id="modalClose" aria-label="Fechar">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>' +
      '</button>' +
      '<div class="gallery">' + galleryMainHTML() + '</div>' +
      '<div class="detail">' +
        '<div class="detail__cat">' + esc(p.categoria) + '</div>' +
        '<h2 class="detail__name">' + esc(p.nome) + '</h2>' +
        (p.ficha ? '<p class="detail__ficha">' + esc(p.ficha) + '</p>' : '') +
        measuresHTML() +
        optionsHTML() +
        '<div class="detail__foot">' +
          '<div class="detail__price"><span class="lbl">' + (showTotal ? 'Valor total' : 'Valor') + '</span><span class="now" id="livePrice">' + (price !== null ? brl(price) : 'Sob consulta') + '</span></div>' +
          '<div class="detail__breakdown" id="priceBreakdown" style="min-height:1.1em;font-size:.85rem;opacity:.75;margin:.15rem 0 .4rem">' + breakdownHTML() + '</div>' +
          '<a class="btn btn--wa btn--block" id="modalWA" href="' + waLink(p.nome, waSuffix()) + '" target="_blank" rel="noopener">' +
            waIconSVG(18) + ' Pedir orçamento no WhatsApp' +
          '</a>' +
          '<p class="detail__note">Resposta rápida • Atendimento personalizado</p>' +
        '</div>' +
      '</div>';

    bindModalInner();
  }

  function updateLivePrice() {
    var price = currentPrice();
    var el = document.getElementById('livePrice');
    if (el) el.textContent = price !== null ? brl(price) : 'Sob consulta';
    var bd = document.getElementById('priceBreakdown');
    if (bd) bd.innerHTML = breakdownHTML();
    var wa = document.getElementById('modalWA');
    if (wa) wa.href = waLink(modalState.product.nome, waSuffix());
  }

  function setGalleryImg(i) {
    var g = modalState.gallery;
    if (i < 0) i = g.length - 1;
    if (i >= g.length) i = 0;
    modalState.idx = i;
    var img = document.getElementById('galImg');
    if (img) img.src = g[i];
    document.querySelectorAll('#galThumbs img').forEach(function (t) {
      t.classList.toggle('active', parseInt(t.getAttribute('data-i'), 10) === i);
    });
  }

  function bindModalInner() {
    var close = document.getElementById('modalClose');
    if (close) close.addEventListener('click', closeModal);

    var prev = document.getElementById('galPrev');
    var next = document.getElementById('galNext');
    if (prev) prev.addEventListener('click', function () { setGalleryImg(modalState.idx - 1); });
    if (next) next.addEventListener('click', function () { setGalleryImg(modalState.idx + 1); });

    var thumbs = document.getElementById('galThumbs');
    if (thumbs) thumbs.addEventListener('click', function (e) {
      var t = e.target.closest('img'); if (!t) return;
      setGalleryImg(parseInt(t.getAttribute('data-i'), 10));
    });

    // opções de almofada
    document.querySelectorAll('.opt').forEach(function (o) {
      o.addEventListener('click', function () {
        modalState.option = o.getAttribute('data-opt');
        document.querySelectorAll('.opt').forEach(function (x) { x.classList.remove('selected'); });
        o.classList.add('selected');
        updateLivePrice();
      });
    });
  }

  function bindModalGlobal() {
    var modal = document.getElementById('modal');
    if (!modal) return;
    var overlay = modal.querySelector('.modal__overlay');
    if (overlay) overlay.addEventListener('click', closeModal);
    document.addEventListener('keydown', function (e) {
      if (!modal.classList.contains('open')) return;
      if (e.key === 'Escape') closeModal();
      if (e.key === 'ArrowLeft') setGalleryImg(modalState.idx - 1);
      if (e.key === 'ArrowRight') setGalleryImg(modalState.idx + 1);
    });
  }

  // ============================================================
  // ÍCONES SVG
  // ============================================================
  function waIconSVG(size) {
    size = size || 18;
    return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">' +
      '<path d="M17.5 14.4c-.3-.15-1.7-.85-2-.94-.26-.1-.45-.15-.64.15-.19.28-.73.94-.9 1.13-.16.19-.33.21-.62.07-.29-.15-1.24-.46-2.36-1.46-.87-.78-1.46-1.74-1.63-2.03-.17-.29-.02-.45.13-.6.13-.13.29-.34.44-.51.15-.17.19-.29.29-.48.1-.19.05-.36-.02-.51-.07-.15-.64-1.55-.88-2.12-.23-.55-.47-.48-.64-.49l-.55-.01c-.19 0-.5.07-.76.36-.26.29-1 .98-1 2.38s1.02 2.76 1.17 2.95c.15.19 2.02 3.08 4.89 4.32.68.29 1.22.47 1.63.6.69.22 1.31.19 1.81.11.55-.08 1.7-.69 1.94-1.36.24-.67.24-1.24.17-1.36-.07-.12-.26-.19-.55-.34z"/>' +
      '<path d="M12 2C6.5 2 2 6.5 2 12c0 1.77.46 3.42 1.27 4.86L2 22l5.28-1.24A9.9 9.9 0 0 0 12 22c5.5 0 10-4.5 10-10S17.5 2 12 2zm0 18.2c-1.55 0-3-.42-4.24-1.14l-.3-.18-3.13.73.75-3.05-.2-.31A8.13 8.13 0 0 1 3.8 12 8.2 8.2 0 0 1 12 3.8 8.2 8.2 0 0 1 20.2 12 8.2 8.2 0 0 1 12 20.2z"/></svg>';
  }

  function chevron(dir) {
    var d = dir === 'left' ? 'm15 18-6-6 6-6' : 'm9 18 6-6-6-6';
    return '<svg viewBox="0 0 24 24" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="' + d + '"/></svg>';
  }

  // ============================================================
  // HEADER: scroll + menu mobile
  // ============================================================
  function bindHeader() {
    var header = document.getElementById('header');
    if (header) {
      var onScroll = function () { header.classList.toggle('scrolled', window.pageYOffset > 20); };
      window.addEventListener('scroll', onScroll, { passive: true });
      onScroll();
    }
    var burger = document.getElementById('burger');
    var nav = document.getElementById('nav');
    if (burger && nav) {
      burger.addEventListener('click', function () {
        var open = nav.classList.toggle('mobile-open');
        document.body.classList.toggle('menu-open', open);
      });
      nav.addEventListener('click', function (e) {
        if (e.target.closest('a')) {
          nav.classList.remove('mobile-open');
          document.body.classList.remove('menu-open');
        }
      });
    }
  }

  // ============================================================
  // HERO: injeta foto de destaque (primeiro produto de Sofás, senão o 1º)
  // ============================================================
  function fillHero() {
    var frame = document.getElementById('heroImg');
    if (!frame) return;
    var featured = PRODUCTS.filter(function (p) { return norm(p.categoria).indexOf('sofa') !== -1 && p.fotos && p.fotos.length; })[0]
                || PRODUCTS.filter(function (p) { return p.fotos && p.fotos.length; })[0];
    if (featured) {
      frame.src = featured.fotos[0];
      frame.alt = featured.nome;
      var badge = document.getElementById('heroBadgeName');
      if (badge) badge.textContent = featured.nome;
    }
  }

  // ============================================================
  // INIT
  // ============================================================
  function initCatalog() {
    if (!document.getElementById('grid')) return; // não é a home
    renderCats();
    fillCategorySelect();
    bindSearch();
    bindPriceRange();
    bindClear();
    bindGridClicks();
    bindModalGlobal();
    fillHero();
    applyFilters();

    // suporte a #categoria via hash (ex.: index.html#cat=sofas)
    if (location.hash.indexOf('cat=') !== -1) {
      var c = location.hash.split('cat=')[1];
      if (c) { state.categoria = decodeURIComponent(c); syncCategoryUI(); applyFilters(); }
    }
  }

  function init() {
    bindHeader();
    initCatalog();
    // ano dinâmico no footer (mantém 2026 conforme pedido, mas atualiza se necessário)
    document.querySelectorAll('[data-year]').forEach(function (el) { el.textContent = '2026'; });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
