import {
  COLORS, SPACE_STATE_KEY, downloadBlob, escapeText, move, openSpaceDatabase, openSubjectLibrary,
  orderButtons, pageAction as button, readSubjectPack, resourceUrl, setupSubjectPages
} from './subject-library.js';

const DEFAULT_PROJECT_LINKS = [
  { title:'算法', url:'algorithm/', localOnly:true },
  { title:'课程背诵', url:'https://kotori-cjk.github.io/recite/', localOnly:false },
  { title:'CS Learning', url:'cs-learning/', localOnly:true }
];

function setupSubjectEditor(library, onChange, showStatus) {
  const dialog = document.getElementById('subject-editor');
  const heading = document.getElementById('subject-editor-title');
  const body = document.getElementById('subject-editor-body');
  const status = document.getElementById('subject-editor-status');
  const markdown = window.markdownit({ html:false, breaks:true }).disable('image');
  const pages = setupSubjectPages(library, (target, text) => { target.innerHTML = markdown.render(text); }, showStatus, true);
  let subjectId = '';
  let pageId = '';
  let busy = false;
  let stagedFiles = new Map();
  let removedFiles = new Set();

  function show(title, html) {
    heading.textContent = title;
    body.innerHTML = html;
    status.hidden = true;
    if (!dialog.open) dialog.showModal();
    body.querySelector('input:not([type=file]), button')?.focus();
  }

  function showList() {
    const cards = library.subjects.map((subject, index, all) => `<li>
      <span><strong>${escapeText(subject.icon)} ${escapeText(subject.name)}</strong>
      <small>${escapeText([subject.category, subject.archived ? '已归档' : ''].filter(Boolean).join(' · '))}</small></span>
      <div class="subject-actions">${orderButtons(subject, index, all.length, 'subject')}
      ${button('edit-subject', '编辑', subject.id)}
      ${button('archive-subject', subject.archived ? '恢复' : '归档', subject.id)}</div></li>`).join('');
    show('管理学科', `<p class="subject-hint">学科和页面保存在当前浏览器。用上下箭头调整顺序，归档后仍可恢复原有资料。</p>
      ${cards ? `<ul class="subject-editor-list">${cards}</ul>` : ''}${button('edit-subject', '新增学科')}`);
  }

  function editSubject(id) {
    subjectId = id;
    const subject = library.subjects.find(item => item.id === id);
    show(subject ? '编辑学科' : '新增学科', `<form data-editor="subject" class="subject-editor-form">
      <label>学科名称<input name="name" maxlength="48" required value="${escapeText(subject?.name || '')}"></label>
      <div class="subject-editor-fields">
        <label>图标<input name="icon" maxlength="12" value="${escapeText(subject?.icon || '')}" placeholder="📚"></label>
        <label>分类<input name="category" maxlength="30" value="${escapeText(subject?.category || '')}"></label>
        <label>颜色<select name="color">${Object.entries(COLORS).map(([key, label]) => `<option value="${key}" ${subject?.color === key ? 'selected' : ''}>${label}</option>`).join('')}</select></label>
      </div>
      <label>简介<textarea name="description" rows="2" maxlength="240">${escapeText(subject?.description || '')}</textarea></label>
      <label>卡片跳转地址<input name="url" placeholder="留空时打开学科页面" value="${escapeText(subject?.url || '')}"></label>
      <div class="subject-actions"><button class="btn btn-primary" type="submit">保存学科</button>${button('subject-list', '返回学科列表')}</div>
    </form>`);
  }

  function projectLinkFields(link = {}) {
    return `<fieldset class="project-link-fields" data-project-link>
      <label>显示名称<input name="title" maxlength="48" required value="${escapeText(link.title || '')}"></label>
      <label>跳转地址<input name="url" required value="${escapeText(link.url || '')}"></label>
      <label class="project-local-only"><input name="localOnly" type="checkbox" ${link.localOnly ? 'checked' : ''}> 仅在本机预览显示</label>
      <button data-remove-project class="btn btn-secondary btn-sm" type="button">移除</button>
    </fieldset>`;
  }

  function showProjectLinks() {
    const links = library.projectLinks ?? DEFAULT_PROJECT_LINKS;
    show('项目跳转链接', `<form data-editor="projects" class="subject-editor-form">
      <div class="subject-editor-form" data-project-links>${links.map(projectLinkFields).join('')}</div>
      <div class="subject-actions">
        <button class="btn btn-primary" type="submit">保存链接</button>
        <button class="btn btn-secondary" data-add-project type="button">新增项目链接</button>
      </div>
    </form>`);
    const fields = body.querySelector('[data-project-links]');
    fields.addEventListener('click', event => {
      event.target.closest('[data-remove-project]')?.closest('[data-project-link]').remove();
    });
    body.querySelector('[data-add-project]').addEventListener('click', () => {
      fields.insertAdjacentHTML('beforeend', projectLinkFields());
      fields.lastElementChild.querySelector('input').focus();
    });
  }

  function editPage(id) {
    pageId = id;
    stagedFiles = new Map();
    removedFiles = new Set();
    const subject = library.subjects.find(item => item.id === subjectId);
    const page = subject?.pages.find(item => item.id === id);
    if (!subject) return;
    show(page ? '编辑页面' : '新增页面', `<form data-editor="page" class="subject-editor-form">
      <label>页面标题<input name="title" maxlength="90" required value="${escapeText(page?.title || '')}"></label>
      <label>正文（Markdown）<textarea name="markdown" rows="9">${escapeText(page?.body || '')}</textarea></label>
      <label class="subject-import-label">从文件插入正文<input type="file" name="markdownFile" accept=".md,.markdown,.txt,.text"></label>
      <label>资料链接<input name="url" placeholder="https://… 或站内相对路径" value="${escapeText(page?.url || '')}"></label>
      <label class="subject-import-label">附加本地文件<input type="file" name="attachments" multiple></label>
      <ul class="subject-editor-list" id="subject-file-list"></ul>
      <div class="subject-actions"><button class="btn btn-primary" type="submit">保存页面</button>
      ${button('close', '取消')}${page ? button('delete-page', '删除页面', page.id) : ''}</div>
    </form>`);
    renderFiles();
  }

  function renderFiles() {
    const current = library.subjects.find(item => item.id === subjectId)?.pages.find(item => item.id === pageId);
    const pending = Array.from(stagedFiles, ([id, file]) => ({ id, name:file.name }));
    const files = [...(current?.files || []).filter(file => !removedFiles.has(file.id)), ...pending];
    body.querySelector('#subject-file-list').innerHTML = files.map(file => `<li><span>${escapeText(file.name)}</span>${button('remove-file', '移除', file.id)}</li>`).join('');
  }

  function render(subject) {
    subjectId = subject?.id || '';
    pages.render(subject);
  }

  async function change(operation) {
    if (busy) return;
    busy = true;
    try { await operation(); }
    catch (error) {
      console.warn('Subject edit failed', error);
      const message = error?.name === 'InvalidStateError' ? error.message : '操作失败，请检查文件格式和浏览器存储空间后重试。';
      if (dialog.open) {
        status.textContent = message;
        status.hidden = false;
      } else showStatus(message);
    } finally {
      busy = false;
    }
  }

  async function handleAction(action, id) {
    if (action === 'subject-list') { showList(); return; }
    if (action === 'edit-subject') { editSubject(id); return; }
    if (action === 'edit-page') { editPage(id); return; }
    if (action === 'close') { dialog.close(); return; }
    if (action === 'remove-file') {
      if (!stagedFiles.delete(id)) removedFiles.add(id);
      renderFiles();
      return;
    }
    const next = structuredClone(library.subjects);
    const subject = next.find(item => item.id === subjectId);
    if (action === 'archive-subject') {
      const card = next.find(item => item.id === id);
      card.archived = !card.archived;
    } else if (action.startsWith('subject-')) {
      move(next, id, action.endsWith('-up') ? -1 : 1);
    } else if (action === 'delete-page') {
      if (!confirm('删除这个页面及其附件？')) return;
      subject.pages = subject.pages.filter(item => item.id !== id);
    } else if (action.startsWith('page-')) {
      move(subject.pages, id, action.endsWith('-up') ? -1 : 1);
    } else return;
    await library.write(next);
    onChange();
    if (action === 'delete-page') dialog.close();
    if (action.startsWith('subject-') || action === 'archive-subject') showList();
  }

  document.addEventListener('click', event => {
    const manage = event.target.closest('[data-subject-manager]');
    if (manage) {
      if (manage.dataset.subjectManager) editSubject(manage.dataset.subjectManager);
      else showList();
      return;
    }
    const action = event.target.closest('#subject-editor [data-action], #subject-pages [data-action]');
    if (action && !['read-page', 'download'].includes(action.dataset.action)) {
      void change(() => handleAction(action.dataset.action, action.dataset.id));
    }
  });
  document.getElementById('studio-project-links').addEventListener('click', showProjectLinks);

  body.addEventListener('change', event => {
    const input = event.target;
    if (!input.files?.length) return;
    if (input.name === 'attachments') {
      for (const file of input.files) stagedFiles.set('file-' + crypto.randomUUID(), file);
      input.value = '';
      renderFiles();
    } else if (input.name === 'markdownFile') {
      const file = input.files[0];
      const form = input.form;
      input.value = '';
      void change(async () => {
        const text = await file.text();
        const textarea = form.elements.markdown;
        textarea.value = textarea.value ? textarea.value + '\n\n' + text : text;
        if (!form.elements.title.value) form.elements.title.value = file.name.replace(/\.[^.]+$/, '').slice(0, 90);
      });
    }
  });

  body.addEventListener('submit', event => {
    event.preventDefault();
    const form = event.target;
    const data = new FormData(form);
    const value = name => data.get(name).trim();
    const validUrl = input => {
      if (!input.value.trim() || resourceUrl(input.value)) return true;
      status.textContent = '请填写 HTTP、HTTPS 或站内链接。';
      status.hidden = false;
      input.focus();
      return false;
    };
    void change(async () => {
      if (form.dataset.editor === 'projects') {
        const links = [];
        for (const fields of form.querySelectorAll('[data-project-link]')) {
          const title = fields.querySelector('[name=title]');
          const url = fields.querySelector('[name=url]');
          if (!title.value.trim()) { title.focus(); return; }
          if (!url.value.trim()) { url.focus(); return; }
          if (!validUrl(url)) return;
          links.push({ title:title.value.trim(), url:url.value.trim(), localOnly:fields.querySelector('[name=localOnly]').checked });
        }
        await library.writeProjectLinks(links);
        dialog.close();
        showStatus('已保存项目跳转链接');
        return;
      }
      const next = structuredClone(library.subjects);
      let subject = next.find(item => item.id === subjectId);
      if (form.dataset.editor === 'subject') {
        const name = value('name');
        if (!name) { form.elements.name.focus(); return; }
        if (!validUrl(form.elements.url)) return;
        const isNew = !subject;
        if (!subject) {
          subject = { id:'subject-' + crypto.randomUUID(), archived:false, pages:[] };
          next.push(subject);
        }
        Object.assign(subject, { name, icon:value('icon') || '📚', category:value('category'),
          description:value('description'), color:value('color'), url:value('url') });
        await library.write(next);
        onChange(isNew ? subject.id : undefined);
        dialog.close();
        return;
      }
      const title = value('title');
      const url = value('url');
      if (!title) { form.elements.title.focus(); return; }
      if (!validUrl(form.elements.url)) return;
      let page = subject.pages.find(item => item.id === pageId);
      if (!page) {
        page = { id:'page-' + crypto.randomUUID(), files:[] };
        subject.pages.push(page);
      }
      const files = page.files.filter(file => !removedFiles.has(file.id));
      for (const [id, file] of stagedFiles) files.push({ id, name:file.name });
      Object.assign(page, { title, body:data.get('markdown'), url, files });
      await library.write(next, stagedFiles);
      pages.select(subjectId, page.id);
      onChange();
      dialog.close();
    });
  });

  return { render };
}

