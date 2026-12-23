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

function openLibrary(data, preview) {
  let printing = false;
  let showOriginal = false;
  const views = new Map([['home', '首頁'], ['quick', '動作速查'], ['tables', '輔助表速查'], ...data.sources.map((source) => [source.id,
    source.id === 'moves' ? '動作原始頁' : source.title]), ['glossary', '術語'], ['sources', '版本與進度']]);
  const moveOriginal = new Map(data.sources.find(({ id }) => id === 'moves').pages.flatMap(({ blocks }) =>
    blocks.map((block) => [block.id, block.en])));
  const masthead = element('header', '', 'masthead');
  const mastheadInner = element('div', '', 'masthead-inner');
  const identity = element('div');
  identity.append(element('h1', 'Rapscallion'), element('p', '繁體中文桌邊資料庫'));
  mastheadInner.append(identity, button(preview ? '關閉預覽' : '鎖定', () => {
    app.replaceChildren();
    app.hidden = true;
    gate.hidden = false;
    window.onhashchange = null;
    window.onafterprint = null;
    document.title = '航海資料庫';
    if (!preview) passwordInput.focus();
  }));
  masthead.append(mastheadInner);

  const workspace = element('main', '', 'workbench');
  const sidebar = element('aside', '', 'sidebar');
  const search = element('input');
  search.type = 'search';
  search.placeholder = '輸入中英文關鍵字';
  const label = element('label', '搜尋資料庫');
  label.append(search);
  const tabs = element('nav', '', 'tabs');
  tabs.setAttribute('aria-label', '資源');
  const navigation = element('div');
  const panel = element('section', '', 'panel');
  sidebar.append(label, tabs, navigation);
  workspace.append(sidebar, panel);
  app.replaceChildren(masthead, workspace);
  document.title = 'Rapscallion｜繁體中文桌邊資料庫';
  gate.hidden = true;
  app.hidden = false;

  function route(view, page, id) {
    const params = new URLSearchParams({ view });
    if (page) params.set('page', page);
    if (id) params.set('id', id);
    search.value = '';
    printing = false;
    window.scrollTo(0, 0);
    if (location.hash.slice(1) === params.toString()) render();
    else location.hash = params;
  }

  function viewLink(text, view, page, id) {
    const link = element('a', text);
    const params = new URLSearchParams({ view });
    if (page) params.set('page', page);
    if (id) params.set('id', id);
    link.href = `#${params}`;
    return link;
  }

  function bodyText(text, linkReferences = true) {
    const paragraph = element('p', '', 'body-text');
    if (linkReferences) {
      let cursor = 0;
      for (const match of text.matchAll(/印刷第 (\d+) 頁/g)) {
        paragraph.append(text.slice(cursor, match.index), viewLink(match[0], 'core', Number(match[1]) + 1));
        cursor = match.index + match[0].length;
      }
      paragraph.append(text.slice(cursor));
    } else paragraph.textContent = text;
    return paragraph;
  }

  function renderBlock(block, linkReferences) {
    const body = element('div');
    if (!block.runningHeader) {
      body.append(block.zh ? bodyText(block.zh, linkReferences) : element('p', '此區塊待譯。', 'source-empty'));
    }
    if (showOriginal || !block.zh) body.append(element('p', block.en, 'original'));
    return body;
  }

  function renderHome() {
    panel.append(element('h2', '桌邊查閱'));
    const roleJumps = element('div', '', 'tools role-jumps');
    const roles = element('div', '', 'role-grid');
    for (const [title, entries] of [
      ['玩家', [
        ['第一次玩', '從對話、場景和擲骰開始', 'core', 30],
        ['創造角色', '選角色原型、分配屬性、建立羈絆', 'core', 76],
        ['角色卡', '查異質特徵、裝備組和角色動作', 'playbooks'],
        ['動作速查', '看觸發、擲骰結果與可選的後果', 'quick', null, '基本動作'],
        ['船舶卡', '查船舶裝備、聲望及專屬能力', 'ships'],
        ['裝備、武器與麻煩', '查花費、標籤及解除條件', 'tables', 2],
      ]],
      ['GM（命運主宰）', [
        ['主持速查', '即席建立 NPC、查主持動作和羅盤指引', 'tables', 1],
        ['準備遊戲', '準備地圖、NPC 和情節', 'core', 220],
        ['地圖與派系', '用地點及派系人物帶出新的冒險', 'core', 226],
        ['初次冒險', '從三艘船的開場劇本選一個開始', 'core', 273],
        ['安排休整', '查休整時點和玩家能使用的動作', 'core', 173],
        ['角色與船舶成長', '查章節結束、成長選項與聲望', 'core', 178],
      ]],
    ]) {
      const section = element('section', '', 'role-section');
      const heading = element('h3', title);
      heading.id = title === '玩家' ? 'player-heading' : 'gm-heading';
      heading.tabIndex = -1;
      roleJumps.append(button(title, () => {
        heading.focus({ preventScroll: true });
        heading.scrollIntoView({ block: 'start' });
      }));
      section.setAttribute('aria-labelledby', heading.id);
      section.append(heading);
      const list = element('ul', '', 'role-links');
      for (const [label, detail, view, page, id] of entries) {
        const item = element('li');
        const link = viewLink('', view, page, id);
        link.append(element('strong', label), element('span', detail));
        item.append(link);
        list.append(item);
      }
      section.append(list);
      roles.append(section);
    }
    panel.append(roleJumps, roles);
  }

  function renderPage(container, source, page, includeHeading = true) {
    if (includeHeading) {
      const chapter = (source.sections.length ? source.sections : source.chapters).findLast((item) => item.page <= page.number);
      container.append(element('h2', chapter?.title || source.title));
    }
    const physical = page.printed === null ? '' : `　印刷頁 ${page.printed}`;
    container.append(element('p', `PDF 第 ${page.number}／${source.pages.length} 頁${physical}`, 'meta'));
    if (!page.blocks.length) {
      container.append(element('p', '本頁文字層沒有可翻譯段落，頁面圖像請對照原檔。', 'notice'));
    } else {
      const stage = page.reviewed ? '已對照原文初校。' : '機譯待校。';
      container.append(element('p', stage, 'notice'));
      for (const block of page.blocks) {
        if (!block.runningHeader || showOriginal) container.append(renderBlock(block, page.reviewed));
      }
    }
  }

  function renderMoves(selected) {
    panel.append(element('h2', '動作速查'));
    panel.append(element('p', 'Rapscallion 繁體中文初校稿｜原作 © 2024 Magpie Games', 'meta'));
    const groups = [...new Set(data.moves.map((item) => item.group))];
    const target = data.moves.find((item) => item.id === selected);
    const activeGroup = target?.group ?? (groups.includes(selected) ? selected : null);
    const filters = element('div', '', 'tools');
    for (const group of [null, ...groups]) {
      const link = button(group ?? '全部動作', () => route('quick', null, group));
      link.setAttribute('aria-pressed', String(group === activeGroup));
      filters.append(link);
    }
    panel.append(filters);
    const jump = element('div', '', 'tools');
    jump.append(button(activeGroup ? '列印這類動作' : '列印動作表', () => window.print()));
    jump.append(button(showOriginal ? '收起動作表原文' : '對照動作表原文', () => {
      showOriginal = !showOriginal;
      render();
    }));
    panel.append(jump);
    for (const group of activeGroup ? [activeGroup] : groups) {
      const heading = element('h3', group);
      heading.id = group;
      panel.append(heading);
      for (const move of data.moves.filter((item) => item.group === group)) {
        const article = element('article');
        article.id = move.id;
        const locator = element('p', `${move.en}｜`, 'meta');
        locator.append(viewLink(`動作表 PDF 第 ${move.page} 頁`, 'moves', move.page), '｜',
          viewLink(`核心書 PDF 第 ${move.corePage} 頁`, 'core', move.corePage));
        article.append(element('h3', move.title), locator, bodyText(move.text));
        if (showOriginal) article.append(element('p', move.sourceBlocks.map((id) => moveOriginal.get(id)).join('\n'), 'original'));
        panel.append(article);
      }
    }
    if (target) requestAnimationFrame(() => document.getElementById(target.id)?.scrollIntoView());
  }

  function renderSource(source, activePage) {
    const active = source.pages.find((page) => page.number === activePage) || source.pages[0];
    const chapterIndex = source.chapters.findLastIndex((chapter) => chapter.page <= active.number);
    const chapterStart = source.chapters[chapterIndex]?.page ?? 1;
    const chapterEnd = (source.chapters[chapterIndex + 1]?.page ?? source.pages.length + 1) - 1;
    if (source.chapters.length) {
      const list = element('select', '', 'chapter-select');
      list.setAttribute('aria-label', '章節');
      const chapterLabel = element('label', '章節');
      for (const chapter of source.chapters) {
        const option = element('option', chapter.title);
        option.value = chapter.page;
        list.append(option);
      }
      list.value = chapterStart;
      list.addEventListener('change', () => route(source.id, list.value));
      chapterLabel.append(list);
      navigation.append(chapterLabel);
    }
    const sectionOptions = source.sections.filter((item) => item.level > 2 && item.page >= chapterStart && item.page <= chapterEnd);
    if (sectionOptions.length) {
      const chapterSections = element('label', '本章小節');
      const options = element('select', '', 'chapter-select');
      options.setAttribute('aria-label', '本章小節');
      options.append(element('option', '跳至小節'));
      for (const section of sectionOptions) {
        const option = element('option', `${section.level === 4 ? '　' : ''}${section.title}`);
        option.value = section.page;
        options.append(option);
      }
      chapterSections.append(options);
      options.addEventListener('change', () => route(source.id, options.value));
      navigation.append(chapterSections);
    }
    const numbers = element('nav', '', 'page-list');
    numbers.setAttribute('aria-label', 'PDF 頁碼');
    for (const page of source.pages.slice(chapterStart - 1, chapterEnd)) {
      const link = button(String(page.number), () => route(source.id, page.number));
      if (page === active) link.setAttribute('aria-current', 'page');
      numbers.append(link);
    }
    navigation.append(numbers);

    const tools = element('div', '', 'tools');
    const previous = button('上一頁', () => route(source.id, active.number - 1));
    const next = button('下一頁', () => route(source.id, active.number + 1));
    previous.disabled = active.number <= 1;
    next.disabled = active.number >= source.pages.length;
    tools.append(previous, next, button(showOriginal ? '收起原文' : '對照原文', () => {
      showOriginal = !showOriginal;
      render();
    }), button('列印本頁', () => window.print()));
    if (source.id !== 'core') tools.append(button('列印整份', () => printFamily(source)));
    panel.append(tools);
    renderPage(panel, source, active);
  }

  function printFamily(source) {
    printing = true;
    panel.replaceChildren();
    const status = source.pages.every((page) => page.reviewed) ? '繁體中文初校稿' : '繁體中文初稿';
    const subtitle = element('h2', `${source.title}｜${status}`);
    panel.append(subtitle);
    for (const page of source.pages) {
      const sheet = element('section', '', 'print-page');
      const chapter = source.chapters.find((item) => item.page === page.number);
      if (chapter) sheet.append(element('h3', `${chapter.title}｜${chapter.en}`));
      renderPage(sheet, source, page, false);
      panel.append(sheet);
    }
    window.print();
  }

  function renderGlossary() {
    panel.append(element('h2', '中英術語表'), element('p', '工作譯名，供對照與審稿。', 'meta'));
    const terms = element('dl');
    for (const term of data.glossary) {
      terms.append(element('dt', `${term.zh}　${term.en}`));
      if (term.note) terms.append(element('dd', term.note));
    }
    panel.append(terms);
  }

  function renderTables(active, selected) {
    const tools = element('div', '', 'tools');
    tools.append(button('列印輔助表', () => window.print()));
    for (const sheet of data.sheets) tools.append(button(sheet.title, () => route('tables', sheet.page)));
    const sheet = data.sheets.find((item) => item.page === active) || data.sheets[0];
    tools.append(button('依原表逐頁對照', () => route('sheets', sheet.page)));
    panel.append(tools);
    panel.append(element('h2', sheet.title), element('p',
      `Rapscallion 遊玩輔助表 PDF 第 ${sheet.page} 頁｜繁體中文初校稿｜原作 © 2024 Magpie Games`, 'meta'));
    const sections = element('div', '', 'tools');
    for (const section of sheet.sections) {
      sections.append(button(section.title, () => route('tables', sheet.page, section.title)));
    }
    panel.append(sections);
    for (const section of sheet.sections) {
      const heading = element('h3', section.title);
      panel.append(heading);
      if (section.title === selected) requestAnimationFrame(() => heading.scrollIntoView());
      if (section.text) panel.append(bodyText(section.text));
      if (section.lines) {
        const notes = element('div', '', 'notes-lines');
        for (let i = 0; i < section.lines; i++) notes.append(element('div'));
        panel.append(notes);
      }
      if (section.rows) {
        const holder = element('div', '', 'table-holder');
        const table = element('table');
        const header = table.createTHead().insertRow();
        for (const column of section.columns) {
          const cell = element('th', column);
          cell.scope = 'col';
          header.append(cell);
        }
        const body = table.createTBody();
        for (const row of section.rows) {
          const next = body.insertRow();
          row.forEach((cell, index) => {
            const entry = element(index === 0 ? 'th' : 'td', cell);
            if (!index) entry.scope = 'row';
            next.append(entry);
          });
        }
        holder.append(table);
        panel.append(holder);
      }
    }
  }

  function renderSources() {
    panel.append(element('h2', '版本與進度'));
    panel.append(element('p', '原作文字及設計 © 2024 Magpie Games。此為非官方繁中工作稿。', 'meta'));
    panel.append(element('p', '初校頁數依各來源的逐頁繁中校訂譯文計算。彩色與省墨版文字相同，可用同一份譯文對照。', 'notice'));
    for (const [index, source] of data.sources.entries()) {
      const report = data.report[index];
      const title = element('h3');
      title.append(viewLink(views.get(source.id), source.id));
      panel.append(title,
        element('p', `${source.original.filename}\n初校 ${report.checked} 頁・機譯待校 ${report.pending} 頁・無文字區塊 ${report.illustrationOnly} 頁。`, 'body-text'));
      if (source.printer) panel.append(element('p', `${source.printer.filename}\n與彩色版共用譯文。`, 'body-text'));
    }
    const official = element('a', 'Magpie Games 官方配件下載');
    official.href = 'https://magpiegames.com/collections/pdfs-all/products/core-book-downloads-rapscallion';
    panel.append(official);
  }

  const searchIndex = [];
  for (const move of data.moves) searchIndex.push({ view: 'quick', id: move.id, title: `${move.title} · ${move.en}`,
    body: `${move.title} ${move.en} ${move.text}`.toLowerCase() });
  for (const sheet of data.sheets) for (const section of sheet.sections) searchIndex.push({ view: 'tables',
    page: sheet.page, id: section.title, title: `${section.title} · ${sheet.title}`,
    body: `${section.title} ${section.text ?? ''} ${section.rows?.flat().join(' ') ?? ''}`.toLowerCase() });
  for (const source of data.sources) for (const page of source.pages) {
    const chapter = (source.sections.length ? source.sections : source.chapters).findLast((item) => item.page <= page.number);
    searchIndex.push({ view: source.id, page: page.number, title: `${views.get(source.id)} · PDF ${page.number}${chapter ? ` · ${chapter.title}` : ''}`,
      body: `${chapter?.title ?? ''} ${chapter?.en ?? ''} ${page.blocks.map(({ zh, en }) => `${zh} ${en}`).join(' ')}`.toLowerCase() });
  }
  for (const term of data.glossary) searchIndex.push({ view: 'glossary', title: `${term.zh} · ${term.en}`,
    body: `${term.zh} ${term.en} ${term.note ?? ''}`.toLowerCase() });

  function renderSearch(query) {
    const tokens = query.toLowerCase().split(/\s+/u);
    const matches = searchIndex.filter(({ body }) => tokens.every((token) => body.includes(token)));
    panel.append(element('h2', '搜尋結果'), element('p', `找到 ${matches.length} 筆${matches.length > 60 ? '，顯示前 60 筆' : ''}。`, 'meta'));
    for (const match of matches.slice(0, 60)) {
      const link = button(match.title, () => route(match.view, match.page, match.id));
      link.classList.add('match');
      panel.append(link);
    }
  }

  function render() {
    if (app.hidden) return;
    printing = false;
    const params = new URLSearchParams(location.hash.slice(1));
    const view = views.has(params.get('view')) ? params.get('view') : 'home';
    const query = search.value.trim();
    tabs.replaceChildren();
    navigation.replaceChildren();
    panel.replaceChildren();
    for (const [key, title] of views) {
      if (['moves', 'sheets'].includes(key)) continue;
      const link = button(title, () => route(key));
      link.setAttribute('aria-pressed', String(!query && key === view));
      tabs.append(link);
    }
    if (query) renderSearch(query);
    else if (view === 'home') renderHome();
    else if (view === 'quick') renderMoves(params.get('id'));
    else if (view === 'tables') renderTables(Number(params.get('page')), params.get('id'));
    else if (view === 'glossary') renderGlossary();
    else if (view === 'sources') renderSources();
    else renderSource(data.sources.find((source) => source.id === view), Number(params.get('page')));
  }

  function renderAndFocus() {
    render();
    const heading = panel.querySelector('h2');
    heading.tabIndex = -1;
    heading.focus();
  }
  search.addEventListener('input', render);
  window.onhashchange = renderAndFocus;
  window.onafterprint = () => { if (printing) render(); };
  renderAndFocus();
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
