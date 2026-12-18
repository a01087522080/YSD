/**
 * YSD AI 비서실 — 화면 로직
 * 빌드 도구 없이 ES 모듈만으로 동작합니다.
 */

import { roomName, refreshIntervalMs } from './config.js';
import {
  createStore,
  AuthRequiredError,
  STATUSES,
  statusOf,
  TASK_STAGES,
  TASK_STAGE_KEYS,
  stageOf,
  PRIORITIES,
  priorityOf,
  ARCHIVE_CATEGORIES,
  categoryOf,
  DEFAULT_AGENTS,
  THREADS_SAMPLES,
} from './store.js';

const PROFILE_KEY = 'joint-office.profile.v1';
const PRESENCE_KEY = 'joint-office.presenceId';
const THEME_KEY = 'joint-office.theme';
const TAB_KEY = 'joint-office.tab.v1';
const DEFAULT_NAME = '내 피클';

const TABS = ['home', 'tasks', 'archive', 'memos'];

const state = {
  store: null,
  memos: [],
  todos: [],
  feed: [],
  presence: {},
  agents: {},
  tasks: [],
  archives: [],
  todoFilter: 'all',
  taskFilter: 'all',
  archiveFilter: 'all',
  profile: { name: DEFAULT_NAME, status: 'idle' },
  presenceId: '',
  refreshing: false,
  tokenModalMessage: '',
  activeTab: 'home',
  openAgent: '',
  openResult: '',
  editingArchive: '',
};

function $(id) {
  return document.getElementById(id);
}

/** 작은 DOM 헬퍼: el('p', 'class', '내용') */
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

/* ------------------------------------------------------------------ */
/* 저장된 내 설정                                                      */
/* ------------------------------------------------------------------ */

function loadProfile() {
  try {
    const raw = window.localStorage.getItem(PROFILE_KEY);
    if (!raw) return { name: DEFAULT_NAME, status: 'idle' };
    const parsed = JSON.parse(raw);
    return {
      name: String(parsed.name || '').trim() || DEFAULT_NAME,
      status: STATUSES[parsed.status] ? parsed.status : 'idle',
    };
  } catch (err) {
    return { name: DEFAULT_NAME, status: 'idle' };
  }
}

function saveProfile() {
  try {
    window.localStorage.setItem(PROFILE_KEY, JSON.stringify(state.profile));
  } catch (err) {
    /* 저장 실패는 화면 동작에 영향을 주지 않는다 */
  }
}

function loadPresenceId() {
  try {
    let id = window.localStorage.getItem(PRESENCE_KEY);
    if (!id) {
      id = 'p' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
      window.localStorage.setItem(PRESENCE_KEY, id);
    }
    return id;
  } catch (err) {
    return 'p' + Math.random().toString(36).slice(2, 10);
  }
}

/* ------------------------------------------------------------------ */
/* 작은 도구                                                           */
/* ------------------------------------------------------------------ */

function pad2(n) {
  return n < 10 ? '0' + n : String(n);
}

function hhmm(date) {
  return pad2(date.getHours()) + ':' + pad2(date.getMinutes());
}

function dateString(date) {
  return date.getFullYear() + '-' + pad2(date.getMonth() + 1) + '-' + pad2(date.getDate());
}

function todayString() {
  return dateString(new Date());
}

function formatTime(ts) {
  const value = Number(ts) || 0;
  if (!value) return '';
  const now = Date.now();
  const diff = now - value;
  if (diff < 60 * 1000) return '방금 전';
  if (diff < 60 * 60 * 1000) return Math.floor(diff / 60000) + '분 전';

  const date = new Date(value);
  const today = new Date();
  if (date.toDateString() === today.toDateString()) return '오늘 ' + hhmm(date);

  const yesterday = new Date(now - 24 * 60 * 60 * 1000);
  if (date.toDateString() === yesterday.toDateString()) return '어제 ' + hhmm(date);

  const sameYear = date.getFullYear() === today.getFullYear();
  const head = sameYear
    ? date.getMonth() + 1 + '월 ' + date.getDate() + '일'
    : date.getFullYear() + '. ' + (date.getMonth() + 1) + '. ' + date.getDate() + '.';
  return head + ' ' + hhmm(date);
}

function timeNode(ts) {
  const span = document.createElement('span');
  span.dataset.ts = String(ts || '');
  span.textContent = formatTime(ts);
  return span;
}

function updateTimestamps() {
  const nodes = document.querySelectorAll('[data-ts]');
  Array.prototype.forEach.call(nodes, function (node) {
    node.textContent = formatTime(node.dataset.ts);
  });
}

/** 'YYYY-MM-DD' → 마감 표시 */
function dueInfo(due, isDone) {
  const raw = String(due || '').trim();
  if (!raw) return null;
  const parts = raw.split('-').map(Number);
  if (parts.length < 3 || !parts[0]) return null;
  const target = new Date(parts[0], parts[1] - 1, parts[2]);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const days = Math.round((target.getTime() - today.getTime()) / 86400000);
  const mmdd = parts[1] + '.' + parts[2];
  if (isDone) return { text: mmdd + ' 마감', cls: '' };
  if (days < 0) return { text: mmdd + ' 마감 지남', cls: 'is-late' };
  if (days === 0) return { text: '오늘 마감', cls: 'is-today' };
  if (days === 1) return { text: '내일 마감', cls: 'is-soon' };
  return { text: mmdd + ' 마감', cls: days <= 3 ? 'is-soon' : '' };
}

