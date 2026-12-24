// 自動生成: tools/build_camera.js（直接編集しない）
var window = self, repairMs = 9000, repairAngles = [];
  function textOf(code) {
    // Shift_JISで作られたQRはjsQRが文字にできないため、ここで変換する
    var out = (code.chunks || []).map(function (c) {
      if (c.type === 'byte') {
        var b = new Uint8Array(c.bytes);
        try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch (e) { return new TextDecoder('shift_jis').decode(b); }
      }
      return c.text || '';
    }).join('');
    return (out || code.data || '').trim();
  }
  function bytesToText(b) {
    try { return new TextDecoder('utf-8', { fatal: true }).decode(b).trim(); } catch (e) { return new TextDecoder('shift_jis').decode(b).trim(); }
  }
  // 写真の (x,y,w,h) の範囲を、長辺 size の画像にする
  function cut(im, x, y, w, h, size) {
    var k = size / Math.max(w, h), c = new OffscreenCanvas(1, 1);
    c.width = Math.round(w * k); c.height = Math.round(h * k);
    var g = c.getContext('2d', { willReadFrequently: true });
    g.imageSmoothingQuality = 'high'; g.drawImage(im, x, y, w, h, 0, 0, c.width, c.height);
    return g.getImageData(0, 0, c.width, c.height);
  }
  /* ---- 印刷が乱れたシールの復元 ----
     ラベル印刷で行の高さが不ぞろいになったり白い筋が入ったりしたQRを、
     1行ずつ位置を推定して正しいマス目に組み直す。誤り訂正に通ったものだけを採用する。 */
  function repair(im, x, y, w, h, zx) {
    var angles = repairAngles, src = new OffscreenCanvas(1, 1);
    var k = Math.min(1.5, 1500 / Math.max(w, h));
    src.width = Math.round(w * k); src.height = Math.round(h * k);
    src.getContext('2d').drawImage(im, x, y, w, h, 0, 0, src.width, src.height);
    var limit = Date.now() + repairMs;
    return angles.reduce(function (p, a) {
      return p.then(function (t) {
        if (t || Date.now() > limit) return t;
        return new Promise(function (ok) { setTimeout(ok, 0); }).then(function () { return repairAt(src, a, zx, limit); });
      });
    }, Promise.resolve(''));
  }
  function repairAt(src, deg, zx, limit) {
    var t = deg * Math.PI / 180, W = Math.ceil(Math.abs(src.width * Math.cos(t)) + Math.abs(src.height * Math.sin(t))), H = Math.ceil(Math.abs(src.width * Math.sin(t)) + Math.abs(src.height * Math.cos(t)));
    var c = new OffscreenCanvas(1, 1); c.width = W; c.height = H;
    var g = c.getContext('2d', { willReadFrequently: true });
    g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.translate(W / 2, H / 2); g.rotate(t); g.drawImage(src, -src.width / 2, -src.height / 2);
    var px = g.getImageData(0, 0, W, H).data, G = new Uint8Array(W * H), i, xx, yy;
    for (i = 0; i < G.length; i++) G[i] = (px[i * 4] * 77 + px[i * 4 + 1] * 150 + px[i * 4 + 2] * 29) >> 8;
    var cands = triples(marks(G, W, H)), n = cands.length && cands[0].s > .9 ? 2 : Math.min(1, cands.length), p = Promise.resolve('');
    cands.slice(0, n).forEach(function (q) {
      p = p.then(function (s) {
        if (s || Date.now() > limit) return s;
        var list = solve(G, W, H, q);
        return list.reduce(function (p2, M) { return p2.then(function (s2) { return s2 || readMatrix(M, zx); }); }, Promise.resolve(''));
      });
    });
    return p;
  }
  // 横方向だけで「1:1:3:1:1」の目印を探す（縦が乱れていても見つかる）
  function marks(G, W, H) {
    var I = new Float64Array((W + 1) * (H + 1)), x, y, r = Math.round(Math.max(W, H) / 24), groups = [];
    for (y = 0; y < H; y++) { var s = 0; for (x = 0; x < W; x++) { s += G[y * W + x]; I[(y + 1) * (W + 1) + x + 1] = I[y * (W + 1) + x + 1] + s; } }
    for (y = 0; y < H; y++) {
      var y0 = Math.max(0, y - r), y1 = Math.min(H, y + r + 1), run = [], st = 0, cur = 0;
      for (x = 0; x <= W; x++) {
        var v = 0;
        if (x < W) {
          var x0 = Math.max(0, x - r), x1 = Math.min(W, x + r + 1);
          var m = (I[y1 * (W + 1) + x1] - I[y0 * (W + 1) + x1] - I[y1 * (W + 1) + x0] + I[y0 * (W + 1) + x0]) / ((y1 - y0) * (x1 - x0));
          v = G[y * W + x] < m * .9 ? 1 : 0;
        }
        if (v !== cur || x === W) {
          run.push(x - st); st = x;
          var L = run.length;
          if (cur === 1 && L >= 5) {
            var a = run[L - 5], b = run[L - 4], c = run[L - 3], d = run[L - 2], e = run[L - 1], tot = a + b + c + d + e, u = tot / 7;
            if (u >= 1.8 && Math.abs(a - u) < u * .6 && Math.abs(b - u) < u * .6 && Math.abs(c - 3 * u) < u * 1.1 && Math.abs(d - u) < u * .6 && Math.abs(e - u) < u * .6) put(x - tot / 2, y, u);
          }
          cur = v;
        }
      }
    }
    function put(cx, cy, u) {
      for (var i = groups.length - 1; i >= 0; i--) {
        var q = groups[i];
        if (cy - q.y1 < 2.5 * q.u && cy - q.y0 < 6 * q.u && Math.abs(cx - q.lx) < 1.2 * q.u && Math.abs(u - q.u) < .3 * q.u) {
          if (cy === q.y1) return;
          q.n++; q.sx += cx; q.su += u; q.lx = cx; q.y1 = cy; q.u = q.su / q.n; return;
        }
      }
      groups.push({ n: 1, sx: cx, su: u, lx: cx, u: u, y0: cy, y1: cy });
    }
    return groups.filter(function (q) { return q.n >= 3; }).map(function (q) { return { x: q.sx / q.n, y: (q.y0 + q.y1) / 2, u: q.u, n: q.n }; })
      .sort(function (a, b) { return b.n / b.u - a.n / a.u; }).slice(0, 16);
  }
  function triples(ms) {
    var out = [];
    ms.forEach(function (T) { ms.forEach(function (A) {
      if (A === T) return;
      var ax = A.x - T.x, ay = A.y - T.y, u = (A.u + T.u) / 2, mods = Math.abs(ax) / u;
      if (Math.abs(ay) > .3 * Math.abs(ax) || Math.abs(A.u - T.u) > .25 * u || mods < 12 || mods > 42) return;
      ms.forEach(function (B) {
        if (B === T || B === A) return;
        var bx = B.x - T.x, by = B.y - T.y, ratio = Math.abs(by) / Math.abs(ax);
        if (Math.abs(bx) > .35 * Math.abs(by) || Math.abs(B.u - T.u) > .25 * u || ratio < .5 || ratio > 1.7) return;
        var dev = Math.abs((mods + 7 - 17) / 4 - Math.round((mods + 7 - 17) / 4));
        out.push({ T: T, A: A, B: B, mods: mods, s: Math.min(T.n, A.n, B.n) / u - dev - Math.abs(Math.log(ratio)) });
      });
    }); });
    return out.sort(function (a, b) { return b.s - a.s; });
  }
  function pattern(n) {
    var f = [], r, c;
    for (r = 0; r < n; r++) f.push(new Int8Array(n).fill(-1));
    for (r = 8; r < n - 8; r++) f[6][r] = f[r][6] = r % 2 ? 0 : 1;
    [[0, 0], [0, n - 7], [n - 7, 0]].forEach(function (o) {
      for (r = -1; r < 8; r++) for (c = -1; c < 8; c++) {
        var y = o[0] + r, x = o[1] + c, m = Math.max(Math.abs(r - 3), Math.abs(c - 3));
        if (y >= 0 && x >= 0 && y < n && x < n) f[y][x] = m === 3 || m <= 1 ? 1 : 0;
      }
    });
    if (n > 21) for (r = -2; r < 3; r++) for (c = -2; c < 3; c++) f[n - 7 + r][n - 7 + c] = Math.max(Math.abs(r), Math.abs(c)) === 1 ? 0 : 1;
    return f;
  }
  function solve(G, W, H, q) {
    var T = q.T, A = q.A, B = q.B, sg = A.x > T.x ? 1 : -1, sv = B.y > T.y ? 1 : -1, res = [];
    var ux = A.x - T.x, uy = A.y - T.y, vx = B.x - T.x, vy = B.y - T.y, PAD = 3;
    var base = 17 + 4 * Math.round((q.mods + 7 - 17) / 4);
    [base, base + 4, base - 4].forEach(function (n) {
      if (n < 21 || n > 45 || Math.abs(q.mods + 7 - n) > 3.2) return;
      var S = Math.round((n + 2 * PAD) * 9), f = pattern(n), d = n - 7;
      // 右下の角は目印がないので、ずれを変えながら一番つじつまの合う形を選ぶ
      // o[0]:上辺の傾き o[1]:下辺の傾き o[2]:右辺の傾き（単位はマス）
      var bestO = [0, 0, 0], bestC = 1e9;
      var test = function (o3) {
        var b = new Float32Array(S * n), all = [], i, c, o;
        for (i = 0; i < S; i++) {
          var v = (i + .5) / S * (n + 2 * PAD) - PAD - 3.5, z = v / d;
          for (c = 0; c < n; c++) {
            var sum = 0;
            for (o = 0; o < 3; o++) {
              var a = (c + .3 + o * .2 - 3.5) / d;
              var X = T.x + a * ux + z * vx + a * z * o3[2] * sg * T.u, Y = T.y + a * uy + z * vy + a * (o3[0] * (1 - z) + o3[1] * z) * sv * T.u;
              var xi = Math.min(W - 2, Math.max(0, Math.floor(X))), yi = Math.min(H - 2, Math.max(0, Math.floor(Y))), fx = Math.min(1, Math.max(0, X - xi)), fy = Math.min(1, Math.max(0, Y - yi)), p = yi * W + xi;
              sum += (G[p] * (1 - fx) + G[p + 1] * fx) * (1 - fy) + (G[p + W] * (1 - fx) + G[p + W + 1] * fx) * fy;
            }
            b[i * n + c] = sum / 3; if ((i + c) % 5 === 0) all.push(sum / 3);
          }
        }
        all.sort(function (a, b) { return a - b; });
        var lo = all[Math.floor(all.length * .08)], hi = all[Math.floor(all.length * .85)];
        if (hi - lo < 25) return;
        for (i = 0; i < b.length; i++) b[i] = Math.min(1, Math.max(0, .5 + ((lo + hi) / 2 - b[i]) / ((hi - lo) * .7)));
        var r = rows(b, S, n, f, S / (n + 2 * PAD), PAD);
        if (!r) return;
        res.push(r); if (r.cost < bestC) { bestC = r.cost; bestO = o3; }
      };
      test(bestO);
      [[1, [-2, -1, 1, 2]], [0, [-1.2, -.6, .6, 1.2]], [2, [-.8, -.4, .4, .8]], [1, [-.5, .5]], [0, [-.3, .3]], [2, [-.2, .2]]].forEach(function (st) {
        var from = bestO;
        st[1].forEach(function (v) { var o3 = from.slice(); o3[st[0]] += v; test(o3); });
      });
    });
    var flip = ux * vy - uy * vx < 0; // 90度回転や裏向きの並びなら行と列を入れ替える
    return res.sort(function (a, b) { return a.cost - b.cost; }).slice(0, 6).map(function (r) {
      return flip ? r.M.map(function (_, y) { return r.M.map(function (row) { return row[y]; }); }) : r.M;
    });
  }
  // 走査線を n 行に区切る最適な位置を動的計画法で求める
  function rows(b, S, n, f, mean, PAD) {
    var P = new Float32Array((S + 1) * n), Q = new Float32Array((S + 1) * n), ink = new Float32Array(S + 1), i, j, l, c, r, INF = 1e9;
    for (i = 0; i < S; i++) {
      var s = 0;
      for (c = 0; c < n; c++) { var v = b[i * n + c]; s += v; P[(i + 1) * n + c] = P[i * n + c] + v; Q[(i + 1) * n + c] = Q[i * n + c] + v * v; }
      ink[i + 1] = ink[i] + s * .5 + .15;
    }
    var edge = Math.round(mean * (PAD + 5)), hiL = Math.ceil(mean * 1.9), D = new Float32Array(S + 1).fill(INF), back = [];
    for (i = 0; i <= edge; i++) D[i] = ink[i];
    for (r = 0; r < n; r++) {
      var N = new Float32Array(S + 1).fill(INF), K = new Int32Array(S + 1), fr = f[r];
      for (j = 2; j <= S; j++) for (l = 2; l <= hiL && l <= j; l++) {
        i = j - l; if (D[i] >= N[j]) continue;
        var k = D[i] + .004 * n * (l - mean) * (l - mean) / mean, jn = j * n, iN = i * n;
        for (c = 0; c < n; c++) {
          var m = P[jn + c] - P[iN + c];
          k += Q[jn + c] - Q[iN + c] - m * m / l;
          if (fr[c] === 1) k += l - m; else if (fr[c] === 0) k += m;
        }
        if (k < N[j]) { N[j] = k; K[j] = i; }
      }
      D = N; back.push(K);
    }
    var best = INF, e = -1;
    for (j = S - edge; j <= S; j++) { var t = D[j] + ink[S] - ink[j]; if (t < best) { best = t; e = j; } }
    if (e < 0 || best >= INF) return null;
    var M = [];
    for (r = n - 1; r >= 0; r--) {
      i = back[r][e]; var row = [];
      for (c = 0; c < n; c++) row.push(f[r][c] >= 0 ? f[r][c] : (P[e * n + c] - P[i * n + c]) / (e - i) > .5 ? 1 : 0);
      M.unshift(row); e = i;
    }
    return { M: M, cost: best / n };
  }
  function readMatrix(M, zx) {
    var n = M.length, k = 6, Z = (n + 8) * k, d = new ImageData(Z, Z), y, x;
    for (y = 0; y < Z; y++) for (x = 0; x < Z; x++) {
      var r = Math.floor(y / k) - 4, c = Math.floor(x / k) - 4, o = (y * Z + x) * 4, v = r >= 0 && c >= 0 && r < n && c < n && M[r][c] ? 0 : 255;
      d.data[o] = d.data[o + 1] = d.data[o + 2] = v; d.data[o + 3] = 255;
    }
    var q = window.jsQR && jsQR(d.data, Z, Z), t = q ? textOf(q) : '';
    if (t || !zx) return Promise.resolve(t);
    return ZXingWASM.readBarcodes(d, { formats: ['QRCode'], maxNumberOfSymbols: 1 }).then(function (r) { return r.length && r[0].isValid ? bytesToText(r[0].bytes) : ''; });
  }
