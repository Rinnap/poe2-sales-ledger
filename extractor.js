/* PoE2 售出账本 — 共享提取 / 规范化工具（内容脚本与账本页面共用，无依赖） */
(function (root) {
  'use strict';

  var CATEGORIES = ['武器', '防具', '首饰', '药剂', '护符', '珠宝', '宝石', '符文/核心', '地图/碑牌', '命运卡', '通货', '其他'];

  var CURRENCY_ZH = {
    divine: '神圣石', exalted: '崇高石', chaos: '混沌石', mirror: '卡兰德的魔镜',
    alch: '点金石', alchemy: '点金石', vaal: '瓦尔宝珠', regal: '富豪石',
    aug: '增幅石', augmentation: '增幅石', transmute: '蜕变石', transmutation: '蜕变石',
    alt: '改造石', alteration: '改造石', annul: '剥离石', annulment: '剥离石',
    chance: '机会石', ancient: '远古石', fracturing: '分裂石', fracture: '分裂石',
    hinekoraslock: '海涅科拉之锁', gold: '金币', ex: '崇高石', div: '神圣石', c: '混沌石',
    'greater-orb-of-transmutation': '高级蜕变石', 'perfect-orb-of-transmutation': '完美蜕变石',
    'greater-orb-of-augmentation': '高级增幅石', 'perfect-orb-of-augmentation': '完美增幅石',
    'greater-chaos-orb': '高级混沌石', 'perfect-chaos-orb': '完美混沌石',
    'greater-regal-orb': '高级富豪石', 'perfect-regal-orb': '完美富豪石',
    'greater-exalted-orb': '高级崇高石', 'perfect-exalted-orb': '完美崇高石',
    'lesser-jewellers-orb': '低等工匠石', 'greater-jewellers-orb': '高等工匠石', 'perfect-jewellers-orb': '完美工匠石',
    /* PoE1 常见通货 id */
    fusing: '链接石', fuse: '链接石', jewellers: '工匠石', scour: '重铸石', chrome: '幻色石',
    gcp: '宝石匠的棱镜', blessed: '祝福石', regret: '后悔石', chisel: '制图钉',
    wisdom: '智慧卷轴', portal: '传送卷轴', whetstone: '磨刀石', scrap: '护甲片', bauble: '玻璃弹珠',
    sacred: '圣化石', 'fracturing-orb': '分裂石', 'ancient-orb': '远古石', eternal: '永恒宝珠',
    'orb-of-unmaking': '涂油清除卷', 'awakeners-orb': '觉醒者之石', 'mavens-orb': '统治宝珠',
    'sacred-orb': '圣化石', 'enkindling-orb': '附染石', 'instilling-orb': '灌注石',
    'tainted-chaos-orb': '污染的混沌石', 'veiled-chaos-orb': '迷雾混沌石', 'veiled-exalted-orb': '迷雾崇高石'
  };

  /* 国服（腾讯）通货名称为中文，统一归一到内部 id */
  var CN_CURRENCY = {
    '神圣石': 'divine', '崇高石': 'exalted', '混沌石': 'chaos', '卡兰德的魔镜': 'mirror', '卡兰德拉之镜': 'mirror',
    '点金石': 'alch', '瓦尔宝珠': 'vaal', '富豪石': 'regal', '增幅石': 'aug', '蜕变石': 'transmute',
    '剥离石': 'annul', '机会石': 'chance', '远古石': 'ancient', '分裂石': 'fracturing', '分裂宝珠': 'fracturing',
    '低等工匠石': 'lesser-jewellers-orb', '高等工匠石': 'greater-jewellers-orb', '完美工匠石': 'perfect-jewellers-orb',
    '高级混沌石': 'greater-chaos-orb', '完美混沌石': 'perfect-chaos-orb',
    '高级崇高石': 'greater-exalted-orb', '完美崇高石': 'perfect-exalted-orb',
    '金币': 'gold',
    /* PoE1 国服通货名 */
    '链接石': 'fusing', '工匠石': 'jewellers', '重铸石': 'scour', '幻色石': 'chrome',
    '宝石匠的棱镜': 'gcp', '祝福石': 'blessed', '后悔石': 'regret', '制图钉': 'chisel',
    '智慧卷轴': 'wisdom', '传送卷轴': 'portal', '磨刀石': 'whetstone', '护甲片': 'scrap',
    '玻璃弹珠': 'bauble', '圣化石': 'sacred', '觉醒者之石': 'awakeners-orb', '统治宝珠': 'mavens-orb'
  };

  function hasCJK(s) { return /[\u3400-\u9fff]/.test(String(s == null ? '' : s)); }

  /* 国服高级剪贴板会在数值后附带范围注释：19(18-22)% / 22(23-21)% / 15(15)，显示时只保留实际值 */
  function zhCleanRanges(s) {
    return String(s == null ? '' : s)
      .replace(/(\d+(?:\.\d+)?)\s*[（(]\s*\d+(?:\.\d+)?(?:\s*[-–—~～]\s*\d+(?:\.\d+)?)?\s*[)）]/g, '$1')
      .replace(/\s*\((?:rune|crafted|desecrated|fractured)\)\s*$/i, '')
      .trim();
  }

  var RARITY_FRAME = { 0: '普通', 1: '魔法', 2: '稀有', 3: '传奇', 4: '宝石', 5: '通货', 6: '命运卡' };
  var RARITY_WORD = {
    normal: '普通', magic: '魔法', rare: '稀有', unique: '传奇', gem: '宝石',
    currency: '通货', divination: '命运卡', 'divination card': '命运卡',
    '普通': '普通', '一般': '普通', '魔法': '魔法', '稀有': '稀有', '傳奇': '传奇', '传奇': '传奇', '传奇装备': '传奇',
    '传奇（烫金）': '传奇', '传奇(烫金)': '传奇', '唯一': '传奇', '寶石': '宝石', '宝石': '宝石', '通貨': '通货', '通货': '通货', '命运卡': '命运卡'
  };

  function isObj(x) { return x !== null && typeof x === 'object' && !Array.isArray(x); }

  function fnv(str) {
    str = String(str);
    var h = 0x811c9dc5;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = (h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24))) >>> 0;
    }
    return ('00000000' + h.toString(16)).slice(-8);
  }

  function parseTime(v) {
    if (v == null || v === '') return 0;
    if (typeof v === 'number') {
      if (!isFinite(v) || v <= 0) return 0;
      return v < 1e11 ? Math.round(v * 1000) : Math.round(v);
    }
    var s = String(v).trim();
    if (/^\d+(\.\d+)?$/.test(s)) {
      var n = parseFloat(s);
      if (!isFinite(n) || n <= 0) return 0;
      return n < 1e11 ? Math.round(n * 1000) : Math.round(n);
    }
    var t = Date.parse(s);
    return isNaN(t) ? 0 : t;
  }

  function normCurrency(c) {
    var s = String(c == null ? '' : c).trim();
    if (CN_CURRENCY[s]) return CN_CURRENCY[s];
    var low = s.toLowerCase().replace(/[\s_-]+/g, '');
    if (low === 'ex' || low === 'exalt' || low === 'exaltedorb') return 'exalted';
    if (low === 'div' || low === 'divineorb') return 'divine';
    if (low === 'chaosorb') return 'chaos';
    if (low === 'mirrorofkalandra') return 'mirror';
    return low || s;
  }

  function currencyZh(c) {
    var k = normCurrency(c);
    return CURRENCY_ZH[k] || CURRENCY_ZH[String(c).toLowerCase()] || String(c || '未知');
  }

  function priceToEx(price, rates) {
    if (!price) return null;
    var r = rates || {};
    var rate = r[normCurrency(price.currency)];
    if (rate == null && rates) rate = rates[price.currency];
    if (rate == null) return null;
    var n = Number(price.amount);
    if (!isFinite(n)) return null;
    return n * Number(rate);
  }

  function fmtPrice(price) {
    if (!price) return '—';
    var n = Number(price.amount);
    var amt = isFinite(n) ? (Math.round(n * 100) / 100).toString() : String(price.amount);
    return amt + ' ' + currencyZh(price.currency);
  }

  /* ---------- 物品判定 / 分类 ---------- */

  function looksLikeItemObj(o) {
    if (!isObj(o)) return false;
    if (o.item && isObj(o.item)) return looksLikeItemObj(o.item);
    var hasType = typeof o.typeLine === 'string' || typeof o.baseType === 'string';
    var hasSize = ('w' in o) && ('h' in o);
    var hasIcon = typeof o.icon === 'string';
    var hasMods = Array.isArray(o.explicitMods) || Array.isArray(o.implicitMods) || Array.isArray(o.properties);
    if (hasType && (hasMods || hasSize || hasIcon)) return true;
    if (hasSize && hasIcon) return true;
    if (hasType && ('ilvl' in o || 'frameType' in o || 'sockets' in o || 'stackSize' in o)) return true;
    return false;
  }

  function classifyItem(it) {
    if (!isObj(it)) return '其他';
    var t = String(it.typeLine || it.name || '');
    var base = String(it.baseType || it.typeLine || it.name || '');
    var cls = String(it.itemClass || '');
    var ext = isObj(it.extended) ? it.extended : {};
    var subs = Array.isArray(ext.subcategories) ? ext.subcategories.join(' ') : '';
    var all = t + ' ' + base + ' ' + cls;
    var props = Array.isArray(it.properties)
      ? it.properties.map(function (p) { return isObj(p) ? String(p.name || '') : ''; }).join('|')
      : '';
    var clsRow = itemClassRow(it);
    var clsAll = cls + ' ' + clsRow + ' ' + subs;

    /* 命运卡（PoE1） */
    if (/Divination Card|命运卡/i.test(clsAll + ' ' + String(it.rarity || '')) || it.frameType === 6) return '命运卡';

    /* 地图 / 碎片 / 甲虫（PoE1） */
    if (/^(?:Maps?|Map Fragments?|Breachstones?|Scarabs?|Offerings? to the Goddess|Maven's Invitations?|Divine Vessels?)$/i.test(cls) ||
        /(?:^|\s)Map$/i.test(base) || /^Maps?$/i.test(clsRow) ||
        /Map Fragment|Breachstone|Scarab|Maven's Invitation|Offering to the Goddess|Divine Vessel/i.test(all)) return '地图/碑牌';

    if (/Waystone|Tablet/i.test(all)) return '地图/碑牌';
    if (/Stackable Currency|^Currency$/i.test(clsAll)) return '通货';
    if (/Flask/i.test(all)) return '药剂';
    if (/Charm/i.test(all)) return '护符';
    if (/Jewel/i.test(cls) || (/Jewel/i.test(t) && !/Orb\b/i.test(t)) || /Jewels?|Abyss Jewel/i.test(clsAll) ||
        /^(?:Time-?Lost\s+)?(?:Ruby|Emerald|Sapphire|Diamond)$/i.test(base)) return '珠宝';
    if (/Gem/i.test(cls) || /Skill Gems?|Support Gems?|Active Skill Gem|Support Skill Gem|Uncut (?:Skill|Support|Spirit) Gem|Spirit Gem|Meta Gem|Lineage Support/i.test(all + ' ' + clsAll)) return '宝石';
    if (/Rune|Soul Core|Idol|Thesis/i.test(all) || /Rune|Soul Core/i.test(cls) || /Runegrafts?|Idols?/i.test(cls)) return '符文/核心';

    /* PoE1 物品类别行 / itemClass 直接判定 */
    if (/Body Armours?|Helmets?|Gloves|Boots|Shields?|Quivers?|Tinctures?/i.test(clsAll)) return '防具';
    if (/Rings?|Amulets?|Belts?|Trinkets?/i.test(clsAll)) return '首饰';
    if (/One Hand|Two Hand|Warstaves?|Staves?|Staff|Wands?|Sceptres?|Bows?|Daggers?|Claws?|Axes?|Swords?|Maces?|Fishing Rods?/i.test(clsAll)) return '武器';

    var weaponProps = /Physical Damage|Elemental Damage|Critical Strike Chance|Attacks per Second|Reload Time|Weapon Range/i.test(props);
    var armourProps = /Armour|Evasion Rating|Energy Shield|Ward|Block chance|Chance to Block|Spirit/i.test(props);

    if (weaponProps) return '武器';
    if (armourProps) return '防具';
    if (/\b(?:Ring|Amulet|Belt|Talisman)\b/i.test(base)) return '首饰';
    if (/Shield|Buckler|Targe|Focus|Quiver/i.test(base)) return '防具';

    /* ---- 国服（腾讯）：物品数据为简体中文，按官方类别 / 基底关键词识别 ---- */
    if (hasCJK(all + props)) {
      var clsRowCn = itemClassRow(it);
      var cnAll = all + ' ' + clsRowCn + ' ' + base;
      if (/命运卡/.test(clsRowCn) || /命运卡/.test(cls)) return '命运卡';
      if (/引路石|石板|日志|裂隙石|巨灵币|致命贪婪|碑牌|地图碎片|地图/.test(cnAll)) return '地图/碑牌';
      if (/咒符/.test(clsRowCn) || /咒符$/.test(base)) return '护符';
      if (/药剂/.test(clsRowCn) || /药剂$/.test(base)) return '药剂';
      if (/^(?:戒指|项链|腰带|护身符)$/.test(clsRowCn)) return '首饰';
      if (/珠宝/.test(clsRowCn) || /珠宝$/.test(base) || /^(?:失落的)?(?:红玉|翡翠|蓝玉|宝钻|永恒珠宝)$/.test(base)) return '珠宝';
      if (/宝石/.test(clsRowCn) || /未切割的宝石|技能宝石|辅助宝石|非凡宝石|血脉辅助宝石/.test(cnAll)) return '宝石';
      if (/^(?:法杖|长杖|短杖|权杖|节杖|魔杖|弓|战弩|弩|单手剑|双手剑|剑|单手斧|双手斧|斧|单手锤|双手锤|锤|匕首|战矛|矛|长矛|连枷|爪|魔符|陷阱|鱼竿|战镐)$/.test(clsRowCn)) return '武器';
      if (/^(?:头盔|胸甲|手套|鞋子|盾|轻盾|法器|箭袋)$/.test(clsRowCn)) return '防具';
      if (/^(?:符文|增幅器|灵核|魔偶)$/.test(clsRowCn)) return '符文/核心';
      if (/^(?:通货|金币)$/.test(clsRowCn)) return '通货';
      if (/^(?:物理伤害|元素伤害|火焰伤害|冰霜伤害|闪电伤害|混沌伤害|暴击率|暴击几率|每秒攻击次数|武器距离|装填时间)$/.test(props.split('|')[0] || '')) return '武器';
      if (/护甲|闪避|能量护盾|格挡|精魂|符文结界/.test(props)) return '防具';
      if (/(?:戒指|项链|腰带|坠饰|护身符|之链|徽章|硬币)$/.test(base)) return '首饰';
      if (/(?:盾|法器|魔典|箭袋|印记)$/.test(base)) return '防具';
      if (/(?:符文|灵核|魔偶|增幅器)$/.test(base) && !/(?:杖|弓|剑|斧|锤|匕|矛|枷|爪|节)$/.test(base)) return '符文/核心';
      if (/(?:盔|兜帽|头冠|面具|之面|便帽|战冠|头带|头环|胸甲|外套|外衣|背心|束衣|长袍|法衣|护甲|鳞甲|长衣|大氅|之衣|之袍|战铠|之铠|重铠|轻甲|护手|手套|手甲|裹手|袖带|护腕|腕|鞋|靴|便履|凉鞋|长靴|战靴)$/.test(base)) return '防具';
      if (/(?:法杖|长杖|权杖|节杖|魔杖|短杖|弓|战弩|弩|剑|刃|刀|斧|锤|棒|镐|匕|矛|连枷|爪|魔符|陷阱|鱼竿|长桨|火炮|利片|之器)$/.test(base)) return '武器';
      if (/通货|宝珠|卷轴|碎片|魔镜|工匠石|棱镜/.test(base) || it.stackSize != null) return '通货';
      return '其他';
    }

    // 没有属性面板时，按基底名字兜底
    if (/(?:Helmet|Tiara|Crown|Mask|Cap|Greathelm|Hood|Circlet|Bascinet|Sallet|Burgonet|Visage)$/i.test(base)) return '防具';
    if (/(?:Robe|Cuirass|Jacket|Vest|Coat|Garb|Mantle|Mail|Plate|Raiment|Regalia|Vestments|Tunic|Leathers?|Jerkin|Brigandine|Carapace|Corset|Silks|Doublet|Chainmail|Ringmail|Hauberk|Bodysuit)$/i.test(base)) return '防具';
    if (/(?:Gloves|Mitts|Bracers|Cuffs|Gauntlets)$/i.test(base)) return '防具';
    if (/(?:Boots|Sabatons|Greaves|Sandals|Shoes|Slippers|Leggings)$/i.test(base)) return '防具';
    if (/(?:Quiver)$/i.test(base)) return '防具';
    if (/(?:Sword|Axe|Mace|Hammer|Bow|Crossbow|Spear|Quarterstaff|Warstaves?|Staff|Wand|Sceptre|Dagger|Claw|Fishing Rod|Rod|Trap|Blade|Knife|Dirk|Kris|Cinquedea|Khanda|Messer|Machete|Sabre|Rapier|Estoc|Sai|Flail|Club|Maul|Greatclub|Pick)$/i.test(base)) return '武器';

    if (/Stackable Currency|Currency/i.test(cls) || it.stackSize != null || /(?:Orb|Shard|Splinter)$/i.test(base)) return '通货';
    return '其他';
  }

  /* ---------- 细分类：武器官方类别 / 防具防御组合+部位 / 首饰词缀主题 ---------- */

  function itemClassRow(item) {
    if (!isObj(item)) return '';
    var props = Array.isArray(item.properties) ? item.properties : [];
    for (var i = 0; i < props.length; i++) {
      var p = props[i];
      if (!isObj(p)) continue;
      var nm = cleanMarkup(String(p.name || '')).trim();
      if (!nm) continue;
      if (!Array.isArray(p.values) || !p.values.length) return nm; // 类别行没有数值
      break;
    }
    for (var j = 0; j < props.length; j++) {
      var n2 = cleanMarkup(String((props[j] && props[j].name) || '')).trim();
      if (/^(?:Wands?|Staves?|Staff|Warstaves?|Sceptres?|Quarterstaff|Bows?|Crossbows?|Daggers?|Rune Daggers?|Claws?|Axes?|One Hand Axe|Two Hand Axe|Maces?|One Hand Mace|Two Hand Mace|Swords?|One Hand Sword|Thrusting One Hand Swords?|Two Hand Sword|Spears?|Flails?|Fishing Rods?|Trap Tools?|Traps?|Shields?|Bucklers?|Targes?|Tower Shields?|Focus|Quivers?|Helmets?|Body Armours?|Gloves|Boots|Rings?|Amulets?|Belts?|Jewels?|Abyss Jewels?|Flasks?|Tinctures?|Trinkets?|Maps?|Map Fragments?|Divination Cards?|Stackable Currency|Skill Gems?|Support Gems?|Active Skill Gems?|Support Skill Gems?)$/i.test(n2)) return n2;
      if (/^(?:法杖|长杖|短杖|权杖|节杖|魔杖|弓|战弩|弩|单手剑|双手剑|剑|单手斧|双手斧|斧|单手锤|双手锤|锤|匕首|战矛|矛|长矛|连枷|爪|魔符|陷阱|鱼竿|战镐|头盔|胸甲|手套|鞋子|盾|轻盾|法器|箭袋|戒指|项链|腰带|护身符|珠宝|药剂|咒符|命运卡)$/.test(n2)) return n2;
    }
    return '';
  }

  function weaponSubcategory(clsRow, all, raw) {
    var cls = String(clsRow || '');
    var s = cls + ' ' + String(all || '');
    if (/Warstaff|Warstaves|战杖/i.test(s)) return '战杖';
    if (/Quarterstaff|长棍|長棍|节杖/i.test(s)) return /节杖/.test(s) ? '节杖' : '长棍';
    if (/Crossbow|战弩|弩/i.test(s)) return /战弩/.test(s) ? '战弩' : '弩';
    if (/\bBows?\b|弓/i.test(s)) return '弓';
    if (/Wand|法杖/i.test(s)) {
      /* 国服游戏内剪贴板把 Staves 写作「法杖」，与交易站把 Wands 写作「法杖」冲突，按来源区分 */
      if (raw && raw._fromText && /法杖/.test(cls)) return '长杖';
      return '法杖';
    }
    if (/Sceptre|短杖|权杖|權杖/i.test(s)) return /短杖/.test(s) ? '短杖' : '权杖';
    if (/\bStaff\b|Staves|长杖|長杖/i.test(s)) return '长杖';
    if (/Dagger|匕首|小刀|利片/i.test(s)) return '匕首';
    if (/Spear|战矛|长矛|長矛|\b矛\b/i.test(s)) return /战矛/.test(s) ? '战矛' : '矛';
    if (/Flail|连枷|連枷/i.test(s)) return '连枷';
    if (/Trap|陷阱/i.test(s)) return '陷阱';
    if (/Axe|斧/i.test(s)) return '斧';
    if (/Mace|Club|Hammer|锤|錘|棒|镐/i.test(s)) return '锤';
    if (/Sword|Sabre|Saber|Rapier|Estoc|Longsword|剑|劍/i.test(s)) return '剑';
    if (/Claw|爪/i.test(s)) return '爪';
    if (/Talisman|魔符/i.test(s)) return '魔符';
    if (/Quiver|箭袋/i.test(s)) return '箭袋';
    if (/鱼竿/i.test(s)) return '鱼竿';
    return '武器';
  }

  function defenceSubcategory(item, clsRow, base) {
    var props = Array.isArray(item && item.properties) ? item.properties : [];
    var has = { a: false, e: false, s: false };
    for (var i = 0; i < props.length; i++) {
      var p = props[i];
      if (!isObj(p) || !Array.isArray(p.values) || !p.values.length) continue;
      var n = cleanMarkup(String(p.name || ''));
      if ((/Armour/i.test(n) && !/Body Armour/i.test(n)) || /^护甲$/.test(n.trim())) has.a = true;
      if (/Evasion|闪避/i.test(n)) has.e = true;
      if (/Energy\s*Shield|能量护盾|^护盾$/.test(n)) has.s = true;
    }
    var prefix = '';
    if (has.a && has.e && has.s) prefix = '甲闪盾';
    else if (has.a && has.e) prefix = '甲闪';
    else if (has.a && has.s) prefix = '甲盾';
    else if (has.e && has.s) prefix = '闪盾';
    else if (has.a) prefix = '护甲';
    else if (has.e) prefix = '闪避';
    else if (has.s) prefix = '护盾';

    var cls = String(clsRow || '');
    var key = cls + ' ' + String(base || '');
    var slot = '';
    if (/Helmet|头盔|頭盔|之盔|兜帽|头冠|面具|便帽/i.test(key)) slot = '头';
    else if (/Body Armour|BodyArmour|胸甲|上衣|外套|背心|束衣|长袍|法衣|之衣|之袍|战铠|之铠/i.test(key)) slot = '衣';
    else if (/Gloves|手套|护手|手甲|裹手/i.test(key)) slot = '手';
    else if (/Boots|鞋子|靴|便履/i.test(key)) slot = '鞋';
    else if (/Quiver|箭袋/i.test(key)) slot = '箭袋';
    else if (/Shield|Buckler|Targe|盾/i.test(key)) slot = '盾牌';
    else if (/Focus|法器/i.test(key)) slot = '法器';

    if (!prefix) {
      if (slot) return slot === '头' ? '头盔' : slot === '衣' ? '胸甲' : slot === '手' ? '手套' : slot === '鞋' ? '鞋子' : slot;
      return '';
    }
    if (!slot) return prefix + '防具';
    return prefix + slot;
  }

  function accessorySubcategory(rec, raw, clsRow, all) {
    var kind = '';
    if (/Ring|戒指|戒/i.test(clsRow + ' ' + all)) kind = '戒';
    else if (/Amulet|Talisman|项链|項鍊/i.test(clsRow + ' ' + all)) kind = '项链';
    else if (/Belt|腰带|腰帶/i.test(clsRow + ' ' + all)) kind = '腰带';
    if (!kind) return '';

    var texts = [];
    var mods = recordMods(rec);
    ['implicitMods', 'explicitMods', 'desecratedMods', 'fracturedMods', 'runeMods', 'enchantMods'].forEach(function (k) {
      if (Array.isArray(mods[k])) mods[k].forEach(function (l) {
        l = String(l || '').trim();
        if (l && !/^\{.*\}$/.test(l)) texts.push(l);
      });
    });
    if (!texts.length) return kind === '戒' ? '戒指' : kind === '项链' ? '项链' : '腰带';

    var c = { attack: 0, spell: 0, crit: 0, life: 0, res: 0, attr: 0, es: 0, mana: 0, minion: 0, spirit: 0, rarity: 0 };
    var genericDmg = 0;
    texts.forEach(function (t) {
      if (hasCJK(t)) {
        var z = t.replace(/\s+/g, '');
        if (/攻击/.test(z)) c.attack++;
        if (/法术|施法速度/.test(z)) c.spell++;
        if (/伤害/.test(z) && !/攻击|法术|召唤物|伙伴/.test(z)) genericDmg++;
        if (/暴击|命中/.test(z)) c.crit++;
        if (/生命/.test(z)) c.life++;
        if (/抗性/.test(z)) c.res++;
        if (/力量|敏捷|智慧|全属性|所有属性|全部属性/.test(z)) c.attr++;
        if (/能量护盾|护盾/.test(z)) c.es++;
        if (/魔力/.test(z)) c.mana++;
        if (/召唤物|召唤|伙伴/.test(z)) c.minion++;
        if (/精魂/.test(z)) c.spirit++;
        if (/稀有度|物品数量/.test(z)) c.rarity++;
        return;
      }
      var s = t.toLowerCase();
      if (/\battacks?\b|attack speed|attacks per second/.test(s)) c.attack++;
      if (/\bspells?\b|cast speed|spell damage/.test(s)) c.spell++;
      if (/(?:increased|adds \d+ to \d+).*damage/.test(s) && !/\battacks?\b|\bspells?\b/.test(s)) genericDmg++;
      if (/critical|crit chance|crit damage/.test(s)) c.crit++;
      if (/\blife\b/.test(s)) c.life++;
      if (/resistance/.test(s)) c.res++;
      if (/strength|dexterity|intelligence|all attributes/.test(s)) c.attr++;
      if (/energy shield/.test(s)) c.es++;
      if (/\bmana\b/.test(s)) c.mana++;
      if (/minion|summon|companion/.test(s)) c.minion++;
      if (/\bspirit\b/.test(s)) c.spirit++;
      if (/rarity|item quantity/.test(s)) c.rarity++;
    });
    if (c.attack && c.attack >= c.spell) c.attack += genericDmg;
    else if (c.spell > c.attack) c.spell += genericDmg;

    var LABEL = { attack: '攻击', spell: '法伤', crit: '暴击', life: '生命', res: '抗性', attr: '属性', es: '护盾', mana: '魔力', minion: '召唤', spirit: '精魂', rarity: '掉落' };
    var PRIORITY = ['attack', 'spell', 'minion', 'spirit', 'life', 'res', 'attr', 'es', 'crit', 'mana', 'rarity'];
    var picked = '';
    if (c.attack >= 2) picked = '攻击';
    else if (c.spell >= 2) picked = '法伤';
    else if (c.minion >= 1) picked = '召唤';
    else if (c.spirit >= 2) picked = '精魂';
    else if (c.life >= 2) picked = '生命';
    else if (c.res >= 2) picked = '抗性';
    else if (c.attr >= 2) picked = '属性';
    else if (c.es >= 2) picked = '护盾';
    else if (c.crit >= 2) picked = '暴击';
    else {
      var themes = PRIORITY.filter(function (k) { return c[k] > 0; }).map(function (k, i) {
        return { key: k, count: c[k], label: LABEL[k], idx: i };
      });
      themes.sort(function (a, b) { return (b.count - a.count) || (a.idx - b.idx); });
      picked = themes.slice(0, 2).map(function (t) { return t.label; }).join('');
    }
    if (!picked) return kind === '戒' ? '戒指' : kind === '项链' ? '项链' : '腰带';
    return picked + kind;
  }

  /* 传奇（Unique）物品：不按部位 / 词缀主题细分，统一按大类的「传奇 + 部位」归类 */
  var UNIQUE_CAT_MAP = {
    '武器': '传奇武器', '防具': '传奇盔甲', '首饰': '传奇饰品',
    '药剂': '传奇药剂', '护符': '传奇护符', '珠宝': '传奇珠宝', '地图/碑牌': '传奇地图'
  };

  function isUniqueRec(rec, raw) {
    var rar = (raw && raw.rarity) || (rec && rec.rarity) || '';
    if (/传奇|傳奇|unique/i.test(String(rar))) return true;
    if (raw && (raw.frameType === 3 || raw.frameTypeId === 'Unique')) return true;
    if (rec && rec.frameType === 3) return true;
    return false;
  }

  function uniqueCategory(coarse) {
    return UNIQUE_CAT_MAP[coarse] || ('传奇' + (coarse && coarse !== '其他' ? coarse : '物品'));
  }

  function detailCategory(rec) {
    if (!isObj(rec)) return '';
    if (typeof rec.catOverride === 'string' && rec.catOverride) return rec.catOverride;
    var raw = isObj(rec.rawItem) ? rec.rawItem : rec;
    var coarse = rec.category || classifyItem(raw);
    if (isUniqueRec(rec, raw)) return uniqueCategory(coarse);
    var rawClass = String(raw.itemClass || rec.itemClass || '');
    var baseLine = String(raw.baseType || rec.baseType || raw.typeLine || rec.typeLine || '') + ' ' + String(raw.typeLine || rec.typeLine || '');
    if (coarse === '武器') {
      var clsW = itemClassRow(raw) || rawClass;
      return weaponSubcategory(clsW, baseLine + ' ' + rawClass, raw);
    }
    if (coarse === '防具') {
      var clsD = itemClassRow(raw) || rawClass;
      var sub = defenceSubcategory(raw, clsD, baseLine + ' ' + rawClass);
      return sub || '防具';
    }
    if (coarse === '首饰') {
      var clsA = itemClassRow(raw) || rawClass;
      var subA = accessorySubcategory(rec, raw, clsA, baseLine + ' ' + rawClass);
      return subA || '首饰';
    }
    return coarse;
  }

  function rarityOf(item) {
    if (!isObj(item)) return '';
    var txt = item.rarityText || (typeof item.rarity === 'string' && isNaN(Number(item.rarity)) ? item.rarity : '');
    if (txt) {
      var key = String(txt).trim();
      var k = key.toLowerCase();
      if (RARITY_WORD[k]) return RARITY_WORD[k];
      if (RARITY_WORD[key]) return RARITY_WORD[key];
      return key;
    }
    if (typeof item.frameType === 'number' && RARITY_FRAME[item.frameType]) return RARITY_FRAME[item.frameType];
    if (typeof item.rarity === 'number' && RARITY_FRAME[item.rarity]) return RARITY_FRAME[item.rarity];
    return '';
  }

  /* ---------- 读取价格 / 时间 / 买家 ---------- */

  function readPrice(o) {
    if (!isObj(o)) return null;
    var cands = [
      o.price, o.priceInfo, o.buyoutPrice, o.salePrice, o.soldPrice,
      o.listing && o.listing.price, o.listing && o.listing.priceInfo,
      o.trade && o.trade.price
    ];
    for (var i = 0; i < cands.length; i++) {
      var p = cands[i];
      if (isObj(p)) {
        if (p.amount != null && p.currency != null) return { amount: Number(p.amount), currency: String(p.currency) };
        if (isObj(p.price) && p.price.amount != null && p.price.currency != null) {
          return { amount: Number(p.price.amount), currency: String(p.price.currency) };
        }
      } else if (typeof p === 'string') {
        var m = p.match(/(-?\d+(?:\.\d+)?)\s*([A-Za-z]+)/);
        if (m) return { amount: parseFloat(m[1]), currency: m[2] };
      }
    }
    if (o.amount != null && o.currency != null && o.typeLine == null) {
      return { amount: Number(o.amount), currency: String(o.currency) };
    }
    return null;
  }

  var TIME_KEYS = ['time', 'timestamp', 'soldAt', 'sold_at', 'soldTime', 'soldTimeMs', 'createdAt', 'created_at', 'created', 'date', 'datetime', 'finishedAt', 'completedAt', 'completedTime', 'tradeTime', 'timeCreated', 'listedAt', 'listed_at', 'indexed', 'ts', 'unixTime', 'timeStamp'];

  function readTime(o) {
    if (!isObj(o)) return 0;
    for (var i = 0; i < TIME_KEYS.length; i++) {
      var k = TIME_KEYS[i];
      if (o[k] != null) {
        var t = parseTime(o[k]);
        if (t) return t;
      }
    }
    if (isObj(o.listing)) {
      for (var j = 0; j < TIME_KEYS.length; j++) {
        var k2 = TIME_KEYS[j];
        if (o.listing[k2] != null) {
          var t2 = parseTime(o.listing[k2]);
          if (t2) return t2;
        }
      }
    }
    return 0;
  }

  function readAccountLike(v) {
    if (!v) return '';
    if (typeof v === 'string') return v;
    if (isObj(v)) return String(v.name || v.account || v.login || v.n || '');
    return '';
  }

  /* ---------- 物品字段整理 ---------- */

  /* 官方接口用 [内部名|显示名] / [名称] 标记词条关键词，显示前统一还原成纯文本 */
  function cleanMarkup(s) {
    return String(s == null ? '' : s)
      .replace(/\[[^\[\]|]*\|([^\[\]]+)\]/g, '$1')
      .replace(/\[([^\[\]|]+)\]/g, '$1')
      .replace(/【[^【】|]*\|([^【】]+)】/g, '$1')
      .replace(/【([^【】|]+)】/g, '$1')
      .replace(/<[^<>|>]+\|([^<>]+)>/g, '$1')
      .replace(/<([^<>|>]+)>/g, '$1');
  }

  /* ---------- 词条英文 → 中文（规则模板 + 术语兜底） ---------- */
  var Z_NUM = null; // noop
  
  var ZH_ELEM = { Fire: '火焰', Cold: '冰霜', Lightning: '闪电', Physical: '物理', Chaos: '混沌' };
  var ZH_ATTR = { Strength: '力量', Dexterity: '敏捷', Intelligence: '智力', Spirit: '精魂' };
  
  /* "X% increased ..." 之后的常见名词短语（完整匹配，按长度无关；一次查表） */
  var ZH_INC = {
    'Cast Speed': '施法速度',
    'Movement Speed': '移动速度',
    'Attack Speed': '攻击速度',
    'Mana Regeneration Rate': '魔力回复率',
    'Life Regeneration rate': '生命回复率',
    'Energy Shield Recharge Rate': '能量护盾回复率',
    'Armour': '护甲',
    'Evasion Rating': '闪避值',
    'Energy Shield': '能量护盾',
    'maximum Life': '最大生命',
    'maximum Energy Shield': '最大能量护盾',
    'maximum Mana': '最大魔力',
    'Area of Effect': '范围效果',
    'Presence Area of Effect': '存在范围效果',
    'Skill Effect Duration': '技能效果持续时间',
    'Duration of Damaging Ailments on Enemies': '敌人身上的伤害性异常状态持续时间',
    'Shock Duration': '感电持续时间',
    'Charm Effect Duration': '护符效果持续时间',
    'Parried Debuff Duration': '招架负面效果持续时间',
    'Shade duration': '暗影持续时间',
    'Stun Buildup': '晕眩累积',
    'Freeze Buildup': '冰冻累积',
    'Immobilisation Buildup': '定身累积',
    'chance to Shock': '感电几率',
    'chance to inflict Ailments': '造成异常状态的几率',
    'Block chance': '格挡率',
    'Critical Hit Chance': '暴击率',
    'Critical Hit Chance for Spells': '法术暴击率',
    'Critical Damage Bonus': '暴击伤害加成',
    'Critical Spell Damage Bonus': '法术暴击伤害加成',
    'Physical Damage': '物理伤害',
    'Fire Damage': '火焰伤害',
    'Cold Damage': '冰霜伤害',
    'Lightning Damage': '闪电伤害',
    'Chaos Damage': '混沌伤害',
    'Elemental Damage': '元素伤害',
    'Spell Damage': '法术伤害',
    'Projectile Damage': '投射物伤害',
    'Totem Damage': '图腾伤害',
    'Totem Life': '图腾生命',
    'Trap Damage': '陷阱伤害',
    'Global Physical Damage': '全局物理伤害',
    'Damage with Bows': '弓类伤害',
    'Damage with Swords': '剑类伤害',
    'Damage with Daggers': '匕首伤害',
    'Damage with Spears': '长矛伤害',
    'Damage with Maces': '钉锤伤害',
    'Damage with Quarterstaves': '长棍伤害',
    'Damage with Hits against Rare and Unique Enemies': '对稀有和传奇敌人的击中伤害',
    'Damage while Shapeshifted': '变形时的伤害',
    'Attack Damage while on Low Life': '低血时的攻击伤害',
    'Projectile Damage if you\'ve dealt a Melee Hit in the past eight seconds': '过去 8 秒内近战击中过敌人时的投射物伤害',
    'Freeze Buildup if you\'ve consumed a Power Charge Recently': '近期消耗过暴击球时的冰冻累积',
    'Freeze Buildup if you\'ve consumed an Power Charge Recently': '近期消耗过暴击球时的冰冻累积',
    'Freeze Buildup if you\'ve consumed a Power Charge recently': '近期消耗过暴击球时的冰冻累积',
    'Glory generation for Banner Skills': '战旗技能的荣耀获取',
    'Item Rarity found': '物品稀有度',
    'Rarity of Items found': '物品稀有度',
    'Light Radius': '光照范围',
    'Cooldown Recovery Rate for throwing Traps': '投掷陷阱的冷却回复率',
    'Armour and Evasion': '护甲和闪避',
    'Armour, Evasion and Energy Shield': '护甲、闪避和能量护盾',
    'Armour, Evasion and Energy Shield from Equipped Shield': '所装备盾牌提供的护甲、闪避和能量护盾',
    'Life Regeneration rate during Effect of any Life Flask': '任何生命药剂效果期间的生命回复率',
    'Life Recovery from Flasks': '药剂的生命回复量',
    'Flask Mana Recovery rate': '药剂魔力回复率',
    'Flask Charges gained': '药剂充能获取',
    'amount of Life Leeched': '生命偷取量',
    'effect of Arcane Surge on you': '你身上的奥术涌动效果',
    'effect of Fully Broken Armour': '完全击碎护甲的效果',
    'Magnitude of Poison you inflict': '你造成的毒素幅度',
    'Magnitude of Shock you inflict': '你造成的感电幅度',
    'Magnitude of Damaging Ailments you inflict with Critical Hits': '你以暴击造成的伤害性异常状态幅度',
    'Exposure Effect': '曝露效果',
    'chance to build an additional Combo on Hit': '击中时额外获得 1 层连击的几率',
    'chance for Spell Skills to fire 2 additional Projectiles': '法术技能额外发射 2 个投射物的几率',
    'Attributes Requirements': '属性需求',
    'Attribute Requirements': '属性需求',
    'Charm Charges used': '护符充能消耗',
    'Chill Duration on you': '你身上的冰缓持续时间'
  };
  
  function zhRes(ph) {
    return ph
      .replace(/^Fire Resistance$/, '火焰抗性')
      .replace(/^Cold Resistance$/, '冰霜抗性')
      .replace(/^Lightning Resistance$/, '闪电抗性')
      .replace(/^Chaos Resistance$/, '混沌抗性')
      .replace(/^all Elemental Resistances$/, '所有元素抗性')
      .replace(/^Cold and Chaos Resistances$/, '冰霜与混沌抗性')
      .replace(/^Fire and Chaos Resistances$/, '火焰与混沌抗性')
      .replace(/^Lightning and Chaos Resistances$/, '闪电与混沌抗性')
      .replace(/^Fire and Cold Resistances$/, '火焰与冰霜抗性');
  }
  
  function zhNum(v) { return String(v); }
  
  function modZh(raw) {
    if (raw == null) return '';
    var s0 = cleanMarkup(raw).replace(/\s+/g, ' ').trim();
    if (!s0) return '';
    /* 国服词条本身就是中文：去掉数值范围注释后原样显示，不再走英文模板 */
    if (hasCJK(s0)) return zhCleanRanges(s0);
    var s = s0;
    var ZH_COND = {
      'Martial Weapon': '武艺武器', 'Wand or Staff': '法杖或长杖', 'All Equipment': '全部装备',
      'Armour': '护甲', 'Body Armour': '胸甲', 'Helmet': '头盔', 'Gloves': '手套', 'Boots': '靴子',
      'Shield': '盾牌', 'Focus': '法器', 'Buckler': '圆盾', 'Bow': '弓', 'Crossbow': '弩',
      'Sword': '剑', 'Axe': '斧', 'Mace': '锤', 'Dagger': '匕首', 'Spear': '长矛',
      'Quarterstaff': '长棍', 'Wand': '法杖', 'Staff': '长杖', 'Sceptre': '权杖',
      'Two Hand Sword': '双手剑', 'One Hand Sword': '单手剑'
    };
    var prefs = [];
    for (;;) {
      var cm = s.match(/^(Bonded|ShamanOnlyMods|[A-Z][A-Za-z /-]+):\s*(.*)$/);
      if (!cm) break;
      if (cm[1] === 'Bonded' || cm[1] === 'ShamanOnlyMods') { prefs.push('羁绊'); s = cm[2]; continue; }
      if (!ZH_COND[cm[1]] || !cm[2]) break;
      prefs.push(ZH_COND[cm[1]]); s = cm[2]; continue;
    }
    var preTag = prefs.length ? '【' + prefs.join(' · ') + '】' : '';
    if (!s) return preTag;
    if (s === 'Socket-bound') return preTag + '插槽绑定';

    var m, out = null;
  
    /* ---- 极常见短句 ---- */
    if (/^Immune to Chill$/.test(s)) out = '免疫冰缓';
    else if (/^Cannot be Frozen$/.test(s)) out = '无法被冰冻';
    else if ((m = s.match(/^Has (\d+) Charm Slots?$/))) out = '拥有 ' + m[1] + ' 个护符槽';
    else if ((m = s.match(/^Can have (\d+) additional Crafted Modifier$/))) out = '可额外拥有 ' + m[1] + ' 条工艺词缀';
    else if ((m = s.match(/^(\d+(?:\.\d+)?) Life Regeneration per second$/))) out = '每秒回复 ' + m[1] + ' 生命';
    else if ((m = s.match(/^Recover (\d+(?:\.\d+)?)% of maximum Life on Kill$/))) out = '击杀时回复 ' + m[1] + '% 最大生命';
    else if ((m = s.match(/^Recover (\d+(?:\.\d+)?)% of Missing Life before being Hit by an Enemy$/))) out = '被敌人击中前回复已损失生命的 ' + m[1] + '%';
    else if ((m = s.match(/^Gain (\d+(?:\.\d+)?) (Life|Mana) per enemy killed$/))) out = '每击杀一个敌人获得 ' + m[1] + ' ' + (m[2] === 'Life' ? '生命' : '魔力');
    else if ((m = s.match(/^Gain (\d+(?:\.\d+)?) Rage when Hit by an Enemy$/))) out = '被敌人击中时获得 ' + m[1] + ' 怒气';
    else if ((m = s.match(/^Gain (\d+(?:\.\d+)?) Rage on Melee Hit$/))) out = '近战击中时获得 ' + m[1] + ' 怒气';
    else if ((m = s.match(/^Gain Deflection Rating equal to (\d+(?:\.\d+)?)% of Evasion Rating$/))) out = '获得相当于闪避值 ' + m[1] + '% 的偏转值';
    else if ((m = s.match(/^Grants (Greater Arcana Affinity|Lesser Anima Affinity|Moderate Leadership Affinity)$/))) out = '赋予：' + ({ 'Greater Arcana Affinity': '高等奥术亲和', 'Lesser Anima Affinity': '次级灵魂亲和', 'Moderate Leadership Affinity': '中等统御亲和' })[m[1]];
    else if ((m = s.match(/^(\d+(?:\.\d+)?)% chance for Spell Skills to fire 2 additional Projectiles$/))) out = '法术技能有 ' + m[1] + '% 几率额外发射 2 个投射物';
    else if ((m = s.match(/^(\d+(?:\.\d+)?)% chance to build an additional Combo on Hit$/))) out = '击中时有 ' + m[1] + '% 几率额外获得 1 层连击';
    else if ((m = s.match(/^(\w+) recovery period expires (\d+(?:\.\d+)?)% faster$/))) out = ({ Archon: '执政官' })[m[1]] ? ({ Archon: '执政官' })[m[1]] + '恢复期流逝加快 ' + m[2] + '%' : translateResidual(s);
    else if ((m = s.match(/^Damaging Ailments deal damage (\d+(?:\.\d+)?)% faster$/))) out = '伤害性异常状态造成伤害的速度加快 ' + m[1] + '%';
    else if ((m = s.match(/^Hazards have (\d+(?:\.\d+)?)% Surpassing Chance to Rearm$/))) out = '危险物有 ' + m[1] + '% 超越几率重新装填';
    else if ((m = s.match(/^Gain (\d+(?:\.\d+)?)% of Elemental Damage as Extra (Cold|Fire|Lightning) Damage$/))) out = '获得元素伤害 ' + m[1] + '% 的额外' + ZH_ELEM[m[2]] + '伤害';
    else if ((m = s.match(/^Gain (\d+(?:\.\d+)?)% of Damage as Extra (Cold|Fire|Lightning) Damage$/))) out = '获得 ' + m[1] + '% 伤害的额外' + ZH_ELEM[m[2]] + '伤害';
    else if ((m = s.match(/^Gain (\d+(?:\.\d+)?)% of Damage as Extra Damage of all Elements$/))) out = '获得相当于 ' + m[1] + '% 伤害的额外所有元素伤害';
    else if ((m = s.match(/^Leech(?:es)? (\d+(?:\.\d+)?)% of Physical(?: Attack)? Damage as (Life|Mana)$/))) out = '吸取 ' + m[1] + '% 物理' + (/\bAttack\b/.test(s) ? '攻击' : '') + '伤害作为' + (m[2] === 'Life' ? '生命' : '魔力');
    else if ((m = s.match(/^(\d+(?:\.\d+)?)% chance to gain an additional random Charge when you gain a Charge$/))) out = '获得能量球时，有 ' + m[1] + '% 几率额外获得 1 个随机能量球';
    else if ((m = s.match(/^(\d+(?:\.\d+)?)% chance when collecting an Elemental Infusion to gain an additional Elemental Infusion of the same type$/))) out = '收集元素灌注时，有 ' + m[1] + '% 几率额外获得 1 个同类型元素灌注';
    else if ((m = s.match(/^(\d+(?:\.\d+)?)% of Damage is taken from Mana before Life$/))) out = m[1] + '% 的伤害在扣除生命前先由魔力承受';
    else if ((m = s.match(/^(\d+(?:\.\d+)?)% of (Flask|Elemental Damage|Damage) (?:Recovery )?taken Recouped as (Energy Shield|Mana|Life)$/))) {
      var src = m[2] === 'Damage' ? '' : (m[2] === 'Elemental Damage' ? '元素' : '药剂');
      out = (m[2] === 'Flask' ? '药剂回复的 ' : '承受的' + src + '伤害有 ') + m[1] + '% 回复为' + ({ 'Energy Shield': '能量护盾', Mana: '魔力', Life: '生命' })[m[3]];
    }
    else if ((m = s.match(/^(\d+(?:\.\d+)?)% of Flask Recovery applied Instantly$/))) out = '药剂的 ' + m[1] + '% 回复立即生效';
    else if ((m = s.match(/^Flasks gain (\d+(?:\.\d+)?) charges per Second$/))) out = '药剂每秒获得 ' + m[1] + ' 点充能';
    else if ((m = s.match(/^(\d+(?:\.\d+)?)% increased chance to Shock$/))) out = '感电几率提高 ' + m[1] + '%';
    else if ((m = s.match(/^Causes (\d+(?:\.\d+)?)% increased Stun Buildup$/))) out = '造成的晕眩累积提高 ' + m[1] + '%';
    else if ((m = s.match(/^Damage Penetrates (\d+(?:\.\d+)?)% Fire Resistance$/))) out = '伤害穿透 ' + m[1] + '% 火焰抗性';
    else if ((m = s.match(/^Adds (\d+(?:\.\d+)?) to (\d+(?:\.\d+)?) (Physical|Cold|Fire|Lightning) [Dd]amage( to Attacks)?$/))) {
      out = (m[4] ? '攻击附加 ' : '附加 ') + m[1] + ' 至 ' + m[2] + ' ' + ZH_ELEM[m[3]] + '伤害';
    }
    else if ((m = s.match(/^(\d+(?:\.\d+)?) to (\d+(?:\.\d+)?) Physical Thorns damage$/))) out = '荆棘反射 ' + m[1] + ' 至 ' + m[2] + ' 物理伤害';
    else if ((m = s.match(/^\+(\d+(?:\.\d+)?)% of Armour also applies to Elemental Damage$/))) out = '护甲的 ' + m[1] + '% 也作用于元素伤害';
    else if ((m = s.match(/^Damage (?:Penetrates) (\d+(?:\.\d+)?)% Fire Resistance$/))) out = '伤害穿透 ' + m[1] + '% 火焰抗性';
    else if (/^Physical Spell Hits inflict Bleeding$/.test(s)) out = '物理法术击中造成流血';
    else if ((m = s.match(/^(\d+(?:\.\d+)?)% reduced Chill Duration on you$/))) out = '你身上的冰缓持续时间缩短 ' + m[1] + '%';
    else if ((m = s.match(/^(\d+(?:\.\d+)?)% faster Curse Activation$/))) out = '诅咒激活速度加快 ' + m[1] + '%';
    else if ((m = s.match(/^(\d+(?:\.\d+)?)% faster start of Energy Shield Recharge$/))) out = '能量护盾回复提前 ' + m[1] + '% 开始';
    else if ((m = s.match(/^(\d+(?:\.\d+)?)% of Damage taken Recouped as Mana$/))) out = '承受的伤害有 ' + m[1] + '% 回复为魔力';
    else if ((m = s.match(/^(\d+(?:\.\d+)?)% of Elemental Damage taken Recouped as Energy Shield$/))) out = '承受的元素伤害有 ' + m[1] + '% 回复为能量护盾';
    else if ((m = s.match(/^(\d+(?:\.\d+)?)% (increased|reduced) Charm Charges used$/))) out = '护符充能消耗' + (m[2] === 'increased' ? '提高 ' : '降低 ') + m[1] + '%';
    else if ((m = s.match(/^(\d+(?:\.\d+)?)% (increased|reduced) (Attributes|Attribute) Requirements$/))) out = '属性需求' + (m[2] === 'increased' ? '提高 ' : '降低 ') + m[1] + '%';
    else if ((m = s.match(/^Minions? (?:deal|have) (\d+(?:\.\d+)?)% increased Damage$/))) out = '召唤物伤害提高 ' + m[1] + '%';
    else if ((m = s.match(/^Minions? have (\d+(?:\.\d+)?)% increased Attack and Cast Speed$/))) out = '召唤物的攻击和施法速度提高 ' + m[1] + '%';
    else if ((m = s.match(/^Minions? have \+(\d+(?:\.\d+)?)% to all Elemental Resistances$/))) out = '召唤物的所有元素抗性 +' + m[1] + '%';
    else if ((m = s.match(/^Minions? have \+(\d+(?:\.\d+)?)% to all Elemental (.+)$/))) out = '召唤物的所有元素抗性 +' + m[1] + '%';
    else if ((m = s.match(/^Offerings have (\d+(?:\.\d+)?)% increased Maximum Life$/))) out = '奉献技能的最大生命提高 ' + m[1] + '%';
    else if ((m = s.match(/^Companions have (\d+(?:\.\d+)?)% increased maximum Life$/))) out = '伙伴的最大生命提高 ' + m[1] + '%';
    else if ((m = s.match(/^Shades have (\d+(?:\.\d+)?)% increased maximum Life$/))) out = '暗影的最大生命提高 ' + m[1] + '%';
    else if ((m = s.match(/^(\w+) Skills deal (\d+(?:\.\d+)?)% increased Damage$/))) {
      var sk = ({ Banner: '战旗', Herald: '先驱', Fragment: '碎片', Mark: '印记' })[m[1]] || m[1];
      out = sk + '技能伤害提高 ' + m[2] + '%';
    }
    else if ((m = s.match(/^(\w+) Skills have (\d+(?:\.\d+)?)% increased (Skill Effect Duration|Duration)$/))) {
      var sk2 = ({ Banner: '战旗', Herald: '先驱', Fragment: '碎片', Mark: '印记' })[m[1]] || m[1];
      out = sk2 + '技能' + (m[3] === 'Duration' ? '持续时间' : '的技能效果持续时间') + '提高 ' + m[2] + '%';
    }
    else if ((m = s.match(/^(\d+(?:\.\d+)?)% increased Damage with Hits against Rare and Unique Enemies$/))) out = '对稀有和传奇敌人的击中伤害提高 ' + m[1] + '%';
    else if ((m = s.match(/^(\d+(?:\.\d+)?)% more Spell Damage$/))) out = '法术伤害总增 ' + m[1] + '%';
    else if ((m = s.match(/^(\d+(?:\.\d+)?)% (increased|reduced|more) (.+)$/)) && ZH_INC[m[3]]) {
      out = ZH_INC[m[3]] + (m[2] === 'increased' ? '提高 ' : m[2] === 'reduced' ? '降低 ' : '总增 ') + m[1] + '%';
    }
    else if ((m = s.match(/^(\d+(?:\.\d+)?)% increased (.+)$/)) && /Resistance/.test(m[2])) {
      out = zhRes(m[2]) + '提高 ' + m[1] + '%';
    }
    else if ((m = s.match(/^\+(\d+(?:\.\d+)?)% to (.+)$/))) {
      var t = m[2];
      if (ZH_ATTR[t]) out = '+' + m[1] + '% ' + ZH_ATTR[t];
      else if (/Resistances$/.test(t)) out = '+' + m[1] + '% ' + zhRes(t);
      else if (t === 'Critical Damage Bonus') out = '+' + m[1] + '% 暴击伤害加成';
      else if (/^Critical Damage Bonus/.test(t)) out = '+' + m[1] + '% 暴击伤害加成';
      else out = '+' + m[1] + '% ' + (ZH_INC[t] || translateResidual(t));
    }
    else if ((m = s.match(/^\+(\d+(?:\.\d+)?) to (.+)$/))) {
      var rest = m[2], v = '+' + m[1];
      if (ZH_ATTR[rest]) out = v + ' ' + ZH_ATTR[rest];
      else if (/^maximum (Life|Mana|Energy Shield)$/.test(rest)) out = v + ' ' + ({ Life: '最大生命', Mana: '最大魔力', 'Energy Shield': '最大能量护盾' })[RegExp.$1];
      else if (rest === 'Armour' || rest === 'Evasion Rating' || rest === 'Accuracy Rating') out = v + ' ' + ({ Armour: '护甲', 'Evasion Rating': '闪避值', 'Accuracy Rating': '命中值' })[rest];
      else if (rest === 'Stun Threshold') out = v + ' 晕眩阈值';
      else if (rest === 'all Attributes') out = v + ' 所有属性';
      else if (rest === 'maximum number of Elemental Infusions') out = '元素灌注上限 ' + v;
      else if (/^Level of all (.+?) Skills?$/.test(rest)) {
        var skn = RegExp.$1.split(' ');
        out = '所有' + skn.map(function (w) {
          return ({ Cold: '冰霜', Fire: '火焰', Lightning: '闪电', Physical: '物理', Chaos: '混沌', Spell: '法术', Melee: '近战', Attack: '攻击', Minion: '召唤', Projectile: '投射物' })[w] || w;
        }).join('') + '技能等级 ' + v;
      }
      else if (ZH_INC[rest]) out = v + ' ' + ZH_INC[rest];
      else out = v + ' ' + translateResidual(rest);
    }
    else if ((m = s.match(/^(\d+(?:\.\d+)?)% increased (.+)$/))) {
      out = translateResidual(m[2]) + '提高 ' + m[1] + '%';
    }
    else if ((m = s.match(/^(\d+(?:\.\d+)?)% reduced (.+)$/))) {
      out = translateResidual(m[2]) + '降低 ' + m[1] + '%';
    }
    else if ((m = s.match(/^(\d+(?:\.\d+)?)% chance to (.+)$/))) {
      out = '有 ' + m[1] + '% 几率' + translateResidual(m[2]);
    }
    else if ((m = s.match(/^(\d+(?:\.\d+)?)% chance (?:for|to) (.+)$/))) {
      out = '有 ' + m[1] + '% 几率' + translateResidual(m[2]);
    }
  
    if (out == null) out = translateResidual(s);
    return (preTag + out).replace(/\s+/g, ' ').trim();
  }
  
  /* 兜底：尚未命中模板时，逐词/逐短语替换，保证不出现整句英文 */
  var ZH_WORDS = [
    ['increased', '提高'], ['reduced', '降低'], ['more', '总增'], ['maximum', '最大'],
    ['Energy Shield Recharge Rate', '能量护盾回复率'], ['Energy Shield', '能量护盾'],
    ['Life Regeneration rate', '生命回复率'], ['Mana Regeneration Rate', '魔力回复率'],
    ['Cast Speed', '施法速度'], ['Attack Speed', '攻击速度'], ['Movement Speed', '移动速度'],
    ['Critical Damage Bonus', '暴击伤害加成'], ['Critical Hit Chance', '暴击率'],
    ['Area of Effect', '范围效果'], ['Skill Effect Duration', '技能效果持续时间'],
    ['Stun Buildup', '晕眩累积'], ['Freeze Buildup', '冰冻累积'],
    ['Damaging Ailments', '伤害性异常状态'], ['Elemental Damage', '元素伤害'],
    ['Physical Damage', '物理伤害'], ['Fire Damage', '火焰伤害'], ['Cold Damage', '冰霜伤害'],
    ['Lightning Damage', '闪电伤害'], ['Chaos Damage', '混沌伤害'], ['Spell Damage', '法术伤害'],
    ['Projectile Damage', '投射物伤害'], ['Totem Damage', '图腾伤害'], ['Trap Damage', '陷阱伤害'],
    ['maximum Life', '最大生命'], ['maximum Mana', '最大魔力'],
    ['Life', '生命'], ['Mana', '魔力'], ['Armour', '护甲'], ['Evasion', '闪避'], ['Spirit', '精魂'],
    ['Strength', '力量'], ['Dexterity', '敏捷'], ['Intelligence', '智力'],
    ['Fire', '火焰'], ['Cold', '冰霜'], ['Lightning', '闪电'], ['Physical', '物理'], ['Chaos', '混沌'],
    ['Spell', '法术'], ['Melee', '近战'], ['Projectile', '投射物'], ['Totem', '图腾'], ['Trap', '陷阱'],
    ['Minion', '召唤物'], ['Banner', '战旗'], ['Flask', '药剂'], ['Charm', '护符'],
    ['Attack', '攻击'], ['Damage', '伤害'], ['Skill', '技能'], ['Skills', '技能'], ['Life Flask', '生命药剂'],
    ['Stun', '晕眩'], ['Freeze', '冰冻'], ['Shock', '感电'], ['Poison', '毒素'], ['Chill', '冰缓'],
    ['Bleeding', '流血'], ['Critical', '暴击'], ['Resistance', '抗性'], ['Duration', '持续时间'],
    ['Chance', '几率'], ['Rate', '速度'], ['per second', '每秒'], ['Enemies', '敌人'], ['Enemy', '敌人'],
    ['Players', '玩家'], ['you', '你'], ['nearby', '周围']
  ];
  
  function translateResidual(phrase) {
    var s = String(phrase == null ? '' : phrase);
    if (ZH_INC[s]) return ZH_INC[s];
    if (/Resistance/.test(s)) { var r = zhRes(s); if (r !== s) return r; }
    var out = s;
    for (var i = 0; i < ZH_WORDS.length; i++) {
      var en = ZH_WORDS[i][0], zh = ZH_WORDS[i][1];
      out = out.replace(new RegExp(en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'), zh);
    }
    return out;
  }
  
  /* ---------- 词条中文 → 英文（英文界面显示国服中文词条 / 中文文本） ---------- */
  /* 与上面的 modZh 相反：把中文词条还原成 PoE 官方英文措辞；原文是英文时原样返回。 */
  var EN_ELEM = { '火焰': 'Fire', '冰霜': 'Cold', '闪电': 'Lightning', '物理': 'Physical', '混沌': 'Chaos', '全元素': 'All Elements', '所有元素': 'All Elements' };
  var EN_COND = {
    '武艺武器': 'Martial Weapon', '法杖或长杖': 'Wand or Staff', '全部装备': 'All Equipment',
    '护甲': 'Armour', '胸甲': 'Body Armour', '头盔': 'Helmet', '手套': 'Gloves', '靴子': 'Boots',
    '盾牌': 'Shield', '法器': 'Focus', '圆盾': 'Buckler', '弓': 'Bow', '弩': 'Crossbow',
    '剑': 'Sword', '斧': 'Axe', '锤': 'Mace', '匕首': 'Dagger', '长矛': 'Spear',
    '长棍': 'Quarterstaff', '法杖': 'Wand', '长杖': 'Staff', '权杖': 'Sceptre',
    '双手剑': 'Two Hand Sword', '单手剑': 'One Hand Sword', '羁绊': 'Bonded'
  };

  var EN_PHRASE = (function () {
    var map = {};
    /* 从 modZh 的英文 → 中文短语表反向生成 */
    Object.keys(ZH_INC).forEach(function (en) {
      var zh = ZH_INC[en];
      if (zh && !map[zh]) map[zh] = en;
    });
    var extra = {
      '最大生命': 'maximum Life', '最大魔力': 'maximum Mana', '最大能量护盾': 'maximum Energy Shield',
      '所有元素抗性': 'all Elemental Resistances', '所有属性': 'all Attributes',
      '火焰抗性': 'Fire Resistance', '冰霜抗性': 'Cold Resistance', '闪电抗性': 'Lightning Resistance', '混沌抗性': 'Chaos Resistance',
      '冰霜与混沌抗性': 'Cold and Chaos Resistances', '火焰与混沌抗性': 'Fire and Chaos Resistances',
      '闪电与混沌抗性': 'Lightning and Chaos Resistances', '火焰与冰霜抗性': 'Fire and Cold Resistances',
      '护甲、闪避和能量护盾': 'Armour, Evasion and Energy Shield', '护甲和闪避': 'Armour and Evasion',
      '护甲': 'Armour', '闪避值': 'Evasion Rating', '闪避': 'Evasion', '能量护盾': 'Energy Shield',
      '攻击速度': 'Attack Speed', '施法速度': 'Cast Speed', '移动速度': 'Movement Speed', '动作速度': 'Action Speed',
      '技能效果持续时间': 'Skill Effect Duration', '护符效果持续时间': 'Charm Effect Duration', '感电持续时间': 'Shock Duration',
      '魔力回复率': 'Mana Regeneration Rate', '生命回复率': 'Life Regeneration rate', '能量护盾回复率': 'Energy Shield Recharge Rate',
      '晕眩累积': 'Stun Buildup', '冰冻累积': 'Freeze Buildup', '定身累积': 'Immobilisation Buildup',
      '暴击伤害加成': 'Critical Damage Bonus', '法术暴击伤害加成': 'Critical Spell Damage Bonus',
      '暴击率': 'Critical Hit Chance', '法术暴击率': 'Critical Hit Chance for Spells',
      '格挡率': 'Block chance', '命中值': 'Accuracy Rating', '精魂': 'Spirit',
      '物理伤害': 'Physical Damage', '火焰伤害': 'Fire Damage', '冰霜伤害': 'Cold Damage', '闪电伤害': 'Lightning Damage',
      '混沌伤害': 'Chaos Damage', '元素伤害': 'Elemental Damage', '法术伤害': 'Spell Damage',
      '投射物伤害': 'Projectile Damage', '图腾伤害': 'Totem Damage', '陷阱伤害': 'Trap Damage',
      '范围效果': 'Area of Effect', '存在范围效果': 'Presence Area of Effect',
      '力量': 'Strength', '敏捷': 'Dexterity', '智力': 'Intelligence', '执政官': 'Archon',
      '生命': 'Life', '魔力': 'Mana', '法术': 'Spell', '近战': 'Melee', '投射物': 'Projectile',
      '图腾': 'Totem', '陷阱': 'Trap', '召唤物': 'Minions', '召唤生物': 'Minions', '召唤': 'Minion',
      '战旗': 'Banner', '先驱': 'Herald', '碎片': 'Fragment', '印记': 'Mark', '药剂': 'Flask', '护符': 'Charm',
      '攻击': 'Attack', '伤害': 'Damage', '技能': 'Skill', '技能等级': 'Skill Levels',
      '晕眩': 'Stun', '冰冻': 'Freeze', '感电': 'Shock', '毒素': 'Poison', '冰缓': 'Chill', '流血': 'Bleeding',
      '暴击': 'Critical', '抗性': 'Resistance', '元素': 'Elemental', '物理': 'Physical',
      '火焰': 'Fire', '冰霜': 'Cold', '闪电': 'Lightning', '混沌': 'Chaos',
      '持续时间': 'Duration', '几率': 'Chance', '速度': 'Rate', '每秒': 'per second', '敌人': 'Enemies', '玩家': 'Players',
      '你': 'you', '周围': 'nearby', '物品稀有度': 'Item Rarity', '物品数量': 'Item Quantity', '稀有度': 'Rarity',
      '掉落': 'Drop', '光环': 'Aura', '诅咒': 'Curse', '异常状态': 'Ailments', '能量球': 'Charge', '格挡': 'Block',
      '属性需求': 'Attribute Requirements', '插槽绑定': 'Socket-bound', '所有': 'all',
      '提高': 'increased', '降低': 'reduced', '总增': 'more', '增加': 'increased', '最大': 'maximum',
      '亵渎': 'Desecrated', '工艺': 'Crafted', '分裂': 'Fractured', '烙印': 'Fractured',
      '前缀': 'Prefix', '后缀': 'Suffix', '固有': 'Implicit', '附魔': 'Enchant', '符文': 'Rune',
      '羁绊': 'Bonded', '武艺武器': 'Martial Weapon', '法杖或长杖': 'Wand or Staff', '全部装备': 'All Equipment',
      '胸甲': 'Body Armour', '头盔': 'Helmet', '手套': 'Gloves', '靴子': 'Boots', '盾牌': 'Shield', '法器': 'Focus',
      '圆盾': 'Buckler', '弓': 'Bow', '弩': 'Crossbow', '剑': 'Sword', '斧': 'Axe', '锤': 'Mace', '匕首': 'Dagger',
      '长矛': 'Spear', '长棍': 'Quarterstaff', '法杖': 'Wand', '长杖': 'Staff', '权杖': 'Sceptre',
      '双手剑': 'Two Hand Sword', '单手剑': 'One Hand Sword',
      '药剂的生命回复量': 'Life Recovery from Flasks', '护符充能消耗': 'Charm Charges used',
      '你造成的感电幅度': 'Magnitude of Shock you inflict', '你造成的毒素幅度': 'Magnitude of Poison you inflict',
      '曝露效果': 'Exposure Effect', '生命偷取量': 'amount of Life Leeched', '完全击碎护甲的效果': 'effect of Fully Broken Armour',
      '攻击和施法速度': 'Attack and Cast Speed', '攻击与施法速度': 'Attack and Cast Speed',
      '护甲、闪避和能量护盾': 'Armour, Evasion and Energy Shield'
    };
    Object.keys(extra).forEach(function (zh) { map[zh] = extra[zh]; });
    return map;
  })();

  var EN_KEYS = Object.keys(EN_PHRASE).sort(function (a, b) { return b.length - a.length; });

  function enResidual(phrase) {
    var s = String(phrase == null ? '' : phrase);
    if (!hasCJK(s)) return s;
    if (Object.prototype.hasOwnProperty.call(EN_PHRASE, s)) return EN_PHRASE[s];
    var out = s;
    for (var i = 0; i < EN_KEYS.length; i++) {
      var k = EN_KEYS[i];
      if (out.indexOf(k) !== -1) out = out.split(k).join(' ' + EN_PHRASE[k] + ' ');
    }
    out = out.replace(/、/g, ', ').replace(/，/g, ', ').replace(/和/g, ' and ');
    return out.replace(/\s+/g, ' ').replace(/\s+([,.;:])/g, '$1').replace(/,\s*,/g, ',').trim();
  }

  function enElem(e) {
    var k = String(e || '').replace(/伤害$/, '').trim();
    return EN_ELEM[k] || enResidual(k);
  }

  function enVerb(v) {
    return v === '降低' ? 'reduced' : v === '总增' ? 'more' : 'increased';
  }

  var EN_RULES = [
    [/^免疫(.+)$/, function (m, x) { return 'Immune to ' + (EN_PHRASE[x] || enResidual(x)); }],
    [/^无法被冰冻$/, 'Cannot be Frozen'],
    [/^插槽绑定$/, 'Socket-bound'],
    [/^拥有\s*(\d+)\s*个护符槽$/, function (m, n) { return 'Has ' + n + ' Charm Slot' + (n === '1' ? '' : 's'); }],
    [/^可额外拥有\s*(\d+)\s*条工艺词缀$/, 'Can have $1 additional Crafted Modifier'],
    [/^每秒回复\s*([\d.]+)\s*生命$/, '$1 Life Regeneration per second'],
    [/^击杀时回复\s*([\d.]+)%\s*(?:的)?最大生命$/, 'Recover $1% of maximum Life on Kill'],
    [/^被敌人击中前回复已损失生命的\s*([\d.]+)%$/, 'Recover $1% of Missing Life before being Hit by an Enemy'],
    [/^每击杀一个敌人获得\s*([\d.]+)\s*(生命|魔力)$/, function (m, n, k) { return 'Gain ' + n + ' ' + (k === '生命' ? 'Life' : 'Mana') + ' per enemy killed'; }],
    [/^被敌人击中时获得\s*([\d.]+)\s*怒气$/, 'Gain $1 Rage when Hit by an Enemy'],
    [/^近战击中时获得\s*([\d.]+)\s*怒气$/, 'Gain $1 Rage on Melee Hit'],
    [/^获得相当于闪避值\s*([\d.]+)%\s*的偏转值$/, 'Gain Deflection Rating equal to $1% of Evasion Rating'],
    [/^(.+?)恢复期流逝加快\s*([\d.]+)%$/, function (m, k, n) { return enResidual(k) + ' recovery period expires ' + n + '% faster'; }],
    [/^伤害性异常状态造成伤害的速度加快\s*([\d.]+)%$/, 'Damaging Ailments deal damage $1% faster'],
    [/^危险物有\s*([\d.]+)%\s*超越几率重新装填$/, 'Hazards have $1% Surpassing Chance to Rearm'],
    [/^获得元素伤害\s*([\d.]+)%\s*的额外(.+?)伤害$/, function (m, n, e) { return 'Gain ' + n + '% of Elemental Damage as Extra ' + enElem(e) + ' Damage'; }],
    [/^获得\s*([\d.]+)%\s*伤害的额外(.+?)伤害$/, function (m, n, e) { return 'Gain ' + n + '% of Damage as Extra ' + enElem(e) + ' Damage'; }],
    [/^获得相当于\s*([\d.]+)%\s*伤害的额外所有元素伤害$/, 'Gain $1% of Damage as Extra Damage of all Elements'],
    [/^吸取\s*([\d.]+)%\s*物理(攻击)?伤害作为(生命|魔力)$/, function (m, n, atk, k) { return 'Leech ' + n + '% of Physical' + (atk ? ' Attack' : '') + ' Damage as ' + (k === '生命' ? 'Life' : 'Mana'); }],
    [/^获得能量球时，?\s*有\s*([\d.]+)%\s*几率额外获得\s*1\s*个随机能量球$/, '$1% chance to gain an additional random Charge when you gain a Charge'],
    [/^收集元素灌注时，?\s*有\s*([\d.]+)%\s*几率额外获得\s*1\s*个同类型元素灌注$/, '$1% chance when collecting an Elemental Infusion to gain an additional Elemental Infusion of the same type'],
    [/^([\d.]+)%\s*的伤害在扣除生命前先由魔力承受$/, '$1% of Damage is taken from Mana before Life'],
    [/^承受的元素伤害有\s*([\d.]+)%\s*回复为(能量护盾|魔力|生命)$/, function (m, n, k) { return n + '% of Elemental Damage taken Recouped as ' + EN_PHRASE[k]; }],
    [/^承受的伤害有\s*([\d.]+)%\s*回复为(能量护盾|魔力|生命)$/, function (m, n, k) { return n + '% of Damage taken Recouped as ' + EN_PHRASE[k]; }],
    [/^药剂的\s*([\d.]+)%\s*回复立即生效$/, '$1% of Flask Recovery applied Instantly'],
    [/^药剂每秒获得\s*([\d.]+)\s*点充能$/, 'Flasks gain $1 charges per Second'],
    [/^感电几率提高\s*([\d.]+)%$/, '$1% increased chance to Shock'],
    [/^造成的晕眩累积提高\s*([\d.]+)%$/, 'Causes $1% increased Stun Buildup'],
    [/^伤害穿透\s*([\d.]+)%\s*火焰抗性$/, 'Damage Penetrates $1% Fire Resistance'],
    [/^攻击附加\s*([\d.]+)\s*至\s*([\d.]+)\s*(火焰|冰霜|闪电|物理|混沌)伤害$/, function (m, a, b, e) { return 'Adds ' + a + ' to ' + b + ' ' + enElem(e) + ' Damage to Attacks'; }],
    [/^附加\s*([\d.]+)\s*至\s*([\d.]+)\s*(火焰|冰霜|闪电|物理|混沌)伤害$/, function (m, a, b, e) { return 'Adds ' + a + ' to ' + b + ' ' + enElem(e) + ' Damage'; }],
    [/^荆棘反射\s*([\d.]+)\s*至\s*([\d.]+)\s*物理伤害$/, '$1 to $2 Physical Thorns damage'],
    [/^护甲的\s*([\d.]+)%\s*也作用于元素伤害$/, '+$1% of Armour also applies to Elemental Damage'],
    [/^物理法术击中造成流血$/, 'Physical Spell Hits inflict Bleeding'],
    [/^你身上的冰缓持续时间缩短\s*([\d.]+)%$/, '$1% reduced Chill Duration on you'],
    [/^诅咒激活速度加快\s*([\d.]+)%$/, '$1% faster Curse Activation'],
    [/^能量护盾回复提前\s*([\d.]+)%\s*开始$/, '$1% faster start of Energy Shield Recharge'],
    [/^护符充能消耗(提高|降低)\s*([\d.]+)%$/, function (m, v, n) { return n + '% ' + (v === '提高' ? 'increased' : 'reduced') + ' Charm Charges used'; }],
    [/^属性需求(提高|降低)\s*([\d.]+)%$/, function (m, v, n) { return n + '% ' + (v === '提高' ? 'increased' : 'reduced') + ' Attribute Requirements'; }],
    [/^召唤物伤害提高\s*([\d.]+)%$/, 'Minions deal $1% increased Damage'],
    [/^召唤物的攻击和施法速度提高\s*([\d.]+)%$/, 'Minions have $1% increased Attack and Cast Speed'],
    [/^召唤物的所有元素抗性\s*\+?\s*([\d.]+)%$/, 'Minions have +$1% to all Elemental Resistances'],
    [/^奉献技能的最大生命提高\s*([\d.]+)%$/, 'Offerings have $1% increased Maximum Life'],
    [/^伙伴的最大生命提高\s*([\d.]+)%$/, 'Companions have $1% increased maximum Life'],
    [/^暗影的最大生命提高\s*([\d.]+)%$/, 'Shades have $1% increased maximum Life'],
    [/^(战旗|先驱|碎片|印记)技能伤害提高\s*([\d.]+)%$/, function (m, k, n) { return EN_PHRASE[k] + ' Skills deal ' + n + '% increased Damage'; }],
    [/^(战旗|先驱|碎片|印记)技能.*持续时间提高\s*([\d.]+)%$/, function (m, k, n) { return EN_PHRASE[k] + ' Skills have ' + n + '% increased Skill Effect Duration'; }],
    [/^对稀有和传奇敌人的击中伤害提高\s*([\d.]+)%$/, '$1% increased Damage with Hits against Rare and Unique Enemies'],
    [/^法术伤害总增\s*([\d.]+)%$/, '$1% more Spell Damage'],
    [/^你造成的感电幅度提高\s*([\d.]+)%$/, '$1% increased Magnitude of Shock you inflict'],
    [/^你造成的毒素幅度提高\s*([\d.]+)%$/, '$1% increased Magnitude of Poison you inflict'],
    [/^曝露效果提高\s*([\d.]+)%$/, '$1% increased Exposure Effect'],
    [/^物品稀有度提高\s*([\d.]+)%$/, '$1% increased Rarity of Items found'],
    [/^物品数量提高\s*([\d.]+)%$/, '$1% increased Item Quantity'],
    /* 技能等级 */
    [/^所有(.+?)技能等级\s*([+-][\d.]+)$/, function (m, k, v) { return v + ' to Level of all ' + enResidual(k) + ' Skills'; }],
    [/^所有技能等级\s*([+-][\d.]+)$/, '$1 to Level of all Skills'],
    [/^([+-][\d.]+)%?\s*所有(.+?)技能等级$/, function (m, v, k) { return v + ' to Level of all ' + enResidual(k) + ' Skills'; }],
    /* 所有元素抗性等加值（+N% 前缀） */
    [/^([+-][\d.]+)%\s*(.+)$/, function (m, v, rest) { return v + '% to ' + (EN_PHRASE[rest] || enResidual(rest)); }],
    [/^([+-][\d.]+)\s+(.+)$/, function (m, v, rest) { return v + ' to ' + (EN_PHRASE[rest] || enResidual(rest)); }],
    /* 国服常见语序：属性名 + 数值 */
    [/^(.+?)[\s:：]*([+-][\d.]+)%$/, function (m, k, v) { return v + '% to ' + (EN_PHRASE[k.trim()] || enResidual(k)); }],
    [/^(.+?)[\s:：]*([+-][\d.]+)$/, function (m, k, v) { return v + ' to ' + (EN_PHRASE[k.trim()] || enResidual(k)); }],
    /* 通用提高 / 降低 / 总增 / 增加 */
    [/^(.+?)(提高|降低|总增|增加)\s*([\d.]+)%$/, function (m, subj, v, n) { return n + '% ' + enVerb(v) + ' ' + (EN_PHRASE[subj.trim()] || enResidual(subj)); }],
    [/^([\d.]+)%\s*(提高|降低|总增|增加)\s*(.+)$/, function (m, n, v, subj) { return n + '% ' + enVerb(v) + ' ' + (EN_PHRASE[subj.trim()] || enResidual(subj)); }],
    [/^(提高|降低|总增|增加)\s*([\d.]+)%\s*(.+)$/, function (m, v, n, subj) { return n + '% ' + enVerb(v) + ' ' + (EN_PHRASE[subj.trim()] || enResidual(subj)); }],
    [/^([\d.]+)%\s*(?:的)?(.+?)(提高|降低|总增|增加)$/, function (m, n, subj, v) { return n + '% ' + enVerb(v) + ' ' + (EN_PHRASE[subj.trim()] || enResidual(subj)); }],
    /* 几率 */
    [/^有?\s*([\d.]+)%\s*几率(?:造成|施加|获得)?(.+)$/, function (m, n, rest) { return n + '% chance to ' + enResidual(rest).replace(/^to\s+/i, ''); }]
  ];

  function condEn(name) {
    var k = String(name == null ? '' : name).trim();
    return EN_COND[k] || EN_PHRASE[k] || enResidual(k);
  }
  var EN_COND_KEYS = Object.keys(EN_COND).sort(function (a, b) { return b.length - a.length; });

  function modEn(raw) {
    if (raw == null) return '';
    var rawStr = String(raw);
    var cleaned = zhCleanRanges(cleanMarkup(raw).replace(/\s+/g, ' ').trim());
    if (!cleaned) return '';
    if (!hasCJK(cleaned)) return cleaned;
    var s = cleaned;
    /* 修饰符头 { Desecrated Modifier — 亵渎 } / { 亵渎 } */
    if (/^\{.*\}$/.test(s)) {
      var inner = s.replace(/^\{\s*/, '').replace(/\s*\}$/, '').trim();
      var hp = inner.split(/\s*[—–]\s*/);
      var head = hp[0].trim();
      if (!hasCJK(head) && /Modifier$/.test(head)) return '{ ' + head + ' }';
      var zhName = hp[hp.length - 1].trim();
      var enName = EN_PHRASE[zhName] || enResidual(zhName);
      if (!/Modifier$/.test(enName)) enName += ' Modifier';
      return '{ ' + enName + ' }';
    }
    var pre = '';
    /* 条件前缀：优先识别原始文本的【…】/[...|…]（cleanMarkup 会去掉括号） */
    var pm0 = /^\s*(?:【([^】]+)】|\[[^\]|]*\|([^\]]+)\])\s*[:：]?\s*/.exec(rawStr);
    if (pm0) {
      var ctext = (pm0[1] || pm0[2] || '').trim();
      pre = ctext.split(/\s*·\s*/).map(condEn).join(' ') + ': ';
      var left = rawStr.replace(/^\s*【[^】]+】\s*[:：]?\s*/, '').replace(/^\s*\[[^\]|]*\|[^\]]+\]\s*[:：]?\s*/, '');
      s = zhCleanRanges(cleanMarkup(left).replace(/\s+/g, ' ').trim());
      if (!s) return pre.replace(/:\s*$/, '').trim();
    } else if (hasCJK(cleaned)) {
      /* 已清洗掉括号的中文条件前缀（如 "羁绊+20 最大生命"）：只剥离明确的条件词 */
      for (var ci = 0; ci < EN_COND_KEYS.length; ci++) {
        var ck = EN_COND_KEYS[ci];
        if (cleaned.indexOf(ck) !== 0 || cleaned.length <= ck.length) continue;
        var rest = cleaned.slice(ck.length);
        var strong = ck === '羁绊' || ck === '武艺武器' || ck === '全部装备' ||
          /^\s*[:：·]/.test(rest) || /^\s*(?:[+\-\d]|所有|最大)/.test(rest);
        if (!strong) continue;
        pre = condEn(ck) + ': ';
        s = rest.replace(/^\s*[:：·]?\s*/, '');
        break;
      }
    }
    if (!s) return pre.replace(/:\s*$/, '').trim();
    for (var i = 0; i < EN_RULES.length; i++) {
      var re = EN_RULES[i][0];
      if (re.test(s)) {
        var out = s.replace(re, EN_RULES[i][1]);
        if (out !== s) return (pre + out).replace(/\s+/g, ' ').trim();
      }
    }
    return (pre + enResidual(s)).replace(/\s+/g, ' ').trim();
  }

  if (typeof module !== 'undefined') module.exports = { modZh: modZh, modEn: modEn, cleanMarkup: cleanMarkup };

  function modZhDisplay(raw) { return modZh(raw); }

  /* 接口里的 explicitMods/implicitMods 是对象数组 { description, flags }，runeMods 等是字符串数组 */
  function flagHeader(flags) {
    if (!isObj(flags)) return '';
    if (flags.desecrated) return '{ Desecrated Modifier — 亵渎 }';
    if (flags.forgemarked) return '{ Fractured Modifier — 烙印 }';
    if (flags.fractured) return '{ Fractured Modifier — 分裂 }';
    if (flags.crafted) return '{ Crafted Modifier — 工艺 }';
    return '';
  }

  function modEntryText(x) {
    if (typeof x === 'string') return x;
    if (!isObj(x)) return '';
    var d = x.description || x.text || x.mod || x.name || '';
    return typeof d === 'string' ? d : '';
  }

  /* 交易接口词缀对象里的 mods[].tier（如 P1=前缀 1 阶、S4=后缀 4 阶） */
  function tierFromMods(mods) {
    if (!Array.isArray(mods)) return null;
    for (var i = 0; i < mods.length; i++) {
      var m = mods[i];
      if (!isObj(m)) continue;
      var t = m.tier != null ? String(m.tier).trim() : '';
      if (!t) continue;
      var mm = /^([A-Za-z]*)\s*(\d+)$/.exec(t);
      if (!mm) continue;
      var letter = (mm[1] || '').toUpperCase();
      var pos = letter.indexOf('P') === 0 ? 'prefix' : (letter.indexOf('S') === 0 ? 'suffix' : '');
      var out = { tier: parseInt(mm[2], 10), raw: t };
      if (pos) out.pos = pos;
      if (typeof m.name === 'string' && m.name.trim()) out.name = m.name.trim();
      if (m.level != null && isFinite(Number(m.level))) out.level = Number(m.level);
      return out;
    }
    return null;
  }

  function entryFlagPos(flags) {
    if (!isObj(flags)) return '';
    if (flags.desecrated) return 'desecrated';
    if (flags.forgemarked || flags.fractured) return 'fractured';
    if (flags.crafted) return 'crafted';
    return '';
  }

  /* 每个原始词缀条目的自描述信息：来源（亵渎/分裂/工艺）+ 等阶 + 前缀/后缀 + 词缀名 */
  function modEntryMeta(x) {
    if (!isObj(x)) return null;
    var meta = { flagPos: entryFlagPos(x.flags), pos: '', tier: null, name: '' };
    var t = tierFromMods(x.mods);
    if (t) {
      meta.tier = t.tier;
      if (t.pos) meta.pos = t.pos;
      if (t.name) meta.name = t.name;
    }
    return meta;
  }

  function modList(arr, metaOut) {
    if (!Array.isArray(arr)) return [];
    var out = [];
    for (var i = 0; i < arr.length; i++) {
      var x = arr[i];
      var raw = modEntryText(x);
      if (!raw) continue;
      var em = modEntryMeta(x);
      if (isObj(x)) {
        var hd = flagHeader(x.flags);
        if (hd) { out.push(hd); if (metaOut) metaOut.push(null); }
      }
      var parts = String(raw).split(/\r?\n/);
      var merged = [];
      for (var j = 0; j < parts.length; j++) {
        var line = cleanMarkup(parts[j].replace(/\s+/g, ' ').trim());
        if (!line) continue;
        /* 自动换行的续行（小写开头）并回上一行，避免词条被拆成两半 */
        if (merged.length && /^[a-z]/.test(line) && !/^\{/.test(merged[merged.length - 1])) {
          merged[merged.length - 1] += ' ' + line;
        } else {
          merged.push(line);
        }
      }
      for (var k2 = 0; k2 < merged.length; k2++) {
        out.push(merged[k2]);
        if (metaOut) metaOut.push(em);
      }
    }
    return out;
  }

  /* 与 collectMods 同顺序的逐行元信息（每条原始词缀条目 → 该条目所有输出行共用一份 meta） */
  function collectModsMeta(item) {
    var meta = {};
    if (!isObj(item)) return meta;
    Object.keys(item).forEach(function (k) {
      if (/Mods$/.test(k) && Array.isArray(item[k]) && item[k].length) {
        var arr = [];
        modList(item[k], arr);
        if (arr.length) meta[k] = arr;
      }
    });
    return meta;
  }

  function collectMods(item) {
    var mods = {};
    if (!isObj(item)) return mods;
    Object.keys(item).forEach(function (k) {
      if (/Mods$/.test(k) && Array.isArray(item[k]) && item[k].length) {
        var list = modList(item[k]);
        if (list.length) mods[k] = list;
      }
    });
    return mods;
  }

  /* 记录可用词缀：优先用 rawItem（老记录的 mods 可能已在旧版解析时丢失），缺失的再用已保存的 mods 补 */
  function recordMods(rec) {
    var out = {};
    if (!isObj(rec)) return out;
    var raw = isObj(rec.rawItem) ? collectMods(rec.rawItem) : {};
    var stored = isObj(rec.mods) ? rec.mods : {};
    var keys = Object.keys(raw);
    Object.keys(stored).forEach(function (k) { if (keys.indexOf(k) === -1) keys.push(k); });
    keys.forEach(function (k) {
      var a = raw[k], b = stored[k];
      var arr = (Array.isArray(a) && a.length) ? a : (Array.isArray(b) && b.length ? b : []);
      if (arr.length) out[k] = arr;
    });
    return out;
  }

  /* 插槽内的符文 / 灵魂核心 / 武器自带技能宝石 */
  function extractSocketed(item) {
    if (!isObj(item) || !Array.isArray(item.socketedItems)) return [];
    var out = [];
    item.socketedItems.forEach(function (si) {
      if (!isObj(si)) return;
      var lines = [];
      var seen = {};
      ['bondedMods', 'runeMods', 'enchantMods', 'implicitMods', 'explicitMods', 'desecratedMods', 'fracturedMods'].forEach(function (k) {
        if (!Array.isArray(si[k])) return;
        /* 单独成行的条件标签（Bonded: / Armour: 等）只作用于同一组内其后的词条 */
        var rootLabel = '', leafLabel = '';
        modList(si[k]).forEach(function (l) {
          if (!l || /^\{.*\}$/.test(l)) return;
          var lm = l.match(/^([A-Za-z][A-Za-z \/-]*):\s*$/);
          if (lm) {
            if (lm[1] === 'Bonded' || lm[1] === 'ShamanOnlyMods') rootLabel = 'Bonded';
            else leafLabel = lm[1];
            return;
          }
          /* 带内联条件的新词条（如 "Martial Weapon: ..."）会结束前一个叶标签 */
          if (/^[A-Z][A-Za-z /-]+:\s+\S/.test(l)) leafLabel = '';
          var full = (rootLabel ? rootLabel + ': ' : '') + (leafLabel ? leafLabel + ': ' : '') + l;
          if (seen[full]) return;
          seen[full] = 1;
          lines.push(full);
        });
      });
      var stats = [];
      if (Array.isArray(si.gemTabs)) {
        si.gemTabs.forEach(function (tab) {
          if (!isObj(tab) || !Array.isArray(tab.pages)) return;
          tab.pages.forEach(function (pg) {
            if (!isObj(pg) || !Array.isArray(pg.stats)) return;
            pg.stats.forEach(function (st) {
              var s = cleanMarkup(String(st || '').trim());
              if (s && stats.indexOf(s) === -1) stats.push(s);
            });
          });
        });
      }
      out.push({
        name: cleanMarkup(si.name || si.typeLine || si.baseType || ''),
        baseType: cleanMarkup(si.baseType || ''),
        kind: (si.gemSkill || si.frameType === 4) ? 'gem' : 'other',
        rarity: rarityOf(si),
        icon: si.icon || si.socketedIcon || '',
        props: fmtProps(si.properties),
        lines: lines,
        stats: stats,
        descr: cleanMarkup(si.secDescrText || si.descrText || '')
      });
    });
    return out;
  }

  function extractGrantedSkills(item) {
    if (!isObj(item) || !Array.isArray(item.grantedSkills)) return [];
    var out = [];
    item.grantedSkills.forEach(function (g) {
      if (!isObj(g)) return;
      var vals = Array.isArray(g.values) ? g.values.map(function (v) {
        return cleanMarkup(Array.isArray(v) ? v[0] : v);
      }).filter(Boolean).join(' / ') : '';
      var nm = cleanMarkup(g.name || '');
      if (nm || vals) out.push((nm ? nm + ': ' : '') + vals);
    });
    return out;
  }

  var REQ_ZH = { level: '等级', str: '力量', strength: '力量', dex: '敏捷', dexterity: '敏捷', int: '智力', intelligence: '智力' };

  function extractRequirements(item) {
    if (!isObj(item) || !Array.isArray(item.requirements)) return [];
    var out = [];
    item.requirements.forEach(function (r) {
      if (!isObj(r)) return;
      var nm = cleanMarkup(r.name || '').replace(/[:：]\s*$/, '').trim();
      var zh = REQ_ZH[String(nm).toLowerCase()] || nm;
      var vals = Array.isArray(r.values) ? r.values.map(function (v) {
        return cleanMarkup(Array.isArray(v) ? v[0] : v);
      }).filter(Boolean).join(' / ') : '';
      if (zh || vals) out.push((zh ? zh + ' ' : '') + vals);
    });
    return out;
  }

  function flavourText(item) {
    if (!isObj(item)) return '';
    var f = item.flavourText;
    if (Array.isArray(f)) return f.map(function (x) { return cleanMarkup(x); }).filter(Boolean).join(' ');
    return cleanMarkup(f || '');
  }

  /* ---------- 词缀（词条）解析与分类 ---------- */

  var MOD_KINDS = {
    implicitMods: { key: 'implicit', label: '固有词缀 · Implicit' },
    explicitMods: { key: 'explicit', label: '词缀 · Explicit' },
    runeMods: { key: 'rune', label: '符文 · Rune' },
    enchantMods: { key: 'enchant', label: '附魔 · Enchant' },
    desecratedMods: { key: 'desecrated', label: '亵渎 · Desecrated' },
    fracturedMods: { key: 'fractured', label: '分裂 · Fractured' }
  };

  var KIND_ORDER = ['implicit', 'explicit', 'rune', 'enchant', 'desecrated', 'fractured'];

  var POS_META = {
    prefix: { badge: '前', label: '前缀', cls: 'pos-pre' },
    suffix: { badge: '后', label: '后缀', cls: 'pos-suf' },
    implicit: { badge: '固', label: '固有词缀', cls: 'pos-imp' },
    rune: { badge: '符', label: '符文词缀', cls: 'pos-rune' },
    enchant: { badge: '附', label: '附魔词缀', cls: 'pos-ench' },
    desecrated: { badge: '渎', label: '亵渎词缀', cls: 'pos-desec' },
    fractured: { badge: '裂', label: '分裂词缀', cls: 'pos-frac' },
    crafted: { badge: '工', label: '工艺词缀', cls: 'pos-craft' },
    '': { badge: '词', label: '词缀', cls: 'pos-unk' }
  };

  var MOD_CATS = [
    { key: 'skill', label: '技能等级', color: '#ff9f43', re: /level of .*skills?|to level of|skill levels?|grants? skill|技能等级|所有.*技能|全部.*技能|赋予技能|获得技能/i },
    { key: 'spirit', label: '精魂', color: '#4fd8cf', re: /spirit|精魂/i },
    { key: 'life', label: '生命', color: '#ff7085', re: /\blife\b|生命/i },
    { key: 'es', label: '能量护盾', color: '#8fd3ff', re: /energy shield|能量护盾|护盾/i },
    { key: 'mana', label: '魔力', color: '#7c9dff', re: /\bmana\b|魔力/i },
    { key: 'res', label: '抗性', color: '#ffc440', re: /resistance|抗性/i },
    { key: 'attr', label: '属性', color: '#c9a6ff', re: /\b(strength|dexterity|intelligence)\b|all attributes|attribute requirement|attributes|力量|敏捷|智慧|能力值|属性|全属性/i },
    { key: 'speed', label: '攻击/施法速度', color: '#6fdc9a', re: /attack speed|cast speed|攻击速度|施法速度|动作速度/i },
    { key: 'crit', label: '暴击/命中', color: '#ff6b6b', re: /critical|accuracy|暴击|命中/i },
    { key: 'elem', label: '元素伤害', color: '#ff9457', re: /fire damage|cold damage|lightning damage|elemental damage|all elements|extra damage|damage as extra|火焰伤害|冰霜伤害|闪电伤害|元素伤害/i },
    { key: 'phys', label: '物理伤害', color: '#d6d6e0', re: /physical damage|物理伤害/i },
    { key: 'chaos', label: '混沌伤害', color: '#b07cff', re: /chaos damage|混沌伤害/i },
    { key: 'dot', label: '持续/异常', color: '#e07be0', re: /ignite|bleeding|\bbleed\b|poison|ailment|freeze|shock|chill|stun|frozen|点燃|流血|中毒|异常|晕眩|冰冻|感电|冰缓|腐化之血/i },
    { key: 'def', label: '护甲/闪避/格挡', color: '#9ab0d8', re: /\barmou?r\b|evasion|block|护甲|闪避|格挡/i },
    { key: 'minion', label: '召唤/仆从', color: '#d4a373', re: /minion|summon|companion|revive|召唤|仆从|魔侍|复活|伙伴/i },
    { key: 'proj', label: '投射物', color: '#8bd17c', re: /projectile|投射物/i },
    { key: 'move', label: '移动速度', color: '#7fe0c3', re: /movement speed|移动速度/i },
    { key: 'spell', label: '法术/范围/冷却', color: '#8bb8ff', re: /spell damage|skill (?:effect )?duration|area of effect|cooldown|totem|trap|curse|banner|mark skill|hazard|shapeshift|exposure|shade|damage with (?:swords?|axes?|maces?|daggers?|claws?|spears?|quarterstaves?|staves?|wands?|bows?|crossbows?)|法术伤害|技能效果|范围效果|冷却|图腾|陷阱|诅咒|战旗|持续时间/i },
    { key: 'leech', label: '吸取/击杀', color: '#ff8fa3', re: /leech|on kill|on hit|吸取|击杀|击中时|偷取|击败/i },
    { key: 'util', label: '掉落/功能', color: '#f0d264', re: /rarity|quantity|pack size|gold|light radius|charm|flask|rage|affinity|archon|crafted modifier|物品稀有度|稀有度|掉落数量|金币|光照|照亮|药剂|护符|咒符|魅力/i },
    { key: 'other', label: '其他词条', color: '#9a90b5', re: null }
  ];

  var TAG_ZH = {
    damage: '伤害', elemental: '元素', fire: '火焰', cold: '冰霜', lightning: '闪电', chaos: '混沌',
    physical: '物理', life: '生命', mana: '魔力', resistance: '抗性', attack: '攻击', cast: '施法',
    speed: '速度', critical: '暴击', attribute: '属性', attributes: '属性', minion: '召唤物', minions: '召唤物',
    projectile: '投射物', projectiles: '投射物', spell: '法术', spells: '法术', area: '范围', aura: '光环',
    curse: '诅咒', ailment: '异常', ailments: '异常', defences: '防御', defence: '防御', defense: '防御',
    'energy shield': '能量护盾', skill: '技能', skills: '技能', support: '辅助', spirit: '精魂',
    movement: '移动', conditional: '条件', local: '本地', global: '全局', duration: '持续时间', trap: '陷阱',
    mine: '地雷', totem: '图腾', warcry: '战吼', command: '指令', companion: '伙伴', rarity: '稀有度',
    drop: '掉落', socket: '插槽', gem: '宝石', melee: '近战', trigger: '触发', channelling: '引导',
    stun: '晕眩', bleed: '流血', bleeding: '流血', poison: '中毒', ignite: '点燃', shock: '感电',
    freeze: '冰冻', chill: '冰缓', mark: '印记', charge: '能量球', flask: '药剂', charm: '护符',
    waystone: '碑牌', accuracy: '命中', leech: '吸取', recovery: '回复', regeneration: '再生',
    'item quantity': '物品数量', quantity: '数量', 'pack size': '怪物规模', gold: '金币', light: '光照'
  };

  function modCat(key) {
    for (var i = 0; i < MOD_CATS.length; i++) if (MOD_CATS[i].key === key) return MOD_CATS[i];
    return { key: key || 'other', label: '其他词条', color: '#9a90b5', re: null };
  }

  function tagZh(t) {
    var s = String(t == null ? '' : t).trim();
    if (!s) return '';
    return TAG_ZH[s.toLowerCase()] || s;
  }

  function classifyModText(text, tags) {
    var s = String(text == null ? '' : text);
    var out = [];
    for (var i = 0; i < MOD_CATS.length; i++) {
      var c = MOD_CATS[i];
      if (c.re && c.re.test(s)) out.push(c.key);
    }
    if (!out.length) {
      var t = Array.isArray(tags) ? tags.join(' ') : '';
      if (t) {
        for (var j = 0; j < MOD_CATS.length; j++) {
          var c2 = MOD_CATS[j];
          if (c2.re && c2.re.test(t)) out.push(c2.key);
        }
      }
    }
    if (!out.length) out.push('other');
    return out;
  }

  function parseModHeader(line) {
    var inner = String(line || '').replace(/^\s*\{/, '').replace(/\}\s*$/, '').trim();
    var pos = '';
    if (/prefix|前缀/i.test(inner)) pos = 'prefix';
    else if (/suffix|后缀/i.test(inner)) pos = 'suffix';
    else if (/implicit|固定|基底|固有/i.test(inner)) pos = 'implicit';
    else if (/enchant|附魔/i.test(inner)) pos = 'enchant';
    else if (/rune|augment|符文|镶嵌|鑲嵌|增幅器/i.test(inner)) pos = 'rune';
    else if (/desecrat|亵渎|褻瀆|渎灵/i.test(inner)) pos = 'desecrated';
    else if (/fractur|分裂|破裂/i.test(inner)) pos = 'fractured';
    else if (/crafted|工艺|工藝/i.test(inner)) pos = 'crafted';

    var name = '';
    var nm = inner.match(/["“”]([^"“”]+)["“”]/);
    if (nm) name = nm[1].trim();

    var tier = null;
    var tm = inner.match(/Tier\s*[:：]?\s*(\d+)/i) || inner.match(/(?:等阶|階級|阶级|階級)\s*[:：]?\s*(\d+)/) || inner.match(/\bT(\d+)\b/);
    if (tm) tier = parseInt(tm[1], 10);

    var tags = [];
    var parts = inner.split(/\s*[—–]\s*/);
    if (parts.length < 2) parts = inner.split(/\s+-\s+/);
    if (parts.length >= 2) {
      var rest = parts.slice(1).join(' ').replace(/[{}]/g, '');
      var sep = hasCJK(rest) ? /[,，、\s]+/ : /[,，、]/;
      tags = rest.split(sep).map(function (x) { return x.trim(); }).filter(function (x) {
        return x && !/^(?:tier|等阶|階級|阶级|阶)\b/i.test(x) && !/^\d+$/.test(x);
      });
    }
    return { pos: pos, name: name, tier: tier, tags: tags };
  }

  function parseAffixes(rec) {
    if (!isObj(rec)) return [];
    var mods = recordMods(rec);
    if (!Object.keys(mods).length) return [];
    var metaMap = rec.rawItem ? collectModsMeta(rec.rawItem) : {};

    var keyList = [];
    Object.keys(MOD_KINDS).forEach(function (k) { if (Array.isArray(mods[k])) keyList.push(k); });
    Object.keys(mods).forEach(function (k) { if (keyList.indexOf(k) === -1 && Array.isArray(mods[k])) keyList.push(k); });

    var out = [];
    keyList.forEach(function (key) {
      var meta = MOD_KINDS[key] || { key: key, label: key };
      var cur = null;
      mods[key].forEach(function (raw, idx) {
        if (typeof raw !== 'string') return;
        var line = raw.replace(/\s+/g, ' ').trim();
        if (!line) return;
        if (/^\{.*\}$/.test(line)) { cur = parseModHeader(line); return; }
        var em = (metaMap[key] && metaMap[key][idx]) || null;
        var pos, name, tier, tags;
        if (em) {
          /* 接口对象词缀：每条自带来源/前后缀/等阶，不沿用上一条的头部，避免来源串到后续词缀 */
          pos = em.flagPos || em.pos || (meta.key === 'explicit' ? '' : meta.key);
          name = em.name || '';
          tier = em.tier != null ? em.tier : null;
          tags = [];
        } else {
          pos = cur ? cur.pos : (meta.key === 'explicit' ? '' : meta.key);
          name = cur ? cur.name : '';
          tier = cur && cur.tier != null ? cur.tier : null;
          tags = cur ? cur.tags.slice() : [];
        }
        var pm = POS_META[pos] || POS_META[''];
        var aff = {
          kind: meta.key,
          kindLabel: meta.label,
          pos: pos,
          posLabel: pm.label,
          badge: pm.badge,
          cls: pm.cls,
          name: name,
          tier: tier,
          tags: tags,
          text: line,
          zh: modZh(line)
        };
        aff.cats = classifyModText(line, aff.tags);
        out.push(aff);
        /* 一个词缀头可以带多行属性（国服高级剪贴板常见），cur 保留到下一条词缀头 */
      });
    });
    return out;
  }

  function normModText(s) {
    return cleanMarkup(String(s == null ? '' : s)).replace(/\s+/g, ' ').trim().toLowerCase();
  }

  /* 把交易站 fetch 详情里词缀的 mods（tier/name/level）合并回已保存的 rawItem，按文本/下标对齐 */
  function mergeModTiers(rawItem, detailItem) {
    if (!isObj(rawItem) || !isObj(detailItem)) return 0;
    var merged = 0;
    var keys = {};
    Object.keys(rawItem).forEach(function (k) { if (/Mods$/.test(k) && Array.isArray(rawItem[k])) keys[k] = 1; });
    Object.keys(keys).forEach(function (k) {
      var src = rawItem[k];
      var det = detailItem[k];
      if (!Array.isArray(det) || !det.length) return;
      var used = [];
      src.forEach(function (x, i) {
        if (!isObj(x)) return;
        if (tierFromMods(x.mods)) return;
        var want = normModText(modEntryText(x));
        var pick = -1;
        /* 1) 同下标且同文本 2) 任意位置同文本 3) 数组等长时退化按同下标 */
        if (det[i] && isObj(det[i]) && !used[i] && (!want || normModText(modEntryText(det[i])) === want)) pick = i;
        if (pick === -1 && want) {
          for (var j = 0; j < det.length; j++) {
            if (used[j] || !isObj(det[j])) continue;
            if (normModText(modEntryText(det[j])) === want) { pick = j; break; }
          }
        }
        if (pick === -1 && det[i] && isObj(det[i]) && !used[i] && src.length === det.length) pick = i;
        if (pick === -1) return;
        used[pick] = 1;
        var d = det[pick];
        var t = tierFromMods(d.mods);
        if (!t) return;
        var compact = { tier: t.raw };
        if (t.name) compact.name = t.name;
        if (t.level != null) compact.level = t.level;
        x.mods = [compact];
        if (!isObj(x.flags) && isObj(d.flags)) x.flags = d.flags;
        merged++;
      });
    });
    return merged;
  }

  function fmtProps(props) {
    if (!Array.isArray(props)) return [];
    var out = [];
    for (var i = 0; i < props.length; i++) {
      var p = props[i];
      if (!isObj(p)) continue;
      var name = cleanMarkup(p.name || '').replace(/^:\s*/, '').replace(/\s*[:：]\s*\{0\}.*$/, '');
      var vals = '';
      if (Array.isArray(p.values)) {
        vals = p.values.map(function (v) { return Array.isArray(v) ? String(v[0]) : String(v); }).join(', ');
      }
      vals = cleanMarkup(vals).replace(/\s*\((?:augmented|unmet)\)\s*$/i, '').trim();
      if (!name && !vals) continue;
      out.push(name + (vals ? ': ' + vals : ''));
    }
    return out;
  }

  function extractQuality(item) {
    if (!isObj(item)) return '';
    if (Array.isArray(item.properties)) {
      for (var i = 0; i < item.properties.length; i++) {
        var p = item.properties[i];
        if (isObj(p) && /quality|品質|品质/i.test(String(p.name || '')) && Array.isArray(p.values) && p.values[0]) {
          return cleanMarkup(String(Array.isArray(p.values[0]) ? p.values[0][0] : p.values[0]));
        }
      }
    }
    return item.quality != null ? cleanMarkup(String(item.quality)) : '';
  }

  function extractSocketsText(item) {
    if (!isObj(item)) return '';
    if (typeof item.socketsText === 'string') return cleanMarkup(item.socketsText);
    if (Array.isArray(item.sockets)) {
      var cnt = {};
      var hasColour = false;
      item.sockets.forEach(function (s) {
        if (isObj(s) && s.sColour) hasColour = true;
      });
      if (hasColour) {
        /* PoE1：sockets 为 { group, attr, sColour }，sColour 取 R/G/B/W */
        var cmap = { R: '红', G: '绿', B: '蓝', W: '白', A: '深渊' };
        item.sockets.forEach(function (s) {
          var c = isObj(s) ? String(s.sColour || '').toUpperCase() : '';
          if (c) cnt[c] = (cnt[c] || 0) + 1;
        });
        return Object.keys(cnt).map(function (c) {
          return (cmap[c] || c) + '孔 ×' + cnt[c];
        }).join('、');
      }
      item.sockets.forEach(function (s) {
        var t = isObj(s) ? String(s.type || s.colour || s.color || '') : String(s);
        if (!t) return;
        cnt[t] = (cnt[t] || 0) + 1;
      });
      var label = { rune: '符文孔', gem: '宝石孔', soulcore: '灵魂核心孔', soul: '灵魂核心孔' };
      return Object.keys(cnt).map(function (t) {
        return (label[t.toLowerCase()] || t) + ' ×' + cnt[t];
      }).join('、');
    }
    return '';
  }

  /* 官方交易接口部分物品带 extended.text（Base64 的游戏内物品文本，PoE1 常见），解出来用于分类与复制 */
  function decodeExtendedText(item) {
    if (!isObj(item) || typeof item.rawText === 'string' && item.rawText) return '';
    var ext = isObj(item.extended) ? item.extended : null;
    if (!ext || typeof ext.text !== 'string' || ext.text.length < 24) return '';
    var bin = '';
    try {
      if (typeof atob === 'function') bin = atob(ext.text);
      else if (typeof Buffer !== 'undefined') bin = Buffer.from(ext.text, 'base64').toString('binary');
    } catch (e) { return ''; }
    if (!bin) return '';
    var txt = bin;
    try {
      if (typeof TextDecoder !== 'undefined') {
        var bytes = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i) & 255;
        txt = new TextDecoder('utf-8').decode(bytes);
      } else {
        txt = decodeURIComponent(escape(bin));
      }
    } catch (e2) { txt = bin; }
    if (!/Rarity\s*[:：]|Item Class\s*[:：]|稀有度\s*[:：]/.test(txt)) return '';
    return txt;
  }

  /* ---------- 记录规范化 ---------- */

  function normalizeRecord(input, opts) {
    opts = opts || {};
    var item = input && input.item && isObj(input.item) ? input.item : input;
    if (!isObj(item)) return null;

    if (!item.rawText) {
      var decoded = decodeExtendedText(item);
      if (decoded) {
        item.rawText = decoded;
        if (!item.itemClass) {
          var mic = decoded.match(/^Item Class\s*[:：]\s*(.+)$/mi);
          if (mic) item.itemClass = mic[1].trim();
        }
      }
    }

    var price = opts.price || readPrice(input);
    if (!price || price.amount == null || !isFinite(Number(price.amount))) return null;
    price = { amount: Number(price.amount), currency: normCurrency(price.currency) };

    var time = opts.time != null && opts.time !== '' ? parseTime(opts.time) : readTime(input);
    if (!time && opts.time != null && opts.time !== '' && typeof opts.time === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(opts.time)) {
      var d = new Date(opts.time);
      if (!isNaN(d.getTime())) time = d.getTime();
    }

    var name = typeof item.name === 'string' ? item.name : '';
    var typeLine = item.typeLine || item.baseType || name || '';
    var baseType = item.baseType || item.typeLine || name || '';
    if (!typeLine) return null;
    if (!name) name = typeLine;

    var mods = collectMods(item);
    /* 赛季由用户设置控制（settings.currentSeason，由后台入库时写入），不取 API 的 league 名 */
    var seasonRaw = opts.season || (input && input.season) || '';
    if (typeof seasonRaw !== 'string') seasonRaw = '';
    seasonRaw = seasonRaw.trim();
    var rec = {
      id: opts.id || ('auto:' + fnv([time, price.amount, price.currency, name, typeLine, JSON.stringify(item.explicitMods || [])].join('|'))),
      source: opts.source || (input && input.source) || 'auto',
      season: seasonRaw,
      time: time || 0,
      price: price,
      name: name,
      typeLine: typeLine,
      baseType: baseType,
      rarity: rarityOf(item),
      category: classifyItem(item),
      ilvl: item.ilvl != null ? item.ilvl : (item.itemLevel != null ? item.itemLevel : null),
      quality: extractQuality(item),
      corrupted: !!item.corrupted,
      identified: item.identified !== false,
      icon: item.icon || '',
      stackSize: item.stackSize != null ? item.stackSize : null,
      mods: mods,
      props: fmtProps(item.properties),
      sockets: extractSocketsText(item),
      socketed: extractSocketed(item),
      granted: extractGrantedSkills(item),
      reqs: extractRequirements(item),
      descr: cleanMarkup(item.descrText || item.secDescrText || ''),
      flavour: flavourText(item),
      buyer: readAccountLike(input && input.buyer) || readAccountLike(input && input.other) ||
             readAccountLike(input && input.trader) || readAccountLike(input && input.counterparty) || '',
      note: opts.note || '',
      rawItem: item
    };
    if (typeof opts.catOverride === 'string' && opts.catOverride) rec.catOverride = opts.catOverride;
    return rec;
  }

  /* ---------- 从任意 JSON 里递归找出售记录 ---------- */

  function extractSales(rootJson) {
    var out = [];
    var seen = {};
    function visit(node, depth) {
      if (depth > 14 || node == null) return;
      if (Array.isArray(node)) {
        for (var i = 0; i < node.length; i++) visit(node[i], depth + 1);
        return;
      }
      if (!isObj(node)) return;

      var item = isObj(node.item) ? node.item : null;
      if (item && looksLikeItemObj(item)) {
        var price = readPrice(node);
        if (price) {
          var rec = normalizeRecord(node, { source: 'auto' });
          if (rec && !seen[rec.id]) { seen[rec.id] = 1; out.push(rec); }
        }
      } else if (looksLikeItemObj(node) && ('price' in node || 'priceInfo' in node || 'soldPrice' in node || 'salePrice' in node)) {
        var flatPrice = readPrice(node);
        if (flatPrice) {
          var rec2 = normalizeRecord({ item: node, price: flatPrice, time: node.time || node.soldAt || node.timestamp, buyer: node.buyer || node.account, source: 'auto', season: node.season || '' }, { source: 'auto' });
          if (rec2 && !seen[rec2.id]) { seen[rec2.id] = 1; out.push(rec2); }
        }
      }

      var keys = Object.keys(node);
      for (var k = 0; k < keys.length; k++) {
        var key = keys[k];
        if (key === 'item') continue;
        var v = node[key];
        if (v && typeof v === 'object') visit(v, depth + 1);
      }
    }
    visit(rootJson, 0);
    return out;
  }

  /* ---------- 解析游戏内 Ctrl+C 的物品文本（用于手动补录） ---------- */

  function parseItemText(text) {
    text = String(text == null ? '' : text).replace(/\r/g, '').trim();
    if (!text) return null;

    if (text.charAt(0) === '{' || text.charAt(0) === '[') {
      try {
        var j = JSON.parse(text);
        if (isObj(j)) return isObj(j.item) ? j.item : j;
      } catch (e) { /* 继续按文本解析 */ }
    }

    var lines = text.split('\n').map(function (s) { return s.trim(); });
    var sections = [];
    var cur = [];
    for (var i = 0; i < lines.length; i++) {
      var ln = lines[i];
      if (/^-{4,}$/.test(ln)) { if (cur.length) { sections.push(cur); cur = []; } }
      else if (ln) cur.push(ln);
    }
    if (cur.length) sections.push(cur);
    if (!sections.length) return null;

    var item = { rawText: text, _fromText: true };
    var head = sections[0];
    var names = [];
    var rarityTxt = '';
    for (var h = 0; h < head.length; h++) {
      var line = head[h];
      var m;
      if ((m = line.match(/^(?:Rarity|稀有度)\s*[:：]\s*(.+)$/i))) rarityTxt = m[1].trim();
      else if ((m = line.match(/^(?:Item Class|物品类别|物品類型|物品类型)\s*[:：]\s*(.+)$/i))) item.itemClass = m[1].trim();
      else if ((m = line.match(/^(?:Item Level|物品等级|物品等級)\s*[:：]\s*(\d+)/i))) item.ilvl = parseInt(m[1], 10);
      else names.push(line);
    }
    if (rarityTxt) item.rarityText = rarityTxt;
    if (names.length) {
      var rk = rarityTxt.toLowerCase();
      var isPlain = /^(normal|普通|一般)$/.test(rk) || /^普通$/.test(rarityTxt) || /^一般$/.test(rarityTxt);
      if (names.length >= 2) {
        item.name = names[0];
        item.typeLine = names[names.length - 1];
        item.baseType = names[names.length - 1];
      } else {
        item.name = isPlain ? '' : names[0];
        item.typeLine = names[0];
        item.baseType = names[0];
      }
    }
    if (!item.typeLine) return item.name ? item : null;

    var explicit = [], implicit = [], rune = [], enchant = [], desecrated = [], fractured = [];
    var runeLines = [];
    var reqs = [];
    var props = [];

    /* 「需求: 等级 65, 力量 48」/「Requirements: Level 65, Str 48」/「Level: 55」+「Str: 94」 */
    function pushReq(str) {
      String(str || '').split(/[,，、;；]+/).forEach(function (sg) {
        var m = sg.match(/^\s*(等级|等級|Level|力量|Strength|Str|敏捷|Dexterity|Dex|智慧|Intelligence|Int)\s*[:：]?\s*(\d+)/i);
        if (m) { reqs.push({ name: m[1], values: [[m[2], 0]] }); return; }
        var m2 = sg.match(/^\s*(\d+)\s*(Strength|Dexterity|Intelligence|Str|Dex|Int|力量|敏捷|智慧)\s*$/i);
        if (m2) reqs.push({ name: m2[2], values: [[m2[1], 0]] });
      });
    }

    var PROP_LINE = /^(?:护甲|闪避值|闪避|能量护盾|能量护盾上限|符文结界|结界|物理伤害|元素伤害|火焰伤害|冰霜伤害|闪电伤害|混沌伤害|暴击率|暴击几率|每秒攻击次数|武器距离|装填时间|格挡率|格挡|精魂|物品稀有度|区域等级|限用次数|地图等级|Armour|Evasion Rating|Energy Shield|Ward|Physical Damage|Elemental Damage|Chaos Damage|Critical Hit Chance|Critical Strike Chance|Attacks per Second|Weapon Range|Reload Time|Block chance|Chance to Block|Spirit|Item Quantity|Item Rarity|Monster Pack Size|Map Tier|Area Level|Limited to|Number of Trials|Experience|Radius)$/i;
    var CLASS_ROW = /^(?:Wands?|Staves?|Staff|Warstaves?|Sceptres?|Quarterstaff|Bows?|Crossbows?|Daggers?|Rune Daggers?|Claws?|Axes?|One Hand Axe|Two Hand Axe|Maces?|One Hand Mace|Two Hand Mace|Swords?|One Hand Sword|Thrusting One Hand Swords?|Two Hand Sword|Spears?|Flails?|Fishing Rods?|Traps?|Shields?|Bucklers?|Targes?|Tower Shields?|Focus|Quivers?|Helmets?|Body Armours?|Gloves|Boots|Rings?|Amulets?|Belts?|Jewels?|Abyss Jewels?|Flasks?|Tinctures?|Trinkets?|Maps?|Map Fragments?|Divination Cards?|Stackable Currency|Skill Gems?|Support Gems?)$/i;

    for (var s = 1; s < sections.length; s++) {
      var sec = sections[s];
      var header = '';
      var buf = [];
      var inReq = false;
      for (var q = 0; q < sec.length; q++) {
        var l2 = sec[q];
        var mm;
        if (/^\{.*\}$/.test(l2)) { header += ' ' + l2; buf.push(l2); continue; }
        if (/^(?:Corrupted|已污染|已汙染|已腐化)$/i.test(l2)) { item.corrupted = true; continue; }
        if (/^(?:Unidentified|未鉴定|未鑑定)$/i.test(l2)) { item.identified = false; continue; }
        if (/^(?:Fractured Item|破裂物品|分裂物品)$/i.test(l2)) { item.fractured = true; continue; }
        if (/^(?:Mirrored|Split|分裂)$/i.test(l2)) continue;
        if ((mm = l2.match(/^(?:Item Level|物品等级|物品等級)\s*[:：]\s*(\d+)/i))) { item.ilvl = parseInt(mm[1], 10); continue; }
        if ((mm = l2.match(/^(?:Quality|品質|品质)\s*[:：]\s*(.+)$/i))) {
          props.push({ name: hasCJK(l2) ? '品质' : 'Quality', values: [[mm[1].replace(/\s*\((?:augmented|unmet)\)\s*$/i, '').trim(), 0]] });
          continue;
        }
        if ((mm = l2.match(/^(?:Sockets|插槽)\s*[:：]\s*(.+)$/i))) { item.socketsText = mm[1].trim(); continue; }
        if ((mm = l2.match(/^(?:Stack Size|堆叠数量|堆疊數量)\s*[:：]\s*([\d/]+)/i))) { item.stackSize = parseInt(mm[1], 10); continue; }
        if ((mm = l2.match(/^(?:Requirements|Requires|需求|需要)\s*[:：]?\s*(.*)$/i))) {
          inReq = true;
          if (mm[1] && mm[1].trim()) pushReq(mm[1]);
          continue;
        }
        if (inReq) {
          if (/(?:等级|等級|Level|力量|Strength|Str|敏捷|Dexterity|Dex|智慧|Intelligence|Int)\s*[:：]?\s*\d+/i.test(l2) ||
              /^\d+\s*(?:Str|Dex|Int|Strength|Dexterity|Intelligence|力量|敏捷|智慧)\b/i.test(l2)) {
            pushReq(l2);
            continue;
          }
          inReq = false;
        }
        if (CLASS_ROW.test(l2)) {
          if (!item.itemClass) item.itemClass = l2;
          props.push({ name: l2, values: [] });
          continue;
        }
        if ((mm = l2.match(/^([^:：]{2,28})[:：]\s*(.+)$/))) {
          var k = mm[1].trim();
          if (PROP_LINE.test(k)) {
            var pv = mm[2].replace(/\s*\((?:augmented|unmet)\)\s*$/i, '').trim();
            props.push({ name: k, values: [[pv, 0]] });
            continue;
          }
        }
        if (/\s\((?:rune|runic)\)\s*$/i.test(l2)) {
          var rl = zhCleanRanges(l2.replace(/\s*\((?:rune|runic)\)\s*$/i, ''));
          if (rl) runeLines.push(rl);
          continue;
        }
        var fsm = l2.match(/^(.*?)\s*\((implicit|enchant|crafted|fractured)\)\s*$/i);
        if (fsm && fsm[1]) {
          var ft = hasCJK(fsm[1]) ? zhCleanRanges(fsm[1]) : fsm[1];
          var fk = fsm[2].toLowerCase();
          if (fk === 'implicit') implicit.push(ft);
          else if (fk === 'enchant') enchant.push(ft);
          else if (fk === 'fractured') fractured.push(ft);
          else explicit.push(ft);
          continue;
        }
        buf.push(l2);
      }
      if (!buf.length) continue;
      var hd = header.toLowerCase();
      var bucket = explicit;
      if (/implicit|固定|基底|固有/.test(hd)) bucket = implicit;
      else if (/enchant|附魔/.test(hd)) bucket = enchant;
      else if (/rune|augment|符文|镶嵌|鑲嵌|增幅器/.test(hd)) bucket = rune;
      else if (/desecrat|渎灵|亵渎|褻瀆/.test(hd)) bucket = desecrated;
      else if (/fractur|分裂|破裂/.test(hd)) bucket = fractured;
      for (var b = 0; b < buf.length; b++) {
        var lineTxt = buf[b];
        if (!/^\{.*\}$/.test(lineTxt) && hasCJK(lineTxt)) lineTxt = zhCleanRanges(lineTxt);
        bucket.push(lineTxt);
      }
    }
    for (var r = 0; r < runeLines.length; r++) rune.push(runeLines[r]);
    if (props.length) item.properties = props;
    if (reqs.length) item.requirements = reqs;
    if (explicit.length) item.explicitMods = explicit;
    if (implicit.length) item.implicitMods = implicit;
    if (rune.length) item.runeMods = rune;
    if (enchant.length) item.enchantMods = enchant;
    if (desecrated.length) item.desecratedMods = desecrated;
    if (fractured.length) item.fracturedMods = fractured;
    return item;
  }

  /* ---------- 汇率（poe.ninja PoE2 经济接口）解析 ---------- */

  function parseNinjaRates(data) {
    if (!isObj(data) || !Array.isArray(data.lines)) return null;
    var vals = {};
    data.lines.forEach(function (l) {
      if (isObj(l) && l.id && typeof l.primaryValue === 'number' && l.primaryValue > 0) {
        vals[String(l.id)] = l.primaryValue;
      }
    });
    if (!vals.divine) return null;
    function r2(n) { return Math.round(n * 100) / 100; }
    /* PoE1：poe.ninja 以混沌石为基准（primary=chaos，primaryValue=1） */
    if (vals.chaos && Math.abs(vals.chaos - 1) < 0.02) {
      var div1 = vals.divine;
      var ex1 = vals.exalted || 1;
      if (!isFinite(div1) || div1 <= 0.5 || div1 > 1e6) return null;
      return { divine: r2(div1), chaos: 1, exalted: r2(ex1), base: 'chaos', game: 'poe1' };
    }
    var ex = vals.exalted || 1;
    var divine = vals.divine / ex;            // 1 神圣石 = ? 崇高石
    var chaos = vals.chaos ? vals.chaos / ex : null; // 1 混沌石 = ? 崇高石
    if (!isFinite(divine) || divine <= 0.5 || divine > 1e6) return null;
    return {
      divine: r2(divine),
      chaos: chaos && isFinite(chaos) && chaos > 0 ? r2(chaos) : null,
      base: 'exalted',
      game: 'poe2'
    };
  }

  function pickNinjaLeague(indexState) {
    var ls = indexState && Array.isArray(indexState.economyLeagues) ? indexState.economyLeagues : null;
    if (!ls || !ls.length) return '';
    var pref = ls.filter(function (l) { return isObj(l) && l.indexed && !l.hardcore && l.name; });
    if (!pref.length) pref = ls.filter(function (l) { return isObj(l) && !l.hardcore && l.name && !/^(standard|hc hardcore|early access|hc early access)$/i.test(l.name); });
    if (!pref.length) pref = ls.filter(function (l) { return isObj(l) && !l.hardcore && l.name; });
    if (!pref.length) pref = ls.filter(function (l) { return isObj(l) && l.name; });
    return pref.length ? pref[0].name : '';
  }

  /* ---------- 生成可复制的物品文本（详情页「复制物品文本」） ---------- */

  function buildItemText(s) {
    if (!isObj(s)) return '';
    if (isObj(s.rawItem) && typeof s.rawItem.rawText === 'string' && s.rawItem.rawText) return s.rawItem.rawText;
    var lines = [];
    if (s.rarity) lines.push('Rarity: ' + s.rarity);
    if (s.name && s.name !== s.typeLine) lines.push(s.name);
    if (s.typeLine) lines.push(s.typeLine);
    if (s.ilvl != null) { lines.push('--------'); lines.push('Item Level: ' + s.ilvl); }
    if (s.quality) { lines.push('--------'); lines.push('Quality: ' + cleanMarkup(s.quality)); }
    var props = Array.isArray(s.props) ? s.props : [];
    if (props.length) {
      lines.push('--------');
      props.forEach(function (p) { if (p) lines.push(cleanMarkup(p)); });
    }
    var mods = recordMods(s);
    var used = {};
    var order = Object.keys(MOD_KINDS).concat(Object.keys(mods));
    order.forEach(function (k) {
      if (used[k]) return;
      used[k] = 1;
      var arr = mods[k];
      if (!Array.isArray(arr) || !arr.length) return;
      lines.push('--------');
      arr.forEach(function (m) { lines.push(m); });
    });
    var sock = (Array.isArray(s.socketed) && s.socketed.length) ? s.socketed : extractSocketed(s.rawItem);
    sock.forEach(function (it) {
      lines.push('--------');
      lines.push('{ Socketed: ' + (it.name || it.baseType || '') + ' }');
      (it.props || []).forEach(function (p) { lines.push(p); });
      (it.lines || []).forEach(function (l) { lines.push(l); });
    });
    if (s.sockets) { lines.push('--------'); lines.push('Sockets: ' + s.sockets); }
    if (s.corrupted) { lines.push('--------'); lines.push('Corrupted'); }
    return lines.join('\n');
  }

  root.LedgerExtract = {
    CATEGORIES: CATEGORIES,
    CURRENCY_ZH: CURRENCY_ZH,
    MOD_CATS: MOD_CATS,
    MOD_KINDS: MOD_KINDS,
    KIND_ORDER: KIND_ORDER,
    POS_META: POS_META,
    isObj: isObj,
    fnv: fnv,
    parseTime: parseTime,
    normCurrency: normCurrency,
    currencyZh: currencyZh,
    priceToEx: priceToEx,
    fmtPrice: fmtPrice,
    classifyItem: classifyItem,
    detailCategory: detailCategory,
    isUniqueRec: isUniqueRec,
    uniqueCategory: uniqueCategory,
    rarityOf: rarityOf,
    normalizeRecord: normalizeRecord,
    extractSales: extractSales,
    parseItemText: parseItemText,
    cleanMarkup: cleanMarkup,
    modZh: modZh,
    modEn: modEn,
    collectMods: collectMods,
    recordMods: recordMods,
    extractSocketed: extractSocketed,
    extractGrantedSkills: extractGrantedSkills,
    extractRequirements: extractRequirements,
    flavourText: flavourText,
    buildItemText: buildItemText,
    modCat: modCat,
    tagZh: tagZh,
    classifyModText: classifyModText,
    parseModHeader: parseModHeader,
    parseAffixes: parseAffixes,
    tierFromMods: tierFromMods,
    mergeModTiers: mergeModTiers,
    parseNinjaRates: parseNinjaRates,
    pickNinjaLeague: pickNinjaLeague
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