/** 링크로 써도 되는 주소인지 (javascript: 등 차단) */
function safeUrl(raw) {
  const value = String(raw || '').trim();
  if (!value) return '';
  if (/^https?:\/\//i.test(value)) return value;
  if (/^mailto:/i.test(value)) return value;
  if (/^[\w./~%+-]+$/.test(value)) return value;
  return '';
}

let toastTimer = 0;
function toast(message) {
  const node = $('toast');
  node.textContent = message;
  node.hidden = false;
  window.requestAnimationFrame(function () {
    node.classList.add('is-visible');
  });
  if (toastTimer) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(function () {
    node.classList.remove('is-visible');
    window.setTimeout(function () {
      node.hidden = true;
    }, 220);
  }, 2600);
}

function initials(name) {
  const trimmed = String(name || '').trim();
  if (!trimmed) return '?';
  return trimmed.slice(0, 1);
}

function heroDateText() {
  const d = new Date();
  const days = ['일', '월', '화', '수', '목', '금', '토'];
  const hour = d.getHours();
  const part = hour < 6 ? '새벽' : hour < 12 ? '오전' : hour < 18 ? '오후' : '저녁';
  return (
    d.getFullYear() +
    '년 ' +
    (d.getMonth() + 1) +
    '월 ' +
    d.getDate() +
    '일 ' +
    days[d.getDay()] +
    '요일 · ' +
    part +
    ' ' +
    hhmm(d)
  );
}

/* ------------------------------------------------------------------ */
/* 헤더 · 프로필                                                       */
/* ------------------------------------------------------------------ */

function renderConnection() {
  const badge = $('connBadge');
  const label = $('connLabel');
  const store = state.store;
  const status = store ? store.status : 'loading';
  const narrow = window.matchMedia && window.matchMedia('(max-width: 480px)').matches;
  const connected = status === 'connected' || status === 'fallback';

  if (connected) {
    badge.dataset.state = 'live';
    label.textContent = narrow ? 'GitHub' : 'GitHub 연결됨';
    label.title =
      status === 'fallback'
        ? 'GitHub API 대신 웹 페이지 사본에서 읽었어요'
        : 'GitHub 저장소 a01087522080/YSD · data/office.json 연결됨';
  } else if (status === 'error') {
    badge.dataset.state = 'local';
    label.textContent = narrow ? '오류' : 'GitHub 연결 오류';
    label.title = (store && store.lastError && store.lastError.message) || 'GitHub 파일을 불러오지 못했어요';
  } else {
    badge.dataset.state = 'local';
    label.textContent = narrow ? '불러오는 중' : 'GitHub 불러오는 중';
    label.title = 'data/office.json을 불러오는 중';
  }

  const banner = $('modeBanner');
  if (status === 'error') {
    banner.hidden = false;
    $('modeBannerText').textContent =
      'GitHub 저장소 파일을 불러오지 못했어요. 새로고침을 눌러 다시 시도해 주세요.';
  } else {
    banner.hidden = true;
  }
  $('footMode').textContent =
    status === 'fallback'
      ? 'GitHub 저장소 파일 · 웹 페이지 사본'
      : connected
        ? 'GitHub 저장소 파일 · data/office.json'
        : status === 'error'
          ? 'GitHub 연결 오류'
          : 'GitHub 불러오는 중…';

  const tokenBtn = $('tokenBtn');
  if (tokenBtn) {
    const hasToken = !!(store && store.hasToken && store.hasToken());
    tokenBtn.classList.toggle('has-token', hasToken);
    tokenBtn.title = hasToken ? 'GitHub 토큰 저장됨 · 클릭해서 변경/삭제' : 'GitHub 토큰 설정';
    tokenBtn.setAttribute('aria-label', tokenBtn.title);
  }
  const refreshBtn = $('refreshBtn');
  if (refreshBtn) refreshBtn.disabled = state.refreshing;
}

function renderProfile() {
  const status = statusOf(state.profile.status);
  $('profileAvatar').textContent = initials(state.profile.name);
  $('profileSummary').textContent = state.profile.name + ' · ' + status.emoji + ' ' + status.label;
  const nameInput = $('profileName');
  if (document.activeElement !== nameInput) nameInput.value = state.profile.name;

  ['memoAuthorHint', 'feedAuthorHint', 'taskAuthorHint', 'archiveAuthorHint'].forEach(function (id) {
    const node = $(id);
    if (node) node.textContent = state.profile.name;
  });

  const options = document.querySelectorAll('.status-opt');
  Array.prototype.forEach.call(options, function (btn) {
    btn.setAttribute('aria-checked', btn.dataset.status === state.profile.status ? 'true' : 'false');
  });

  const feedStatus = $('feedStatus');
  if (feedStatus) feedStatus.value = state.profile.status;
}

async function pushPresence() {
  if (!state.store) return;
  try {
    await state.store.setPresence({
      id: state.presenceId,
      name: state.profile.name,
      status: state.profile.status,
    });
  } catch (err) {
    console.error('[AI 비서실] 상태 전송 실패', err);
  }
}

function onProfileChanged() {
  saveProfile();
  renderProfile();
  pushPresence();
}

/* ------------------------------------------------------------------ */
/* 탭                                                                  */
/* ------------------------------------------------------------------ */

function switchTab(name, remember) {
  const target = TABS.indexOf(name) === -1 ? 'home' : name;
  state.activeTab = target;

  const tabs = document.querySelectorAll('.tab');
  Array.prototype.forEach.call(tabs, function (tab) {
    const active = tab.dataset.tab === target;
    tab.classList.toggle('is-active', active);
    tab.setAttribute('aria-selected', active ? 'true' : 'false');
  });

  TABS.forEach(function (key) {
    const panel = $('panel-' + key);
    if (panel) panel.classList.toggle('is-active', key === target);
  });

  if (remember) {
    try {
      window.history.replaceState(null, '', '#' + target);
    } catch (err) {
      /* 해시 변경 실패는 무시 */
    }
  }
}

/* ------------------------------------------------------------------ */
/* AI 팀원                                                             */
/* ------------------------------------------------------------------ */

function agentList() {
  const stored = state.agents || {};
  const used = new Set();
  const list = [];

  DEFAULT_AGENTS.forEach(function (def) {
    used.add(def.id);
    const row = stored[def.id] || null;
    const merged = Object.assign({}, def, row || {});
    merged.id = def.id;
    merged.isDefault = true;
    list.push(merged);
  });

  Object.keys(stored).forEach(function (id) {
    if (used.has(id)) return;
    const row = stored[id] || {};
    list.push({
      id: id,
      name: row.name || '이름 없는 팀원',
      sub: row.sub || '',
      emoji: row.emoji || '🤖',
      role: row.role || '',
      status: STATUSES[row.status] ? row.status : 'idle',
      note: row.note || '',
      order: Number(row.order) || 90,
      updatedAt: Number(row.updatedAt) || 0,
      isDefault: false,
    });
  });

  list.sort(function (a, b) {
    const ao = Number(a.order) || 99;
    const bo = Number(b.order) || 99;
    if (ao !== bo) return ao - bo;
    return String(a.name) < String(b.name) ? -1 : 1;
  });

  return list;
}

function openAssignableNames() {
  const names = agentList().map(function (agent) {
    return agent.name;
  });
  return names;
}

function renderAgents() {
  const wrap = $('agentList');
  wrap.textContent = '';
  const agents = agentList();

  $('agentCount').textContent = String(agents.length);
  $('agentEmpty').hidden = agents.length > 0;

  agents.forEach(function (agent) {
    wrap.appendChild(agentCard(agent));
  });

  fillAssigneeOptions();
}

function agentCard(agent) {
  const card = el('article', 'agent-card');
  card.dataset.status = STATUSES[agent.status] ? agent.status : 'idle';

  const top = el('div', 'agent-top');
  top.appendChild(el('span', 'agent-emoji', agent.emoji || '🤖'));

  const idBox = el('div', 'agent-id');
  idBox.appendChild(el('h3', 'agent-name', agent.name));
  if (agent.sub) idBox.appendChild(el('p', 'agent-sub', agent.sub));
  top.appendChild(idBox);

  const status = statusOf(agent.status);
  const badge = el('span', 'badge', status.emoji + ' ' + status.label);
  badge.dataset.status = STATUSES[agent.status] ? agent.status : 'idle';
  top.appendChild(badge);
  card.appendChild(top);

  card.appendChild(el('p', 'agent-role', agent.role || '담당 역할을 적어 두세요'));

  if (agent.note) {
    card.appendChild(el('p', 'agent-note', '“' + agent.note + '”'));
  }

  const foot = el('div', 'agent-foot');
  const doing = state.tasks.filter(function (task) {
    return task.assignee === agent.name && task.status !== 'done';
  }).length;
  foot.appendChild(el('span', 'agent-tasks', doing ? '담당 지시 ' + doing + '건' : '담당 지시 없음'));

  const editBtn = el('button', 'mini-btn', '✏️');
  editBtn.type = 'button';
  editBtn.title = '팀원 정보 수정';
  editBtn.setAttribute('aria-label', agent.name + ' 정보 수정');
  editBtn.setAttribute('aria-expanded', state.openAgent === agent.id ? 'true' : 'false');
  editBtn.addEventListener('click', function () {
    state.openAgent = state.openAgent === agent.id ? '' : agent.id;
    renderAgents();
  });
  foot.appendChild(editBtn);
  card.appendChild(foot);

  if (state.openAgent === agent.id) {
    card.appendChild(agentEditor(agent));
  }

  return card;
}

function agentEditor(agent) {
  const form = el('form', 'agent-editor');
  const nameInput = el('input', 'input');
  nameInput.type = 'text';
  nameInput.maxLength = 16;
  nameInput.required = true;
  nameInput.value = agent.name;
  nameInput.autocomplete = 'off';

  const subInput = el('input', 'input');
  subInput.type = 'text';
  subInput.maxLength = 30;
  subInput.value = agent.sub || '';
  subInput.placeholder = '예: Claude · 영상 담당';
  subInput.autocomplete = 'off';

  const emojiInput = el('input', 'input');
  emojiInput.type = 'text';
  emojiInput.maxLength = 4;
  emojiInput.value = agent.emoji || '🤖';
  emojiInput.autocomplete = 'off';

  const roleInput = el('input', 'input');
  roleInput.type = 'text';
  roleInput.maxLength = 60;
  roleInput.value = agent.role || '';
  roleInput.placeholder = '담당 역할';
  roleInput.autocomplete = 'off';

  const statusSelect = el('select', 'input select-full');
  Object.keys(STATUSES).forEach(function (key) {
    const option = document.createElement('option');
    option.value = key;
    option.textContent = STATUSES[key].emoji + ' ' + STATUSES[key].label;
    statusSelect.appendChild(option);
  });
  statusSelect.value = STATUSES[agent.status] ? agent.status : 'idle';

  const noteInput = el('textarea', 'input');
  noteInput.rows = 2;
  noteInput.maxLength = 160;
  noteInput.value = agent.note || '';
  noteInput.placeholder = '최근 한마디 · 보고 요약';

  form.appendChild(labeledField('이름', nameInput));
  form.appendChild(labeledField('이모지', emojiInput));
  form.appendChild(labeledField('부제 (선택)', subInput));
  form.appendChild(labeledField('담당 역할', roleInput));
  form.appendChild(labeledField('상태', statusSelect));
  form.appendChild(labeledField('최근 한마디', noteInput));

  const foot = el('div', 'agent-editor-foot');

  const save = el('button', 'btn primary', '저장');
  save.type = 'submit';
  foot.appendChild(save);

  const cancel = el('button', 'ghost-btn', '취소');
  cancel.type = 'button';
  cancel.addEventListener('click', function () {
    state.openAgent = '';
    renderAgents();
  });
  foot.appendChild(cancel);

  const reset = makeConfirmButton({
    label: agent.isDefault ? '기본값으로' : '삭제',
    confirmLabel: agent.isDefault ? '되돌릴까요?' : '삭제?',
    title: agent.isDefault ? '저장된 값을 지우고 기본값으로 되돌립니다' : '팀원을 목록에서 지웁니다',
    className: 'ghost-btn danger-lite agent-reset',
    onConfirm: function () {
      state.openAgent = '';
      state.store
        .removeAgent(agent.id)
        .then(function () {
          toast(agent.isDefault ? '기본값으로 되돌렸어요' : '팀원을 지웠어요');
        })
        .catch(reportWriteError);
    },
  });
  foot.appendChild(reset);
  form.appendChild(foot);

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    const name = String(nameInput.value || '').trim();
    if (!name) {
      nameInput.focus();
      return;
    }
    const payload = {
      id: agent.id,
      name: name,
      sub: String(subInput.value || '').trim(),
      emoji: String(emojiInput.value || '').trim() || '🤖',
      role: String(roleInput.value || '').trim(),
      status: STATUSES[statusSelect.value] ? statusSelect.value : 'idle',
      note: String(noteInput.value || '').trim(),
      order: agent.order || 90,
    };
    state.openAgent = '';
    state.store
      .setAgent(payload)
      .then(function () {
        toast(name + ' 정보를 저장했어요');
      })
      .catch(reportWriteError);
  });

  return form;
}

