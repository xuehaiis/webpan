const state = {
  categories: [],
  resources: [],
  currentCategory: 'all',
  query: '',
};

const navButtons = document.querySelectorAll('.nav-btn');
const homeView = document.getElementById('home-view');
const adminView = document.getElementById('admin-view');
const categoryTabs = document.getElementById('category-tabs');
const categorySelect = document.getElementById('category-select');
const resourceList = document.getElementById('resource-list');
const resourceCount = document.getElementById('resource-count');
const searchInput = document.getElementById('search-input');
const quickForm = document.getElementById('quick-form');
const rawText = document.getElementById('raw-text');
const autoPreview = document.getElementById('auto-preview');
const titleInput = document.getElementById('title-input');
const descriptionInput = document.getElementById('description-input');
const tagsInput = document.getElementById('tags-input');
const formMessage = document.getElementById('form-message');
const cardTemplate = document.getElementById('resource-card-template');
const wechatModal = document.getElementById('wechat-modal');
const modalClose = document.getElementById('modal-close');
const scanConfirm = document.getElementById('scan-confirm');
const copyCode = document.getElementById('copy-code');
const codeResult = document.getElementById('code-result');
const unlockModal = document.getElementById('unlock-modal');
const unlockClose = document.getElementById('unlock-close');
const unlockWechat = document.getElementById('unlock-wechat');
const unlockAd = document.getElementById('unlock-ad');
let pendingCodeRequest = null;
let pendingLinkRequest = null;
let currentCode = '';
let lastAutoTitle = '';
let lastAutoDescription = '';
let lastAutoTags = '';

async function fetchJson(url, options) {
  const response = await fetch(url, options);
  if (!response.ok) {
    throw new Error(`Request failed: ${response.status}`);
  }
  return response.json();
}

async function init() {
  const [categories, resources] = await Promise.all([
    fetchJson('/api/categories'),
    fetchJson('/api/resources'),
  ]);
  state.categories = categories;
  state.resources = resources;
  renderCategories();
  renderResources();
}

function categoryName(id) {
  const category = state.categories.find((item) => item.id === id);
  return category ? category.name : '其他';
}

function renderCategories() {
  categoryTabs.innerHTML = '';
  categorySelect.innerHTML = '<option value="auto">自动分类</option>';

  state.categories.forEach((category) => {
    const tab = document.createElement('button');
    tab.type = 'button';
    tab.className = `tab ${state.currentCategory === category.id ? 'active' : ''}`;
    tab.textContent = category.name;
    tab.addEventListener('click', () => {
      state.currentCategory = category.id;
      renderCategories();
      renderResources();
    });
    categoryTabs.appendChild(tab);

    if (category.id !== 'all') {
      const option = document.createElement('option');
      option.value = category.id;
      option.textContent = category.name;
      categorySelect.appendChild(option);
    }
  });
}

function filteredResources() {
  const query = state.query.trim().toLowerCase();
  return state.resources.filter((item) => {
    const categoryMatched = state.currentCategory === 'all' || item.category === state.currentCategory;
    const searchText = `${item.title} ${item.description} ${item.tags}`.toLowerCase();
    const queryMatched = !query || searchText.includes(query);
    return categoryMatched && queryMatched;
  });
}

function renderResources() {
  const items = filteredResources();
  resourceList.innerHTML = '';
  resourceCount.textContent = String(state.resources.length);

  if (!items.length) {
    resourceList.innerHTML = '<div class="empty">还没有匹配的资源，换个关键词试试。</div>';
    return;
  }

  items.forEach((item) => {
    const card = cardTemplate.content.firstElementChild.cloneNode(true);
    card.querySelector('.category-pill').textContent = categoryName(item.category);
    card.querySelector('.views').textContent = `${Number(item.views || 0)} 次访问`;
    card.querySelector('h2').textContent = item.title;
    card.querySelector('.description').textContent = item.description;
    renderTags(card.querySelector('.tags'), item.tags);
    renderDiskActions(card.querySelector('.disk-actions'), item);
    resourceList.appendChild(card);
  });
}

function renderTags(container, tagsText) {
  container.innerHTML = '';
  String(tagsText || '')
    .split(/[,，\s]+/)
    .filter(Boolean)
    .slice(0, 5)
    .forEach((tag) => {
      const span = document.createElement('span');
      span.textContent = tag;
      container.appendChild(span);
    });
}

function renderDiskActions(container, item) {
  container.innerHTML = '';
  if (item.has_baidu) {
    container.appendChild(createDiskButton('百度网盘', item.has_baidu_code, item.id, 'baidu'));
  }
  if (item.has_quark) {
    container.appendChild(createDiskButton('夸克网盘', item.has_quark_code, item.id, 'quark'));
  }
}

