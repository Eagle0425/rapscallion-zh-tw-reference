const gate = document.querySelector('#gate');
const app = document.querySelector('#app');
const form = document.querySelector('#unlock');
const passwordInput = document.querySelector('#password');
const submit = form.querySelector('button');
const status = document.querySelector('#status');
const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true });

async function fetchFile(path) {
  const url = new URL(path, import.meta.url);
  url.search = new URL(import.meta.url).search;
  const response = await fetch(url, { cache: 'no-store' });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response;
}

function element(tag, text, className) {
  const result = document.createElement(tag);
  if (text) result.textContent = text;
  if (className) result.className = className;
  return result;
}

function button(text, click) {
  const result = element('button', text);
  result.type = 'button';
  result.addEventListener('click', click);
  return result;
}

async function decipher(password, config) {
  const salt = Uint8Array.from(atob(config.salt), (unit) => unit.charCodeAt(0));
  if (config.iterations !== 600_000 || salt.length !== 32) throw new Error('Invalid configuration');
  const bytes = new Uint8Array(await (await fetchFile('./cargo.bin')).arrayBuffer());
  const magic = bytes.subarray(0, 4);
  if (bytes.length < 32 || decoder.decode(magic) !== 'RSC3') throw new Error('Invalid format');
  const material = await crypto.subtle.importKey('raw', encoder.encode(password),
    'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: config.iterations },
    material, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
  return JSON.parse(decoder.decode(await crypto.subtle.decrypt({ name: 'AES-GCM',
    iv: bytes.subarray(4, 16), additionalData: magic }, key, bytes.subarray(16))));
}

const moveGroups = [
  ['basic', '基本動作'], ['special', '特殊動作'], ['ship', '船舶動作'], ['downtime', '休整動作'],
];

const menus = {
  player: [
    [['home', '查閱首頁'], ['quick', '動作速查'], ['gear', '裝備與麻煩']],
    [['creation', '創角與組船'], ['playbooks', '海盜角色卡'], ['ships', '船舶卡']],
    [['rules', '入門與核心規則'], ['campaign', '休整與成長'], ['world', '大海域與魔法'], ['glossary', '術語']],
    [['expansions', '官方擴充']],
  ],
  gm: [
    [['gm', '工作台首頁'], ['gm-tools', '主持速查'], ['hosting', '主持指南']],
    [['setup', '準備與開局'], ['adventures', '開場冒險'], ['atlas', '地點與派系']],
    [['npcs', 'NPC 與群體'], ['campaign', '休整與成長'], ['quick', '玩家動作速查']],
    [['expansions', '官方擴充']],
  ],
};

const collections = {
  creation: { title: '創角與組船', groups: ['creation'],
    order: ['character-creation', 'character-options', 'starting-kit', 'ship-creation', 'playbook-intro'],
    intro: '一起定下你們是怎樣的船員，再選角色、裝備和羈絆。' },
  rules: { title: '入門與核心規則', groups: ['basics', 'mechanics', 'sailing', 'move-support'] },
  campaign: { title: '休整與成長', groups: ['campaign'] },
  world: { title: '大海域與魔法', groups: ['world'] },
  hosting: { title: '主持指南', groups: ['gm-hosting'] },
  setup: { title: '準備與開局', groups: ['gm-setup'], related: ['safety', 'ship-creation'] },
  adventures: { title: '開場冒險', groups: ['gm-adventures'] },
  atlas: { title: '地點與派系', groups: ['atlas', 'faction'] },
  npcs: { title: 'NPC 與群體', groups: ['gm-npcs', 'catalog'] },
  expansions: { title: '官方擴充', groups: ['gm-expansions'] },
};

const groupNames = {
  basics: '第一次上桌', mechanics: '角色的資源與風險', sailing: '船舶與裝備',
  'move-support': '動作通則', atlas: '海圖與地點', faction: '大海域各方勢力',
  'gm-npcs': '建立人物與對手', catalog: '可直接取用的資料',
};

const gmViews = new Set(['gm', 'gm-tools', 'hosting', 'setup', 'adventures', 'atlas', 'npcs']);
const groupForTitle = new Map(moveGroups.map(([key, title]) => [title, key]));

function openLibrary(data, preview) {
  let role = 'player';
  let printing = false;
  const articles = new Map(data.articles.map((entry) => [entry.id, entry]));
  const moves = new Map(data.moves.map((move) => [move.id, move]));
  const sectionFor = (article) => Object.keys(collections).find((view) => collections[view].groups.includes(article.group));

  function href(view, id, part) {
    const params = new URLSearchParams({ view });
    if (id) params.set('id', id);
    if (part) params.set('part', part);
    return '#' + params;
  }

  function link(text, view, id, className, part) {
    const anchor = element('a', text, className);
    anchor.href = href(view, id, part);
    return anchor;
  }

  function artwork(id, alt, className) {
    const img = element('img', '', className);
    img.src = data.artwork[id];
    img.alt = alt;
    img.decoding = 'async';
    return img;
  }

  const masthead = element('header', '', 'masthead');
  const top = element('div', '', 'masthead-inner');
  const brand = link('', 'home', null, 'brand');
  brand.append(element('strong', 'Rapscallion'), element('span', '繁體中文桌邊手冊'));
  const roleNav = element('nav', '', 'role-nav');
  roleNav.setAttribute('aria-label', '玩家與 GM');
  const playerLink = link('玩家手冊', 'home');
  const gmLink = link('GM 工作台', 'gm');
  roleNav.append(playerLink, gmLink);
  const searchOpen = button('搜尋', () => openSearch());
  searchOpen.className = 'search-open';
  const shortcut = element('kbd', '/');
  shortcut.setAttribute('aria-hidden', 'true');
  searchOpen.append(shortcut);
  const lock = button(preview ? '關閉預覽' : '鎖定', closeLibrary);
  const actions = element('div', '', 'top-actions');
  actions.append(searchOpen, lock);
  top.append(brand, roleNav, actions);
  masthead.append(top);

  const layout = element('div', '', 'layout');
  const sidebar = element('aside', '', 'sidebar');
  const mobile = element('details', '', 'mobile-menu');
  mobile.append(element('summary', '手冊導覽'));
  const mobileLinks = element('nav');
  mobileLinks.setAttribute('aria-label', '手機手冊導覽');
  mobile.append(mobileLinks);
  const desktopLinks = element('nav', '', 'desktop-menu');
  desktopLinks.setAttribute('aria-label', '手冊分類');
  sidebar.append(mobile, desktopLinks);
  const main = element('main', '', 'panel');
  main.id = 'library-content';
  const skip = element('a', '跳到正文', 'skip-link');
  skip.href = '#library-content';
  skip.addEventListener('click', (event) => {
    event.preventDefault();
    focusHeading();
  });
  layout.append(sidebar, main);
  const footer = element('footer', '', 'footer');
  footer.append(element('p', 'Rapscallion © Magpie Games · 原繪 Whistler'), link('關於手冊', 'about'));
  const searchDialog = element('dialog', '', 'search-dialog');
  searchDialog.setAttribute('aria-labelledby', 'search-title');
  const searchTitle = element('h2', '搜尋整份手冊');
  searchTitle.id = 'search-title';
  const search = element('input');
  search.type = 'search';
  search.autocomplete = 'off';
  search.placeholder = '輸入中文、英文或規則關鍵字';
  search.setAttribute('aria-label', '搜尋整份手冊');
  const searchResults = element('div', '', 'search-results');
  searchResults.setAttribute('aria-live', 'polite');
  dialogHeader(searchDialog, searchTitle);
  searchDialog.append(search, searchResults);
  const artDialog = element('dialog', '', 'art-dialog');
  artDialog.setAttribute('aria-labelledby', 'art-title');
  const artTitle = element('h2');
  artTitle.id = 'art-title';
  dialogHeader(artDialog, artTitle);
  const artBody = element('div');
  artDialog.append(artBody);
  app.replaceChildren(skip, masthead, layout, footer, searchDialog, artDialog);
  document.title = 'Rapscallion｜繁體中文桌邊手冊';
  gate.hidden = true;
  app.hidden = false;

  function closeLibrary() {
    document.removeEventListener('keydown', searchKey);
    app.replaceChildren();
    app.hidden = true;
    gate.hidden = false;
    window.onhashchange = null;
    window.onafterprint = null;
    document.title = '航海資料庫';
    if (!preview) passwordInput.focus();
  }

  function dialogHeader(dialog, title) {
    const header = element('div', '', 'dialog-head');
    const close = button('關閉', () => dialog.close());
    header.append(title, close);
    dialog.append(header);
  }

  function searchKey(event) {
    if (event.key === '/' && !event.altKey && !event.ctrlKey && !event.metaKey &&
        !event.target.closest('input, textarea, select, [contenteditable]') && !artDialog.open) {
      event.preventDefault();
      openSearch();
    }
  }

  function openSearch() {
    if (!searchDialog.open) searchDialog.showModal();
    search.focus();
    search.select();
    renderSearch();
  }

  function readable(text) {
    return text
      .replace(/[（(](?:(?:另|請|可|亦)?(?:參)?見(?:核心書)?\s*)?(?:核心書\s*)?(?:印刷|PDF)\s*第\s*\d+\s*頁[）)]/gu, '')
      .replace(/(?:印刷|PDF)\s*第\s*(\d+)\s*頁/gu, (match, page) => {
        const number = Number(page) + (match.startsWith('印刷') ? 1 : 0);
        const target = data.oldCoreRoutes[number];
        const title = target?.view === 'topic' ? articles.get(target.id)?.title : moves.get(target?.id)?.title;
        return title ? '〈' + title + '〉' : '相關規則';
      })
      .replace(/。{2,}/gu, '。');
  }

  function prose(parent, text, className = 'prose') {
    const content = element('div', '', className);
    let list = null;
    for (const line of readable(text).split('\n')) {
      if (!line.trim()) {
        list = null;
      } else if (line.trim().startsWith('•')) {
        if (!list) {
          list = element('ul');
          content.append(list);
        }
        list.append(element('li', line.trim().slice(1).trim()));
      } else {
        list = null;
        const paragraph = element('p');
        const result = line.match(/^(10\+|7[–-]9|失手|命中)[：:]/u);
        if (result) {
          paragraph.className = 'roll-result';
          paragraph.append(element('strong', result[1]), line.slice(result[0].length));
        } else paragraph.textContent = line;
        content.append(paragraph);
      }
    }
    if (content.childElementCount) parent.append(content);
  }

  function textBlocks(parent, blocks, title, headingLevel = 'h3') {
    for (const { text, heading } of blocks) {
      if (text.trim() === title) continue;
      if (heading) parent.append(element(headingLevel, readable(text)));
      else prose(parent, text);
    }
  }

  function expandable(label, body, open = false) {
    const disclosure = element('details', '', 'disclosure');
    disclosure.open = open;
    disclosure.append(element('summary', label), body);
    return disclosure;
  }

  function heading(title, intro) {
    main.append(element('h1', title, 'page-title'));
    if (intro) main.append(element('p', intro, 'lead'));
  }

  function breadcrumb(label, view) {
    const nav = element('nav', '', 'breadcrumb');
    nav.setAttribute('aria-label', '返回分類');
    nav.append(link('← ' + label, view));
    main.append(nav);
  }

  function tile(label, description, view, id, className = 'jump-card') {
    const anchor = link('', view, id, className);
    anchor.append(element('strong', label), element('span', description), element('b', '↗', 'jump-arrow'));
    anchor.lastElementChild.setAttribute('aria-hidden', 'true');
    return anchor;
  }

  function renderHome(gm) {
    const hero = element('section', '', 'hero' + (gm ? ' hero-gm' : ''));
    const copy = element('div', '', 'hero-copy');
    if (!gm) copy.append(artwork('wordmark', 'Rapscallion', 'wordmark'));
    const title = gm ? '命運主宰工作台' : '海盜船員手冊';
    copy.append(element('h1', title), element('p', gm
      ? '準備第一場冒險，為船員添上對手，並在桌邊找到下一個主持動作。'
      : '建立你的海盜，登上你們的船。遊戲開場後，用動作速查隨手翻到當下的規則。'));
    const calls = element('div', '', 'hero-actions');
    calls.append(
      link(gm ? '主持速查' : '查閱基本動作', gm ? 'gm-tools' : 'quick', null, 'action primary'),
      link(gm ? '挑選開場冒險' : '開始創角', gm ? 'adventures' : 'creation', null, 'action secondary'));
    copy.append(calls);
    const art = element('div', '', 'hero-art');
    art.append(artwork(gm ? 'gm-hero' : 'dice', gm ? '規則書中的面具插畫' : '規則書中的手與骰子插畫'));
    hero.append(copy, art);
    main.append(hero);
    const shortcuts = element('section', '', 'home-shortcuts');
    shortcuts.append(element('h2', gm ? '準備與帶團' : '常用查閱'));
    const tiles = element('div', '', 'jump-grid');
    const entries = gm ? [
      ['準備與開局', '安全工具、地圖和共創世界', 'setup'],
      ['NPC 與群體', '建立對手、跟班及自訂麻煩', 'npcs'],
      ['地點與派系', '地點動作、各方人物和開場鉤子', 'atlas'],
      ['主持指南', '目標、原則、軟硬動作與例子', 'hosting'],
    ] : [
      ['海盜角色卡', '九種角色、起始選項和專屬動作', 'playbooks'],
      ['船舶卡', '明珠號、傳奇號與破爛號', 'ships'],
      ['裝備與麻煩', '花費、武器標籤與解除條件', 'gear'],
      ['休整與成長', '海上與港口休整、經驗和聲望', 'campaign'],
    ];
    for (const entry of entries) tiles.append(tile(...entry));
    shortcuts.append(tiles);
    main.append(shortcuts);
  }

  function renderMoves(id, part) {
    const selected = moves.get(id);
    const group = selected ? groupForTitle.get(selected.group)
      : groupForTitle.get(id) ?? ([...moveGroups.map(([key]) => key), 'all'].includes(id) ? id : 'basic');
    heading('動作速查', '依當下的情境找到動作。規則直接顯示，解說與範例可各自展開。');
    const tabs = element('nav', '', 'choice-bar');
    tabs.setAttribute('aria-label', '動作分類');
    for (const [key, title] of [...moveGroups, ['all', '全部動作']]) {
      const filter = link(title, 'quick', key);
      if (key === group) filter.setAttribute('aria-current', 'page');
      tabs.append(filter);
    }
    main.append(tabs);
    const entries = group === 'all' ? data.moves : data.moves.filter((move) => groupForTitle.get(move.group) === group);
    const tools = element('div', '', 'reference-tools');
    const jump = element('select');
    jump.setAttribute('aria-label', '跳到動作');
    jump.append(element('option', '跳到動作…'));
    jump.firstElementChild.value = '';
    for (const move of entries) {
      const option = element('option', move.title);
      option.value = move.id;
      jump.append(option);
    }
    jump.value = selected?.id ?? '';
    jump.addEventListener('change', () => {
      if (jump.value) {
        const target = document.getElementById(jump.value);
        target.querySelector('h3').focus({ preventScroll: true });
        target.scrollIntoView({ block: 'start' });
      }
    });
    tools.append(jump, button('列印本頁', () => window.print()));
    main.append(tools);
    const shared = group === 'ship' ? articles.get('ship-modifiers')
      : group === 'downtime' ? articles.get('downtime') : null;
    if (shared) {
      const notes = element('div', '', 'disclosure-body');
      textBlocks(notes, shared.blocks, shared.title);
      const info = expandable(group === 'ship' ? '船舶動作共同修正' : '休整流程與動作次數', notes);
      info.classList.add('shared-rules');
      main.append(info);
    }
    const activeTitle = moveGroups.find(([key]) => key === group)?.[1] ?? '所有動作';
    const subtitle = element('h2', activeTitle, 'section-title');
    main.append(subtitle);
    const stack = element('div', '', 'move-list');
    for (const move of entries) {
      const card = element('article', '', 'move-card');
      card.id = move.id;
      const identity = element('header', '', 'move-title');
      const title = element('h3', move.title);
      title.tabIndex = -1;
      identity.append(title, element('p', move.en, 'english'));
      const trait = move.rule.match(/擲骰[＋+]\s*(血性|機巧|風度|烈性|穩固|速度|船運|[xX])/u)?.[1];
      if (trait) identity.append(element('span', '擲骰＋' + trait, 'roll-chip'));
      else if (move.id === 'twist-fate') identity.append(element('span', '花費好運 · 無須擲骰', 'roll-chip'));
      const content = element('div', '', 'move-content');
      prose(content, move.rule, 'prose move-rule');
      const detail = element('div', '', 'disclosure-body');
      textBlocks(detail, move.commentary, null, 'h4');
      const example = element('div', '', 'disclosure-body example');
      textBlocks(example, move.examples, null, 'h4');
      const fold = element('div', '', 'move-folds');
      fold.append(expandable('詳細解說', detail, selected?.id === move.id && part === 'detail'),
        expandable(move.originalExample ? '遊玩範例' : '桌邊範例', example, selected?.id === move.id && part === 'example'));
      content.append(fold);
      card.append(identity, content);
      stack.append(card);
    }
    main.append(stack);
    if (selected) requestAnimationFrame(() => {
      const target = document.getElementById(selected.id);
      target.querySelector('h3').focus({ preventScroll: true });
      target.scrollIntoView({ block: 'start' });
    });
  }

  function renderTable(gm, id = '') {
    const sheet = data.sheets[gm ? 0 : 1];
    heading(gm ? '主持速查' : '裝備與麻煩',
      gm ? '即席建立 NPC、回應玩家行動，或記下此刻正在發生的事。' : '查看物品花費、武器標籤及麻煩的解除條件。');
    const tabs = element('nav', '', 'choice-bar');
    tabs.setAttribute('aria-label', '速查主題');
    for (const section of sheet.sections) {
      const anchor = link(section.title, gm ? 'gm-tools' : 'gear', section.title);
      if (section.title === id) anchor.setAttribute('aria-current', 'location');
      tabs.append(anchor);
    }
    main.append(tabs);
    let target;
    for (const section of sheet.sections) {
      const area = element('section', '', 'table-section surface');
      const title = element('h2', section.title);
      title.tabIndex = -1;
      area.append(title);
      if (section.title === '命運主宰動作') {
        const list = element('div', '', 'gm-move-list');
        for (const move of data.fateMoves) {
          const detail = element('div', '', 'disclosure-body');
          prose(detail, move.detail);
          detail.append(element('h3', '遊玩範例'));
          prose(detail, move.examples.map(({ text }) => text).join('\n'));
          const disclosure = expandable(move.title, detail, id === move.title);
          list.append(disclosure);
          if (id === move.title) target = disclosure.querySelector('summary');
        }
        area.append(list);
      } else if (section.text) prose(area, section.text);
      if (section.rows) {
        const wrap = element('div', '', 'table-wrap');
        const table = element('table');
        const row = table.createTHead().insertRow();
        for (const title of section.columns) {
          const cell = element('th', title);
          cell.scope = 'col';
          row.append(cell);
        }
        const body = table.createTBody();
        for (const values of section.rows) {
          const row = body.insertRow();
          values.forEach((value, index) => {
            const cell = element(index === 0 ? 'th' : 'td', readable(value));
            if (index === 0) cell.scope = 'row';
            row.append(cell);
          });
        }
        wrap.append(table);
        area.append(wrap);
      }
      if (section.lines) {
        const notes = element('div', '', 'print-notes');
        for (let i = 0; i < section.lines; i++) notes.append(element('div'));
        area.append(notes);
      }
      main.append(area);
      if (section.title === id) target = title;
    }
    const print = button('列印速查', () => window.print());
    print.className = 'end-print';
    main.append(print);
    if (target) requestAnimationFrame(() => {
      target.focus({ preventScroll: true });
      target.scrollIntoView({ block: 'start' });
    });
  }

  function renderCollection(view) {
    const collection = collections[view];
    heading(collection.title, collection.intro);
    for (const group of collection.groups) {
      const entries = collection.order ? collection.order.map((id) => articles.get(id))
        : data.articles.filter((article) => article.group === group);
      if (collection.related) entries.push(...collection.related.map((id) => articles.get(id)));
      const region = element('section', '', 'topic-collection');
      if (groupNames[group]) region.append(element('h2', groupNames[group], 'section-title'));
      const grid = element('div', '', 'jump-grid');
      for (const entry of entries) {
        const anchor = tile(entry.title, entry.intro ?? '', 'topic', entry.id, 'topic-link');
        if (group === 'faction') anchor.prepend(artwork(entry.art, '', 'topic-emblem'));
        grid.append(anchor);
      }
      region.append(grid);
      main.append(region);
    }
  }

  function galleryFigure(id, label) {
    const figure = element('figure', '', 'map-figure');
    const alt = id === 'salamander-map' ? label + '，一樓與二樓，標示 A 至 D' : label;
    const open = button('', () => {
      artTitle.textContent = label;
      artBody.replaceChildren(artwork(id, alt));
      artDialog.showModal();
    });
    open.setAttribute('aria-label', '放大' + label);
    open.append(artwork(id, alt));
    figure.append(open, element('figcaption', '點圖放大'));
    return figure;
  }

  function renderTopic(entry) {
    const section = sectionFor(entry) ?? 'rules';
    breadcrumb(collections[section].title, section);
    const titleRow = element('header', '', 'article-title');
    titleRow.append(element('h1', entry.title));
    if (entry.group === 'faction') titleRow.append(artwork(entry.art, '', 'article-emblem'));
    main.append(titleRow);
    if (entry.intro) main.append(element('p', entry.intro, 'lead'));
    if (entry.art && entry.group === 'gm-adventures') {
      main.append(galleryFigure(entry.art, entry.title + '地圖'));
    }
    const article = element('article', '', 'reading surface');
    textBlocks(article, entry.blocks, entry.title);
    if (entry.references?.length) {
      const sources = element('ul', '', 'reference-sources');
      for (const { label, url } of entry.references) {
        const item = element('li');
        const source = element('a', label);
        source.href = url;
        item.append(source);
        sources.append(item);
      }
      article.append(sources);
    }
    main.append(article);
    const siblings = data.articles.filter((candidate) => candidate.group === entry.group);
    if (siblings.length > 1) {
      const nav = element('nav', '', 'reading-related choice-bar');
      nav.setAttribute('aria-label', '同主題條目');
      for (const other of siblings) if (other.id !== entry.id) nav.append(link(other.title, 'topic', other.id));
      main.append(nav);
    }
  }

  function renderCards(view, id) {
    const family = data.cards.filter((card) => card.family === view);
    const selected = family.find((card) => card.id === id);
    const label = view === 'ships' ? '船舶卡' : '海盜角色卡';
    if (selected) {
      breadcrumb(label, view);
      const hero = element('header', '', 'card-hero');
      const name = element('div');
      name.append(element('h1', selected.title), element('p', selected.en, 'english'),
        button('列印這張卡', () => window.print()));
      hero.append(name, artwork(selected.art, '', 'card-portrait'));
      main.append(hero);
      const card = element('article', '', 'reading surface');
      textBlocks(card, selected.blocks, selected.title);
      const supplement = element('div', '', 'disclosure-body');
      textBlocks(supplement, selected.guide, selected.title, 'h3');
      card.append(expandable('詳細指引與解說', supplement));
      main.append(card);
      return;
    }
    heading(label, view === 'ships' ? '以你們想玩的航海故事選擇一艘船。' : '挑一位你想扮演的海盜，查看起始選項與專屬動作。');
    const gallery = element('div', '', 'character-grid');
    for (const card of family) {
      const anchor = link('', view, card.id, 'character-card');
      anchor.append(artwork(card.art, '', 'character-art'), element('strong', card.title),
        element('span', card.en, 'english'));
      gallery.append(anchor);
    }
    const print = button('列印全套卡片', () => {
      printing = true;
      main.replaceChildren();
      heading(label);
      for (const card of family) {
        const article = element('article', '', 'print-card');
        article.append(element('h2', card.title));
        textBlocks(article, card.blocks, card.title);
        main.append(article);
      }
      window.print();
    });
    print.className = 'end-print';
    main.append(gallery, print);
  }

  function renderGlossary(id) {
    heading('規則術語');
    const terms = element('dl', '', 'terms surface');
    for (const { en, zh, note } of data.glossary) {
      const term = element('dt', zh + ' · ' + en);
      if (id === en) term.className = 'selected-term';
      terms.append(term);
      if (note) terms.append(element('dd', readable(note)));
    }
    main.append(terms);
    if (id) requestAnimationFrame(() => terms.querySelector('.selected-term')?.scrollIntoView({ block: 'start' }));
  }

  const index = [];
  for (const move of data.moves) {
    index.push({
      title: move.title, alias: move.en, type: move.group, view: 'quick', id: move.id,
      core: move.rule, detail: move.commentary.map(({ text }) => text).join(' '),
      example: move.examples.map(({ text }) => text).join(' '),
    });
  }
  for (const [sheetIndex, sheet] of data.sheets.entries()) {
    for (const section of sheet.sections) index.push({
      title: section.title, type: sheetIndex ? '裝備與麻煩' : '主持速查',
      view: sheetIndex ? 'gear' : 'gm-tools', id: section.title,
      core: (section.text ?? '') + ' ' + (section.rows?.flat().join(' ') ?? ''),
    });
  }
  for (const move of data.fateMoves) index.push({
    title: move.title, type: '命運主宰動作', view: 'gm-tools', id: move.title,
    core: move.detail + ' ' + move.examples.map(({ text }) => text).join(' '),
  });
  for (const entry of data.articles) {
    if (entry.group.endsWith('-guide')) continue;
    index.push({ title: entry.title, alias: entry.en, type: collections[sectionFor(entry)].title, view: 'topic', id: entry.id,
      core: entry.blocks.map(({ text }) => text).join(' ') });
  }
  for (const card of data.cards) index.push({
    title: card.title, alias: card.en, type: card.family === 'ships' ? '船舶卡' : '海盜角色卡',
    view: card.family, id: card.id, core: [...card.blocks, ...card.guide].map(({ text }) => text).join(' '),
  });
  for (const term of data.glossary) index.push({
    title: term.zh, alias: term.en, type: '術語', view: 'glossary', id: term.en, core: term.note ?? '',
  });

  function renderSearch() {
    searchResults.replaceChildren();
    const query = search.value.trim().toLowerCase();
    if (!query) return;
    const tokens = query.split(/\s+/u);
    const includesAll = (value) => tokens.every((token) => value.toLowerCase().includes(token));
    const results = index.flatMap((entry) => {
      const names = entry.title + ' ' + (entry.alias ?? '');
      const core = names + ' ' + entry.core;
      const detail = entry.detail ?? '';
      const example = entry.example ?? '';
      if (!includesAll(core + ' ' + detail + ' ' + example)) return [];
      if (includesAll(names)) return [{ entry, rank: 0 }];
      if (includesAll(core)) return [{ entry, rank: 1 }];
      return [{ entry, rank: 2, part: includesAll(core + ' ' + detail) ? 'detail' : 'example' }];
    }).sort((a, b) => a.rank - b.rank);
    searchResults.append(element('p', results.length ? '找到 ' + results.length + ' 筆結果'
      : '找不到相關條目，試試動作名、角色名或規則效果。', 'search-count'));
    for (const { entry, part } of results.slice(0, 50)) {
      const result = link('', entry.view, entry.id, 'search-result', part);
      result.append(element('strong', entry.title), element('span', entry.type + (entry.alias ? ' · ' + entry.alias : '')));
      result.addEventListener('click', () => searchDialog.close());
      searchResults.append(result);
    }
  }

  function renderMenu(nav, active) {
    nav.replaceChildren();
    for (const group of menus[role]) {
      const list = element('ul');
      for (const [view, label] of group) {
        const item = element('li');
        const anchor = link(label, view);
        if (active === view) anchor.setAttribute('aria-current', 'page');
        item.append(anchor);
        list.append(item);
      }
      nav.append(list);
    }
  }

  function requestedPage() {
    const params = new URLSearchParams(location.hash.slice(1));
    const view = params.get('view') ?? 'home';
    const id = params.get('id');
    const page = Number(params.get('page'));
    if (view === 'core') return data.oldCoreRoutes[page] ?? { view: 'rules' };
    if (view === 'tables' || view === 'sheets') return { view: page === 2 ? 'gear' : 'gm-tools', id };
    if (view === 'moves') return { view: 'quick', id: page === 2 ? 'ship' : 'basic' };
    if (view === 'sources') return { view: 'about' };
    if (['playbooks', 'ships'].includes(view) && page && !id) {
      return { view, id: data.cards.filter((card) => card.family === view)[Math.floor((page - 1) / 2)]?.id };
    }
    return { view, id, part: params.get('part') };
  }

  function focusHeading() {
    const title = main.querySelector('h1');
    if (!title) return;
    title.tabIndex = -1;
    title.focus({ preventScroll: true });
  }

  function render({ focus = false } = {}) {
    printing = false;
    mobile.open = false;
    main.replaceChildren();
    const { view, id, part } = requestedPage();
    const article = view === 'topic' ? articles.get(id) : null;
    const active = article ? sectionFor(article) : view;
    if (gmViews.has(active)) role = 'gm';
    if (['home', 'creation', 'ships', 'playbooks', 'rules', 'world', 'gear'].includes(active)) role = 'player';
    app.dataset.role = role;
    if (role === 'gm') {
      gmLink.setAttribute('aria-current', 'page');
      playerLink.removeAttribute('aria-current');
    } else {
      playerLink.setAttribute('aria-current', 'page');
      gmLink.removeAttribute('aria-current');
    }
    renderMenu(desktopLinks, active);
    renderMenu(mobileLinks, active);
    if (view === 'gm') renderHome(true);
    else if (view === 'quick') renderMoves(id, part);
    else if (view === 'gear' || view === 'gm-tools') renderTable(view === 'gm-tools', id);
    else if (view === 'playbooks' || view === 'ships') renderCards(view, id);
    else if (view === 'glossary') renderGlossary(id);
    else if (article) renderTopic(article);
    else if (collections[view]) renderCollection(view);
    else if (view === 'about') {
      heading('關於這份手冊');
      const note = element('section', '', 'surface reading');
      prose(note, 'Rapscallion 為 Magpie Games 出版的桌上角色扮演遊戲。遊戲設計與插畫為 Whistler 的作品。本站是繁體中文桌邊參考整理。');
      const credits = element('div', '', 'disclosure-body');
      textBlocks(credits, data.credits);
      note.append(expandable('製作名單與致謝', credits));
      main.append(note);
    } else renderHome(false);
    if (focus) {
      window.scrollTo(0, 0);
      focusHeading();
    }
  }

  search.addEventListener('input', renderSearch);
  document.addEventListener('keydown', searchKey);
  window.onhashchange = () => render({ focus: true });
  window.onafterprint = () => { if (printing) render(); };
  render({ focus: true });
}

async function init() {
  try {
    const offline = document.querySelector('#offline-data');
    if (offline) {
      if (location.protocol !== 'file:') throw new Error('This copy is offline only');
      passwordInput.hidden = true;
      form.querySelector('label').hidden = true;
      passwordInput.required = false;
      submit.textContent = '開啟本機預覽';
      const open = () => openLibrary(JSON.parse(offline.textContent), true);
      form.addEventListener('submit', (event) => { event.preventDefault(); open(); });
      submit.disabled = false;
      open();
      return;
    }
    const config = await (await fetchFile('./site-mode.json')).json();
    const preview = config.preview === true;
    if (preview && !['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)) {
      throw new Error('Preview is local only');
    }
    if (preview) {
      const open = async () => openLibrary(await (await fetchFile('./local.json')).json(), true);
      passwordInput.hidden = true;
      form.querySelector('label').hidden = true;
      passwordInput.required = false;
      submit.textContent = '開啟本機預覽';
      form.addEventListener('submit', (event) => {
        event.preventDefault();
        open().catch(() => { status.textContent = '本機資料載入失敗。'; });
      });
    } else {
      if (!window.isSecureContext || !crypto.subtle) throw new Error('Secure context required');
      form.addEventListener('submit', async (event) => {
        event.preventDefault();
        submit.disabled = true;
        status.textContent = '正在解鎖資料庫…';
        try {
          const data = await decipher(passwordInput.value, config);
          form.reset();
          status.textContent = '';
          openLibrary(data, false);
        } catch {
          status.textContent = '密碼有誤，或加密資料無法載入。';
          passwordInput.select();
        } finally {
          submit.disabled = false;
        }
      });
    }
    submit.disabled = false;
  } catch {
    status.textContent = '資料庫目前無法載入。請確認使用 HTTPS 並重新整理。';
  }
}

await init();
