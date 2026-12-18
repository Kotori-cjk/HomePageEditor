// Kept compatible with the Space viewer's subjects.js and its version 1 JSON packs.
export const SPACE_STATE_KEY = 'kotori-seika-v1';
export const IMAGE_STORE = 'images';
const MATERIAL_STORE = 'materials';
const CATALOG_KEY = 'catalog';
export const COLORS = { green:'草绿', blue:'天蓝', plum:'淡紫', amber:'暖棕' };

export function openSpaceDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('kotori-seika-images', 2);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(IMAGE_STORE)) db.createObjectStore(IMAGE_STORE);
      db.createObjectStore(MATERIAL_STORE);
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => db.close();
      resolve(db);
    };
    request.onerror = () => reject(request.error);
  });
}

export const LEGACY_SUBJECTS = [
  { id:'math-ode', name:'常微分方程', icon:'〰️', category:'数学', color:'green' },
  { id:'physics-mech', name:'理力', icon:'⚙️', category:'物理', color:'blue' },
  { id:'physics-general', name:'普物', icon:'🧲', category:'物理', color:'blue' },
  { id:'cs-ics', name:'ICS', icon:'🖥️', category:'计算机', color:'green' },
  { id:'cs-dsa', name:'数算', icon:'🧮', category:'计算机', color:'green' },
  { id:'ai-cv', name:'计算机视觉', icon:'👁️', category:'AI', color:'plum' },
  { id:'research', name:'科研', icon:'🔬', category:'AI', color:'plum' }
];
const legacyIds = new Set(LEGACY_SUBJECTS.map(subject => subject.id));
export const isLocalSubject = id => typeof id === 'string' && id.startsWith('subject-');

export function resourceUrl(value) {
  if (typeof value !== 'string' || !value.trim()) return '';
  try {
    const url = new URL(value, import.meta.url);
    return ['http:', 'https:'].includes(url.protocol) ? url.href : '';
  } catch {
    return '';
  }
}

function validateCatalog(subjects) {
  if (!Array.isArray(subjects)) throw new Error('学科备份格式不正确。');
  const ids = new Set();
  function register(id, pattern) {
    if (typeof id !== 'string' || !pattern.test(id) || ids.has(id)) throw new Error('备份包含无效或重复的标识。');
    ids.add(id);
  }
  function checkText(value) {
    if (typeof value !== 'string') throw new Error('备份文本格式不正确。');
  }
  for (const subject of subjects) {
    register(subject.id, legacyIds.has(subject.id) ? /^[a-z-]+$/ : /^subject-[0-9a-f-]{36}$/);
    [subject.name, subject.icon, subject.category, subject.description].forEach(checkText);
    if (subject.url != null && subject.url !== '' && !resourceUrl(subject.url)) throw new Error('学科跳转地址不正确。');
    if (!subject.name.trim() || !Object.hasOwn(COLORS, subject.color) || !Array.isArray(subject.pages)) {
      throw new Error('学科卡片格式不正确。');
    }
    for (const page of subject.pages) {
      register(page.id, /^page-[0-9a-f-]{36}$/);
      [page.title, page.body, page.url].forEach(checkText);
      if (!page.title.trim() || !Array.isArray(page.files)) throw new Error('学科页面格式不正确。');
      for (const file of page.files) {
        register(file.id, /^file-[0-9a-f-]{36}$/);
        checkText(file.name);
      }
    }
  }
}

function validateProjectLinks(links) {
  if (links == null) return;
  if (!Array.isArray(links) || links.some(link =>
    typeof link?.title !== 'string' || !link.title.trim() || !resourceUrl(link.url) || typeof link.localOnly !== 'boolean'
  )) throw new Error('项目跳转链接格式不正确。');
}

function legacyCard(subject) {
  return { ...subject, description:'', archived:false, pages:[] };
}

function fileIds(subjects) {
  return subjects.flatMap(subject => subject.pages.flatMap(page => page.files.map(file => file.id)));
}

