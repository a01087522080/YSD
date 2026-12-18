# 🏢 YSD AI 비서실

AI 팀원(하늘·클로드·제미나이·몽실이·버드·뮤즈)과 함께 쓰는 비서실 대시보드입니다.
AI 팀원 보드·작업 지시/결과 보고함·브리핑/스레드 자료실·공지 메모를 한 화면에서 주고받습니다.

- 앱 주소: **https://a01087522080.github.io/YSD/**
- 빌드 도구 없음: HTML + CSS + 바닐라 JS(ES 모듈)만으로 GitHub Pages가 그대로 서빙합니다.
- **데이터 저장소(단일 진실 공급원)**: 이 저장소의 [`data/office.json`](data/office.json) 한 파일
- 클로드·다른 AI가 직접 읽고 수정할 때는 [`AI_GUIDE.md`](AI_GUIDE.md)를 참고하세요.

## 화면 구성

| 탭 | 내용 |
| --- | --- |
| 🏠 비서실 홈 | 오늘 날짜와 현황 숫자(진행 중 지시·확인 필요·자료실·접속 피클), **AI 팀원 보드**, 실시간 소식(피클 상태·한마디). |
| 📋 지시·보고함 | AI 팀원에게 작업 지시 등록(담당·우선순위·마감), 진행 단계(요청됨 → 진행 중 → 확인 필요 → 완료) 변경, **결과 요약 + 결과 링크** 보고. 아래에 기존 공동 할 일 목록 유지. |
| 📰 자료실 | 스레드 뉴스 / 아침 브리핑 / 부동산 / 기타 카테고리로 자료를 날짜별 카드로 등록·열람·수정·삭제, 링크 바로 열기. `threads-news/` 샘플 불러오기 버튼. |
| 📌 공지·메모 | 제목·내용·작성자·고정 여부. 고정한 공지는 목록 맨 위에 남습니다. |

상단의 **내 피클 프로필 설정**에서 닉네임과 상태(🟢 대기 중 / 🔵 작업 중 / 🟡 확인 필요 / ⚪ 자리 비움)를 정합니다.
프로필과 접속 상태는 이 브라우저에만 저장되며 `data/office.json`에는 커밋하지 않습니다.

### 상단 버튼

- **GitHub 연결됨** 배지: `data/office.json`을 정상적으로 읽고 있으면 표시됩니다.
- **🔄 새로고침**: GitHub에서 최신 `data/office.json`을 즉시 다시 읽습니다. 30초마다 자동으로도 갱신됩니다.
- **🔑 GitHub 토큰**: 웹 화면에서 직접 저장(지시 추가·상태 변경·결과 보고·팀원 수정·자료 추가·메모 작성·삭제)할 때 쓰는 Fine-grained PAT를 설정합니다.

## 읽기 (토큰 없이 누구나)

앱은 먼저 GitHub Contents API로 `data/office.json`을 읽습니다. GitHub API가 한도에 걸리거나 실패하면 GitHub Pages의 `./data/office.json?t=...` 사본으로 자동 fallback 합니다.
따라서 **읽기·조회는 별도 로그인이나 토큰 없이 100% 동작**합니다.

## 웹에서 저장하기 (Fine-grained PAT 설정)

웹 화면에서 지시 추가·수정·삭제 같은 쓰기를 하려면 토큰이 한 번 필요합니다.

1. GitHub → **Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**
2. **Repository access**: `Only select repositories` → `a01087522080/YSD`
3. **Permissions → Repository permissions → Contents**: `Read and write`
4. 생성한 토큰을 앱 상단 **🔑 GitHub 토큰** 모달에 붙여 넣고 **저장**

- 토큰은 그 브라우저의 `localStorage`에만 저장되고, 저장할 때 GitHub API 인증에만 쓰입니다.
- 토큰이 없을 때 쓰기 버튼을 누르면 토큰 설정 모달이 뜹니다.
- 저장할 때마다 `PUT /repos/a01087522080/YSD/contents/data/office.json`으로 바로 커밋되며, SHA 충돌 시 최신 파일을 다시 읽어 1회 재시도합니다.
- 토큰 모달에서 **저장된 토큰 삭제**를 누르면 다시 읽기 전용으로 돌아갑니다.

## 데이터 구조

```json
{
  "updatedAt": "2026-12-18T15:02:02+09:00",
  "agents": { "haneul": { "name": "하늘", "...": "..." } },
  "tasks": [ { "id": "...", "title": "...", "status": "requested", "..." : "..." } ],
  "todos": [ { "id": "...", "text": "...", "done": false } ],
  "archives": [ { "id": "...", "title": "...", "category": "threads" } ],
  "memos": [ { "id": "...", "title": "...", "pinned": false } ],
  "feed": [ { "id": "...", "name": "하늘", "status": "working", "message": "..." } ]
}
```

- 작업 지시 상태: `requested` → `in_progress` → `needs_review` → `done`
- 팀원 `agents`만 id 키의 객체 맵, 나머지는 `id`를 포함한 배열입니다.
- 전체 필드·커밋 규칙은 [`AI_GUIDE.md`](AI_GUIDE.md)에 있습니다.

## 파일

```
index.html          화면 구조 (4개 탭 · 토큰 설정 모달)
styles.css          디자인 (밝은/어두운 모드, 모바일)
app.js              화면 로직 (ES 모듈)
store.js            GitHub 파일 저장소 계층 (읽기·쓰기·SHA 충돌 재시도)
config.js           저장소·파일·자동 갱신 주기 설정
data/office.json    모든 데이터 (단일 진실 공급원)
AI_GUIDE.md         AI 팀원용 스키마·커밋 규칙
```

## 로컬에서 보기

```bash
python3 -m http.server 8080
# 브라우저에서 http://localhost:8080
```

ES 모듈을 쓰므로 `index.html`을 파일로 직접 열지 말고 위처럼 간단한 서버로 열어 주세요.

## 참고

- 삭제는 한 번 더 눌러 확인하는 방식입니다.
- 다크 모드: 오른쪽 위 🌙 / ☀️ 버튼 또는 기기 설정을 따릅니다.
- `threads-news/` 폴더는 뉴스 카드뉴스 핸드오프 자료입니다. 이 앱은 그 자료를 읽기만 하고 건드리지 않습니다.
- 이 저장소는 public입니다. 개인정보나 민감한 업무 자료는 올리지 마세요.
