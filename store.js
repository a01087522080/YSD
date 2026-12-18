/**
 * YSD AI 비서실 — GitHub 파일 저장소 계층.
 *
 * 단일 진실 공급원(Single Source of Truth):
 *   GitHub `a01087522080/YSD` 저장소의 `data/office.json`
 *
 * 읽기: GitHub Contents API(공개 저장소, 토큰 불필요) → 실패/한도 시 GitHub Pages의
 *       `./data/office.json?t=...` 사본으로 fallback.
 * 쓰기: 브라우저 localStorage에 저장해 둔 Fine-grained PAT으로 Contents API에
 *       `PUT` 커밋. SHA 충돌(409/422) 시 최신 파일로 다시 적용해 1회 재시도.
 */

import { repo, localDataPath, tokenStorageKey } from './config.js';

export const STATUSES = {
  idle: { emoji: '🟢', label: '대기 중' },
  working: { emoji: '🔵', label: '작업 중' },
  check: { emoji: '🟡', label: '확인 필요' },
  away: { emoji: '⚪', label: '자리 비움' },
};

export function statusOf(key) {
  return STATUSES[key] || STATUSES.idle;
}

/** 작업 지시 진행 단계: 요청됨 → 진행 중 → 확인 필요 → 완료 */
export const TASK_STAGES = {
  requested: { emoji: '📨', label: '요청됨', order: 0 },
  in_progress: { emoji: '🔄', label: '진행 중', order: 1 },
  needs_review: { emoji: '🟡', label: '확인 필요', order: 2 },
  done: { emoji: '✅', label: '완료', order: 3 },
};

export function stageOf(key) {
  const normalized = normalizeStage(key);
  return TASK_STAGES[normalized] || TASK_STAGES.requested;
}

export const TASK_STAGE_KEYS = ['requested', 'in_progress', 'needs_review', 'done'];

export const PRIORITIES = {
  normal: { label: '보통', order: 1 },
  high: { label: '높음', order: 2 },
  urgent: { label: '급함', order: 3 },
};

export function priorityOf(key) {
  return PRIORITIES[key] || PRIORITIES.normal;
}

export const ARCHIVE_CATEGORIES = {
  threads: { emoji: '🧵', label: '스레드 뉴스' },
  morning: { emoji: '🌅', label: '아침 브리핑' },
  estate: { emoji: '🏢', label: '부동산' },
  etc: { emoji: '📎', label: '기타' },
};

export function categoryOf(key) {
  return ARCHIVE_CATEGORIES[key] || ARCHIVE_CATEGORIES.etc;
}

/** 기본 AI 팀원 4명. office.json에 저장된 값이 있으면 그 값으로 덮어쓴다. */
export const DEFAULT_AGENTS = [
  {
    id: 'haneul',
    name: '하늘',
    sub: '피클 · 개인 비서',
    emoji: '🌤️',
    role: '일정·브리핑·메일 총괄',
    status: 'idle',
    note: '',
    order: 1,
  },
  {
    id: 'claude',
    name: '클로드',
    sub: 'Claude',
    emoji: '🧠',
    role: '문서·코드 작업, 자료 조사',
    status: 'idle',
    note: '',
    order: 2,
  },
  {
    id: 'gemini',
    name: '제미나이',
    sub: 'Gemini',
    emoji: '✨',
    role: '검색·이미지·영상 제작',
    status: 'idle',
    note: '',
    order: 3,
  },
  {
    id: 'mongsil',
    name: '몽실이',
    sub: '뉴스 채널',
    emoji: '🐾',
    role: '스레드·인스타 카드뉴스 게시',
    status: 'idle',
    note: '',
    order: 4,
  },
];