function labeledField(labelText, control) {
  const label = el('label', 'mini-field');
  label.appendChild(el('span', null, labelText));
  label.appendChild(control);
  return label;
}

/* ------------------------------------------------------------------ */
/* 참여 피클 · 소식                                                    */
/* ------------------------------------------------------------------ */

const PRESENCE_ORDER = { working: 0, check: 1, idle: 2, away: 3 };

function renderPresence() {
  const wrap = $('presenceChips');
  wrap.textContent = '';

  const map = state.presence || {};
  const entries = Object.keys(map).map(function (key) {
    return Object.assign({ id: key }, map[key] || {});
  });

  entries.sort(function (a, b) {
    const ao = PRESENCE_ORDER[a.status] === undefined ? 9 : PRESENCE_ORDER[a.status];
    const bo = PRESENCE_ORDER[b.status] === undefined ? 9 : PRESENCE_ORDER[b.status];
    if (ao !== bo) return ao - bo;
    return String(a.name) < String(b.name) ? -1 : 1;
  });

  const nameList = $('pickleNames');
  nameList.textContent = '';

  entries.forEach(function (entry) {
    const status = statusOf(entry.status);

    const chip = el('span', 'pickle-chip' + (entry.id === state.presenceId ? ' is-me' : ''));
    chip.dataset.status = STATUSES[entry.status] ? entry.status : 'idle';
    chip.title = (entry.name || '') + ' · ' + status.label;

    chip.appendChild(el('span', 'emoji', status.emoji));
    chip.appendChild(el('span', 'name', entry.name || '이름 없는 피클'));
    chip.appendChild(el('span', 'st-label', status.label));
    wrap.appendChild(chip);

    if (entry.name) {
      const option = document.createElement('option');
      option.value = entry.name;
      nameList.appendChild(option);
    }
  });
}

function renderFeed() {
  const list = $('feedList');
  list.textContent = '';

  const items = state.feed.slice().sort(function (a, b) {
    return (b.createdAt || 0) - (a.createdAt || 0);
  });

  $('feedEmpty').hidden = items.length > 0;

  items.forEach(function (item) {
    const status = statusOf(item.status);

    const li = el('li', 'feed-item');
    li.appendChild(el('div', 'feed-avatar', status.emoji));

    const main = document.createElement('div');
    const head = el('div', 'feed-head');
    head.appendChild(el('span', 'feed-name', item.name || '이름 없는 피클'));

    const badge = el('span', 'badge', status.emoji + ' ' + status.label);
    badge.dataset.status = STATUSES[item.status] ? item.status : 'idle';
    head.appendChild(badge);

    const time = timeNode(item.createdAt);
    time.className = 'feed-time';
    head.appendChild(time);
    main.appendChild(head);

    if (item.message) {
      main.appendChild(el('p', 'feed-msg', item.message));
    }

    li.appendChild(main);
    list.appendChild(li);
  });
}

/* ------------------------------------------------------------------ */
/* 통계                                                                */
/* ------------------------------------------------------------------ */

function renderStats() {
  const tasks = state.tasks || [];
  const working = tasks.filter(function (t) {
    return t.status === 'in_progress';
  }).length;
  const review = tasks.filter(function (t) {
    return t.status === 'needs_review';
  }).length;
  const open = tasks.filter(function (t) {
    return t.status !== 'done';
  }).length;
  const archives = (state.archives || []).length;
  const people = Object.keys(state.presence || {}).length;
  const agents = agentList().length;

  $('statWorking').textContent = String(working);
  $('statReview').textContent = String(review);
  $('statArchive').textContent = String(archives);
  $('statPeople').textContent = String(people);
  $('heroDate').textContent = heroDateText();
  $('heroSub').textContent =
    'AI 팀원 ' + agents + '명 · 진행 중 지시 ' + open + '건 · 확인 필요 ' + review + '건';
}

/* ------------------------------------------------------------------ */
/* 작업 지시 · 결과 보고                                               */
/* ------------------------------------------------------------------ */

function fillAssigneeOptions() {
  const select = $('taskAssignee');
  if (!select) return;
  const current = select.value;
  const names = ['전체'].concat(openAssignableNames());

  select.textContent = '';
  names.forEach(function (name) {
    const option = document.createElement('option');
    option.value = name;
    option.textContent = name;
    select.appendChild(option);
  });

  if (current && names.indexOf(current) !== -1) {
    select.value = current;
  } else if (select.dataset.inited === '1') {
    select.value = '전체';
  } else {
    select.value = names.length > 1 ? names[1] : '전체';
    select.dataset.inited = '1';
  }
}

function taskOrder(a, b) {
  if (a.status === 'done' && b.status === 'done') {
    return (b.doneAt || b.updatedAt || 0) - (a.doneAt || a.updatedAt || 0);
  }
  const sa = stageOf(a.status).order;
  const sb = stageOf(b.status).order;
  if (sa !== sb) return sa - sb;
  const pa = priorityOf(a.priority).order;
  const pb = priorityOf(b.priority).order;
  if (pa !== pb) return pb - pa;
  const da = a.due || '9999-12-31';
  const db = b.due || '9999-12-31';
  if (da !== db) return da < db ? -1 : 1;
  return (b.createdAt || 0) - (a.createdAt || 0);
}

