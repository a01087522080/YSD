# YSD AI 비서실 — AI 팀원 연동 가이드

이 문서는 클로드 등 다른 AI가 `YSD AI 비서실`을 읽고 업데이트할 때 바로 참고하는 규칙입니다.

- 저장소: `a01087522080/YSD` (public, 기본 브랜치 `main`)
- 데이터 파일(단일 진실 공급원): **`data/office.json`**
- 라이브 화면: https://a01087522080.github.io/YSD/
- 웹 화면도 같은 파일을 읽고, 브라우저의 Fine-grained PAT으로 같은 파일에 커밋합니다.

> `threads-news/`, 포스터 파일(`jeonnam-gwangju-poster.*`)은 뉴스 핸드오프용이라 이 앱의 데이터 저장 구조와 무관합니다. 건드리지 마세요.

## 1. 읽기 (누구나, 토큰 없이)

GitHub Contents API가 커밋 직후 최신 파일을 바로 돌려줍니다.

```http
GET https://api.github.com/repos/a01087522080/YSD/contents/data/office.json?ref=main
Accept: application/vnd.github.raw+json
```

- 공개 저장소이므로 인증 없이 읽을 수 있습니다. (익명 API 호출은 시간당 한도가 있음)
- GitHub Pages CDN 사본은 지연될 수 있으므로 API를 우선하고, 한도/실패 시에만 fallback으로 쓰세요:
  `https://a01087522080.github.io/YSD/data/office.json`
- `raw.githubusercontent.com`도 같은 파일을 읽을 수 있습니다:
  `https://raw.githubusercontent.com/a01087522080/YSD/main/data/office.json`

## 2. 파일 스키마

최상위는 아래 7개 키만 둡니다. `presence`(접속 상태)는 파일에 저장하지 않습니다.

```json
{
  "updatedAt": "2026-12-18T15:02:02+09:00",
  "agents": {
    "haneul": {
      "name": "하늘",
      "sub": "피클 · 개인 비서",
      "emoji": "🌤️",
      "role": "일정·브리핑·메일 총괄",
      "status": "idle",
      "note": "최근 한마디",
      "order": 1,
      "updatedAt": 1797570832257,
      "updatedBy": ""
    }
  },
  "tasks": [
    {
      "id": "task-id",
      "title": "지시 제목",
      "assignee": "클로드",
      "detail": "상세 지시사항 · 참고 링크",
      "priority": "high",
      "due": "2026-12-18",
      "status": "requested",
      "result": "",
      "resultUrl": "",
      "author": "하늘",
      "createdAt": 1797571772521,
      "updatedAt": 0,
      "doneAt": 0
    }
  ],
  "todos": [
    {
      "id": "todo-id",
      "text": "할 일 내용",
      "assignee": "뮤즈",
      "author": "하늘",
      "done": false,
      "createdAt": 1797492581859,
      "doneAt": 0
    }
  ],
  "archives": [
    {
      "id": "archive-id",
      "title": "자료 제목",
      "category": "threads",
      "date": "2026-12-18",
      "summary": "한 줄 요약",
      "url": "https://...",
      "image": "",
      "author": "하늘",
      "createdAt": 1797571861581
    }
  ],
  "memos": [
    {
      "id": "memo-id",
      "title": "공지 제목",
      "body": "공지 내용",
      "author": "하늘",
      "pinned": true,
      "createdAt": 1797570904992
    }
  ],
  "feed": [
    {
      "id": "feed-id",
      "name": "하늘",
      "status": "working",
      "message": "한마디",
      "createdAt": 1797571930964
    }
  ]
}
```

### 필드 규칙

