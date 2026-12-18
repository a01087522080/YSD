/**
 * YSD AI 비서실 — 데이터 계층.
 *
 * 같은 인터페이스를 가진 두 가지 저장소를 제공한다.
 *   - LocalStore : localStorage 데모 저장소 (샘플 데이터 포함, 실시간 아님)
 *   - CloudStore : Firebase Realtime Database (여러 피클이 동시에 보는 실시간 저장소)
 *
 * 두 저장소 모두 아래 메서드를 갖는다.
 *   mode, roomName
 *   onMemos(cb) / onTodos(cb) / onFeed(cb) / onPresence(cb)
 *   onAgents(cb) / onTasks(cb) / onArchives(cb)              → 구독 해지 함수 반환
 *   onError(cb)
 *   addMemo({title, body, author, pinned})
 *   setMemoPinned(id, pinned) / deleteMemo(id)
 *   addTodo({text, assignee, author})
 *   setTodoDone(id, done) / deleteTodo(id)
 *   addFeed({name, status, message})
 *   setPresence({id, name, status})
 *   setAgent({id, name, sub, emoji, role, status, note, order}) / removeAgent(id)
 *   addTask({title, assignee, detail, priority, due, author})
 *   updateTask(id, patch) / deleteTask(id)
 *   addArchive({title, category, date, summary, url, image, author})
 *   updateArchive(id, patch) / deleteArchive(id)
 *
 * DB 경로(기존 데이터 호환):
 *   rooms/$room/memos, rooms/$room/todos, rooms/$room/presence   (기존 그대로)
 *   rooms/$room/feed,   rooms/$room/agents, rooms/$room/tasks, rooms/$room/archives
 */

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
  working: { emoji: '🔄', label: '진행 중', order: 1 },
  review: { emoji: '🟡', label: '확인 필요', order: 2 },
  done: { emoji: '✅', label: '완료', order: 3 },
};

export function stageOf(key) {
  return TASK_STAGES[key] || TASK_STAGES.requested;
}

export const TASK_STAGE_KEYS = ['requested', 'working', 'review', 'done'];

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

/** 기본 AI 팀원 4명. 저장된 값이 있으면 그 값으로 덮어쓴다. */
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
    summary: '2027년 1월 1일 이후 혼인신고 부부에 개인별 50만 원. 신청 기간은 혼인신고일로부터 1년.',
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

const FIREBASE_BASE = 'https://www.gstatic.com/firebasejs/10.14.1';
const LS_PREFIX = 'joint-office.v2.';
const LS_LEGACY_PREFIX = 'joint-office.v1.';

/* ------------------------------------------------------------------ */
/* 작은 이벤트 버스                                                     */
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