function createDiskButton(label, hasCode, id, disk) {
  const group = document.createElement('div');
  group.className = 'disk-group';

  const extract = document.createElement('button');
  extract.type = 'button';
  extract.className = 'primary-action';
  extract.textContent = `提取${label}链接`;
  extract.addEventListener('click', () => requestResourceLink(id, disk));
  group.appendChild(extract);

  if (hasCode) {
    const reveal = document.createElement('button');
    reveal.type = 'button';
    reveal.textContent = '微信扫码看码';
    reveal.addEventListener('click', () => {
      openWechatModal(id, disk);
    });
    group.appendChild(reveal);
  }

  return group;
}

function parseShareText(text) {
  const source = text.trim();
  const baiduMatch = source.match(/https?:\/\/pan\.baidu\.com\/[^\s，。；,;]+/i);
  const quarkMatch = source.match(/https?:\/\/(?:pan\.quark\.cn|drive\.uc\.cn)\/[^\s，。；,;]+/i);
  const codeMatch = source.match(/(?:提取码|提取碼|密码|密碼|code)[:：\s]*([A-Za-z0-9]{4,8})/i);
  const titleMatch = source.match(/[「《](.*?)[」》]/);
  const title = titleMatch ? titleMatch[1].trim() : guessTitle(source);
  const category = guessCategory(`${title} ${source}`);
  const description = summarizeShareText(source, title);
  const tags = guessTags(`${title} ${source}`, category);

  return {
    title,
    category,
    description,
    tags,
    baiduUrl: baiduMatch ? baiduMatch[0] : '',
    quarkUrl: quarkMatch ? quarkMatch[0] : '',
    code: codeMatch ? codeMatch[1] : '',
  };
}

function guessTitle(text) {
  const clean = text
    .replace(/https?:\/\/\S+/gi, '')
    .replace(/(?:提取码|提取碼|密码|密碼|code)[:：\s]*[A-Za-z0-9]{4,8}/gi, '')
    .replace(/我用.*?网盘分享了/u, '')
    .replace(/链接[:：]?/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return clean.slice(0, 28);
}

function summarizeShareText(text, title) {
  const clean = text
    .replace(title, '')
    .replace(/https?:\/\/\S+/gi, '')
    .replace(/(?:提取码|提取碼|密码|密碼|code)[:：\s]*[A-Za-z0-9]{4,8}/gi, '')
    .replace(/我用.*?网盘分享了[「《]?[」》]?/u, '')
    .replace(/链接[:：]?/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return clean ? clean.slice(0, 80) : '免费分享的网盘资源，点击按钮即可前往保存。';
}

function guessCategory(text) {
  const rules = [
    ['course', ['教程', '课程', '学习', '训练营', '网课']],
    ['software', ['软件', '工具', '安装包', '插件', '激活']],
    ['book', ['电子书', '书籍', 'PDF', 'epub', '读书']],
    ['design', ['素材', '模板', '设计', 'PPT', '海报']],
    ['media', ['电影', '影视', '音乐', '纪录片', '视频']],
  ];
  const matched = rules.find(([, words]) => words.some((word) => text.toLowerCase().includes(word.toLowerCase())));
  return matched ? matched[0] : 'other';
}

function guessTags(text, category) {
  const tags = [];
  const keywordMap = {
    course: ['教程', '课程', '学习'],
    software: ['软件', '工具'],
    book: ['电子书', 'PDF'],
    design: ['素材', '模板', '设计'],
    media: ['影视', '视频'],
    other: ['网盘资源'],
  };
  (keywordMap[category] || keywordMap.other).forEach((tag) => {
    if (text.includes(tag) || tags.length < 2) {
      tags.push(tag);
    }
  });
  return Array.from(new Set(tags)).slice(0, 4).join(',');
}

function applyAutoFill() {
  const parsed = parseShareText(rawText.value);
  if (!rawText.value.trim()) {
    autoPreview.classList.add('hidden');
    return;
  }

  if (parsed.title && (!titleInput.value.trim() || titleInput.value === lastAutoTitle)) {
    titleInput.value = parsed.title;
    lastAutoTitle = parsed.title;
  }
  if (parsed.description && (!descriptionInput.value.trim() || descriptionInput.value === lastAutoDescription)) {
    descriptionInput.value = parsed.description;
    lastAutoDescription = parsed.description;
  }
  if (parsed.tags && (!tagsInput.value.trim() || tagsInput.value === lastAutoTags)) {
    tagsInput.value = parsed.tags;
    lastAutoTags = parsed.tags;
  }
  if (parsed.category && (categorySelect.value === 'auto' || !categorySelect.value)) {
    categorySelect.value = parsed.category;
  }

  renderAutoPreview(parsed);
}

function renderAutoPreview(parsed) {
  const items = [
    parsed.baiduUrl ? `百度网盘：已识别` : '',
    parsed.quarkUrl ? `夸克网盘：已识别` : '',
    parsed.code ? `提取码：${parsed.code}` : '',
    parsed.category ? `分类：${categoryName(parsed.category)}` : '',
  ].filter(Boolean);

  autoPreview.innerHTML = items.map((item) => `<span>${item}</span>`).join('');
  autoPreview.classList.toggle('hidden', !items.length);
}

async function requestResourceLink(id, disk, unlock = '') {
  const result = await fetchJson('/api/resources/link', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id, disk, unlock }),
  });

  if (result.ok && result.url) {
    window.open(result.url, '_blank', 'noopener,noreferrer');
    return;
  }

  if (result.need_unlock) {
    openUnlockModal(id, disk);
  }
}

