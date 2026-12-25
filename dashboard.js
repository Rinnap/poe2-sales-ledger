/* PoE2 / PoE1 售出账本 — 账本页面逻辑 */
(function () {
  'use strict';

  var EX = globalThis.LedgerExtract;
  var I18N = globalThis.LedgerI18n;
  var store = chrome.storage.local;

  /* 让弹窗（alert / confirm / prompt）也跟随中英文界面 */
  if (I18N) {
    var _alert = window.alert, _confirm = window.confirm, _prompt = window.prompt;
    window.alert = function (m) { return _alert.call(window, I18N.text(String(m == null ? '' : m))); };
    window.confirm = function (m) { return _confirm.call(window, I18N.text(String(m == null ? '' : m))); };
    window.prompt = function (m, d) { return _prompt.call(window, I18N.text(String(m == null ? '' : m)), d); };
  }

  var state = {
    sales: [],
    settings: { rates: { divine: 170, chaos: 8, exalted: 1 }, ratesByGame: {}, ratesGame: 'poe2', autoRate: true, rateMeta: null, server: 'auto', game: 'auto', currentSeason: '1.0', lang: 'zh' },
    diag: []
  };
  var filters = { q: '', cat: '', cur: '', range: 'all', sort: 'time_desc', fmod: '', view: 'list', modCat: '', mq: '', season: '' };
  var currentDetailId = null;
  var tierReqId = null;
  var tierPrefetchStarted = false;
  var seasonTagVisible = false;
  var filtersInitialized = false;
  var deletedIds = {};

  /* 判定当前联赛：取最新一条自动记录的 rawItem.league（没有则用汇率来源的 league），并记录当前联赛最早成交时间 */
  function leagueContext(sales, st) {
    var latestLeague = '', latestTime = -1;
    var list = Array.isArray(sales) ? sales : [];
    list.forEach(function (s) {
      if (!s || s.source === 'manual') return;
      var lg = s.rawItem && typeof s.rawItem.league === 'string' ? s.rawItem.league.trim() : '';
      if (!lg) return;
      var t = Number(s.time) || 0;
      if (t > latestTime) { latestTime = t; latestLeague = lg; }
    });
    var curLeague = latestLeague || (st && st.rateMeta && typeof st.rateMeta.league === 'string' ? st.rateMeta.league.trim() : '');
    var start = Infinity;
    if (curLeague) {
      list.forEach(function (s) {
        if (!s || s.source === 'manual') return;
        var lg = s.rawItem && typeof s.rawItem.league === 'string' ? s.rawItem.league.trim() : '';
        if (lg === curLeague) {
          var t = Number(s.time) || 0;
          if (t < start) start = t;
        }
      });
    }
    return { league: curLeague, start: start };
  }

  /* 赛季修正（只改自动抓取的记录，手动指定的赛季不动）：
   * - 空赛季：旧联赛记录归入该联赛赛季，当前联赛记录归入当前赛季；
   * - 赛季写成“当前联赛名”（如 Conquerors of Wraeclast）→ 当前赛季（1.0）；
   * - 被 v1.10.1 误并入当前赛季的更早联赛记录（league 不同且成交时间早于当前联赛最早记录，如 Early Access）→ 还原为该联赛赛季。
   */
  function fixSeasonRecord(s, curSeason, ctx) {
    if (!s) return false;
    var changed = false;
    var old = typeof s.season === 'string' ? s.season.trim() : '';
    var league = s.rawItem && typeof s.rawItem.league === 'string' ? s.rawItem.league.trim() : '';
    var curLeague = ctx && ctx.league ? ctx.league : '';
    var curStart = ctx && ctx.start != null ? ctx.start : Infinity;
    var auto = s.source !== 'manual';
    if (!old) {
      s.season = (auto && league && curLeague && league !== curLeague) ? league : curSeason;
      return true;
    }
    if (old !== s.season) { s.season = old; changed = true; }
    if (!auto || !league || !curLeague || s.seasonManual) return changed;
    if (league === curLeague && old === league && old !== curSeason) {
      s.season = curSeason;
      changed = true;
    } else if (league !== curLeague && old === curSeason && (Number(s.time) || 0) < curStart) {
      s.season = league;
      changed = true;
    }
    return changed;
  }

  function $(id) { return document.getElementById(id); }

  function hasCJK(s) { return /[\u3400-\u9fff]/.test(String(s == null ? '' : s)); }

  /* ---------- 装备词条 / 物品数据的中英文显示 ---------- */
  function isEnLang() { return !!(I18N && I18N.lang === 'en'); }

  /* 词条文本：中文界面用 modZh 译文；英文界面用英文原文（中文原文尽量还原为英文） */
  function modTextLocal(a) {
    if (!a) return '';
    if (!isEnLang()) return a.zh || a.text || '';
    var t = String(a.text || '').trim();
    if (hasCJK(t) && EX.modEn) t = EX.modEn(t);
    return t || a.zh || '';
  }
  function modLineLocal(line) {
    var t = String(line == null ? '' : line).trim();
    if (!isEnLang()) return EX.modZh ? EX.modZh(t) : t;
    return (hasCJK(t) && EX.modEn) ? EX.modEn(t) : t;
  }
  function modTitleLocal(a) {
    var t = String(a && a.text != null ? a.text : '').trim();
    if (!isEnLang()) return t;
    return (hasCJK(t) && EX.modEn) ? EX.modEn(t) : t;
  }
  function allModsLocalText(s) {
    if (isEnLang()) return allModsText(s).map(modLineLocal);
    return allModsZhText(s);
  }
  function tagLocal(t) {
    var s = String(t == null ? '' : t);
    if (isEnLang()) return (hasCJK(s) && EX.modEn) ? EX.modEn(s) : s;
    return EX.tagZh ? EX.tagZh(s) : s;
  }

  var EN_PROP_LABEL = {
    '护甲': 'Armour', '闪避值': 'Evasion Rating', '闪避': 'Evasion', '能量护盾': 'Energy Shield',
    '符文结界': 'Ward', '结界': 'Ward', '格挡率': 'Block chance', '格挡': 'Block chance',
    '物理伤害': 'Physical Damage', '元素伤害': 'Elemental Damage', '火焰伤害': 'Fire Damage',
    '冰霜伤害': 'Cold Damage', '闪电伤害': 'Lightning Damage', '混沌伤害': 'Chaos Damage',
    '暴击率': 'Critical Hit Chance', '暴击几率': 'Critical Hit Chance', '命中值': 'Accuracy Rating',
    '每秒攻击次数': 'Attacks per Second', '装填时间': 'Reload Time', '武器距离': 'Weapon Range',
    '品质': 'Quality', '精魂': 'Spirit', '堆叠数量': 'Stack Size', '物品稀有度': 'Item Rarity',
    '物品数量': 'Item Quantity', '区域等级': 'Area Level', '限用次数': 'Limited to',
    '试炼次数': 'Number of Trials', '等级': 'Level', '需求等级': 'Requires Level',
    '需求': 'Requires', '要求': 'Requires', '插槽': 'Sockets', '范围': 'Range',
    '消耗': 'Cost', '施法时间': 'Cast Time', '冷却时间': 'Cooldown Time', '暴击': 'Critical'
  };
  function propLabelEn(label) {
    var k = String(label == null ? '' : label).trim();
    if (!hasCJK(k)) return k;
    return EN_PROP_LABEL[k] || (EX.modEn ? EX.modEn(k) : k);
  }
  /* 基础属性行（"Key: Value"）：英文界面把中文属性名换成英文，数值原样保留 */
  function propLineLocal(p) {
    var s = String(p == null ? '' : p);
    if (!isEnLang() || !hasCJK(s)) return s;
    var i = s.indexOf(':');
    if (i > 0) {
      var k = s.slice(0, i).trim(), v = s.slice(i + 1).trim();
      var v2 = (hasCJK(v) && EX.modEn) ? EX.modEn(v) : v;
      return propLabelEn(k) + ': ' + v2;
    }
    return EX.modEn ? EX.modEn(s) : s;
  }

  /* 当前交易站区服：'cn' 国服（腾讯 poe.game.qq.com）/ 'intl' 国际服 */
  function effServer() {
    if (state.settings.server === 'cn' || state.settings.server === 'intl') return state.settings.server;
    for (var i = 0; i < state.sales.length; i++) {
      var pg = String((state.sales[i] && state.sales[i].page) || '');
      if (/poe\.game\.qq\.com/i.test(pg)) return 'cn';
      if (/pathofexile2?\.com/i.test(pg)) return 'intl';
    }
    return 'intl';
  }

  /* 当前游戏版本：'poe1' / 'poe2'（按设置或已抓取记录的来源页面判断，默认 PoE2） */
  function inferGameFromSales(sales) {
    var arr = sales || state.sales || [];
    for (var i = 0; i < arr.length; i++) {
      var s = arr[i] || {};
      var pg = String(s.page || '');
      if (/poe\.game\.qq\.com\/trade2|\/trade2\/|pathofexile2\.com\/trade/i.test(pg)) return 'poe2';
      if (/poe\.game\.qq\.com\/trade\/|pathofexile\.com\/trade\//i.test(pg)) return 'poe1';
      if (s.game === 'poe1' || s.game === 'poe2') return s.game;
    }
    return 'poe2';
  }
  function effGame() {
    if (state.settings.game === 'poe1' || state.settings.game === 'poe2') return state.settings.game;
    return inferGameFromSales();
  }
  function defaultRates(game) {
    return game === 'poe1'
      ? { divine: 230, exalted: 1.3, chaos: 1 }
      : { divine: 170, chaos: 8, exalted: 1 };
  }
  function normalizeRates(game, r) {
    var out = Object.assign({}, defaultRates(game), r && typeof r === 'object' ? r : {});
    out.divine = Number(out.divine) > 0 ? Number(out.divine) : defaultRates(game).divine;
    if (game === 'poe1') {
      out.exalted = Number(out.exalted) > 0 ? Number(out.exalted) : defaultRates(game).exalted;
      out.chaos = 1;
    } else {
      out.chaos = Number(out.chaos) > 0 ? Number(out.chaos) : defaultRates(game).chaos;
      out.exalted = 1;
    }
    return out;
  }
  function gameRates(game) {
    var rb = state.settings.ratesByGame || {};
    if (rb[game]) return normalizeRates(game, rb[game]);
    if (state.settings.ratesGame === game && state.settings.rates) return normalizeRates(game, state.settings.rates);
    return normalizeRates(game, null);
  }
  /* 折合统计的基准货币：PoE2 用崇高石，PoE1 用混沌石 */
  function baseLabel() { return effGame() === 'poe1' ? '混沌石' : '崇高石'; }

  function historyUrl() {
    var cn = effServer() === 'cn';
    if (effGame() === 'poe1') return cn ? 'https://poe.game.qq.com/trade/history' : 'https://www.pathofexile.com/trade/history';
    return cn ? 'https://poe.game.qq.com/trade2/history' : 'https://www.pathofexile.com/trade2/history';
  }
  function applyServerUI() {
    var cn = effServer() === 'cn';
    var g = effGame();
    var a = $('openHistory');
    if (a) {
      a.href = historyUrl();
      a.title = cn
        ? '在腾讯国服交易站打开 History 页面并登录，扩展会自动抓取卖单'
        : (g === 'poe1'
          ? '在 PoE1 国际服交易站打开 History 页面（pathofexile.com/trade/history）并登录，扩展会自动抓取卖单'
          : '在交易站打开 History 页面并登录，扩展会自动抓取卖单；若站点已迁到 pathofexile2.com，请手动打开 pathofexile2.com/trade/history');
    }
    var el = $('emptyHistoryLink');
    if (el) el.href = historyUrl();
    var addHint = $('addText');
    if (addHint) {
      addHint.placeholder = cn
        ? (g === 'poe1' ? '物品类别: 法杖\n稀有度: 稀有\n物品等级: 86\n...' : '物品类别: 长杖\n稀有度: 稀有\n...')
        : (g === 'poe1' ? 'Item Class: Staves\nRarity: Rare\nItem Level: 86\n...' : 'Item Class: Rings\nRarity: Rare\n...');
    }
    var h1 = document.querySelector('.brand h1');
    var titleTxt = I18N ? I18N.text(g === 'poe1' ? 'PoE1 售出账本' : 'PoE2 售出账本') : (g === 'poe1' ? 'PoE1 售出账本' : 'PoE2 售出账本');
    if (h1) h1.textContent = titleTxt;
    document.title = titleTxt;
  }

  function updateLangUI() {
    var lang = state.settings && state.settings.lang === 'en' ? 'en' : 'zh';
    var btn = $('btnLang');
    if (btn) {
      btn.textContent = lang === 'en' ? '中文' : 'English';
      btn.setAttribute('data-no-i18n', '1');
    }
    var sel = $('langSel');
    if (sel) sel.value = lang;
    var ver = $('aboutVer');
    if (ver && chrome.runtime && chrome.runtime.getManifest) {
      try { ver.textContent = 'v' + chrome.runtime.getManifest().version; } catch (e) { /* ignore */ }
    }
  }

  async function changeLang(next, persist) {
    next = next === 'en' ? 'en' : 'zh';
    state.settings.lang = next;
    if (I18N) I18N.setLang(next);
    updateLangUI();
    if (persist) await saveSettings();
    renderAll();
  }

  var toastTimer = null;
  function showToast(msg) {
    var el = $('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.remove('hidden');
    if (I18N && I18N.lang === 'en') { setTimeout(function () { I18N.apply(); }, 0); }
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.add('hidden'); }, 4200);
  }

  /* 一键更新数据：重新载入本地账本 + 刷新汇率（国际服）+ 打开官方 History 页面触发抓取 */
  async function updateDataNow() {
    var btn = $('btnUpdate');
    if (btn) btn.disabled = true;
    try {
      await load();
      if (effServer() !== 'cn' && state.settings.autoRate) {
        try { await refreshRates(true); } catch (e1) { /* ignore rate failure */ }
      }
      var url = historyUrl();
      var opened = false;
      try {
        if (chrome.tabs && chrome.tabs.create) {
          chrome.tabs.create({ url: url, active: true }, function () { void chrome.runtime.lastError; });
          opened = true;
        }
      } catch (e2) { opened = false; }
      if (!opened) window.open(url, '_blank', 'noopener');
      var msg = effServer() === 'cn'
        ? '已打开腾讯国服 History 页面，登录状态下会自动抓取最新卖单…'
        : '已打开官方 History 页面，扩展会自动抓取最新卖单并更新账本…';
      if (I18N) msg = I18N.text(msg);
      showToast(msg);
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function fmtTime(ms) {
    var d = new Date(ms);
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }
  function toLocalInput(ms) {
    var d = new Date(ms || Date.now());
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + 'T' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }
  function dayStart(ms) {
    var d = new Date(ms);
    return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  }
  function fmtEx(n) {
    if (n == null || !isFinite(n)) return '—';
    var r = Math.round(n * 10) / 10;
    if (Math.abs(r) >= 1000) r = Math.round(r);
    return r.toLocaleString('en-US', { maximumFractionDigits: 1 });
  }
  function fmtAmt(n) {
    if (n == null || !isFinite(n)) return '0';
    return (Math.round(n * 100) / 100).toLocaleString('en-US', { maximumFractionDigits: 2 });
  }
  function divRate() {
    var d = Number(state.settings.rates && state.settings.rates.divine);
    return isFinite(d) && d > 0 ? d : 170;
  }
  function fmtDivFromEx(ex) {
    if (ex == null || !isFinite(ex)) return '—';
    var d = ex / divRate();
    if (d > 0 && d < 1) return String(Math.round(d * 1000) / 1000);
    if (d >= 1000) return Math.round(d).toLocaleString('en-US');
    return (Math.round(d * 100) / 100).toLocaleString('en-US', { maximumFractionDigits: 2 });
  }
  function fmtRate(n) {
    if (n == null || !isFinite(n)) return '—';
    return String(Math.round(n * 100) / 100);
  }

  /* ---------- 成交价通货图标（官方游戏内图标，本地文件 icons/currency/*.webp） ---------- */
  var CURR_ICON_FILE = {
    divine: 'divine', chaos: 'chaos', exalted: 'exalted', mirror: 'mirror',
    alch: 'alch', alchemy: 'alch', vaal: 'vaal', regal: 'regal',
    aug: 'aug', augmentation: 'aug', transmute: 'transmute', transmutation: 'transmute',
    annul: 'annul', annulment: 'annul', chance: 'chance',
    fracturing: 'fracturing', fracture: 'fracturing', hinekoraslock: 'hinekoraslock',
    gcp: 'gcp', whetstone: 'whetstone', scrap: 'scrap', bauble: 'bauble', wisdom: 'wisdom',
    artificers: 'artificers',
    'lesser-jewellers-orb': 'lesser-jewellers-orb',
    'greater-jewellers-orb': 'greater-jewellers-orb',
    'perfect-jewellers-orb': 'perfect-jewellers-orb',
    'greater-chaos-orb': 'chaos', 'perfect-chaos-orb': 'chaos',
    'greater-exalted-orb': 'exalted', 'perfect-exalted-orb': 'exalted',
    'greater-regal-orb': 'regal', 'perfect-regal-orb': 'regal',
    'greater-orb-of-transmutation': 'transmute', 'perfect-orb-of-transmutation': 'transmute',
    'greater-orb-of-augmentation': 'aug', 'perfect-orb-of-augmentation': 'aug'
  };
  function currIconHtml(cur) {
    var k = EX.normCurrency(cur || '');
    if (k === 'ex') k = 'exalted';
    if (k === 'div') k = 'divine';
    if (k === 'exalt') k = 'exalted';
    if (k === 'c') k = 'chaos';
    var f = CURR_ICON_FILE[k];
    if (!f) return '';
    return '<img class="cur-ico" src="icons/currency/' + f + '.webp" alt="" title="' + esc(EX.currencyZh(cur)) + '">';
  }
  function rateStamp(ms) {
    if (!ms) return '';
    var d = new Date(ms);
    return pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }
  function rateInfoText() {
    var m = state.settings.rateMeta;
    var g = effGame();
    var metaOk = m && m.updatedAt && ((m.game || 'poe2') === g);
    if (effServer() === 'cn') return '国服汇率（手动设置）· 1 神圣石 = ' + fmtRate(divRate()) + ' ' + baseLabel();
    if (!metaOk) return '汇率未自动更新 · 1 神圣石 = ' + fmtRate(divRate()) + ' ' + baseLabel();
    return '1 神圣石 ≈ ' + fmtRate(divRate()) + ' ' + baseLabel() + (m.league ? ' · ' + m.league : '') + ' · ' + rateStamp(m.updatedAt) + ' 更新';
  }
  var detailCatCache = {};
  function detailCatOf(s) {
    if (!s) return '其他';
    if (s.catOverride) return String(s.catOverride);
    if (detailCatCache[s.id] != null) return detailCatCache[s.id];
    var d = '';
    try { d = EX.detailCategory ? EX.detailCategory(s) : ''; } catch (e) { d = ''; }
    d = d || s.category || '其他';
    if (s.id) detailCatCache[s.id] = d;
    return d;
  }
  function allDetailCats(list) {
    var set = {};
    (list || state.sales).forEach(function (s) { set[detailCatOf(s)] = 1; });
    var arr = Object.keys(set);
    arr.sort(function (a, b) { return a.localeCompare(b, 'zh-Hans-CN'); });
    return arr;
  }
  function effCat(s) { return detailCatOf(s); }
  function exOf(s) { return EX.priceToEx(s.price, state.settings.rates); }

  /* ---------- 赛季 ---------- */

  var DEFAULT_SEASON = '1.0';
  function seasonOf(s) {
    var v = s && s.season != null ? String(s.season).trim() : '';
    return v || state.settings.currentSeason || DEFAULT_SEASON;
  }
  function seasonLabel(name) {
    var n = String(name == null ? '' : name).trim() || DEFAULT_SEASON;
    return /赛季|season|league/i.test(n) ? n : n + ' 赛季';
  }
  function seasonKey(name) {
    var m = String(name || '').match(/\d+(?:\.\d+)*/);
    return m ? m[0].split('.').map(function (x) { return parseInt(x, 10) || 0; }) : null;
  }
  /* 新赛季靠前：按版本号数字比较（1.10 > 1.2 > 1.0），没有数字的按名称倒序 */
  function seasonCmp(a, b) {
    var ka = seasonKey(a), kb = seasonKey(b);
    if (ka && kb) {
      for (var i = 0; i < Math.max(ka.length, kb.length); i++) {
        var x = ka[i] || 0, y = kb[i] || 0;
        if (x !== y) return y - x;
      }
    } else if (ka) return -1;
    else if (kb) return 1;
    return String(b).localeCompare(String(a), 'zh-Hans-CN');
  }
  function allSeasons() {
    var set = {};
    state.sales.forEach(function (s) { if (s) set[seasonOf(s)] = 1; });
    if (state.settings.currentSeason) set[state.settings.currentSeason] = 1;
    return Object.keys(set).sort(seasonCmp);
  }
  function scopedSales() {
    if (!filters.season) return state.sales;
    return state.sales.filter(function (s) { return seasonOf(s) === filters.season; });
  }
  function nextSeasonName(cur) {
    var s = String(cur == null ? '' : cur).trim();
    var m = s.match(/^(.*?)(\d+)(?:\.(\d+))?(.*)$/);
    if (!m) return s ? s + '.1' : DEFAULT_SEASON;
    var minor = m[3] != null ? String(parseInt(m[3], 10) + 1) : '1';
    return m[1] + m[2] + '.' + minor + m[4];
  }
  function rarityClass(r) {
    if (r === '普通') return 'rar-normal';
    if (r === '魔法') return 'rar-magic';
    if (r === '稀有') return 'rar-rare';
    if (r === '传奇') return 'rar-unique';
    return '';
  }
  function allModsText(s) {
    var out = [];
    var mods = EX.recordMods ? EX.recordMods(s) : (s.mods || {});
    Object.keys(mods).forEach(function (k) { if (Array.isArray(mods[k])) out = out.concat(mods[k]); });
    return out;
  }
  function modLineZh(line) {
    return (EX.modZh ? EX.modZh(line) : line);
  }
  function allModsZhText(s) {
    return allModsText(s).map(modLineZh);
  }

  /* ---------- 词条解析缓存与小组件 ---------- */

  var affCache = {};
  var expandedCats = {};

  function affOf(s) {
    var empty = { affixes: [], counts: {}, cats: [] };
    if (!s || !s.id) return empty;
    var cached = affCache[s.id];
    if (cached) return cached;
    var affixes = EX.parseAffixes(s);
    var counts = {};
    affixes.forEach(function (a) {
      (a.cats || []).forEach(function (k) { counts[k] = (counts[k] || 0) + 1; });
    });
    var cats = Object.keys(counts).map(function (k) {
      var m = EX.modCat(k);
      return { key: k, label: m.label, color: m.color, count: counts[k] };
    }).sort(function (a, b) {
      if (b.count !== a.count) return b.count - a.count;
      if (a.key === 'other') return 1;
      if (b.key === 'other') return -1;
      return 0;
    });
    var res = { affixes: affixes, counts: counts, cats: cats };
    affCache[s.id] = res;
    return res;
  }

  function mcatStyle(color) {
    return 'color:' + color + ';border-color:' + color + '66;background:' + color + '1f';
  }

  function catLabelLocal(key) {
    var m = (key && typeof key === 'object') ? key : EX.modCat(key);
    var lbl = m.label || '';
    if (isEnLang() && I18N && I18N.text) lbl = I18N.text(lbl);
    return lbl;
  }

  function tierList(arr) {
    var seen = {}, out = [];
    (arr || []).forEach(function (v) {
      if (v == null || v === '' || !isFinite(Number(v))) return;
      var n = Math.round(Number(v));
      if (!seen[n]) { seen[n] = 1; out.push(n); }
    });
    out.sort(function (a, b) { return a - b; });
    return out;
  }

  /* 首页列表「物品」下的详细词条分类标签：每类标注对应词缀的 T 级（多条以 · 分隔），悬停看该类的具体词缀 */
  function rowModCatsHtml(af) {
    if (!af || !af.cats || !af.cats.length) return '';
    var byCat = {};
    af.affixes.forEach(function (a) {
      if (a.tier == null) return;
      (a.cats || []).forEach(function (k) { (byCat[k] = byCat[k] || []).push(a.tier); });
    });
    function catTitle(k, label) {
      var list = af.affixes.filter(function (a) { return (a.cats || []).indexOf(k) !== -1; });
      if (!list.length) return label;
      var parts = list.map(function (a) {
        return (a.tier != null ? 'T' + a.tier + ' ' : '') + modTextLocal(a);
      });
      return label + '：' + parts.join(' ｜ ');
    }
    var showCats = af.cats.slice(0, 3);
    var restCats = af.cats.length - showCats.length;
    var html = showCats.map(function (c) {
      var m = EX.modCat(c.key);
      var label = catLabelLocal(m);
      var ts = tierList(byCat[c.key]);
      var tierHtml = ts.length ? '<span class="mtier">' + ts.map(function (n) { return 'T' + n; }).join('·') + '</span>' : '';
      return '<span class="mcat sm" data-no-i18n title="' + esc(catTitle(c.key, label)) + '" style="' + mcatStyle(m.color) + '">' +
        esc(label) + tierHtml + '</span>';
    }).join('');
    if (restCats > 0) {
      var restTitle = af.cats.slice(3).map(function (c) {
        var ts = tierList(byCat[c.key]);
        return catLabelLocal(c.key) + (ts.length ? ' ' + ts.map(function (n) { return 'T' + n; }).join('·') : '');
      }).join(' ｜ ');
      html += '<span class="mcat-more" data-no-i18n title="' + esc(restTitle) + '">+' + restCats + '</span>';
    }
    return '<div class="row-mcats">' + html + '</div>';
  }

  /* 把分类筛选统一收口：更新 #fcat 表头下拉、环形图选中态与列表 */
  function setCatFilter(val, toggle) {
    val = val || '';
    if (toggle && filters.cat === val) val = '';
    filters.cat = val;
    var fc = $('fcat');
    if (fc) {
      fc.value = val;
      if (fc.value !== val) { fc.value = ''; filters.cat = ''; }
      fc.classList.toggle('active', !!filters.cat);
    }
    var fclr = $('fcatClear');
    if (fclr) fclr.classList.toggle('hidden', !filters.cat);
    renderCatBars();
    renderTable();
  }

  function mcatChip(key, extra) {
    var m = EX.modCat(key);
    return '<span class="mcat' + (extra ? ' ' + extra : '') + '" style="' + mcatStyle(m.color) + '">' + esc(m.label) + '</span>';
  }

  function hlNums(text) {
    var s = String(text == null ? '' : text);
    var re = /[+-]?\d+(?:\.\d+)?%?/g;
    var out = '', last = 0, m;
    while ((m = re.exec(s))) {
      out += esc(s.slice(last, m.index)) + '<b class="mnum">' + esc(m[0]) + '</b>';
      last = m.index + m[0].length;
    }
    return out + esc(s.slice(last));
  }

  /* ================= 加载与保存 ================= */

  async function load() {
    var data = await store.get(['sales', 'settings', 'diag']);
    state.sales = Array.isArray(data.sales) ? data.sales : [];
    var st = (data.settings && typeof data.settings === 'object') ? data.settings : {};
    var gameSetting = (st.game === 'poe1' || st.game === 'poe2') ? st.game : 'auto';
    var g = gameSetting === 'auto' ? inferGameFromSales(state.sales) : gameSetting;
    var rb = (st.ratesByGame && typeof st.ratesByGame === 'object') ? st.ratesByGame : {};
    var rawRates;
    if (rb[g]) rawRates = rb[g];
    else if (!st.ratesGame || st.ratesGame === g) rawRates = st.rates;
    else rawRates = null;
    var rates = normalizeRates(g, rawRates);
    rb[g] = rates;
    var curSeason = (typeof st.currentSeason === 'string' && st.currentSeason.trim()) ? st.currentSeason.trim() : DEFAULT_SEASON;
    state.settings = {
      rates: rates,
      ratesByGame: rb,
      ratesGame: g,
      autoRate: st.autoRate !== false,
      rateMeta: st.rateMeta || null,
      server: (st.server === 'intl' || st.server === 'cn') ? st.server : 'auto',
      game: gameSetting,
      currentSeason: curSeason,
      lang: st.lang === 'en' ? 'en' : 'zh'
    };
    if (I18N) {
      I18N.setLang(state.settings.lang);
    }
    if (typeof updateLangUI === 'function') updateLangUI();
    /* 旧记录缺赛季 / 旧版误用 league 名作赛季：统一修正并回写（先取最新存储，避免覆盖并发抓取的新记录） */
    var seasonBackfill = false;
    var sctx = leagueContext(state.sales, state.settings);
    state.sales.forEach(function (s) {
      if (fixSeasonRecord(s, curSeason, sctx)) seasonBackfill = true;
    });
    /* 旧记录里存的分类（如繁体物品被误判为「其他」）：按原始物品数据重新判定并回写 */
    var catBackfill = false;
    function fixCategoryRecord(s) {
      if (!s || s.catOverride || !s.rawItem || !EX.classifyItem) return false;
      var nc = EX.classifyItem(s.rawItem);
      if (nc && s.category !== nc) { s.category = nc; return true; }
      return false;
    }
    state.sales.forEach(function (s) { if (fixCategoryRecord(s)) catBackfill = true; });
    if (seasonBackfill || catBackfill) {
      try {
        var fresh = await store.get('sales');
        if (Array.isArray(fresh.sales)) {
          var fctx = leagueContext(fresh.sales, state.settings);
          fresh.sales.forEach(function (s) { fixSeasonRecord(s, curSeason, fctx); fixCategoryRecord(s); });
          state.sales = fresh.sales;
        }
        await store.set({ sales: state.sales });
      } catch (e) { /* ignore */ }
    }
    state.diag = Array.isArray(data.diag) ? data.diag : [];
    affCache = {};
    detailCatCache = {};
    /* 首次打开默认展示当前赛季；后续刷新保留用户正在看的赛季（失效时回落到当前赛季） */
    var seasonsNow = allSeasons();
    if (!filtersInitialized) {
      filters.season = curSeason;
      filtersInitialized = true;
    } else if (filters.season && seasonsNow.indexOf(filters.season) === -1) {
      filters.season = curSeason;
    }
    renderAll();
    prefetchTiers();
    maybeAutoRefresh();
  }

  async function saveSales() {
    /* 与存储中的最新记录合并，避免用旧内存快照覆盖后台刚抓进来的新记录 */
    try {
      var data = await store.get('sales');
      var latest = Array.isArray(data.sales) ? data.sales : [];
      var map = {};
      var i;
      for (i = 0; i < state.sales.length; i++) {
        var lr = state.sales[i];
        if (lr && lr.id && !deletedIds[lr.id]) map[lr.id] = lr;
      }
      for (i = 0; i < latest.length; i++) {
        var r = latest[i];
        if (r && r.id && !deletedIds[r.id] && !map[r.id]) map[r.id] = r;
      }
      state.sales = Object.keys(map).map(function (k) { return map[k]; });
      await store.set({ sales: state.sales });
    } catch (e) {
      await store.set({ sales: state.sales });
    } finally {
      deletedIds = {};
    }
    renderAll();
  }

  async function saveSettings() {
    await store.set({ settings: state.settings });
  }

  /* ================= 实时汇率（poe.ninja PoE2 经济接口） ================= */

  var rateFetching = false;
  var lastRateAttempt = 0;

  function setRateStatus(text, kind) {
    var el = $('rateStatus');
    if (el) {
      el.textContent = text;
      el.className = 'rate-status' + (kind ? ' ' + kind : '');
    }
    if (I18N) I18N.apply();
  }

  function fetchJsonWithTimeout(url, ms) {
    return new Promise(function (resolve, reject) {
      var done = false;
      var timer = setTimeout(function () {
        if (!done) { done = true; reject(new Error('请求超时')); }
      }, ms || 8000);
      fetch(url, { headers: { 'Accept': 'application/json' }, cache: 'no-store' }).then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      }).then(function (j) {
        if (!done) { done = true; clearTimeout(timer); resolve(j); }
      }).catch(function (e) {
        if (!done) { done = true; clearTimeout(timer); reject(e); }
      });
    });
  }

  async function refreshRates(manual) {
    var g = effGame();
    if (effServer() === 'cn') {
      setRateStatus(g === 'poe1'
        ? '腾讯国服的通货比例与 poe.ninja 不同，无法自动获取；请手动填写（1 神圣石 / 1 崇高石 = ? 混沌石）。'
        : '腾讯国服的通货比例与 poe.ninja 不同，无法自动获取；请手动填写（1 神圣石 / 1 混沌石 = ? 崇高石）。', 'err');
      return;
    }
    if (rateFetching) return;
    rateFetching = true;
    lastRateAttempt = Date.now();
    setRateStatus('正在获取当前赛季实时汇率…', 'pending');
    try {
      var apiBase = g === 'poe1' ? 'https://poe.ninja/poe1' : 'https://poe.ninja/poe2';
      var meta = state.settings.rateMeta;
      var metaMatch = meta && meta.updatedAt && ((meta.game || 'poe2') === g);
      var league = '';
      try {
        var idx = await fetchJsonWithTimeout(apiBase + '/api/data/index-state', 7000);
        league = EX.pickNinjaLeague(idx);
      } catch (e1) { /* 忽略，退回备用赛季 */ }
      if (!league) league = (metaMatch && meta.league) || 'Standard';
      var url = apiBase + '/api/economy/exchange/current/overview?league=' + encodeURIComponent(league) + '&type=Currency';
      var data = await fetchJsonWithTimeout(url, 8000);
      var parsed = EX.parseNinjaRates(data);
      if (!parsed) throw new Error('响应中没有可用的兑换比例');
      var nextRates = g === 'poe1'
        ? normalizeRates('poe1', { divine: parsed.divine, exalted: parsed.exalted || 1, chaos: 1 })
        : normalizeRates('poe2', { divine: parsed.divine, chaos: parsed.chaos || 8, exalted: 1 });
      var rb = Object.assign({}, state.settings.ratesByGame || {});
      rb[g] = nextRates;
      state.settings.rates = nextRates;
      state.settings.ratesByGame = rb;
      state.settings.ratesGame = g;
      state.settings.rateMeta = { updatedAt: Date.now(), league: league, source: 'poe.ninja', game: g, divine: nextRates.divine, chaos: nextRates.chaos, exalted: nextRates.exalted };
      await saveSettings();
      renderAll();
      if (typeof syncGameUI === 'function') syncGameUI();
      if (g === 'poe1') {
        setRateStatus('已更新：1 神圣石 ≈ ' + fmtRate(nextRates.divine) + ' 混沌石' + (nextRates.exalted ? '，1 崇高石 ≈ ' + fmtRate(nextRates.exalted) + ' 混沌石' : '') + '（' + league + '）', 'ok');
      } else {
        setRateStatus('已更新：1 神圣石 ≈ ' + fmtRate(nextRates.divine) + ' 崇高石' + (nextRates.chaos ? '，1 混沌石 ≈ ' + fmtRate(nextRates.chaos) + ' 崇高石' : '') + '（' + league + '）', 'ok');
      }
    } catch (e) {
      var hasOld = state.settings.rateMeta && state.settings.rateMeta.updatedAt && ((state.settings.rateMeta.game || 'poe2') === g);
      setRateStatus('更新失败（' + (e && e.message || e) + '），继续使用' + (hasOld ? '上次汇率 ' : '当前汇率 ') + fmtRate(divRate()) + ' ' + baseLabel() + '/神圣石', 'err');
    } finally {
      rateFetching = false;
    }
  }

  function maybeAutoRefresh() {
    if (effServer() === 'cn') return;
    if (!state.settings.autoRate) return;
    if (rateFetching) return;
    if (Date.now() - lastRateAttempt < 60000) return;
    refreshRates(false);
  }

  /* ================= 渲染 ================= */

  function renderAll() {
    applyServerUI();
    var seasons = allSeasons();
    var curSeason = state.settings.currentSeason || DEFAULT_SEASON;
    /* 允许显式选择「全部赛季」（空字符串）；未设置或所选赛季已不存在时回到当前赛季 */
    if (filters.season == null || (filters.season !== '' && seasons.indexOf(filters.season) === -1)) {
      filters.season = seasons.indexOf(curSeason) !== -1 ? curSeason : (seasons[0] || curSeason);
      seasons = allSeasons();
    }
    refreshSeasonList(seasons);
    renderSeasonBar(seasons);
    refreshFilterOptions();
    renderCards();
    renderChart();
    renderCatBars();
    renderTable();
    renderModsView();
    setView(filters.view, true);
    if (I18N) I18N.apply();
  }

  function refreshSeasonList(seasons) {
    var dl = $('seasonList');
    if (!dl) return;
    var list = seasons || allSeasons();
    dl.innerHTML = list.map(function (n) { return '<option value="' + esc(n) + '"></option>'; }).join('');
  }

  function renderSeasonBar(seasons) {
    var bar = $('seasonBar');
    if (!bar) return;
    var list = seasons || allSeasons();
    var stats = {};
    var allEx = 0;
    state.sales.forEach(function (s) {
      var k = seasonOf(s);
      if (!stats[k]) stats[k] = { n: 0, ex: 0 };
      stats[k].n++;
      var ex = exOf(s);
      if (ex != null) { stats[k].ex += ex; allEx += ex; }
    });
    /* 当前赛季排在最前，其余赛季保持从新到旧，最后是「全部赛季」 */
    var curSeason = state.settings.currentSeason || DEFAULT_SEASON;
    var ordered = [];
    if (list.indexOf(curSeason) !== -1) ordered.push(curSeason);
    list.forEach(function (n) { if (n !== curSeason) ordered.push(n); });
    var html = '';
    ordered.forEach(function (name) {
      var st = stats[name] || { n: 0, ex: 0 };
      html += '<button type="button" class="stab' + (filters.season === name ? ' active' : '') + '" data-season="' + esc(name) + '">' +
        '<span class="sname">' + esc(seasonLabel(name)) + (name === curSeason ? ' <em>当前</em>' : '') + '</span>' +
        '<span class="smeta"><b>' + st.n + '</b> 笔 · ' + esc(fmtDivFromEx(st.ex)) + ' 神圣石</span>' +
      '</button>';
    });
    html += '<button type="button" class="stab' + (!filters.season ? ' active' : '') + '" data-season="">' +
      '<span class="sname">全部赛季</span>' +
      '<span class="smeta"><b>' + state.sales.length + '</b> 笔 · ' + esc(fmtDivFromEx(allEx)) + ' 神圣石</span>' +
    '</button>';
    html += '<button type="button" class="stab add" id="btnNewSeason" title="开始新赛季：后续抓取 / 补录的记录会归入新赛季，已有记录保持不变">＋ 新赛季</button>';
    bar.innerHTML = html;
    [].forEach.call(bar.querySelectorAll('.stab[data-season]'), function (b) {
      b.addEventListener('click', function () {
        var v = b.getAttribute('data-season') || '';
        if (filters.season === v) return;
        filters.season = v;
        renderAll();
      });
    });
    var nb = $('btnNewSeason');
    if (nb) nb.addEventListener('click', startNewSeason);
  }

  async function startNewSeason() {
    var cur = state.settings.currentSeason || DEFAULT_SEASON;
    var def = nextSeasonName(cur);
    var raw = window.prompt('开始新赛季\n\n请输入新赛季名称（例如 ' + def + '）。\n保存后，新抓取 / 新补录的记录会自动归入新赛季；已有记录保持原赛季不变。', def);
    if (raw == null) return;
    var name = String(raw).trim();
    if (!name) { alert('赛季名称不能为空。'); return; }
    if (name === cur) { alert('新赛季名称与当前赛季相同（' + cur + '）。'); return; }
    state.settings.currentSeason = name;
    await saveSettings();
    if ($('seasonCurrent')) $('seasonCurrent').value = name;
    filters.season = name;
    renderAll();
  }

  function refreshFilterOptions() {
    var scoped = scopedSales();
    var cats = allDetailCats(scoped);
    if (!cats.length) cats = EX.CATEGORIES.slice();
    var fc = $('fcat');
    var curVal = filters.cat;
    fc.innerHTML = '<option value="">全部分类</option>' + cats.map(function (c) {
      return '<option value="' + esc(c) + '">' + esc(c) + '</option>';
    }).join('');
    fc.value = cats.indexOf(curVal) !== -1 ? curVal : '';
    filters.cat = fc.value;
    fc.classList.toggle('active', !!filters.cat);
    var fclr = $('fcatClear');
    if (fclr) fclr.classList.toggle('hidden', !filters.cat);

    var curs = {};
    scoped.forEach(function (s) {
      if (s.price && s.price.currency) curs[EX.normCurrency(s.price.currency)] = 1;
    });
    var list = Object.keys(curs).sort();
    var fu = $('fcur');
    var curC = filters.cur;
    fu.innerHTML = '<option value="">全部通货</option>' + list.map(function (c) {
      return '<option value="' + esc(c) + '">' + esc(EX.currencyZh(c)) + '</option>';
    }).join('');
    fu.value = list.indexOf(curC) !== -1 ? curC : '';
    filters.cur = fu.value;

    var modCounts = {};
    scoped.forEach(function (s) {
      affOf(s).cats.forEach(function (c) { modCounts[c.key] = (modCounts[c.key] || 0) + 1; });
    });
    var mkeys = Object.keys(modCounts).sort(function (a, b) {
      if (modCounts[b] !== modCounts[a]) return modCounts[b] - modCounts[a];
      return EX.modCat(a).label.localeCompare(EX.modCat(b).label);
    });
    var fm = $('fmod');
    var curM = filters.fmod;
    fm.innerHTML = '<option value="">全部词条分类</option>' + mkeys.map(function (k) {
      return '<option value="' + esc(k) + '">' + esc(EX.modCat(k).label) + '（' + modCounts[k] + '）</option>';
    }).join('');
    fm.value = mkeys.indexOf(curM) !== -1 ? curM : '';
    filters.fmod = fm.value;
  }

  function renderCards() {
    var now = Date.now();
    var todayStart = dayStart(now);
    var weekStart = todayStart - 6 * 86400000;
    var todayCount = 0, totalEx = 0, todayEx = 0, weekEx = 0;
    var byCur = {}, unrated = {};
    var scoped = scopedSales();
    var seasonCount = allSeasons().length;
    var scopeText = filters.season ? seasonLabel(filters.season) : ('全部 ' + seasonCount + ' 个赛季');
    scoped.forEach(function (s) {
      if (s.time >= todayStart) todayCount++;
      if (s.price) {
        var c = EX.normCurrency(s.price.currency);
        byCur[c] = (byCur[c] || 0) + (Number(s.price.amount) || 0);
      }
      var ex = exOf(s);
      if (ex != null) {
        totalEx += ex;
        if (s.time >= todayStart) todayEx += ex;
        if (s.time >= weekStart) weekEx += ex;
      } else if (s.price) {
        var cc = EX.normCurrency(s.price.currency);
        unrated[cc] = (unrated[cc] || 0) + (Number(s.price.amount) || 0);
      }
    });
    var manualCount = scoped.filter(function (s) { return s.source === 'manual'; }).length;

    var curHtml = Object.keys(byCur).sort(function (a, b) { return byCur[b] - byCur[a]; }).slice(0, 6).map(function (c) {
      return '<span>' + esc(EX.currencyZh(c)) + ' <b>' + esc(fmtAmt(byCur[c])) + '</b></span>';
    }).join('');

    var unratedTxt = Object.keys(unrated).length
      ? '未折算：' + Object.keys(unrated).map(function (c) { return fmtAmt(unrated[c]) + ' ' + EX.currencyZh(c); }).join('、')
      : '';

    $('cards').innerHTML = '' +
      '<div class="card">' +
        '<div class="k">成交笔数</div>' +
        '<div class="v">' + scoped.length + '<small>笔</small></div>' +
        '<div class="s">' + esc(scopeText) + ' · 今日 ' + todayCount + ' 笔 · 手动 ' + manualCount + ' 笔</div>' +
      '</div>' +
      '<div class="card gold">' +
        '<div class="k">总收入（折合神圣石）</div>' +
        '<div class="v">' + esc(fmtDivFromEx(totalEx)) + '<small>神圣石</small></div>' +
        '<div class="s">≈ ' + esc(fmtEx(totalEx)) + ' ' + esc(baseLabel()) + ' · ' + esc(rateInfoText()) + '</div>' +
        '<div class="cur-list">' + curHtml + '</div>' +
        (unratedTxt ? '<div class="s">' + esc(unratedTxt) + '</div>' : '') +
      '</div>' +
      '<div class="card purple">' +
        '<div class="k">今日收入</div>' +
        '<div class="v">' + esc(fmtDivFromEx(todayEx)) + '<small>神圣石</small></div>' +
        '<div class="s">今日成交 ' + todayCount + ' 笔 · ≈ ' + esc(fmtEx(todayEx)) + ' ' + esc(baseLabel()) + '</div>' +
      '</div>' +
      '<div class="card">' +
        '<div class="k">近 7 天收入</div>' +
        '<div class="v">' + esc(fmtDivFromEx(weekEx)) + '<small>神圣石</small></div>' +
        '<div class="s">日均 ' + esc(fmtDivFromEx(weekEx / 7)) + ' 神圣石</div>' +
      '</div>';
  }

  function renderChart() {
    var days = 14;
    var dayMs = 86400000;
    var todayStart = dayStart(Date.now());
    var arr = [];
    for (var i = 0; i < days; i++) {
      arr.push({ start: todayStart - (days - 1 - i) * dayMs, ex: 0, count: 0 });
    }
    scopedSales().forEach(function (s) {
      if (!s.time) return;
      var ex = exOf(s);
      if (ex == null) return;
      var ds = dayStart(s.time);
      var idx = Math.round((todayStart - ds) / dayMs);
      if (idx < 0 || idx >= days) return;
      arr[days - 1 - idx].ex += ex;
      arr[days - 1 - idx].count++;
    });
    var max = 0;
    arr.forEach(function (a) { if (a.ex > max) max = a.ex; });
    if (max <= 0) {
      $('chart').innerHTML = '<div class="empty-chart">近 14 天还没有可折算的成交记录。</div>';
      return;
    }
    var W = 560, H = 168, padL = 8, padR = 8, top = 16, base = 132;
    var bw = (W - padL - padR) / days;
    var svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="近14天收入">';
    svg += '<line x1="' + padL + '" y1="' + base + '" x2="' + (W - padR) + '" y2="' + base + '" stroke="#2f2650" stroke-width="1"/>';
    for (var d = 0; d < days; d++) {
      var a = arr[d];
      var h = Math.max(a.ex > 0 ? 3 : 0, (a.ex / max) * (base - top));
      var x = padL + d * bw + 4;
      var w = bw - 8;
      var dt = new Date(a.start);
      var label = pad2(dt.getMonth() + 1) + '-' + pad2(dt.getDate());
      svg += '<rect x="' + x.toFixed(1) + '" y="' + (base - h).toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + h.toFixed(1) + '" rx="2" fill="' + (d === days - 1 ? '#ffc440' : '#9d6ff5') + '" opacity="' + (a.ex > 0 ? '0.95' : '0.25') + '">';
      svg += '<title>' + label + '：' + fmtDivFromEx(a.ex) + ' 神圣石（' + a.count + ' 笔）</title></rect>';
      svg += '<text x="' + (x + w / 2).toFixed(1) + '" y="' + (H - 16) + '" text-anchor="middle" font-size="9" fill="#8f84ab">' + label + '</text>';
    }
    svg += '<text x="' + (W - padR) + '" y="12" text-anchor="end" font-size="10" fill="#a99cc9">峰值 ' + esc(fmtDivFromEx(max)) + ' 神圣石</text>';
    svg += '</svg>';
    $('chart').innerHTML = svg;
  }

  /* ---------- 按类型汇总：环形图（可切换「笔数 / 价值」），点击图例或扇区筛选 ---------- */
  var CAT_TOP_N = 8;
  var CAT_COLORS = ['#a878ff', '#ffc440', '#6fdc9a', '#7bc8ff', '#ff8fb1', '#ffa25c', '#5fd4d0', '#ff7f7f'];
  var CAT_OTHER_KEY = '__other__';
  var CAT_OTHER_COLOR = '#5f5384';
  var catMetric = 'count'; /* 'count' = 按交易笔数；'value' = 按折合神圣石数量 */

  function catVal(map, k, metric) {
    return metric === 'value' ? map[k].ex : map[k].count;
  }

  function renderCatBars() {
    var wrap = $('catBars');
    if (!wrap) return;
    var metric = catMetric === 'value' ? 'value' : 'count';
    var map = {};
    scopedSales().forEach(function (s) {
      var c = effCat(s);
      if (!map[c]) map[c] = { count: 0, ex: 0 };
      map[c].count++;
      var ex = exOf(s);
      if (ex != null) map[c].ex += ex;
    });
    var keys = Object.keys(map);
    keys.sort(function (a, b) {
      var va = catVal(map, a, metric), vb = catVal(map, b, metric);
      if (vb !== va) return vb - va;
      if (map[b].count !== map[a].count) return map[b].count - map[a].count;
      return map[b].ex - map[a].ex;
    });
    var totalCats = keys.length;
    var hint = $('catHint');
    if (hint) hint.textContent = totalCats ? ('共 ' + totalCats + ' 类') : '';
    wrap.onmouseover = wrap.onmouseleave = wrap.onclick = null;
    if (!totalCats) {
      wrap.innerHTML = '<div class="cat-empty">暂无数据</div>';
      return;
    }
    var active = keys.filter(function (k) { return catVal(map, k, metric) > 0; });
    var totalVal = 0;
    active.forEach(function (k) { totalVal += catVal(map, k, metric); });
    if (!(totalVal > 0)) {
      wrap.innerHTML = '<div class="cat-empty">暂无可折算的成交价值</div>';
      return;
    }
    var topKeys = active.slice(0, CAT_TOP_N);
    var restKeys = active.slice(CAT_TOP_N);
    var slices = topKeys.map(function (k, i) {
      return { key: k, val: catVal(map, k, metric), color: CAT_COLORS[i % CAT_COLORS.length], cats: [k], other: false };
    });
    if (restKeys.length) {
      var restVal = 0;
      restKeys.forEach(function (k) { restVal += catVal(map, k, metric); });
      slices.push({ key: CAT_OTHER_KEY, val: restVal, color: CAT_OTHER_COLOR, cats: restKeys, other: true });
    }
    var sliceOn = -1;
    if (filters.cat) {
      slices.forEach(function (sl, i) { if (sl.cats.indexOf(filters.cat) !== -1) sliceOn = i; });
    }

    /* --- 环形图（stroke-dasharray 画弧，支持 100% 单扇区） --- */
    var CX = 90, CY = 90, R = 66, SW = 30, C = 2 * Math.PI * R;
    var gap = slices.length > 1 ? 2.4 : 0;
    var acc = 0, segs = '';
    slices.forEach(function (sl, i) {
      var pct = sl.val / totalVal * 100;
      var dash = sl.val / totalVal * C;
      var seg = slices.length === 1 ? C : Math.max(0.9, dash - gap);
      var pctTxt = Math.round(pct * 10) / 10;
      var title = sl.other ? ('其余 ' + sl.cats.length + ' 类：' + pctTxt + '%') : (sl.key + '：' + pctTxt + '%');
      segs += '<circle class="donut-seg' + (i === sliceOn ? ' on' : '') + (sliceOn !== -1 && i !== sliceOn ? ' dim' : '') + '"' +
        ' data-slice="' + esc(sl.key) + '" data-cat="' + esc(sl.other ? '' : sl.key) + '"' +
        ' cx="' + CX + '" cy="' + CY + '" r="' + R + '" fill="none" stroke="' + sl.color + '" stroke-width="' + SW + '"' +
        ' stroke-dasharray="' + seg.toFixed(2) + ' ' + (C - seg).toFixed(2) + '"' +
        ' stroke-dashoffset="' + (-acc).toFixed(2) + '" transform="rotate(-90 ' + CX + ' ' + CY + ')">' +
        '<title>' + esc(title) + '</title></circle>';
      acc += dash;
    });
    var totalTxt = metric === 'value' ? fmtDivFromEx(totalVal) : String(totalVal);
    var subTxt = metric === 'value' ? '神圣石' : '成交笔数';
    var fs = totalTxt.length <= 4 ? 30 : (totalTxt.length <= 6 ? 24 : 19);
    var center = '<text class="donut-total" x="' + CX + '" y="' + (CY - 1) + '" text-anchor="middle" font-size="' + fs + '">' + esc(totalTxt) + '</text>' +
      '<text class="donut-sub" x="' + CX + '" y="' + (CY + 17) + '" text-anchor="middle">' + esc(subTxt) + '</text>';
    var svg = '<svg class="donut" viewBox="0 0 180 180" role="img" aria-label="按类型汇总">' +
      '<circle cx="' + CX + '" cy="' + CY + '" r="' + R + '" fill="none" stroke="#221a3a" stroke-width="' + SW + '"/>' +
      segs + center + '</svg>';

    /* --- 图例：全部类别（前 8 类为扇区色，其余归入「其余 N 类」），可滚动、可点击筛选 --- */
    function rowHtml(k, color, sliceKey, v, cls, title) {
      var pctTxt = (Math.round(v / totalVal * 1000) / 10) + '%';
      var vTxt = metric === 'value' ? (fmtDivFromEx(v) + ' 神圣石') : (v + ' 笔');
      var tag = cls.indexOf('sup') !== -1 ? 'div' : 'button';
      return '<' + tag + (tag === 'button' ? ' type="button"' : '') +
        ' class="cl-row' + (cls ? ' ' + cls : '') + (k && filters.cat === k ? ' on' : '') + '"' +
        (tag === 'button' ? ' data-cat="' + esc(k) + '"' : '') +
        ' data-slice="' + esc(sliceKey) + '"' +
        (title ? ' title="' + esc(title) + '"' : '') + '>' +
        '<i class="dot" style="background:' + color + '"></i>' +
        '<span class="cl-name">' + esc(k) + '</span>' +
        '<span class="cl-val">' + esc(vTxt) + '</span>' +
        '<span class="cl-pct">' + pctTxt + '</span>' +
        '</' + tag + '>';
    }
    var legendRows = topKeys.map(function (k, i) {
      return rowHtml(k, CAT_COLORS[i % CAT_COLORS.length], k, catVal(map, k, metric), '', '点击筛选');
    });
    if (restKeys.length) {
      legendRows.push(rowHtml('其余 ' + restKeys.length + ' 类', CAT_OTHER_COLOR, CAT_OTHER_KEY, slices[slices.length - 1].val, 'sup', '其余分类合并显示，下方图例可单独点击筛选'));
      restKeys.forEach(function (k) {
        legendRows.push(rowHtml(k, CAT_OTHER_COLOR, CAT_OTHER_KEY, catVal(map, k, metric), 'sub', '点击筛选'));
      });
    }
    keys.forEach(function (k) {
      if (catVal(map, k, metric) > 0) return; /* 零值分类（如价值模式下未折算） */
      legendRows.push(rowHtml(k, '#3c3358', '', 0, 'sub', '点击筛选'));
    });
    wrap.innerHTML = '<div class="donut-wrap">' + svg + '</div>' +
      '<div class="cat-legend" role="list">' + legendRows.join('') + '</div>';

    /* --- 联动：悬停高亮对应扇区 / 图例；点击筛选分类 --- */
    function clearHov() {
      [].forEach.call(wrap.querySelectorAll('.hov'), function (el) { el.classList.remove('hov'); });
    }
    wrap.onmouseover = function (ev) {
      var t = ev.target && ev.target.closest ? ev.target.closest('.cl-row,.donut-seg') : null;
      if (!t) return;
      clearHov();
      var sl = t.getAttribute('data-slice');
      var fromDonut = t.classList.contains('donut-seg');
      [].forEach.call(wrap.querySelectorAll('[data-slice]'), function (el) {
        if (el === t) { el.classList.add('hov'); return; }
        if (sl && el.getAttribute('data-slice') === sl && (fromDonut || el.classList.contains('donut-seg'))) el.classList.add('hov');
      });
    };
    wrap.onmouseleave = clearHov;
    wrap.onclick = function (ev) {
      var t = ev.target && ev.target.closest ? ev.target.closest('.cl-row,.donut-seg') : null;
      if (!t) return;
      var k = t.getAttribute('data-cat');
      if (!k) return;
      setCatFilter(k, true);
    };
  }

  function getFiltered() {
    var q = filters.q.trim().toLowerCase();
    var start = 0;
    if (filters.range === 'today') start = dayStart(Date.now());
    else if (filters.range === '7') start = dayStart(Date.now()) - 6 * 86400000;
    else if (filters.range === '30') start = dayStart(Date.now()) - 29 * 86400000;

    var list = scopedSales().filter(function (s) {
      if (filters.cat && effCat(s) !== filters.cat) return false;
      if (filters.cur && EX.normCurrency(s.price && s.price.currency) !== filters.cur) return false;
      if (start && !(s.time >= start)) return false;
      if (filters.fmod && !affOf(s).counts[filters.fmod]) return false;
      if (q) {
        var hay = [s.name, s.typeLine, s.baseType, s.buyer, s.note, s.rarity, effCat(s), s.season].concat(allModsText(s), allModsZhText(s), isEnLang() ? allModsLocalText(s) : []).join('\n').toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });
    function cmpPrice(a, b, dir) {
      var ea = exOf(a), eb = exOf(b);
      var ha = ea == null || !isFinite(ea), hb = eb == null || !isFinite(eb);
      if (!ha && !hb && ea !== eb) return dir * (ea - eb);
      if (ha && !hb) return 1;
      if (!ha && hb) return -1;
      return (b.time || 0) - (a.time || 0);
    }
    list.sort(function (a, b) {
      if (filters.sort === 'time_asc') return (a.time || 0) - (b.time || 0);
      if (filters.sort === 'price_desc') return cmpPrice(a, b, -1);
      if (filters.sort === 'price_asc') return cmpPrice(a, b, 1);
      if (filters.sort === 'ilvl_desc') return (b.ilvl != null ? b.ilvl : -1) - (a.ilvl != null ? a.ilvl : -1) || (b.time || 0) - (a.time || 0);
      if (filters.sort === 'ilvl_asc') return (a.ilvl != null ? a.ilvl : 999) - (b.ilvl != null ? b.ilvl : 999) || (b.time || 0) - (a.time || 0);
      return (b.time || 0) - (a.time || 0);
    });
    return list;
  }


  /* ---------- 首页列表「核心属性」：按装备类型提炼最有用的数值 ---------- */

  /* 核心属性解析统一先把繁体（台服）与标记文本转成简体，再套用下面的规则 */
  function coreNorm(t) {
    t = String(t == null ? '' : t);
    if (EX.cleanMarkup) t = EX.cleanMarkup(t);
    return EX.zhT2S ? EX.zhT2S(t) : t;
  }

  function coreFmt(n) {
    if (n == null || !isFinite(n)) return '';
    var r = Math.round(n * 10) / 10;
    return (Math.abs(r - Math.round(r)) < 0.05) ? String(Math.round(r)) : r.toFixed(1);
  }

  function corePropMap(s) {
    var map = {};
    var arr = Array.isArray(s.props) ? s.props : [];
    arr.forEach(function (p) {
      p = coreNorm(p).trim();
      var i = p.indexOf(':');
      if (i <= 0) return;
      var k = p.slice(0, i).trim(), v = p.slice(i + 1).trim();
      if (k && v) map[k] = v;
    });
    return map;
  }

  function coreRanges(str) {
    var out = [], re = /(\d+(?:\.\d+)?)\s*[-–—~～]\s*(\d+(?:\.\d+)?)/g, m;
    while ((m = re.exec(String(str || '')))) out.push([parseFloat(m[1]), parseFloat(m[2])]);
    return out;
  }

  function coreWeaponStat(s, pm) {
    var labels = [];
    var keys = Object.keys(pm).filter(function (k) { return /(?: Damage|伤害)$/.test(k) && coreRanges(pm[k]).length; });
    var avg = 0, sumMin = 0, sumMax = 0, physTxt = '', eleTxt = '', physSum = null, eleSum = null;
    keys.forEach(function (k) {
      var rs = coreRanges(pm[k]);
      var mn = 0, mx = 0;
      rs.forEach(function (r) { mn += r[0]; mx += r[1]; avg += (r[0] + r[1]) / 2; });
      sumMin += mn; sumMax += mx;
      if (/^Physical/i.test(k) || /^物理.*伤害$/.test(k)) { physTxt = mn + '-' + mx; physSum = [mn, mx]; }
      else if (/^Elemental/i.test(k) || /^元素.*伤害$/.test(k)) { eleTxt = mn + '-' + mx; eleSum = [mn, mx]; }
      else labels.push(k.replace(/ Damage$/, '').replace(/\s*伤害$/, '') + ' ' + mn + '-' + mx);
    });
    var aps = parseFloat(pm['Attacks per Second'] || pm['每秒攻击次数'] || '');
    var crit = parseFloat(pm['Critical Hit Chance'] || pm['Critical Strike Chance'] || pm['暴击率'] || pm['暴击几率'] || '');
    var baseTitle = [];
    if (physTxt) baseTitle.push('物理伤害 ' + physTxt);
    if (eleTxt) baseTitle.push('元素伤害 ' + eleTxt);
    labels.forEach(function (x) { baseTitle.push(x); });
    if (isFinite(aps)) baseTitle.push('每秒攻击次数 ' + aps.toFixed(2));
    if (isFinite(crit)) baseTitle.push('暴击率 ' + crit.toFixed(2) + '%');

    if (avg > 0) {
      var main, sub = [];
      if (isFinite(aps) && aps > 0) {
        var dps = avg * aps;
        main = { k: 'DPS', v: String(Math.round(dps)), cls: 'c-dmg' };
        baseTitle.unshift('总伤害每秒 ' + Math.round(dps));
      } else {
        main = { k: '均伤', v: coreFmt(avg), cls: 'c-dmg' };
      }
      var rangeTxt = coreFmt(sumMin) + '-' + coreFmt(sumMax);
      if (physTxt && eleTxt) sub.push({ k: '伤', v: rangeTxt, cls: 'c-dmg' });
      else sub.push({ k: '伤', v: rangeTxt, cls: 'c-dmg' });
      if (isFinite(aps)) sub.push({ k: '速', v: aps.toFixed(2), cls: 'c-ev' });
      if (isFinite(crit)) sub.push({ k: '暴', v: crit.toFixed(1) + '%', cls: 'c-crit' });
      return { main: main, sub: sub, title: baseTitle.join(' · '), nums: {
        dps: (isFinite(aps) && aps > 0) ? Math.round(avg * aps) : 0,
        avg: avg, aps: isFinite(aps) ? aps : 0, crit: isFinite(crit) ? crit : 0
      } };
    }

    /* 法杖 / 权杖等法系武器：接口不返回面板伤害，改提炼法术词缀 */
    var incSpell = 0, moreSpell = 0, castSpeed = 0, spellLvl = 0, extra = [];
    var CN_ELEM = { '冰冷': 'Cold', '冰霜': 'Cold', '火焰': 'Fire', '闪电': 'Lightning', '混沌': 'Chaos' };
    affOf(s).affixes.forEach(function (a) {
      var t = coreNorm(a.text || '').trim(), m;
      if (hasCJK(t)) {
        if ((m = t.match(/\+\s*(\d+)\s*(?:点)?\s*(?:全部|所有)?[^\d，。;；]{0,8}?技能(?:的)?等级/))) spellLvl += parseInt(m[1], 10);
        else if ((m = t.match(/[^\d，。;；]{0,8}?技能(?:的)?等级\s*\+?\s*(\d+)/))) spellLvl += parseInt(m[1], 10);
        if ((m = t.match(/(?:增加|提高)\s*(\d+(?:\.\d+)?)%\s*(?:的)?\s*法术伤害/)) ||
            (m = t.match(/法术伤害提高\s*(\d+(?:\.\d+)?)%/)) ||
            (m = t.match(/(\d+(?:\.\d+)?)%\s*(?:增加|提高)\s*(?:的)?\s*法术伤害/))) incSpell += parseFloat(m[1]);
        if ((m = t.match(/(\d+(?:\.\d+)?)%\s*更多\s*(?:的)?\s*法术伤害/)) ||
            (m = t.match(/法术伤害总增\s*(\d+(?:\.\d+)?)%/))) moreSpell += parseFloat(m[1]);
        if ((m = t.match(/(?:增加|提高)\s*(\d+(?:\.\d+)?)%\s*施法速度/)) ||
            (m = t.match(/施法速度提高\s*(\d+(?:\.\d+)?)%/)) ||
            (m = t.match(/(\d+(?:\.\d+)?)%\s*(?:增加|提高)\s*施法速度/))) castSpeed += parseFloat(m[1]);
        if ((m = t.match(/获得(?:等同于)?[^，。;；]{0,12}?(\d+(?:\.\d+)?)%[^，。;；]{0,24}?额外\s*(冰冷|冰霜|火焰|闪电|混沌)伤害/))) {
          extra.push({ elem: CN_ELEM[m[2]], v: parseFloat(m[1]) });
        }
        return;
      }
      if ((m = t.match(/^\+(\d+) to Level of all (?:[A-Za-z]+ )*Spell(?: [A-Za-z]+)* Skills$/))) spellLvl += parseInt(m[1], 10);
      if ((m = t.match(/^(\d+(?:\.\d+)?)% increased Spell Damage$/))) incSpell += parseFloat(m[1]);
      if ((m = t.match(/^(\d+(?:\.\d+)?)% more Spell Damage$/))) moreSpell += parseFloat(m[1]);
      if ((m = t.match(/^(\d+(?:\.\d+)?)% increased Cast Speed$/))) castSpeed += parseFloat(m[1]);
      if ((m = t.match(/^Gain (\d+(?:\.\d+)?)% of (?:Elemental Damage|Damage) as Extra (Cold|Fire|Lightning|Chaos) Damage$/))) {
        extra.push({ elem: m[2], v: parseFloat(m[1]) });
      }
    });
    var parts = [];
    if (moreSpell || incSpell) parts.push((moreSpell ? '总增 ' + coreFmt(moreSpell) + '%' : '') + (incSpell ? (moreSpell ? ' ' : '') + '提高 ' + coreFmt(incSpell) + '%' : ''));
    if (spellLvl) parts.push('法术技能等级 +' + spellLvl);
    if (castSpeed) parts.push('施法速度提高 ' + coreFmt(castSpeed) + '%');
    extra.forEach(function (e) { parts.push('额外' + ({ Cold: '冰霜', Fire: '火焰', Lightning: '闪电', Chaos: '混沌' })[e.elem] + '伤害 ' + coreFmt(e.v) + '%'); });
    var extraPct = 0; extra.forEach(function (e) { extraPct += e.v; });
    var spNums = { spellInc: incSpell, spellMore: moreSpell, castSpeed: castSpeed, spellLvl: spellLvl, extraPct: extraPct };
    if (!parts.length) return { none: true, nums: spNums };
    var mainSp = (moreSpell || incSpell)
      ? { k: '法伤', v: (moreSpell ? '总增' + coreFmt(moreSpell) + '%' : '') + (incSpell ? (moreSpell ? ' / ' : '') + '+' + coreFmt(incSpell) + '%' : ''), cls: 'c-spell' }
      : (spellLvl ? { k: '法技', v: '+' + spellLvl, cls: 'c-spell' } : { k: '施速', v: '+' + coreFmt(castSpeed) + '%', cls: 'c-spell' });
    var subSp = [];
    if (mainSp.k !== '法技' && spellLvl) subSp.push({ k: '技能', v: '+' + spellLvl, cls: 'c-skill' });
    if (mainSp.k !== '施速' && castSpeed) subSp.push({ k: '施速', v: '+' + coreFmt(castSpeed) + '%', cls: 'c-spell' });
    var ex0 = extra[0];
    if (ex0 && subSp.length < 2) subSp.push({ k: '额外' + ({ Cold: '冰', Fire: '火', Lightning: '电', Chaos: '混' })[ex0.elem], v: coreFmt(ex0.v) + '%', cls: 'c-ar' });
    return { main: mainSp, sub: subSp, title: '法系武器：' + parts.join(' · '), nums: spNums };
  }

  function corePickProp(pm, re) {
    var ks = Object.keys(pm);
    for (var i = 0; i < ks.length; i++) if (re.test(ks[i])) return pm[ks[i]];
    return '';
  }

  function isHelmetSale(s) {
    if (!s) return false;
    var cat = '';
    try { cat = effCat(s) || ''; } catch (e) { cat = ''; }
    if (/头盔/.test(cat)) return true;
    var raw = s.rawItem || {};
    var txt = coreNorm([s.typeLine, s.baseType, raw.typeLine, raw.baseType].join(' ').trim());
    if (!txt) return false;
    if (/(?:头盔|巨盔|之盔|兜帽|头冠|冠冕|王冠|之冠|面具|之面|面罩|面甲|帽)$/.test(txt)) return true;
    return /\b(?:Helmet|Helms|Helm|Greathelm|Tiara|Crown|Mask|Hood|Circlet|Cap|Bascinet|Sallet|Burgonet|Visage)\b/i.test(txt);
  }

  var CORE_RES_KEY = { '火焰': 'fire', '冰冷': 'cold', '冰霜': 'cold', '闪电': 'lightning', '混沌': 'chaos' };

  /* 从简体词缀文本里累加抗性：+X%火焰抗性 / +X%全元素抗性 / +X%所有抗性 / 火焰抗性 +X% 等 */
  function coreAddRes(t, res) {
    var any = false, m;
    if (!t || /最大[^，。;；]{0,8}抗性/.test(t)) return false;
    var re1 = /([+-]?\s*\d+(?:\.\d+)?)%\s*(?:(全|所有|全部)\s*)?(元素)?\s*(火焰|冰冷|冰霜|闪电|混沌)?\s*抗性/g;
    while ((m = re1.exec(t))) {
      var v = parseFloat(m[1]);
      if (!isFinite(v) || !v) continue;
      if (m[4]) { res[CORE_RES_KEY[m[4]]] += v; any = true; }
      else {
        res.fire += v; res.cold += v; res.lightning += v;
        if (!m[3]) res.chaos += v;
        any = true;
      }
    }
    var re2 = /(?:(全|所有|全部)\s*)?(元素)?\s*(火焰|冰冷|冰霜|闪电|混沌)?\s*抗性\s*([+-]?\s*\d+(?:\.\d+)?)%/g;
    while ((m = re2.exec(t))) {
      var v2 = parseFloat(m[4]);
      if (!isFinite(v2) || !v2) continue;
      if (m[3]) { res[CORE_RES_KEY[m[3]]] += v2; any = true; }
      else {
        res.fire += v2; res.cold += v2; res.lightning += v2;
        if (!m[2]) res.chaos += v2;
        any = true;
      }
    }
    return any;
  }

  function coreArmourStat(s, pm) {
    var defs = [
      { re: /^(?:Energy Shield|能量护盾(?:上限)?)$/i, k: '护盾', cls: 'c-es', nk: 'es' },
      { re: /^(?:Armour|护甲)$/i, k: '护甲', cls: 'c-ar', nk: 'ar' },
      { re: /^(?:Evasion Rating|Evasion|闪避值|闪避)$/i, k: '闪避', cls: 'c-ev', nk: 'ev' },
      { re: /^(?:Ward|符文结界|结界)$/i, k: '结界', cls: 'c-spell', nk: 'ward' }
    ];
    var stats = [], title = [], nums = {};
    defs.forEach(function (d) {
      var raw = corePickProp(pm, d.re);
      if (!raw) return;
      var m = String(raw).match(/\d+(?:\.\d+)?/);
      if (!m) return;
      stats.push({ k: d.k, v: coreFmt(parseFloat(m[0])), cls: d.cls });
      title.push(d.k + ' ' + m[0]);
      nums[d.nk] = parseFloat(m[0]);
    });
    var blk = corePickProp(pm, /^(?:Block chance|格挡率|格挡)$/i);
    if (blk) {
      stats.push({ k: '格挡', v: String(blk).replace(/^\+\s*/, ''), cls: 'c-block' });
      title.push('格挡率 ' + blk);
      var bm = String(blk).match(/\d+(?:\.\d+)?/);
      if (bm) nums.block = parseFloat(bm[0]);
    }
    var helmet = isHelmetSale(s);
    if (helmet) {
      var res = { fire: 0, cold: 0, lightning: 0, chaos: 0 };
      var crit = 0, minionLvl = 0;
      affOf(s).affixes.forEach(function (a) {
        var t = coreNorm(a.text || '').trim(), m;
        if (!t) return;
        if (hasCJK(t)) {
          var isMinion = /召唤(?:生物|物)?/.test(t);
          if (!isMinion) coreAddRes(t, res);
          if ((m = t.match(/\+\s*(\d+)\s*(?:点)?\s*(?:全部|所有)?[^\d，。;；]{0,8}?召唤(?:生物|物)?技能(?:的)?等级/))) minionLvl += parseInt(m[1], 10);
          else if ((m = t.match(/召唤(?:生物|物)?技能(?:的)?等级\s*\+?\s*(\d+)/))) minionLvl += parseInt(m[1], 10);
          if (!isMinion && !/怪物|敌人对你|荆棘/.test(t)) {
            if ((m = t.match(/(?:增加|提高)?\s*(\d+(?:\.\d+)?)%\s*(?:的)?\s*(?:法术|攻击)?暴击(?:率|几率)/))) crit += parseFloat(m[1]);
            else if ((m = t.match(/(?:暴击率提高|暴击几率)\s*\+?\s*(\d+(?:\.\d+)?)%/))) crit += parseFloat(m[1]);
          }
        } else {
          if (!/^Minions?\b/i.test(t)) {
            if ((m = t.match(/^\+(\d+)% to all Elemental Resistances$/i))) {
              var ev = parseInt(m[1], 10); res.fire += ev; res.cold += ev; res.lightning += ev;
            } else if ((m = t.match(/^\+(\d+)% to (Fire|Cold|Lightning|Chaos) Resistance$/i))) {
              res[m[2].toLowerCase()] += parseInt(m[1], 10);
            }
          }
          if ((m = t.match(/^\+(\d+) to Level of all (?:Minion|Summon) Skills$/i))) minionLvl += parseInt(m[1], 10);
          if (!/^Minions?\b|^Monsters?\b/i.test(t)) {
            if ((m = t.match(/^\+?(\d+(?:\.\d+)?)%\s*(?:increased\s+)?(?:to\s+)?(?:Spell\s+|Attack\s+)?Critical Hit Chance(?:\s+for\s+(?:Spells|Attacks))?$/i))) crit += parseFloat(m[1]);
          }
        }
      });
      var resTotal = res.fire + res.cold + res.lightning + res.chaos;
      if (resTotal) stats.push({
        k: '总抗', v: '+' + resTotal + '%', cls: 'c-res',
        title: '总抗性 +' + resTotal + '%（火 ' + res.fire + '% · 冰 ' + res.cold + '% · 电 ' + res.lightning + '% · 混 ' + res.chaos + '%）'
      });
      if (crit) stats.push({ k: '暴击', v: '+' + coreFmt(crit) + '%', cls: 'c-crit', title: '暴击率 +' + coreFmt(crit) + '%' });
      if (minionLvl) stats.push({ k: '召唤', v: '+' + minionLvl, cls: 'c-skill', title: '召唤生物技能等级 +' + minionLvl });
      nums.resTotal = resTotal; nums.crit = crit; nums.minionLvl = minionLvl;
    }
    if (!stats.length) return { none: true, nums: nums };
    var q = corePickProp(pm, /^(?:Quality|品质)$/i);
    if (q) title.push('品质 ' + q);
    return { main: stats[0], sub: stats.slice(1), title: title.join(' · '), wrap: helmet && stats.length > 3, nums: nums };
  }

  function coreAccessoryStat(s) {
    var flatBy = {}, flatTypes = 0, sumMin = 0, sumMax = 0, avg = 0;
    var spirit = 0, life = 0, lifePct = 0, es = 0, mana = 0, attr = 0, skillLvl = 0;
    var res = { fire: 0, cold: 0, lightning: 0, chaos: 0 };
    var CN_FLAT = { '物理': 'Physical', '冰冷': 'Cold', '冰霜': 'Cold', '火焰': 'Fire', '闪电': 'Lightning', '混沌': 'Chaos' };
    affOf(s).affixes.forEach(function (a) {
      var t = coreNorm(a.text || '').trim(), m;
      if (hasCJK(t)) {
        var cm;
        if ((cm = t.match(/^(?:攻击)?附加\s*(\d+(?:\.\d+)?)\s*[-–—~～至]\s*(\d+(?:\.\d+)?)\s*(?:点)?\s*(物理|冰冷|冰霜|火焰|闪电|混沌)?\s*伤害/))) {
          var cmn = parseFloat(cm[1]), cmx = parseFloat(cm[2]), cel = CN_FLAT[cm[3] || '物理'];
          if (!flatBy[cel]) { flatBy[cel] = { mn: 0, mx: 0 }; flatTypes++; }
          flatBy[cel].mn += cmn; flatBy[cel].mx += cmx;
          sumMin += cmn; sumMax += cmx; avg += (cmn + cmx) / 2;
        } else if ((cm = t.match(/\+\s*(\d+)\s*精魂/))) spirit += parseInt(cm[1], 10);
        else if ((cm = t.match(/\+\s*(\d+)\s*(?:点)?\s*(?:最大)?生命(?:上限)?/))) life += parseInt(cm[1], 10);
        else if ((cm = t.match(/(?:增加|提高)\s*(\d+(?:\.\d+)?)%\s*(?:的)?\s*(?:最大)?生命/)) ||
                 (cm = t.match(/(?:最大)?生命(?:上限)?提高\s*(\d+(?:\.\d+)?)%/))) lifePct += parseFloat(cm[1]);
        else if ((cm = t.match(/\+\s*(\d+)\s*(?:点)?\s*(?:最大)?能量护盾(?:上限)?/))) es += parseInt(cm[1], 10);
        else if ((cm = t.match(/\+\s*(\d+)\s*(?:点)?\s*(?:最大)?魔力(?:上限)?/))) mana += parseInt(cm[1], 10);
        else if ((cm = t.match(/\+\s*(\d+)\s*(?:点)?\s*(?:全属性|所有属性|全部属性)/))) attr += parseInt(cm[1], 10) * 3;
        else if ((cm = t.match(/\+\s*(\d+)\s*(?:点)?\s*(力量|敏捷|智慧)/))) attr += parseInt(cm[1], 10);
        else if ((cm = t.match(/\+\s*(\d+)\s*(?:点)?\s*(?:全部|所有)?[^\d，。;；]{0,8}?技能(?:宝石)?(?:的)?等级/))) skillLvl += parseInt(cm[1], 10);
        else coreAddRes(t, res);
        return;
      }
      if ((m = t.match(/^Adds (\d+(?:\.\d+)?) to (\d+(?:\.\d+)?) (Physical|Cold|Fire|Lightning|Chaos) [Dd]amage(?: to Attacks)?$/))) {
        var mn = parseFloat(m[1]), mx = parseFloat(m[2]), el = m[3];
        if (!flatBy[el]) { flatBy[el] = { mn: 0, mx: 0 }; flatTypes++; }
        flatBy[el].mn += mn; flatBy[el].mx += mx;
        sumMin += mn; sumMax += mx; avg += (mn + mx) / 2;
      } else if ((m = t.match(/^\+(\d+) to Spirit$/))) spirit += parseInt(m[1], 10);
      else if ((m = t.match(/^\+(\d+) to maximum Life$/))) life += parseInt(m[1], 10);
      else if ((m = t.match(/^(\d+(?:\.\d+)?)% increased maximum Life$/))) lifePct += parseFloat(m[1]);
      else if ((m = t.match(/^\+(\d+) to maximum Energy Shield$/))) es += parseInt(m[1], 10);
      else if ((m = t.match(/^\+(\d+) to maximum Mana$/))) mana += parseInt(m[1], 10);
      else if ((m = t.match(/^\+(\d+) to (Strength|Dexterity|Intelligence)$/))) attr += parseInt(m[1], 10);
      else if ((m = t.match(/^\+(\d+) to all Attributes$/))) attr += parseInt(m[1], 10) * 3;
      else if ((m = t.match(/^\+(\d+) to Level of all .+ Skills$/))) skillLvl += parseInt(m[1], 10);
      else if ((m = t.match(/^\+(\d+)% to all Elemental Resistances$/))) { var v = parseInt(m[1], 10); res.fire += v; res.cold += v; res.lightning += v; }
      else if ((m = t.match(/^\+(\d+)% to (Fire|Cold|Lightning|Chaos) Resistance$/))) {
        var key = m[2].toLowerCase();
        res[key] += parseInt(m[1], 10);
      }
    });
    var stats = [];
    var resTotal = res.fire + res.cold + res.lightning + res.chaos;
    if (flatTypes) {
      var flatTitle = '总点伤 ' + coreFmt(avg) + '（' + coreFmt(sumMin) + '-' + coreFmt(sumMax) + '）：' +
        Object.keys(flatBy).map(function (el) {
          return ({ Physical: '物理', Cold: '冰霜', Fire: '火焰', Lightning: '闪电', Chaos: '混沌' })[el] + ' ' + coreFmt(flatBy[el].mn) + '-' + coreFmt(flatBy[el].mx);
        }).join(' · ');
      stats.push({ k: '点伤', v: coreFmt(avg), cls: 'c-dmg', title: flatTitle });
    }
    if (spirit) stats.push({ k: '精魂', v: '+' + spirit, cls: 'c-spirit' });
    if (life || lifePct) stats.push({ k: '生命', v: life ? '+' + life + (lifePct ? ' (+' + coreFmt(lifePct) + '%)' : '') : '+' + coreFmt(lifePct) + '%', cls: 'c-life' });
    if (resTotal) stats.push({
      k: '抗性', v: '+' + resTotal + '%', cls: 'c-res',
      title: '火 ' + res.fire + '% · 冰 ' + res.cold + '% · 电 ' + res.lightning + '% · 混 ' + res.chaos + '%'
    });
    if (attr) stats.push({ k: '属性', v: '+' + attr, cls: 'c-attr' });
    if (skillLvl) stats.push({ k: '技能', v: '+' + skillLvl, cls: 'c-skill' });
    if (es) stats.push({ k: '护盾', v: '+' + es, cls: 'c-es' });
    if (mana) stats.push({ k: '魔力', v: '+' + mana, cls: 'c-mana' });
    var accNums = {
      flatAvg: avg, flatMin: sumMin, flatMax: sumMax, spirit: spirit, life: life, lifePct: lifePct,
      es: es, mana: mana, attr: attr, skillLvl: skillLvl, resTotal: resTotal
    };
    if (!stats.length) return { none: true, nums: accNums };
    var main = stats[0];
    var titleParts = [];
    if (main.title) titleParts.push(main.title);
    stats.slice(1).forEach(function (x) { titleParts.push((x.title || (x.k + ' ' + x.v))); });
    return { main: main, sub: stats.slice(1, 3), title: titleParts.join(' · '), nums: accNums };
  }

  function coreStatData(s) {
    var coarse = EX.classifyItem ? EX.classifyItem(s.rawItem || s) : '';
    if ((!coarse || coarse === '其他') && s.category) coarse = s.category;
    if (coarse === '武器') return coreWeaponStat(s, corePropMap(s));
    if (coarse === '防具') return coreArmourStat(s, corePropMap(s));
    if (coarse === '首饰' || coarse === '珠宝') return coreAccessoryStat(s);
    return null;
  }

  function coreStatHtml(s) {
    var res = coreStatData(s);
    if (!res || res.none || !res.main) return '<span class="core-none">—</span>';
    var html = '<div class="core-stat" title="' + esc(res.title || '') + '">' +
      '<div class="core-main ' + res.main.cls + '"><span class="ck">' + esc(res.main.k) + '</span><b>' + esc(res.main.v) + '</b></div>';
    if (res.sub && res.sub.length) {
      html += '<div class="core-sub' + (res.wrap ? ' wrap' : '') + '">' + res.sub.map(function (x) {
        return '<span class="' + x.cls + '" title="' + esc(x.title || '') + '">' + esc(x.k) + ' ' + esc(x.v) + '</span>';
      }).join('<span class="dot">·</span>') + '</div>';
    }
    return html + '</div>';
  }

  /* ================= 参考定价：依据账本内同类历史成交估价 ================= */

  /* 参与相似度比较的核心属性权重（键对应 core*Stat 返回的 nums） */
  var PRICE_STAT_W = {
    dps: 3.2, avg: 0.6, aps: 0.5, crit: 0.6,
    es: 2.0, ar: 1.4, ev: 1.4, ward: 0.6, block: 0.8,
    resTotal: 2.0, life: 2.0, lifePct: 0.8, spirit: 1.2, attr: 0.7,
    flatAvg: 1.6, mana: 0.4, skillLvl: 1.3, minionLvl: 1.3,
    spellInc: 1.4, spellMore: 1.6, castSpeed: 0.6, spellLvl: 1.3, extraPct: 1.0
  };
  var priceFeatCache = {};

  function confText(c) {
    var zh = { high: '高', mid: '中', low: '低' }, en = { high: 'High', mid: 'Medium', low: 'Low' };
    return (isEnLang() ? en : zh)[c] || c || '';
  }
  function divUnit() { return isEnLang() ? 'div' : '神圣石'; }
  function priceBaseCurLabel() {
    if (effGame() === 'poe1') return isEnLang() ? 'chaos' : '混沌石';
    return isEnLang() ? 'exalted' : '崇高石';
  }
  function fmtDivNum(d) {
    if (d == null || !isFinite(d)) return '—';
    if (d >= 1000) return Math.round(d).toLocaleString('en-US');
    if (d >= 10) return String(Math.round(d * 10) / 10);
    if (d >= 1) return String(Math.round(d * 100) / 100);
    return String(Math.round(d * 1000) / 1000);
  }
  /* 展示用：折合价 ≥ 0.5 神圣石时用神圣石，否则用基础通货更直观 */
  function fmtPriceFromEx(ex) {
    if (ex == null || !isFinite(ex)) return '—';
    var div = ex / divRate();
    if (div >= 0.5) return fmtDivNum(div) + ' ' + divUnit();
    if (effGame() === 'poe1') {
      var cr = Number(state.settings.rates && state.settings.rates.chaos) || 1;
      return fmtDivNum(ex / cr) + ' ' + priceBaseCurLabel();
    }
    return fmtEx(ex) + ' ' + priceBaseCurLabel();
  }
  function divFillAmt(d) {
    if (d >= 20) return Math.round(d);
    if (d >= 2) return Math.round(d * 10) / 10;
    if (d >= 0.5) return Math.round(d * 100) / 100;
    return Math.round(d * 1000) / 1000;
  }
  /* 把参考价折算成适合填进「成交价」输入框的金额与通货 */
  function priceFill(ex) {
    var div = ex / divRate();
    if (div >= 0.5) return { amount: divFillAmt(div), currency: 'divine' };
    if (effGame() === 'poe1') {
      var cr = Number(state.settings.rates && state.settings.rates.chaos) || 1;
      var c = ex / cr;
      return { amount: c >= 2 ? Math.round(c * 10) / 10 : Math.max(0.1, Math.round(c * 100) / 100), currency: 'chaos' };
    }
    return { amount: Math.max(1, Math.round(ex)), currency: 'exalted' };
  }

  /* 把一条成交记录提炼成用于比较的特征：基底/传奇标识、核心属性数值、词缀类型、物等、污染、赛季、时间 */
  function priceFeat(s) {
    if (!s) return null;
    var ck = s.id || '';
    if (ck && priceFeatCache[ck]) return priceFeatCache[ck];
    var rarity = s.rarity || '';
    var normName = coreNorm(rarity === '传奇' ? (s.name || s.typeLine || s.baseType) : (s.typeLine || s.baseType || s.name)).toLowerCase().replace(/\s+/g, ' ').trim();
    var icon = String((s.icon || (s.rawItem && s.rawItem.icon)) || '').split('?')[0].trim();
    var stats = coreStatData(s);
    var nums = (stats && stats.nums) || {};
    var cats = {};
    affOf(s).cats.forEach(function (c) { if (c.key !== 'other' && c.count) cats[c.key] = c.count; });
    var affs = [];
    affOf(s).affixes.forEach(function (a) {
      if (a.kind === 'rune') return; /* 符文等辅助词缀不参与相似度比较 */
      var zh = coreNorm(String(a.zh || (EX.modZh ? EX.modZh(a.text) : a.text) || ''));
      if (!zh) return;
      /* 手动粘贴文本解析时，装备部位 / 基础属性行也可能被归入词缀，这里过滤掉 */
      if (/^(?:[^:：]{1,10}[:：]\s*[\d.,%]+|(?:头盔|手套|鞋子|长靴|胸甲|盾牌|法器|戒指|项链|护身符|珠宝|腰带|长杖|法杖|权杖|弓|弩|剑|匕首|钉锤|锤|斧|矛|连枷|陷阱|魔符|地图|碑牌|通货|能量护盾|护甲|闪避值|闪避|格挡率|格挡|品质|物品等级|需求|插槽))$/.test(zh)) return;
      var nums = (zh.match(/\d+(?:\.\d+)?/g) || []).map(Number);
      affs.push({ key: priceAffixKey(zh), num: nums.length ? nums[0] : null });
    });
    var cat = '', season = '';
    try { cat = effCat(s); } catch (e) { cat = s.category || ''; }
    try { season = seasonOf(s); } catch (e) { season = s.season || ''; }
    var f = {
      key: rarity + '|' + (icon || ('t:' + normName)),
      hasIcon: !!icon,
      normName: normName,
      rarity: rarity,
      cat: cat || '其他',
      season: season,
      ilvl: (s.ilvl != null && isFinite(Number(s.ilvl))) ? Number(s.ilvl) : null,
      corrupted: !!s.corrupted,
      time: Number(s.time) || 0,
      nums: nums,
      cats: cats,
      affs: affs
    };
    if (ck) priceFeatCache[ck] = f;
    return f;
  }

  /* 词缀文本归一成「词缀类型」键：去掉数值、百分号与常见修饰词，保留是否百分比词缀 */
  function priceAffixKey(zh) {
    var pct = /[%％]/.test(zh) ? '|p' : '';
    var k = String(zh || '')
      .replace(/\d+(?:\.\d+)?/g, '')
      .replace(/[%％]/g, '')
      .replace(/增加|提高|减少|降低|更多|最大|所有|全部|于|的/g, '')
      .replace(/[\s+\-,，。.;；:：()（）]/g, '');
    return k + pct;
  }

  /* 两条词缀是否同类（同键）；同类时给出 0.55~1 的相似度（数值越接近越高） */
  function priceAffPair(a, b) {
    if (a.key !== b.key) return 0;
    var vs = 1;
    if (a.num != null && b.num != null) {
      var mx = Math.max(Math.abs(a.num), Math.abs(b.num));
      if (mx > 0) vs = Math.min(Math.abs(a.num), Math.abs(b.num)) / mx;
    }
    return 0.55 + 0.45 * vs;
  }

  /* 两条物品的词缀匹配度：贪心配对同类词缀后，按「匹配得分之和 / 较多一方的词缀数」计分 */
  function priceAffSim(t, c) {
    var a = t.affs || [], b = c.affs || [];
    if (!a.length && !b.length) return null;
    var pairs = [];
    for (var i = 0; i < a.length; i++) {
      for (var j = 0; j < b.length; j++) {
        var s = priceAffPair(a[i], b[j]);
        if (s > 0) pairs.push({ i: i, j: j, s: s });
      }
    }
    pairs.sort(function (x, y) { return y.s - x.s; });
    var usedA = {}, usedB = {}, total = 0;
    pairs.forEach(function (p) {
      if (usedA[p.i] || usedB[p.j]) return;
      usedA[p.i] = 1; usedB[p.j] = 1; total += p.s;
    });
    return total / Math.max(a.length, b.length);
  }

  function priceStatSim(a, b) {
    var wsum = 0, ssum = 0;
    Object.keys(PRICE_STAT_W).forEach(function (k) {
      var x = Number(a[k]) || 0, y = Number(b[k]) || 0;
      if (!x && !y) return;
      var w = PRICE_STAT_W[k], r;
      if (x > 0 && y > 0) r = Math.min(x, y) / Math.max(x, y);
      else if (x > 0) r = 0;
      else r = 0.2;
      wsum += w; ssum += w * r;
    });
    return wsum > 0 ? ssum / wsum : null;
  }

  function priceCatSim(a, b) {
    var keys = {};
    Object.keys(a).forEach(function (k) { keys[k] = 1; });
    Object.keys(b).forEach(function (k) { keys[k] = 1; });
    var inter = 0, uni = 0;
    Object.keys(keys).forEach(function (k) {
      var x = a[k] || 0, y = b[k] || 0;
      inter += Math.min(x, y); uni += Math.max(x, y);
    });
    if (!uni) return 0.5;
    return inter / uni;
  }

  function priceSim(t, c) {
    var modSim = priceAffSim(t, c);
    var statSim = priceStatSim(t.nums, c.nums);
    var jac = priceCatSim(t.cats, c.cats);
    var ilvlSim = (t.ilvl != null && c.ilvl != null) ? (1 - Math.min(1, Math.abs(t.ilvl - c.ilvl) / 20)) : 0.6;
    var corSim = (t.corrupted === c.corrupted) ? 1 : 0.3;
    if (modSim != null) {
      /* 词缀匹配度是主信号；有核心属性时核心属性占约四分之一；没有核心属性（如珠宝/传奇）时词缀权重更高 */
      var wMod = statSim != null ? 0.55 : 0.79;
      return wMod * modSim + 0.08 * jac + 0.07 * ilvlSim + 0.06 * corSim + (statSim != null ? 0.24 * statSim : 0);
    }
    if (statSim != null) return 0.68 * statSim + 0.14 * jac + 0.10 * ilvlSim + 0.08 * corSim;
    return 0.58 * jac + 0.30 * ilvlSim + 0.12 * corSim;
  }

  /* 判断「同一条成交被重复录入」的签名：同图标 + 同价格 + 同词缀数值 + 同物等/污染状态 */
  function priceDupKey(s) {
    if (!s) return '';
    var icon = String((s.icon || (s.rawItem && s.rawItem.icon)) || '').split('?')[0].trim();
    var arr = (s.rawItem && s.rawItem.explicitMods) || [];
    var nums = [];
    for (var i = 0; i < arr.length; i++) {
      var d = arr[i];
      if (d && typeof d === 'object') d = d.description || '';
      var ms = String(d || '').match(/\d+(?:\.\d+)?/g);
      if (ms) for (var j = 0; j < ms.length; j++) nums.push(parseFloat(ms[j]));
    }
    nums.sort(function (a, b) { return a - b; });
    var p = s.price || {};
    return [icon, Number(p.amount) || 0, EX.normCurrency(p.currency || ''), s.ilvl != null ? s.ilvl : '', s.corrupted ? 1 : 0, nums.join(',')].join('|');
  }

  /* 估价主函数：返回加权参考价、区间、可信度与对比成交列表；没有相近成交时返回 null */
  function priceEstimate(s, opts) {
    opts = opts || {};
    var t = priceFeat(s);
    if (!t) return null;
    var season = t.season;
    var selfDup = priceDupKey(s);
    var seenDup = {};
    var items = [];
    state.sales.forEach(function (x) {
      if (!x || x.id === s.id) return;
      if (!x.price || !(Number(x.price.amount) > 0)) return;
      var fx = exOf(x);
      if (fx == null || !isFinite(fx) || fx <= 0) return;
      var f = priceFeat(x);
      if (!f) return;
      var dk = priceDupKey(x);
      /* 同一条成交被中/英两次录入的重复记录：既不能当自己的参考，也不重复计入权重 */
      if (selfDup && dk === selfDup) return;
      if (seenDup[dk]) return;
      seenDup[dk] = 1;
      items.push({ sale: x, f: f, ex: fx });
    });
    function pick(pred, sameSeason) {
      return items.filter(function (it) {
        if (!pred(it.f)) return false;
        return sameSeason ? it.f.season === season : true;
      });
    }
    function anyCross(arr) { return arr.some(function (it) { return it.f.season !== season; }); }

    var scope = 'base', cands = [], crossSeason = false;
    /* 粘贴 item 文本补录时没有图标：按「稀有度 + 规范化名称/基底」匹配账本里的同基底成交 */
    var sameBase = function (f) { return f.key === t.key || (!t.hasIcon && f.normName === t.normName && f.rarity === t.rarity); };
    cands = pick(sameBase, true);
    if (cands.length < 2) {
      var allBase = pick(sameBase, false);
      if (allBase.length > cands.length) {
        cands = allBase;
        crossSeason = anyCross(cands);
      }
    }
    if (!cands.length && t.rarity !== '传奇' && !opts.baseOnly) {
      /* 没有同基底成交时，退而参考同类目、同稀有度且属性/词缀非常接近的成交 */
      scope = 'category';
      var sameCat = function (f) { return f.cat === t.cat && f.rarity === t.rarity; };
      cands = pick(sameCat, true);
      if (cands.length < 2) {
        var allCat = pick(sameCat, false);
        if (allCat.length > cands.length) {
          cands = allCat;
          crossSeason = anyCross(cands);
        }
      }
    }
    if (!cands.length) return null;

    var minSim = scope === 'base' ? 0.25 : 0.68;
    var scored = [];
    cands.forEach(function (it) {
      var sim = priceSim(t, it.f);
      if (sim >= minSim) scored.push({ id: it.sale.id, sale: it.sale, f: it.f, ex: it.ex, sim: sim });
    });
    scored.sort(function (a, b) { return (b.sim - a.sim) || (b.ex - a.ex); });
    scored = scored.slice(0, scope === 'base' ? 8 : 5);
    if (!scored.length) return null;

    var refTime = t.time || Date.now();
    var totW = 0, sumWSim = 0, maxSim = 0;
    scored.forEach(function (c) {
      var age = (refTime && c.f.time) ? Math.max(0, (refTime - c.f.time) / 86400000) : 0;
      var rec = 0.7 + 0.3 * Math.exp(-age / 90);
      c.w = Math.pow(Math.max(0.05, c.sim), 2) * rec * (c.f.season === season ? 1 : 0.7);
      totW += c.w;
      sumWSim += c.w * c.sim;
      if (c.sim > maxSim) maxSim = c.sim;
    });
    /* 参考价取「按相似度加权的价格中位数」，比加权平均更能抵抗异常成交价 */
    var byEx = scored.slice().sort(function (a, b) { return a.ex - b.ex; });
    var acc = 0, estEx = byEx[byEx.length - 1].ex;
    for (var i = 0; i < byEx.length; i++) {
      acc += byEx[i].w / totW;
      if (acc >= 0.5) { estEx = byEx[i].ex; break; }
    }
    function uq(p) {
      var idx = Math.min(byEx.length - 1, Math.max(0, Math.floor(p * byEx.length)));
      return byEx[idx].ex;
    }
    var loEx = uq(0.2), hiEx = uq(0.8);
    if (loEx > estEx) loEx = estEx;
    if (hiEx < estEx) hiEx = estEx;
    if (byEx.length === 1) {
      loEx = estEx * 0.8; hiEx = estEx * 1.25;
    } else if (hiEx === loEx) {
      loEx = Math.min(loEx, estEx * 0.85); hiEx = Math.max(hiEx, estEx * 1.18);
    }

    var avgSim = sumWSim / totW;
    var n = scored.length;
    var conf = (n >= 3 && maxSim >= 0.8) ? 'high' : (((n >= 2 && maxSim >= 0.62) || maxSim >= 0.88) ? 'mid' : 'low');
    if (scope === 'category' || crossSeason) {
      if (conf === 'high') conf = 'mid';
      else if (conf === 'mid') conf = 'low';
    }

    var comps = scored.slice(0, 5).map(function (c) {
      return {
        id: c.id, name: c.sale.name, typeLine: c.sale.typeLine, price: c.sale.price,
        ex: c.ex, sim: c.sim, time: c.sale.time, sameSeason: c.f.season === season
      };
    });
    return {
      ex: estEx, loEx: loEx, hiEx: hiEx, n: n, avgSim: avgSim, conf: conf,
      scope: scope, crossSeason: crossSeason, comps: comps
    };
  }

  /* 详情页的「参考定价」模块 */
  function priceGuideHtml(s) {
    var en = isEnLang();
    var h4 = '<h4>' + (en ? 'Reference Price' : '参考定价') + '</h4>';
    var est = null;
    try { est = priceEstimate(s); } catch (e) { est = null; }
    if (!est) {
      return h4 + '<div class="pricing-card none">' +
        '<div class="pg-empty">' + (en
          ? 'Not enough comparable sales in your ledger yet (same base, or same unique, with similar stats) to estimate a price.'
          : '账本里还没有足够相近的历史成交（同基底 / 同传奇，且核心属性接近），暂时算不出参考价。') + '</div>' +
        '<div class="pg-note">' + (en
          ? 'Keep recording sales — once similar items show up, a reference price appears here automatically.'
          : '继续积累同类装备的成交记录，出现相近成交后这里会自动给出参考价。') + '</div></div>';
    }
    var tgtLabel = (s.rarity === '传奇' ? (s.name || s.typeLine) : (s.typeLine || s.baseType || s.name)) || '';
    var scopeTxt = est.scope === 'base'
      ? (en ? (s.rarity === '传奇' ? 'same unique' : 'same base') + ' · ' + esc(tgtLabel)
            : (s.rarity === '传奇' ? '同款传奇 · ' : '同基底 · ') + esc(tgtLabel))
      : (en ? 'same category & rarity with close stats' : '同类目同稀有度、属性接近的替代参考');
    var compsHtml = est.comps.map(function (c) {
      var meta = [];
      if (c.sameSeason === false) meta.push(en ? 'other season' : '其他赛季');
      if (c.time) meta.push(fmtTime(c.time));
      return '<button type="button" class="pg-comp" data-open-id="' + esc(c.id) + '" title="' + (en ? 'Open this sale' : '查看这条成交') + '">' +
        '<span class="pg-comp-title"><span class="pg-comp-name">' + esc(c.name || c.typeLine || '—') + '</span>' +
          (c.typeLine && c.name && c.name !== c.typeLine ? '<span class="pg-comp-type">' + esc(c.typeLine) + '</span>' : '') + '</span>' +
        '<span class="pg-comp-meta">' + esc(meta.join(' · ')) + '</span>' +
        '<span class="pg-comp-sim" title="' + (en ? 'Similarity to this item' : '与当前物品的相似度') + '">' + Math.round(c.sim * 100) + '%</span>' +
        '<span class="pg-comp-price">' + currIconHtml(c.price && c.price.currency) + '<span>' + esc(EX.fmtPrice(c.price)) + '</span></span>' +
      '</button>';
    }).join('');
    var more = est.n > est.comps.length
      ? '<div class="pg-more">' + (en ? '+ ' + (est.n - est.comps.length) + ' more comparable sales not listed' : '另有 ' + (est.n - est.comps.length) + ' 条同类成交未列出') + '</div>'
      : '';
    return h4 +
      '<div class="pricing-card">' +
        '<div class="pg-head">' +
          '<div>' +
            '<div class="pg-label">' + (en ? 'Reference price (estimated from your own sales)' : '参考成交价（按你账本同类成交估算）') + '</div>' +
            '<div class="pg-price">≈ ' + esc(fmtPriceFromEx(est.ex)) + '</div>' +
            '<div class="pg-range">' + (en ? 'Typical range ' : '常见区间 ') + esc(fmtPriceFromEx(est.loEx)) + ' – ' + esc(fmtPriceFromEx(est.hiEx)) + '</div>' +
          '</div>' +
          '<div class="pg-badges"><span class="pg-badge conf-' + esc(est.conf) + '">' + (en ? 'Confidence: ' : '可信度：') + esc(confText(est.conf)) + '</span></div>' +
        '</div>' +
        '<div class="pg-src">' + (en
          ? 'Based on ' + est.n + ' comparable sales in your ledger · ' + scopeTxt + (est.crossSeason ? ' · includes other seasons' : '')
          : '基于账本内 ' + est.n + ' 条同类成交 · ' + scopeTxt + (est.crossSeason ? ' · 含其他赛季成交' : '')) + '</div>' +
        (est.conf === 'low' ? '<div class="pg-warn">' + (en
          ? 'Comparable sales are few or not close enough — treat this only as a rough reference.'
          : '相近成交较少或差异较大，这个参考价只能当粗略方向。') + '</div>' : '') +
        '<div class="pg-comps">' + compsHtml + '</div>' + more +
        '<div class="pg-note">' + (en
          ? 'Method: similarity by affix types & values, key stats, item level and corruption; the nearest similar sales are weighted (by similarity and recency) and the estimate is their weighted median, with the range from their typical spread. Reflects only your own past sales (not current listings); rolls, buyers and circumstances can move real prices away from it.'
          : '算法：按词缀类型与数值、核心属性、物品等级与污染状态计算相似度，取最相近的同类成交并按相似度与时间加权，参考价取加权中位数、区间取这些成交的常见价格范围。只反映你自己的历史成交（不含当前市集挂单）；词缀 roll、买家与成交场景不同都会让实际价格偏离，建议结合区间判断。') + '</div>' +
      '</div>';
  }

  function rowHtml(s) {
    var icon = s.icon
      ? '<img class="item-icon" src="' + esc(s.icon) + '" alt="">'
      : '<span class="item-icon placeholder">◆</span>';
    var sub = (s.name && s.typeLine && s.name !== s.typeLine) ? s.typeLine : (s.baseType || '');
    var ex = exOf(s);
    var af = affOf(s);
    var mcHtml = rowModCatsHtml(af);
    var catTxt = effCat(s);
    return '<tr data-id="' + esc(s.id) + '">' +
      '<td class="time-cell' + (s.time ? '' : ' unknown') + '">' + (s.time ? esc(fmtTime(s.time)) : '未知时间') +
        (seasonTagVisible ? '<div class="row-season">' + esc(seasonLabel(seasonOf(s))) + '</div>' : '') +
      '</td>' +
      '<td><div class="item-cell">' + icon + '<div>' +
        '<div class="item-name">' + esc(s.name || s.typeLine) + '</div>' +
        '<div class="item-type">' + esc(sub) + ' ' + (s.rarity ? '<span class="chip ' + rarityClass(s.rarity) + '">' + esc(s.rarity) + '</span>' : '') + '</div>' +
        mcHtml +
      '</div></div></td>' +
      '<td><button type="button" class="chip cat-tag' + (filters.cat === catTxt ? ' on' : '') + '" data-cat-filter="' + esc(catTxt) + '" title="点击按此分类筛选">' + esc(catTxt) + '</button></td>' +
      '<td class="core-cell">' + coreStatHtml(s) + '</td>' +
      '<td><div class="price-cell price-main">' + currIconHtml(s.price && s.price.currency) + '<span>' + esc(EX.fmtPrice(s.price)) + '</span></div>' + (ex != null && EX.normCurrency((s.price && s.price.currency) || '') !== 'divine' ? '<div class="price-cell ex">≈ ' + esc(fmtDivFromEx(ex)) + ' 神圣石</div>' : '') + '</td>' +
      '<td><span class="chip src' + (s.source === 'manual' ? ' manual' : '') + '">' + (s.source === 'manual' ? '手动' : '自动') + '</span></td>' +
      '<td><button class="row-btn" data-open="' + esc(s.id) + '">详情</button></td>' +
    '</tr>';
  }

  function renderTable() {
    var list = getFiltered();
    var scopedTotal = scopedSales().length;
    seasonTagVisible = !filters.season && allSeasons().length > 1;
    $('rowCount').textContent = '显示 ' + list.length + ' / 共 ' + scopedTotal + ' 条' + (filters.season ? ' · ' + seasonLabel(filters.season) : '');
    [].forEach.call(document.querySelectorAll('#salesTable th.sortable'), function (th) {
      var k = th.getAttribute('data-sortkey');
      var ind = th.querySelector('.sort-ind');
      var active = filters.sort === k + '_desc' || filters.sort === k + '_asc';
      th.classList.toggle('sorted', active);
      if (ind) ind.textContent = active ? (filters.sort.slice(-4) === 'desc' ? '↓' : '↑') : '';
    });
    $('tbody').innerHTML = list.map(rowHtml).join('');
    var emptyEl = $('empty');
    if (!list.length) {
      emptyEl.classList.remove('hidden');
      if (state.sales.length > 0) {
        emptyEl.innerHTML = '<p>没有符合当前筛选条件的记录。</p><p class="small">试着清空搜索或把筛选调回「全部」。</p>';
      }
    } else {
      emptyEl.classList.add('hidden');
    }
  }

  /* ================= 详情 / 编辑 ================= */

  function findSale(id) {
    for (var i = 0; i < state.sales.length; i++) if (state.sales[i].id === id) return state.sales[i];
    return null;
  }

  /* ---------- 详情里的词缀（带前后缀 / 等阶 / 标签 / 词条分类） ---------- */

  /* 把词缀数值包成高亮胶囊，便于快速扫读 */
  function hlPills(text) {
    var s = String(text == null ? '' : text);
    var re = /[+-]?\d+(?:\.\d+)?%?/g;
    var out = '', last = 0, m;
    while ((m = re.exec(s))) {
      out += esc(s.slice(last, m.index)) + '<span class="anum">' + esc(m[0]) + '</span>';
      last = m.index + m[0].length;
    }
    return out + esc(s.slice(last));
  }

  var POS_STYLE = {
    'pos-pre': ['前缀', '#ffb454'],
    'pos-suf': ['后缀', '#7bc8ff'],
    'pos-imp': ['固有词缀', '#c9a6ff'],
    'pos-rune': ['符文词缀', '#ff9b4d'],
    'pos-ench': ['附魔词缀', '#6fdc9a'],
    'pos-desec': ['亵渎词缀', '#ff7b7b'],
    'pos-frac': ['破裂词缀', '#ffc440'],
    'pos-craft': ['工艺词缀', '#7fe0c3'],
    'pos-unk': ['普通词缀', '#9a90b5']
  };

  /* 词缀位置标签：前缀/后缀，或 工艺前缀 / 亵渎后缀 / 破裂前缀 等 */
  function affixLabel(a) {
    if (!a) return '';
    if (isEnLang()) return a.posLabelEn || a.posLabel || 'Affix';
    return a.posLabel || '词缀';
  }

  function affixCardHtml(a) {
    var cls = a.cls || 'pos-unk';
    var firstCat = (a.cats && a.cats.length) ? EX.modCat(a.cats[0]) : null;
    var ac = firstCat ? firstCat.color : (POS_STYLE[cls] ? POS_STYLE[cls][1] : '#8b5cf6');
    var tierCls = a.tier != null ? (' t' + Math.min(4, Math.max(1, Math.round(a.tier)))) : '';
    var cats = (a.cats || []).map(function (k) { return mcatChip(k, 'sm'); }).join('');
    var tags = (a.tags || []).map(function (t) { return '<span class="atag">' + esc(tagLocal(t)) + '</span>'; }).join('');
    var label = affixLabel(a);
    return '<div class="acard" style="--ac:' + ac + '">' +
      '<div class="acard-top">' +
        '<span class="pbadge ' + esc(cls) + '" title="' + esc(label) + '">' + esc(a.badge || '词') + '</span>' +
        '<span class="acard-pos">' + esc(label) + '</span>' +
        (a.tier != null ? '<span class="atier' + tierCls + '" title="词缀等阶">T' + esc(a.tier) + '</span>' : '') +
        (a.name ? '<span class="aname">' + esc(a.name) + '</span>' : '') +
      '</div>' +
      '<div class="atext" title="' + esc(modTitleLocal(a)) + '">' + hlPills(modTextLocal(a)) + '</div>' +
      ((cats || tags) ? '<div class="ameta">' + cats + tags + '</div>' : '') +
    '</div>';
  }

  function affixSummaryHtml(aff) {
    var counts = {}, colors = {}, order = [];
    aff.forEach(function (a) {
      var k = affixLabel(a) || '词缀';
      if (!counts[k]) {
        counts[k] = 0;
        colors[k] = (POS_STYLE[a.cls || 'pos-unk'] || ['', '#9a90b5'])[1];
        order.push(k);
      }
      counts[k]++;
    });
    var total = aff.length;
    var bar = order.map(function (k) {
      return '<i style="width:' + (counts[k] / total * 100).toFixed(2) + '%;background:' + colors[k] + '" title="' + esc(k) + ' ×' + counts[k] + '"></i>';
    }).join('');
    var leg = order.map(function (k) {
      return '<span class="aleg"><i style="background:' + colors[k] + '"></i>' + esc(k) + ' <b>' + counts[k] + '</b></span>';
    }).join('');
    return '<div class="affix-sum"><div class="affix-bar">' + bar + '</div><div class="affix-leg">' + leg + '</div></div>';
  }

  function modsDetailHtml(s) {
    var aff = affOf(s).affixes;
    if (!aff.length) return '';
    var groups = {};
    aff.forEach(function (a) { (groups[a.kind] = groups[a.kind] || []).push(a); });
    var keys = EX.KIND_ORDER.filter(function (k) { return groups[k] && groups[k].length; });
    Object.keys(groups).forEach(function (k) { if (keys.indexOf(k) === -1) keys.push(k); });
    var kindColor = { explicit: '#a878ff', implicit: '#6fb8ff', rune: '#ff9b4d', enchant: '#6fdc9a', desecrated: '#ff7b7b', fractured: '#ffc440', crafted: '#7fe0c3' };
    return affixSummaryHtml(aff) + keys.map(function (k) {
      var arr = groups[k];
      var label = arr[0].kindLabel || k;
      return '<div class="mods-block v2"><div class="mods-title">' +
        '<i class="kind-dot" style="background:' + (kindColor[k] || '#c9a6ff') + '"></i>' + esc(label) +
        '<span class="mcount">' + arr.length + ' 条</span></div>' +
        '<div class="affix-cards">' + arr.map(affixCardHtml).join('') + '</div></div>';
    }).join('');
  }

  /* ---------- 词条视图 ---------- */

  function buildModMap(list) {
    var map = {};
    list.forEach(function (s) {
      var af = affOf(s);
      if (!af.affixes.length) return;
      var byCat = {};
      af.affixes.forEach(function (a) {
        (a.cats || []).forEach(function (k) {
          if (!byCat[k]) byCat[k] = [];
          byCat[k].push(a);
        });
      });
      Object.keys(byCat).forEach(function (k) {
        if (!map[k]) map[k] = { key: k, items: [], lineCount: 0, totalEx: 0, priced: 0, avgEx: null };
        map[k].items.push({ s: s, lines: byCat[k] });
        map[k].lineCount += byCat[k].length;
      });
    });
    Object.keys(map).forEach(function (k) {
      var g = map[k];
      g.items.forEach(function (it) {
        var ex = exOf(it.s);
        if (ex != null) { g.totalEx += ex; g.priced++; }
      });
      g.avgEx = g.priced ? g.totalEx / g.priced : null;
      g.items.sort(function (a, b) {
        var ea = exOf(a.s), eb = exOf(b.s);
        if (ea == null && eb == null) return (b.s.time || 0) - (a.s.time || 0);
        if (ea == null) return 1;
        if (eb == null) return -1;
        if (eb !== ea) return eb - ea;
        return (b.s.time || 0) - (a.s.time || 0);
      });
    });
    return map;
  }

  function modRowHtml(it) {
    var s = it.s;
    var ex = exOf(s);
    var icon = s.icon
      ? '<img class="item-icon" src="' + esc(s.icon) + '" alt="">'
      : '<span class="item-icon placeholder">◆</span>';
    var lines = it.lines.slice(0, 4).map(function (a) {
      var label = affixLabel(a) || '词缀';
      return '<div class="mline">' +
        '<span class="pbadge ' + esc(a.cls || 'pos-unk') + '" title="' + esc(label) + '">' + esc(a.badge || '词') + '</span>' +
        (a.tier != null ? '<span class="atier" title="词缀等阶">T' + esc(a.tier) + '</span>' : '') +
        '<span class="mtext" title="' + esc(modTitleLocal(a)) + '">' + hlNums(modTextLocal(a)) + '</span>' +
      '</div>';
    }).join('') + (it.lines.length > 4 ? '<div class="mmore">另有 ' + (it.lines.length - 4) + ' 条同类词条，点开看全部</div>' : '');
    var sub = (s.name && s.typeLine && s.name !== s.typeLine) ? s.typeLine : (s.baseType || '');
    return '<div class="mrow" data-id="' + esc(s.id) + '">' +
      icon +
      '<div class="minfo">' +
        '<div class="mname">' + esc(s.name || s.typeLine) +
          (s.rarity ? ' <span class="chip ' + rarityClass(s.rarity) + '">' + esc(s.rarity) + '</span>' : '') +
        '</div>' +
        '<div class="mbase">' + esc(sub) + (s.ilvl != null ? ' · 物等 ' + esc(s.ilvl) : '') + ' · ' + esc(effCat(s)) + '</div>' +
        '<div class="mtime-inline">' + (s.time ? esc(fmtTime(s.time)) : '未知时间') + '</div>' +
      '</div>' +
      '<div class="mlines">' + lines + '</div>' +
      '<div class="mprice"><div class="price-cell price-main">' + currIconHtml(s.price && s.price.currency) + '<span>' + esc(EX.fmtPrice(s.price)) + '</span></div>' +
        (ex != null && EX.normCurrency((s.price && s.price.currency) || '') !== 'divine' ? '<div class="price-cell ex">≈ ' + esc(fmtDivFromEx(ex)) + ' 神圣石</div>' : '') + '</div>' +
    '</div>';
  }

  function renderModsView() {
    var panel = $('modsPanel');
    if (!panel) return;
    var scoped = scopedSales();
    var allMap = buildModMap(scoped);
    var keys = Object.keys(allMap).sort(function (a, b) {
      if (allMap[b].items.length !== allMap[a].items.length) return allMap[b].items.length - allMap[a].items.length;
      return allMap[b].lineCount - allMap[a].lineCount;
    });
    if (filters.modCat && !allMap[filters.modCat]) filters.modCat = '';

    var totalWithMods = 0, totalLines = 0;
    scoped.forEach(function (s) {
      var n = affOf(s).affixes.length;
      if (n) { totalWithMods++; totalLines += n; }
    });

    var chipHtml = '<button class="mchip' + (!filters.modCat ? ' active' : '') + '" data-modcat="">全部词条 <b>' + totalWithMods + '</b></button>';
    keys.forEach(function (k) {
      var m = EX.modCat(k);
      var on = filters.modCat === k;
      chipHtml += '<button class="mchip' + (on ? ' active' : '') + '" data-modcat="' + esc(k) + '"' +
        (on ? ' style="border-color:' + m.color + ';color:' + m.color + ';background:' + m.color + '22"' : '') + '>' +
        '<i class="mdot" style="background:' + m.color + '"></i>' + esc(m.label) + ' <b>' + allMap[k].items.length + '</b>' +
      '</button>';
    });
    $('modChips').innerHTML = chipHtml;

    var mq = (filters.mq || '').trim().toLowerCase();
    var curSales = scoped.filter(function (s) {
      if (!mq) return true;
      var hay = [s.name, s.typeLine, s.baseType, s.buyer, s.note].concat(allModsText(s), allModsZhText(s), isEnLang() ? allModsLocalText(s) : []).join('\n').toLowerCase();
      return hay.indexOf(mq) !== -1;
    });
    var curMap = mq ? buildModMap(curSales) : allMap;
    var showKeys = filters.modCat ? (curMap[filters.modCat] ? [filters.modCat] : []) : Object.keys(curMap).sort(function (a, b) {
      if (curMap[b].items.length !== curMap[a].items.length) return curMap[b].items.length - curMap[a].items.length;
      return curMap[b].lineCount - curMap[a].lineCount;
    });

    var selG = filters.modCat ? curMap[filters.modCat] : null;
    var statsHtml = '<span>共 <b>' + totalWithMods + '</b> 笔带词缀成交 · 解析词缀 <b>' + totalLines + '</b> 条 · 覆盖 <b>' + keys.length + '</b> 类词条</span>';
    if (selG) {
      statsHtml += '<span>当前：<b style="color:' + EX.modCat(filters.modCat).color + '">' + esc(EX.modCat(filters.modCat).label) + '</b> ' +
        selG.items.length + ' 件 · 词条 ' + selG.lineCount + ' 条' +
        (selG.avgEx != null ? ' · 均价 <b>' + esc(fmtDivFromEx(selG.avgEx)) + '</b> 神圣石 · 合计 <b>' + esc(fmtDivFromEx(selG.totalEx)) + '</b> 神圣石' : '') +
      '</span>';
    }
    $('modStats').innerHTML = statsHtml;

    if (!totalWithMods) {
      $('modSections').innerHTML = '';
      $('modsEmpty').classList.remove('hidden');
      $('modsEmpty').innerHTML = '<p>还没有可解析的词缀。</p><p class="small">装备类成交会自动解析词缀；通货、宝石、碑牌等没有词缀的物品不会出现在词条视图。</p>';
      return;
    }
    if (!showKeys.length) {
      $('modSections').innerHTML = '';
      $('modsEmpty').classList.remove('hidden');
      $('modsEmpty').innerHTML = '<p>当前搜索下没有匹配的词条。</p><p class="small">试着清空搜索框。</p>';
      return;
    }
    $('modsEmpty').classList.add('hidden');

    var LIMIT = 6;
    var sections = showKeys.map(function (k) {
      var g = curMap[k];
      var m = EX.modCat(k);
      var expanded = !!expandedCats[k] || !!filters.modCat || !!mq;
      var shown = expanded ? g.items : g.items.slice(0, LIMIT);
      var more = g.items.length - shown.length;
      var stat = g.items.length + ' 件 · 词条 ' + g.lineCount + ' 条' +
        (g.avgEx != null ? ' · 均价 ' + fmtDivFromEx(g.avgEx) + ' 神圣石 · 合计 ' + fmtDivFromEx(g.totalEx) + ' 神圣石' : '');
      var btn = '';
      if (!filters.modCat && !mq) {
        if (more > 0) btn = '<button class="more-btn" data-expand-cat="' + esc(k) + '">展开全部 ' + g.items.length + ' 件 ↓</button>';
        else if (expandedCats[k] && g.items.length > LIMIT) btn = '<button class="more-btn" data-expand-cat="' + esc(k) + '">收起 ↑</button>';
      }
      return '<div class="msection" data-cat="' + esc(k) + '">' +
        '<div class="msection-head">' +
          '<span class="mcat lg" style="' + mcatStyle(m.color) + '">' + esc(m.label) + '</span>' +
          '<span class="mss">' + esc(stat) + '</span>' + btn +
        '</div>' +
        '<div class="mlist">' + shown.map(modRowHtml).join('') + '</div>' +
      '</div>';
    });
    $('modSections').innerHTML = sections.join('');
  }

  function setView(view, skipRender) {
    filters.view = view === 'mods' ? 'mods' : 'list';
    var isMods = filters.view === 'mods';
    $('listPanel').classList.toggle('hidden', isMods);
    $('modsPanel').classList.toggle('hidden', !isMods);
    [].forEach.call(document.querySelectorAll('#viewTabs .vtab'), function (b) {
      b.classList.toggle('active', b.getAttribute('data-view') === filters.view);
    });
    if (isMods && !skipRender) renderModsView();
  }

  function socketsLabel(s) {
    var raw = s.sockets ? EX.cleanMarkup(String(s.sockets)).trim() : '';
    if (!raw) return '';
    var en = isEnLang();
    var map = en
      ? { rune: 'Rune Socket', gem: 'Gem Socket', soulcore: 'Soul Core Socket', soul: 'Soul Core Socket', abyss: 'Abyssal Socket' }
      : { rune: '符文孔', gem: '宝石孔', soulcore: '灵魂核心孔', soul: '灵魂核心孔', abyss: '深渊孔' };
    var norm = raw
      .replace(/灵魂核心孔/g, 'soulcore').replace(/符文孔/g, 'rune')
      .replace(/宝石孔/g, 'gem').replace(/深渊孔/g, 'abyss');
    if (/^[a-z0-9]+(?:\s*[×x*]?\s*\d+)?(?:[\s,，、]+[a-z0-9]+(?:\s*[×x*]?\s*\d+)?)*$/i.test(norm)) {
      var cnt = {}, re = /([a-z]+)(?:\s*[×x*]\s*(\d+))?/gi, m;
      while ((m = re.exec(norm))) {
        var k = m[1].toLowerCase();
        cnt[k] = (cnt[k] || 0) + (m[2] ? parseInt(m[2], 10) : 1);
      }
      var keys = Object.keys(cnt);
      if (keys.length) return keys.map(function (t) { return (map[t] || t) + ' ×' + cnt[t]; }).join(en ? ', ' : '、');
    }
    return (en && hasCJK(raw) && EX.modEn) ? EX.modEn(raw) : raw;
  }

  /* 国服物品属性本来就是中文，只需补上配色 */
  var STAT_INFO_CN = {
    '护甲': '#e0a458', '闪避值': '#6fd08c', '闪避': '#6fd08c', '能量护盾': '#6fb8ff', '符文结界': '#c9a6ff', '结界': '#c9a6ff',
    '格挡率': '#ffd166', '格挡': '#ffd166', '物理伤害': '#ff9b7b', '元素伤害': '#ffb454', '火焰伤害': '#ff9b7b',
    '冰霜伤害': '#8fd3ff', '闪电伤害': '#ffe066', '混沌伤害': '#b78cff', '暴击率': '#ff6b6b', '暴击几率': '#ff6b6b',
    '命中值': '#ffd166', '每秒攻击次数': '#7fe0c3', '装填时间': '#7fe0c3', '武器距离': '#7fe0c3', '品质': '#a878ff',
    '精魂': '#7bc8ff', '堆叠数量': '#a878ff', '物品稀有度': '#f0d264', '物品数量': '#f0d264', '区域等级': '#a878ff',
    '限用次数': '#a878ff', '需求等级': '#9ab0d8', '等级': '#9ab0d8'
  };

  /* 基础属性的中文副标题与配色：[中文, 颜色] */
  var STAT_INFO = {
    'Armour': ['护甲', '#e0a458'],
    'Evasion Rating': ['闪避值', '#6fd08c'],
    'Energy Shield': ['能量护盾', '#6fb8ff'],
    'Ward': ['结界', '#c9a6ff'],
    'Block chance': ['格挡率', '#ffd166'],
    'Physical Damage': ['物理伤害', '#ff9b7b'],
    'Elemental Damage': ['元素伤害', '#ffb454'],
    'Chaos Damage': ['混沌伤害', '#b78cff'],
    'Critical Hit Chance': ['暴击率', '#ff6b6b'],
    'Critical Strike Chance': ['暴击率', '#ff6b6b'],
    'Attacks per Second': ['每秒攻击次数', '#7fe0c3'],
    'Reload Time': ['装填时间', '#7fe0c3'],
    'Quality': ['品质', '#a878ff'],
    'Spirit': ['精魂', '#7bc8ff'],
    'Stack Size': ['堆叠数量', '#a878ff'],
    'Item Quantity': ['物品数量', '#f0d264'],
    'Item Rarity': ['物品稀有度', '#f0d264'],
    'Area Level': ['区域等级', '#a878ff'],
    'Limited to': ['限用次数', '#a878ff'],
    'Number of Trials': ['试炼次数', '#a878ff'],
    'Requires Level': ['需求等级', '#9ab0d8'],
    'Level': ['等级', '#9ab0d8']
  };

  function detailStatsHtml(arr) {
    if (!Array.isArray(arr) || !arr.length) return '';
    var tiles = [];
    arr.forEach(function (p) {
      p = EX.cleanMarkup ? EX.cleanMarkup(String(p || '')) : String(p || '');
      p = p.trim();
      if (!p) return;
      var i = p.indexOf(':');
      if (i === -1) return; // 纯类别行（Quarterstaff / Ring 等），标题与标签里已有
      var label = p.slice(0, i).trim();
      var value = p.slice(i + 1).trim();
      if (!label || !value) return;
      var info = STAT_INFO[label];
      var tag = info ? info[0] : '';
      var color = info ? info[1] : (STAT_INFO_CN[label] || '#c9b8ff');
      var extra = '';
      if (label === 'Quality' || label === '品质') {
        var n = parseFloat(value.replace(/[^\d.\-]/g, ''));
        if (isFinite(n)) {
          var w = Math.max(0, Math.min(100, n));
          extra = '<div class="st-bar"><i style="width:' + w + '%"></i></div>';
        }
      }
      tiles.push(
        '<div class="stat-tile' + ((label === 'Quality' || label === '品质') ? ' st-qua' : '') + '" style="--st:' + color + '">' +
          '<div class="st-k"><span>' + esc(label) + '</span>' + (tag ? '<span class="st-tag">' + esc(tag) + '</span>' : '') + '</div>' +
          '<div class="st-v" title="' + esc(value) + '">' + hlNums(value) + '</div>' +
          extra +
        '</div>'
      );
    });
    if (!tiles.length) return '';
    return '<h4>基础属性</h4><div class="stat-grid">' + tiles.join('') + '</div>';
  }

  function detailPropsHtml(title, arr) {
    if (!Array.isArray(arr) || !arr.length) return '';
    return '<h4>' + esc(title) + '</h4><div class="props-list">' +
      arr.map(function (x) { return '<span class="prop">' + esc(x) + '</span>'; }).join('') + '</div>';
  }

  function detailSocketedHtml(s) {
    var arr = Array.isArray(s.socketed) && s.socketed.length ? s.socketed : (s.rawItem ? EX.extractSocketed(s.rawItem) : []);
    if (!arr.length) return '';
    var chips = arr.map(function (it) {
      var isGem = it.kind === 'gem';
      return '<span class="sock-chip' + (isGem ? ' gem' : '') + '">' +
        (it.icon ? '<img class="sock-chip-icon" src="' + esc(it.icon) + '" alt="">' : '<span class="sock-chip-ph">' + (isGem ? '技' : '符') + '</span>') +
        '<span class="sock-chip-name">' + esc(it.name || it.baseType || '未知') + '</span>' +
        (it.rarity ? ' <span class="chip ' + rarityClass(it.rarity) + '">' + esc(it.rarity) + '</span>' : '') +
      '</span>';
    }).join('');
    var details = arr.map(function (it) {
      var body = '';
      if (it.props && it.props.length) {
        body += '<div class="props-list">' + it.props.map(function (p) { return '<span class="prop">' + esc(propLineLocal(p)) + '</span>'; }).join('') + '</div>';
      }
      if (it.lines && it.lines.length) {
        body += '<div class="affix-list">' + it.lines.map(function (l) {
          return '<div class="arow">' +
            '<span class="pbadge ' + (it.kind === 'gem' ? 'pos-spell' : 'pos-rune') + '">' + (it.kind === 'gem' ? '技' : '符') + '</span>' +
            '<div class="abody"><div class="atext" title="' + esc(modLineLocal(l)) + '">' + hlNums(modLineLocal(l)) + '</div></div>' +
          '</div>';
        }).join('') + '</div>';
      }
      if (it.stats && it.stats.length) {
        body += '<div class="sock-stats">' + it.stats.map(function (st) {
          return '<div class="sock-stat" title="' + esc(modLineLocal(st)) + '">' + hlNums(modLineLocal(st)) + '</div>';
        }).join('') + '</div>';
      }
      if (it.descr) body += '<div class="small sock-descr">' + esc(it.descr) + '</div>';
      return '<div class="sock-item">' +
        (it.icon ? '<img class="sock-icon" src="' + esc(it.icon) + '" alt="">' : '') +
        '<div class="sock-body">' +
          '<div class="sock-name">' + esc(it.name || it.baseType || '未知') +
            (it.rarity ? ' <span class="chip ' + rarityClass(it.rarity) + '">' + esc(it.rarity) + '</span>' : '') +
          '</div>' + body +
        '</div>' +
      '</div>';
    }).join('');
    return '<h4>插槽内的符文 / 宝石 <span class="mcount">' + arr.length + ' 件</span></h4>' +
      '<div class="sock-strip">' + chips + '</div>' +
      '<details class="sock-more"><summary>展开查看 ' + arr.length + ' 件符文 / 宝石的详细属性</summary>' + details + '</details>';
  }

  /* ---------- 仿游戏/交易站的物品提示框 ---------- */

  function rarityTheme(r) {
    var k = String(r || '');
    if (/传奇|傳奇|unique/i.test(k)) return { border: '#af6025', name: '#d3874b' };
    if (/稀有|rare/i.test(k)) return { border: '#7c6a2a', name: '#f5e56b' };
    if (/魔法|magic/i.test(k)) return { border: '#3f4f8a', name: '#8f9fff' };
    return { border: '#443d5c', name: '#d9d5e6' };
  }

  function tipValueHtml(text) {
    var s = String(text == null ? '' : text);
    var re = /[+-]?\d+(?:\.\d+)?%?/g;
    var out = '', last = 0, m;
    while ((m = re.exec(s))) {
      out += esc(s.slice(last, m.index)) + '<span class="tnum">' + esc(m[0]) + '</span>';
      last = m.index + m[0].length;
    }
    return out + esc(s.slice(last));
  }

  function tipPropsHtml(cleanProps, sockTxt) {
    var en = isEnLang();
    var rows = [];
    (cleanProps || []).forEach(function (p) {
      p = String(p || '').trim();
      if (!p) return;
      var i = p.indexOf(':');
      if (i === -1) return;
      var label = p.slice(0, i).trim();
      var value = p.slice(i + 1).trim();
      if (!label || !value) return;
      var info = STAT_INFO[label];
      var cn = en ? propLabelEn(label) : (info ? info[0] : label);
      var color = info ? info[1] : (STAT_INFO_CN[label] || '#ece6fb');
      rows.push('<div class="tp-row" style="--c:' + color + '"><span class="tp-k" title="' + esc(label) + '">' + esc(cn) + '</span><span class="tp-v">' + esc(value) + '</span></div>');
    });
    if (sockTxt) rows.push('<div class="tp-row tp-sock" style="--c:#a99cc9"><span class="tp-k">' + (en ? 'Socket' : '插槽') + '</span><span class="tp-v">' + esc(sockTxt) + '</span></div>');
    if (!rows.length) return '';
    return '<div class="tip-props">' + rows.join('') + '</div>';
  }

  var TIP_POS = {
    'pos-imp': ['tip-imp', '固有', 'Implicit'],
    'pos-pre': ['', '前缀', 'Prefix'],
    'pos-suf': ['', '后缀', 'Suffix'],
    'pos-rune': ['tip-rune', '符文', 'Rune'],
    'pos-ench': ['tip-ench', '附魔', 'Enchant'],
    'pos-desec': ['tip-desec', '亵渎', 'Desecrated'],
    'pos-frac': ['tip-frac', '破裂', 'Fractured'],
    'pos-craft': ['tip-craft', '工艺', 'Crafted'],
    'pos-unk': ['', '', '']
  };

  function tipModsHtml(s) {
    var aff = affOf(s).affixes;
    if (!aff.length) return '';
    var groups = {};
    aff.forEach(function (a) { (groups[a.kind] = groups[a.kind] || []).push(a); });
    var keys = EX.KIND_ORDER.filter(function (k) { return groups[k] && groups[k].length; });
    Object.keys(groups).forEach(function (k) { if (keys.indexOf(k) === -1) keys.push(k); });
    return keys.map(function (k, gi) {
      var lines = groups[k].map(function (a) {
        var styleCls = (TIP_POS[a.cls] || [''])[0] || '';
        var tagTxt = (isEnLang() ? (a.tagEn || a.posLabelEn) : (a.tagZh || a.posLabel)) || '';
        if (a.tier != null) tagTxt = (tagTxt ? tagTxt + ' ' : '') + 'T' + a.tier;
        var title = [affixLabel(a), a.name || '', a.tier != null ? 'T' + a.tier : '', (a.tags || []).map(tagLocal).join(' / '), (a.cats || []).map(function (c) { return EX.modCat(c).label; }).join(' / ')].filter(Boolean).join(' · ');
        /* T 级标签统一为朴素小字，不再按来源/等阶上色；T1 词条改为把词条里的数字标成亮金色 */
        var isT1 = a.tier != null && Number(a.tier) === 1;
        return '<div class="tmod ' + styleCls + (isT1 ? ' tmod-t1' : '') + '" title="' + esc(title) + '">' +
          '<span class="tmod-text" title="' + esc(modTitleLocal(a)) + '">' + tipValueHtml(modTextLocal(a)) + '</span>' +
          (tagTxt ? '<span class="tmod-meta">' + esc(tagTxt) + '</span>' : '') +
        '</div>';
      }).join('');
      return '<div class="tip-mods-group' + (gi ? ' sep-before' : '') + '">' + lines + '</div>';
    }).join('');
  }

  function reqsLocal(s) {
    var raw = s.rawItem || {};
    if (isEnLang()) {
      /* 英文界面优先用接口原始英文需求（Level / Strength / Dexterity / Intelligence） */
      if (Array.isArray(raw.requirements) && raw.requirements.length) {
        var out = [];
        raw.requirements.forEach(function (r) {
          if (!r || typeof r !== 'object') return;
          var nm = EX.cleanMarkup(String(r.name || '')).replace(/[:：]\s*$/, '').trim();
          var vals = Array.isArray(r.values) ? r.values.map(function (v) {
            return EX.cleanMarkup(Array.isArray(v) ? v[0] : v);
          }).filter(Boolean).join(' / ') : '';
          if (nm || vals) out.push((nm ? propLabelEn(nm) + ' ' : '') + vals);
        });
        if (out.length) return out;
      }
      var arr = Array.isArray(s.reqs) && s.reqs.length ? s.reqs : (EX.extractRequirements ? EX.extractRequirements(s.rawItem) : []);
      return arr.map(function (x) {
        var t = String(x == null ? '' : x);
        if (!hasCJK(t)) return t;
        var m = /^(等级|力量|敏捷|智力|精魂)\s*(.*)$/.exec(t.trim());
        if (m) return propLabelEn(m[1]) + (m[2] ? ' ' + m[2] : '');
        return EX.modEn ? EX.modEn(t) : t;
      });
    }
    return Array.isArray(s.reqs) && s.reqs.length ? s.reqs : (EX.extractRequirements ? EX.extractRequirements(raw) : []);
  }

  function grantedLocal(s) {
    var raw = s.rawItem || {};
    var arr = Array.isArray(s.granted) && s.granted.length ? s.granted : (EX.extractGrantedSkills ? EX.extractGrantedSkills(raw) : []);
    if (!isEnLang()) return arr;
    return arr.map(function (x) {
      var t = String(x == null ? '' : x);
      if (!hasCJK(t)) return t;
      return t.replace(/^(?:赋予技能|获得技能)\s*[:：]\s*/, 'Grants Skill: ')
        .replace(/等级\s*/g, 'Level ')
        .replace(/\s+/g, ' ').trim();
    });
  }

  /* ---------- 打开详情时按物品 ID 向后台补全词缀 T 级 ---------- */

  function needsTierEnrich(s) {
    var raw = s && s.rawItem;
    if (!raw || typeof raw !== 'object') return false;
    if (typeof raw.id !== 'string' || !raw.id) return false;
    if (s.tierTriedAt) return false;           // 后台已尝试过（成功或接口无 tier），不重复请求
    var keys = ['explicitMods', 'desecratedMods', 'fracturedMods', 'enchantMods'];
    var hasObj = false;
    for (var i = 0; i < keys.length; i++) {
      var arr = raw[keys[i]];
      if (!Array.isArray(arr)) continue;
      for (var j = 0; j < arr.length; j++) {
        var x = arr[j];
        if (!x || typeof x !== 'object') continue;
        if (!(x.description || x.text || x.mod)) continue;
        hasObj = true;
        if (Array.isArray(x.mods)) {
          for (var q = 0; q < x.mods.length; q++) {
            if (x.mods[q] && x.mods[q].tier != null) return false;
          }
        }
      }
    }
    return hasObj;
  }

  function refreshSalesAfterEnrich() {
    return store.get('sales').then(function (data) {
      if (Array.isArray(data.sales)) state.sales = data.sales;
      affCache = {};
      renderAll();
      if (currentDetailId && !$('detailOverlay').classList.contains('hidden')) openDetail(currentDetailId);
    }).catch(function () { /* ignore */ });
  }

  /* 兜底：后台 Service Worker 未重载（仍是旧版、不处理 enrichTiers）或后台请求失败时，
   * 由面板页自己请求交易站并合并写入本地存储；结果会随记录 rawItem 持久保存在本机。 */
  var tierLocalChain = Promise.resolve();

  function tierOriginCandidatesFor(s) {
    var page = (s && typeof s.page === 'string') ? s.page : '';
    var m = /^https?:\/\/([^\/]+)/i.exec(page);
    var host = m ? m[1].toLowerCase() : '';
    var list = [];
    if (host === 'poe.game.qq.com' || /(^|\.)pathofexile\.com$/.test(host) || /(^|\.)pathofexile2\.com$/.test(host)) list.push('https://' + host);
    if (host !== 'poe.game.qq.com' && list.indexOf('https://www.pathofexile.com') === -1) list.push('https://www.pathofexile.com');
    if (!list.length) list.push('https://www.pathofexile.com');
    return list;
  }

  function pageFetchTradeDetails(origin, ids) {
    var url = origin + '/api/trade2/fetch/' + ids.map(encodeURIComponent).join(',');
    return fetch(url, { headers: { 'Accept': 'application/json' }, cache: 'no-store', credentials: 'include' }).then(function (res) {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.json();
    }).then(function (json) {
      if (!json || !Array.isArray(json.result)) throw new Error('bad response');
      return json.result;
    });
  }

  function localEnrichTiers(ids) {
    var wanted = Array.isArray(ids) ? ids.map(String) : [];
    async function work() {
      var data = await store.get('sales');
      var sales = Array.isArray(data.sales) ? data.sales : [];
      var targets = sales.filter(function (s) {
        return s && wanted.indexOf(s.id) !== -1 && needsTierEnrich(s);
      });
      if (!targets.length) return { ok: true, updated: 0, checked: 0, matched: 0 };
      var details = {};
      var attempted = {};
      var lastErr = '';
      var groups = {};
      targets.forEach(function (s) {
        var origin = tierOriginCandidatesFor(s)[0];
        (groups[origin] = groups[origin] || []).push(s);
      });
      var origins = Object.keys(groups);
      for (var gi = 0; gi < origins.length; gi++) {
        var list = groups[origins[gi]];
        for (var i = 0; i < list.length; i += 8) {
          var batch = list.slice(i, i + 8);
          var itemIds = batch.map(function (s) { return s.rawItem.id; });
          var got = null;
          var cands = tierOriginCandidatesFor(batch[0]);
          for (var ci = 0; ci < cands.length && !got; ci++) {
            try { got = await pageFetchTradeDetails(cands[ci], itemIds); }
            catch (e) { lastErr = String(e && e.message || e); }
          }
          if (!got) continue;
          got.forEach(function (r) {
            if (!r || !r.item) return;
            var key = String(r.id || r.item.id || '');
            if (key) details[key] = r.item;
          });
          batch.forEach(function (s) { attempted[s.id] = 1; });
        }
      }
      var patch = {};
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
      /* 合并回最新存储，避免覆盖抓取/编辑期间写入的其他记录 */
      var fresh = await store.get('sales');
      var cur = Array.isArray(fresh.sales) ? fresh.sales : [];
      var updated = 0, matched = 0;
      cur.forEach(function (s) {
        var p = s && patch[s.id];
        if (!p) return;
        s.rawItem = p.rawItem;
        s.tierTriedAt = p.tierTriedAt;
        s.tierOk = p.tierOk;
        if (p.tierOk) matched++;
        updated++;
      });
      if (updated) await store.set({ sales: cur });
      return { ok: true, updated: updated, checked: checked, matched: matched, error: lastErr || undefined };
    }
    var p = tierLocalChain.then(work, work);
    tierLocalChain = p.then(function () {}, function () {});
    return p;
  }

  /* 优先交给后台补全；后台无响应（旧版 Service Worker）或失败时，面板自己抓取并写入本地 */
  function enrichTiersSmart(ids) {
    return new Promise(function (resolve) {
      var settled = false;
      function finish(resp) { if (settled) return; settled = true; resolve(resp); }
      function viaLocal() {
        localEnrichTiers(ids).then(finish, function (e) {
          finish({ ok: false, error: String(e && e.message || e) });
        });
      }
      try {
        chrome.runtime.sendMessage({ type: 'enrichTiers', ids: ids }, function (resp) {
          var err = chrome.runtime.lastError;
          if (err || !resp) { viaLocal(); return; }
          if (resp.ok && resp.updated) { finish(resp); return; }
          viaLocal();
        });
      } catch (e) { viaLocal(); }
    });
  }

  function enrichDetailTiers(s) {
    if (!s || !needsTierEnrich(s)) return;
    var reqId = s.id;
    if (tierReqId === reqId) return;
    tierReqId = reqId;
    enrichTiersSmart([reqId]).then(function (resp) {
      if (tierReqId === reqId) tierReqId = null;
      if (!resp || !resp.ok || !resp.updated) {
        var hint = $('tipHint');
        if (hint && currentDetailId === reqId) hint.textContent = '词缀等阶（T 级）暂时获取失败（网络或接口限制），稍后刷新页面会自动重试';
        return;
      }
      refreshSalesAfterEnrich();
    }, function () {
      if (tierReqId === reqId) tierReqId = null;
    });
  }

  /* 面板打开后自动分批把缺少词缀 T 级的记录交给后台补全（每批 24 个，后台再按 8 个请求），
   * 后台不可用时由面板直接抓取并写入本地；完成后刷新页面继续下一批，整页生命周期只自动跑一轮，
   * 请求失败/接口无等阶时停止，不反复重试。 */
  var prefetchRunning = false;
  var PREFETCH_BATCH = 24;
  var PREFETCH_GAP = 400;

  function runTierPrefetch() {
    if (prefetchRunning) return;
    var missing = state.sales.filter(function (s) { return needsTierEnrich(s); });
    if (!missing.length) return;
    missing.sort(function (a, b) { return (b.time || 0) - (a.time || 0); });
    var ids = missing.slice(0, PREFETCH_BATCH).map(function (s) { return s.id; });
    prefetchRunning = true;
    var done = function () { prefetchRunning = false; };
    enrichTiersSmart(ids).then(function (resp) {
      done();
      if (!resp || !resp.ok || !resp.updated) return;
      refreshSalesAfterEnrich().then(function () {
        if (!state.sales.some(function (s) { return needsTierEnrich(s); })) return;
        setTimeout(runTierPrefetch, PREFETCH_GAP);
      });
    }, done);
  }

  function prefetchTiers() {
    if (tierPrefetchStarted) return;
    tierPrefetchStarted = true;
    runTierPrefetch();
  }

  function openDetail(id) {
    var s = findSale(id);
    if (!s) return;
    currentDetailId = id;
    var ex = exOf(s);
    var icon = s.icon
      ? '<img class="detail-icon" src="' + esc(s.icon) + '" alt="">'
      : '<div class="detail-icon"></div>';
    var chips = '';
    if (s.rarity) chips += '<span class="chip ' + rarityClass(s.rarity) + '">' + esc(s.rarity) + '</span>';
    chips += '<span class="chip">' + esc(effCat(s)) + '</span>';
    if (s.corrupted) chips += '<span class="chip" style="color:#ff8f8f;border-color:#7a2e2e">已污染</span>';
    if (s.identified === false) chips += '<span class="chip">未鉴定</span>';
    if (s.stackSize != null) chips += '<span class="chip">堆叠 ' + esc(s.stackSize) + '</span>';
    if (s.quality) chips += '<span class="chip">品质 ' + esc(s.quality) + '</span>';

    var af = affOf(s);
    var catLine = af.cats.length
      ? '<div class="detail-cats"><span class="dc-label">词条分类</span>' + af.cats.map(function (c) {
          var m = EX.modCat(c.key);
          return '<span class="mcat" style="' + mcatStyle(m.color) + '">' + esc(c.label) + ' <b>×' + c.count + '</b></span>';
        }).join('') + '</div>'
      : '';

    var cleanProps = Array.isArray(s.props) ? s.props.map(function (p) { return EX.cleanMarkup(p); }).filter(Boolean) : [];
    var sockTxt = socketsLabel(s);

    var raw = s.rawItem || {};
    var socketedHtml = detailSocketedHtml(s);
    var reqArr = reqsLocal(s);
    var grantedArr = grantedLocal(s);
    var descrTxt = s.descr || (EX.cleanMarkup ? EX.cleanMarkup(raw.descrText || raw.secDescrText || '') : '');
    var flavourTxt = s.flavour || (EX.flavourText ? EX.flavourText(raw) : '');
    var noModHtml = s.identified === false
      ? '该物品在成交时是未鉴定状态，官方接口不会返回未鉴定物品的词缀；鉴定后重新同步才会显示完整词缀。'
      : '这条记录里没有词缀数据（可能是通货、材料、宝石等本来就没有词缀，或抓取时接口未返回词缀）。可以在游戏内对物品按 Ctrl+C 复制文本，再用「手动补录」补全。';

    /* —— 仿游戏提示框：基础属性 → 需求 → 词缀 → 赋予技能 → 说明 —— */
    var theme = rarityTheme(s.rarity);
    var tipParts = [];
    var tipProps = tipPropsHtml(cleanProps, sockTxt);
    if (tipProps) tipParts.push(tipProps);
    if (reqArr && reqArr.length) {
      tipParts.push((tipParts.length ? '<div class="tip-sep soft"></div>' : '') +
        '<div class="tip-req">' + (isEnLang() ? 'Requires: ' : '需求：') + reqArr.map(function (x) { return esc(x); }).join(' · ') + '</div>');
    }
    var tipMods = tipModsHtml(s);
    if (tipMods) {
      tipParts.push((tipParts.length ? '<div class="tip-sep"></div>' : '') + tipMods);
    } else {
      tipParts.push((tipParts.length ? '<div class="tip-sep"></div>' : '') + '<div class="tip-nomods">' + esc(noModHtml) + '</div>');
    }
    if (grantedArr && grantedArr.length) {
      var grantedShow = grantedArr.map(function (x) {
        return String(x == null ? '' : x).replace(/^(?:Grants Skill|赋予技能|获得技能)\s*[:：]\s*/i, '').trim();
      }).filter(Boolean);
      if (grantedShow.length) {
        tipParts.push('<div class="tip-sep"></div><div class="tip-grant"><span class="tp-k">' + (isEnLang() ? 'Grants Skill' : '赋予技能') + '</span> ' +
          grantedShow.map(function (x) { return esc(x); }).join(' · ') + '</div>');
      }
    }
    if (descrTxt || flavourTxt) {
      tipParts.push('<div class="tip-sep"></div>' +
        (descrTxt ? '<div class="tip-descr">' + esc(descrTxt) + '</div>' : '') +
        (flavourTxt ? '<div class="tip-flavour">' + esc(flavourTxt) + '</div>' : ''));
    }
    var tipHtml = '<div class="item-tip" style="--tb:' + theme.border + ';--tn:' + theme.name + '">' + tipParts.join('') + '</div>';

    var dealHtml = '<div class="detail-deal">' +
      '<div class="deal-price">' + currIconHtml(s.price && s.price.currency) + '<span>' + esc(EX.fmtPrice(s.price)) + '</span></div>' +
      (ex != null && EX.normCurrency((s.price && s.price.currency) || '') !== 'divine'
        ? '<div class="deal-sub">≈ ' + esc(fmtDivFromEx(ex)) + ' 神圣石</div>' : '') +
      '<div class="deal-time">' + (s.time ? esc(fmtTime(s.time)) : '未知时间') + '</div>' +
      '</div>';

    var metaChips = [
      ['赛季', seasonLabel(seasonOf(s))],
      ['来源', s.source === 'manual' ? '手动补录' : '自动抓取'],
      ['基底', s.baseType || '—'],
      ['物品等级', s.ilvl != null ? String(s.ilvl) : '—'],
      ['买家', s.buyer || '—']
    ];
    if (s.note) metaChips.push(['备注', s.note]);
    var metaStrip = '<div class="meta-strip">' + metaChips.map(function (m) {
      return '<span class="meta-chip"><span class="mk">' + esc(m[0]) + '</span><span class="mv">' + esc(m[1]) + '</span></span>';
    }).join('') + '</div>';

    var optCats = allDetailCats();
    EX.CATEGORIES.forEach(function (c) { if (optCats.indexOf(c) === -1) optCats.push(c); });
    var catOptions = '<option value="">自动（当前：' + esc(effCat(s)) + '）</option>' +
      optCats.map(function (c) { return '<option value="' + esc(c) + '"' + (s.catOverride === c ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('');

    var html = '' +
      '<div class="detail-top">' + icon +
        '<div class="detail-title"><h3>' + esc(s.name || s.typeLine) + '</h3>' +
        '<div class="tl">' + esc(s.typeLine || '') + '</div>' +
        '<div class="detail-chips">' + chips + '</div>' +
        catLine +
      '</div>' +
        dealHtml +
      '</div>' +
      tipHtml +
      '<div class="tip-hint" id="tipHint">' + (needsTierEnrich(s)
        ? '正在从交易站补全词缀等阶（T 级：前缀/后缀），完成后自动刷新…'
        : '鼠标悬停在词缀上可查看前缀/后缀、词缀名、等阶与词条分类') + '</div>' +
      socketedHtml +
      priceGuideHtml(s) +
      '<h4>交易信息</h4>' +
      metaStrip +
      '<details class="raw-details"><summary>原始数据 (JSON)</summary><pre>' + esc(JSON.stringify(s.rawItem || {}, null, 2)) + '</pre></details>' +
      '<h4>编辑 / 修正</h4>' +
      '<div class="edit-grid">' +
        '<label class="field"><span>成交价</span><input id="edAmount" type="number" step="any" min="0" value="' + esc(s.price ? s.price.amount : '') + '"></label>' +
        '<label class="field"><span>通货</span><input id="edCurrency" list="curList" value="' + esc(s.price ? s.price.currency : '') + '"></label>' +
        '<label class="field"><span>成交时间</span><input id="edTime" type="datetime-local" value="' + (s.time ? toLocalInput(s.time) : '') + '"></label>' +
        '<label class="field"><span>赛季</span><input id="edSeason" type="text" list="seasonList" value="' + esc(seasonOf(s)) + '"></label>' +
        '<label class="field"><span>分类</span><select id="edCat">' + catOptions + '</select></label>' +
        '<label class="field"><span>买家</span><input id="edBuyer" type="text" value="' + esc(s.buyer || '') + '"></label>' +
        '<label class="field"><span>备注</span><input id="edNote" type="text" value="' + esc(s.note || '') + '"></label>' +
      '</div>' +
      '<div class="detail-actions">' +
        '<div><button class="btn ghost danger" id="edDelete">删除记录</button> ' +
        '<button class="btn ghost" id="edCopy">复制物品文本</button></div>' +
        '<div><button class="btn ghost" data-close="detailOverlay">关闭</button> ' +
        '<button class="btn primary" id="edSave">保存修改</button></div>' +
      '</div>';

    $('detailBody').innerHTML = html;
    $('detailOverlay').classList.remove('hidden');
    if (I18N) I18N.apply();
    $('edSave').addEventListener('click', saveDetail);
    $('edDelete').addEventListener('click', deleteDetail);
    $('edCopy').addEventListener('click', function () {
      var btn = $('edCopy');
      var txt = EX.buildItemText ? EX.buildItemText(s) : '';
      function done() {
        var old = btn.textContent;
        btn.textContent = '已复制 ✓';
        setTimeout(function () { if (btn) btn.textContent = old; }, 1200);
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(txt).then(done, function () { fallbackCopy(txt); done(); });
      } else {
        fallbackCopy(txt); done();
      }
    });
    /* 旧记录没有 T 级数据：打开详情时自动拉取交易站详情补全并重绘 */
    enrichDetailTiers(s);
  }

  function fallbackCopy(txt) {
    try {
      var ta = document.createElement('textarea');
      ta.value = txt;
      ta.style.cssText = 'position:fixed;left:-9999px;top:0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    } catch (e) { /* ignore */ }
  }

  function closeDetail() {
    $('detailOverlay').classList.add('hidden');
    currentDetailId = null;
  }

  function saveDetail() {
    var s = findSale(currentDetailId);
    if (!s) return;
    var amt = parseFloat($('edAmount').value);
    if (!isFinite(amt) || amt < 0) { alert('请填写有效的成交价'); return; }
    s.price = { amount: amt, currency: EX.normCurrency($('edCurrency').value || (s.price && s.price.currency) || 'divine') };
    var tv = $('edTime').value;
    if (tv) {
      var t = new Date(tv).getTime();
      if (!isNaN(t)) s.time = t;
    }
    var cat = $('edCat').value;
    if (cat) s.catOverride = cat; else delete s.catOverride;
    if ($('edSeason')) {
      var sea = $('edSeason').value.trim();
      s.season = sea || state.settings.currentSeason || DEFAULT_SEASON;
      s.seasonManual = true;
    }
    s.buyer = $('edBuyer').value.trim();
    s.note = $('edNote').value.trim();
    saveSales();
    closeDetail();
  }

  function deleteDetail() {
    var s = findSale(currentDetailId);
    if (!s) return;
    if (!confirm('确定删除这条记录？\n\n' + (s.name || s.typeLine) + ' · ' + EX.fmtPrice(s.price) + '\n\n删除后不可恢复（除非你有备份）。')) return;
    deletedIds[currentDetailId] = 1;
    state.sales = state.sales.filter(function (x) { return x.id !== currentDetailId; });
    saveSales();
    closeDetail();
  }

  /* ================= 手动补录 ================= */

  function fillCatSelect(sel) {
    sel.innerHTML = '<option value="">自动识别</option>' + EX.CATEGORIES.map(function (c) {
      return '<option value="' + esc(c) + '">' + esc(c) + '</option>';
    }).join('');
  }

  /* 依据账本内同类成交估算当前输入物品的参考价，显示在「手动补录」弹窗里 */
  function refreshAddPriceHint() {
    var box = $('addPriceHint');
    if (!box) return;
    box.classList.add('hidden');
    box.innerHTML = '';
    var text = ($('addText') && $('addText').value) || '';
    if (!text.trim()) return;
    /* 必须像游戏里复制出来的物品文本（或交易站物品 JSON），避免把随手输入当成装备去估价 */
    if (!/稀有度\s*[:：]|Rarity\s*[:：]|物品类别\s*[:：]|Item Class\s*[:：]|"explicitMods"|"typeLine"/i.test(text)) return;
    var item = null;
    try { item = EX.parseItemText(text); } catch (e) { item = null; }
    if (!item || !(item.typeLine || item.name)) return;
    var season = ($('addSeason') && $('addSeason').value.trim()) || state.settings.currentSeason || DEFAULT_SEASON;
    var rec = null;
    try {
      rec = EX.normalizeRecord({ item: item, price: { amount: 1, currency: 'divine' } }, { source: 'manual', time: Date.now(), season: season, id: '__draft__' });
    } catch (e) { rec = null; }
    if (!rec) return;
    rec.season = season;
    var est = null;
    try { est = priceEstimate(rec, { excludeId: '__draft__' }); } catch (e) { est = null; }
    /* 清理临时草稿的特征缓存，避免占用内存或串数据 */
    delete affCache['__draft__']; delete priceFeatCache['__draft__']; delete detailCatCache['__draft__'];
    var en = isEnLang();
    box.classList.remove('hidden');
    if (!est) {
      box.innerHTML = '<span class="ph-none">' + (en ? 'No comparable sales in your ledger yet — no reference price.' : '账本里暂无同类成交，暂时给不出参考价。') + '</span>';
      return;
    }
    box.innerHTML = '<span class="ph-main">' + (en ? 'Reference price: ' : '参考定价：') + '<b>≈ ' + esc(fmtPriceFromEx(est.ex)) + '</b></span>' +
      '<span class="ph-sub">' + (en ? 'range ' : '区间 ') + esc(fmtPriceFromEx(est.loEx)) + ' – ' + esc(fmtPriceFromEx(est.hiEx)) +
      ' · ' + est.n + (en ? ' similar sales · confidence ' : ' 条同类成交 · 可信度 ') + esc(confText(est.conf)) + '</span>' +
      '<button type="button" class="btn ghost ph-fill" id="addPriceFill">' + (en ? 'Use this price' : '填入参考价') + '</button>';
    var fill = priceFill(est.ex);
    var btn = $('addPriceFill');
    if (btn) btn.addEventListener('click', function () {
      if ($('addAmount')) $('addAmount').value = fill.amount;
      if ($('addCurrency')) $('addCurrency').value = fill.currency;
    });
  }

  function openAdd() {
    $('addText').value = '';
    $('addAmount').value = '';
    $('addCurrency').value = 'divine';
    $('addTime').value = toLocalInput(Date.now());
    $('addNote').value = '';
    if ($('addSeason')) $('addSeason').value = state.settings.currentSeason || DEFAULT_SEASON;
    if ($('addPriceHint')) { $('addPriceHint').classList.add('hidden'); $('addPriceHint').innerHTML = ''; }
    fillCatSelect($('addCat'));
    $('addOverlay').classList.remove('hidden');
    if (I18N) I18N.apply();
    setTimeout(function () { $('addText').focus(); }, 50);
  }

  async function saveAdd() {
    var text = $('addText').value;
    if (!text || !text.trim()) { alert('请先粘贴物品文本（游戏内 Ctrl+C）。'); return; }
    var item = EX.parseItemText(text);
    if (!item || !(item.typeLine || item.name)) {
      alert('没能从文本中识别出物品。\n请确认粘贴的是游戏内把鼠标悬停在物品上按 Ctrl+C 复制的完整文本，或交易站物品 JSON。');
      return;
    }
    var amt = parseFloat($('addAmount').value);
    if (!isFinite(amt) || amt < 0) { alert('请填写有效的成交价。'); return; }
    var cur = EX.normCurrency($('addCurrency').value || 'divine');
    var timeVal = $('addTime').value;
    var timeMs = timeVal ? new Date(timeVal).getTime() : Date.now();
    if (isNaN(timeMs)) timeMs = Date.now();
    var cat = $('addCat').value;
    var note = $('addNote').value.trim();

    var rec = EX.normalizeRecord(
      { item: item, price: { amount: amt, currency: cur } },
      {
        source: 'manual',
        time: timeMs,
        note: note,
        id: 'manual:' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8),
        catOverride: cat || undefined
      }
    );
    if (!rec) { alert('生成记录失败：物品文本里缺少必要字段。'); return; }
    var addSeason = $('addSeason') ? $('addSeason').value.trim() : '';
    rec.season = addSeason || state.settings.currentSeason || DEFAULT_SEASON;
    state.sales.push(rec);
    if (filters.season && filters.season !== rec.season) filters.season = '';
    await saveSales();
    $('addOverlay').classList.add('hidden');
  }

  /* ================= 导入导出 ================= */

  function download(name, content, mime) {
    var blob = new Blob([content], { type: mime || 'application/octet-stream' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); if (a.parentNode) a.parentNode.removeChild(a); }, 800);
  }

  function stamp() {
    var d = new Date();
    return d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate()) + '-' + pad2(d.getHours()) + pad2(d.getMinutes());
  }

  function csvCell(v) {
    return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
  }

  function exportCsv() {
    if (!state.sales.length) { alert('还没有记录可以导出。'); return; }
    var list = state.sales.slice().sort(function (a, b) { return (b.time || 0) - (a.time || 0); });
    var headers = ['成交时间', '赛季', '分类', '稀有度', '名称', '基底', '物品等级', '品质', '成交价', '通货', '折合' + baseLabel(), '折合神圣石', '来源', '买家', '备注', '词条分类', '词缀'];
    if (I18N) headers = headers.map(function (h) { return I18N.text(h); });
    var lines = [headers.map(csvCell).join(',')];
    list.forEach(function (s) {
      var ex = exOf(s);
      var affText = affOf(s).cats.map(function (c) {
        return (I18N ? I18N.text(c.label) : c.label) + '×' + c.count;
      }).join(' ');
      lines.push([
        s.time ? fmtTime(s.time) : '',
        seasonOf(s),
        I18N ? I18N.text(effCat(s)) : effCat(s),
        I18N ? I18N.text(s.rarity || '') : (s.rarity || ''),
        s.name || '',
        s.baseType || '',
        s.ilvl != null ? s.ilvl : '',
        s.quality || '',
        s.price ? s.price.amount : '',
        s.price ? s.price.currency : '',
        ex != null ? Math.round(ex * 100) / 100 : '',
        ex != null ? Math.round(ex / divRate() * 10000) / 10000 : '',
        s.source === 'manual' ? (I18N ? I18N.text('手动') : '手动') : (I18N ? I18N.text('自动') : '自动'),
        s.buyer || '',
        s.note || '',
        affText,
        allModsLocalText(s).join(' | ')
      ].map(csvCell).join(','));
    });
    download('poe2-sales-' + stamp() + '.csv', '\ufeff' + lines.join('\r\n'), 'text/csv;charset=utf-8');
  }

  function exportJson() {
    var list = state.sales.slice().sort(function (a, b) { return (b.time || 0) - (a.time || 0); });
    var payload = { app: 'poe2-sales-ledger', format: 1, exportedAt: new Date().toISOString(), settings: state.settings, sales: list };
    download('poe2-sales-backup-' + stamp() + '.json', JSON.stringify(payload, null, 2), 'application/json');
  }

  function importJsonFile(file) {
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var j = JSON.parse(String(reader.result));
        var arr = Array.isArray(j) ? j : (j && Array.isArray(j.sales) ? j.sales : null);
        if (!arr) { alert('文件格式不对：找不到 sales 数组。'); return; }
        var map = {};
        state.sales.forEach(function (s) { map[s.id] = s; });
        var added = 0, skipped = 0;
        arr.forEach(function (s) {
          if (!s || !s.id || !s.price) { skipped++; return; }
          if (map[s.id]) { skipped++; return; }
          if (typeof s.season !== 'string' || !s.season.trim()) s.season = state.settings.currentSeason || DEFAULT_SEASON;
          else s.season = s.season.trim();
          map[s.id] = s;
          added++;
        });
        state.sales = Object.keys(map).map(function (k) { return map[k]; });
        saveSales().then(function () {
          alert('导入完成：新增 ' + added + ' 条，跳过重复/无效 ' + skipped + ' 条。');
        });
      } catch (e) {
        alert('导入失败：' + (e && e.message || e));
      }
    };
    reader.readAsText(file, 'utf-8');
  }

  function exportDiag() {
    if (!state.diag.length) { alert('目前没有诊断样本。\n诊断样本只在「打开了 History 页面、但扩展没识别出卖单」时才会自动留下。'); return; }
    var payload = {
      app: 'poe2-sales-ledger', kind: 'diagnostics',
      exportedAt: new Date().toISOString(),
      salesCount: state.sales.length,
      userAgent: navigator.userAgent,
      diag: state.diag
    };
    download('poe2-ledger-diag-' + stamp() + '.json', JSON.stringify(payload, null, 2), 'application/json');
  }

  /* ================= 设置 ================= */

  function syncServerUI() {
    var sel = $('serverSel');
    var v = sel ? sel.value : 'auto';
    var cn = v === 'cn' || (v === 'auto' && effServer() === 'cn');
    var ar = $('autoRate');
    if (ar) ar.disabled = cn;
    var hint = $('serverHint');
    if (hint) hint.textContent = cn
      ? '腾讯国服：汇率来自国服交易站，与 poe.ninja 不通用，请手动填写并保存；自动更新汇率已停用。'
      : '国际服：打开账本时会通过 poe.ninja 自动更新当前赛季汇率（可取消勾选改为手动）。';
    var btn = $('btnRateNow');
    if (btn) btn.disabled = cn;
  }

  function openSettings() {
    if ($('langSel')) $('langSel').value = state.settings.lang === 'en' ? 'en' : 'zh';
    if ($('serverSel')) $('serverSel').value = state.settings.server || 'auto';
    if ($('seasonCurrent')) $('seasonCurrent').value = state.settings.currentSeason || DEFAULT_SEASON;
    $('rateDivine').value = state.settings.rates.divine != null ? state.settings.rates.divine : 170;
    $('rateChaos').value = state.settings.rates.chaos != null ? state.settings.rates.chaos : 8;
    $('autoRate').checked = state.settings.autoRate !== false;
    syncServerUI();
    var m = state.settings.rateMeta;
    if (m && m.updatedAt) {
      $('rateStatus').textContent = '上次更新：' + rateStamp(m.updatedAt) + ' · ' + (m.league || '') + ' · 1 神圣石 ≈ ' + fmtRate(state.settings.rates.divine) + ' 崇高石';
    } else {
      $('rateStatus').textContent = '尚未自动更新，当前汇率 1 神圣石 = ' + fmtRate(state.settings.rates.divine) + ' 崇高石';
    }
    $('rateStatus').className = 'rate-status';
    $('diagInfo').textContent = '已缓存的诊断样本：' + state.diag.length + ' 条';
    $('settingsOverlay').classList.remove('hidden');
    if (I18N) I18N.apply();
  }

  async function saveSettingsClick() {
    var rd = parseFloat($('rateDivine').value);
    var rc = parseFloat($('rateChaos').value);
    if (!isFinite(rd) || rd <= 0 || !isFinite(rc) || rc <= 0) { alert('汇率需要是大于 0 的数字。'); return; }
    var g = effGame();
    var nextRates = g === 'poe1'
      ? normalizeRates('poe1', { divine: rd, exalted: rc, chaos: 1 })
      : normalizeRates('poe2', { divine: rd, chaos: rc, exalted: 1 });
    state.settings.rates = nextRates;
    var rb = Object.assign({}, state.settings.ratesByGame || {});
    rb[g] = nextRates;
    state.settings.ratesByGame = rb;
    state.settings.ratesGame = g;
    state.settings.autoRate = !!$('autoRate').checked;
    if ($('serverSel')) state.settings.server = $('serverSel').value || 'auto';
    var prevLang = state.settings.lang === 'en' ? 'en' : 'zh';
    if ($('langSel')) state.settings.lang = $('langSel').value === 'en' ? 'en' : 'zh';
    var prevSeason = state.settings.currentSeason || DEFAULT_SEASON;
    if ($('seasonCurrent')) {
      var sc = $('seasonCurrent').value.trim();
      if (!sc) { alert('当前赛季不能为空。'); return; }
      state.settings.currentSeason = sc;
      /* 改了当前赛季，默认视图跟随切到新赛季 */
      if (sc !== prevSeason) filters.season = sc;
    }
    await saveSettings();
    $('settingsOverlay').classList.add('hidden');
    if (state.settings.lang !== prevLang) {
      if (I18N) I18N.setLang(state.settings.lang);
      updateLangUI();
    }
    renderAll();
  }

  async function clearAll() {
    if (!state.sales.length) { alert('当前没有记录。'); return; }
    if (!confirm('确定清空全部 ' + state.sales.length + ' 条成交记录？\n建议先「导出 JSON」备份。')) return;
    if (!confirm('再次确认：清空后不可恢复！')) return;
    state.sales = [];
    await store.set({ sales: [], unseenCount: 0 });
    renderAll();
    $('settingsOverlay').classList.add('hidden');
  }

  /* ================= 事件绑定 ================= */

  function bindEvents() {
    $('btnAdd').addEventListener('click', openAdd);
    if ($('btnUpdate')) $('btnUpdate').addEventListener('click', updateDataNow);
    if ($('btnLang')) $('btnLang').addEventListener('click', function () {
      changeLang(state.settings.lang === 'en' ? 'zh' : 'en', true);
    });
    $('addSave').addEventListener('click', saveAdd);
    var addTextEl = $('addText');
    var addHintTmr = null;
    function queueAddPriceHint() {
      clearTimeout(addHintTmr);
      addHintTmr = setTimeout(refreshAddPriceHint, 180);
    }
    if (addTextEl) addTextEl.addEventListener('input', queueAddPriceHint);
    if ($('addSeason')) $('addSeason').addEventListener('input', queueAddPriceHint);
    $('btnExportCsv').addEventListener('click', exportCsv);
    $('btnExportJson').addEventListener('click', exportJson);
    $('btnSettings').addEventListener('click', openSettings);
    if ($('serverSel')) $('serverSel').addEventListener('change', syncServerUI);
    $('settingsSave').addEventListener('click', saveSettingsClick);
    $('btnRateNow').addEventListener('click', function () { refreshRates(true); });
    $('btnClear').addEventListener('click', clearAll);
    $('btnDiag').addEventListener('click', exportDiag);

    $('btnImport').addEventListener('click', function () { $('fileImport').click(); });
    $('fileImport').addEventListener('change', function (ev) {
      var f = ev.target.files && ev.target.files[0];
      if (f) importJsonFile(f);
      ev.target.value = '';
    });

    var fq = $('fq');
    var tmr = null;
    fq.addEventListener('input', function () {
      clearTimeout(tmr);
      tmr = setTimeout(function () {
        filters.q = fq.value || '';
        renderTable();
      }, 120);
    });
    $('fcat').addEventListener('change', function () { setCatFilter(this.value, false); });
    $('fcatClear').addEventListener('click', function (ev) {
      ev.preventDefault();
      ev.stopPropagation();
      setCatFilter('', false);
    });
    var cmode = $('catMode');
    if (cmode) cmode.addEventListener('click', function (ev) {
      var b = ev.target && ev.target.closest ? ev.target.closest('button[data-metric]') : null;
      if (!b) return;
      var m = b.getAttribute('data-metric') === 'value' ? 'value' : 'count';
      if (m === catMetric) return;
      catMetric = m;
      [].forEach.call(cmode.querySelectorAll('button[data-metric]'), function (x) {
        var on = x === b;
        x.classList.toggle('on', on);
        x.setAttribute('aria-selected', on ? 'true' : 'false');
      });
      renderCatBars();
    });
    $('fcur').addEventListener('change', function () { filters.cur = this.value; renderTable(); });
    $('frange').addEventListener('change', function () { filters.range = this.value; renderTable(); });
    $('fsort').addEventListener('change', function () { filters.sort = this.value; renderTable(); });
    var headEl = document.querySelector('#salesTable thead');
    if (headEl) headEl.addEventListener('click', function (ev) {
      var th = ev.target.closest ? ev.target.closest('th.sortable') : null;
      if (!th) return;
      var k = th.getAttribute('data-sortkey');
      if (k === 'price') filters.sort = (filters.sort === 'price_desc') ? 'price_asc' : 'price_desc';
      else filters.sort = (filters.sort === 'time_desc') ? 'time_asc' : 'time_desc';
      var fs = $('fsort');
      if (fs) fs.value = filters.sort;
      renderTable();
    });
    $('fmod').addEventListener('change', function () { filters.fmod = this.value; renderTable(); });

    $('viewTabs').addEventListener('click', function (ev) {
      var b = ev.target.closest ? ev.target.closest('[data-view]') : null;
      if (b) setView(b.getAttribute('data-view'));
    });
    $('modChips').addEventListener('click', function (ev) {
      var b = ev.target.closest ? ev.target.closest('[data-modcat]') : null;
      if (!b) return;
      filters.modCat = b.getAttribute('data-modcat') || '';
      renderModsView();
    });
    $('modSections').addEventListener('click', function (ev) {
      var exBtn = ev.target.closest ? ev.target.closest('[data-expand-cat]') : null;
      if (exBtn) {
        var k = exBtn.getAttribute('data-expand-cat');
        expandedCats[k] = !expandedCats[k];
        renderModsView();
        return;
      }
      var row = ev.target.closest ? ev.target.closest('.mrow[data-id]') : null;
      if (row) openDetail(row.getAttribute('data-id'));
    });
    var mqEl = $('mq');
    var mtmr = null;
    mqEl.addEventListener('input', function () {
      clearTimeout(mtmr);
      mtmr = setTimeout(function () { filters.mq = mqEl.value || ''; renderModsView(); }, 120);
    });

    /* 参考定价里点击对比成交 → 打开那条成交的详情 */
    if ($('detailBody')) $('detailBody').addEventListener('click', function (ev) {
      var b = ev.target.closest ? ev.target.closest('[data-open-id]') : null;
      if (!b) return;
      var cid = b.getAttribute('data-open-id');
      if (cid && cid !== currentDetailId) openDetail(cid);
    });

    $('tbody').addEventListener('click', function (ev) {
      var tag = ev.target.closest ? ev.target.closest('[data-cat-filter]') : null;
      if (tag) {
        setCatFilter(tag.getAttribute('data-cat-filter') || '', true);
        return;
      }
      var tr = ev.target.closest ? ev.target.closest('tr[data-id]') : null;
      if (tr) openDetail(tr.getAttribute('data-id'));
    });

    document.addEventListener('click', function (ev) {
      var c = ev.target.closest ? ev.target.closest('[data-close]') : null;
      if (c) {
        var ov = $(c.getAttribute('data-close'));
        if (ov) ov.classList.add('hidden');
        if (c.getAttribute('data-close') === 'detailOverlay') currentDetailId = null;
      }
      if (ev.target && ev.target.classList && ev.target.classList.contains('overlay')) {
        ev.target.classList.add('hidden');
        if (ev.target.id === 'detailOverlay') currentDetailId = null;
      }
    });

    document.addEventListener('error', function (ev) {
      var t = ev.target;
      if (t && t.tagName === 'IMG') {
        if (t.classList.contains('item-icon')) {
          var sp = document.createElement('span');
          sp.className = 'item-icon placeholder';
          sp.textContent = '◆';
          if (t.parentNode) t.parentNode.replaceChild(sp, t);
        } else if (t.classList.contains('detail-icon')) {
          var dp = document.createElement('div');
          dp.className = 'detail-icon placeholder';
          dp.textContent = '◆';
          if (t.parentNode) t.parentNode.replaceChild(dp, t);
        } else if (t.classList.contains('sock-icon') || t.classList.contains('sock-chip-icon')) {
          var cp = document.createElement('span');
          cp.className = t.className + ' placeholder';
          cp.textContent = '◆';
          if (t.parentNode) t.parentNode.replaceChild(cp, t);
        }
      }
    }, true);

    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape') {
        var overlays = document.querySelectorAll('.overlay:not(.hidden)');
        if (overlays.length) {
          var top = overlays[overlays.length - 1];
          top.classList.add('hidden');
          if (top.id === 'detailOverlay') currentDetailId = null;
        }
      }
    });

    chrome.storage.onChanged.addListener(function (changes, area) {
      if (area !== 'local') return;
      if (changes.sales || changes.settings || changes.diag) {
        load().then(function () {
          chrome.runtime.sendMessage({ type: 'seen' }, function () { void chrome.runtime.lastError; });
        });
      }
    });
  }

  /* ================= 启动 ================= */

  bindEvents();
  load();
  chrome.runtime.sendMessage({ type: 'seen' }, function () { void chrome.runtime.lastError; });
  // 打开账本时如果正好有新同步，也清掉角标
  setTimeout(function () {
    chrome.runtime.sendMessage({ type: 'seen' }, function () { void chrome.runtime.lastError; });
  }, 800);
})();