function normalizeTask(row) {
  const item = row || {};
  return {
    title: str(item.title, '(제목 없음)'),
    assignee: str(item.assignee, '전체'),
    detail: str(item.detail),
    priority: PRIORITIES[item.priority] ? item.priority : 'normal',
    due: str(item.due),
    status: TASK_STAGES[item.status] ? item.status : 'requested',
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
    id: item.id,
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

/* ------------------------------------------------------------------ */
/* 로컬 저장소 (데모)                                                   */
/* ------------------------------------------------------------------ */

function sampleState() {
  const now = Date.now();
  const minute = 60 * 1000;
  const hour = 60 * minute;

  const archives = THREADS_SAMPLES.map(function (sample, index) {
    return {
      id: 'sample-archive-' + (index + 1),
      title: sample.title,
      category: 'threads',
      date: sample.date,
      summary: sample.summary,
      url: 'threads-news/' + sample.slug + '/post.md',
      image: 'threads-news/' + sample.slug + '/image.png',
      author: '몽실이',
      createdAt: now - (index + 1) * hour,
    };
  });

  return {
    memos: [
      {
        id: 'sample-memo-1',
        title: '비서실 문 열었습니다',
        body:
          'AI 팀원들과 함께 쓰는 공용 작업실이에요. 공지는 "중요 공지로 고정"을 켜 두면 맨 위에 남습니다.',
        author: '하늘',
        pinned: true,
        createdAt: now - 3 * hour,
      },
      {
        id: 'sample-memo-2',
        title: '이번 주 같이 볼 것',
        body: '주간 브리핑 형식 점검, 지시 담당 나눠 두기. 급한 건 여기 메모로 남겨 주세요.',
        author: '나래',
        pinned: false,
        createdAt: now - 50 * minute,
      },
    ],
    todos: [
      {
        id: 'sample-todo-1',
        text: '주간 브리핑 형식 맞추기',
        assignee: '하늘',
        author: '하늘',
        done: false,
        createdAt: now - 2 * hour,
        doneAt: 0,
      },
      {
        id: 'sample-todo-2',
        text: '비서실 링크를 다른 피클에게 공유',
        assignee: '나래',
        author: '나래',
        done: true,
        createdAt: now - 5 * hour,
        doneAt: now - 4 * hour,
      },
      {
        id: 'sample-todo-3',
        text: '할 일 목록에 담당 피클 붙여 보기',
        assignee: '',
        author: '나래',
        done: false,
        createdAt: now - 20 * minute,
        doneAt: 0,
      },
    ],
    feed: [
      {
        id: 'sample-feed-1',
        name: '하늘',
        status: 'working',
        message: '브리핑 정리 중이에요. 30분 뒤에 공유할게요.',
        createdAt: now - 18 * minute,
      },
      {
        id: 'sample-feed-2',
        name: '나래',
        status: 'check',
        message: '메모 두 번째 줄 확인 부탁드려요.',
        createdAt: now - 6 * minute,
      },
    ],
    presence: {
      'sample-presence-1': { name: '하늘', status: 'working', updatedAt: now - 18 * minute },
      'sample-presence-2': { name: '나래', status: 'check', updatedAt: now - 6 * minute },
    },
    agents: {},
    tasks: [
      {
        id: 'sample-task-1',
        title: '12월 4주 스레드 카드뉴스 3건 준비',
        assignee: '몽실이',
        detail: '호남권 반도체 산단·혼인지원금·광주 도로계획 후속. 이미지 1장 + 본문 3문단 양식.',
        priority: 'high',
        due: '2026-12-19',
        status: 'working',
        result: '',
        resultUrl: '',
        author: '하늘',
        createdAt: now - 4 * hour,
        updatedAt: now - 40 * minute,
        doneAt: 0,
      },
      {
        id: 'sample-task-2',
        title: '아침 뉴스 브리핑 AI·개발 도구 섹션 정리',
        assignee: '클로드',
        detail: '국내외 AI 도구 소식 3줄 + 링크 2개. 출처 날짜 표기.',
        priority: 'normal',
        due: '2026-12-18',
        status: 'review',
        result: 'AI 도구 3건(모델 공개 2·가격 인하 1) 정리, 링크 2개 첨부 완료.',
        resultUrl: 'https://news.ycombinator.com/',
        author: '하늘',
        createdAt: now - 9 * hour,
        updatedAt: now - 25 * minute,
        doneAt: 0,
      },
      {
        id: 'sample-task-3',
        title: '자료실 탭에 지난주 카드뉴스 5건 옮겨 두기',
        assignee: '전체',
        detail: 'threads-news/ 폴더에 올린 순서대로 등록.',
        priority: 'normal',
        due: '',
        status: 'done',
        result: 'threads-news 5건을 자료실에 등록했어요.',
        resultUrl: 'threads-news/2026-12-17-koreanair-asiana-issue/post.md',
        author: '하늘',
        createdAt: now - 26 * hour,
        updatedAt: now - 20 * hour,
        doneAt: now - 20 * hour,
      },
    ],
    archives: archives,
  };
}

export class LocalStore {
  constructor(options) {
    const opts = options || {};
    this.mode = 'local';
    this.roomId = opts.roomId || 'joint-office';
    this.reason = opts.reason || 'not-configured';
    this.key = LS_PREFIX + this.roomId;
    this.legacyKey = LS_LEGACY_PREFIX + this.roomId;
    this.ev = createEmitter();
    this.state = this._load();
  }

  _readRaw(key) {
    try {
      return window.localStorage.getItem(key);
    } catch (err) {
      console.warn('[AI 비서실] localStorage를 읽을 수 없습니다.', err);
      return null;
    }
  }

  _load() {
    let raw = this._readRaw(this.key);
    if (!raw) {
      // 예전(v1) 저장소에 남아 있던 메모·할 일·상태는 그대로 이어받는다.
      raw = this._readRaw(this.legacyKey);
    }
    if (!raw) {
      const seeded = sampleState();
      this._save(seeded);
      return seeded;
    }
    try {
      const parsed = JSON.parse(raw);
      return {
        memos: Array.isArray(parsed.memos) ? parsed.memos : [],
        todos: Array.isArray(parsed.todos) ? parsed.todos : [],
        feed: Array.isArray(parsed.feed) ? parsed.feed : [],
        presence: parsed.presence && typeof parsed.presence === 'object' ? parsed.presence : {},
        agents: parsed.agents && typeof parsed.agents === 'object' ? parsed.agents : {},
        tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
        archives: Array.isArray(parsed.archives) ? parsed.archives : [],
      };
    } catch (err) {
      console.warn('[AI 비서실] 저장된 데이터가 손상되어 새로 시작합니다.', err);
      const seeded = sampleState();
      this._save(seeded);
      return seeded;
    }
  }

  _save(next) {
    if (next) this.state = next;
    try {
      window.localStorage.setItem(this.key, JSON.stringify(this.state));
    } catch (err) {
      console.warn('[AI 비서실] localStorage에 저장하지 못했습니다.', err);
    }
  }

  _changed(collection) {
    this.ev.emit(collection, this.state[collection]);
  }

  /* 구독 ---------------------------------------------------------- */

  _subscribe(collection, cb) {
    const off = this.ev.on(collection, cb);
    cb(this.state[collection]);
    return off;
  }

  onMemos(cb) {
    return this._subscribe('memos', cb);
  }
  onTodos(cb) {
    return this._subscribe('todos', function (items) {
      cb((items || []).map(normalizeTodo));
    });
  }
  onFeed(cb) {
    return this._subscribe('feed', cb);
  }
  onPresence(cb) {
    return this._subscribe('presence', cb);
  }
  onAgents(cb) {
    return this._subscribe('agents', cb);
  }
  onTasks(cb) {
    return this._subscribe('tasks', cb);
  }
  onArchives(cb) {
    return this._subscribe('archives', cb);
  }
  onError() {
    return function noop() {};
  }

  /* 쓰기 ---------------------------------------------------------- */

  async addMemo(memo) {
    const item = {
      id: newId(),
      title: String(memo.title || '').trim(),
      body: String(memo.body || '').trim(),
      author: String(memo.author || '').trim() || '이름 없는 피클',
      pinned: !!memo.pinned,
      createdAt: Date.now(),
    };
    this.state.memos = this.state.memos.concat([item]);
    this._save();
    this._changed('memos');
    return item;
  }

  async setMemoPinned(id, pinned) {
    this.state.memos = this.state.memos.map(function (m) {
      return m.id === id ? Object.assign({}, m, { pinned: !!pinned }) : m;
    });
    this._save();
    this._changed('memos');
  }

  async deleteMemo(id) {
    this.state.memos = this.state.memos.filter(function (m) {
      return m.id !== id;
    });
    this._save();
    this._changed('memos');
  }

  async addTodo(todo) {
    const item = {
      id: newId(),
      text: String(todo.text || '').trim(),
      assignee: String(todo.assignee || '').trim(),
      author: String(todo.author || '').trim() || '이름 없는 피클',
      done: false,
      createdAt: Date.now(),
      doneAt: 0,
    };
    this.state.todos = this.state.todos.concat([item]);
    this._save();
    this._changed('todos');
    return item;
  }

  async setTodoDone(id, done) {
    const now = Date.now();
    this.state.todos = this.state.todos.map(function (t) {
      return t.id === id
        ? Object.assign({}, t, { done: !!done, doneAt: done ? now : 0 })
        : t;
    });
    this._save();
    this._changed('todos');
  }

  async deleteTodo(id) {
    this.state.todos = this.state.todos.filter(function (t) {
      return t.id !== id;
    });
    this._save();
    this._changed('todos');
  }

  async addFeed(entry) {
    const item = {
      id: newId(),
      name: String(entry.name || '').trim() || '이름 없는 피클',
      status: STATUSES[entry.status] ? entry.status : 'idle',
      message: String(entry.message || '').trim(),
      createdAt: Date.now(),
    };
    this.state.feed = sortByCreatedDesc(this.state.feed.concat([item])).slice(0, 200);
    this._save();
    this._changed('feed');
    return item;
  }

  async setPresence(presence) {
    const id = presence.id;
    const next = Object.assign({}, this.state.presence);
    next[id] = {
      name: String(presence.name || '').trim() || '이름 없는 피클',
      status: STATUSES[presence.status] ? presence.status : 'idle',
      updatedAt: Date.now(),
    };
    this.state.presence = next;
    this._save();
    this._changed('presence');
  }

  async setAgent(agent) {
    const id = agent.id || 'ag' + newId().slice(0, 10);
    const next = Object.assign({}, this.state.agents);
    next[id] = normalizeAgent(Object.assign({}, next[id] || {}, agent, { updatedAt: Date.now() }));
    this.state.agents = next;
    this._save();
    this._changed('agents');
    return id;
  }

  async removeAgent(id) {
    const next = Object.assign({}, this.state.agents);
    delete next[id];
    this.state.agents = next;
    this._save();
    this._changed('agents');
  }

  async addTask(task) {
    const item = Object.assign(normalizeTask(task), {
      id: newId(),
      status: 'requested',
      updatedAt: 0,
      doneAt: 0,
      createdAt: Date.now(),
    });
    this.state.tasks = this.state.tasks.concat([item]);
    this._save();
    this._changed('tasks');
    return item;
  }

  async updateTask(id, patch) {
    const now = Date.now();
    const clean = Object.assign({}, patch, { updatedAt: now });
    if ('status' in patch) clean.doneAt = patch.status === 'done' ? now : 0;
    this.state.tasks = this.state.tasks.map(function (t) {
      return t.id === id ? Object.assign({}, t, clean) : t;
    });
    this._save();
    this._changed('tasks');
  }

  async deleteTask(id) {
    this.state.tasks = this.state.tasks.filter(function (t) {
      return t.id !== id;
    });
    this._save();
    this._changed('tasks');
  }

  async addArchive(archive) {
    const item = Object.assign(normalizeArchive(archive), {
      id: newId(),
      createdAt: Date.now(),
    });
    this.state.archives = this.state.archives.concat([item]);
    this._save();
    this._changed('archives');
    return item;
  }

  async updateArchive(id, patch) {
    const clean = normalizeArchive(Object.assign({}, patch));
    this.state.archives = this.state.archives.map(function (a) {
      return a.id === id
        ? Object.assign({}, a, {
            title: clean.title,
            category: clean.category,
            date: clean.date,
            summary: clean.summary,
            url: clean.url,
            image: clean.image,
          })
        : a;
    });
    this._save();
    this._changed('archives');
  }

  async deleteArchive(id) {
    this.state.archives = this.state.archives.filter(function (a) {
      return a.id !== id;
    });
    this._save();
    this._changed('archives');
  }
}

/* ------------------------------------------------------------------ */
/* Firebase Realtime Database 저장소                                    */
/* ------------------------------------------------------------------ */

class CloudStore {
  constructor(deps) {
    this.mode = 'cloud';
    this.api = deps.api;
    this.db = deps.database;
    this.roomId = deps.roomId;
    this.base = 'rooms/' + deps.roomId;
    this.ev = createEmitter();
    this._presenceHooked = false;
  }

  _ref(path) {
    return this.api.ref(this.db, path);
  }

  onError(cb) {
    return this.ev.on('error', cb);
  }

  _watch(path, event, cb, limit) {
    const target = this._ref(path);
    const watched = limit ? this.api.query(target, this.api.limitToLast(limit)) : target;
    const self = this;
    const unsubscribe = this.api.onValue(
      watched,
      function (snapshot) {
        const value = snapshot.val() || {};
        const items = Object.keys(value).map(function (key) {
          const row = value[key] || {};
          return Object.assign({ id: key }, row);
        });
        self.ev.emit(event, items);
      },
      function (error) {
        console.error('[AI 비서실] DB 구독 오류', path, error);
        self.ev.emit('error', { path: path, error: error });
      }
    );
    const off = this.ev.on(event, cb);
    return function stop() {
      off();
      unsubscribe();
    };
  }

  /** 키-값 그대로 받는 구독 (AI 팀원처럼 id 별 객체를 쓰는 노드) */
  _watchRaw(path, event, cb) {
    const self = this;
    const unsubscribe = this.api.onValue(
      this._ref(path),
      function (snapshot) {
        self.ev.emit(event, snapshot.val() || {});
      },
      function (error) {
        console.error('[AI 비서실] DB 구독 오류', path, error);
        self.ev.emit('error', { path: path, error: error });
      }
    );
    const off = this.ev.on(event, cb);
    return function stop() {
      off();
      unsubscribe();
    };
  }

  onMemos(cb) {
    return this._watch(this.base + '/memos', 'memos', cb);
  }
  onTodos(cb) {
    return this._watch(this.base + '/todos', 'todos', function (items) {
      cb((items || []).map(normalizeTodo));
    });
  }
  onFeed(cb) {
    return this._watch(this.base + '/feed', 'feed', cb, 200);
  }
  onPresence(cb) {
    return this._watchRaw(this.base + '/presence', 'presence', cb);
  }
  onAgents(cb) {
    return this._watchRaw(this.base + '/agents', 'agents', cb);
  }
  onTasks(cb) {
    return this._watch(this.base + '/tasks', 'tasks', cb);
  }
  onArchives(cb) {
    return this._watch(this.base + '/archives', 'archives', cb);
  }

  async addMemo(memo) {
    const item = {
      title: String(memo.title || '').trim(),
      body: String(memo.body || '').trim(),
      author: String(memo.author || '').trim() || '이름 없는 피클',
      pinned: !!memo.pinned,
      createdAt: Date.now(),
    };
    const r = this.api.push(this._ref(this.base + '/memos'));
    await this.api.set(r, item);
    return Object.assign({ id: r.key }, item);
  }

  async setMemoPinned(id, pinned) {
    await this.api.update(this._ref(this.base + '/memos/' + id), { pinned: !!pinned });
  }

  async deleteMemo(id) {
    await this.api.remove(this._ref(this.base + '/memos/' + id));
  }

  async addTodo(todo) {
    const item = {
      text: String(todo.text || '').trim(),
      assignee: String(todo.assignee || '').trim(),
      author: String(todo.author || '').trim() || '이름 없는 피클',
      done: false,
      createdAt: Date.now(),
      doneAt: 0,
    };
    const r = this.api.push(this._ref(this.base + '/todos'));
    await this.api.set(r, item);
    return Object.assign({ id: r.key }, item);
  }

  async setTodoDone(id, done) {
    await this.api.update(this._ref(this.base + '/todos/' + id), {
      done: !!done,
      doneAt: done ? Date.now() : 0,
    });
  }

  async deleteTodo(id) {
    await this.api.remove(this._ref(this.base + '/todos/' + id));
  }

  async addFeed(entry) {
    const item = {
      name: String(entry.name || '').trim() || '이름 없는 피클',
      status: STATUSES[entry.status] ? entry.status : 'idle',
      message: String(entry.message || '').trim(),
      createdAt: Date.now(),
    };
    const r = this.api.push(this._ref(this.base + '/feed'));
    await this.api.set(r, item);
    return Object.assign({ id: r.key }, item);
  }

  async setPresence(presence) {
    const r = this._ref(this.base + '/presence/' + presence.id);
    if (!this._presenceHooked) {
      // 창을 닫거나 연결이 끊기면 내 상태 표시를 지운다.
      this.api.onDisconnect(r).remove();
      this._presenceHooked = true;
    }
    await this.api.set(r, {
      name: String(presence.name || '').trim() || '이름 없는 피클',
      status: STATUSES[presence.status] ? presence.status : 'idle',
      updatedAt: Date.now(),
    });
  }

  async setAgent(agent) {
    const id = agent.id || 'ag' + newId().slice(0, 10);
    const row = normalizeAgent(Object.assign({}, agent, { updatedAt: Date.now() }));
    // normalizeAgent 는 updatedAt 을 살려 두므로 한 번 더 채운다.
    row.updatedAt = Date.now();
    const r = this._ref(this.base + '/agents/' + id);
    await this.api.update(r, row);
    return id;
  }

  async removeAgent(id) {
    await this.api.remove(this._ref(this.base + '/agents/' + id));
  }

  async addTask(task) {
    const item = Object.assign(normalizeTask(task), {
      status: 'requested',
      updatedAt: 0,
      doneAt: 0,
      createdAt: Date.now(),
    });
    const r = this.api.push(this._ref(this.base + '/tasks'));
    await this.api.set(r, item);
    return Object.assign({ id: r.key }, item);
  }

  async updateTask(id, patch) {
    const clean = Object.assign({}, patch, { updatedAt: Date.now() });
    if ('status' in patch) clean.doneAt = patch.status === 'done' ? Date.now() : 0;
    await this.api.update(this._ref(this.base + '/tasks/' + id), clean);
  }

  async deleteTask(id) {
    await this.api.remove(this._ref(this.base + '/tasks/' + id));
  }

  async addArchive(archive) {
    const item = Object.assign(normalizeArchive(archive), { createdAt: Date.now() });
    const r = this.api.push(this._ref(this.base + '/archives'));
    await this.api.set(r, item);
    return Object.assign({ id: r.key }, item);
  }

  async updateArchive(id, patch) {
    const clean = normalizeArchive(patch);
    await this.api.update(this._ref(this.base + '/archives/' + id), {
      title: clean.title,
      category: clean.category,
      date: clean.date,
      summary: clean.summary,
      url: clean.url,
      image: clean.image,
    });
  }

  async deleteArchive(id) {
    await this.api.remove(this._ref(this.base + '/archives/' + id));
  }
}

/* ------------------------------------------------------------------ */
/* 팩토리                                                              */
/* ------------------------------------------------------------------ */

export async function createStore(options) {
  const opts = options || {};
  const roomId = opts.roomId || 'joint-office';

  if (!opts.isConfigured) {
    return new LocalStore({ roomId: roomId, reason: 'not-configured' });
  }

  try {
    const mods = await Promise.all([
      import(FIREBASE_BASE + '/firebase-app.js'),
      import(FIREBASE_BASE + '/firebase-database.js'),
    ]);
    const appMod = mods[0];
    const dbMod = mods[1];
    const app = appMod.initializeApp(opts.firebaseConfig);
    const database = dbMod.getDatabase(app);
    return new CloudStore({ api: dbMod, database: database, roomId: roomId });
  } catch (err) {
    console.error('[AI 비서실] Firebase 연결에 실패해 로컬 모드로 시작합니다.', err);
    return new LocalStore({ roomId: roomId, reason: 'firebase-error' });
  }
}
