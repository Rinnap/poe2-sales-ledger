/* PoE2 售出账本 — Service Worker：合并存储、未读角标、消息路由、词缀等阶补全 */
'use strict';

try { importScripts('extractor.js'); } catch (e) { /* 提取器不可用时仅跳过等阶合并 */ }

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
  var addedIds = [];
  var sales = Array.isArray(msg.sales) ? msg.sales : [];
  for (var j = 0; j < sales.length; j++) {
    var s = sales[j];
    if (s && s.id && !map.has(s.id)) {
      s.season = curSeason;
      map.set(s.id, s);
      added++;
      addedIds.push(s.id);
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
  return { ok: true, added: added, migrated: migrated, total: map.size, addedIds: addedIds };
}

/* ---------- 词缀等阶（T 级）补全：按物品 ID 请求交易站 fetch 详情 ---------- */

function originCandidates(s) {
  var page = (s && typeof s.page === 'string') ? s.page : '';
  var m = /^https?:\/\/([^\/]+)/i.exec(page);
  var host = m ? m[1].toLowerCase() : '';
  var list = [];
  var allowed = host === 'poe.game.qq.com' || /(^|\.)pathofexile\.com$/.test(host) || /(^|\.)pathofexile2\.com$/.test(host);
  if (allowed) list.push('https://' + host);
  if (host !== 'poe.game.qq.com' && list.indexOf('https://www.pathofexile.com') === -1) list.push('https://www.pathofexile.com');
  if (!list.length) list.push('https://www.pathofexile.com');
  return list;
}

/* rawItem 的 explicitMods 等是否已经带 tier（P1 / S4…） */
function hasTierInfo(raw) {
  if (!raw || typeof raw !== 'object') return false;
  var keys = Object.keys(raw);
  for (var i = 0; i < keys.length; i++) {
    if (!/Mods$/.test(keys[i]) || !Array.isArray(raw[keys[i]])) continue;
    var arr = raw[keys[i]];
    for (var j = 0; j < arr.length; j++) {
      var x = arr[j];
      if (x && typeof x === 'object' && Array.isArray(x.mods)) {
        for (var q = 0; q < x.mods.length; q++) {
          if (x.mods[q] && x.mods[q].tier != null) return true;
        }
      }
    }
  }
  return false;
}

function needsTierInfo(s) {
  if (!s || !s.rawItem || typeof s.rawItem !== 'object') return false;
  if (typeof s.rawItem.id !== 'string' || !s.rawItem.id) return false;
  if (s.tierTriedAt) return false;      // 已尝试过（成功或接口没给词缀），不重复请求
  if (hasTierInfo(s.rawItem)) return false;
  var keys = ['explicitMods', 'desecratedMods', 'fracturedMods', 'enchantMods'];
  for (var i = 0; i < keys.length; i++) {
    var arr = s.rawItem[keys[i]];
    if (!Array.isArray(arr)) continue;
    for (var j = 0; j < arr.length; j++) {
      if (arr[j] && typeof arr[j] === 'object' && (arr[j].description || arr[j].text || arr[j].mod)) return true;
    }
  }
  return false;
}

async function fetchTradeDetails(origin, ids) {
  var url = origin + '/api/trade2/fetch/' + ids.map(encodeURIComponent).join(',');
  var res = await fetch(url, { headers: { 'Accept': 'application/json' }, cache: 'no-store', credentials: 'include' });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  var json = await res.json();
  if (!json || !Array.isArray(json.result)) throw new Error('bad response');
  return json.result;
}

async function doEnrichTiers(msg) {
  var wanted = (msg && Array.isArray(msg.ids)) ? msg.ids.map(String) : [];
  var data = await chrome.storage.local.get([KEY_SALES]);
  var sales = Array.isArray(data[KEY_SALES]) ? data[KEY_SALES] : [];
  var targets = sales.filter(function (s) {
    if (!s || (wanted.length && wanted.indexOf(s.id) === -1)) return false;
    return needsTierInfo(s);
  });
  if (!targets.length) return { ok: true, updated: 0, checked: 0, matched: 0 };

  var details = {};   // itemId -> 详情 item
  var attempted = {}; // saleId -> 1（请求成功返回，无论接口是否给出 tier）
  var groups = {};
  targets.forEach(function (s) {
    var origin = originCandidates(s)[0];
    (groups[origin] = groups[origin] || []).push(s);
  });
  var origins = Object.keys(groups);
  var lastErr = '';
  for (var gi = 0; gi < origins.length; gi++) {
    var origin = origins[gi];
    var list = groups[origin];
    for (var i = 0; i < list.length; i += 8) {
      var batch = list.slice(i, i + 8);
      var ids = batch.map(function (s) { return s.rawItem.id; });
      var got = null;
      var cands = [origin];
      if (origin !== 'https://www.pathofexile.com' && origin !== 'https://poe.game.qq.com') cands.push('https://www.pathofexile.com');
      for (var ci = 0; ci < cands.length && !got; ci++) {
        try { got = await fetchTradeDetails(cands[ci], ids); }
        catch (e) { lastErr = String(e && e.message || e); }
      }
      if (!got) continue; // 整批请求失败：不标记已尝试，下次打开详情还可重试
      got.forEach(function (r) {
        if (!r || !r.item) return;
        var key = String(r.id || r.item.id || '');
        if (key) details[key] = r.item;
      });
      batch.forEach(function (s) { attempted[s.id] = 1; });
    }
  }

  var patch = {};
  var EX = (typeof LedgerExtract !== 'undefined') ? LedgerExtract : null;
  targets.forEach(function (s) {
    if (!attempted[s.id]) return;
    var it = details[s.rawItem.id];
    var raw = JSON.parse(JSON.stringify(s.rawItem));
    var n = 0;
    if (it && EX && EX.mergeModTiers) n = EX.mergeModTiers(raw, it);
    patch[s.id] = { rawItem: raw, tierTriedAt: Date.now(), tierOk: n > 0 };
  });
  var checked = Object.keys(patch).length;
  if (!checked) return { ok: false, error: lastErr || 'network error', updated: 0, checked: 0 };

  var matched = 0;
  Object.keys(patch).forEach(function (k) { if (patch[k].tierOk) matched++; });

  /* 合并回最新存储，避免覆盖请求期间新抓到的记录 */
  var fresh = await chrome.storage.local.get([KEY_SALES]);
  var cur = Array.isArray(fresh[KEY_SALES]) ? fresh[KEY_SALES] : [];
  var updated = 0;
  cur.forEach(function (s) {
    var p = s && patch[s.id];
    if (!p) return;
    s.rawItem = p.rawItem;
    s.tierTriedAt = p.tierTriedAt;
    s.tierOk = p.tierOk;
    updated++;
  });
  if (updated) await chrome.storage.local.set({ sales: cur });
  return { ok: true, updated: updated, checked: checked, matched: matched, error: lastErr || undefined };
}

var enrichChain = Promise.resolve();

chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
  if (!msg || typeof msg !== 'object') return;

  if (msg.type === 'ingest') {
    ingestChain = ingestChain.then(function () {
      return doIngest(msg);
    }).then(function (resp) {
      sendResponse(resp);
      /* 新入账的记录后台补全 T 级（不阻塞入库提示） */
      if (resp && resp.ok && resp.addedIds && resp.addedIds.length) {
        var ids = resp.addedIds.slice(0, 80);
        enrichChain = enrichChain.then(function () {
          return doEnrichTiers({ ids: ids });
        }).catch(function () { /* ignore */ });
      }
    }, function (e) {
      sendResponse({ ok: false, error: String(e && e.message || e) });
    });
    return true;
  }

  if (msg.type === 'enrichTiers') {
    enrichChain = enrichChain.then(function () {
      return doEnrichTiers(msg);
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