export async function openSubjectLibrary(db, hadLegacyState) {
  function read(key) {
    return new Promise((resolve, reject) => {
      const request = db.transaction(MATERIAL_STORE).objectStore(MATERIAL_STORE).get(key);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }
  let catalog = await read(CATALOG_KEY);
  if (!catalog) {
    catalog = { revision:0, subjects:hadLegacyState ? LEGACY_SUBJECTS.map(legacyCard) : [] };
  }
  let { subjects, revision, projectLinks = null } = catalog;

  async function write(next, files = new Map(), replace = false, nextProjectLinks = projectLinks) {
    const previousRevision = revision;
    const nextRevision = revision + 1;
    await new Promise((resolve, reject) => {
      const transaction = db.transaction(MATERIAL_STORE, 'readwrite');
      const store = transaction.objectStore(MATERIAL_STORE);
      let stale = false;
      const request = store.get(CATALOG_KEY);
      request.onsuccess = () => {
        if ((request.result?.revision || 0) !== previousRevision) {
          stale = true;
          transaction.abort();
          return;
        }
        for (const [id, blob] of files) store.put(blob, id);
        if (replace) {
          const kept = new Set(fileIds(next));
          for (const id of fileIds(subjects)) {
            if (!kept.has(id)) store.delete(id);
          }
        }
        store.put({ revision:nextRevision, subjects:next, projectLinks:nextProjectLinks }, CATALOG_KEY);
      };
      transaction.oncomplete = resolve;
      transaction.onabort = () => reject(stale ? new DOMException('学科目录已在另一处更新，请刷新后再编辑。', 'InvalidStateError') : transaction.error);
    });
    subjects = next;
    revision = nextRevision;
    projectLinks = nextProjectLinks;
  }

  if (!revision) {
    try { await write(subjects); }
    catch (error) {
      if (error.name !== 'InvalidStateError') throw error;
      ({ subjects, revision, projectLinks = null } = await read(CATALOG_KEY));
    }
  }

  return {
    get subjects() { return subjects; },
    get projectLinks() { return projectLinks; },
    write(next, files) { return write(next, files, true); },
    writeProjectLinks(links) {
      validateProjectLinks(links);
      return write(subjects, undefined, false, links);
    },
    readFile: read,
    async restoreLegacy(ids) {
      const present = new Set(subjects.map(subject => subject.id));
      const missing = LEGACY_SUBJECTS.filter(subject => ids.has(subject.id) && !present.has(subject.id));
      if (missing.length) await write([...subjects, ...missing.map(legacyCard)]);
    },
    async exportBackup() {
      const catalog = subjects;
      const links = projectLinks;
      // Read all blobs before another edit can remove an attachment from the catalog.
      const ids = fileIds(catalog);
      const blobs = await Promise.all(ids.map(read));
      const files = {};
      for (const [index, id] of ids.entries()) {
        if (!(blobs[index] instanceof Blob)) throw new Error('备份缺少附件。');
        files[id] = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = () => reject(reader.error);
          reader.readAsDataURL(blobs[index]);
        });
      }
      return { version:1, subjects:catalog, files, projectLinks:links ?? undefined };
    },
    async importBackup(backup) {
      if (backup?.version !== 1) throw new Error('学科备份版本不受支持。');
      validateCatalog(backup.subjects);
      validateProjectLinks(backup.projectLinks);
      const files = new Map();
      for (const id of fileIds(backup.subjects)) {
        const data = backup.files?.[id];
        if (typeof data !== 'string' || !/^data:[^,]*;base64,/i.test(data)) throw new Error('备份缺少有效附件。');
        const response = await fetch(data);
        files.set(id, await response.blob());
      }
      await write(backup.subjects, files, true, backup.projectLinks ?? null);
    }
  };
}

