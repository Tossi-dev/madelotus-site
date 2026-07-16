/* MADELOTUS motions — build tag: cinematic-v1 */
/* ============================================================
   MADELOTUS — motion.js  (vanilla, sem dependências além do
   Lenis local em window.Lenis). Motions cinematográficos
   modelados no "feeling" do site ABN, reimplementados aqui.

   NÃO edita app.js. Aditivo. Só transform/opacity/filter/clip-path.
   Progressive enhancement: sem JS = tudo visível (CSS garante).
   ============================================================ */
(function () {
  'use strict';

  var docEl = document.documentElement;

  // 1) reduced-motion: se pedido, NÃO liga nada. Conteúdo fica
  //    estático e visível (o CSS nunca esconde sem motion-ready).
  var reduce = false;
  try {
    reduce = window.matchMedia &&
             window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch (e) { reduce = false; }

  if (reduce) { return; }

  // 2) Ativa os estados iniciais do CSS IMEDIATAMENTE.
  docEl.classList.add('motion-ready');

  // Utils ------------------------------------------------------
  function onReady(fn) {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', fn);
    } else { fn(); }
  }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  // ============================================================
  // 3) LENIS (smooth scroll)
  // ============================================================
  var lenis = null;
  var parallaxEls = [];
  var lenisScroll = 0;

  function initLenis() {
    if (!window.Lenis) return null;
    // Degrada com elegância: se o Lenis falhar (ex.: ambiente sem
    // ResizeObserver), seguimos sem smooth scroll — parallax/reveals/
    // intro continuam via fallback de scroll. Nunca derruba o boot.
    var L;
    try {
      L = new window.Lenis({
        duration: 1.2,
        easing: function (t) { return Math.min(1, 1.001 - Math.pow(2, -10 * t)); },
        smoothWheel: true,
        syncTouch: false,
        wheelMultiplier: 1,
        touchMultiplier: 1.5
      });

      L.on('scroll', function (e) {
        lenisScroll = (e && typeof e.scroll === 'number') ? e.scroll
                      : (window.pageYOffset || 0);
        updateParallax();
      });

      function raf(time) { L.raf(time); requestAnimationFrame(raf); }
      requestAnimationFrame(raf);
      return L;
    } catch (err) {
      return null;
    }
  }

  // Âncoras internas -> scrollTo suave via Lenis
  function bindAnchors() {
    if (!lenis) return;
    var here = location.pathname.split('/').pop() || 'index.html';
    document.addEventListener('click', function (e) {
      var a = e.target.closest('a[href]');
      if (!a) return;
      var href = a.getAttribute('href') || '';
      var hash = '';

      if (href.charAt(0) === '#' && href.length > 1) {
        hash = href;
      } else if (href.indexOf('index.html#') !== -1 &&
                 (here === 'index.html' || here === '')) {
        hash = href.slice(href.indexOf('#'));
      }
      if (!hash) return;
      // não sequestrar hashes de estado do catálogo (ex.: #cat=sofas)
      if (hash.indexOf('=') !== -1) return;

      var target = document.querySelector(hash);
      if (!target) return;
      e.preventDefault();
      lenis.scrollTo(target, { offset: -90 });
    });
  }

  // Modal aberto -> lenis.stop(); fechado -> lenis.start()
  // app.js usa a classe `.open` em #modal (confirmado).
  function bindModalLock() {
    if (!lenis) return;
    var modal = document.getElementById('modal');
    if (!modal) return;
    var wasOpen = modal.classList.contains('open');
    var mo = new MutationObserver(function () {
      var isOpen = modal.classList.contains('open');
      if (isOpen === wasOpen) return;
      wasOpen = isOpen;
      if (isOpen) { lenis.stop(); } else { lenis.start(); }
    });
    mo.observe(modal, { attributes: true, attributeFilter: ['class'] });
  }

  // ============================================================
  // 4) REVEAL genérico  [data-reveal]  via IntersectionObserver
  // ============================================================
  function initReveals() {
    var els = Array.prototype.slice.call(document.querySelectorAll('[data-reveal]'));
    if (!els.length) return;

    // stagger: filhos marcados com [data-reveal-stagger] recebem --i
    els.forEach(function (el) {
      if (el.hasAttribute('data-reveal-stagger')) {
        Array.prototype.forEach.call(el.children, function (child, i) {
          if (!child.style.getPropertyValue('--i')) {
            child.style.setProperty('--i', i);
          }
        });
      }
    });

    if (!('IntersectionObserver' in window)) {
      els.forEach(function (el) { el.classList.add('is-in'); });
      return;
    }

    var io = new IntersectionObserver(function (entries, obs) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        var el = entry.target;
        el.classList.add('is-in');
        // limpa will-change ao terminar
        el.addEventListener('transitionend', function te() {
          el.classList.add('is-done');
          el.removeEventListener('transitionend', te);
        });
        obs.unobserve(el);
      });
    }, { threshold: 0.18, rootMargin: '0px 0px -5% 0px' });

    els.forEach(function (el) { io.observe(el); });
  }

  // ============================================================
  // 5) BLUR REVEAL do H1 do hero (por PALAVRA; letras nas normais,
  //    <em> animado inteiro p/ preservar o gradiente cobre)
  // ============================================================
  var heroH1 = null;

  function splitHeroH1() {
    var hero = document.querySelector('.hero');
    if (!hero) return;
    heroH1 = hero.querySelector('h1');
    if (!heroH1 || heroH1.getAttribute('data-cin-split') === '1') return;

    // acessibilidade: preserva o texto original como aria-label
    var original = heroH1.textContent.replace(/\s+/g, ' ').trim();
    heroH1.setAttribute('aria-label', original);

    var counter = { i: 0 };

    // Fatia o H1 por PALAVRAS (não por letra solta). Cada palavra "normal"
    // vira um wrapper .cin-word (inline-block + white-space:nowrap) com as
    // letras em span.cin-char — o nowrap impede a quebra NO MEIO da palavra
    // (antes, letras inline-block soltas quebravam em qualquer ponto).
    function makeWord(word) {
      var w = document.createElement('span');
      w.className = 'cin-word';
      w.setAttribute('aria-hidden', 'true'); // subtree decorativo (h1 tem aria-label)
      for (var c = 0; c < word.length; c++) {
        var s = document.createElement('span');
        s.className = 'cin-char';
        s.style.setProperty('--ci', counter.i++);
        s.textContent = word[c];
        w.appendChild(s);
      }
      return w;
    }

    // Nós-texto viram palavras + espaços reais entre elas (permitem a quebra
    // NATURAL entre "Perfeitamente" e "único"). Nós-elemento (ex.: o <em>
    // "único", pintado por gradiente cobre via background-clip:text) NÃO são
    // fatiados: o elemento inteiro vira UMA unidade que anima como bloco,
    // preservando o gradiente (fatiar em letras deixaria cada letra
    // transparente e SEM fundo próprio = invisível).
    function wrap(node, target) {
      Array.prototype.slice.call(node.childNodes).forEach(function (n) {
        if (n.nodeType === 3) { // texto
          n.nodeValue.split(/(\s+)/).forEach(function (tok) {
            if (!tok) return;
            if (/\s/.test(tok)) {
              target.appendChild(document.createTextNode(' '));
            } else {
              target.appendChild(makeWord(tok));
            }
          });
        } else if (n.nodeType === 1) { // elemento (ex.: <em>) -> palavra inteira
          var clone = n.cloneNode(true);      // COM filhos: mantém texto + gradiente
          clone.classList.add('cin-word');    // inline-block + nowrap
          clone.classList.add('cin-char');    // anima como unidade (blur/subida/fade)
          clone.setAttribute('aria-hidden', 'true');
          clone.style.setProperty('--ci', counter.i++);
          target.appendChild(clone);
        }
      });
    }

    var frag = document.createDocumentFragment();
    wrap(heroH1, frag);
    heroH1.textContent = '';
    heroH1.appendChild(frag);
    heroH1.setAttribute('data-cin-split', '1');
  }

  function playHeroChars() {
    if (heroH1) heroH1.classList.add('cin-ready');
  }

  // Se a intro não rodar, dispara o char-reveal quando o hero entra
  function armHeroCharsFallback() {
    if (!heroH1) return;
    if (!('IntersectionObserver' in window)) { playHeroChars(); return; }
    var io = new IntersectionObserver(function (entries, obs) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { playHeroChars(); obs.disconnect(); }
      });
    }, { threshold: 0.2 });
    io.observe(heroH1);
  }

  // ============================================================
  // 6) PARALLAX  [data-parallax]
  // ============================================================
  function collectParallax() {
    parallaxEls = Array.prototype.slice.call(
      document.querySelectorAll('[data-parallax]')
    ).map(function (el) {
      var speed = parseFloat(el.getAttribute('data-parallax'));
      return { el: el, speed: isNaN(speed) ? 1 : speed };
    });
  }

  function updateParallax() {
    if (!parallaxEls.length) return;
    var vh = window.innerHeight || docEl.clientHeight || 800;
    for (var k = 0; k < parallaxEls.length; k++) {
      var item = parallaxEls[k];
      var rect = item.el.getBoundingClientRect();
      var center = rect.top + rect.height / 2;
      // -1 .. 1 conforme cruza a viewport
      var progress = clamp((center - vh / 2) / (vh / 2 + rect.height / 2), -1, 1);
      var offset = 72 * item.speed;               // amplitude base ~72px
      var y = -progress * offset;                 // sobe ao subir na tela
      item.el.style.transform = 'translate3d(0,' + y.toFixed(2) + 'px,0)';
    }
  }

  // fallback de scroll caso Lenis não exista
  function bindScrollFallback() {
    if (lenis) return;
    var ticking = false;
    window.addEventListener('scroll', function () {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(function () { updateParallax(); ticking = false; });
    }, { passive: true });
  }

  // ============================================================
  // 7) COUNTUP  [data-count]
  // ============================================================
  function initCountUps() {
    var els = Array.prototype.slice.call(document.querySelectorAll('[data-count]'));
    if (!els.length) return;

    function run(el) {
      if (el.getAttribute('data-counted') === '1') return;
      el.setAttribute('data-counted', '1');
      var raw = (el.textContent || '').trim();
      var m = raw.match(/([\d.,]+)/);
      if (!m) return;
      var numStr = m[1];
      var suffix = raw.slice(m.index + numStr.length);
      var prefix = raw.slice(0, m.index);
      var target = parseFloat(numStr.replace(/\./g, '').replace(',', '.'));
      if (isNaN(target)) return;
      var decimals = (numStr.split(/[.,]/)[1] || '').length;
      var dur = 1400, start = null;

      function frame(ts) {
        if (start === null) start = ts;
        var p = clamp((ts - start) / dur, 0, 1);
        var eased = 1 - Math.pow(1 - p, 3); // ease-out cubic
        var val = target * eased;
        el.textContent = prefix +
          val.toLocaleString('pt-BR', {
            minimumFractionDigits: decimals,
            maximumFractionDigits: decimals
          }) + suffix;
        if (p < 1) requestAnimationFrame(frame);
        else el.textContent = prefix +
          target.toLocaleString('pt-BR', {
            minimumFractionDigits: decimals,
            maximumFractionDigits: decimals
          }) + suffix;
      }
      requestAnimationFrame(frame);
    }

    if (!('IntersectionObserver' in window)) { els.forEach(run); return; }
    var io = new IntersectionObserver(function (entries, obs) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { run(e.target); obs.unobserve(e.target); }
      });
    }, { threshold: 0.4 });
    els.forEach(function (el) { io.observe(el); });
  }

  // ============================================================
  // 8) CINEMATIC INTRO (só na home, 1x/sessão)
  // ============================================================
  var INTRO_KEY = 'ml-intro';

  function isHome() {
    // heurística do enunciado: existe #heroImg
    return !!document.getElementById('heroImg');
  }

  function introAlreadyPlayed() {
    try { return sessionStorage.getItem(INTRO_KEY) === '1'; }
    catch (e) { return false; }
  }
  function markIntroPlayed() {
    try { sessionStorage.setItem(INTRO_KEY, '1'); } catch (e) {}
  }

  function afterIntro() {
    playHeroChars();
    initCountUps();
  }

  function runIntro() {
    var logoSrc = 'assets/logo.png';
    var brand = document.querySelector('.brand img');
    if (brand && brand.getAttribute('src')) logoSrc = brand.getAttribute('src');

    var overlay = document.createElement('div');
    overlay.className = 'cin-intro';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-label', 'Abertura Madelotus');
    overlay.innerHTML =
      '<div class="cin-intro__spark"></div>' +
      '<div class="cin-intro__wire"></div>' +
      '<div class="cin-intro__inner">' +
        '<img class="cin-intro__logo" src="' + logoSrc + '" alt="Madelotus" />' +
        '<p class="cin-intro__tag">Perfeitamente <em>único</em></p>' +
      '</div>' +
      '<span class="cin-intro__skip">toque para pular</span>';
    document.body.appendChild(overlay);

    // trava scroll
    document.body.classList.add('cin-lock');
    if (lenis) lenis.stop();

    var finished = false;
    var timers = [];
    function T(fn, ms) { timers.push(setTimeout(fn, ms)); }

    function finish() {
      if (finished) return;
      finished = true;
      timers.forEach(clearTimeout);
      overlay.classList.add('is-out');
      markIntroPlayed();
      document.body.classList.remove('cin-lock');
      if (lenis) lenis.start();
      afterIntro();
      var done = function () {
        if (overlay && overlay.parentNode) overlay.parentNode.removeChild(overlay);
      };
      overlay.addEventListener('transitionend', done, { once: true });
      T(done, 1200); // rede de segurança
    }

    // pulável
    overlay.addEventListener('click', finish);
    overlay.addEventListener('touchstart', finish, { passive: true });

    // sequência ~2.8–3.2s
    T(function () { overlay.classList.add('is-ignited'); }, 80);   // ignição cobre + fio
    T(function () { overlay.classList.add('is-logo'); }, 700);     // logo glowing
    T(function () { overlay.classList.add('is-tag'); }, 1500);     // tagline
    T(finish, 2900);                                               // saída zoom-through
  }

  // ============================================================
  // BOOT
  // ============================================================
  onReady(function () {
    lenis = initLenis();
    collectParallax();
    updateParallax();
    bindScrollFallback();
    bindAnchors();
    bindModalLock();
    initReveals();
    splitHeroH1();

    if (isHome() && !introAlreadyPlayed()) {
      runIntro();
    } else {
      // sem intro: revela chars quando o hero aparece + conta números
      armHeroCharsFallback();
      initCountUps();
    }
  });
})();