/** 저장소 threads-news/ 에 실제로 올라가 있는 카드뉴스. 자료실 "샘플 불러오기"에 쓴다. */
export const THREADS_SAMPLES = [
  {
    slug: '2026-12-16-gwangju-semiconductor',
    date: '2026-12-16',
    title: '호남권 반도체 국가산단 438만 평으로 대폭 확대',
    summary: '국무회의 의결로 공항부지 269만 평 + 확장부지 169만 평. 협력업체·에너지·주거단지 함께 조성.',
  },
  {
    slug: '2026-12-16-marriage-support',
    date: '2026-12-16',
    title: '전남광주시, 내년부터 혼인지원금 부부 최대 100만 원',
    summary: '2027년 1월 1일 이후 혼인신고 부부에 개별 50만 원. 신청 기간은 혼인신고일로부터 1년.',
  },
  {
    slug: '2026-12-17-chiikawa-naganomarket',
    date: '2026-12-17',
    title: '치이카와·농담곰 팝업, 광주신세계 나가노마켓 12.18~31',
    summary: '본관 지하 1층 이벤트홀, 약 155㎡에 300여 종·1만 개 이상 캐릭터 상품.',
  },
  {
    slug: '2026-12-17-gwangju-road-plan',
    date: '2026-12-17',
    title: '전남광주 고속도로 6개·국도 12개, 국가 도로계획 반영',
    summary: '총 23조 원 규모. 고흥~광주·여수~순천·광주 3순환 등 제3차 고속도로 건설계획에 포함.',
  },
  {
    slug: '2026-12-17-koreanair-asiana-issue',
    date: '2026-12-17',
    title: '통합 대한항공 출범 첫날…블라인드 아시아나 비하 논란',
    summary: '38년 만에 아시아나 편명 소멸, OZ→KE 통합. 항공기 230대·임직원 2만8,100명 규모.',
  },
];

/* ------------------------------------------------------------------ */
/* 작은 도구                                                           */
/* ------------------------------------------------------------------ */

function createEmitter() {
  const listeners = new Map();
  return {
    on(event, fn) {
      if (!listeners.has(event)) listeners.set(event, new Set());
      listeners.get(event).add(fn);
      return function off() {
        const set = listeners.get(event);
        if (set) set.delete(fn);
      };
    },
    emit(event, payload) {
      const set = listeners.get(event);
      if (!set) return;
      set.forEach(function (fn) {
        try {
          fn(payload);
        } catch (err) {
          console.error('[AI 비서실] 구독 처리 오류', err);
        }
      });
    },
  };
}