function openUnlockModal(id, disk) {
  pendingLinkRequest = { id, disk };
  unlockWechat.disabled = false;
  unlockAd.disabled = false;
  unlockWechat.textContent = '我已扫码注册，继续提取';
  unlockAd.textContent = '看广告解锁链接';
  unlockModal.classList.remove('hidden');
}

function closeUnlockModal() {
  unlockModal.classList.add('hidden');
}

async function unlockResourceLink(method) {
  if (!pendingLinkRequest) {
    return;
  }

  unlockWechat.disabled = true;
  unlockAd.disabled = true;
  unlockWechat.textContent = '正在解锁...';

  try {
    await requestResourceLink(pendingLinkRequest.id, pendingLinkRequest.disk, method);
    closeUnlockModal();
  } catch (error) {
    unlockWechat.disabled = false;
    unlockAd.disabled = false;
    unlockWechat.textContent = '我已扫码注册，继续提取';
    unlockAd.textContent = '看广告解锁链接';
    alert('解锁失败，请稍后重试。');
  }
}

function openWechatModal(id, disk) {
  pendingCodeRequest = { id, disk };
  currentCode = '';
  codeResult.textContent = '';
  codeResult.classList.add('hidden');
  copyCode.classList.add('hidden');
  scanConfirm.disabled = false;
  scanConfirm.textContent = '我已扫码，显示提取码';
  wechatModal.classList.remove('hidden');
}

function closeWechatModal() {
  wechatModal.classList.add('hidden');
}

async function revealExtractCode() {
  if (!pendingCodeRequest) {
    return;
  }
  scanConfirm.disabled = true;
  scanConfirm.textContent = '正在确认...';

  try {
    const result = await fetchJson(`/api/resources/code?id=${pendingCodeRequest.id}&disk=${pendingCodeRequest.disk}`);
    currentCode = result.code;
    codeResult.textContent = `提取码：${currentCode}`;
    codeResult.classList.remove('hidden');
    copyCode.classList.remove('hidden');
    scanConfirm.textContent = '已显示提取码';
  } catch (error) {
    codeResult.textContent = '未找到提取码或资源已失效。';
    codeResult.classList.remove('hidden');
    scanConfirm.disabled = false;
    scanConfirm.textContent = '重新确认';
  }
}

async function copyCurrentCode() {
  if (!currentCode) {
    return;
  }
  await navigator.clipboard.writeText(currentCode);
  copyCode.textContent = '已复制';
  setTimeout(() => {
    copyCode.textContent = '复制提取码';
  }, 1200);
}

function switchView(view) {
  navButtons.forEach((button) => {
    button.classList.toggle('active', button.dataset.view === view);
  });
  homeView.classList.toggle('hidden', view !== 'home');
  adminView.classList.toggle('hidden', view !== 'admin');
}

navButtons.forEach((button) => {
  button.addEventListener('click', () => switchView(button.dataset.view));
});

modalClose.addEventListener('click', closeWechatModal);
scanConfirm.addEventListener('click', revealExtractCode);
copyCode.addEventListener('click', copyCurrentCode);
unlockClose.addEventListener('click', closeUnlockModal);
unlockWechat.addEventListener('click', () => unlockResourceLink('wechat'));
unlockAd.addEventListener('click', () => unlockResourceLink('ad'));
wechatModal.addEventListener('click', (event) => {
  if (event.target === wechatModal) {
    closeWechatModal();
  }
});
unlockModal.addEventListener('click', (event) => {
  if (event.target === unlockModal) {
    closeUnlockModal();
  }
});

searchInput.addEventListener('input', () => {
  state.query = searchInput.value;
  renderResources();
});

rawText.addEventListener('input', applyAutoFill);
rawText.addEventListener('paste', () => {
  setTimeout(applyAutoFill, 0);
});

quickForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  formMessage.textContent = '正在发布...';

  try {
    const payload = {
      raw_text: rawText.value,
      title: titleInput.value,
      category: categorySelect.value,
      description: descriptionInput.value,
      tags: tagsInput.value,
    };
    const result = await fetchJson('/api/resources/create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    state.resources.unshift(result.resource);
    quickForm.reset();
    lastAutoTitle = '';
    lastAutoDescription = '';
    lastAutoTags = '';
    autoPreview.classList.add('hidden');
    categorySelect.value = 'auto';
    formMessage.textContent = '发布成功，已加入资源库。';
    switchView('home');
    renderResources();
  } catch (error) {
    formMessage.textContent = '发布失败，请检查链接格式后重试。';
    console.error(error);
  }
});

init().catch((error) => {
  resourceList.innerHTML = '<div class="empty">加载失败，请检查 PHP 站点是否已启动。</div>';
  console.error(error);
});
