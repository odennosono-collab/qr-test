// 映像の1コマを読む。mode 'fast' = 通常の読み取り、'repair' = 印刷の乱れの復元
importScripts('jsQR.js', 'zxing.js', 'reader.js');
var ready = ZXingWASM.prepareZXingModule({ overrides: { locateFile: function (f) { return new URL(f, self.location.href).href; } }, fireImmediately: true })
  .then(function () { return true; }, function () { return false; });
var turn = 0;

function sharpness(d) {
  var p = d.data, w = d.width, h = d.height, s = 0, n = 0, x, y, i;
  for (y = h >> 2; y < h * .75; y += 2) for (x = w >> 2; x < w * .75; x += 2) {
    i = (y * w + x) * 4 + 1; var a = p[i] * 2 - p[i - 4] - p[i + 4], b = p[i] * 2 - p[i - w * 4] - p[i + w * 4];
    s += a * a + b * b; n++;
  }
  return s / n;
}
function fast(d, zx) {
  if (zx && turn++ % 3) {
    return ZXingWASM.readBarcodes(d, { formats: ['QRCode'], tryHarder: true, maxNumberOfSymbols: 1 })
      .then(function (r) { return r.length && r[0].isValid ? bytesToText(r[0].bytes) : ''; });
  }
  var q = jsQR(d.data, d.width, d.height); return Promise.resolve(q ? textOf(q) : '');
}
function fix(d, n, zx) {
  // 枠に合わせて撮る前提で、正面に近い角度を優先する。3回に1回は大きな傾きも試す
  repairAngles = n % 3 === 2 ? [20, -20, 30, -30, 70, 110, 45, 135] : [0, 90, 10, -10, 80, 100]; repairMs = 8000;
  var c = new OffscreenCanvas(d.width, d.height); c.getContext('2d').putImageData(d, 0, 0);
  return repair(c, 0, 0, d.width, d.height, zx);
}
self.onmessage = function (e) {
  var m = e.data, d = new ImageData(new Uint8ClampedArray(m.buf), m.w, m.h), t0 = performance.now();
  ready.then(function (zx) { return m.mode === 'fast' ? fast(d, zx) : fix(d, m.n, zx); }).then(function (text) {
    var r = { mode: m.mode, gen: m.gen, text: text, ms: Math.round(performance.now() - t0), w: m.w, h: m.h, buf: m.buf };
    if (m.mode === 'fast') r.sharp = sharpness(d);
    self.postMessage(r, [m.buf]);
  }).catch(function (x) { self.postMessage({ mode: m.mode, gen: m.gen, text: '', error: String((x && x.message) || x) }); });
};
