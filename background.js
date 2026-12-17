/* PoE2 售出账本 — Service Worker：合并存储、未读角标、消息路由 */
'use strict';

var KEY_SALES = 'sales';
var KEY_UNSEEN = 'unseenCount';
var KEY_DIAG = 'diag';
var KEY_SETTINGS = 'settings';

function setBadge(n) {
  try {
    var text = n > 0 ? (n > 99 ? '99+' : String(n)) : '';
    chrome.action.setBadgeText({ text: text });
    chrome.action.setBadgeBackgroundColor({ color: '#7c4dff' });
    if (chrome.action.setBadgeTextColor) chrome.action.setBadgeTextColor({ color: '#ffffff' });
  } catch (e) { /* ignore */ }
}

chrome.action.onClicked.addListener(function () {
  try { chrome.tabs.create({ url: chrome.runtime.getURL('dashboard.html') }); } catch (e) { /* ignore */ }
});

/* 当前联赛 = 最新一条自动记录的 rawItem.league（无则回落到汇率来源 league） */
function leagueContext(sales, st) {
  var latestLeague = '', latestTime = -1;
  var list = Array.isArray(sales) ? sales : [];
  for (var i = 0; i < list.length; i++) {
    var x = list[i];
    if (!x || x.source === 'manual' || !x.rawItem) continue;
    var lg = typeof x.rawItem.league === 'string' ? x.rawItem.league.trim() : '';
    if (!lg) continue;
    var t = Number(x.time) || 0;
    if (t > latestTime) { latestTime = t; latestLeague = lg; }
  }
  var curLeague = latestLeague || (st && st.rateMeta && typeof st.rateMeta.league === 'string' ? st.rateMeta.league.trim() : '');
  var start = Infinity;
  if (curLeague) {
    for (var j = 0; j < list.length; j++) {
      var y = list[j];
      if (!y || y.source === 'manual' || !y.rawItem) continue;
      var ly = typeof y.rawItem.league === 'string' ? y.rawItem.league.trim() : '';
      if (ly === curLeague) {
        var ty = Number(y.time) || 0;
        if (ty < start) start = ty;
      }
    }
  }
  return { league: curLeague, start: start };
}

/* 自动入库赛季修正：
 * - 当前联赛名（如 Conquerors of Wraeclast）→ 当前赛季；
 * - 其他联赛（如 Early Access）保持独立赛季，早期被误并入当前赛季的记录按其 league 还原；
 * - 手动记录、手动改过赛季（seasonManual）的记录不改。 */
function fixAutoSeason(s, curSeason, ctx) {
  if (!s) return false;
  var changed = false;
  var old = typeof s.season === 'string' ? s.season.trim() : '';
  var league = s.rawItem && typeof s.rawItem.league === 'string' ? s.rawItem.league.trim() : '';
  var curLeague = ctx && ctx.league ? ctx.league : '';
  var curStart = ctx && ctx.start != null ? ctx.start : Infinity;
  if (!old) {
    s.season = (s.source !== 'manual' && league && curLeague && league !== curLeague) ? league : curSeason;
    return true;
  }
  if (old !== s.season) { s.season = old; changed = true; }
  if (s.source === 'manual' || !league || !curLeague || s.seasonManual) return changed;
  if (league === curLeague && old === league && old !== curSeason) {
    s.season = curSeason;
    changed = true;
  } else if (league !== curLeague && old === curSeason && (Number(s.time) || 0) < curStart) {
    s.season = league;
    changed = true;
  }
  return changed;
}

/* 串行处理 ingest：避免多个响应并发 read-modify-write 互相覆盖丢记录 */
var ingestChain = Promise.resolve();

async function doIngest(msg) {
  var data = await chrome.storage.local.get([KEY_SALES, KEY_UNSEEN, KEY_SETTINGS]);
  var existing = Array.isArray(data[KEY_SALES]) ? data[KEY_SALES] : [];
  var st = data[KEY_SETTINGS] && typeof data[KEY_SETTINGS] === 'object' ? data[KEY_SETTINGS] : {};
  var curSeason = (typeof st.currentSeason === 'string' && st.currentSeason.trim()) ? st.currentSeason.trim() : '1.0';
  var map = new Map();
  var migrated = 0;
  for (var i = 0; i < existing.length; i++) {
    var rec = existing[i];
    if (rec && rec.id) map.set(rec.id, rec);
  }
  var added = 0;
  var sales = Array.isArray(msg.sales) ? msg.sales : [];
  for (var j = 0; j < sales.length; j++) {
    var s = sales[j];
    if (s && s.id && !map.has(s.id)) {
      s.season = curSeason;
      map.set(s.id, s);
      added++;
    }
  }
  var all = Array.from(map.values());
  var ctx = leagueContext(all, st);
  for (var k = 0; k < all.length; k++) {
    if (fixAutoSeason(all[k], curSeason, ctx)) migrated++;
  }
  if (added > 0 || migrated > 0) {
    var merged = Array.from(map.values()).sort(function (a, b) { return (b.time || 0) - (a.time || 0); });
    var unseen = (Number(data[KEY_UNSEEN]) || 0) + added;
    var patch = {};
    patch[KEY_SALES] = merged;
    if (added > 0) {
      patch[KEY_UNSEEN] = unseen;
    }
    await chrome.storage.local.set(patch);
    if (added > 0) setBadge(unseen);
  }
  return { ok: true, added: added, migrated: migrated, total: map.size };
}

chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
  if (!msg || typeof msg !== 'object') return;

  if (msg.type === 'ingest') {
    ingestChain = ingestChain.then(function () {
      return doIngest(msg);
    }).then(function (resp) {
      sendResponse(resp);
    }, function (e) {
      sendResponse({ ok: false, error: String(e && e.message || e) });
    });
    return true;
  }

  if (msg.type === 'seen') {
    (async function () {
      try {
        var patch = {}; patch[KEY_UNSEEN] = 0;
        await chrome.storage.local.set(patch);
        setBadge(0);
        sendResponse({ ok: true });
      } catch (e) { sendResponse({ ok: false }); }
    })();
    return true;
  }

  if (msg.type === 'diag') {
    (async function () {
      try {
        var data = await chrome.storage.local.get(KEY_DIAG);
        var diag = Array.isArray(data[KEY_DIAG]) ? data[KEY_DIAG] : [];
        diag.unshift(Object.assign({ at: Date.now() }, msg.entry || {}));
        var patch = {}; patch[KEY_DIAG] = diag.slice(0, 10);
        await chrome.storage.local.set(patch);
        sendResponse({ ok: true });
      } catch (e) { sendResponse({ ok: false }); }
    })();
    return true;
  }
});

chrome.runtime.onInstalled.addListener(function () {
  (async function () {
    try {
      var data = await chrome.storage.local.get([KEY_UNSEEN, KEY_SETTINGS]);
      if (!data[KEY_SETTINGS]) {
        var patch = {};
        patch[KEY_SETTINGS] = { rates: { divine: 170, chaos: 8, exalted: 1 }, currentSeason: '1.0' };
        await chrome.storage.local.set(patch);
      }
      setBadge(Number(data[KEY_UNSEEN]) || 0);
    } catch (e) { /* ignore */ }
  })();
});

// Service worker 冷启动时恢复角标
try {
  chrome.storage.local.get(KEY_UNSEEN).then(function (data) {
    setBadge(Number(data && data[KEY_UNSEEN]) || 0);
  }).catch(function () {});
} catch (e) { /* ignore */ }
