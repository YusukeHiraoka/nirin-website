/*!
 * 千葉工業大学 二輪部 — MX RIDE（オフロードバイクが画面を走り抜ける演出）
 * 使用ライブラリ：Anime.js v4.5.0 のみ（vendor/anime/anime.umd.min.js）
 *
 * ▼ 再生タイミングの変更は HTML の <div id="mxRide" ...> の data 属性で行います
 *   data-trigger="load"        … ページを開いたときに再生（既定）
 *   data-trigger="#field"      … 指定したセクションが画面に入ったときに再生（CSSセレクタ）
 *   data-trigger="manual"      … 自動再生しない（window.mxRide.play() で再生）
 *   data-delay="1600"          … 再生までの待ち時間（ミリ秒）
 *   data-repeat="false"        … true にするとセクションに入るたびに再生
 *   data-ground="auto"         … 走る高さ。auto か、画面の高さに対する割合（例 0.85）
 *   data-duration="3200"       … 走り抜ける時間（ミリ秒）
 *
 * ▼ しくみ
 *   バイクは SVG で描画（背景透過）。Anime.js で「位置・拡大率・姿勢」を動かし、
 *   onUpdate で毎フレーム、路面の凹凸からサスペンション・タイヤ回転・土煙を計算して反映します。
 */