function renderTasks() {
  const list = $('taskList');
  list.textContent = '';

  const all = state.tasks.slice();
  const counts = { requested: 0, in_progress: 0, needs_review: 0, done: 0 };
  all.forEach(function (task) {
    counts[TASK_STAGES[task.status] ? task.status : 'requested'] += 1;
  });

  const open = all.filter(function (task) {
    return task.status !== 'done';
  }).length;
  $('taskCount').textContent = String(open);
  $('taskCount').title = '진행 중인 지시 (완료 제외)';
  $('taskFilterAllN').textContent = String(all.length);

  const filtered = all
    .filter(function (task) {
      return state.taskFilter === 'all' ? true : task.status === state.taskFilter;
    })
    .sort(taskOrder);

  $('taskEmpty').hidden = filtered.length > 0;
  if (all.length === 0) {
    $('taskEmpty').textContent = '아직 지시가 없어요. 오른쪽 위 + 새 지시로 AI 팀원에게 일을 맡겨 보세요.';
  } else if (filtered.length === 0) {
    $('taskEmpty').textContent =
      state.taskFilter === 'done'
        ? '완료한 지시가 아직 없어요.'
        : '이 단계에 있는 지시가 없어요.';
  }

  filtered.forEach(function (task) {
    list.appendChild(taskCard(task));
  });
}

function taskCard(task) {
  const li = el('li', 'task-card');
  li.dataset.status = task.status;

  const stage = stageOf(task.status);
  const head = el('div', 'task-head');
  head.appendChild(el('span', 'stage-badge stage-' + task.status, stage.emoji + ' ' + stage.label));

  if (task.assignee) head.appendChild(el('span', 'assignee', task.assignee));

  if (task.priority && task.priority !== 'normal') {
    head.appendChild(el('span', 'prio prio-' + task.priority, priorityOf(task.priority).label));
  }

  const due = dueInfo(task.due, task.status === 'done');
  if (due) head.appendChild(el('span', 'due ' + due.cls, due.text));

  const actions = el('div', 'card-actions');
  actions.appendChild(
    makeDeleteButton(function () {
      state.store
        .deleteTask(task.id)
        .then(function () {
          toast('지시를 지웠어요');
        })
        .catch(reportWriteError);
    }, '지시 삭제')
  );
  head.appendChild(actions);
  li.appendChild(head);

  li.appendChild(el('h3', 'task-title', task.title));
  if (task.detail) li.appendChild(el('p', 'task-detail', task.detail));

  const steps = el('div', 'task-steps');
  steps.setAttribute('role', 'group');
  steps.setAttribute('aria-label', '진행 단계 바꾸기');
  TASK_STAGE_KEYS.forEach(function (key) {
    const meta = TASK_STAGES[key];
    const button = el('button', 'step', meta.label);
    button.type = 'button';
    button.dataset.stage = key;
    button.classList.toggle('is-on', task.status === key);
    button.setAttribute('aria-pressed', task.status === key ? 'true' : 'false');
    button.addEventListener('click', function () {
      if (task.status === key) return;
      state.store
        .updateTask(task.id, { status: key })
        .then(function () {
          toast('단계를 "' + meta.label + '"(으)로 바꿨어요');
        })
        .catch(reportWriteError);
    });
    steps.appendChild(button);
  });
  li.appendChild(steps);

  li.appendChild(taskResultBlock(task));

  const meta = el('div', 'task-meta');
  meta.appendChild(el('span', 'meta-label', '지시'));
  meta.appendChild(el('span', null, task.author || ''));
  meta.appendChild(el('span', 'dot-sep'));
  meta.appendChild(timeNode(task.createdAt));
  if (task.updatedAt && task.updatedAt > (task.createdAt || 0) + 1500) {
    meta.appendChild(el('span', 'dot-sep'));
    meta.appendChild(el('span', 'meta-label', '수정'));
    meta.appendChild(timeNode(task.updatedAt));
  }
  li.appendChild(meta);

  return li;
}

function taskResultBlock(task) {
  const box = el('div', 'task-result');
  const hasResult = !!(task.result || task.resultUrl);

  if (state.openResult === task.id) {
    const form = el('form', 'result-form');

    const summary = el('textarea', 'input');
    summary.rows = 2;
    summary.maxLength = 900;
    summary.placeholder = '결과 요약 · 무엇을 했고 무엇이 남았는지';
    summary.value = task.result || '';

    const link = el('input', 'input');
    link.type = 'text';
    link.maxLength = 400;
    link.placeholder = '결과 링크 (구글 드라이브·문서·스레드 주소)';
    link.value = task.resultUrl || '';
    link.autocomplete = 'off';

    form.appendChild(summary);
    form.appendChild(link);

    const foot = el('div', 'composer-foot');
    foot.appendChild(el('span', 'hint inline', '결과 보고 · ' + state.profile.name));

    const cancel = el('button', 'ghost-btn', '취소');
    cancel.type = 'button';
    cancel.addEventListener('click', function () {
      state.openResult = '';
      renderTasks();
    });
    foot.appendChild(cancel);

    const save = el('button', 'btn primary', '보고 저장');
    save.type = 'submit';
    foot.appendChild(save);
    form.appendChild(foot);

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      state.openResult = '';
      state.store
        .updateTask(task.id, {
          result: String(summary.value || '').trim(),
          resultUrl: String(link.value || '').trim(),
        })
        .then(function () {
          toast('결과를 보고했어요');
        })
        .catch(reportWriteError);
    });

    box.appendChild(form);
    return box;
  }

  if (!hasResult) {
    const add = el('button', 'result-add', '＋ 결과 보고');
    add.type = 'button';
    add.title = '결과 요약과 링크를 붙입니다';
    add.addEventListener('click', function () {
      state.openResult = task.id;
      renderTasks();
    });
    box.appendChild(add);
    return box;
  }

  box.classList.add('has-result');
  const head = el('div', 'result-head');
  head.appendChild(el('span', 'result-label', '🗒️ 결과 보고'));

  const url = safeUrl(task.resultUrl);
  if (url) {
    const link = el('a', 'result-open', '결과 링크 열기 ↗');
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    head.appendChild(link);
  }

  const edit = el('button', 'mini-btn', '✏️');
  edit.type = 'button';
  edit.title = '결과 수정';
  edit.setAttribute('aria-label', '결과 수정');
  edit.addEventListener('click', function () {
    state.openResult = task.id;
    renderTasks();
  });
  head.appendChild(edit);
  box.appendChild(head);

  if (task.result) box.appendChild(el('p', 'result-text', task.result));
  return box;
}

/* ------------------------------------------------------------------ */
/* 자료실                                                              */
/* ------------------------------------------------------------------ */

function renderArchives() {
  const wrap = $('archiveList');
  wrap.textContent = '';

  const all = state.archives.slice();
  $('archiveCount').textContent = String(all.length);

  const filtered = all
    .filter(function (item) {
      return state.archiveFilter === 'all' ? true : item.category === state.archiveFilter;
    })
    .sort(function (a, b) {
      const da = a.date || '';
      const db = b.date || '';
      if (da !== db) return da < db ? 1 : -1;
      return (b.createdAt || 0) - (a.createdAt || 0);
    });

  $('archiveEmpty').hidden = filtered.length > 0;
  if (all.length > 0 && filtered.length === 0) {
    $('archiveEmpty').textContent = '이 카테고리에 담긴 자료가 아직 없어요.';
  }

  const groups = new Map();
  filtered.forEach(function (item) {
    const key = item.date && item.date.length >= 7 ? item.date.slice(0, 7) : 'none';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  });

  groups.forEach(function (items, key) {
    const section = el('section', 'archive-group');
    const label =
      key === 'none' ? '날짜 없음' : Number(key.slice(0, 4)) + '년 ' + Number(key.slice(5, 7)) + '월';
    section.appendChild(el('h3', 'archive-month', label + ' · ' + items.length + '건'));

    const grid = el('ul', 'archive-grid');
    items.forEach(function (item) {
      grid.appendChild(archiveCard(item));
    });
    section.appendChild(grid);
    wrap.appendChild(section);
  });
}

