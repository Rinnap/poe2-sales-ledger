/* PoE2 / PoE1 售出账本 — 界面中英文切换（zh ⇄ en）
 * 中文为源语言；这里翻译界面文案与分类标签，装备词条 / 基础属性等数据由 dashboard.js 按当前语言渲染
 * （中文用 modZh 译文、英文用英文原文或 modEn 还原）；物品名等专有名词保持原文。
 * 实现：对 DOM 文本节点与 title/placeholder 属性做词典 + 规则翻译，避免改动所有渲染代码。 */
(function () {
  'use strict';

  var LANG = 'zh';
  var HAS_CJK = /[\u3400-\u9fff]/;

  /* ---------- 精确短语词典（中文 → 英文） ---------- */
  var EXACT = {
    /* 静态页面 */
    'PoE2 售出账本': 'PoE2 Sales Ledger',
    'PoE1 售出账本': 'PoE1 Sales Ledger',
    '自动同步官方交易 History · 本地存储 · 可导出': 'Auto-syncs official Trade History · Stored locally · Exportable',
    '打开官方 History ↗': 'Open Official History ↗',
    '在交易站打开 History 页面并登录，扩展会自动抓取卖单；若站点已迁到 pathofexile2.com，请手动打开 pathofexile2.com/trade/history':
      'Open the History page on the trade site while logged in; sales are captured automatically. If the site moved to pathofexile2.com, open pathofexile2.com/trade/history manually.',
    '在腾讯国服交易站打开 History 页面并登录，扩展会自动抓取卖单':
      'Open the History page on Tencent\'s China trade site while logged in; sales are captured automatically.',
    '在 PoE1 国际服交易站打开 History 页面（pathofexile.com/trade/history）并登录，扩展会自动抓取卖单':
      'Open the PoE1 international History page (pathofexile.com/trade/history) while logged in; sales are captured automatically.',
    '＋ 手动补录': '＋ Manual Entry',
    '↻ 更新数据': '↻ Update Data',
    '打开官方 History 页面并同步最新卖单，同时重新载入本地账本':
      'Open the official History page to sync new sales and reload the local ledger',
    '已打开官方 History 页面，扩展会自动抓取最新卖单并更新账本…':
      'Opened the official History page; new sales are captured automatically and the ledger updates live…',
    '已打开腾讯国服 History 页面，登录状态下会自动抓取最新卖单…':
      'Opened the Tencent China History page; while logged in, new sales are captured automatically…',
    '切换界面与装备词条的显示语言（中文 / English）；装备词缀、基础属性、需求与符文说明随语言切换，物品名等专有名词保持原始抓取内容。':
      'Switches the display language for both the interface and item affixes (中文 / English); item affixes, base stats, requirements and rune descriptions follow the selected language, while proper names such as item names keep their original captured text.',
    '项目介绍 · 作者信息与 GitHub 地址': 'About · Author Info & GitHub Links',
    'GitHub 主页：': 'GitHub profile: ',
    '公开仓库 2 个 · 2015 年 3 月加入 GitHub': '2 public repositories · Joined GitHub in March 2015',
    '项目地址：': 'Project: ',
    '版本发布：': 'Releases: ',
    '自动抓取 PoE2 官方交易 History（国际服 & 腾讯国服）的售出记录，按赛季与类型分类整理成本地账本；支持筛选统计、手动补录、词条视图、完整词缀 / 符文 / 技能详情、中英文界面与神圣石汇率换算。数据只保存在本机浏览器。':
      'Automatically captures sold items from the official PoE2 Trade History (International & Tencent China), organizes them by season and category into a local ledger; supports filters & stats, manual entries, affix view, full affix / rune / skill details, Chinese/English interface and Divine Orb rate conversion. All data stays in your local browser.',
    '导出 CSV': 'Export CSV',
    '导出 JSON': 'Export JSON',
    '导入备份': 'Import Backup',
    '设置': 'Settings',
    '近 14 天收入': 'Last 14 Days Income',
    '折合神圣石（按当前汇率）': 'in Divine Orbs (at current rates)',
    '按类型汇总': 'By Category',
    '成交笔数 · 折合神圣石': 'Trades · Divine Orbs',
    '汇总指标': 'Aggregate metric',
    '笔数': 'Trades',
    '价值': 'Value',
    '成交笔数': 'trades',
    '点击筛选': 'Click to filter',
    '点击按此分类筛选': 'Click to filter by this category',
    '按分类筛选': 'Filter by category',
    '清除分类筛选，回到全部分类': 'Clear category filter (show all categories)',
    '清除分类筛选': 'Clear category filter',
    '按细分类筛选；也可点击列表下方的分类标签筛选': 'Filter by subcategory; you can also click a category tag in the list below',
    '暂无可折算的成交价值': 'No convertible sale value yet',
    '其余分类合并显示，下方图例可单独点击筛选': 'Smaller categories are grouped; click them in the legend below to filter',
    '成交列表': 'Sales List',
    '词条视图': 'Affix View',
    '词条视图按词缀类型（生命 / 抗性 / 伤害 / 技能等级…）归类，点击任意条目查看完整属性':
      'Groups affixes by type (Life / Resistances / Damage / Skill Levels…). Click any row to view full details.',
    '搜索：名称 / 基底 / 词缀 / 买家 / 备注': 'Search: name / base / affix / buyer / note',
    '全部分类': 'All Categories',
    '自动识别': 'Auto-detect',
    '例如 1.0': 'e.g. 1.0',
    '例如：交易频道议价成交': 'e.g. negotiated in trade chat',
    '全部词条分类': 'All Affix Categories',
    '全部通货': 'All Currencies',
    '全部时间': 'All Time',
    '今天': 'Today',
    '近 7 天': 'Last 7 Days',
    '近 30 天': 'Last 30 Days',
    '时间：新 → 旧': 'Time: Newest → Oldest',
    '时间：旧 → 新': 'Time: Oldest → Newest',
    '价格：高 → 低': 'Price: High → Low',
    '价格：低 → 高': 'Price: Low → High',
    '成交时间': 'Sold At',
    '物品': 'Item',
    '分类': 'Category',
    '核心属性': 'Key Stats',
    '成交价': 'Price',
    '来源': 'Source',
    '详情': 'Details',
    '武器：DPS/伤害范围/攻速/暴击；防具：能量护盾/护甲/闪避/格挡；头盔：防御属性 + 总抗性/暴击/召唤等级；首饰与珠宝：总点伤/精魂/生命/抗性等':
      'Weapons: DPS / damage range / attack speed / crit; Armour: ES / armour / evasion / block; Helmets: defences + total res / crit / minion levels; Accessories & Jewels: flat damage / spirit / life / resistances',
    '点击按成交价排序（折合神圣石）': 'Click to sort by price (in Divine Orbs)',
    '还没有任何成交记录。': 'No sales recorded yet.',
    '去官方交易站打开 ': 'Open the official trade site\'s ',
    'History 页面': 'History page',
    '（登录状态下），扩展会自动抓取卖单并累积在这里；也可以点右上角「＋ 手动补录」。':
      ' (while logged in); sales are captured automatically and accumulated here. You can also click "＋ Manual Entry" in the top right.',
    '在词条视图里搜索：物品名 / 基底 / 词条文本': 'Search in Affix View: item name / base / affix text',
    '数据只保存在本机浏览器（chrome.storage.local），不会上传到任何服务器。':
      'All data stays in your local browser (chrome.storage.local) and is never uploaded to any server.',
    '官方 History 只保留近期记录，建议每隔几天打开一次 History 页面，让扩展把新卖单累积下来；解析失败时的原始样本可在「设置 → 导出诊断」里发给我排查。':
      'Official History only keeps recent records. Open the History page every few days so the extension can accumulate new sales. If parsing fails, export diagnostic samples from Settings → Export Diagnostics.',
    '成交详情': 'Sale Details',
    '手动补录成交': 'Manual Entry',
    '物品文本（游戏内把鼠标放在物品上按 Ctrl+C / Ctrl+Alt+C 复制后粘贴；支持国服中文文本、国际服英文文本及交易站物品 JSON）':
      'Item text (hover the item in-game and press Ctrl+C / Ctrl+Alt+C, then paste; supports Chinese CN-client text, English international text, and trade-site item JSON)',
    '通货': 'Currency',
    '分类（默认自动识别）': 'Category (auto-detected by default)',
    '赛季': 'Season',
    '买家 / 备注': 'Buyer / Note',
    '例如：交易频道议价成交': 'e.g. negotiated in trade chat',
    '取消': 'Cancel',
    '保存记录': 'Save Record',
    '当前赛季（新抓取 / 新补录的记录会自动归入当前赛季）': 'Current Season (newly captured / manually added records go here)',
    '新赛季开始时把这里改成新赛季名称（例如 1.1）并保存：之后新入账的记录归入新赛季，旧记录仍保留在原赛季。也可以直接点首页上方的「＋ 新赛季」。想改某条旧记录的赛季，可在详情里单独修改。':
      'When a new season starts, change this to the new season name (e.g. 1.1) and save: newly recorded sales go into the new season while old records stay in their original season. You can also click "＋ New Season" at the top of the page. To change a single old record\'s season, edit it in its details.',
    '交易站区服': 'Trade Server',
    '账本从哪个交易站抓取成交记录': 'Which trade site the ledger captures sales from',
    '自动识别（按记录来源页面判断）': 'Auto-detect (from record source page)',
    '国际服（pathofexile.com / pathofexile2.com）': 'International (pathofexile.com / pathofexile2.com)',
    '国服 · 腾讯（poe.game.qq.com）': 'Tencent China (poe.game.qq.com)',
    '汇率（用于折合神圣石统计）': 'Rates (for Divine Orb conversions)',
    '1 神圣石 = ? 崇高石': '1 Divine Orb = ? Exalted Orbs',
    '1 混沌石 = ? 崇高石': '1 Chaos Orb = ? Exalted Orbs',
    '每次打开账本时自动更新当前赛季实时汇率（来源 poe.ninja）': 'Auto-update live rates for the current season on open (source: poe.ninja)',
    '立即刷新汇率': 'Refresh Rates Now',
    '自动更新会同时刷新「神圣石 / 混沌石」对崇高石的比例（仅国际服 poe.ninja 数据）；国服请直接手动填写并保存，自动更新对国服不生效。未设置汇率的通货（如镜、远古石等）不会折算，只按原币种统计。':
      'Auto-update refreshes Divine / Chaos rates against Exalted Orbs (international poe.ninja data only). For the Tencent China server, enter rates manually and save; auto-update is disabled. Currencies without a configured rate (such as Mirror) are not converted and are counted in their own currency.',
    '数据': 'Data',
    '导出诊断数据': 'Export Diagnostics',
    '清空全部记录': 'Clear All Records',
    '保存设置': 'Save Settings',
    '界面语言': 'Interface Language',
    '界面显示语言': 'Display language',
    '界面语言 / Language': 'Interface Language',
    '简体中文': '简体中文',
    'English': 'English',

    /* 渲染中的固定文案 */
    '未知时间': 'Unknown time',
    '当前': 'Current',
    '全部赛季': 'All Seasons',
    '＋ 新赛季': '＋ New Season',
    '项目介绍 / About': 'About',
    'PoE2 售出账本（Sales Ledger）': 'PoE2 Sales Ledger',
    '成交笔数': 'Trades',
    '总收入（折合神圣石）': 'Total Income (in Divine Orbs)',
    '今日收入': 'Today\'s Income',
    '近 7 天收入': 'Last 7 Days Income',
    '今日成交': 'Today\'s sales',
    '日均': 'Daily avg',
    '未折算：': 'Not converted: ',
    '固有': 'Implicit', '附魔': 'Enchant', '亵渎': 'Desecrated', '破裂': 'Fractured', '分裂': 'Fractured', '工艺': 'Crafted', '符文': 'Rune',
    '全部词条': 'All Affixes',
    '暂无数据': 'No data yet',
    '收起 ▴': 'Collapse ▴',
    '收起 ↑': 'Collapse ↑',
    '近 14 天还没有可折算的成交记录。': 'No convertible sales in the last 14 days.',
    '没有符合当前筛选条件的记录。': 'No records match the current filters.',
    '试着清空搜索或把筛选调回「全部」。': 'Try clearing the search or resetting the filters to "All".',
    '还没有可解析的词缀。': 'No affixes to parse yet.',
    '装备类成交会自动解析词缀；通货、宝石、碑牌等没有词缀的物品不会出现在词条视图。':
      'Equipment sales are parsed for affixes automatically; items without affixes (currency, gems, tablets, etc.) do not appear in Affix View.',
    '当前搜索下没有匹配的词条。': 'No affixes match the current search.',
    '试着清空搜索框。': 'Try clearing the search box.',
    '展开查看 ': 'Show details for ',
    '鼠标悬停在词缀上可查看前缀/后缀、词缀名、等阶与词条分类':
      'Hover an affix to see prefix/suffix, affix name, tier and affix categories',
    '原始数据 (JSON)': 'Raw Data (JSON)',
    '编辑 / 修正': 'Edit / Correct',
    '词条分类': 'Affix Categories',
    '基础属性': 'Base Stats',
    '赋予技能': 'Grants Skill',
    '删除记录': 'Delete Record',
    '复制物品文本': 'Copy Item Text',
    '关闭': 'Close',
    '保存修改': 'Save Changes',
    '已复制 ✓': 'Copied ✓',
    '插槽内的符文 / 宝石': 'Socketed Runes / Gems',
    '该物品在成交时是未鉴定状态，官方接口不会返回未鉴定物品的词缀；鉴定后重新同步才会显示完整词缀。':
      'This item was unidentified when sold; the official API does not return affixes for unidentified items. Identify it and sync again to see full affixes.',
    '这条记录里没有词缀数据（可能是通货、材料、宝石等本来就没有词缀，或抓取时接口未返回词缀）。可以在游戏内对物品按 Ctrl+C 复制文本，再用「手动补录」补全。':
      'This record has no affix data (currency, materials, gems etc. have none, or the API did not return affixes when captured). Copy the item text in-game with Ctrl+C and complete it via "Manual Entry".',
    '已污染': 'Corrupted',
    '未鉴定': 'Unidentified',
    '手动': 'Manual',
    '自动': 'Auto',
    '手动补录': 'Manual entry',
    '自动抓取': 'Auto-captured',
    '交易信息': 'Trade Info',
    '物品等级': 'Item Level',
    '买家': 'Buyer',
    '备注': 'Note',
    '基底': 'Base',
    '赛季名称': 'Season name',

    /* 词条 / 稀有度 / 分类标签 */
    '普通': 'Normal', '魔法': 'Magic', '稀有': 'Rare', '传奇': 'Unique',
    '武器': 'Weapons', '防具': 'Armour', '首饰': 'Accessories', '药剂': 'Flasks',
    '护符': 'Charms', '珠宝': 'Jewels', '宝石': 'Gems', '符文/核心': 'Runes / Soul Cores',
    '地图/碑牌': 'Maps / Tablets', '命运卡': 'Divination Cards', '其他': 'Other',
    '传奇武器': 'Unique Weapons', '传奇盔甲': 'Unique Armour', '传奇饰品': 'Unique Accessories',
    '传奇药剂': 'Unique Flasks', '传奇护符': 'Unique Charms', '传奇珠宝': 'Unique Jewels',
    '传奇地图': 'Unique Maps', '传奇物品': 'Unique Items',

    /* 词缀类别 */
    '技能等级': 'Skill Levels', '精魂': 'Spirit', '生命': 'Life', '能量护盾': 'Energy Shield',
    '魔力': 'Mana', '抗性': 'Res', '属性': 'Attrs', '攻击/施法速度': 'Attack/Cast Speed',
    '暴击/命中': 'Crit/Accuracy', '元素伤害': 'Elemental Damage', '物理伤害': 'Physical Damage',
    '混沌伤害': 'Chaos Damage', '持续/异常': 'DoT/Ailments', '护甲/闪避/格挡': 'Defence/Block',
    '召唤/仆从': 'Minions', '投射物': 'Projectiles', '移动速度': 'Movement Speed',
    '法术/范围/冷却': 'Spell/AoE/Cooldown', '吸取/击杀': 'Leech/On Kill', '掉落/功能': 'Drops/Utility',
    '其他词条': 'Other Affixes',

    /* 词缀位置 */
    '前缀': 'Prefix', '后缀': 'Suffix', '固有词缀': 'Implicit', '符文词缀': 'Rune',
    '附魔词缀': 'Enchant', '亵渎词缀': 'Desecrated', '破裂词缀': 'Fractured',
    '工艺词缀': 'Crafted', '普通词缀': 'Affix', '词缀': 'Affix',
    '工艺前缀': 'Crafted Prefix', '工艺后缀': 'Crafted Suffix',
    '亵渎前缀': 'Desecrated Prefix', '亵渎后缀': 'Desecrated Suffix',
    '破裂前缀': 'Fractured Prefix', '破裂后缀': 'Fractured Suffix',
    '词缀 · Explicit': 'Explicit', '固有词缀 · Implicit': 'Implicit', '符文 · Rune': 'Rune',
    '附魔 · Enchant': 'Enchant', '亵渎 · Desecrated': 'Desecrated', '破裂 · Fractured': 'Fractured',
    /* 词缀徽标 */
    '前': 'P', '后': 'S', '固': 'I', '符': 'R', '附': 'E', '渎': 'D', '裂': 'F', '工': 'C', '词': 'A', '技': 'G',

    /* 核心属性简写 */
    '均伤': 'Avg Hit', '伤': 'Dmg', '速': 'APS', '暴': 'Crit',
    '法伤': 'Spell Dmg', '法技': 'Spell Lv', '施速': 'Cast Spd', '技能': 'Skill',
    '护甲': 'Armour', '闪避': 'Evasion', '护盾': 'ES', '结界': 'Ward', '格挡': 'Block',
    '总抗': 'Total Res', '暴击': 'Crit', '召唤': 'Minion', '点伤': 'Flat Dmg',
    '未知': 'Unknown',

    /* 状态 / 诊断 */
    '正在获取当前赛季实时汇率…': 'Fetching live rates for the current season…',
    '腾讯国服的通货比例与 poe.ninja 不同，无法自动获取；请手动填写（1 神圣石 / 1 混沌石 = ? 崇高石）。':
      'Tencent China rates differ from poe.ninja and cannot be fetched automatically. Enter them manually (1 Divine / 1 Chaos = ? Exalted).',
    '腾讯国服的通货比例与 poe.ninja 不同，无法自动获取；请手动填写（1 神圣石 / 1 崇高石 = ? 混沌石）。':
      'Tencent China rates differ from poe.ninja and cannot be fetched automatically. Enter them manually (1 Divine / 1 Exalted = ? Chaos).',
    '腾讯国服：汇率来自国服交易站，与 poe.ninja 不通用，请手动填写并保存；自动更新汇率已停用。':
      'Tencent China: rates come from the China trade server and are not compatible with poe.ninja. Enter and save them manually; auto-update is disabled.',
    '国际服：打开账本时会通过 poe.ninja 自动更新当前赛季汇率（可取消勾选改为手动）。':
      'International: rates for the current season are auto-updated from poe.ninja when opening the ledger (uncheck to use manual rates).',
    '请求超时': 'Request timed out',
    '响应中没有可用的兑换比例': 'No usable exchange rates in the response',
    '请填写有效的成交价': 'Please enter a valid price.',
    '请填写有效的成交价。': 'Please enter a valid price.',
    '请先粘贴物品文本（游戏内 Ctrl+C）。': 'Please paste the item text first (Ctrl+C in-game).',
    '没能从文本中识别出物品。\n请确认粘贴的是游戏内把鼠标悬停在物品上按 Ctrl+C 复制的完整文本，或交易站物品 JSON。':
      'Could not recognize an item from the text.\nMake sure you pasted the full item text copied with Ctrl+C while hovering it in-game, or trade-site item JSON.',
    '生成记录失败：物品文本里缺少必要字段。': 'Failed to create a record: required fields are missing from the item text.',
    '还没有记录可以导出。': 'No records to export yet.',
    '文件格式不对：找不到 sales 数组。': 'Invalid file format: no sales array found.',
    '目前没有诊断样本。\n诊断样本只在「打开了 History 页面、但扩展没识别出卖单」时才会自动留下。':
      'No diagnostic samples yet.\nSamples are only saved when the History page was opened but the extension could not recognize any sales.',
    '汇率需要是大于 0 的数字。': 'Rates must be numbers greater than 0.',
    '当前赛季不能为空。': 'Current season cannot be empty.',
    '当前没有记录。': 'There are no records.',
    '再次确认：清空后不可恢复！': 'Confirm again: this cannot be undone!',
    '赛季名称不能为空。': 'Season name cannot be empty.',
    '赛季名称': 'Season name',
    '共': 'Total',
    '笔带词缀成交 · 解析词缀': 'trades with affixes · parsed affixes',
    '条 · 覆盖': 'lines · covering',
    '类词条': 'affix categories',
    '筛选': 'Filter',
    '未知通货': 'Unknown currency'
  };

  /* ---------- 术语替换（按长度倒序，用于含动态数字/混合文本） ---------- */
  var TERMS = {
    /* 统计 / 通用 UI */
    '赛季': 'Season', '当前': 'Current', '全部赛季': 'All Seasons', '今日成交': 'Today\'s sales',
    '今日': 'Today', '手动': 'Manual', '自动': 'Auto', '笔': 'trades', '日均': 'Daily avg',
    '未折算': 'Not converted', '共': 'Total', '类': 'categories', '条': 'lines', '件': 'items',
    '均价': 'Avg', '合计': 'Total', '峰值': 'Peak', '更新': 'updated', '上次更新': 'Last updated',
    '尚未自动更新': 'Not auto-updated', '当前汇率': 'current rate', '国服汇率（手动设置）': 'China rates (manual)',
    '汇率未自动更新': 'Rates not auto-updated', '已缓存的诊断样本': 'Cached diagnostic samples',
    '已污染': 'Corrupted', '未鉴定': 'Unidentified', '堆叠': 'Stack', '品质': 'Quality',
    '词条分类': 'Affix Categories', '词条': 'Affixes', '分类': 'Category',
    '基底': 'Base', '物品等级': 'Item Level', '买家': 'Buyer', '备注': 'Note', '来源': 'Source',
    '物等': 'iLvl', '另有': '+', '同类词条，点开看全部': 'more similar affixes — open to view all',
    '展开其余': 'Show other', '展开全部': 'Show all', '件': 'items',
    '总计': 'Total', '神圣石': 'Divine', '崇高石': 'Exalted', '混沌石': 'Chaos',
    '卡兰德的魔镜': 'Mirror', '卡兰德拉之镜': 'Mirror', '瓦尔宝珠': 'Vaal Orb',
    '点金石': 'Alchemy Orb', '富豪石': 'Regal Orb', '增幅石': 'Augment', '蜕变石': 'Transmutation',
    '改造石': 'Alteration', '剥离石': 'Annulment', '机会石': 'Chance', '远古石': 'Ancient Orb',
    '分裂石': 'Fracturing Orb', '海涅科拉之锁': 'Hinekora\'s Lock', '金币': 'Gold',
    '链接石': 'Orb of Fusing', '重铸石': 'Orb of Scouring', '幻色石': 'Chromatic Orb',
    '宝石匠的棱镜': 'Gemcutter\'s Prism', '祝福石': 'Blessed Orb', '后悔石': 'Orb of Regret',
    '制图钉': 'Cartographer\'s Chisel', '智慧卷轴': 'Scroll of Wisdom', '传送卷轴': 'Scroll of Portal',
    '磨刀石': 'Blacksmith\'s Whetstone', '护甲片': 'Armourer\'s Scrap', '玻璃弹珠': 'Glassblower\'s Bauble',
    '圣化石': 'Sacred Orb', '永恒宝珠': 'Eternal Orb',
    '高级混沌石': 'Greater Chaos Orb', '完美混沌石': 'Perfect Chaos Orb',
    '高级崇高石': 'Greater Exalted Orb', '完美崇高石': 'Perfect Exalted Orb',
    '高级富豪石': 'Greater Regal Orb', '完美富豪石': 'Perfect Regal Orb',
    '高级增幅石': 'Greater Augment', '完美增幅石': 'Perfect Augment',
    '高级蜕变石': 'Greater Transmutation', '完美蜕变石': 'Perfect Transmutation',
    '低等工匠石': 'Lesser Jeweller\'s Orb', '高等工匠石': 'Greater Jeweller\'s Orb', '完美工匠石': 'Perfect Jeweller\'s Orb',

    /* 分类 / 细分类 */
    '传奇武器': 'Unique Weapons', '传奇盔甲': 'Unique Armour', '传奇饰品': 'Unique Accessories',
    '传奇药剂': 'Unique Flasks', '传奇护符': 'Unique Charms', '传奇珠宝': 'Unique Jewels',
    '传奇地图': 'Unique Maps', '传奇物品': 'Unique Items',
    '武器': 'Weapons', '防具': 'Armour', '首饰': 'Accessories', '药剂': 'Flasks',
    '护符': 'Charms', '珠宝': 'Jewels', '宝石': 'Gems', '符文/核心': 'Runes / Soul Cores',
    '地图/碑牌': 'Maps / Tablets', '命运卡': 'Divination Cards', '通货': 'Currency', '其他': 'Other',
    '普通': 'Normal', '魔法': 'Magic', '稀有': 'Rare', '传奇': 'Unique',
    '战杖': 'Warstaff', '长棍': 'Quarterstaff', '法杖': 'Wand', '短杖': 'Sceptre', '权杖': 'Sceptre',
    '长杖': 'Staff', '弓': 'Bow', '战弩': 'Crossbow', '弩': 'Crossbow', '匕首': 'Dagger',
    '战矛': 'Spear', '矛': 'Spear', '连枷': 'Flail', '陷阱': 'Trap', '斧': 'Axe', '锤': 'Mace',
    '剑': 'Sword', '爪': 'Claw', '魔符': 'Talisman', '箭袋': 'Quiver', '鱼竿': 'Fishing Rod',
    '头盔': 'Helmet', '胸甲': 'Body Armour', '手套': 'Gloves', '鞋子': 'Boots',
    '盾牌': 'Shield', '轻盾': 'Buckler', '法器': 'Focus', '戒指': 'Ring', '项链': 'Amulet', '腰带': 'Belt',
    '护身符': 'Amulet', '护甲': 'Armour', '闪避': 'Evasion', '护盾': 'ES',
    '甲闪盾': 'A/Ev/ES', '甲闪': 'A/Ev', '甲盾': 'A/ES', '闪盾': 'Ev/ES',

    /* 词缀类别 */
    '技能等级': 'Skill Levels', '精魂': 'Spirit', '生命': 'Life', '能量护盾': 'Energy Shield',
    '魔力': 'Mana', '抗性': 'Res', '属性': 'Attrs', '攻击/施法速度': 'Attack/Cast Speed',
    '暴击/命中': 'Crit/Accuracy', '元素伤害': 'Elemental Damage', '物理伤害': 'Physical Damage',
    '混沌伤害': 'Chaos Damage', '持续/异常': 'DoT/Ailments', '护甲/闪避/格挡': 'Defence/Block',
    '召唤/仆从': 'Minions', '投射物': 'Projectiles', '移动速度': 'Movement Speed',
    '法术/范围/冷却': 'Spell/AoE/Cooldown', '吸取/击杀': 'Leech/On Kill', '掉落/功能': 'Drops/Utility',
    '其他词条': 'Other Affixes',
    /* 词缀位置 */
    '固有词缀': 'Implicit', '符文词缀': 'Rune', '附魔词缀': 'Enchant', '亵渎词缀': 'Desecrated',
    '破裂词缀': 'Fractured', '工艺词缀': 'Crafted', '普通词缀': 'Affix', '前缀': 'Prefix', '后缀': 'Suffix', '词缀': 'Affix',
    '工艺前缀': 'Crafted Prefix', '工艺后缀': 'Crafted Suffix',
    '亵渎前缀': 'Desecrated Prefix', '亵渎后缀': 'Desecrated Suffix',
    '破裂前缀': 'Fractured Prefix', '破裂后缀': 'Fractured Suffix',
    /* 标签 */
    '伤害': 'Damage', '元素': 'Elemental', '火焰': 'Fire', '冰霜': 'Cold', '闪电': 'Lightning',
    '混沌': 'Chaos', '物理': 'Physical', '攻击': 'Attack', '施法': 'Cast', '速度': 'Speed',
    '暴击': 'Crit', '召唤物': 'Minion', '召唤': 'Minion', '范围': 'AoE', '光环': 'Aura',
    '诅咒': 'Curse', '异常': 'Ailment', '防御': 'Defence', '辅助': 'Support', '技能': 'Skill',
    '移动': 'Movement', '条件': 'Conditional', '本地': 'Local', '全局': 'Global',
    '持续时间': 'Duration', '地雷': 'Mine', '图腾': 'Totem', '战吼': 'Warcry', '指令': 'Command',
    '伙伴': 'Companion', '稀有度': 'Rarity', '掉落': 'Drop', '插槽': 'Socket', '近战': 'Melee',
    '触发': 'Trigger', '引导': 'Channelling', '晕眩': 'Stun', '流血': 'Bleeding', '中毒': 'Poison',
    '点燃': 'Ignite', '感电': 'Shock', '冰冻': 'Freeze', '冰缓': 'Chill', '印记': 'Mark',
    '能量球': 'Charge', '碑牌': 'Waystone', '命中': 'Accuracy', '吸取': 'Leech', '回复': 'Recovery',
    '再生': 'Regeneration', '物品数量': 'Item Quantity', '数量': 'Quantity', '怪物规模': 'Pack Size',
    '光照': 'Light', '重量': 'Weight',
    /* 基础属性 / 提示框术语 */
    '所有元素抗性': 'All Elemental Resistances', '元素抗性': 'Elemental Resistances',
    '火焰抗性': 'Fire Resistance', '冰霜抗性': 'Cold Resistance', '闪电抗性': 'Lightning Resistance',
    '混沌抗性': 'Chaos Resistance', '格挡率': 'Block Chance', '闪避值': 'Evasion Rating',
    '每秒攻击次数': 'Attacks per Second', '装填时间': 'Reload Time', '武器距离': 'Weapon Range',
    '品质': 'Quality', '堆叠数量': 'Stack Size', '物品稀有度': 'Item Rarity', '区域等级': 'Area Level',
    '限用次数': 'Limited to', '试炼次数': 'Number of Trials', '需求等级': 'Requires Level',
    '等级': 'Level', '符文结界': 'Ward', '结界': 'Ward', '最大生命': 'Maximum Life',
    '生命上限': 'Maximum Life', '魔力上限': 'Maximum Mana', '能量护盾上限': 'Maximum Energy Shield',
    '所有属性': 'All Attributes', '全属性': 'All Attributes', '全部属性': 'All Attributes',
    '召唤生物技能等级': 'Minion Skill Levels', '召唤生物': 'Minions',
    '总抗性': 'Total Resistance', '暴击率': 'Crit Chance', '暴击几率': 'Crit Chance',
    '攻击速度': 'Attack Speed', '施法速度': 'Cast Speed', '命中值': 'Accuracy',
    '点伤': 'Flat Dmg', '法伤': 'Spell Dmg', '法技': 'Spell Lv', '施速': 'Cast Spd',
    '均伤': 'Avg Hit', '总抗': 'Total Res',
    '额外冰': 'Extra Cold', '额外火': 'Extra Fire', '额外电': 'Extra Lightning', '额外混': 'Extra Chaos',
    '额外冰霜': 'Extra Cold', '额外火焰': 'Extra Fire', '额外闪电': 'Extra Lightning', '额外混沌': 'Extra Chaos',
    '额外': 'Extra', '提高': 'increased', '总增': 'more', '减少': 'reduced', '降低': 'reduced',
    '增加': 'increased', '最大': 'Maximum', '上限': 'Maximum', '全部': 'All',
    '前缀': 'Prefix', '后缀': 'Suffix', '等阶': 'Tier', '词缀名': 'Affix name'
  };

  function termList() {
    return Object.keys(TERMS).sort(function (a, b) { return b.length - a.length; });
  }
  var SORTED_TERMS = termList();

  function applyTerms(s) {
    if (!HAS_CJK.test(s)) return s;
    for (var i = 0; i < SORTED_TERMS.length; i++) {
      var k = SORTED_TERMS[i];
      if (s.indexOf(k) !== -1) s = s.split(k).join(TERMS[k]);
    }
    return s;
  }

  /* 饰品主题 + 部位拼合分类（攻击戒 / 生命抗性腰带 等） */
  var ACC_THEMES = {
    '攻击': 'Attack', '法伤': 'Spell', '暴击': 'Crit', '生命': 'Life', '抗性': 'Res',
    '属性': 'Attr', '护盾': 'ES', '魔力': 'Mana', '召唤': 'Minion', '精魂': 'Spirit', '掉落': 'Rarity'
  };
  var ACC_KINDS = { '戒指': 'Ring', '戒': 'Ring', '项链': 'Amulet', '腰带': 'Belt' };
  var ARMOUR_PREFIX = { '甲闪盾': 'A/Ev/ES', '甲闪': 'A/Ev', '甲盾': 'A/ES', '闪盾': 'Ev/ES', '护甲': 'Armour', '闪避': 'Evasion', '护盾': 'ES' };
  var ARMOUR_SLOT = {
    '头盔': 'Helmet', '头': 'Helm', '胸甲': 'Body Armour', '衣': 'Body Armour', '手套': 'Gloves', '手': 'Gloves',
    '鞋子': 'Boots', '鞋': 'Boots', '盾牌': 'Shield', '盾': 'Shield', '法器': 'Focus', '箭袋': 'Quiver'
  };

  function translateCompositeCat(core) {
    /* 饰品：主题词 + 部位 */
    var km = null;
    Object.keys(ACC_KINDS).forEach(function (k) { if (core.slice(-k.length) === k) km = k; });
    if (km) {
      var pre = core.slice(0, -km.length);
      var parts = [];
      var themes = Object.keys(ACC_THEMES).sort(function (a, b) { return b.length - a.length; });
      var ok = !!pre;
      while (pre) {
        var hit = '';
        for (var i = 0; i < themes.length; i++) if (pre.indexOf(themes[i]) === 0) { hit = themes[i]; break; }
        if (!hit) { ok = false; break; }
        parts.push(ACC_THEMES[hit]);
        pre = pre.slice(hit.length);
      }
      if (ok && parts.length) return parts.join(' ') + ' ' + ACC_KINDS[km];
    }
    /* 防具：防御组合前缀 + 部位 */
    var am = /^(甲闪盾|甲闪|甲盾|闪盾|护甲|闪避|护盾)(头盔|头|胸甲|衣|手套|手|鞋子|鞋|盾牌|盾|法器|箭袋)$/.exec(core);
    if (am) return ARMOUR_PREFIX[am[1]] + ' ' + ARMOUR_SLOT[am[2]];
    return null;
  }

  /* ---------- 结构与动态规则 ---------- */
  var RULES = [
    /* 组合分类：先于通用术语替换 */
    [/^.+$/, function (m) {
      var r = translateCompositeCat(m);
      return r == null ? m : r;
    }],
    /* "全部 N 个赛季"（先于单个赛季匹配） */
    [/^全部\s*(\d+)\s*个赛季$/, 'All $1 seasons'],
    [/^全部\s*(\d+)\s*个赛季(\s*·[^]*)$/, function (m, n, rest) { return 'All ' + n + ' seasons' + applyTerms(rest); }],
    /* 赛季标签 "1.0 赛季" -> "Season 1.0" */
    [/^(\d+(?:\.\d+)*)\s*赛季$/, 'Season $1'],
    /* 赛季标签（组合句中的片段） */
    [/^(.+?)\s*赛季\s*·\s*今日\s*(\d+)\s*笔\s*·\s*手动\s*(\d+)\s*笔$/,
      function (m, a, b, c) {
        var sm = /^([\d.]+)$/.exec(a.trim());
        return (sm ? 'Season ' + sm[1] : applyTerms(a)) + ' · ' + b + ' today · ' + c + ' manual';
      }],
    /* 成交统计碎片：" 笔 · 2.5 神圣石" / " 笔 · 2.5 神圣石" */
    [/^笔\s*·\s*(.+?)\s*神圣石$/, 'trades · $1 Divine'],
    [/^(\d+)\s*笔\s*·\s*(.+?)\s*神圣石$/, '$1 trades · $2 Divine'],
    [/^笔\s*·\s*/, 'trades · '],
    /* 年份文本：1.0 赛季 · 今日 3 笔 · 手动 1 笔 */
    [/^(.+?)\s*·\s*今日\s*(\d+)\s*笔\s*·\s*手动\s*(\d+)\s*笔$/,
      function (m, a, b, c) { return applyTerms(a) + ' · ' + b + ' today · ' + c + ' manual'; }],
    /* 类型汇总饼图：共 N 类 / 其余 N 类 / 图例数值 / 扇区 title */
    [/^共\s*(\d+)\s*类$/, '$1 categories'],
    [/^其余\s*(\d+)\s*类$/, 'Other $1 categories'],
    [/^(\d+)\s*笔$/, '$1 trades'],
    [/^([\d.,]+)\s*神圣石$/, '$1 Divine'],
    [/^(.+?)：([\d.]+)%$/, function (m, a, b) { return translateCore(a) + ': ' + b + '%'; }],
    /* cat stats hint: 共 6 类 · 成交笔数 · 折合神圣石 */
    [/^共\s*(\d+)\s*类\s*·\s*成交笔数\s*·\s*折合神圣石$/, '$1 categories · Trades · In Divine'],
    /* 展开其余 N 类 ▾ */
    [/^展开其余\s*(\d+)\s*类\s*▾$/, 'Show other $1 categories ▾'],
    /* 词条分组按钮 展开全部 N 件 ↓ */
    [/^展开全部\s*(\d+)\s*件\s*↓$/, 'Show all $1 items ↓'],
    /* 另有 N 条同类词条，点开看全部 */
    [/^另有\s*(\d+)\s*条同类词条，点开看全部$/, '+$1 more similar affixes — open to view all'],
    /* 插槽展开 */
    [/^展开查看\s*(\d+)\s*件符文\s*\/\s*宝石的详细属性$/, 'Show full stats for $1 socketed runes / gems'],
    /* 武器核心属性简写碎片：伤 12-20 / 速 1.20 / 暴 8.5% */
    [/^伤\s+(.+)$/, 'Dmg $1'],
    [/^速\s+(.+)$/, 'APS $1'],
    [/^暴\s+(.+)$/, 'Crit $1'],
    /* 今日成交 / 日均 */
    [/^今日成交\s*(\d+)\s*笔\s*·\s*≈\s*(.+)$/, 'Today\'s sales: $1 trades · ≈ $2'],
    [/^日均\s*(.+?)\s*神圣石$/, 'Daily avg $1 Divine'],
    /* 图表 title 12-17：2.5 神圣石（3 笔） */
    [/^(\d{2}-\d{2})：(.+?)\s*神圣石（(\d+)\s*笔）$/, '$1: $2 Divine ($3 trades)'],
    [/^峰值\s*(.+?)\s*神圣石$/, 'Peak $1 Divine'],
    /* rowCount: 显示 8 / 共 20 条 · 1.0 赛季 */
    [/^显示\s*(\d+)\s*\/\s*共\s*(\d+)\s*条(?:\s*·\s*(.+))?$/,
      function (m, a, b, c) { return 'Showing ' + a + ' / ' + b + ' records' + (c ? ' · ' + translateCore(c) : ''); }],
    /* 堆叠 / 品质 */
    [/^堆叠\s*(\d+)$/, 'Stack $1'],
    [/^品质\s*(\d+)$/, 'Quality $1'],
    /* 自动（当前：武器） */
    [/^自动（当前：(.+?)）$/, function (m, a) { return 'Auto (current: ' + translateCore(a) + ')'; }],
    /* 词条块计数 N 条 */
    [/^(\d+)\s*条$/, '$1 lines'],
    /* 词缀条标题 前缀 ×3 */
    [/^(.+?)\s*×(\d+)$/, function (m, a, b) { return applyTerms(a) + ' ×' + b; }],
    /* 词条命中统计碎片 */
    [/^件\s*·\s*词条$/, 'items · affixes'],
    [/^·\s*均价$/, '· Avg'],
    [/^神圣石\s*·\s*合计$/, 'Divine · Total'],
    /* 词条视图统计片段 */
    [/^共$/, 'Total'],
    [/^条\s*·\s*覆盖$/, 'lines · covering'],
    [/^类词条$/, 'affix categories'],
    /* 提示框 需求： */
    [/^需求：/, 'Requires: '],
    /* 已复制 */
    [/^已复制/, 'Copied'],
    /* 上次更新 / 诊断信息 */
    [/^上次更新：(.+?)\s*·\s*(.*?)\s*·\s*1\s*神圣石\s*≈\s*([\d.]+)\s*崇高石$/,
      function (m, t, lg, r) { return 'Last updated: ' + t + (lg ? ' · ' + lg : '') + ' · 1 Divine ≈ ' + r + ' Exalted'; }],
    [/^尚未自动更新，当前汇率\s*1\s*神圣石\s*=\s*([\d.]+)\s*崇高石$/, 'Not auto-updated; current rate: 1 Divine = $1 Exalted'],
    [/^已缓存的诊断样本：\s*(\d+)\s*条$/, 'Cached diagnostic samples: $1'],
    /* 赛季相关拼合 */
    [/^(.+?)\s*赛季\s*·\s*今日\s*(\d+)\s*笔\s*·\s*手动\s*(\d+)\s*笔$/,
      function (m, a, b, c) { return 'Season ' + a + ' · ' + b + ' today · ' + c + ' manual'; }],
    /* 更新成功 / 失败状态 */
    [/^已更新：1\s*神圣石\s*≈\s*([\d.]+)\s*崇高石(?:，1\s*混沌石\s*≈\s*([\d.]+)\s*崇高石)?（(.+?)）$/,
      function (m, d, c, lg) { return 'Updated: 1 Divine ≈ ' + d + ' Exalted' + (c ? ', 1 Chaos ≈ ' + c + ' Exalted' : '') + ' (' + lg + ')'; }],
    [/^已更新：1\s*神圣石\s*≈\s*([\d.]+)\s*混沌石(?:，1\s*崇高石\s*≈\s*([\d.]+)\s*混沌石)?（(.+?)）$/,
      function (m, d, ex, lg) { return 'Updated: 1 Divine ≈ ' + d + ' Chaos' + (ex ? ', 1 Exalted ≈ ' + ex + ' Chaos' : '') + ' (' + lg + ')'; }],
    [/^更新失败（(.+?)），继续使用(上次汇率|当前汇率)\s*([\d.]+)\s*崇高石\/神圣石$/,
      function (m, e, which, r) { return 'Update failed (' + e + '); using ' + (which === '上次汇率' ? 'last rate' : 'current rate') + ' ' + r + ' Exalted / Divine'; }],
    [/^更新失败（(.+?)），继续使用(上次汇率|当前汇率)\s*([\d.]+)\s*混沌石\/神圣石$/,
      function (m, e, which, r) { return 'Update failed (' + e + '); using ' + (which === '上次汇率' ? 'last rate' : 'current rate') + ' ' + r + ' Chaos / Divine'; }],
    /* 新赛季 prompt / alerts */
    [/^开始新赛季\n\n请输入新赛季名称（例如\s*(.+?)）。\n保存后，新抓取 \/ 新补录的记录会自动归入新赛季；已有记录保持原赛季不变。$/,
      function (m, def) { return 'Start a new season\n\nEnter the new season name (e.g. ' + def + ').\nAfter saving, newly captured / manually added records go into the new season; existing records keep their season.'; }],
    [/^新赛季名称与当前赛季相同（(.+?)）。$/, function (m, cur) { return 'New season name is the same as the current season (' + cur + ').'; }],
    /* 删除 / 清空确认 */
    [/^确定删除这条记录？\n\n([\s\S]*?)\n\n删除后不可恢复（除非你有备份）。$/,
      function (m, mid) { return 'Delete this record?\n\n' + mid + '\n\nThis cannot be undone unless you have a backup.'; }],
    [/^确定清空全部\s*(\d+)\s*条成交记录？\n建议先「导出 JSON」备份。$/,
      function (m, n) { return 'Clear all ' + n + ' sales records?\nWe recommend exporting a JSON backup first.'; }],
    /* 导入结果 */
    [/^导入完成：新增\s*(\d+)\s*条，跳过重复\/无效\s*(\d+)\s*条。$/,
      function (m, a, b) { return 'Import complete: ' + a + ' added, ' + b + ' duplicates / invalid skipped.'; }],
    [/^导入失败：/, 'Import failed: '],
    /* 兜底：把残留的中文词条计数等拼合 */
    [/^(\d+)\s*类$/, '$1 categories'],
    [/^(\d+)\s*件$/, '$1 items'],
    [/^(\d+)\s*条$/, '$1 lines']
  ];

  function translateCore(core) {
    if (!HAS_CJK.test(core)) return core;
    if (Object.prototype.hasOwnProperty.call(EXACT, core)) return EXACT[core];
    var out = core;
    for (var i = 0; i < RULES.length; i++) {
      var re = RULES[i][0], rep = RULES[i][1];
      if (re.test(out)) {
        var prev = out;
        out = out.replace(re, rep);
        if (out !== prev && !HAS_CJK.test(out)) return out;
      }
    }
    if (Object.prototype.hasOwnProperty.call(EXACT, out)) return EXACT[out];
    return applyTerms(out);
  }

  /* 全角/半角通用文本翻译（dialog / textContent / 属性） */
  function i18nText(s) {
    if (LANG !== 'en') return s;
    s = String(s == null ? '' : s);
    if (!HAS_CJK.test(s)) return s;
    var m = /^(\s*)([\s\S]*?)(\s*)$/.exec(s);
    if (!m || !m[2]) return s;
    var core = m[2];
    /* 多行整体规则（prompt / confirm / alert） */
    if (Object.prototype.hasOwnProperty.call(EXACT, core)) return m[1] + EXACT[core] + m[3];
    var translated = translateCore(core);
    if (HAS_CJK.test(translated) && core.indexOf('\n') !== -1) {
      /* 多行段落（如页脚）：逐行翻译 */
      var changed = false;
      var lines = core.split('\n').map(function (line) {
        var lm = /^(\s*)([\s\S]*?)(\s*)$/.exec(line);
        if (!lm || !lm[2] || !HAS_CJK.test(lm[2])) return line;
        var ltr = translateCore(lm[2]);
        if (ltr !== lm[2]) changed = true;
        return lm[1] + ltr + lm[3];
      });
      if (changed) translated = lines.join('\n');
    }
    return translated === core ? s : (m[1] + translated + m[3]);
  }

  /* ---------- DOM 翻译 ---------- */
  var DATA_SELECTOR = '.atext,.mtext,.props-list,.sock-stat,.sock-stats,.raw-details pre,.item-name,.tl,' +
    '.tip-descr,.tip-flavour,.sock-chip-name,.sock-name,.sock-descr,.tmod-text,.tp-v,.req,.aname,' +
    '[data-no-i18n],script,style,textarea';

  function skipEl(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el.closest && el.closest('[data-no-i18n],script,style,textarea,.raw-details pre')) return true;
    if (el.classList && (el.classList.contains('item-type') || el.classList.contains('mname'))) return true;
    return false;
  }

  function inData(el) {
    if (!el || !el.closest) return false;
    if (el.closest && el.closest('[data-no-i18n]')) return true;
    if (el.closest(DATA_SELECTOR)) return true;
    return false;
  }

  function translateMbase(text) {
    /* "基底 · 物等 85 · 防具"：基底不动，只译 UI 片段与末尾分类 */
    var parts = String(text).split(' · ');
    if (parts.length < 2) return i18nText(text);
    var out = [];
    parts.forEach(function (p) {
      var t = p.trim();
      var m = /^物等\s*(\d+)$/.exec(t);
      if (m) { out.push('iLvl ' + m[1]); return; }
      if (Object.prototype.hasOwnProperty.call(EXACT, t)) { out.push(EXACT[t]); return; }
      if (Object.prototype.hasOwnProperty.call(TERMS, t)) { out.push(TERMS[t]); return; }
      /* 细分类可能是组合词 */
      var candidate = translateCore(t);
      out.push(candidate);
    });
    return out.join(' · ');
  }

  function passText(root) {
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null, false);
    var nodes = [], n;
    while ((n = walker.nextNode())) nodes.push(n);
    nodes.forEach(function (node) {
      var el = node.parentElement;
      if (!el) return;
      if (el.closest && el.closest('script,style,textarea,[data-no-i18n]')) return;
      if (skipEl(el)) return;
      var orig = node.__i18nZh;
      if (orig == null) {
        orig = node.nodeValue;
        if (!HAS_CJK.test(orig)) return;
        node.__i18nZh = orig;
      }
      if (LANG !== 'en') {
        if (node.nodeValue !== orig) node.nodeValue = orig;
        return;
      }
      var tr;
      if (el.classList && el.classList.contains('mbase')) {
        tr = translateMbase(orig);
      } else if (inData(el)) {
        return;
      } else {
        tr = i18nText(orig);
      }
      if (tr !== node.nodeValue) node.nodeValue = tr;
    });
  }

  function passAttrs(root) {
    var els = root.querySelectorAll ? root.querySelectorAll('[title],[placeholder],[aria-label]') : [];
    [].forEach.call(els, function (el) {
      if (el.closest && el.closest('script,style,[data-no-i18n]')) return;
      var map = el.__i18nAttrs;
      ['title', 'placeholder', 'aria-label'].forEach(function (a) {
        if (!el.hasAttribute(a)) return;
        if (!map) map = el.__i18nAttrs = {};
        var cur = el.getAttribute(a);
        if (map[a] == null) {
          if (!HAS_CJK.test(cur)) return;
          map[a] = cur;
        }
        var orig = map[a];
        if (LANG !== 'en') {
          if (cur !== orig) el.setAttribute(a, orig);
          return;
        }
        if (inData(el)) return;
        var tr = i18nText(orig);
        if (tr !== cur) el.setAttribute(a, tr);
      });
    });
  }

  var observer = null, applying = false, pending = false;

  function apply() {
    if (!document.body) return;
    applying = true;
    if (observer) observer.disconnect();
    try {
      passText(document.body);
      passAttrs(document.body);
    } catch (e) { /* ignore */ }
    applying = false;
    if (observer) {
      observer.observe(document.body, {
        childList: true, subtree: true, characterData: true,
        attributes: true, attributeFilter: ['title', 'placeholder', 'aria-label']
      });
    }
  }

  function schedule() {
    if (applying || pending) return;
    pending = true;
    setTimeout(function () { pending = false; apply(); }, 0);
  }

  function observe() {
    if (observer || !window.MutationObserver || !document.body) return;
    observer = new MutationObserver(function () {
      if (applying) return;
      schedule();
    });
    observer.observe(document.body, {
      childList: true, subtree: true, characterData: true,
      attributes: true, attributeFilter: ['title', 'placeholder', 'aria-label']
    });
  }

  function setLang(lang) {
    lang = lang === 'en' ? 'en' : 'zh';
    LANG = lang;
    if (document.documentElement) document.documentElement.lang = lang === 'en' ? 'en' : 'zh-CN';
    observe();
    apply();
  }

  window.LedgerI18n = {
    get lang() { return LANG; },
    setLang: setLang,
    text: i18nText,
    apply: apply,
    schedule: schedule,
    observe: observe
  };
})();