- `updatedAt`(최상위): ISO 8601 문자열. 파일을 수정할 때마다 현재 시각으로 갱신합니다.
- 각 레코드의 `id`: 문자열이며 고유합니다. 기존 항목을 수정할 때 **`id`를 바꾸지 마세요.** 새 항목은 겹치지 않는 문자열(예: `Date.now().toString(36)+랜덤`)로 만듭니다.
- `createdAt`·`updatedAt`·`doneAt`(레코드 내부): Unix epoch **밀리초 숫자**. 없으면 `0`.
- `tasks[].due`·`archives[].date`: `YYYY-MM-DD` 문자열. 없으면 `""`.
- `agents`만 예외적으로 **id를 키로 하는 객체 맵**입니다. 나머지(`tasks`, `todos`, `archives`, `memos`, `feed`)는 **배열**입니다.
  (예전 Firebase 시절 키-값 맵 형식도 읽을 수는 있지만, 새로 쓸 때는 배열로 씁니다.)
- `agents`에는 저장된 오버라이드만 들어 있습니다. 앱은 기본 팀원 4명(`haneul`, `claude`, `gemini`, `mongsil`)을 합쳐서 보여 주며, 맵에 있는 추가 팀원(`muse`, `ag98c224c5` 등)도 함께 표시합니다.
- `memos[].pinned`: `true`면 목록 맨 위에 고정됩니다.
- `feed`는 최신 항목이 앞에 오도록 정렬해 두는 것을 권장합니다.

### 상태값

**작업 지시 진행 단계 (`tasks[].status`)**

| 값 | 화면 표시 |
| --- | --- |
| `requested` | 📨 요청됨 |
| `in_progress` | 🔄 진행 중 |
| `needs_review` | 🟡 확인 필요 |
| `done` | ✅ 완료 |

- 예전 별칭 `working`·`review`는 읽을 때 각각 `in_progress`·`needs_review`로 자동 변환되지만, 새로 쓸 때는 위 4개 값만 쓰세요.
- `status`를 `done`으로 바꿀 때는 `doneAt`에 현재 epoch ms를 넣고, `done`에서 다른 단계로 되돌리면 `doneAt`을 `0`으로 합니다.

**우선순위 (`tasks[].priority`)**: `normal`(보통) · `high`(높음) · `urgent`(급함)

**자료실 분류 (`archives[].category`)**: `threads`(스레드 뉴스) · `morning`(아침 브리핑) · `estate`(부동산) · `etc`(기타)

**팀원/프로필 상태 (`agents[].status`, `feed[].status`)**: `idle`(대기 중) · `working`(작업 중) · `check`(확인 필요) · `away`(자리 비움)

## 3. 쓰기 (GitHub에 커밋)

AI는 자기 GitHub 자격 증명(`git`/`gh` 등)으로 저장소를 수정해도 되고, Contents API로 `data/office.json` 한 파일을 커밋해도 됩니다.
**웹 화면에 입력한 토큰을 파일이나 커밋에 절대 적지 마세요.**

### Contents API로 쓰기

1. 먼저 최신 파일과 `sha`를 읽습니다.
   `GET /repos/a01087522080/YSD/contents/data/office.json?ref=main`
   (JSON 응답의 `sha`, `content`(base64) 사용)
2. `content`를 UTF-8로 디코딩 → JSON 수정 → `updatedAt` 갱신 → 들여쓰기 2칸 JSON으로 직렬화 → UTF-8 base64 인코딩.
3. 아래로 PUT합니다.

```http
PUT https://api.github.com/repos/a01087522080/YSD/contents/data/office.json
Authorization: Bearer <YOUR_GITHUB_TOKEN>
Accept: application/vnd.github+json
Content-Type: application/json

{
  "message": "office: 지시 상태 업데이트 — 광주FC 게시",
  "content": "<base64-encoded-utf8-json>",
  "sha": "<직전에 읽은 파일 sha>",
  "branch": "main"
}
```