function archiveCard(item) {
  const li = el('li', 'archive-card');
  li.dataset.cat = item.category;

  const url = safeUrl(item.url);
  const image = safeUrl(item.image);

  if (image) {
    const thumb = el('a', 'archive-thumb');
    thumb.href = url || image;
    thumb.target = '_blank';
    thumb.rel = 'noopener noreferrer';
    thumb.tabIndex = -1;
    const img = document.createElement('img');
    img.src = image;
    img.alt = '';
    img.loading = 'lazy';
    img.addEventListener('error', function () {
      thumb.remove();
      li.classList.add('no-thumb');
    });
    thumb.appendChild(img);
    li.appendChild(thumb);
  } else {
    li.classList.add('no-thumb');
  }

  const body = el('div', 'archive-body');

  const top = el('div', 'archive-top');
  const cat = categoryOf(item.category);
  top.appendChild(el('span', 'cat-badge cat-' + item.category, cat.emoji + ' ' + cat.label));
  if (item.date) top.appendChild(el('span', 'archive-date', item.date.slice(5).replace('-', '.')));
  body.appendChild(top);

  const title = el('h4', 'archive-title');
  if (url) {
    const link = el('a', null, item.title);
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    title.appendChild(link);
  } else {
    title.textContent = item.title;
  }
  body.appendChild(title);

  if (item.summary) body.appendChild(el('p', 'archive-summary', item.summary));

  const actions = el('div', 'archive-actions');

  if (url) {
    const open = el('a', 'text-btn', '열기 ↗');
    open.href = url;
    open.target = '_blank';
    open.rel = 'noopener noreferrer';
    actions.appendChild(open);
  }

  const edit = el('button', 'text-btn', '수정');
  edit.type = 'button';
  edit.addEventListener('click', function () {
    startArchiveEdit(item);
  });
  actions.appendChild(edit);

  actions.appendChild(
    makeDeleteButton(function () {
      state.store
        .deleteArchive(item.id)
        .then(function () {
          if (state.editingArchive === item.id) resetArchiveForm();
          toast('자료를 지웠어요');
        })
        .catch(reportWriteError);
    }, '자료 삭제')
  );

  actions.appendChild(el('span', 'archive-author', item.author || ''));
  body.appendChild(actions);
  li.appendChild(body);

  return li;
}

function setArchiveFormOpen(open) {
  const form = $('archiveForm');
  const toggle = $('archiveComposeToggle');
  form.hidden = !open;
  toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
  toggle.textContent = open ? '접기' : '+ 자료 추가';
}

function resetArchiveForm() {
  state.editingArchive = '';
  $('archiveTitle').value = '';
  $('archiveUrl').value = '';
  $('archiveImage').value = '';
  $('archiveSummary').value = '';
  $('archiveCategory').value = 'threads';
  $('archiveDate').value = todayString();
  $('archiveSubmit').textContent = '자료 등록';
  $('archiveCancel').hidden = true;
  setArchiveFormOpen(false);
}

function startArchiveEdit(item) {
  state.editingArchive = item.id;
  $('archiveTitle').value = item.title || '';
  $('archiveUrl').value = item.url || '';
  $('archiveImage').value = item.image || '';
  $('archiveSummary').value = item.summary || '';
  $('archiveCategory').value = ARCHIVE_CATEGORIES[item.category] ? item.category : 'etc';
  $('archiveDate').value = item.date || '';
  $('archiveSubmit').textContent = '수정 저장';
  $('archiveCancel').hidden = false;
  setArchiveFormOpen(true);
  $('archiveForm').scrollIntoView({ behavior: 'smooth', block: 'center' });
  $('archiveTitle').focus();
}

async function importThreadsSamples() {
  if (!state.store) return;
  const existing = new Set(
    state.archives.map(function (item) {
      return item.title;
    })
  );
  const missing = THREADS_SAMPLES.filter(function (sample) {
    return !existing.has(sample.title);
  });

  if (missing.length === 0) {
    toast('threads-news 카드뉴스는 이미 자료실에 있어요');
    return;
  }

  const button = $('archiveSampleBtn');
  button.disabled = true;
  button.textContent = '담는 중…';
  let added = 0;
  try {
    for (let i = 0; i < missing.length; i += 1) {
      const sample = missing[i];
      await state.store.addArchive({
        title: sample.title,
        category: 'threads',
        date: sample.date,
        summary: sample.summary,
        url: 'threads-news/' + sample.slug + '/post.md',
        image: 'threads-news/' + sample.slug + '/image.png',
        author: state.profile.name,
      });
      added += 1;
    }
    toast(added + '건의 카드뉴스를 자료실에 담았어요');
  } catch (err) {
    reportWriteError(err);
  } finally {
    button.disabled = false;
    button.textContent = '샘플 불러오기';
  }
}

/* ------------------------------------------------------------------ */
/* 공지 · 메모                                                         */
/* ------------------------------------------------------------------ */

function renderMemos() {
  const list = $('memoList');
  list.textContent = '';

  const items = state.memos.slice().sort(function (a, b) {
    const pinnedDiff = (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0);
    if (pinnedDiff !== 0) return pinnedDiff;
    return (b.createdAt || 0) - (a.createdAt || 0);
  });

  $('memoCount').textContent = String(items.length);
  $('memoEmpty').hidden = items.length > 0;

  items.forEach(function (memo) {
    const li = el('li', 'memo' + (memo.pinned ? ' is-pinned' : ''));

    const top = el('div', 'memo-top');
    top.appendChild(el('h3', 'memo-title', memo.title || '(제목 없음)'));

    const actions = el('div', 'card-actions');

    const pin = el('button', 'mini-btn', '📌');
    pin.type = 'button';
    pin.title = memo.pinned ? '고정 해제' : '중요 공지로 고정';
    pin.setAttribute('aria-pressed', memo.pinned ? 'true' : 'false');
    pin.addEventListener('click', function () {
      state.store.setMemoPinned(memo.id, !memo.pinned).catch(reportWriteError);
    });
    actions.appendChild(pin);

    actions.appendChild(
      makeDeleteButton(function () {
        state.store
          .deleteMemo(memo.id)
          .then(function () {
            toast('메모를 지웠어요');
          })
          .catch(reportWriteError);
      }, '메모 삭제')
    );

    top.appendChild(actions);
    li.appendChild(top);

    if (memo.body) li.appendChild(el('p', 'memo-body', memo.body));

    const meta = el('div', 'memo-meta');
    meta.appendChild(el('span', null, 'by ' + (memo.author || '이름 없는 피클')));
    meta.appendChild(el('span', 'dot-sep'));
    meta.appendChild(timeNode(memo.createdAt));
    li.appendChild(meta);

    list.appendChild(li);
  });
}

/* ------------------------------------------------------------------ */
/* 공동 할 일 (기존 목록 유지)                                          */
/* ------------------------------------------------------------------ */

