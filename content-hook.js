/* MAIN world hook：拦截交易站 fetch/XHR 的 JSON 响应 + 扫描内嵌 JSON 脚本，经 window.postMessage 交给 content-main.js */
(function () {
  'use strict';
  var TAG = '__poe2ledger_hook__';
  if (window[TAG]) return;
  window[TAG] = true;

  var CH = 'poe2ledger';
  var queue = [];
  var ready = false;

  function rawPost(kind, url, text) {
    try {
      window.postMessage({ source: CH, kind: kind, url: String(url || ''), text: String(text || '') }, '*');
    } catch (e) { /* ignore */ }
  }

  function post(kind, url, text) {
    if (!text || text.length < 2 || text.length > 8 * 1024 * 1024) return;
    var head = text.charAt(0);
    if (head !== '{' && head !== '[') return;
    if (ready) rawPost(kind, url, text);
    else {
      queue.push([kind, String(url || ''), text]);
      if (queue.length > 60) queue.shift();
    }
  }

  window.addEventListener('message', function (ev) {
    var d = ev.data;
    if (!d || d.source !== CH + 'Cmd') return;
    if (d.cmd === 'ready') {
      ready = true;
      while (queue.length) {
        var q = queue.shift();
        rawPost(q[0], q[1], q[2]);
      }
      scanScripts();
    } else if (d.cmd === 'scan') {
      scanScripts();
    }
  });

  /* ---- fetch ---- */
  var origFetch = window.fetch;
  if (typeof origFetch === 'function') {
    window.fetch = function () {
      var args = arguments;
      var url = (args[0] && (args[0].url || args[0])) || '';
      var p = origFetch.apply(this, args);
      try {
        p.then(function (res) {
          try {
            var ct = (res.headers && res.headers.get && res.headers.get('content-type')) || '';
            if (ct.indexOf('json') !== -1) {
              res.clone().text().then(function (t) { post('fetch', url, t); }).catch(function () {});
            }
          } catch (e) { /* ignore */ }
        }).catch(function () {});
      } catch (e) { /* ignore */ }
      return p;
    };
  }

  /* ---- XMLHttpRequest ---- */
  try {
    var XO = XMLHttpRequest.prototype.open;
    var XS = XMLHttpRequest.prototype.send;
    XMLHttpRequest.prototype.open = function (method, url) {
      this.__pl_url = url;
      return XO.apply(this, arguments);
    };
    XMLHttpRequest.prototype.send = function () {
      var xhr = this;
      xhr.addEventListener('load', function () {
        try {
          var t = '';
          if (xhr.responseType === '' || xhr.responseType === 'text') t = xhr.responseText;
          else if (xhr.responseType === 'json') t = JSON.stringify(xhr.response);
          post('xhr', xhr.__pl_url, t);
        } catch (e) { /* ignore */ }
      });
      return XS.apply(this, arguments);
    };
  } catch (e) { /* ignore */ }

  /* ---- 扫描内嵌 JSON script ---- */
  var lastScanKey = '';
  function scanScripts() {
    try {
      var scripts = document.scripts || [];
      var count = 0;
      for (var i = 0; i < scripts.length && count < 40; i++) {
        var s = scripts[i];
        if (s.src) continue;
        var t = (s.textContent || '').trim();
        if (t.length < 120 || t.length > 6 * 1024 * 1024) continue;
        var c0 = t.charAt(0);
        if (c0 === '{' || c0 === '[') {
          post('script', location.href, t);
          count++;
        } else {
          var m = t.match(/(?:window\.|var |let |const )([A-Za-z0-9_$]+)\s*=\s*(\{[\s\S]{300,}?\})\s*;?\s*$/);
          if (m && /"[a-zA-Z_]+"\s*:/.test(m[2])) {
            post('script:' + m[1], location.href, m[2]);
            count++;
          }
        }
      }
    } catch (e) { /* ignore */ }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { if (ready) scanScripts(); });
  }
})();