export function escapeText(value) {
  return String(value).replace(/[&<>"']/g, char => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[char]);
}

export function move(list, id, direction) {
  const from = list.findIndex(item => item.id === id);
  const to = from + direction;
  if (from < 0 || to < 0 || to >= list.length) return;
  [list[from], list[to]] = [list[to], list[from]];
}

export function orderButtons(item, index, length, scope) {
  return `<button type="button" class="btn btn-secondary btn-sm" data-action="${scope}-up" data-id="${item.id}" aria-label="上移 ${escapeText(item.name || item.title)}" ${index === 0 ? 'disabled' : ''}>↑</button>
    <button type="button" class="btn btn-secondary btn-sm" data-action="${scope}-down" data-id="${item.id}" aria-label="下移 ${escapeText(item.name || item.title)}" ${index === length - 1 ? 'disabled' : ''}>↓</button>`;
}

export function pageAction(action, text, id = '') {
  return `<button class="btn btn-secondary btn-sm" type="button" data-action="${action}" data-id="${id}">${text}</button>`;
}

export function setupSubjectPages(library, renderBody, onError, editable = false) {
  const region = document.getElementById('subject-pages');
  const selection = new Map();
  let subject;

  function render(next) {
    subject = next;
    region.hidden = !subject;
    if (!subject) return;
    const page = subject.pages.find(item => item.id === selection.get(subject.id)) || subject.pages[0];
    const links = subject.pages.map((item, index) => `<li>
      <button type="button" class="subject-page-link" data-action="read-page" data-id="${item.id}" aria-pressed="${item.id === page?.id}">${escapeText(item.title)}</button>
      ${editable ? `<div class="subject-actions">${orderButtons(item, index, subject.pages.length, 'page')}</div>` : ''}
    </li>`).join('');
    // The study site resolves its own site-relative paths when reading the pack.
    const url = /^https?:\/\//i.test(page?.url || '') ? resourceUrl(page.url) : '';
    region.innerHTML = `<header><h3>学科页面</h3>${editable ? pageAction('edit-page', '新增页面') : ''}</header>
      ${page ? `<div class="subject-page-layout"><ul class="subject-page-nav" aria-label="页面目录">${links}</ul>
      <article class="subject-page-reader"><header><h4>${escapeText(page.title)}</h4>${editable ? pageAction('edit-page', '编辑页面', page.id) : ''}</header>
      <div class="note-body"></div>
      ${url ? `<a class="btn btn-secondary btn-sm subject-resource-link" href="${escapeText(url)}" target="_blank" rel="noreferrer">打开资料链接 ↗</a>` : ''}
      ${page.url && !url ? `<p class="subject-hint">站内链接 ${escapeText(page.url)}</p>` : ''}
      ${page.files.length ? `<ul class="subject-file-list">${page.files.map(file => `<li>${pageAction('download', escapeText(file.name), file.id)}</li>`).join('')}</ul>` : ''}
      </article></div>` : '<p class="subject-hint">还没有学科页面。</p>'}`;
    if (page) {
      const body = region.querySelector('.subject-page-reader .note-body');
      renderBody(body, page.body);
      addChapterIndex(body);
    }
  }

  region.addEventListener('click', async event => {
    const button = event.target.closest('[data-action]');
    if (!button || !subject) return;
    const { action, id } = button.dataset;
    if (action === 'read-page') {
      selection.set(subject.id, id);
      render(subject);
      region.querySelector('[aria-pressed="true"]')?.focus();
    }
    if (action !== 'download') return;
    try {
      const file = subject.pages.flatMap(page => page.files).find(item => item.id === id);
      const blob = await library.readFile(id);
      if (!file || !blob) throw new Error('找不到附件。');
      downloadBlob(blob, file.name);
    } catch {
      onError('附件读取失败，请刷新后重试。');
    }
  });

  return { render, select: (subjectId, pageId) => selection.set(subjectId, pageId) };
}

export function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function readSubjectPack(file) {
  const payload = JSON.parse(await file.text());
  return payload?.subjectLibrary ?? payload;
}


function scrollToReadingTarget(target) {
  target.scrollIntoView({ block:'start', behavior:'instant' });
}

// Keep navigation outside the Markdown and the saved note data.
export function addChapterIndex(content, catalog = null) {
  const owner = content.closest('#view-notes, #subject-pages');
  owner.readingEvents?.abort();
  const events = new AbortController();
  owner.readingEvents = events;
  const { signal } = events;
  const selector = 'h1,h2,h3,h4,h5,h6';
  if (!catalog && !content.querySelector(selector)) return;

  const layout = document.createElement('div');
  layout.className = 'reading-layout';
  content.before(layout);
  layout.innerHTML = `<aside class="reading-rail" aria-label="阅读目录">
    <button type="button" class="rail-tab" aria-label="打开目录">
      <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M3 5h2m2 0h10M3 10h2m2 0h10M3 15h2m2 0h10"/></svg>目录
    </button>
    <div class="rail-panel">
      <div class="rail-head">
        <button type="button" class="rail-notes">笔记</button>
        <button type="button" class="rail-outline">章节</button>
        <button type="button" class="rail-close" aria-label="收起目录" title="收起目录">
          <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><rect x="2" y="3" width="16" height="14" rx="2"/><path d="M12 3v14M6 7l3 3-3 3"/></svg>
        </button>
      </div>
      <div class="chapter-index">
        <div class="chapter-tools"><strong></strong><button type="button" class="chapter-mode"></button></div>
        <nav aria-label="章节目录"></nav>
      </div>
    </div>
  </aside>`;
  layout.append(content);
  const rail = layout.firstElementChild;
  const tab = rail.querySelector('.rail-tab');
  const panel = rail.querySelector('.rail-panel');
  const notes = rail.querySelector('.rail-notes');
  const outline = rail.querySelector('.rail-outline');
  const index = rail.querySelector('.chapter-index');
  const mode = index.querySelector('.chapter-mode');
  const nav = index.querySelector('nav');
  if (catalog) panel.append(catalog);
  else {
    notes.hidden = true;
    outline.textContent = '章节目录';
  }
  const viewport = layout.closest('.folio-viewport') || window;
  const narrow = () => rail.offsetWidth === 0;
  let compact = false;
  let currentBody;
  let headings = [];
  let active;
  let frame;
  function setOpen(open) {
    layout.classList.toggle('rail-closed', !open);
    tab.setAttribute('aria-expanded', String(open));
    if (open) schedule();
  }
  function showOutline(show) {
    if (catalog) catalog.hidden = show;
    index.hidden = !show;
    notes.setAttribute('aria-pressed', String(!show));
    outline.setAttribute('aria-pressed', String(show));
    if (show) schedule();
  }
  function togglePanel(open) {
    // Keep the paragraph under the reader's eye when the column reflows.
    const bounds = content.getBoundingClientRect();
    const y = rail.getBoundingClientRect().top + 80;
    const anchor = document.elementFromPoint(bounds.left + bounds.width / 2, y);
    const track = !narrow() && content.contains(anchor);
    const before = track ? anchor.getBoundingClientRect().top : 0;
    setOpen(open);
    if (track) {
      viewport.scrollBy({ top:anchor.getBoundingClientRect().top - before, behavior:'instant' });
    }
  }
  function close() {
    togglePanel(false);
    tab.focus({ preventScroll:true });
  }
  tab.onclick = () => {
    togglePanel(true);
    if (narrow()) {
      const header = document.getElementById('header')?.getBoundingClientRect().bottom || 0;
      const top = panel.getBoundingClientRect().top;
      if (top < header || panel.getBoundingClientRect().bottom > innerHeight) {
        window.scrollBy({ top:top - header - 12, behavior:'instant' });
      }
    }
    (index.hidden ? notes : outline).focus({ preventScroll:true });
  };
  rail.querySelector('.rail-close').onclick = close;
  notes.onclick = () => showOutline(false);
  outline.onclick = () => showOutline(true);
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !document.querySelector('dialog[open]') && panel.getClientRects().length) close();
  }, { signal });
  document.addEventListener('pointerdown', event => {
    if (!rail.contains(event.target) && narrow()) setOpen(false);
  }, { signal });
  mode.onclick = () => {
    compact = !compact;
    nav.classList.toggle('chapters-only', compact);
    mode.textContent = compact ? '展开小节' : '只看章';
    mode.setAttribute('aria-pressed', String(compact));
    active = null;
    schedule();
  };
  mode.textContent = '只看章';

  function build(body) {
    currentBody = body;
    active = null;
    nav.replaceChildren();
    headings = body ? [...body.querySelectorAll(selector)].filter(node =>
      !node.closest('blockquote,pre') && node.textContent.trim()) : [];
    const levels = headings.map(node => Number(node.tagName[1]));
    let chapter = Math.min(...levels);
    const title = levels[0] === chapter && levels.lastIndexOf(chapter) === 0 && levels.length > 1;
    if (title) chapter = Math.min(...levels.slice(1));
    mode.hidden = !levels.some(level => level > chapter);
    index.querySelector('strong').textContent = body?.closest('.note-card')?.querySelector('.note-title-heading')?.textContent ||
      (body?.id === 'note-preview' ? '写作预览' : '本页大纲');
    if (!headings.length) nav.textContent = '正文中有 Markdown 标题时，这里会显示章节。';
    headings.forEach((heading, i) => {
      const link = document.createElement('button');
      link.type = 'button';
      link.textContent = heading.textContent.trim();
      if (levels[i] > chapter) link.className = 'chapter-section';
      if (levels[i] > chapter + 1) link.classList.add('chapter-deep');
      heading.classList.add('chapter-target');
      heading.tabIndex = -1;
      link.onclick = () => {
        if (narrow()) setOpen(false);
        heading.focus({ preventScroll:true });
        scrollToReadingTarget(heading);
        mark(i);
      };
      nav.append(link);
    });
  }
  function mark(i) {
    while (compact && i > 0 && nav.children[i]?.classList.contains('chapter-section')) i--;
    const link = nav.children[i];
    if (!link || active === link) return;
    nav.querySelector('[aria-current]')?.removeAttribute('aria-current');
    active = link;
    link.setAttribute('aria-current', 'location');
    const rect = link.getBoundingClientRect();
    const bounds = nav.getBoundingClientRect();
    if (rect.top < bounds.top || rect.bottom > bounds.bottom) nav.scrollTop += rect.top - bounds.top - bounds.height / 3;
  }
  function sync() {
    frame = null;
    if (signal.aborted || !index.getClientRects().length) return;
    const line = rail.getBoundingClientRect().top + 42;
    const bodies = catalog ? content.querySelectorAll('.note-preview, .note-card:not(.collapsed) .note-body') : [content];
    let body = null;
    for (const item of bodies) {
      if (item.getClientRects().length && item.getBoundingClientRect().bottom > line) {
        body = item;
        break;
      }
    }
    if (!body && currentBody?.getClientRects().length) body = currentBody;
    if (body !== currentBody || (headings.length && !headings[0].isConnected)) build(body);
    let i = 0;
    while (i + 1 < headings.length && headings[i + 1].getBoundingClientRect().top <= line) i++;
    mark(i);
  }
  function schedule() {
    if (!frame) frame = requestAnimationFrame(sync);
  }
  viewport.addEventListener('scroll', schedule, { passive:true, signal });
  let small = narrow();
  const resize = new ResizeObserver(() => {
    if (!content.getClientRects().length) return;
    if (small !== narrow()) {
      small = narrow();
      setOpen(!small);
    }
    schedule();
  });
  resize.observe(content);
  signal.addEventListener('abort', () => resize.disconnect());
  setOpen(!small);
  showOutline(!catalog);
  return {
    read() {
      if (narrow()) setOpen(false);
      showOutline(true);
      currentBody = undefined;
    },
    dismiss() { if (narrow()) setOpen(false); }
  };
}