function renderTodos() {
  const list = $('todoList');
  list.textContent = '';

  const all = state.todos.slice();
  const filtered = all.filter(function (todo) {
    if (state.todoFilter === 'open') return !todo.done;
    if (state.todoFilter === 'done') return !!todo.done;
    return true;
  });

  filtered.sort(function (a, b) {
    const doneDiff = (a.done ? 1 : 0) - (b.done ? 1 : 0);
    if (doneDiff !== 0) return doneDiff;
    return (b.createdAt || 0) - (a.createdAt || 0);
  });

  const openCount = all.filter(function (todo) {
    return !todo.done;
  }).length;
  $('todoCount').textContent = String(openCount);
  $('todoCount').title = '진행 중인 할 일';

  $('todoEmpty').hidden = filtered.length > 0;
  $('todoEmpty').textContent =
    all.length === 0
      ? '할 일이 없어요. 비서실에서 함께 할 일을 더해 보세요.'
      : state.todoFilter === 'open'
        ? '진행 중인 할 일이 없어요.'
        : state.todoFilter === 'done'
          ? '완료한 일이 아직 없어요.'
          : '표시할 할 일이 없어요.';

  filtered.forEach(function (todo) {
    const li = el('li', 'todo' + (todo.done ? ' is-done' : ''));

    const check = document.createElement('input');
    check.type = 'checkbox';
    check.className = 'todo-check';
    check.checked = !!todo.done;
    check.setAttribute('aria-label', (todo.done ? '완료 취소: ' : '완료로 표시: ') + todo.text);
    check.addEventListener('change', function () {
      state.store.setTodoDone(todo.id, check.checked).catch(reportWriteError);
    });
    li.appendChild(check);

    const main = el('div', 'todo-main');
    main.appendChild(el('p', 'todo-text', todo.text));

    const meta = el('div', 'todo-meta');
    if (todo.assignee) meta.appendChild(el('span', 'assignee', todo.assignee));
    if (todo.author && todo.author !== todo.assignee) {
      if (todo.assignee) meta.appendChild(el('span', 'dot-sep'));
      meta.appendChild(el('span', null, todo.author));
    }
    if (todo.assignee || todo.author) meta.appendChild(el('span', 'dot-sep'));
    meta.appendChild(timeNode(todo.done && todo.doneAt ? todo.doneAt : todo.createdAt));
    main.appendChild(meta);

    li.appendChild(main);

    const actions = el('div', 'card-actions');
    actions.appendChild(
      makeDeleteButton(function () {
        state.store
          .deleteTodo(todo.id)
          .then(function () {
            toast('할 일을 지웠어요');
          })
          .catch(reportWriteError);
      }, '할 일 삭제')
    );
    li.appendChild(actions);

    list.appendChild(li);
  });
}

/* ------------------------------------------------------------------ */
/* 삭제 · 확인 버튼 (한 번 더 눌러 확인)                                 */
/* ------------------------------------------------------------------ */

function makeConfirmButton(options) {
  const opts = options || {};
  const label = opts.label || '✕';
  const confirmLabel = opts.confirmLabel || '삭제?';
  const title = opts.title || '삭제';
  const button = el('button', opts.className || 'mini-btn danger', label);
  button.type = 'button';
  button.title = title;
  button.setAttribute('aria-label', title);

  button.addEventListener('click', function () {
    if (button.dataset.armed === '1') {
      button.dataset.armed = '0';
      opts.onConfirm();
      return;
    }
    button.dataset.armed = '1';
    button.classList.add('confirm');
    button.textContent = confirmLabel;
    button.title = '한 번 더 누르면 실행됩니다';
    window.setTimeout(function () {
      if (!document.body.contains(button)) return;
      button.dataset.armed = '0';
      button.classList.remove('confirm');
      button.textContent = label;
      button.title = title;
    }, 6000);
  });

  return button;
}

function makeDeleteButton(onConfirm, label) {
  return makeConfirmButton({
    label: '✕',
    title: label || '삭제',
    onConfirm: onConfirm,
  });
}

/* ------------------------------------------------------------------ */
/* 오류 처리 · 모드 전환                                               */
/* ------------------------------------------------------------------ */

function reportWriteError(err) {
  console.error('[AI 비서실] 저장 실패', err);
  const code = err && err.code;
  if (
    err instanceof AuthRequiredError ||
    code === 'auth-required' ||
    code === 'token-invalid' ||
    (code === 'forbidden' && /token|permission|resource not accessible|권한/i.test(String(err.message || '')))
  ) {
    let message = '';
    if (code === 'token-invalid') {
      message = '저장된 GitHub 토큰이 올바르지 않아요. 새 토큰으로 다시 설정해 주세요.';
    } else if (code === 'forbidden') {
      message = '토큰에 YSD 저장소 Contents Read/Write 권한이 필요해요.';
    } else if (err instanceof AuthRequiredError) {
      message = '';
    } else if (err && err.message) {
      message = err.message;
    }
    openTokenModal(message);
    return;
  }
  if (code === 'rate-limit') {
    toast('GitHub API 한도에 걸렸어요. 잠시 뒤 다시 시도해 주세요.');
    return;
  }
  toast('저장하지 못했어요. 잠시 뒤 다시 시도해 주세요.');
}

function renderAll() {
  renderStats();
  renderAgents();
  renderPresence();
  renderFeed();
  renderTasks();
  renderArchives();
  renderMemos();
  renderTodos();
}

function attachStore(store) {
  state.store = store;
  renderConnection();

  store.onMemos(function (items) {
    state.memos = items || [];
    renderMemos();
  });
  store.onTodos(function (items) {
    state.todos = items || [];
    renderTodos();
  });
  store.onFeed(function (items) {
    state.feed = items || [];
    renderFeed();
  });
  store.onPresence(function (map) {
    state.presence = map || {};
    renderPresence();
    renderStats();
  });
  store.onAgents(function (map) {
    state.agents = map || {};
    renderAgents();
    renderTasks();
    renderStats();
  });
  store.onTasks(function (items) {
    state.tasks = items || [];
    renderTasks();
    renderAgents();
    renderStats();
  });
  store.onArchives(function (items) {
    state.archives = items || [];
    renderArchives();
    renderStats();
  });
  if (typeof store.onStatus === 'function') {
    store.onStatus(function () {
      renderConnection();
    });
  }
  store.onError(function (info) {
    renderConnection();
    if (info && info.silent) return;
    toast('GitHub에서 최신 내용을 불러오지 못했어요. 새로고침을 눌러 다시 시도해 주세요.');
  });

  pushPresence();
}

/* ------------------------------------------------------------------ */
/* 이벤트 연결                                                          */
/* ------------------------------------------------------------------ */

function bindTabs() {
  const tabs = document.querySelectorAll('.tab');
  Array.prototype.forEach.call(tabs, function (tab) {
    tab.addEventListener('click', function () {
      switchTab(tab.dataset.tab, true);
    });
  });

  const stats = document.querySelectorAll('.stat');
  Array.prototype.forEach.call(stats, function (stat) {
    stat.addEventListener('click', function () {
      const target = stat.dataset.goto || 'home';
      if (target === 'tasks' && stat.dataset.focus) {
        state.taskFilter = stat.dataset.focus;
        const filters = $('taskFilters');
        Array.prototype.forEach.call(filters.querySelectorAll('.chip'), function (chip) {
          chip.classList.toggle('is-active', chip.dataset.filter === stat.dataset.focus);
        });
        renderTasks();
      }
      switchTab(target, true);
    });
  });
}

function bindFilterChips(container, onChange) {
  if (!container) return;
  container.addEventListener('click', function (event) {
    const button = event.target.closest ? event.target.closest('.chip') : null;
    if (!button || !container.contains(button)) return;
    Array.prototype.forEach.call(container.querySelectorAll('.chip'), function (chip) {
      chip.classList.toggle('is-active', chip === button);
    });
    onChange(button.dataset.filter || 'all');
  });
}

