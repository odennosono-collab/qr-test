/* GASの外のページから、GASの doPost を google.script.run と同じ書き方で呼べるようにする。
   接続先はリンクの # の後ろのデプロイIDで受け取る（公開ページには書かない）。 */
(function () {
  var K = 'gundrill-gas', m = location.hash.match(/^#([\w-]{30,200})$/), id = m ? m[1] : '';
  try { if (id) localStorage.setItem(K, id); else id = localStorage.getItem(K) || ''; } catch (e) {}
  window.GAS_ID = id;
  window.addEventListener('hashchange', function () { location.reload(); });
  function call(fn, args) {
    if (!id) return Promise.reject(new Error('接続先が分かりません。管理者から受け取ったリンクから開いてください。'));
    var c = new AbortController(), t = setTimeout(function () { c.abort(); }, 60000);
    return fetch('https://script.google.com/macros/s/' + id + '/exec', {
      method: 'POST', credentials: 'omit', signal: c.signal, headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ fn: fn, args: args })
    }).then(function (r) { return r.text(); }).then(function (s) {
      var d; try { d = JSON.parse(s); } catch (e) { throw new Error('在庫表から正しい返事がありません。少し待って、もう一度押してください。'); }
      if (d.e) throw new Error(d.e);
      return d.r;
    }, function () { throw new Error('通信できませんでした。電波を確認して、もう一度押してください。'); }).finally(function () { clearTimeout(t); });
  }
  function run(ok, ng) {
    return new Proxy({}, { get: function (_, k) {
      if (k === 'withSuccessHandler') return function (f) { return run(f, ng); };
      if (k === 'withFailureHandler') return function (f) { return run(ok, f); };
      return function () { call(k, [].slice.call(arguments)).then(ok, ng); };
    } });
  }
  window.google = { script: { run: run(function () {}, function () {}) } };
})();
