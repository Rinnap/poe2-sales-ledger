/* ISOLATED world：接收 content-hook 送来的 JSON，识别出售记录并写入账本 */
(function () {
  'use strict';

  var EX = globalThis.LedgerExtract;
  if (!EX) return;
  var CH = 'poe2ledger';
  var seenTexts = [];
  var diagCount = 0;

  function onHistory() {
    var href = (location.href || '').toLowerCase();
    return href.indexOf('history') !== -1;
  }

  function toast(msg, warn) {
    try {
      var host = document.body || document.documentElement;
      if (!host) return;
      var el = document.createElement('div');
      el.textContent = msg;
      el.style.cssText = [
        'position:fixed', 'right:18px', 'bottom:18px', 'z-index:2147483647',
        'max-width:340px', 'padding:10px 14px', 'border-radius:8px',
        'font:13px/1.5 "Segoe UI","Microsoft YaHei",sans-serif', 'color:#fff',
        'background:' + (warn ? '#5a2a2a' : '#241a3d'),
        'border:1px solid ' + (warn ? '#d97b7b' : '#a878ff'),
        'box-shadow:0 6px 22px rgba(0,0,0,.45)', 'pointer-events:none',
        'transition:opacity .4s'
      ].join(';');
      host.appendChild(el);
      setTimeout(function () { el.style.opacity = '0'; }, 3600);
      setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 4200);
    } catch (e) { /* ignore */ }
  }

  function pushDiag(entry) {
    if (diagCount > 10) return;
    diagCount++;
    try {
      chrome.runtime.sendMessage({ type: 'diag', entry: entry }, function () { void chrome.runtime.lastError; });
    } catch (e) { /* ignore */ }
  }

  function sendSales(sales) {
    try {
      chrome.runtime.sendMessage({ type: 'ingest', sales: sales }, function (resp) {
        if (chrome.runtime.lastError) return;
        if (resp && resp.added > 0) {
          toast('PoE2 售出账本：新入账 ' + resp.added + ' 条成交（账本共 ' + resp.total + ' 条）');
        }
      });
    } catch (e) { /* ignore */ }
  }

  function handleText(text, url, kind) {
    if (!onHistory()) return;
    if (!text || text.length < 2) return;

    var key = EX.fnv(text.length + ':' + text.slice(0, 1500) + ':' + text.slice(-500));
    for (var i = 0; i < seenTexts.length; i++) if (seenTexts[i] === key) return;
    seenTexts.push(key);
    if (seenTexts.length > 60) seenTexts.shift();

    var json;
    try { json = JSON.parse(text); } catch (e) { return; }

    var sales = [];
    try { sales = EX.extractSales(json); } catch (e) { sales = []; }

    if (sales.length) {
      for (var s = 0; s < sales.length; s++) {
        sales[s].source = 'auto';
        sales[s].page = location.href;
      }
      sendSales(sales);
      return;
    }

    // 没识别出成交记录时，留一份诊断样本（只留看着像交易数据的）
    if (text.length > 300 && /price|amount|sold|history|trade|sale|item/i.test(text)) {
      var topKeys = '';
      try {
        if (Array.isArray(json)) topKeys = '[array len=' + json.length + ']';
        else if (json && typeof json === 'object') topKeys = Object.keys(json).slice(0, 20).join(', ');
      } catch (e) { /* ignore */ }
      pushDiag({
        url: String(url || '').slice(0, 300),
        kind: kind || 'fetch',
        page: location.href,
        size: text.length,
        keys: topKeys,
        head: text.slice(0, 6000)
      });
    }
  }

  window.addEventListener('message', function (ev) {
    var d = ev.data;
    if (!d || d.source !== CH) return;
    handleText(d.text, d.url, d.kind);
  });

  function announceReady() {
    try { window.postMessage({ source: CH + 'Cmd', cmd: 'ready' }, '*'); } catch (e) { /* ignore */ }
  }
  announceReady();

  function requestScan() {
    try { window.postMessage({ source: CH + 'Cmd', cmd: 'scan' }, '*'); } catch (e) { /* ignore */ }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { setTimeout(requestScan, 900); });
  } else {
    setTimeout(requestScan, 900);
  }
  setTimeout(requestScan, 3000);
  setTimeout(requestScan, 7000);

  // SPA 路由切换时重新扫描
  var lastHref = location.href;
  setInterval(function () {
    if (location.href !== lastHref) {
      lastHref = location.href;
      seenTexts = [];
      diagCount = 0;
      setTimeout(requestScan, 1400);
    }
  }, 800);
})();