function bindProfile() {
  const toggle = $('profileToggle');
  const panel = $('profilePanel');

  toggle.addEventListener('click', function () {
    const open = toggle.getAttribute('aria-expanded') === 'true';
    toggle.setAttribute('aria-expanded', open ? 'false' : 'true');
    panel.hidden = open;
    if (!open) $('profileName').focus();
  });

  document.addEventListener('keydown', function (event) {
    if (event.key !== 'Escape') return;
    if (toggle.getAttribute('aria-expanded') !== 'true') return;
    toggle.setAttribute('aria-expanded', 'false');
    panel.hidden = true;
    toggle.focus();
  });

  $('profileName').addEventListener('input', function (event) {
    const value = String(event.target.value || '').trim();
    state.profile.name = value || DEFAULT_NAME;
    saveProfile();
    renderProfile();
  });

  $('profileName').addEventListener('blur', function () {
    if (!String($('profileName').value || '').trim()) {
      $('profileName').value = state.profile.name;
    }
    pushPresence();
  });

  const options = document.querySelectorAll('.status-opt');
  Array.prototype.forEach.call(options, function (btn) {
    btn.addEventListener('click', function () {
      state.profile.status = STATUSES[btn.dataset.status] ? btn.dataset.status : 'idle';
      onProfileChanged();
    });
  });
}

function bindTheme() {
  const button = $('themeToggle');

  function paint(theme) {
    document.documentElement.dataset.theme = theme;
    button.textContent = theme === 'dark' ? '☀️' : '🌙';
    button.setAttribute('aria-label', theme === 'dark' ? '밝은 화면으로 바꾸기' : '어두운 화면으로 바꾸기');
  }

  let saved = null;
  try {
    saved = window.localStorage.getItem(THEME_KEY);
  } catch (err) {
    saved = null;
  }
  const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  paint(saved === 'dark' || saved === 'light' ? saved : prefersDark ? 'dark' : 'light');

  button.addEventListener('click', function () {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    paint(next);
    try {
      window.localStorage.setItem(THEME_KEY, next);
    } catch (err) {
      /* 저장 실패는 무시 */
    }
  });
}

function bindAgentAdd() {
  const toggle = $('agentAddToggle');
  const form = $('agentAddForm');

  toggle.addEventListener('click', function () {
    const open = form.hidden;
    form.hidden = !open;
    toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    toggle.textContent = open ? '접기' : '+ 팀원 추가';
    if (open) $('newAgentName').focus();
  });

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    const name = String($('newAgentName').value || '').trim();
    if (!name) {
      $('newAgentName').focus();
      return;
    }
    const orders = agentList().map(function (agent) {
      return Number(agent.order) || 0;
    });
    const nextOrder = (orders.length ? Math.max.apply(null, orders) : 4) + 1;

    state.store
      .setAgent({
        id: 'ag' + Math.random().toString(36).slice(2, 10),
        name: name,
        sub: String($('newAgentSub').value || '').trim(),
        emoji: String($('newAgentEmoji').value || '').trim() || '🤖',
        role: String($('newAgentRole').value || '').trim(),
        status: 'idle',
        note: '',
        order: nextOrder,
      })
      .then(function () {
        $('newAgentName').value = '';
        $('newAgentSub').value = '';
        $('newAgentEmoji').value = '';
        $('newAgentRole').value = '';
        form.hidden = true;
        toggle.setAttribute('aria-expanded', 'false');
        toggle.textContent = '+ 팀원 추가';
        toast(name + ' 팀원을 더했어요');
      })
      .catch(reportWriteError);
  });
}

function bindMemos() {
  const form = $('memoForm');
  const toggle = $('memoComposeToggle');

  toggle.addEventListener('click', function () {
    const hidden = form.hidden;
    form.hidden = !hidden;
    toggle.setAttribute('aria-expanded', hidden ? 'true' : 'false');
    toggle.textContent = hidden ? '접기' : '+ 새 메모';
    if (hidden) $('memoTitle').focus();
  });

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    const title = String($('memoTitle').value || '').trim();
    if (!title) {
      $('memoTitle').focus();
      return;
    }
    const body = String($('memoBody').value || '').trim();
    const pinned = $('memoPinned').checked;

    state.store
      .addMemo({ title: title, body: body, author: state.profile.name, pinned: pinned })
      .then(function () {
        $('memoTitle').value = '';
        $('memoBody').value = '';
        $('memoPinned').checked = false;
        form.hidden = true;
        toggle.setAttribute('aria-expanded', 'false');
        toggle.textContent = '+ 새 메모';
        toast(pinned ? '중요 공지로 올렸어요' : '메모를 올렸어요');
      })
      .catch(reportWriteError);
  });
}

function bindTasks() {
  const form = $('taskForm');
  const toggle = $('taskComposeToggle');

  toggle.addEventListener('click', function () {
    const open = form.hidden;
    form.hidden = !open;
    toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    toggle.textContent = open ? '접기' : '+ 새 지시';
    if (open) $('taskTitle').focus();
  });

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    const title = String($('taskTitle').value || '').trim();
    if (!title) {
      $('taskTitle').focus();
      return;
    }

    const payload = {
      title: title,
      assignee: $('taskAssignee').value || '전체',
      detail: String($('taskDetail').value || '').trim(),
      priority: PRIORITIES[$('taskPriority').value] ? $('taskPriority').value : 'normal',
      due: String($('taskDue').value || '').trim(),
      author: state.profile.name,
    };

    state.store
      .addTask(payload)
      .then(function () {
        $('taskTitle').value = '';
        $('taskDetail').value = '';
        $('taskDue').value = '';
        $('taskPriority').value = 'normal';
        form.hidden = true;
        toggle.setAttribute('aria-expanded', 'false');
        toggle.textContent = '+ 새 지시';
        state.taskFilter = 'all';
        const filters = $('taskFilters');
        Array.prototype.forEach.call(filters.querySelectorAll('.chip'), function (chip) {
          chip.classList.toggle('is-active', chip.dataset.filter === 'all');
        });
        renderTasks();
        toast(payload.assignee + '에게 지시를 보냈어요');
      })
      .catch(reportWriteError);
  });

  bindFilterChips($('taskFilters'), function (value) {
    state.taskFilter = value;
    renderTasks();
  });
}

function bindTodos() {
  const form = $('todoForm');

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    const text = String($('todoText').value || '').trim();
    if (!text) {
      $('todoText').focus();
      return;
    }
    const assignee = String($('todoAssignee').value || '').trim();
    state.store
      .addTodo({ text: text, assignee: assignee, author: state.profile.name })
      .then(function () {
        $('todoText').value = '';
        $('todoText').focus();
        toast('할 일을 더했어요');
      })
      .catch(reportWriteError);
  });

  bindFilterChips($('todoFilters'), function (value) {
    state.todoFilter = value;
    renderTodos();
  });
}

function bindArchives() {
  const form = $('archiveForm');
  const toggle = $('archiveComposeToggle');

  $('archiveDate').value = todayString();

  toggle.addEventListener('click', function () {
    if (!form.hidden) {
      resetArchiveForm();
      return;
    }
    state.editingArchive = '';
    $('archiveSubmit').textContent = '자료 등록';
    $('archiveCancel').hidden = true;
    setArchiveFormOpen(true);
    $('archiveTitle').focus();
  });

  $('archiveCancel').addEventListener('click', function () {
    resetArchiveForm();
  });

  $('archiveSampleBtn').addEventListener('click', function () {
    importThreadsSamples();
  });

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    const title = String($('archiveTitle').value || '').trim();
    if (!title) {
      $('archiveTitle').focus();
      return;
    }

    const payload = {
      title: title,
      category: ARCHIVE_CATEGORIES[$('archiveCategory').value] ? $('archiveCategory').value : 'etc',
      date: String($('archiveDate').value || '').trim() || todayString(),
      url: String($('archiveUrl').value || '').trim(),
      image: String($('archiveImage').value || '').trim(),
      summary: String($('archiveSummary').value || '').trim(),
      author: state.profile.name,
    };

    const editing = state.editingArchive;
    const action = editing
      ? state.store.updateArchive(editing, payload)
      : state.store.addArchive(payload);

    action
      .then(function () {
        resetArchiveForm();
        toast(editing ? '자료를 수정했어요' : '자료실에 담았어요');
      })
      .catch(reportWriteError);
  });

  bindFilterChips($('archiveFilters'), function (value) {
    state.archiveFilter = value;
    renderArchives();
  });
}