function newId() {
  if (window.crypto && typeof window.crypto.randomUUID === 'function') {
    return window.crypto.randomUUID().replace(/-/g, '').slice(0, 16);
  }
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function sortByCreatedDesc(items) {
  return items.slice().sort(function (a, b) {
    return (b.createdAt || 0) - (a.createdAt || 0);
  });
}

function str(value, fallback) {
  const trimmed = String(value == null ? '' : value).trim();
  return trimmed || (fallback || '');
}

function summarize(text, max) {
  const value = String(text || '').replace(/\s+/g, ' ').trim();
  const limit = max || 48;
  if (!value) return '';
  return value.length > limit ? value.slice(0, limit) + '…' : value;
}

function normalizeStage(key) {
  if (key === 'working') return 'in_progress';
  if (key === 'review') return 'needs_review';
  return TASK_STAGES[key] ? key : 'requested';
}

/* ------------------------------------------------------------------ */
/* 레코드 정규화                                                       */
/* ------------------------------------------------------------------ */

function normalizeAgent(row) {
  const item = row || {};
  return {
    name: str(item.name, '이름 없는 팀원'),
    sub: str(item.sub),
    emoji: str(item.emoji, '🤖').slice(0, 4),
    role: str(item.role),
    status: STATUSES[item.status] ? item.status : 'idle',
    note: str(item.note),
    order: Number(item.order) || 0,
    updatedAt: Number(item.updatedAt) || 0,
    updatedBy: str(item.updatedBy),
  };
}

function normalizeMemo(row) {
  const item = row || {};
  return {
    id: str(item.id),
    title: str(item.title, '(제목 없음)'),
    body: str(item.body),
    author: str(item.author, '이름 없는 피클'),
    pinned: !!item.pinned,
    createdAt: Number(item.createdAt) || 0,
  };
}

function normalizeTask(row) {
  const item = row || {};
  return {
    id: str(item.id),
    title: str(item.title, '(제목 없음)'),
    assignee: str(item.assignee, '전체'),
    detail: str(item.detail),
    priority: PRIORITIES[item.priority] ? item.priority : 'normal',
    due: str(item.due),
    status: normalizeStage(item.status),
    result: str(item.result),
    resultUrl: str(item.resultUrl),
    author: str(item.author, '이름 없는 피클'),
    createdAt: Number(item.createdAt) || 0,
    updatedAt: Number(item.updatedAt) || 0,
    doneAt: Number(item.doneAt) || 0,
  };
}

function normalizeTodo(row) {
  const item = row || {};
  return {
    id: str(item.id),
    text: str(item.text) || str(item.title) || str(item.label),
    assignee: str(item.assignee),
    author: str(item.author),
    done: !!item.done,
    createdAt: Number(item.createdAt) || 0,
    doneAt: Number(item.doneAt) || 0,
  };
}

function normalizeArchive(row) {
  const item = row || {};
  return {
    id: str(item.id),
    title: str(item.title, '(제목 없음)'),
    category: ARCHIVE_CATEGORIES[item.category] ? item.category : 'etc',
    date: str(item.date),
    summary: str(item.summary),
    url: str(item.url),
    image: str(item.image),
    author: str(item.author, '이름 없는 피클'),
    createdAt: Number(item.createdAt) || 0,
  };
}

function normalizeFeed(row) {
  const item = row || {};
  return {
    id: str(item.id),
    name: str(item.name, '이름 없는 피클'),
    status: STATUSES[item.status] ? item.status : 'idle',
    message: str(item.message),
    createdAt: Number(item.createdAt) || 0,
  };
}

function emptyState() {
  return {
    updatedAt: '',
    agents: {},
    tasks: [],
    todos: [],
    archives: [],
    memos: [],
    feed: [],
  };
}

/** 배열과 (Firebase 시절) 키-값 객체 맵을 모두 받아 배열로 바꾼다. */
function collectionToArray(value, normalizer) {
  if (!value) return [];
  if (Array.isArray(value)) {
    return value
      .filter(function (row) {
        return row && typeof row === 'object';
      })
      .map(function (row, index) {
        const item = normalizer(row);
        if (!item.id) item.id = 'item-' + (index + 1);
        return item;
      });
  }
  if (typeof value === 'object') {
    return Object.keys(value).map(function (key) {
      const row = value[key] && typeof value[key] === 'object' ? value[key] : {};
      const item = normalizer(Object.assign({ id: key }, row));
      if (!item.id) item.id = key;
      return item;
    });
  }
  return [];
}

function normalizeAgents(value) {
  const out = {};
  if (Array.isArray(value)) {
    value.forEach(function (row, index) {
      if (!row || typeof row !== 'object') return;
      const id = str(row.id) || 'ag' + (index + 1);
      const copy = Object.assign({}, row);
      delete copy.id;
      out[id] = normalizeAgent(copy);
    });
    return out;
  }
  if (value && typeof value === 'object') {
    Object.keys(value).forEach(function (id) {
      const row = value[id] && typeof value[id] === 'object' ? value[id] : {};
      out[id] = normalizeAgent(row);
    });
  }
  return out;
}

function parseOfficeFile(data) {
  const src = data && typeof data === 'object' ? data : {};
  return {
    updatedAt: str(src.updatedAt),
    agents: normalizeAgents(src.agents),
    tasks: collectionToArray(src.tasks, normalizeTask),
    todos: collectionToArray(src.todos, normalizeTodo),
    archives: collectionToArray(src.archives, normalizeArchive),
    memos: collectionToArray(src.memos, normalizeMemo),
    feed: collectionToArray(src.feed, normalizeFeed),
  };
}

function buildOfficeFile(state) {
  const agents = {};
  Object.keys(state.agents || {}).forEach(function (id) {
    agents[id] = normalizeAgent(state.agents[id]);
  });
  return {
    updatedAt: new Date().toISOString(),
    agents: agents,
    tasks: (state.tasks || []).map(normalizeTask),
    todos: (state.todos || []).map(normalizeTodo),
    archives: (state.archives || []).map(normalizeArchive),
    memos: (state.memos || []).map(normalizeMemo),
    feed: (state.feed || []).map(normalizeFeed),
  };
}

/* ------------------------------------------------------------------ */
/* Base64 · UTF-8 인코딩                                               */
/* ------------------------------------------------------------------ */

function toBase64Utf8(text) {
  const bytes = new TextEncoder().encode(String(text));
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function fromBase64Utf8(base64) {
  const clean = String(base64 || '').replace(/\s+/g, '');
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder('utf-8').decode(bytes);
}

/* ------------------------------------------------------------------ */
/* 오류                                                                */
/* ------------------------------------------------------------------ */

export class AuthRequiredError extends Error {
  constructor(message) {
    super(message || 'GitHub 토큰을 설정하면 웹에서 바로 저장할 수 있어요.');
    this.name = 'AuthRequiredError';
    this.code = 'auth-required';
  }
}

async function githubError(res) {
  let detail = '';
  try {
    const data = await res.json();
    if (data && data.message) detail = String(data.message);
  } catch (err) {
    /* 응답 본문이 JSON이 아닐 수 있다 */
  }
  const error = new Error(detail || 'GitHub API 오류 (' + res.status + ')');
  error.status = res.status;
  if (res.status === 401) error.code = 'token-invalid';
  else if (res.status === 403) error.code = /rate limit/i.test(detail) ? 'rate-limit' : 'forbidden';
  else if (res.status === 404) error.code = 'not-found';
  else if (res.status === 409) error.code = 'conflict';
  else if (res.status === 422) error.code = 'unprocessable';
  else error.code = 'http-error';
  return error;
}

/* ------------------------------------------------------------------ */
/* GitHub 파일 저장소                                                  */
/* ------------------------------------------------------------------ */

export class GitHubStore {
  constructor(options) {
    const opts = options || {};
    this.mode = 'github';
    this.owner = opts.owner || repo.owner;
    this.repoName = opts.repoName || repo.name;
    this.branch = opts.branch || repo.branch;
    this.filePath = opts.filePath || repo.path;
    this.localPath = opts.localDataPath || localDataPath;
    this.tokenKey = opts.tokenStorageKey || tokenStorageKey;
    this.contentsUrl =
      'https://api.github.com/repos/' +
      encodeURIComponent(this.owner) +
      '/' +
      encodeURIComponent(this.repoName) +
      '/contents/' +
      this.filePath
        .split('/')
        .map(encodeURIComponent)
        .join('/');

    this.ev = createEmitter();
    this.state = emptyState();
    this.presence = {};
    this.sha = '';
    this.etag = '';
    this.lastRaw = '';
    this.lastLoadedAt = 0;
    this.source = 'none';
    this.status = 'loading';
    this.lastError = null;
    this.token = this._readToken();
    this._inflight = null;
    this._writeQueue = Promise.resolve();
  }

  _readToken() {
    try {
      return String(window.localStorage.getItem(this.tokenKey) || '').trim();
    } catch (err) {
      return '';
    }
  }

  hasToken() {
    return !!this.token;
  }

  setToken(token) {
    const value = String(token || '').trim();
    try {
      if (value) window.localStorage.setItem(this.tokenKey, value);
      else window.localStorage.removeItem(this.tokenKey);
    } catch (err) {
      console.warn('[AI 비서실] 토큰을 localStorage에 저장하지 못했습니다.', err);
    }
    this.token = value;
    this._emitStatus();
  }

  clearToken() {
    this.setToken('');
  }

  getStatus() {
    return {
      status: this.status,
      source: this.source,
      lastLoadedAt: this.lastLoadedAt,
      lastError: this.lastError,
      hasToken: !!this.token,
      updatedAt: this.state.updatedAt || '',
    };
  }

  async checkToken(token) {
    const value = String(token || '').trim();
    if (!value) return { ok: false, message: '토큰을 입력해 주세요.' };
    try {
      const res = await fetch(this.contentsUrl + '?ref=' + encodeURIComponent(this.branch), {
        headers: {
          Authorization: 'Bearer ' + value,
          Accept: 'application/vnd.github+json',
        },
        cache: 'no-store',
      });
      if (res.status === 401) {
        return { ok: false, message: '토큰이 올바르지 않아요. 값을 다시 확인해 주세요.' };
      }
      if (res.status === 403) {
        return { ok: false, message: '토큰 권한이 부족하거나 GitHub API 한도에 걸렸어요.' };
      }
      if (res.status === 404) {
        return { ok: false, message: '이 토큰으로 YSD 저장소 파일에 접근할 수 없어요.' };
      }
      if (!res.ok) return { ok: false, message: '토큰을 확인하지 못했어요. (' + res.status + ')' };
      return { ok: true };
    } catch (err) {
      return { ok: false, message: '네트워크에 연결하지 못해 토큰을 확인할 수 없어요.' };
    }
  }

  /* 구독 ---------------------------------------------------------- */

  _on(event, getter, cb) {
    const off = this.ev.on(event, function () {
      cb(getter());
    });
    cb(getter());
    return off;
  }

  onMemos(cb) {
    return this._on('memos', () => this.state.memos, cb);
  }
  onTodos(cb) {
    return this._on('todos', () => this.state.todos, cb);
  }
  onFeed(cb) {
    return this._on('feed', () => this.state.feed, cb);
  }
  onPresence(cb) {
    return this._on('presence', () => this.presence, cb);
  }
  onAgents(cb) {
    return this._on('agents', () => this.state.agents, cb);
  }
  onTasks(cb) {
    return this._on('tasks', () => this.state.tasks, cb);
  }
  onArchives(cb) {
    return this._on('archives', () => this.state.archives, cb);
  }
  onStatus(cb) {
    return this._on('status', () => this.getStatus(), cb);
  }
  onError(cb) {
    return this.ev.on('error', cb);
  }

  _broadcast() {
    ['memos', 'todos', 'feed', 'agents', 'tasks', 'archives'].forEach((event) => {
      this.ev.emit(event);
    });
  }

  _emitStatus() {
    this.ev.emit('status');
  }

  /* 읽기 ---------------------------------------------------------- */

  async refresh(options) {
    const opts = options || {};
    if (this._inflight) return this._inflight;
    this._inflight = this._doRefresh(opts).finally(() => {
      this._inflight = null;
    });
    return this._inflight;
  }

  async _doRefresh(options) {
    const force = !!options.force;
    const silent = !!options.silent;
    if (!this.etag || force) this.status = this.status === 'connected' ? this.status : 'loading';
    this._emitStatus();

    let apiError = null;
    try {
      const result = await this._fetchApiContent(force);
      if (result.notModified) {
        this.status = 'connected';
        this.source = 'api';
        this.lastError = null;
        this.lastLoadedAt = Date.now();
        this._emitStatus();
        return false;
      }
      const changed = this._applyRaw(result.raw, {
        source: 'api',
        sha: result.sha,
        force: force,
      });
      return changed;
    } catch (err) {
      apiError = err;
    }

    try {
      const raw = await this._fetchPagesCopy();
      const changed = this._applyRaw(raw, { source: 'pages', sha: '', force: force });
      return changed;
    } catch (pagesError) {
      this.status = 'error';
      this.lastError = {
        message: (pagesError && pagesError.message) || (apiError && apiError.message) || '불러오지 못했어요.',
        apiMessage: (apiError && apiError.message) || '',
      };
      this._emitStatus();
      this.ev.emit('error', {
        silent: silent,
        message: this.lastError.message,
        apiMessage: this.lastError.apiMessage,
        error: pagesError,
      });
      throw pagesError;
    }
  }

  async _fetchApiContent(force) {
    const headers = { Accept: 'application/vnd.github+json' };
    if (this.token) headers.Authorization = 'Bearer ' + this.token;
    if (!force && this.etag) headers['If-None-Match'] = this.etag;

    const res = await fetch(this.contentsUrl + '?ref=' + encodeURIComponent(this.branch), {
      headers: headers,
      cache: 'no-store',
    });
    if (res.status === 304) return { notModified: true };
    if (!res.ok) throw await githubError(res);
    const data = await res.json();
    const raw = fromBase64Utf8(data.content || '');
    const etag = res.headers.get('etag') || '';
    if (etag) this.etag = etag;
    return { raw: raw, sha: data.sha || '' };
  }

  async _fetchPagesCopy() {
    const url = this.localPath + '?t=' + Date.now();
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) {
      const error = new Error('웹 페이지 사본을 불러오지 못했어요. (' + res.status + ')');
      error.status = res.status;
      error.code = 'pages-error';
      throw error;
    }
    return res.text();
  }

  _applyRaw(raw, meta) {
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (err) {
      const error = new Error('data/office.json 형식이 올바르지 않아요.');
      error.code = 'invalid-json';
      throw error;
    }
    const next = parseOfficeFile(parsed);
    const changed = !!meta.force || raw !== this.lastRaw;
    this.state = next;
    this.sha = meta.source === 'api' ? meta.sha || this.sha : '';
    this.lastRaw = raw;
    this.lastLoadedAt = Date.now();
    this.source = meta.source;
    this.status = meta.source === 'pages' ? 'fallback' : 'connected';
    this.lastError = null;
    if (changed) this._broadcast();
    this._emitStatus();
    return changed;
  }

  /* 쓰기 ---------------------------------------------------------- */

  _enqueueWrite(fn) {
    const next = this._writeQueue.then(fn, fn);
    this._writeQueue = next.catch(function () {});
    return next;
  }

  async _deviceTokenErrorIfAny() {
    if (!this.token) throw new AuthRequiredError();
  }

  _mutate(mutator, message) {
    return this._enqueueWrite(async () => {
      await this._deviceTokenErrorIfAny();
      let lastError = null;
      for (let attempt = 0; attempt < 2; attempt += 1) {
        try {
          const remote = await this._fetchForWrite();
          const working = parseOfficeFile(remote.data);
          const result = mutator(working);
          const file = buildOfficeFile(working);
          const raw = JSON.stringify(file, null, 2) + '\n';
          const put = await this._putFile(raw, remote.sha, message);
          this.state = parseOfficeFile(file);
          this.sha = (put && put.content && put.content.sha) || this.sha;
          this.lastRaw = raw;
          this.etag = '';
          this.lastLoadedAt = Date.now();
          this.source = 'api';
          this.status = 'connected';
          this.lastError = null;
          this._broadcast();
          this._emitStatus();
          return result;
        } catch (err) {
          lastError = err;
          const retryable =
            err &&
            (err.status === 409 || (err.status === 422 && /sha/i.test(String(err.message || ''))));
          if (retryable && attempt === 0) continue;
          throw err;
        }
      }
      throw lastError;
    });
  }

  async _fetchForWrite() {
    const res = await fetch(this.contentsUrl + '?ref=' + encodeURIComponent(this.branch), {
      headers: {
        Authorization: 'Bearer ' + this.token,
        Accept: 'application/vnd.github+json',
      },
      cache: 'no-store',
    });
    if (!res.ok) throw await githubError(res);
    const data = await res.json();
    let raw = '';
    try {
      raw = fromBase64Utf8(data.content || '');
    } catch (err) {
      const error = new Error('원격 data/office.json을 해석하지 못했어요.');
      error.code = 'decode-error';
      throw error;
    }
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (err) {
      const error = new Error('원격 data/office.json 형식이 올바르지 않아요.');
      error.code = 'invalid-json';
      throw error;
    }
    return { data: parsed, sha: data.sha || '' };
  }

  async _putFile(raw, sha, message) {
    const payload = {
      message: message || 'office: update data/office.json',
      content: toBase64Utf8(raw),
      branch: this.branch,
    };
    if (sha) payload.sha = sha;
    const res = await fetch(this.contentsUrl, {
      method: 'PUT',
      headers: {
        Authorization: 'Bearer ' + this.token,
        Accept: 'application/vnd.github+json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
      cache: 'no-store',
    });
    if (!res.ok) throw await githubError(res);
    return res.json();
  }

  /* 메모 ---------------------------------------------------------- */

  async addMemo(memo) {
    const item = {
      id: newId(),
      title: str(memo && memo.title),
      body: str(memo && memo.body),
      author: str(memo && memo.author, '이름 없는 피클'),
      pinned: !!(memo && memo.pinned),
      createdAt: Date.now(),
    };
    return this._mutate(
      function (state) {
        if (!state.memos.some((m) => m.id === item.id)) state.memos.push(item);
        return item;
      },
      'office: 메모 추가 — ' + summarize(item.title)
    );
  }

  async setMemoPinned(id, pinned) {
    return this._mutate(
      function (state) {
        const index = state.memos.findIndex((m) => m.id === id);
        if (index === -1) throw itemNotFound('메모');
        state.memos[index] = Object.assign({}, state.memos[index], { pinned: !!pinned });
        return state.memos[index];
      },
      'office: 메모 고정 변경 — ' + id
    );
  }

  async deleteMemo(id) {
    return this._mutate(
      function (state) {
        const before = state.memos.length;
        state.memos = state.memos.filter((m) => m.id !== id);
        if (state.memos.length === before) throw itemNotFound('메모');
        return true;
      },
      'office: 메모 삭제 — ' + id
    );
  }

  /* 할 일 --------------------------------------------------------- */

  async addTodo(todo) {
    const item = {
      id: newId(),
      text: str(todo && (todo.text || todo.title)),
      assignee: str(todo && todo.assignee),
      author: str(todo && todo.author, '이름 없는 피클'),
      done: false,
      createdAt: Date.now(),
      doneAt: 0,
    };
    return this._mutate(
      function (state) {
        if (!state.todos.some((t) => t.id === item.id)) state.todos.push(item);
        return item;
      },
      'office: 할 일 추가 — ' + summarize(item.text)
    );
  }

  async setTodoDone(id, done) {
    return this._mutate(
      function (state) {
        const index = state.todos.findIndex((t) => t.id === id);
        if (index === -1) throw itemNotFound('할 일');
        state.todos[index] = Object.assign({}, state.todos[index], {
          done: !!done,
          doneAt: done ? Date.now() : 0,
        });
        return state.todos[index];
      },
      'office: 할 일 완료 변경 — ' + id
    );
  }

  async deleteTodo(id) {
    return this._mutate(
      function (state) {
        const before = state.todos.length;
        state.todos = state.todos.filter((t) => t.id !== id);
        if (state.todos.length === before) throw itemNotFound('할 일');
        return true;
      },
      'office: 할 일 삭제 — ' + id
    );
  }

  /* 실시간 소식 --------------------------------------------------- */

  async addFeed(entry) {
    const item = {
      id: newId(),
      name: str(entry && entry.name, '이름 없는 피클'),
      status: STATUSES[entry && entry.status] ? entry.status : 'idle',
      message: str(entry && entry.message),
      createdAt: Date.now(),
    };
    return this._mutate(
      function (state) {
        if (!state.feed.some((f) => f.id === item.id)) {
          state.feed = sortByCreatedDesc(state.feed.concat([item])).slice(0, 200);
        }
        return item;
      },
      'office: 소식 남기기 — ' + summarize(item.message)
    );
  }

  /** 접속 상태는 공용 파일에 커밋하지 않고 이 브라우저 화면에서만 유지한다. */
  setPresence(presence) {
    const id = str(presence && presence.id, 'me');
    this.presence = {};
    this.presence[id] = {
      name: str(presence && presence.name, '이름 없는 피클'),
      status: STATUSES[presence && presence.status] ? presence.status : 'idle',
      updatedAt: Date.now(),
    };
    this.ev.emit('presence');
    return Promise.resolve();
  }

  /* AI 팀원 ------------------------------------------------------- */

  async setAgent(agent) {
    const id = (agent && agent.id) || 'ag' + newId().slice(0, 10);
    const incoming = Object.assign({}, agent || {});
    delete incoming.id;
    return this._mutate(
      function (state) {
        const existing = state.agents[id] || {};
        const next = normalizeAgent(Object.assign({}, existing, incoming, { updatedAt: Date.now() }));
        state.agents[id] = next;
        return id;
      },
      'office: 팀원 수정 — ' + (incoming.name || id)
    );
  }

  async removeAgent(id) {
    return this._mutate(
      function (state) {
        if (!state.agents[id]) return false;
        delete state.agents[id];
        return true;
      },
      'office: 팀원 삭제/기본값 복원 — ' + id
    );
  }

  /* 작업 지시 ----------------------------------------------------- */

  async addTask(task) {
    const item = normalizeTask(task || {});
    item.id = newId();
    item.status = 'requested';
    item.updatedAt = 0;
    item.doneAt = 0;
    item.createdAt = Date.now();
    return this._mutate(
      function (state) {
        if (!state.tasks.some((t) => t.id === item.id)) state.tasks.push(item);
        return item;
      },
      'office: 지시 추가 — ' + summarize(item.title)
    );
  }

  async updateTask(id, patch) {
    const now = Date.now();
    return this._mutate(
      function (state) {
        const index = state.tasks.findIndex((t) => t.id === id);
        if (index === -1) throw itemNotFound('지시');
        const current = state.tasks[index];
        const clean = Object.assign({}, patch || {});
        delete clean.id;
        delete clean.createdAt;
        if ('status' in clean) {
          clean.status = normalizeStage(clean.status);
          clean.doneAt = clean.status === 'done' ? now : 0;
        }
        state.tasks[index] = normalizeTask(
          Object.assign({}, current, clean, { id: id, updatedAt: now })
        );
        return state.tasks[index];
      },
      'office: 지시 업데이트 — ' + id
    );
  }

  async deleteTask(id) {
    return this._mutate(
      function (state) {
        const before = state.tasks.length;
        state.tasks = state.tasks.filter((t) => t.id !== id);
        if (state.tasks.length === before) throw itemNotFound('지시');
        return true;
      },
      'office: 지시 삭제 — ' + id
    );
  }

  /* 자료실 -------------------------------------------------------- */

  async addArchive(archive) {
    const item = normalizeArchive(archive || {});
    item.id = newId();
    item.createdAt = Date.now();
    return this._mutate(
      function (state) {
        if (!state.archives.some((a) => a.id === item.id)) state.archives.push(item);
        return item;
      },
      'office: 자료 추가 — ' + summarize(item.title)
    );
  }

  async updateArchive(id, patch) {
    return this._mutate(
      function (state) {
        const index = state.archives.findIndex((a) => a.id === id);
        if (index === -1) throw itemNotFound('자료');
        const clean = normalizeArchive(patch || {});
        const current = state.archives[index];
        state.archives[index] = Object.assign({}, current, {
          title: clean.title,
          category: clean.category,
          date: clean.date,
          summary: clean.summary,
          url: clean.url,
          image: clean.image,
        });
        return state.archives[index];
      },
      'office: 자료 수정 — ' + id
    );
  }

  async deleteArchive(id) {
    return this._mutate(
      function (state) {
        const before = state.archives.length;
        state.archives = state.archives.filter((a) => a.id !== id);
        if (state.archives.length === before) throw itemNotFound('자료');
        return true;
      },
      'office: 자료 삭제 — ' + id
    );
  }
}

function itemNotFound(label) {
  const error = new Error(label + ' 항목을 찾을 수 없어요. 이미 지워졌거나 최신 파일로 바뀌었어요.');
  error.code = 'item-not-found';
  return error;
}

/* ------------------------------------------------------------------ */
/* 팩토리                                                              */
/* ------------------------------------------------------------------ */

export function createStore(options) {
  return new GitHubStore(options || {});
}
