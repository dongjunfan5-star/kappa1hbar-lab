/* 首页主视觉：一块双通道示波器屏幕。
 * 电子束从左向右扫描，轨迹留在「荧光层」上并慢慢变暗；CH1 是正弦，CH2 是同步的脉冲电流。
 * 只在屏幕可见时运行；系统要求减少动效时只画一帧静止波形。 */
(function () {
  'use strict';

  var canvas = document.getElementById('scope');
  if (!canvas || !canvas.getContext) return;
  var ctx = canvas.getContext('2d');
  var glow = document.createElement('canvas');   // 荧光层：只存轨迹，逐帧衰减
  var gctx = glow.getContext('2d');
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)');

  var SWEEP_MS = 2600;      // 扫过整屏的时间
  var HOLD_MS = 500;        // 回扫间隔
  var DECAY_MS = 2600;      // 余辉时间常数
  var PERIOD = 4;         // 信号周期（格）
  var W = 0, H = 0, dpr = 1, grid = 40, midY = 0, trigX = 0;
  var colors = {};
  var raf = 0, last = 0, clock = 0, beamX = 0, visible = true, noise = [0, 0];

  function readColors() {
    var s = getComputedStyle(canvas);
    ['--screen-line', '--trace', '--trace-2', '--screen-muted'].forEach(function (k) {
      colors[k] = s.getPropertyValue(k).trim();
    });
  }

  function resize() {
    var r = canvas.getBoundingClientRect();
    if (!r.width || !r.height) return false;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.round(r.width * dpr);
    H = Math.round(r.height * dpr);
    canvas.width = glow.width = W;
    canvas.height = glow.height = H;
    grid = Math.max(24 * dpr, Math.round(H / 8));
    midY = Math.round((H - 40 * dpr) / 2);
    trigX = Math.round(W * (r.width < 640 ? 0.5 : 0.66) / grid) * grid;
    readColors();
    return true;
  }

  /* 两路信号，t 以「格」为单位，t = 0 是触发点。返回相对中线的格数（向上为正）。 */
  function ch1(t) { return 1.25 + 1.5 * Math.sin(2 * Math.PI * t / PERIOD); }
  function ch2(t) {
    var p = ((t % PERIOD) + PERIOD) % PERIOD, on = 0.3 * PERIOD, tau = 0.07;
    var level = p < on ? 1 - Math.exp(-p / tau) : Math.exp(-(p - on) / tau) * (1 - Math.exp(-on / tau));
    return -2.6 + level;
  }
  function yOf(fn, x, k) { return midY - (fn((x - trigX) / grid) + noise[k]) * grid; }

  function drawGrid() {
    ctx.clearRect(0, 0, W, H);
    ctx.lineWidth = 1;
    ctx.strokeStyle = colors['--screen-line'];
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    for (var x = trigX % grid; x < W; x += grid) { ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, H); }
    for (var y = midY % grid; y < H; y += grid) { ctx.moveTo(0, y + 0.5); ctx.lineTo(W, y + 0.5); }
    ctx.stroke();
    // 中线上的细分刻度：每格五小格
    ctx.strokeStyle = colors['--screen-muted'];
    ctx.globalAlpha = 0.45;
    ctx.beginPath();
    var tick = grid / 5, len = 3 * dpr;
    for (var tx = trigX % tick; tx < W; tx += tick) { ctx.moveTo(tx + 0.5, midY - len); ctx.lineTo(tx + 0.5, midY + len); }
    for (var ty = midY % tick; ty < H; ty += tick) { ctx.moveTo(trigX - len, ty + 0.5); ctx.lineTo(trigX + len, ty + 0.5); }
    ctx.moveTo(0, midY + 0.5); ctx.lineTo(W, midY + 0.5);
    ctx.moveTo(trigX + 0.5, 0); ctx.lineTo(trigX + 0.5, H);
    ctx.stroke();
    // 触发位置标记
    ctx.globalAlpha = 1;
    ctx.fillStyle = colors['--trace'];
    ctx.beginPath();
    ctx.moveTo(trigX - 5 * dpr, 0); ctx.lineTo(trigX + 5 * dpr, 0); ctx.lineTo(trigX + 0.5, 7 * dpr);
    ctx.fill();
  }

  function stroke(target, fn, k, from, to, color) {
    target.strokeStyle = color;
    target.shadowColor = color;
    target.shadowBlur = 6 * dpr;
    target.lineWidth = 1.6 * dpr;
    target.lineJoin = target.lineCap = 'round';
    target.beginPath();
    target.moveTo(from, yOf(fn, from, k));
    for (var x = from + dpr; x < to; x += dpr) target.lineTo(x, yOf(fn, x, k));
    target.lineTo(to, yOf(fn, to, k));
    target.stroke();
    target.shadowBlur = 0;
  }

  function drawStill() {
    drawGrid();
    stroke(ctx, ch1, 0, 0, W, colors['--trace']);
    stroke(ctx, ch2, 1, 0, W, colors['--trace-2']);
  }

  function frame(now) {
    raf = 0;
    if (!visible || document.hidden || reduced.matches) return;
    var dt = Math.min(now - (last || now), 80);
    last = now;
    clock += dt;

    // 余辉衰减
    gctx.globalCompositeOperation = 'destination-out';
    gctx.fillStyle = 'rgba(0,0,0,' + (1 - Math.exp(-dt / DECAY_MS)).toFixed(4) + ')';
    gctx.fillRect(0, 0, W, H);
    gctx.globalCompositeOperation = 'source-over';

    var cycle = SWEEP_MS + HOLD_MS, phase = clock % cycle, sweeping = phase < SWEEP_MS;
    var x = sweeping ? (phase / SWEEP_MS) * W : W;
    if (x < beamX) { beamX = 0; noise = [(Math.random() - 0.5) * 0.05, (Math.random() - 0.5) * 0.04]; }
    if (x > beamX) {
      stroke(gctx, ch1, 0, beamX, x, colors['--trace']);
      stroke(gctx, ch2, 1, beamX, x, colors['--trace-2']);
      beamX = x;
    }

    drawGrid();
    ctx.drawImage(glow, 0, 0);
    if (sweeping) {
      [[ch1, 0, '--trace'], [ch2, 1, '--trace-2']].forEach(function (c) {
        ctx.fillStyle = '#fff';
        ctx.shadowColor = colors[c[2]];
        ctx.shadowBlur = 10 * dpr;
        ctx.beginPath();
        ctx.arc(x, yOf(c[0], x, c[1]), 2 * dpr, 0, 6.2832);
        ctx.fill();
        ctx.shadowBlur = 0;
      });
    }
    raf = requestAnimationFrame(frame);
  }

  function start() {
    if (!W && !resize()) return;
    if (reduced.matches) { drawStill(); return; }
    if (!raf && visible && !document.hidden) { last = 0; raf = requestAnimationFrame(frame); }
  }

  function reset() {
    if (!resize()) return;
    gctx.clearRect(0, 0, W, H);
    beamX = 0; clock = 0;
    if (reduced.matches) drawStill(); else { drawGrid(); start(); }
  }

  if ('ResizeObserver' in window) new ResizeObserver(reset).observe(canvas);
  else window.addEventListener('resize', reset);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) {
      visible = entries[entries.length - 1].isIntersecting;
      start();
    }).observe(canvas);
  }
  document.addEventListener('visibilitychange', start);
  if (reduced.addEventListener) reduced.addEventListener('change', reset);
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', reset);
  reset();
})();
