  /* ==== カメラ版の連続読み取り（camera/live.js）====
     tools/build_camera.js が src/index.html のカメラ部分をこれに置き換えて camera/index.html を作る。
     1つ読んでもカメラは開いたままで、次のシールを続けて読める。 */
  var iOS = false; // GASの外ではiPhoneでもカメラを使えるため、iPhone向けの写真優先の表示にしない
  var stream = null, starting = false, camTrack = null, gen = 0, liveBusy = {}, liveW = {}, best = null, since = 0, tries = 0, fails = 0, t0 = 0, waiting = '', skip = {}, clock = 0, beepCtx = null;
  var grab = document.createElement('canvas'), gx = grab.getContext('2d', { willReadFrequently: true });
  $('cam').insertAdjacentHTML('afterend', '<div id="liveBox" hidden><div id="liveState" role="status"></div><div id="zooms" class="row" hidden></div></div>');

  function stopCam() {
    gen++; clearInterval(clock); waiting = '';
    if (stream) stream.getTracks().forEach(function (t) { t.stop(); });
    stream = camTrack = null; $('cam').hidden = $('liveBox').hidden = true; $('start').hidden = false;
  }
  function liveWorker(mode) {
    var w = new Worker('worker.js');
    w.onmessage = function (e) { liveBusy[mode] = false; got(e.data); };
    w.onerror = function () { liveBusy[mode] = false; if (++fails === 3) broken(); };
    return w;
  }
  function broken() { stopCam(); show('読み取り部品でエラーが出ました。画面を開き直すか、「写真で読み取る」を使ってください。', true); }
  function send(mode, f, n) {
    liveBusy[mode] = true; liveW[mode].postMessage({ mode: mode, gen: gen, n: n, buf: f.buf, w: f.w, h: f.h }, [f.buf]);
  }
  // 枠の中だけを切り出す。高解像度で撮れる端末では、中央を大きく映す
  function part() { var v = $('video'), s = Math.min(v.videoWidth, v.videoHeight); return { s: s, k: s >= 1500 ? .5 : .84 }; }
  function layout() { var p = part(); if (p.s) $('video').style.transform = 'scale(' + (.84 / p.k) + ')'; }
  function paused() { return waiting || busy > 0 || sending || $('pick').children.length > 0; }
  function loop(id) {
    if (!stream || id !== stream.id) return;
    var v = $('video');
    if (!paused() && !liveBusy.fast && v.videoWidth && v.readyState >= 2) {
      var p = part(), a = Math.round(p.s * p.k), n = Math.min(a, 1100);
      if (grab.width !== n) grab.width = grab.height = n;
      gx.drawImage(v, (v.videoWidth - a) / 2, (v.videoHeight - a) / 2, a, a, 0, 0, n, n);
      send('fast', { buf: gx.getImageData(0, 0, n, n).data.buffer, w: n, h: n });
    }
    setTimeout(function () { loop(id); }, 40);
  }
  function got(r) {
    if (r.error && ++fails === 3) { broken(); return; }
    if (!stream || r.gen !== gen || paused()) return;
    if (r.text) { hit(r.text); return; }
    // ピントの合ったコマを選んで、印刷の乱れの復元に回す
    if (r.mode === 'fast' && r.buf) { since++; if (!best || r.sharp > best.sharp) best = r; }
    if (!liveBusy.repair && best && since >= 5) { var b = best; best = null; since = 0; send('repair', b, tries++); }
  }
  // 棚卸では、映し続けている間だけ同じシールを無視する（あとで別の場所の分を足せるように）
  onCounted = function (raw) { skip[raw] = Date.now() + 4000; };
  function restart() { gen++; best = null; since = tries = 0; t0 = Date.now(); }
  function hit(text) {
    text = text.trim();
    // 同じシールを写し続けても本数を増やさない（本数は＋で変える）
    if (skip[text] > Date.now()) { restart(); if (mode === 'count') skip[text] = Date.now() + 4000; say(mode === 'count' ? '記録済みです。次のシールを写してください' : '読み取り済みです。次のシールを写してください（本数は下の＋で変更）'); return; }
    var s = ((Date.now() - t0) / 1000).toFixed(1); restart(); waiting = text; $('cam').className = 'hit'; beep(); say('読み取りました（' + s + '秒）');
    add(text);
    var id = stream.id;
    (function done() {
      if (!stream || stream.id !== id) return;
      if (busy > 0) { setTimeout(done, 100); return; }
      var ok = $('pick').children.length > 0 || S.items.some(function (i) { return i.raw === text; }) || !$('msg').classList.contains('ng');
      skip[text] = ok ? (mode === 'count' ? Date.now() + 4000 : Infinity) : Date.now() + 6000; // 照合に失敗したときは、少し待って読み直せるようにする
      setTimeout(function () { if (!stream || stream.id !== id) return; waiting = ''; $('cam').className = ''; restart(); }, 900);
    })();
  }
  var held = 0;
  function say(t) { held = Date.now() + 2500; $('liveState').textContent = t; }
  function tell() {
    if (Date.now() < held || waiting) return;
    if ($('pick').children.length) { $('liveState').textContent = mode === 'count' ? '下の画面で答えてください' : '下の候補から選んでください'; return; }
    var s = Math.floor((Date.now() - t0) / 1000);
    $('liveState').textContent = '読み取り中… ' + s + '秒' + (s > 12 ? '　明るい所で、枠いっぱいに、まっすぐ写してください' : '');
  }
  function beep() {
    try { var o = beepCtx.createOscillator(), v = beepCtx.createGain(); o.frequency.value = 1500; v.gain.value = .15; o.connect(v); v.connect(beepCtx.destination); o.start(); o.stop(beepCtx.currentTime + .12); } catch (e) {}
    if (navigator.vibrate) navigator.vibrate(80);
  }
  function setZoom(z) {
    return camTrack.applyConstraints({ advanced: [{ zoom: z }] }).then(function () {
      [].forEach.call($('zooms').children, function (b) { b.setAttribute('aria-pressed', +b.dataset.z === z); });
    }).catch(function () {});
  }
  function startCam() {
    if (starting) return;
    show('');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.Worker || !window.OffscreenCanvas) { show('この端末ではカメラを直接使えません。「写真で読み取る」を使ってください。', true); return; }
    starting = true; fails = 0;
    if (!liveW.fast) { liveW.fast = liveWorker('fast'); liveW.repair = liveWorker('repair'); }
    try { beepCtx = beepCtx || new (window.AudioContext || window.webkitAudioContext)(); beepCtx.resume(); } catch (e) {}
    navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 3840 }, height: { ideal: 2160 } } }).then(function (s) {
      if (document.hidden || $('scan').hidden) { s.getTracks().forEach(function (t) { t.stop(); }); return; }
      stream = s; camTrack = s.getVideoTracks()[0]; $('cam').hidden = $('liveBox').hidden = false; $('start').hidden = true; $('video').srcObject = s;
      return $('video').play().then(function () {
        layout(); var cap = camTrack.getCapabilities ? camTrack.getCapabilities() : {}, on = false, box = $('zooms');
        $('torch').hidden = !cap.torch;
        $('torch').onclick = function () { on = !on; camTrack.applyConstraints({ advanced: [{ torch: on }] }).catch(function () {}); };
        box.textContent = ''; box.hidden = true;
        if (!cap.zoom || !(cap.zoom.max >= 2)) return;
        [1, 2, 3].filter(function (z) { return z >= cap.zoom.min && z <= cap.zoom.max; }).forEach(function (z) {
          var b = el('button', '', z + '倍'); b.dataset.z = z; b.onclick = function () { setZoom(z); }; box.appendChild(b);
        });
        box.hidden = false; return setZoom(2); // 近づきすぎるとピントが合わないため、少し離して写せる2倍を初期値にする
      }).then(function () {
        if (!stream) return;
        skip = {}; if (mode === 'use') S.items.forEach(function (i) { skip[i.raw] = Infinity; });
        held = 0; restart(); clearInterval(clock); clock = setInterval(tell, 250); tell(); loop(s.id);
      });
    }).catch(function (e) {
      stopCam();
      show(e.name === 'NotAllowedError' ? 'カメラが許可されていません。Safariのアドレスバーのメニューからカメラを許可するか、「写真で読み取る」を使ってください。' : 'カメラを起動できません。「写真で読み取る」を使ってください。', true);
    }).then(function () { starting = false; });
  }
  $('video').onresize = layout;
  $('start').onclick = startCam; $('stop').onclick = stopCam;