function bindFeed() {
  const form = $('feedForm');

  $('feedStatus').addEventListener('change', function (event) {
    state.profile.status = STATUSES[event.target.value] ? event.target.value : 'idle';
    onProfileChanged();
  });

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    const message = String($('feedMessage').value || '').trim();
    const status = STATUSES[state.profile.status] ? state.profile.status : 'idle';

    if (!message) {
      pushPresence();
      toast('상태를 바꿨어요');
      return;
    }

    state.store
      .addFeed({ name: state.profile.name, status: status, message: message })
      .then(function () {
        $('feedMessage').value = '';
        toast('한마디를 남겼어요');
      })
      .catch(reportWriteError);

    pushPresence();
  });
}

/* ------------------------------------------------------------------ */
/* 새로고침 · GitHub 토큰                                              */
/* ------------------------------------------------------------------ */

async function refreshData(manual) {
  if (!state.store || state.refreshing) return;
  state.refreshing = true;
  const button = $('refreshBtn');
  if (button) button.classList.add('is-spinning');
  renderConnection();
  try {
    const changed = await state.store.refresh({ force: true, silent: !manual });
    if (manual) toast(changed ? '최신 내용을 불러왔어요' : '이미 최신 내용이에요');
  } catch (err) {
    if (manual) toast('최신 내용을 불러오지 못했어요');
  } finally {
    state.refreshing = false;
    if (button) button.classList.remove('is-spinning');
    renderConnection();
  }
}

function bindRefresh() {
  const button = $('refreshBtn');
  if (!button) return;
  button.addEventListener('click', function () {
    refreshData(true);
  });
}

function updateTokenModalState() {
  const store = state.store;
  const hasToken = !!(store && store.hasToken && store.hasToken());
  const stateNode = $('tokenSavedState');
  if (stateNode) {
    stateNode.textContent = hasToken
      ? '토큰이 저장되어 있어요. 새 토큰을 입력하면 교체하고, 아무것도 입력하지 않고 닫으면 그대로 둬요.'
      : '아직 저장된 토큰이 없어요. 읽기는 토큰 없이도 되고, 웹에서 저장할 때만 필요해요.';
  }
  const removeBtn = $('tokenRemoveBtn');
  if (removeBtn) removeBtn.hidden = !hasToken;
  const input = $('tokenInput');
  if (input) {
    input.placeholder = hasToken ? '저장된 토큰을 바꾸려면 새 토큰 입력' : 'github_pat_...';
  }
}

function openTokenModal(message) {
  const modal = $('tokenModal');
  if (!modal) return;
  state.tokenModalMessage = message || '';
  const note = $('tokenModalError');
  if (note) {
    note.textContent = state.tokenModalMessage;
    note.hidden = !state.tokenModalMessage;
  }
  const input = $('tokenInput');
  if (input) input.value = '';
  updateTokenModalState();
  modal.hidden = false;
  document.body.classList.add('modal-open');
  window.setTimeout(function () {
    if (input) input.focus();
  }, 30);
}

function closeTokenModal() {
  const modal = $('tokenModal');
  if (!modal || modal.hidden) return;
  modal.hidden = true;
  document.body.classList.remove('modal-open');
  const input = $('tokenInput');
  if (input) input.value = '';
  const note = $('tokenModalError');
  if (note) {
    note.textContent = '';
    note.hidden = true;
  }
}

function bindTokenModal() {
  const modal = $('tokenModal');
  const openBtn = $('tokenBtn');
  if (!modal || !openBtn) return;

  openBtn.addEventListener('click', function () {
    openTokenModal('');
  });

  const closeBtn = $('tokenModalClose');
  if (closeBtn) closeBtn.addEventListener('click', closeTokenModal);
  const cancelBtn = $('tokenCancelBtn');
  if (cancelBtn) cancelBtn.addEventListener('click', closeTokenModal);

  modal.addEventListener('click', function (event) {
    if (event.target === modal) closeTokenModal();
  });

  document.addEventListener('keydown', function (event) {
    if (event.key !== 'Escape' || modal.hidden) return;
    closeTokenModal();
    openBtn.focus();
  });

  const form = $('tokenForm');
  if (form) {
    form.addEventListener('submit', async function (event) {
      event.preventDefault();
      const input = $('tokenInput');
      const value = String((input && input.value) || '').trim();
      const note = $('tokenModalError');
      if (!value) {
        if (state.store && state.store.hasToken && state.store.hasToken()) {
          closeTokenModal();
          return;
        }
        if (note) {
          note.textContent = '토큰을 입력해 주세요.';
          note.hidden = false;
        }
        if (input) input.focus();
        return;
      }

      const saveBtn = $('tokenSaveBtn');
      if (saveBtn) {
        saveBtn.disabled = true;
        saveBtn.textContent = '확인 중…';
      }
      try {
        const result = state.store && state.store.checkToken
          ? await state.store.checkToken(value)
          : { ok: true };
        if (!result.ok) {
          if (note) {
            note.textContent = result.message || '토큰을 확인하지 못했어요.';
            note.hidden = false;
          }
          return;
        }
        state.store.setToken(value);
        renderConnection();
        closeTokenModal();
        toast('GitHub 토큰을 저장했어요');
      } finally {
        if (saveBtn) {
          saveBtn.disabled = false;
          saveBtn.textContent = '저장';
        }
      }
    });
  }

  const removeBtn = $('tokenRemoveBtn');
  if (removeBtn) {
    removeBtn.addEventListener('click', function () {
      if (!state.store) return;
      state.store.clearToken();
      renderConnection();
      updateTokenModalState();
      toast('저장된 GitHub 토큰을 삭제했어요');
    });
  }
}

/* ------------------------------------------------------------------ */
/* 시작                                                                */
/* ------------------------------------------------------------------ */

function initialTab() {
  let fromHash = '';
  try {
    fromHash = String(window.location.hash || '').replace('#', '');
  } catch (err) {
    fromHash = '';
  }
  if (TABS.indexOf(fromHash) !== -1) return fromHash;
  return 'home';
}

async function main() {
  state.profile = loadProfile();
  state.presenceId = loadPresenceId();

  $('roomName').textContent = roomName;
  document.title = '🏢 YSD AI 비서실 · ' + roomName;

  bindTheme();
  bindTabs();
  bindProfile();
  bindAgentAdd();
  bindMemos();
  bindTasks();
  bindTodos();
  bindArchives();
  bindFeed();
  bindRefresh();
  bindTokenModal();

  switchTab(initialTab(), false);
  renderProfile();
  renderAll();

  window.setInterval(function () {
    updateTimestamps();
    $('heroDate').textContent = heroDateText();
  }, 30000);

  const store = createStore({});
  attachStore(store);
  renderProfile();
  renderAll();

  window.setInterval(function () {
    if (!state.store) return;
    state.store.refresh({ silent: true }).catch(function () {});
  }, refreshIntervalMs);

  try {
    await store.refresh({ force: true, silent: false });
  } catch (err) {
    /* 오류 배너·토스트는 store의 error/status 이벤트가 처리한다 */
  }

  if (window.matchMedia) {
    const narrowQuery = window.matchMedia('(max-width: 480px)');
    const onNarrowChange = function () {
      renderConnection();
    };
    if (typeof narrowQuery.addEventListener === 'function') {
      narrowQuery.addEventListener('change', onNarrowChange);
    } else if (typeof narrowQuery.addListener === 'function') {
      narrowQuery.addListener(onNarrowChange);
    }
  }
}

main().catch(function (err) {
  console.error('[AI 비서실] 시작 오류', err);
  const banner = $('modeBanner');
  banner.hidden = false;
  $('modeBannerText').textContent = '앱을 시작하지 못했어요. 페이지를 새로 고쳐 주세요.';
});