const list = document.getElementById('studio-subjects');
const card = document.getElementById('studio-selection');
const status = document.getElementById('studio-status');
const importButton = document.getElementById('studio-import');
const upload = document.getElementById('studio-import-file');
const exportButton = document.getElementById('studio-export');
let currentId = '';

function showStatus(message) {
  status.textContent = message;
}

try {
  const db = await openSpaceDatabase();
  const library = await openSubjectLibrary(db, Boolean(localStorage.getItem(SPACE_STATE_KEY)));
  const editor = setupSubjectEditor(library, render, showStatus);
  render();
  importButton.addEventListener('click', () => upload.click());

  list.addEventListener('click', event => {
    const button = event.target.closest('[data-studio-select]');
    if (button) render(button.dataset.studioSelect);
  });
  upload.addEventListener('change', async () => {
    const file = upload.files[0];
    upload.value = '';
    if (!file || ((library.subjects.length || library.projectLinks !== null) &&
        !confirm('导入会替换当前目录、页面、附件和项目链接。是否继续？'))) return;
    try {
      await library.importBackup(await readSubjectPack(file));
      render();
      showStatus('资料包已导入');
    } catch (error) {
      showStatus(error?.name === 'InvalidStateError' ? error.message : '导入失败，请检查资料包和本机存储空间。');
    }
  });
  exportButton.addEventListener('click', async () => {
    exportButton.disabled = true;
    try {
      const backup = await library.exportBackup();
      downloadBlob(new Blob([JSON.stringify(backup, null, 2)], { type:'application/json' }), 'kotori-seika-subjects.json');
      showStatus('已导出学科资料包');
    } catch {
      showStatus('导出失败，请检查本机资料和附件。');
    } finally {
      exportButton.disabled = false;
    }
  });

  function render(selected = currentId) {
    const subject = library.subjects.find(item => item.id === selected) ||
      library.subjects.find(item => !item.archived) || library.subjects[0];
    currentId = subject?.id || '';
    list.innerHTML = library.subjects.map(item => `<button type="button" class="btn btn-secondary" data-studio-select="${item.id}"
      aria-pressed="${item.id === currentId}">${escapeText(item.icon)} ${escapeText(item.name)}${item.archived ? '（已归档）' : ''}</button>`).join('');
    card.innerHTML = subject ? `<header><h2>${escapeText(subject.name)}</h2>
      <button type="button" class="btn btn-secondary btn-sm" data-subject-manager="${subject.id}">编辑学科</button></header>
      ${subject.description ? `<p class="subject-hint">${escapeText(subject.description)}</p>` : ''}` :
      '<p>打开「管理学科」可新增学科，也可以导入已有资料包。</p>';
    editor.render(subject);
  }
} catch (error) {
  console.warn('Subject editor unavailable', error);
  showStatus('编辑器无法打开本机存储，请检查浏览器设置。');
}
