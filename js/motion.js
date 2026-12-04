/*!
 * 千葉工業大学 二輪部 — Motion layer
 * Anime.js v4.5.0（vendor/anime/anime.umd.min.js）だけを使ったアニメーション。
 * 既存の機能（フィルター・ギャラリー・アコーディオン等）は index-apple.html 内のスクリプトのまま。
 * このファイルは「動き」だけを足します。読み込めない場合はCSSのフォールバックで全要素を表示します。
 *
 *  1. 開いたときの演出 ............ intro()
 *  2. スクロール連動 ............... sections()
 *  3. マウス操作 ................... pointer()   ※ hover できる端末のみ
 *  4. 常に動く装飾 ................. ambient()
 *  prefers-reduced-motion ........ createScope の mediaQueries で検知 → 動きなしで全表示
 */
(() => {
  'use strict';
  const root = document.documentElement;
  const A = window.anime;
  if (!A || typeof A.animate !== 'function') { root.classList.remove('motion'); return; }
  window.__motionReady = true;

  const { animate, createTimeline, stagger, splitText, onScroll, createAnimatable, createScope, utils } = A;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const list = t => (typeof t === 'string' ? $$(t) : Array.isArray(t) ? t : t ? [t] : []);

  /* ------------------------------------------------------------------
   * 文字分割（1回だけ）。splitText は読み上げ用の元テキストを残してくれる。
   * ------------------------------------------------------------------ */
  const heroTitle = $('.hero .display');
  const heroSplit = splitText(heroTitle, { chars: { wrap: 'clip' } });
  // セクション見出しは単語単位（英字のカーニングを崩さない）。メインタイトルだけ1文字ずつ。
  const headSplits = new Map();
  $$('.sec-head .h2, .closing .display').forEach(el => headSplits.set(el, splitText(el, { words: { wrap: 'clip' } })));
  const statement = $('.statement');
  const statementSplit = splitText(statement, { chars: true });

  const ENTER = 'bottom-=70 top'; // 要素の上端が画面下から70px入ったところ
  const once = (target, extra = {}) => onScroll({ target, enter: ENTER, sync: 'play', repeat: false, ...extra });
  const scrub = (target, extra = {}) => onScroll({ target, enter: 'bottom top', leave: 'top bottom', sync: .25, ...extra });
  const touched = new Set();

  /** from → to のワンショット表示。終わったらインラインstyleを掃除してCSSのhover等を戻す */
  function reveal(targets, from, to, o = {}) {
    const els = list(targets);
    if (!els.length) return null;
    els.forEach(el => { touched.add(el); el.style.transition = 'none'; });
    utils.set(els, from);
    return animate(els, {
      ...to,
      duration: o.duration ?? 1100,
      ease: o.ease ?? 'out(4)',
      delay: o.delay ?? stagger(o.step ?? 90, { start: o.start ?? 0 }),
      autoplay: once(o.trigger ? list(o.trigger)[0] : els[0]),
      onComplete: () => {
        // 終わったら動かしたプロパティのインラインstyleだけ外して、CSS（hover・フィルター等）に戻す。
        // ※ utils.cleanInlineStyles は utils.set した初期値（opacity:0 など）に戻してしまうため使わない
        els.forEach(el => {
          el.classList.add('in');
          el.style.removeProperty('transition');
          if (o.clean === false) return;
          Object.keys(to).forEach(k => {
            if (k === 'opacity') el.style.removeProperty('opacity');
            else if (k === 'clipPath') el.style.removeProperty('clip-path');
            else el.style.removeProperty('transform');
          });
        });
      },
    });
  }

  /* ==================================================================
   * 1. ページを開いたときの演出
   * ================================================================== */
  function intro() {
    const kicker = $('.hero .kicker');
    const lines = [$('.hero-sub'), $('.hero-copy')];
    const ctas = $$('.hero-ctas > *');
    const frame = $('#frame');
    const shapes = $$('.deco-hero .shape');

    utils.set([heroTitle, $('.hero-ctas')], { opacity: 1 });
    utils.set([kicker, ...lines, ...ctas], { opacity: 0, y: 26 });
    utils.set(heroSplit.chars, { y: '115%', rotate: 6 });
    utils.set(frame, { opacity: 0, scale: .93 });
    utils.set(shapes, { opacity: 0, scale: 0 });
    utils.set('.brand-mark', { scale: 0, rotate: -90 });

    createTimeline({ defaults: { ease: 'out(4)', duration: 900 } })
      .add('.brand-mark', { scale: 1, rotate: 0, duration: 900, ease: 'outBack(1.8)' }, 0)
      .add(kicker, { opacity: 1, y: 0, duration: 700 }, 80)
      .add(heroSplit.chars, { y: '0%', rotate: 0, duration: 1000 }, stagger(34, { start: 180 }))
      .add(lines, { opacity: 1, y: 0 }, stagger(110, { start: 760 }))
      .add(ctas, { opacity: 1, y: 0, ease: 'outBack(1.6)' }, stagger(100, { start: 940 }))
      .add(frame, { opacity: 1, scale: 1, duration: 1600, ease: 'out(3)' }, 620)
      .add(shapes, { opacity: 1, scale: 1, duration: 1200, ease: 'outElastic(1, .6)' }, stagger(70, { start: 1000, from: 'random' }));
  }

  /* ==================================================================
   * 2. スクロールに連動する演出（セクションごとに違う動き）
   * ================================================================== */
  // 見出しの文字の出方をセクションごとに変える
  const HEAD = {
    worlds:   { from: { y: '115%' },              opt: { from: 'center' } },
    field:    { from: { y: '115%' },              opt: { from: 'random' } },
    machines: { from: { y: '-115%' },             opt: { from: 'last' } },
    canoff:   { from: { y: '115%', rotate: 14 } },
    activity: { from: { y: '115%' },              opt: { from: 'first' } },
    gallery:  { from: { y: '-115%' },             opt: { from: 'center' } },
    onroad:   { from: { x: '-115%' },             step: 120 },
    finder:   { from: { y: '115%', rotate: -12 }, opt: { from: 'center' } },
    contact:  { from: { y: '115%' },              opt: { from: 'last' } },
  };
  const ZERO = { y: '0%', x: '0%', rotate: 0 };
  const toZero = from => Object.fromEntries(Object.keys(from).map(k => [k, ZERO[k]]));

  function sectionHeads() {
    $$('.sec-head').forEach(head => {
      const id = head.closest('section').id;
      const h2 = $('.h2', head);
      const split = headSplits.get(h2);
      if (!split) return;
      const st = HEAD[id] || { from: { y: '115%' } };
      const kids = $$(':scope > *', head).filter(el => el !== h2);
      const before = kids.filter(el => el.compareDocumentPosition(h2) & Node.DOCUMENT_POSITION_FOLLOWING);
      const after = kids.filter(el => !before.includes(el));
      touched.add(head);
      utils.set(head, { opacity: 1, y: 0 });
      utils.set(kids, { opacity: 0, y: 24 });
      utils.set(split.words, st.from);
      const tl = createTimeline({
        autoplay: once(head),
        defaults: { ease: 'out(4)', duration: 950 },
        onComplete: () => head.classList.add('in'),
      });
      if (before.length) tl.add(before, { opacity: 1, y: 0, duration: 700 }, 0);
      tl.add(split.words, toZero(st.from), stagger(st.step ?? 90, { start: 120, ...(st.opt || {}) }));
      if (after.length) tl.add(after, { opacity: 1, y: 0 }, 480);
    });
  }

  function countUps() {
    $$('[data-count]').forEach(el => {
      const end = +el.dataset.count;
      const box = { v: 0 };
      el.textContent = '0';
      animate(box, {
        v: end,
        duration: 1500,
        ease: 'out(3)',
        onUpdate: () => { el.textContent = String(Math.round(box.v)); },
        autoplay: once(el.closest('.fact, .canoff-stats') || el),
      });
    });
  }

  function sections(compact) {
    sectionHeads();
    countUps();

    /* ABOUT — スクロールに合わせて文字が明るくなる */
    touched.add(statement);
    utils.set(statement, { opacity: 1, y: 0 });
    animate(statementSplit.chars, {
      opacity: [.14, 1],
      ease: 'linear',
      duration: 500,
      delay: stagger(38),
      autoplay: onScroll({ target: statement, enter: 'bottom-=60 top', leave: 'center bottom', sync: .3 }),
    });
    touched.add($('.about-body'));
    utils.set('.about-body', { opacity: 1, y: 0 });
    reveal('.about-body p', { opacity: 0, y: 50 }, { opacity: 1, y: 0 }, { step: 140, trigger: '.about-body' });
    reveal('.fact', { opacity: 0, y: 70, scale: .9 }, { opacity: 1, y: 0, scale: 1 }, { step: 120, trigger: '.facts', ease: 'out(3)' });

    /* WORLDS — 左右から入って、写真はスクロールで縮小 */
    const d = compact ? 36 : 100;
    reveal('.world.off', { opacity: 0, x: -d, rotate: -2.5 }, { opacity: 1, x: 0, rotate: 0 }, { duration: 1300 });
    reveal('.world.on', { opacity: 0, x: d, rotate: 2.5 }, { opacity: 1, x: 0, rotate: 0 }, { duration: 1300, start: compact ? 0 : 140 });
    $$('.world figure img').forEach(img => animate(img, {
      scale: [1.35, 1], ease: 'linear', autoplay: scrub(img.closest('.world')),
    }));

    /* FIELD — カードが手前に倒れ込むように、写真は拡大→縮小 */
    reveal('.controls', { opacity: 0, y: 30 }, { opacity: 1, y: 0 });
    reveal('#cards .card', { opacity: 0, y: 90, rotateX: 22 }, { opacity: 1, y: 0, rotateX: 0 }, { step: 130, duration: 1300, trigger: '#cards' });
    $$('#cards .card-img img').forEach(img => animate(img, {
      scale: [1.28, 1], ease: 'linear', autoplay: scrub(img.closest('.card')),
    }));

    /* MACHINES — グリッドの中心から波紋のように */
    const mg = $('.machines');
    const cols = getComputedStyle(mg).gridTemplateColumns.split(' ').length;
    const ms = $$('.machine', mg);
    reveal(ms, { opacity: 0, y: 40, scale: .82 }, { opacity: 1, y: 0, scale: 1 }, {
      trigger: mg, ease: 'out(3)', delay: stagger(75, { grid: [cols, Math.ceil(ms.length / cols)], from: 'center' }),
    });

    /* CANOFF — 左右から、会場リストは順番に */
    reveal('.canoff-main', { opacity: 0, x: compact ? 0 : -70, y: compact ? 50 : 0 }, { opacity: 1, x: 0, y: 0 }, { duration: 1200 });
    reveal('.venues', { opacity: 0, x: compact ? 0 : 70, y: compact ? 50 : 0 }, { opacity: 1, x: 0, y: 0 }, { duration: 1200, start: 120 });
    reveal('.venues li', { opacity: 0, x: -26 }, { opacity: 1, x: 0 }, { step: 70, start: 250, trigger: '.venues ul' });

    /* CLUB LIFE — 写真がマスクを開くように */
    const tiles = $$('.bento .tile');
    const CLOSED = 'inset(100% 0% 0% 0% round 30px)', OPEN = 'inset(0% 0% 0% 0% round 30px)';
    reveal(tiles, { opacity: 1, clipPath: CLOSED }, { clipPath: [CLOSED, OPEN] }, { step: 130, duration: 1300, ease: 'inOut(3)', trigger: '.bento' });
    reveal($$('.bento .tile img'), { scale: 1.4 }, { scale: 1 }, { step: 130, duration: 1900, ease: 'out(3)', trigger: '.bento' });
    reveal($$('.bento .cap'), { opacity: 0, y: 34 }, { opacity: 1, y: 0 }, { step: 130, start: 520, trigger: '.bento' });

    /* GALLERY — 奥から回り込んでくるカード */
    reveal($$('.g-card').slice(0, compact ? 2 : 5), { opacity: 0, x: 160, rotateY: -24 }, { opacity: 1, x: 0, rotateY: 0 }, { step: 90, duration: 1250, trigger: '#gTrack' });
    reveal('.g-foot', { opacity: 0, y: 20 }, { opacity: 1, y: 0 }, { start: 400 });

    /* ON-ROAD — メイン写真はスクロールで拡大、スピードラインが流れる */
    touched.add($('.onroad-feature'));
    utils.set('.onroad-feature', { opacity: 1, y: 0 });
    animate('#shot', {
      scale: [.88, 1], opacity: [.35, 1], ease: 'out(2)',
      autoplay: onScroll({ target: '#shot', enter: 'bottom top', leave: 'top+=120 top', sync: .3 }),
    });
    reveal('.side-note', { opacity: 0, x: compact ? 0 : 70, y: compact ? 50 : 0 }, { opacity: 1, x: 0, y: 0 }, { duration: 1200, start: 200 });
    reveal('.onroad .acc', { opacity: 0, y: 50 }, { opacity: 1, y: 0 });
    $$('.speed i').forEach((line, i) => animate(line, {
      x: [120 + i * 60, -(220 + i * 140)], ease: 'linear', autoplay: scrub('#onroad', { sync: .15 }),
    }));

    /* FINDER — 質問が順番に、選択肢がポンと出る */
    reveal('.finder-box', { opacity: 0, y: 60, scale: .97 }, { opacity: 1, y: 0, scale: 1 });
    reveal('.q', { opacity: 0, x: -30 }, { opacity: 1, x: 0 }, { step: 130, start: 200, trigger: '.finder-box' });
    reveal('.opt span', { opacity: 0, scale: .75 }, { opacity: 1, scale: 1 }, { step: 35, start: 320, ease: 'outBack(1.5)', duration: 800, trigger: '.finder-box' });

    /* JOIN — パネルが起き上がる */
    reveal('.join .panel', { opacity: 0, y: 80, rotateX: 16 }, { opacity: 1, y: 0, rotateX: 0 }, { step: 160, duration: 1300, trigger: '.join-grid' });
    reveal('.join .rows li', { opacity: 0, x: -20 }, { opacity: 1, x: 0 }, { step: 55, start: 420, trigger: '.join-grid' });

    /* CLOSING — 文字がランダムに立ち上がる */
    const cw = $('.closing .wrap');
    const cs = headSplits.get($('.closing .display'));
    touched.add(cw);
    utils.set(cw, { opacity: 1, y: 0 });
    utils.set(cs.words, { y: '115%', rotate: 8 });
    utils.set($$('.closing p, .closing .btn'), { opacity: 0, y: 24 });
    createTimeline({ autoplay: once(cw), defaults: { ease: 'out(4)', duration: 1000 }, onComplete: () => cw.classList.add('in') })
      .add(cs.words, { y: '0%', rotate: 0, duration: 1200 }, stagger(110, { from: 'random' }))
      .add($$('.closing p, .closing .btn'), { opacity: 1, y: 0 }, stagger(120, { start: 520 }));

    /* 装飾図形のパララックス（ヒーロー以外） */
    $$('.deco:not(.deco-hero) .shape').forEach(el => {
      const s = +(el.dataset.speed || 1);
      animate(el, { y: [90 * s, -90 * s], ease: 'linear', autoplay: scrub(el.closest('section'), { sync: .2 }) });
    });
    /* ヒーローの図形はスクロールで上へ抜けていく */
    animate('.deco-hero', {
      y: [0, -180], opacity: [1, 0], ease: 'linear',
      autoplay: onScroll({ target: '.hero', enter: 'top top', leave: 'top bottom', sync: .2 }),
    });

    /* 取りこぼした .reveal は共通のフェードアップ */
    $$('.reveal').filter(el => !touched.has(el)).forEach(el => reveal(el, { opacity: 0, y: 40 }, { opacity: 1, y: 0 }));
  }

  /* ==================================================================
   * 3. マウス操作に反応する演出（hover できる端末のみ）
   * ================================================================== */
  function pointer(sig) {
    /* ヒーロー：図形がカーソルと逆方向に奥行きをもって動き、光がカーソルを追う */
    const glow = $('.hero-glow');
    const glowA = createAnimatable(glow, { x: 900, y: 900, ease: 'out(3)' });
    const shapes = $$('.deco-hero .shape').map(el => ({
      d: +(el.dataset.depth || 1),
      a: createAnimatable(el, { x: 1200, y: 1200, ease: 'out(3)' }),
    }));
    let glowOn = false;
    window.addEventListener('pointermove', e => {
      if (e.pointerType !== 'mouse' || scrollY > innerHeight * 1.2) return;
      const cx = e.clientX / innerWidth - .5;
      const cy = e.clientY / innerHeight - .5;
      shapes.forEach(s => { s.a.x(-cx * 46 * s.d); s.a.y(-cy * 34 * s.d); });
      const r = glow.parentElement.getBoundingClientRect();
      glowA.x(e.clientX - r.left);
      glowA.y(e.clientY - r.top);
      if (!glowOn) { glowOn = true; animate(glow, { opacity: [0, 1], duration: 900, ease: 'out(2)' }); }
    }, sig);

    /* ボタン：磁石のように寄って拡大、押すと縮む */
    $$('.btn, .pill, .paddle, .more').forEach(btn => {
      const pull = btn.classList.contains('more') ? .12 : .28;
      const grow = btn.classList.contains('more') ? 1.03 : 1.07;
      const a = createAnimatable(btn, { x: 450, y: 450, scale: 380, ease: 'out(3)' });
      btn.addEventListener('pointerenter', () => { if (!btn.disabled) a.scale(grow); }, sig);
      btn.addEventListener('pointermove', e => {
        if (btn.disabled) return;
        const r = btn.getBoundingClientRect();
        a.x((e.clientX - (r.left + r.width / 2)) * pull);
        a.y((e.clientY - (r.top + r.height / 2)) * pull * 1.3);
      }, sig);
      btn.addEventListener('pointerleave', () => { a.x(0); a.y(0); a.scale(1); }, sig);
      btn.addEventListener('pointerdown', () => { if (!btn.disabled) a.scale(.93, 120); }, sig);
      btn.addEventListener('pointerup', () => { if (!btn.disabled) a.scale(grow, 450); }, sig);
    });

    /* カード・写真：カーソル方向に3Dで傾く */
    $$('.card, .world, .machine, .tile, .g-card, .fact, .panel, .canoff-main, .venues, .side-note').forEach(el => {
      const max = el.matches('.world, .tile, .panel, .canoff-main, .venues') ? 4 : 8;
      const a = createAnimatable(el, { rotateX: 650, rotateY: 650, ease: 'out(3)' });
      el.addEventListener('pointermove', e => {
        if (e.pointerType !== 'mouse') return;
        const r = el.getBoundingClientRect();
        a.rotateY(((e.clientX - r.left) / r.width - .5) * max * 2);
        a.rotateX(-((e.clientY - r.top) / r.height - .5) * max * 2);
      }, sig);
      el.addEventListener('pointerleave', () => { a.rotateX(0); a.rotateY(0); }, sig);
    });

    /* ロゴマーク：ホバーで一回転 */
    const mark = $('.nav .brand-mark');
    let spinning = null;
    $('.nav .brand').addEventListener('pointerenter', () => {
      if (spinning && !spinning.completed) return;
      spinning = animate(mark, { rotate: [0, 360], duration: 900, ease: 'inOut(3)' });
    }, sig);
  }

  /* ==================================================================
   * 4. 常に動いている演出（画面外では停止）
   * ================================================================== */
  function ambient(sig) {
    $$('.deco').forEach(group => {
      const anims = [];
      $$('.shape-i', group).forEach((el, i) => anims.push(animate(el, {
        x: () => utils.random(-14, 14),
        y: () => utils.random(-24, 24),
        duration: () => utils.random(3400, 6200),
        delay: i * 180,
        ease: 'inOutSine',
        loop: true,
        alternate: true,
      })));
      $$('.spin', group).forEach(el => anims.push(animate(el, {
        rotate: el.dataset.dir === '-1' ? -360 : 360,
        duration: +(el.dataset.spin || 40000),
        ease: 'linear',
        loop: true,
      })));
      $$('.turn', group).forEach((el, i) => anims.push(animate(el, {
        rotate: [0, 90],
        duration: 1800,
        delay: 600 + i * 300,
        loopDelay: 2200,
        ease: 'inOut(4)',
        loop: true,
      })));
      const glowPulse = $('.hero-glow-core', group);
      if (glowPulse) anims.push(animate(glowPulse, { scale: [1, 1.18], duration: 3200, ease: 'inOutSine', loop: true, alternate: true }));
      const io = new IntersectionObserver(([e]) => anims.forEach(a => (e.isIntersecting ? a.play() : a.pause())));
      io.observe(group);
      sig.signal.addEventListener('abort', () => io.disconnect());
    });
  }

  /* ==================================================================
   * Scope：prefers-reduced-motion / 端末の種類が変わったら作り直す
   * ================================================================== */
  let ctrl = null;
  createScope({
    mediaQueries: {
      reduce: '(prefers-reduced-motion: reduce)',
      fine: '(hover: hover) and (pointer: fine)',
    },
  }).add(self => {
    if (ctrl) ctrl.abort();
    ctrl = new AbortController();
    const sig = { signal: ctrl.signal };
    touched.clear();
    const { reduce, fine } = self.matches;
    // 画面幅は起動時に一度だけ判定（回転のたびに演出をやり直さないため mediaQueries には入れない）
    const compact = matchMedia('(max-width: 834px)').matches;

    if (reduce) {
      // 動きを減らす設定：アニメーションなしで、すべて最終状態で表示
      root.classList.remove('motion');
      $$('[data-count]').forEach(el => { el.textContent = el.dataset.count; });
      return;
    }
    root.classList.add('motion');
    intro();
    sections(compact);
    ambient(sig);
    if (fine) pointer(sig);
  });
})();