(() => {
  'use strict';
  const A = window.anime;
  const host = document.getElementById('mxRide');
  if (!A || !host) return;
  const { animate, createTimeline, createTimer, onScroll, utils } = A;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');

  /* ------------------------------------------------------------------
   * バイクの形（viewBox 0 0 420 250 / 右向き / 地面 y=240）
   * ------------------------------------------------------------------ */
  const VB_W = 420, VB_H = 250, GROUND = 240;
  const RA = { x: 92, y: 186, r: 54 };    // 後輪の軸と半径
  const FA = { x: 330, y: 184, r: 56 };   // 前輪の軸と半径
  const PIVOT = { x: 182, y: 156 };       // スイングアームのピボット（車体側）
  const BODY_C = { x: 212, y: 150 };      // 車体の回転中心
  const FORK = { x: -0.43, y: -0.903 };   // フォークの向き（前輪軸から上へ）
  const fp = t => `${(FA.x + FORK.x * t).toFixed(1)},${(FA.y + FORK.y * t).toFixed(1)}`;
  const C = {
    orange: '#ff6335', orangeDk: '#d9461d', white: '#f2f0e7', black: '#151714', dark: '#262b27',
    frame: '#3a403b', metal: '#a7adb0', metalDk: '#6b7174', gold: '#d9a441', tire: '#2b2f2b', knob: '#3d423c',
  };

  function wheel(cx, cy, r, front) {
    const rimR = r - 11, hubR = 7;
    let s = `<g class="mx-spin" data-cx="${cx}" data-cy="${cy}">`;
    // タイヤ本体とブロック（ノブ）
    s += `<circle cx="${cx}" cy="${cy}" r="${r - 6}" fill="none" stroke="${C.tire}" stroke-width="12"/>`;
    const knobs = 30;
    for (let i = 0; i < knobs; i++) {
      const a = (i / knobs) * 360;
      s += `<rect x="${cx - 3.4}" y="${cy - r - 1.5}" width="6.8" height="6.5" rx="1.2" fill="${C.knob}" transform="rotate(${a.toFixed(1)} ${cx} ${cy})"/>`;
    }
    s += `<circle cx="${cx}" cy="${cy}" r="${r - 11.5}" fill="none" stroke="#000" stroke-opacity=".35" stroke-width="1"/>`;
    s += `<circle cx="${cx}" cy="${cy}" r="${r - 1.2}" fill="none" stroke="#f2f0e7" stroke-opacity=".14" stroke-width="1"/>`;
    s += `<circle cx="${cx}" cy="${cy}" r="${r - 9}" fill="none" stroke="#f2f0e7" stroke-opacity=".1" stroke-width="1"/>`;
    // リム
    s += `<circle cx="${cx}" cy="${cy}" r="${rimR}" fill="none" stroke="${C.dark}" stroke-width="3.6"/>`;
    s += `<circle cx="${cx}" cy="${cy}" r="${rimR - 1.6}" fill="none" stroke="${C.metal}" stroke-width="1" stroke-opacity=".6"/>`;
    // スポーク（交差させて本物らしく）
    const n = 32;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const b = a + (i % 2 ? .42 : -.42);
      const x1 = cx + Math.cos(a) * hubR, y1 = cy + Math.sin(a) * hubR;
      const x2 = cx + Math.cos(b) * (rimR - 2), y2 = cy + Math.sin(b) * (rimR - 2);
      s += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${C.metal}" stroke-width=".7" stroke-opacity=".85"/>`;
    }
    if (front) {
      // フロントのペタルディスク
      let d = '';
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2, a2 = a + Math.PI / 12;
        d += `${i ? 'L' : 'M'}${(cx + Math.cos(a) * 21).toFixed(1)},${(cy + Math.sin(a) * 21).toFixed(1)}L${(cx + Math.cos(a2) * 18.5).toFixed(1)},${(cy + Math.sin(a2) * 18.5).toFixed(1)}`;
      }
      s += `<path d="${d}Z" fill="${C.metalDk}" stroke="${C.metal}" stroke-width=".6"/>`;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        s += `<circle cx="${(cx + Math.cos(a) * 14).toFixed(1)}" cy="${(cy + Math.sin(a) * 14).toFixed(1)}" r="1.5" fill="${C.dark}"/>`;
      }
    } else {
      // リアスプロケット
      let d = '';
      const teeth = 48;
      for (let i = 0; i < teeth; i++) {
        const a = (i / teeth) * Math.PI * 2, a2 = a + Math.PI / teeth;
        d += `${i ? 'L' : 'M'}${(cx + Math.cos(a) * 21).toFixed(1)},${(cy + Math.sin(a) * 21).toFixed(1)}L${(cx + Math.cos(a2) * 19).toFixed(1)},${(cy + Math.sin(a2) * 19).toFixed(1)}`;
      }
      s += `<path d="${d}Z" fill="${C.orangeDk}"/>`;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        s += `<circle cx="${(cx + Math.cos(a) * 12.5).toFixed(1)}" cy="${(cy + Math.sin(a) * 12.5).toFixed(1)}" r="3" fill="${C.black}"/>`;
      }
    }
    s += `<circle cx="${cx}" cy="${cy}" r="${hubR}" fill="${C.metal}"/><circle cx="${cx}" cy="${cy}" r="2.6" fill="${C.dark}"/>`;
    return s + '</g>';
  }

  function svgMarkup() {
    // --- スイングアーム（後輪軸から +x 方向へ、ピボットまで。毎フレーム回転） ---
    const L0 = Math.hypot(PIVOT.x - RA.x, PIVOT.y - RA.y);
    const swing = `
      <g class="mx-swing" transform="translate(${RA.x} ${RA.y}) rotate(${(Math.atan2(PIVOT.y - RA.y, PIVOT.x - RA.x) * 180 / Math.PI).toFixed(2)})">
        <path d="M-6,-5 L${L0 - 8},-8 Q${L0 + 4},-7 ${L0 + 4},0 Q${L0 + 4},7 ${L0 - 8},7 L-6,6 Q-11,0 -6,-5Z" fill="${C.metal}" stroke="${C.metalDk}" stroke-width=".8"/>
        <path d="M6,-1.5 L${L0 - 14},-3" stroke="${C.metalDk}" stroke-width="1.2" stroke-linecap="round"/>
        <rect x="-9" y="-3.5" width="16" height="7" rx="2" fill="${C.dark}"/>
        <path d="M0,-21.5 L${L0 + 14},-6.5 M0,21.5 L${L0 + 14},6.5" stroke="${C.black}" stroke-width="2.2" stroke-dasharray="2 1.2"/>
        <path d="M14,8 L${L0 * .55},12 L${L0 * .55 + 6},5" fill="none" stroke="${C.dark}" stroke-width="3" stroke-linejoin="round"/>
      </g>`;

    // --- 車体の奥側（フレーム・エンジン・エキパイ・リアショック） ---
    const bodyBack = `
      <g class="mx-body">
        <path d="M196,92 L176,150" stroke="${C.metal}" stroke-width="5" stroke-linecap="round"/>
        <path d="M194,98 l-9,4 l11,3 l-9,4 l11,3 l-9,4 l11,3 l-9,4 l11,3 l-9,4" fill="none" stroke="${C.gold}" stroke-width="3" stroke-linejoin="round" transform="rotate(-3 190 120)"/>
        <rect x="186" y="86" width="16" height="12" rx="3" fill="${C.dark}"/>
        <path d="M292,98 L238,124 L196,148 M296,104 L268,150 L238,182 L196,180" fill="none" stroke="${C.frame}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M232,118 L176,100 L130,92" fill="none" stroke="${C.frame}" stroke-width="5" stroke-linecap="round"/>
        <!-- エンジン -->
        <path d="M188,138 Q192,126 210,126 L246,124 Q262,126 262,146 L258,176 Q252,190 230,190 L200,188 Q184,184 184,166 Z" fill="${C.dark}"/>
        <path d="M222,126 L232,96 L262,98 L258,128 Z" fill="#30352f"/>
        <path d="M226,118 L258,120 M228,111 L259,113 M230,104 L260,106" stroke="#4a504a" stroke-width="2.2"/>
        <rect x="228" y="90" width="34" height="9" rx="3" fill="${C.metalDk}"/>
        <circle cx="228" cy="164" r="15" fill="#4a504a" stroke="${C.metal}" stroke-width="1.5"/>
        <circle cx="228" cy="164" r="8.5" fill="none" stroke="${C.metal}" stroke-width="1" stroke-opacity=".6"/>
        <circle cx="198" cy="157" r="6" fill="${C.black}"/>
        <!-- エキゾースト（4スト：ヘッダーから前→下→後ろへ回してサイレンサーへ） -->
        <path d="M258,108 C284,110 290,150 266,168 C246,182 214,178 188,150 C170,130 156,116 140,110" fill="none" stroke="#7c766d" stroke-width="7" stroke-linecap="round"/>
        <path d="M258,108 C284,110 290,150 266,168" fill="none" stroke="#b08a5a" stroke-width="2.4" stroke-opacity=".7" stroke-linecap="round"/>
        <g transform="rotate(-15 108 104)">
          <rect x="62" y="94" width="86" height="21" rx="9" fill="${C.metal}"/>
          <rect x="66" y="97" width="70" height="5" rx="2.5" fill="#d7dcde" opacity=".7"/>
          <rect x="56" y="96" width="12" height="17" rx="4" fill="${C.dark}"/>
          <circle cx="57" cy="104.5" r="3.6" fill="${C.black}"/>
        </g>
        <!-- ステップとブレーキペダル -->
        <path d="M202,168 L214,172" stroke="${C.metal}" stroke-width="5" stroke-linecap="round"/>
        <path d="M212,176 L236,186 L244,184" fill="none" stroke="${C.metalDk}" stroke-width="2.4" stroke-linecap="round"/>
      </g>`;

    // --- 前輪側のフォーク下部（インナーチューブ・アクスルブラケット・キャリパー）※前輪と一緒に上下 ---
    const inner = `
      <path d="M${fp(2)} L${fp(78)}" stroke="#d9dde0" stroke-width="9" stroke-linecap="round"/>
      <path d="M${fp(2)} L${fp(78)}" stroke="#fff" stroke-width="2" stroke-opacity=".55" transform="translate(-2 -1)"/>
      <path d="M${fp(-6)} L${fp(14)}" stroke="${C.dark}" stroke-width="12" stroke-linecap="round"/>
      <rect x="${FA.x + 6}" y="${FA.y - 26}" width="11" height="20" rx="3" fill="${C.orangeDk}" transform="rotate(-25 ${FA.x + 11} ${FA.y - 16})"/>
      <circle cx="${FA.x}" cy="${FA.y}" r="4" fill="${C.metal}"/>`;

    // --- 車体の手前側（フォーク上部・ハンドル・外装） ---
    const bodyFront = `
      <g class="mx-body">
        <!-- 倒立フォークのアウターチューブ -->
        <path d="M${fp(58)} L${fp(128)}" stroke="${C.gold}" stroke-width="14" stroke-linecap="round"/>
        <path d="M${fp(60)} L${fp(126)}" stroke="#f0c56a" stroke-width="3" stroke-opacity=".7" transform="translate(-3 -1)"/>
        <path d="M${fp(62)} L${fp(66)}" stroke="${C.dark}" stroke-width="15"/>
        <!-- 三つ又（トップ・アンダーブラケット） -->
        <path d="M${fp(98)} l-22,-6" stroke="${C.orange}" stroke-width="9" stroke-linecap="round"/>
        <path d="M${fp(124)} l-18,-5" stroke="${C.orange}" stroke-width="7" stroke-linecap="round"/>
        <!-- ハンドル -->
        <path d="M${fp(126)} l-4,-12 l-26,-6" fill="none" stroke="${C.metalDk}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M262,46 l-14,-3" stroke="${C.black}" stroke-width="7" stroke-linecap="round"/>
        <path d="M272,47 l12,9" stroke="${C.metal}" stroke-width="2" stroke-linecap="round"/>
        <!-- フロントフェンダー（高い位置のMXタイプ） -->
        <path d="M300,104 Q330,90 380,93 L379,99 Q340,99 304,113 Q294,112 300,104Z" fill="${C.orange}"/>
        <path d="M306,104 Q334,95 372,95" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="1.4"/>
        <!-- フロントゼッケン -->
        <path d="M296,64 L318,74 L312,112 L290,104 Q286,84 296,64Z" fill="${C.white}"/>
        <text x="302" y="96" transform="rotate(16 302 90)" font-family="-apple-system,Helvetica,Arial,sans-serif" font-weight="900" font-size="18" fill="${C.black}" text-anchor="middle">7</text>
        <!-- エアボックス周り -->
        <path d="M176,126 L196,128 L198,110 L184,104Z" fill="${C.dark}"/>
        <!-- リアフェンダー（跳ね上がったテール） -->
        <path d="M150,86 Q100,82 38,62 Q34,64 40,70 Q96,94 148,100Z" fill="${C.orange}"/>
        <path d="M140,90 Q96,86 50,70" fill="none" stroke="#fff" stroke-opacity=".4" stroke-width="1.4"/>
        <!-- サイドゼッケン -->
        <path d="M118,90 L184,86 L176,126 L122,122 Q112,106 118,90Z" fill="${C.white}"/>
        <path d="M122,94 L180,90" stroke="${C.orange}" stroke-width="3"/>
        <text x="150" y="117" font-family="-apple-system,Helvetica,Arial,sans-serif" font-weight="900" font-size="20" fill="${C.black}" text-anchor="middle" letter-spacing="-1">CIT</text>
        <!-- シュラウドとタンク -->
        <path d="M232,74 Q262,64 292,72 L300,90 Q284,96 274,122 L246,128 Q232,110 226,92Z" fill="${C.orange}"/>
        <path d="M244,92 L280,86 M246,100 L278,95 M249,108 L276,103" stroke="${C.orangeDk}" stroke-width="2.2" stroke-linecap="round"/>
        <path d="M236,80 Q262,71 290,77" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="2"/>
        <path d="M228,112 L262,128" stroke="${C.black}" stroke-width="5" stroke-linecap="round"/>
        <!-- シート -->
        <path d="M118,82 Q170,73 236,72 Q258,70 270,66 L266,76 Q246,80 236,82 Q176,86 120,92 Q112,88 118,82Z" fill="${C.black}"/>
        <path d="M128,82 Q180,76 248,74" fill="none" stroke="#3b403c" stroke-width="1.6"/>
      </g>`;

    return `
      <svg class="mx-svg" viewBox="0 0 ${VB_W} ${VB_H}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">
        <g class="mx-rear">${wheel(RA.x, RA.y, RA.r, false)}</g>
        ${swing}
        ${bodyBack}
        <g class="mx-front">${wheel(FA.x, FA.y, FA.r, true)}${inner}</g>
        ${bodyFront}
      </svg>`;
  }

  /* ------------------------------------------------------------------
   * DOM
   * ------------------------------------------------------------------ */
  const cfg = {
    trigger: host.dataset.trigger || 'load',
    delay: +(host.dataset.delay || 1600),
    repeat: host.dataset.repeat === 'true',
    ground: host.dataset.ground || 'auto',
    duration: +(host.dataset.duration || 3200),
  };
  host.innerHTML = `
    <div class="mx-track"></div>
    <div class="mx-lines"><i></i><i></i><i></i><i></i></div>
    <div class="mx-fx"></div>
    <div class="mx-rider">
      <div class="mx-shadow"></div>
      ${svgMarkup()}
    </div>`;
  const rider = host.querySelector('.mx-rider');
  const svg = host.querySelector('.mx-svg');
  const fx = host.querySelector('.mx-fx');
  const track = host.querySelector('.mx-track');
  const shadow = host.querySelector('.mx-shadow');
  const lines = Array.from(host.querySelectorAll('.mx-lines i'));
  const bodies = Array.from(svg.querySelectorAll('.mx-body'));
  const front = svg.querySelector('.mx-front');
  const rear = svg.querySelector('.mx-rear');
  const spins = Array.from(svg.querySelectorAll('.mx-spin'));
  const swingEl = svg.querySelector('.mx-swing');
  const L0 = Math.hypot(PIVOT.x - RA.x, PIVOT.y - RA.y);

  // 土煙・泥のパーティクル（使い回し）
  const small = matchMedia('(max-width: 834px)').matches;
  const POOL = small ? 22 : 40;
  const puffs = [], clods = [];
  for (let i = 0; i < POOL; i++) {
    const p = document.createElement('i'); p.className = 'mx-puff'; fx.appendChild(p); puffs.push(p);
  }
  for (let i = 0; i < (small ? 10 : 18); i++) {
    const c = document.createElement('i'); c.className = 'mx-clod'; fx.appendChild(c); clods.push(c);
  }
  let pi = 0, ci = 0;

  /* ------------------------------------------------------------------
   * 1回分の走行
   * ------------------------------------------------------------------ */
  let running = null;
  const deg = r => r * 180 / Math.PI;

  // 路面の凹凸（ワールド座標 u に対する高さ。単位は SVG 座標）
  const bump = u => 1.6 * Math.sin(u / 17) + 1.1 * Math.sin(u / 7.3 + 1.7) + .8 * Math.sin(u / 3.1 + .4);

  function groundY() {
    const vh = innerHeight;
    if (cfg.ground !== 'auto') return vh * Math.min(.98, Math.max(.3, +cfg.ground));
    const stage = document.getElementById('stage');
    if (stage && cfg.trigger === 'load') {
      const top = stage.getBoundingClientRect().top + vh * .09; // ヒーロー写真の上端（拡大前）
      if (top > vh * .5 && top < vh * .97) return top + 2;
    }
    return vh * .86;
  }

  function play() {
    if (reduce.matches || running) return running;
    const vw = innerWidth;
    const bikeW = Math.min(340, Math.max(190, vw * .23));
    const unit = bikeW / VB_W;                 // SVG 1単位あたりの px
    const bikeH = VB_H * unit;
    const gy = groundY();

    host.hidden = false;
    rider.style.width = bikeW + 'px';
    rider.style.top = (gy - (GROUND / VB_H) * bikeH) + 'px';
    rider.style.transform = `translateX(${-bikeW * 1.15}px)`;
    track.style.top = (gy - 1) + 'px';
    utils.set(track, { width: 0, opacity: 0 });
    lines.forEach((l, i) => { l.style.top = (gy - bikeH * (.32 + i * .13)) + 'px'; });
    shadow.style.top = (GROUND / VB_H * 100 - 2.5) + '%';

    // Anime.js が動かす値
    const st = { x: -bikeW * 1.15, k: 1, lean: -3.5, body: 0, vib: 0 };
    let lastX = st.x, lastT = performance.now(), travel = 0, dustAcc = 0, clodAcc = 0, bodyY = 0, bodyV = 0, pitch = st.lean;
    const midA = vw * .40 - bikeW / 2, midB = vw * .60 - bikeW / 2, endX = vw + bikeW * .25;
    const D = cfg.duration;

    const render = () => {
      const now = performance.now();
      const dt = Math.min(48, now - lastT) || 16; lastT = now;
      const dx = st.x - lastX; lastX = st.x;
      const v = dx / dt;                                   // px / ms
      travel += dx;
      const u = travel / unit;                             // 進んだ距離（SVG単位）

      // タイヤ：地面に接したまま凹凸を拾う（前輪の凹凸が少し遅れて後輪に来る）
      const fB = -Math.max(0, bump(u + (FA.x - RA.x)));
      const rB = -Math.max(0, bump(u));
      // 車体：ばね＋減衰で追従（サスペンションが吸収している動き）
      const target = (fB + rB) * 1.25 - 2.2 * Math.min(1, Math.abs(v) * 1.1);
      bodyV += (target - bodyY) * .34 - bodyV * .38;
      bodyY += bodyV;
      const engine = Math.sin(now / 11) * .45 + Math.sin(now / 7.3) * .3; // エンジンの細かい振動
      const by = bodyY + engine;
      pitch += ((st.lean + deg(Math.atan2(rB - fB, FA.x - RA.x)) * 1.6) - pitch) * .25;

      // 車体（奥・手前）
      const bt = `translate(0 ${by.toFixed(2)}) rotate(${pitch.toFixed(2)} ${BODY_C.x} ${BODY_C.y})`;
      bodies.forEach(b => b.setAttribute('transform', bt));
      // 前後輪：接地点は地面のまま、回転は進んだ距離ぶん
      front.setAttribute('transform', `translate(0 ${fB.toFixed(2)})`);
      rear.setAttribute('transform', `translate(0 ${rB.toFixed(2)})`);
      spins[0].setAttribute('transform', `rotate(${deg(u / RA.r).toFixed(1)} ${RA.x} ${RA.y})`);
      spins[1].setAttribute('transform', `rotate(${deg(u / FA.r).toFixed(1)} ${FA.x} ${FA.y})`);
      // スイングアーム：車体側ピボットと後輪軸を結ぶ
      const a = pitch * Math.PI / 180;
      const px = BODY_C.x + (PIVOT.x - BODY_C.x) * Math.cos(a) - (PIVOT.y - BODY_C.y) * Math.sin(a);
      const py = BODY_C.y + (PIVOT.x - BODY_C.x) * Math.sin(a) + (PIVOT.y - BODY_C.y) * Math.cos(a) + by;
      const ax = RA.x, ay = RA.y + rB;
      const ang = deg(Math.atan2(py - ay, px - ax));
      const len = Math.hypot(px - ax, py - ay) / L0;
      swingEl.setAttribute('transform', `translate(${ax} ${ay.toFixed(2)}) rotate(${ang.toFixed(2)}) scale(${len.toFixed(3)} 1)`);

      // 影
      shadow.style.transform = `scaleX(${(1 - by * .012).toFixed(3)})`;
      shadow.style.opacity = (.55 + by * .02).toFixed(2);

      // バイク全体の位置と拡大（拡大の基準は下端中央）
      rider.style.transform = `translateX(${st.x.toFixed(1)}px) scale(${st.k.toFixed(3)})`;
      // 画面上の後輪の接地点・バイクの左端
      const left = st.x + bikeW / 2 - (bikeW / 2) * st.k;
      const sx = left + (RA.x / VB_W) * bikeW * st.k;
      const sy = gy;
      // タイヤ跡
      track.style.width = Math.max(0, sx) + 'px';

      // 土煙（進んだ距離に応じて発生）
      const speed = Math.abs(v);
      dustAcc += Math.abs(dx);
      const every = small ? 20 : 15;
      while (dustAcc > every && sx > -60 && sx < vw + 60) {
        dustAcc -= every;
        spawnPuff(sx, sy, unit, speed);
      }
      clodAcc += Math.abs(dx);
      while (clodAcc > 46 && sx > -40 && sx < vw + 40) { clodAcc -= 46; spawnClod(sx, sy, unit); }

      // スピードライン：速いほど長く濃く
      const sp = Math.min(1, speed / 1.4);
      lines.forEach((l, i) => {
        const w = (60 + i * 38) * sp * (bikeW / 300);
        l.style.width = w + 'px';
        l.style.transform = `translateX(${(left + bikeW * .08 - w - i * 14).toFixed(1)}px)`;
        l.style.opacity = (sp * (.55 - i * .1)).toFixed(2);
      });
    };

    running = new Promise(resolve => {
      const tl = createTimeline({
        delay: 0,
        onUpdate: render,
        onComplete: () => finish(resolve),
      });
      // 位置：入ってくる → 中央付近は少しゆっくり大きく → 一気に抜ける
      tl.add(st, {
        x: [
          { to: midA, duration: D * .36, ease: 'out(2)' },
          { to: midB, duration: D * .30, ease: 'linear' },
          { to: endX, duration: D * .34, ease: 'in(2.2)' },
        ],
      }, 0)
      // 存在感：中央で少し大きく
      .add(st, {
        k: [
          { to: 1.14, duration: D * .42, ease: 'inOut(2)' },
          { to: 1.14, duration: D * .2 },
          { to: 1, duration: D * .38, ease: 'inOut(2)' },
        ],
      }, 0)
      // 姿勢：加速で前が浮く → 前傾して巡航 → 抜けるときにもう一度加速
      .add(st, {
        lean: [
          { to: 2.2, duration: D * .4, ease: 'out(3)' },
          { to: 1.4, duration: D * .26, ease: 'inOut(2)' },
          { to: -2.6, duration: D * .16, ease: 'out(2)' },
          { to: 0, duration: D * .18, ease: 'inOut(2)' },
        ],
      }, 0)
      .add(track, { opacity: [0, 1], duration: 300, ease: 'out(2)' }, D * .08);
    });
    return running;
  }

  function spawnPuff(x, y, unit, speed) {
    const p = puffs[pi++ % puffs.length];
    const size = (22 + Math.random() * 24) * unit * 1.9;
    if (p._a) p._a.cancel();   // 使い回す前に前回のアニメだけ止める（utils.remove は走行中のタイムラインまで止めてしまうため使わない）
    utils.set(p, { width: size, height: size, x: x - size / 2 + utils.random(-6, 6), y: y - size * .75, scale: .25, opacity: .5 });
    p._a = animate(p, {
      x: `-=${utils.random(40, 110) * (.6 + speed)}`,
      y: `-=${utils.random(8, 48)}`,
      scale: utils.random(1.6, 2.8, 2),
      opacity: 0,
      duration: utils.random(800, 1500),
      ease: 'out(3)',
    });
  }

  function spawnClod(x, y, unit) {
    const c = clods[ci++ % clods.length];
    const s = utils.random(3, 6) * Math.max(.7, unit * 2.4);
    const back = utils.random(50, 150), up = utils.random(30, 85);
    if (c._a) c._a.cancel();
    utils.set(c, { width: s, height: s * .8, x: x - 4, y: y - s, opacity: .9, rotate: 0 });
    c._a = animate(c, {
      x: `-=${back}`,
      y: [{ to: y - s - up, duration: 260, ease: 'out(2)' }, { to: y - s * .5, duration: 340, ease: 'in(2)' }],
      rotate: utils.random(-260, 260),
      opacity: [{ to: .9, duration: 420 }, { to: 0, duration: 180 }],
      duration: 600,
      ease: 'linear',
    });
  }

  function finish(resolve) {
    // 残っている土煙が消えるのを待ってから完全に非表示
    animate(track, { opacity: 0, duration: 900, ease: 'out(2)' });
    lines.forEach(l => { l.style.opacity = 0; });
    setTimeout(() => {
      host.hidden = true;
      puffs.concat(clods).forEach(p => { if (p._a) p._a.cancel(); p.style.opacity = 0; });
      running = null;
      resolve();
    }, 1600);
  }

  /* ------------------------------------------------------------------
   * 再生タイミング
   * ------------------------------------------------------------------ */
  host.hidden = true;
  window.mxRide = { play, config: cfg };
  if (reduce.matches) return;

  if (cfg.trigger === 'load') {
    const go = () => setTimeout(play, cfg.delay);
    if (document.readyState === 'complete') go(); else addEventListener('load', go, { once: true });
  } else if (cfg.trigger !== 'manual') {
    const target = document.querySelector(cfg.trigger);
    if (target) {
      createTimer({
        duration: 1,
        autoplay: onScroll({ target, enter: 'bottom-=180 top', sync: cfg.repeat ? 'restart' : 'play', repeat: cfg.repeat }),
        onComplete: () => setTimeout(play, cfg.delay),
      });
    }
  }
})();