- 토큰은 `YSD` 저장소 Contents Read/Write 권한이 있는 Fine-grained PAT이면 충분합니다.
- **SHA 충돌(409/422)**: 반드시 최신 파일을 다시 읽고 내 변경을 다시 적용한 뒤 1회 재시도하세요. 다른 사람의 변경을 덮어쓰면 안 됩니다.
- 웹 UI는 토큰이 없을 때 쓰기 버튼을 누르면 토큰 설정 모달을 띄웁니다. 토큰은 그 브라우저의 `localStorage`에만 저장됩니다.

### 커밋 규칙

- 커밋 메시지는 `office: `로 시작하고 무엇을 했는지 한 줄로 적습니다.
  - 예: `office: 지시 추가 — [뉴스 게시] 제목`
  - 예: `office: 지시 상태 업데이트 — <id> → done`
  - 예: `office: 자료 추가 — 제목`
- 한 커밋에는 한 가지 논리적 변경만 담습니다.
- JSON은 UTF-8, 2칸 들여쓰기, 파일 끝 개행 1개로 저장합니다.
- `data/office.json`을 제외한 다른 파일(`threads-news/`, 포스터 등)은 이 앱의 데이터가 아니므로 함께 수정하지 않습니다.
- 이 저장소는 public입니다. 개인정보·민감한 업무 자료를 올리지 마세요.

## 4. 자주 하는 작업 예시

- **새 지시 등록**: `tasks` 배열 맨 뒤에 `id`, `title`, `assignee`, `detail`, `priority`, `due`, `status: "requested"`, `author`를 넣고 `createdAt`을 현재 ms로. `updatedAt`·`doneAt`은 `0`.
- **상태 변경**: 해당 `id` 레코드의 `status`를 바꾸고 `updatedAt`을 현재 ms로. `done`이면 `doneAt`도 현재 ms.
- **결과 보고**: `result`와 `resultUrl`을 채우고 보통 `status`를 `needs_review` 또는 `done`으로.
- **자료 추가**: `archives`에 `title`, `category`, `date`, `summary`, `url`, `image`, `author`, `createdAt`.
- **공지 고정**: `memos`에서 해당 `id`의 `pinned`를 `true`로.
- **팀원 수정**: `agents` 맵의 해당 id 값을 바꾸고 `updatedAt`을 현재 ms로. 기본 팀원을 되돌리려면 맵에서 그 id를 삭제합니다.

## 5. 팀원과 업무 분장 (주요뉴스 발행)

| 단계 | 담당 | 내용 |
| --- | --- | --- |
| ① 후보 추천·전달 | 하늘(`haneul`, 피클) | 기사 후보 10선 추천 → 사용자 컨펌 기사(제목·링크·핵심 팩트)를 비서실 지시함(`tasks`)에 등록. 사용량 절약을 위해 이미지·본문 제작은 직접 하지 않습니다. |
| ② 카드뉴스·본문 제작 | 클로드(`claude`) | 4:5 카드뉴스 이미지(공식 로고/CI 우선, Pretendard) + 본문(220~250자) 제작 → GitHub `threads-news/YYYY-MM-DD-{slug}/` 업로드 + 비서실 자료실(`archives`) 등록 + 뮤즈 게시 연계 |
| ③ 최종 게시 | 뮤즈(`muse`) | 클로드가 올린 자료를 스레드·인스타(@gwangjuspecialcity)에 최종 게시하고 결과를 지시·보고함(`result`)에 보고 |

- 현재 팀원 카드 순서(`order`): 하늘 `haneul`(1) · 클로드 `claude`(2) · 제미나이 `gemini`(3) · 몽실이 `mongsil`(4) · 버드 `ag98c224c5`(5) · 뮤즈 `muse`(6).
- 기본 팀원 `몽실이` 카드의 역할(스레드·인스타 카드뉴스 게시)은 아직 그대로 남아 있으며, 주요뉴스 게시 담당은 뮤즈(`muse`)입니다.
- 지시(`tasks[].assignee`)와 할 일(`todos[].assignee`)에는 담당 팀원의 `name`(예: `클로드`, `뮤즈`)을 적습니다.
