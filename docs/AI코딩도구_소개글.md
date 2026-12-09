# AI 코딩 도구 게시판 소개 글 10개 (2026-12-08, 12-09 ㅂ니다체로 고침)

- 게시판마다 3개 + 먼저 올릴 impeccable 1개(10번). 저장소는 GitHub 검색(별 순)에서 직접 고르고, README와 저장소 폴더를 직접 읽고 요약함.
- **본문은 ~ㅂ니다체**(2026-12-09 사용자 결정). 목록 줄의 명사형 항목은 그대로 둠.
- 본문엔 꾸밈 표시 없음. 붙여넣은 뒤 소제목 줄(글마다 6~7줄, 아래 각 글의 "굵게 할 줄")만 손으로 굵게. 코드는 ``` 줄(저장하면 코드 블록으로 보일 것 — 첫 글에서 확인). 본문 안 숫자(스킬 개수 등)는 2026-12-08·09에 저장소에서 직접 센 것.
- 별 수는 게시판이 자동으로 붙이므로 본문에 안 넣음. 아래 표의 별 수는 고를 때 참고용(GitHub 검색 API).
- 올리는 법: 게시판 고르기 → 제목 붙여넣기 → "GitHub 저장소 주소" 칸에 주소 → 본문은 `~~~~` 사이를 그대로 붙여넣기.

| # | 게시판 | 저장소 | 별 | 라이선스 |
|---|---|---|---|---|
| 1 | Agent Skills | anthropics/skills | 205,545 | 폴더마다 Apache-2.0 (저장소 전체 표시 없음) |
| 2 | Agent Skills | obra/superpowers | 334,474 | MIT |
| 3 | Agent Skills | addyosmani/agent-skills | 123,312 | MIT |
| 4 | 규칙·프롬프트 | agentsmd/agents.md | 25,906 | MIT |
| 5 | 규칙·프롬프트 | PatrickJS/awesome-cursorrules | 41,219 | CC0-1.0 |
| 6 | 규칙·프롬프트 | multica-ai/andrej-karpathy-skills | 239,225 | README엔 MIT, LICENSE 파일 없음 |
| 7 | MCP | upstash/context7 | 66,060 | MIT |
| 8 | MCP | github/github-mcp-server | 35,056 | MIT |
| 9 | MCP | microsoft/playwright-mcp | 40,698 | Apache-2.0 |
| 10 | Agent Skills | pbakaus/impeccable | 124,198 (12-09) | Apache-2.0 |

---

## 1. Agent Skills — anthropics/skills

- 게시판: Agent Skills
- 제목: Anthropic 공식 Agent Skills 모음 — 문서·디자인·MCP 만들기 스킬과 SKILL.md 규격
- 저장소 주소: https://github.com/anthropics/skills
- 굵게 할 줄: Anthropic이 직접 공개한 스킬 교본 / 스킬 19개 한눈에 보기 (2026-12-08 기준) / 이런 분께 먼저 권합니다 / Claude Code에 두 줄로 설치하기 / 설치 전에 볼 것: 에이전트가 스크립트를 실행합니다 / 라이선스는 폴더마다 확인

~~~~
Anthropic이 직접 공개한 스킬 교본
Anthropic이 직접 공개한 Agent Skills 저장소입니다.
스킬은 지시문·스크립트·참고 자료를 담은 폴더 하나입니다. 폴더 안 SKILL.md(이름·설명 머리말 + 지시문)를 Claude가 필요할 때 불러 씁니다.
README에 "시연·교육용"이라고 밝혀 두었습니다. Claude 제품 안의 실제 동작과 다를 수 있으니 중요한 작업 전에는 직접 시험해 보시기 바랍니다.

스킬 19개 한눈에 보기 (2026-12-08 기준)
- 문서: docx·pdf·pptx·xlsx(Claude의 파일 만들기 기능 뒤에서 쓰이는 스킬을 공개한 것), doc-coauthoring(문서 함께 쓰기 절차)
- 개발: mcp-builder(MCP 서버 만들기 안내), webapp-testing(Playwright로 로컬 웹앱 점검), web-artifacts-builder(React·Tailwind로 claude.ai 아티팩트 만들기), claude-api(Claude API·SDK 참고), skill-creator(스킬 만들기·고치기·성능 측정)
- 디자인·창작: frontend-design, canvas-design(PNG·PDF 포스터), algorithmic-art(p5.js), theme-factory(테마 10종), slack-gif-creator
- 회사 업무: brand-guidelines, internal-comms(사내 공지 양식)
- 그 밖: academy-guide(Claude Academy 강의 추천), discernment-nudge(중요한 답 뒤에 확인할 점 짚기)
- spec 폴더: Agent Skills 규격 문서
- template 폴더: 새 스킬 틀

이런 분께 먼저 권합니다
- 스킬을 처음 만들어 보는 분: 공식 예시·틀·규격이 한곳에 있습니다.
- Claude Code로 워드·PDF·엑셀·PPT 파일을 다루는 분
- MCP 서버를 직접 만들려는 분(mcp-builder)

Claude Code에 두 줄로 설치하기
Claude Code에서 플러그인 마켓으로 등록한 뒤 묶음 단위로 설치합니다.
```
/plugin marketplace add anthropics/skills
/plugin install document-skills@anthropic-agent-skills
/plugin install example-skills@anthropic-agent-skills
```
설치한 뒤에는 말로 부르면 됩니다. 예: "PDF 스킬로 이 파일의 입력칸 뽑아 줘".
claude.ai 유료 요금제에는 이 예시 스킬들이 이미 들어 있습니다. Claude API에서도 Skills API로 올려 쓸 수 있습니다.
직접 만들 때는 template 폴더를 복사해 SKILL.md의 name(소문자·하이픈)과 description(무엇을·언제 쓰는지)부터 채우면 됩니다.

설치 전에 볼 것: 에이전트가 스크립트를 실행합니다
docx·pdf·pptx·xlsx·skill-creator·mcp-builder 등은 scripts 폴더의 파이썬·JS 스크립트를 에이전트가 직접 실행합니다. 설치하기 전에 폴더 안을 한 번 훑어보시기 바랍니다.

라이선스는 폴더마다 확인
저장소 전체 라이선스 표시는 없습니다. 스킬 폴더마다 LICENSE.txt가 있고, 확인한 18개는 모두 Apache 2.0입니다(doc-coauthoring은 파일이 없습니다).

원문: https://github.com/anthropics/skills
~~~~

---

## 2. Agent Skills — obra/superpowers

- 게시판: Agent Skills
- 제목: Superpowers — 코딩 에이전트에 '질문→설계→계획→TDD→리뷰' 개발 절차를 입히는 스킬 묶음
- 저장소 주소: https://github.com/obra/superpowers
- 굵게 할 줄: 바로 코딩하지 않는 에이전트 만들기 / 아이디어에서 머지까지, 일곱 단계 / 스킬 15개, 세 갈래로 / 이런 고민이 있다면 / 쓰는 도구마다 따로 설치하기 / 설치 전에 알아 둘 세 가지 / 라이선스

~~~~
바로 코딩하지 않는 에이전트 만들기
Jesse Vincent(Prime Radiant)가 만든 스킬 묶음이자 개발 방법론입니다.
에이전트가 바로 코드부터 쓰지 않고, 먼저 무엇을 원하는지 묻고 → 설계를 짧게 나눠 보여 주고 → 승인을 받은 뒤 작은 작업 단위로 계획하고 → 작업마다 하위 에이전트가 구현·검토하는 흐름을 따르게 합니다.
README는 이를 "제안이 아니라 의무 절차"라고 설명합니다. 스킬은 상황에 맞춰 저절로 켜집니다.

아이디어에서 머지까지, 일곱 단계
1. brainstorming: 만들기 전에 질문으로 의도를 끌어내고 설계 문서로 정리
2. using-git-worktrees: 승인 뒤 새 브랜치·작업 폴더 분리, 테스트가 깨끗한지 확인
3. writing-plans: 2~5분짜리 작업으로 쪼갠 계획(파일 경로·코드·확인 방법 포함)
4. subagent-driven-development 또는 executing-plans: 작업마다 새 하위 에이전트 + 검토, 또는 한 세션에서 구현하고 끝에 한 번 검토
5. test-driven-development: 실패하는 테스트 먼저 → 통과하는 최소 코드 → 커밋
6. requesting-code-review: 작업 사이 계획 대비 검토, 심각한 문제면 멈춤
7. finishing-a-development-branch: 테스트 확인 후 머지·PR·보관·버리기 선택

스킬 15개, 세 갈래로
- 테스트·디버깅: test-driven-development, systematic-debugging, verification-before-completion, diagnosing-superpowers(세션이 이상할 때 원인 분석)
- 협업: brainstorming, writing-plans, executing-plans, dispatching-parallel-agents, requesting-code-review, receiving-code-review, using-git-worktrees, finishing-a-development-branch, subagent-driven-development
- 메타: writing-skills(스킬 만들기), using-superpowers(입문)

이런 고민이 있다면
- 에이전트가 멋대로 짐작해서 큰 코드를 쏟아내는 게 고민인 분
- 계획을 세운 뒤 에이전트에게 긴 작업을 맡기고 싶은 분
- 테스트를 먼저 쓰는 습관을 에이전트에게 강제하고 싶은 분

쓰는 도구마다 따로 설치하기
Claude Code(공식 플러그인 마켓):
```
/plugin install superpowers@claude-plugins-official
```
Cursor는 에이전트 채팅에서:
```
/add-plugin superpowers
```
Gemini CLI:
```
gemini extensions install https://github.com/obra/superpowers
```
Codex 앱·CLI, Copilot CLI, OpenCode 등의 설치법은 README에 도구별로 있습니다. 쓰는 도구마다 따로 설치해야 합니다.
설치 확인: 새 세션에서 "리액트 할 일 목록 만들자"라고 했을 때 코드보다 brainstorming이 먼저 켜지면 정상입니다.

설치 전에 알아 둘 세 가지
- Claude Code 플러그인은 세션 시작·초기화·압축 때 셸 스크립트(hooks/session-start)를 실행해 using-superpowers 내용을 넣습니다.
- test-driven-development는 테스트보다 먼저 쓴 코드를 지우게 합니다.
- brainstorming의 선택 기능(시각 도우미)은 만든 곳 웹사이트에서 로고를 불러오며, 이때 Superpowers 버전이 전달됩니다. README에 따르면 프로젝트·프롬프트 내용은 보내지 않습니다. 끄려면 환경 변수 SUPERPOWERS_DISABLE_TELEMETRY를 설정합니다.

라이선스
MIT

원문: https://github.com/obra/superpowers
~~~~

---

## 3. Agent Skills — addyosmani/agent-skills

- 게시판: Agent Skills
- 제목: Addy Osmani의 agent-skills — 스펙부터 배포까지 26개 엔지니어링 스킬과 /spec·/plan 명령
- 저장소 주소: https://github.com/addyosmani/agent-skills
- 굵게 할 줄: 시니어 엔지니어의 작업 순서를 스킬로 / 명령 10개·스킬 26개·검토 역할 5개 / 혼자 만들어도 절차는 회사처럼 / 필요한 스킬만 골라 설치하기 / 설치 전에 볼 것: 내려받아 실행되는 것들 / 라이선스

~~~~
시니어 엔지니어의 작업 순서를 스킬로
Addy Osmani가 정리한 실무 엔지니어링 절차 스킬 묶음입니다.
정의 → 계획 → 구현 → 검증 → 리뷰 → 배포 6단계마다 스킬이 있고, 단계마다 확인 기준(테스트 통과·빌드 결과 등)을 요구합니다.
구글 엔지니어링 문화(Software Engineering at Google, 구글 코드 리뷰 지침)의 개념을 절차 안에 넣었다고 밝히고 있습니다.

명령 10개·스킬 26개·검토 역할 5개
- 명령 10개: /spec · /plan · /build · /test · /constraints · /review · /webperf · /a11y · /code-simplify · /ship
  (/review는 Claude Code 기본 명령과 겹쳐서 /agent-skills:review로 부릅니다)
- 스킬 26개, 단계별 예시
  정의: interview-me(한 번에 한 질문씩 요구사항 캐묻기), idea-refine, spec-driven-development, constraint-driven-development
  계획: planning-and-task-breakdown
  구현: incremental-implementation, test-driven-development, context-engineering, source-driven-development(공식 문서 근거 달기), frontend-ui-engineering, api-and-interface-design 등
  검증: browser-testing-with-devtools, debugging-and-error-recovery
  리뷰: code-review-and-quality, code-simplification, security-and-hardening(OWASP Top 10·비밀값 관리), performance-optimization, accessibility-engineering
  배포: git-workflow-and-versioning, ci-cd-and-automation, shipping-and-launch, observability-and-instrumentation 등
- 검토용 역할 5개: 코드 리뷰어·테스트 엔지니어·보안 감사·웹 성능 감사·접근성 감사
- 체크리스트 7개: 완료 기준·테스트 패턴·보안·성능·접근성·관측·여러 역할 조율
- 스킬마다 "에이전트가 단계를 건너뛸 때 대는 핑계와 반박" 표가 들어 있는 것이 특징입니다.

혼자 만들어도 절차는 회사처럼
- 혼자 만들지만 회사 수준 절차(스펙·리뷰·배포 점검)를 따라 해 보고 싶은 분
- 보안·성능·접근성 점검을 에이전트에게 맡기고 싶은 분
- 필요한 스킬만 골라 쓰고 싶은 분(스킬 하나씩 설치할 수 있습니다)

필요한 스킬만 골라 설치하기
어느 에이전트든 skills CLI로 설치할 수 있습니다(Claude Code·Cursor·Codex·Copilot 등).
```
npx skills add addyosmani/agent-skills
npx skills add addyosmani/agent-skills --list
npx skills add addyosmani/agent-skills --skill code-review-and-quality
```
Claude Code 플러그인 마켓:
```
/plugin marketplace add addyosmani/agent-skills
/plugin install agent-skills@addy-agent-skills
```
SSH 키가 없어 마켓 등록이 실패하면 주소를 https://github.com/addyosmani/agent-skills.git 로 넣으면 됩니다.
스펙이 있으면 /build auto로 계획을 한 번 승인한 뒤 작업 전체를 이어서 실행합니다. 작업마다 테스트·커밋을 하고, 실패하거나 위험한 단계에서는 멈춥니다.
Cursor·Gemini CLI·Windsurf·OpenCode·Copilot·Codex 설정은 저장소 docs 폴더에 도구별 안내가 있습니다.

설치 전에 볼 것: 내려받아 실행되는 것들
- npx skills add는 npm에서 CLI를 내려받아 실행합니다.
- 스킬 안 절차에 명령 실행이 들어 있습니다(예: 접근성 점검의 axe-core·pa11y, 브라우저 점검의 Chrome DevTools MCP). hooks 폴더에도 셸 스크립트가 있습니다.

라이선스
MIT

원문: https://github.com/addyosmani/agent-skills
~~~~

---

## 4. 규칙·프롬프트 — agentsmd/agents.md

- 게시판: 규칙·프롬프트
- 제목: AGENTS.md — 여러 코딩 에이전트가 함께 읽는 '에이전트용 README' 형식
- 저장소 주소: https://github.com/agentsmd/agents.md
- 굵게 할 줄: README는 사람용, AGENTS.md는 에이전트용 / 저장소에 담긴 것과 지원 도구 / 알아 둘 규칙 다섯 가지 (사이트 FAQ 요약) / 여러 에이전트를 오가는 분께 / 오늘 바로 만들어 보기 / 가져다 쓸 때 주의: 적힌 명령은 실행됩니다 / 라이선스

~~~~
README는 사람용, AGENTS.md는 에이전트용
AGENTS.md는 코딩 에이전트에게 프로젝트 사정을 알려 주는 마크다운 파일 하나의 공개 형식입니다. "에이전트용 README"라고 생각하면 됩니다.
사람용 README에는 맞지 않는 내용(빌드·테스트 명령, 코드 규칙, PR 규칙 등)을 정해진 자리에 모아 둡니다.
이 저장소에는 형식 설명과 소개 사이트(https://agents.md) 소스가 들어 있습니다.

저장소에 담긴 것과 지원 도구
- 형식 설명과 짧은 예시 AGENTS.md
- 소개 사이트 Next.js 소스(호환 도구 목록·자주 묻는 질문 포함)
- 사이트 호환 목록에 있는 도구 예: Codex, Cursor, Gemini CLI, Aider, Zed, VS Code, Windsurf, Devin, Jules, Amp, Factory, RooCode, goose, Kilo Code, opencode, Warp, Junie, Augment Code 등

알아 둘 규칙 다섯 가지 (사이트 FAQ 요약)
- 필수 칸이 없습니다. 그냥 마크다운이고 제목은 자유입니다.
- 여러 개가 있으면 고치는 파일에서 가장 가까운 AGENTS.md가 우선합니다. 채팅 지시는 모든 파일보다 우선합니다.
- 테스트 명령을 적어 두면 에이전트가 그 명령을 실행해 보고 실패를 고치려 합니다.
- 모노레포는 패키지마다 AGENTS.md를 따로 둡니다(사이트에 따르면 작성 당시 OpenAI 본 저장소에 88개).
- 기존 AGENT.md는 이름을 바꾸고 심볼릭 링크로 옛 이름을 유지할 수 있습니다.

여러 에이전트를 오가는 분께
- Cursor·Codex·Gemini CLI 등 여러 에이전트를 번갈아 쓰는 분: 지시 파일 하나로 함께 쓸 수 있습니다.
- 에이전트가 매번 빌드·테스트 명령을 헤매는 프로젝트

오늘 바로 만들어 보기
1. 저장소 맨 위에 AGENTS.md를 만듭니다(에이전트에게 "AGENTS.md 초안 써 줘"라고 해도 됩니다).
2. 개발 환경 팁, 테스트 방법, PR·커밋 규칙, 보안 주의, 배포 단계처럼 새 팀원에게 말해 줄 내용을 적습니다.

짧은 예(직접 쓴 것):
```
# AGENTS.md
## 실행
- npm install 후 npm run dev
## 테스트
- 커밋 전에 npm test와 npm run lint 통과
## 규칙
- .env 파일은 읽지도 커밋하지도 않음
- DB 구조를 바꾸면 supabase/schema.sql 맨 아래에 SQL 추가
```
Aider는 .aider.conf.yml에 read: AGENTS.md를, Gemini CLI는 .gemini/settings.json의 context.fileName에 AGENTS.md를 넣으면 읽습니다(사이트 FAQ).

가져다 쓸 때 주의: 적힌 명령은 실행됩니다
AGENTS.md 자체는 글 파일이지만, 적어 둔 명령은 에이전트가 실제로 실행합니다. 남이 만든 AGENTS.md를 가져올 때는 명령 줄부터 확인하시기 바랍니다.

라이선스
MIT (Copyright OpenAI)

원문: https://github.com/agentsmd/agents.md
~~~~

---

## 5. 규칙·프롬프트 — PatrickJS/awesome-cursorrules

- 게시판: 규칙·프롬프트
- 제목: awesome-cursorrules — 프레임워크별 Cursor 규칙(.mdc) 200여 개 모음
- 저장소 주소: https://github.com/PatrickJS/awesome-cursorrules
- 굵게 할 줄: Cursor에게 프로젝트 규칙을 미리 알려 주기 / 규칙 214개, 분류 13개 / 같은 지적을 반복하고 있다면 / 네 단계로 적용하기 / 쓰기 전에 버전부터 확인 / 라이선스

~~~~
Cursor에게 프로젝트 규칙을 미리 알려 주기
Cursor 프로젝트 규칙(.cursor/rules/ 안의 .mdc 파일)을 프레임워크·언어·용도별로 모은 저장소입니다.
규칙 파일은 이 프로젝트에서 어떤 라이브러리를 쓰고, 이름·구조를 어떻게 하고, 무엇을 피할지 Cursor에게 미리 알려 주는 글입니다.

규칙 214개, 분류 13개
- README 규칙 목록의 링크 214개(2026-12-08에 셈), 규칙 파일은 rules 폴더
- 분류 13개: 프런트엔드, 백엔드·풀스택, 모바일, 게임·그래픽, CSS, 상태 관리, DB·API, 테스트, 호스팅·배포, 빌드 도구, 언어별, 보안, 문서
- 바이브 코딩에 쓸 만한 예
  - Next.js 15 + Supabase 보안 규칙: getSession 대신 getUser, RLS 빠뜨림, Stripe 키 노출 등 AI가 자주 틀리는 27가지
  - DevSecOps·AppSec: 비밀값 처리·의존성 관리·인증·권한·보안 테스트
  - Next.js·React·Vue·Flutter·Android 등 조합별 규칙 다수
- 다른 규칙 모음 사이트 링크: cursor.directory, CursorList

같은 지적을 반복하고 있다면
- Cursor를 쓰는데 매번 같은 지적(라이브러리 버전·폴더 구조)을 반복하는 분
- 내 프로젝트 규칙을 처음 쓰려는데 남의 예시가 필요한 분

네 단계로 적용하기
1. README 목록에서 내 기술 조합에 맞는 .mdc 파일을 고릅니다.
2. 프로젝트에 .cursor/rules/ 폴더를 만듭니다.
3. 고른 .mdc 파일을 그 폴더에 복사합니다.
4. 내 프로젝트에 맞게 고칩니다.

.mdc 파일 맨 위 머리말 형식:
```
---
description: 이 규칙이 무엇을 돕는지 한 줄
globs: **/*.ts, **/*.tsx
alwaysApply: false
---
```
globs는 어떤 파일을 다룰 때 규칙을 붙일지 정합니다. alwaysApply: true는 모든 요청에 붙으므로 꼭 필요한 공통 규칙에만 씁니다.

쓰기 전에 버전부터 확인
여러 사람이 올린 규칙이라 대상 버전(예: Next.js 14와 15)이 섞여 있습니다. 내 프로젝트 버전과 맞는지 보고 쓰시기 바랍니다. 실행 파일은 없고 글 파일만 있습니다.

라이선스
CC0-1.0 (저작권 포기, 자유 이용)

원문: https://github.com/PatrickJS/awesome-cursorrules
~~~~

---

## 6. 규칙·프롬프트 — multica-ai/andrej-karpathy-skills

- 게시판: 규칙·프롬프트
- 제목: Karpathy 관찰에서 나온 CLAUDE.md 한 장 — 짐작·과잉 설계·엉뚱한 수정 줄이는 4원칙
- 저장소 주소: https://github.com/multica-ai/andrej-karpathy-skills
- 굵게 할 줄: Karpathy가 짚은 LLM 코딩의 네 가지 버릇 / CLAUDE.md에 담긴 원칙 4개 / 변경 내용이 자꾸 지저분해진다면 / 플러그인으로, 또는 파일 한 장으로 / 받기 전에 알아 둘 것 / 라이선스 표기가 애매한 점

~~~~
Karpathy가 짚은 LLM 코딩의 네 가지 버릇
Andrej Karpathy가 X에 올린 "LLM 코딩의 흔한 실수" 관찰을 바탕으로 만든 CLAUDE.md 파일 하나입니다.
지적된 문제는 혼자 짐작하고 확인 없이 진행하기, 헷갈려도 묻지 않기, 100줄이면 될 것을 1000줄로 부풀리기, 요청과 상관없는 코드·주석 건드리기입니다.
Karpathy 본인 저장소가 아니라 다른 개발자가 정리한 것입니다.

CLAUDE.md에 담긴 원칙 4개
1. 코딩 전에 생각: 가정은 밝히고, 해석이 여럿이면 혼자 고르지 말고 보여 주고, 헷갈리면 멈추고 질문
2. 단순함 먼저: 요청하지 않은 기능·한 번 쓰는 추상화·불필요한 설정 금지. 200줄이 50줄이 될 수 있으면 다시 쓰기
3. 필요한 곳만 수정: 옆 코드 "개선" 금지, 기존 스타일 따르기, 내 변경으로 안 쓰게 된 것만 정리
4. 목표로 일하기: "버그 고쳐"를 "재현 테스트 작성 → 통과"처럼 확인 가능한 목표로 바꾸고 될 때까지 반복
- Cursor용 규칙 파일(.cursor/rules/karpathy-guidelines.mdc)도 함께 들어 있습니다.

변경 내용이 자꾸 지저분해진다면
- 에이전트가 시키지 않은 곳까지 고쳐서 변경 내용이 지저분해지는 분
- 짧은 CLAUDE.md 하나로 시작하고 싶은 분
- README 스스로 "속도보다 신중함 쪽"이라고 밝힙니다. 오타 수정 같은 작은 일에는 덜 엄격하게 써도 된다고 합니다.

플러그인으로, 또는 파일 한 장으로
Claude Code 플러그인:
```
/plugin marketplace add forrestchang/andrej-karpathy-skills
/plugin install andrej-karpathy-skills@karpathy-skills
```
프로젝트마다 CLAUDE.md로 받기:
```
curl -o CLAUDE.md https://raw.githubusercontent.com/forrestchang/andrej-karpathy-skills/main/CLAUDE.md
```
이미 CLAUDE.md가 있으면 덮어쓰지 말고 아래에 이어 붙입니다.
```
curl https://raw.githubusercontent.com/forrestchang/andrej-karpathy-skills/main/CLAUDE.md >> CLAUDE.md
```
README의 명령은 옛 주소(forrestchang)를 씁니다. 지금 저장소 주소는 multica-ai/andrej-karpathy-skills이고, 옛 주소로 파일 받기도 2026-12-08에 되는 것을 확인했습니다.
잘 듣는지 보는 법(README): 변경 내용에 요청한 것만 있고, 처음부터 코드가 단순하고, 구현 전에 질문이 먼저 나오면 됩니다.

받기 전에 알아 둘 것
curl 명령은 글 파일 하나를 내려받기만 합니다. 받은 뒤 내용을 한 번 읽어 보시기 바랍니다.

라이선스 표기가 애매한 점
README에 MIT라고 적혀 있습니다. 저장소에 LICENSE 파일은 없습니다(GitHub 라이선스 표시도 없음).

원문: https://github.com/multica-ai/andrej-karpathy-skills
~~~~

---

## 7. MCP — upstash/context7

- 게시판: MCP
- 제목: Context7 MCP — 라이브러리 최신 문서를 코딩 에이전트에 바로 넣어 주는 서버
- 저장소 주소: https://github.com/upstash/context7
- 굵게 할 줄: 에이전트의 옛 지식을 최신 문서로 바꾸기 / 어떤 권한을 쓰나 / 도구는 단 두 개 / 없는 함수에 속아 본 분께 / 명령 한 줄로 설정하고 'use context7' / 질문이 바깥 서버로 간다는 점 / 라이선스

~~~~
에이전트의 옛 지식을 최신 문서로 바꾸기
에이전트가 옛 학습 자료 때문에 이미 없어진 API나 옛 버전 코드를 쓰는 문제를 줄이는 도구입니다(Upstash).
질문에 맞는 라이브러리의 최신·버전별 문서와 예제 코드를 Context7 서버에서 찾아 에이전트 대화에 넣어 줍니다.
MCP 서버로 붙이는 방식과, MCP 없이 ctx7 CLI + 스킬로 쓰는 방식이 있습니다.

어떤 권한을 쓰나
네트워크: 질문 내용과 라이브러리 이름을 Context7 서버(context7.com)로 보냅니다. 계정: API 키(OAuth 로그인으로 발급)를 씁니다. MCP 도구는 문서 조회 2개뿐이라 내 파일을 읽거나 쓰지 않습니다.

도구는 단 두 개
- MCP 도구 2개
  resolve-library-id: 라이브러리 이름 → Context7 ID(예: /vercel/next.js)
  query-docs: ID와 질문으로 문서 조회(언어를 주면 그 언어 예제 먼저)
- CLI 명령: ctx7 library, ctx7 docs
- 패키지: MCP 서버, CLI, TypeScript SDK, Vercel AI SDK 도구 등
- 이 저장소에는 MCP 서버 소스만 있습니다. 문서 수집·분석 서버는 비공개입니다.

없는 함수에 속아 본 분께
- Next.js·Supabase처럼 자주 바뀌는 라이브러리로 만드는 분
- 에이전트가 없는 함수를 지어내서 고생한 분

명령 한 줄로 설정하고 'use context7'
한 번에 설정합니다(Node.js 22.13 이상).
```
npx ctx7 setup
```
OAuth 로그인 → API 키 발급 → 스킬 또는 MCP 설정까지 자동으로 합니다. 특정 도구만 고르려면 --cursor, --claude, --opencode를 붙입니다. 지울 때는 npx ctx7 remove를 씁니다.
직접 붙이려면 MCP 주소 https://mcp.context7.com/mcp 에 헤더 Authorization: Bearer 내_API_키를 넣습니다.
쓰는 법: 질문 끝에 "use context7"을 붙입니다. 라이브러리를 알면 "use library /supabase/supabase"처럼 ID를 바로 쓰고, 버전은 "Next.js 16"처럼 질문에 적으면 맞춰 줍니다.
늘 쓰게 하려면 CLAUDE.md나 Cursor 규칙에 "라이브러리 문서가 필요하면 항상 Context7을 쓸 것" 한 줄을 넣습니다.

질문이 바깥 서버로 간다는 점
- npx ctx7은 npm에서 CLI를 내려받아 실행하고 에이전트 설정 파일을 만듭니다.
- 문서는 여러 사람이 등록한 것이라 정확성·안전을 보장하지 않는다고 README에 적혀 있습니다. 이상한 내용은 사이트의 신고 단추로 알리면 됩니다.
- 회사 코드 내용을 질문에 그대로 넣으면 그 질문이 바깥 서버로 갑니다.

라이선스
MIT (이 저장소의 MCP 서버 소스)

원문: https://github.com/upstash/context7
~~~~

---

## 8. MCP — github/github-mcp-server

- 게시판: MCP
- 제목: GitHub 공식 MCP 서버 — 이슈·PR·Actions·코드 검색을 에이전트 대화로
- 저장소 주소: https://github.com/github/github-mcp-server
- 굵게 할 줄: 에이전트 대화에서 GitHub 다루기 / 어떤 권한을 쓰나 / 도구 묶음과 안전 모드 / PR·이슈 정리를 맡기고 싶다면 / 원격 서버로 빠르게, Docker로 내 PC에서 / 토큰과 남의 저장소 글 조심하기 / 라이선스

~~~~
에이전트 대화에서 GitHub 다루기
GitHub가 직접 만든 MCP 서버입니다. 에이전트가 저장소 코드 읽기·검색, 이슈·PR 만들기와 수정, Actions 실행 결과 확인, 보안 경고 확인 등을 할 수 있게 합니다.
GitHub가 운영하는 원격 서버(설치 없이 주소만)와 내 PC에서 돌리는 로컬 서버(Docker) 두 가지가 있습니다.

어떤 권한을 쓰나
계정 연결: 내 GitHub 계정(OAuth 로그인 또는 개인 액세스 토큰)을 씁니다. 네트워크: GitHub API에 접속합니다. 토큰이 허락한 범위 안에서 읽기와 쓰기(이슈·PR 생성·수정 등)를 하며, 읽기 전용 모드가 있습니다.

도구 묶음과 안전 모드
- 기본으로 켜진 도구 묶음: context(지금 사용자 정보), repos, issues, pull_requests, users
- 켜서 쓰는 묶음: actions, code_security(코드 스캔), dependabot, secret_protection(비밀값 스캔), discussions, gists, notifications, projects, labels, orgs, stargazers 등
- 원격 서버에만 있는 것: copilot, copilot_spaces, GitHub 도움말 검색
- 모드: --read-only(읽기만), --lockdown-mode(공개 저장소에서 쓰기 권한 없는 사람이 쓴 이슈·댓글을 거름 — 프롬프트 주입을 줄이는 장치이며 권한 경계는 아님)

PR·이슈 정리를 맡기고 싶다면
- "이 PR 리뷰 댓글 정리해 줘", "실패한 Actions 원인 봐 줘"를 에이전트에게 맡기고 싶은 분
- 이슈 정리·라벨 달기를 자동으로 하고 싶은 분

원격 서버로 빠르게, Docker로 내 PC에서
Claude Code에서 원격 서버를 쓰려면(Claude Code 2.1.1 이상) 터미널에서 실행합니다.
```
claude mcp add-json github '{"type":"http","url":"https://api.githubcopilot.com/mcp","headers":{"Authorization":"Bearer YOUR_GITHUB_PAT"}}'
```
그다음 Claude Code를 다시 켜고 claude mcp list로 확인합니다.
로컬 서버(Docker 필요):
```
docker run -i --rm -e GITHUB_PERSONAL_ACCESS_TOKEN ghcr.io/github/github-mcp-server
```
읽기만 시키려면 Docker에 -e GITHUB_READ_ONLY=1을 붙이고, 도구 묶음은 GITHUB_TOOLSETS="default,actions"처럼 고릅니다.
VS Code·Cursor·Windsurf·Zed·Gemini CLI 등 도구별 설치 안내는 저장소 docs/installation-guides에 있습니다.

토큰과 남의 저장소 글 조심하기
- 로컬 방식은 Docker 이미지(ghcr.io/github/github-mcp-server)를 내려받아 실행합니다.
- 토큰은 필요한 권한만 주고, 설정 파일에 그대로 적지 말고 환경 변수나 .env(.gitignore에 추가)로 관리하시기 바랍니다. README가 권하는 내용이기도 합니다.
- 공개 저장소의 이슈·PR 글에 에이전트를 속이는 지시가 숨어 있을 수 있습니다. 남의 저장소를 다룰 때는 읽기 전용·lockdown 모드를 고려하시기 바랍니다.

라이선스
MIT

원문: https://github.com/github/github-mcp-server
~~~~

---

## 9. MCP — microsoft/playwright-mcp

- 게시판: MCP
- 제목: Playwright MCP — 에이전트가 실제 브라우저를 열어 클릭·입력·확인하는 서버(Microsoft)
- 저장소 주소: https://github.com/microsoft/playwright-mcp
- 굵게 할 줄: 에이전트에게 브라우저를 쥐여 주기 / 어떤 권한을 쓰나 / 클릭부터 네트워크 확인까지 / 고친 화면, 눌러 보는 것까지 맡기기 / Claude Code에 한 줄로 붙이기 / 보안 장치가 아니라는 점 / 라이선스

~~~~
에이전트에게 브라우저를 쥐여 주기
Microsoft의 Playwright로 브라우저를 조작하는 MCP 서버입니다.
화면 사진 대신 접근성 트리(버튼·입력칸 같은 구조 정보)를 읽어서 움직이므로 이미지 인식 모델이 필요 없습니다.
내가 만든 웹앱을 에이전트가 직접 열어 보고 눌러 보며 확인하게 할 때 씁니다.

어떤 권한을 쓰나
내 PC에서 브라우저를 실행합니다. 네트워크: 기본값은 모든 사이트에 접속할 수 있습니다. 파일: 기본은 작업 폴더 안만 다룹니다(--allow-unrestricted-file-access로 넓힘). 로그인 정보: 기본 프로필이 디스크에 남아 로그인 상태가 유지됩니다.

클릭부터 네트워크 확인까지
- 브라우저 도구: 페이지 이동·뒤로, 클릭·마우스 올리기·끌어 놓기, 입력·폼 채우기, 파일 올리기, 대화상자 처리, 콘솔 메시지·네트워크 요청 보기, 스크린샷, 자바스크립트 실행 등
- 추가 기능(--caps): vision(화면 좌표 클릭), pdf, devtools
- 프로필 3가지: 지속 프로필(기본), --isolated(메모리에만, 닫으면 사라짐), 브라우저 확장으로 지금 쓰는 크롬 탭에 연결
- Docker 이미지(헤드리스 크로미움)

고친 화면, 눌러 보는 것까지 맡기기
- 에이전트가 고친 화면이 실제로 되는지 확인까지 맡기고 싶은 분
- 반복되는 웹 작업(폼 입력·자료 모으기)을 대화로 시키고 싶은 분
- README에 따르면 코딩 에이전트에는 같은 팀의 CLI + 스킬 방식(microsoft/playwright-cli)이 토큰을 덜 씁니다. MCP는 상태를 오래 들고 가는 탐색·자동화에 맞습니다.

Claude Code에 한 줄로 붙이기
Node.js 20 이상이 필요합니다. Claude Code:
```
claude mcp add playwright npx @playwright/mcp@latest
```
대부분의 도구에 쓰는 표준 설정:
```
{
  "mcpServers": {
    "playwright": {
      "command": "npx",
      "args": ["@playwright/mcp@latest"]
    }
  }
}
```
로그인 정보를 남기지 않으려면 args에 "--isolated"를 추가합니다. 접속할 곳을 좁히려면 --allowed-origins를 씁니다.

보안 장치가 아니라는 점
- npx로 npm 패키지를 내려받아 실행하고, 내 PC에 브라우저를 띄웁니다.
- README에 "보안 경계가 아님"이라고 적혀 있습니다. --allowed-origins·--blocked-origins도 보안 장치가 아니며 리디렉션은 막지 못합니다.
- 기본 프로필에는 로그인 상태가 저장됩니다. 중요한 계정으로 로그인한 채 낯선 사이트 작업을 시키지 마시기 바랍니다.

라이선스
Apache 2.0

원문: https://github.com/microsoft/playwright-mcp
~~~~

---

## 10. Agent Skills — pbakaus/impeccable (먼저 올릴 글, 2026-12-09 추가)

- 게시판: Agent Skills
- 제목: Impeccable — AI가 만든 화면의 '뻔한 티'를 잡고 다듬는 디자인 스킬과 검사기
- 저장소 주소: https://github.com/pbakaus/impeccable
- 굵게 할 줄: AI 화면의 '어디서 본 듯한' 느낌 걷어 내기 / 명령 24개와 검사 규칙 62개 / 디자인을 말로 고치고 싶은 분께 / 설치 한 줄, 컴포넌트 하나부터 / 훅·live 모드·사용 기록, 미리 알아 둘 것 / 라이선스

~~~~
AI 화면의 '어디서 본 듯한' 느낌 걷어 내기
Paul Bakaus가 만든 코딩 에이전트용 디자인 스킬입니다.
에이전트에게 아무 지시 없이 화면을 맡기면 자주 나오는 모양(어디에나 Inter 글꼴, 보라→파랑 그라데이션, 카드 속 카드, 색 바탕 위 회색 글자, 제목마다 둥근 아이콘 칸)을 잡아내고, "더 과감하게"·"더 차분하게" 같은 요청을 정해진 절차로 바꿔 줍니다.
Anthropic 공식 frontend-design 스킬에서 출발했다고 README에 밝히고 있습니다.
README에 따르면 새 화면을 만들 때보다 이미 있는 화면을 고쳐 나갈 때 가장 강하며, 컴포넌트 하나부터 시작하기를 권합니다.

명령 24개와 검사 규칙 62개
- 명령 24개 (/impeccable 명령 대상)
  방향 잡기: bolder(과감하게), quieter(차분하게), distill(덜어 내기), colorize(색 넣기), typeset(글꼴·위계·크기), layout(간격·리듬), animate(전환·반응), delight(개성), overdrive(셰이더·물리 효과)
  검토: critique(사용성 기준 점수와 고칠 순서), audit(접근성·성능·테마·반응형, P0~P3 등급)
  마무리: polish, harden(오류·다국어·넘침·예외 상황), clarify(문구), adapt(화면 크기·기기), optimize(로딩·렌더링), onboard(첫 사용·빈 화면)
  실시간: live(브라우저에서 요소를 골라 변형안을 바꿔 보고 고른 것을 소스에 반영), generate
  준비: shape(코드 전 UX 계획), init(PRODUCT.md 작성), document(DESIGN.md 작성), extract(반복 패턴을 디자인 시스템으로)
  24번째 craft는 옛 이름입니다.
- 뻔한 티 검사기: 규칙 62개. LLM·API 키 없이 같은 입력이면 같은 결과를 냅니다. 좁은 여백·제목 단계 건너뛰기 같은 품질 문제도 잡습니다.
- 디자인 훅: 에이전트가 고친 UI 파일을 매번 검사해 작업을 끝내기 전에 결과를 돌려줍니다(Claude Code·Cursor·Codex·Copilot 등).
- 크롬 확장: 아무 페이지 위에 같은 검사 결과를 겹쳐 보여 줍니다.
- iOS·Android 대응: PRODUCT.md의 Platform을 ios·android·adaptive로 두면 Apple HIG·Material 3 기준으로 검토합니다.

디자인을 말로 고치고 싶은 분께
- AI로 만든 화면이 "어디서 본 듯한" 느낌이라 고민인 분
- 디자인 감각보다 말로 방향을 주고 싶은 분(bolder·quieter처럼 이름 붙은 요청)
- 배포 전에 접근성·반응형 점검을 한 번 돌리고 싶은 분

설치 한 줄, 컴포넌트 하나부터
프로젝트 맨 위 폴더에서 실행합니다(계정 필요 없음).
```
npx impeccable install
```
설치기가 쓰는 코딩 도구를 찾아 스킬을 넣고, 지원하는 도구라면 디자인 훅 설치 여부도 묻습니다. 설치 뒤 도구를 다시 켜고 에이전트에서 씁니다.
```
/impeccable init
/impeccable critique the pricing cards
/impeccable polish settings
```
Codex에서는 /impeccable 대신 $impeccable을 씁니다.
Claude Code 플러그인으로 설치하려면 /plugin marketplace add pbakaus/impeccable 후 /plugin에서 설치합니다.
Node 없이 쓰려면 impeccable.style에서 도구별 ZIP을 받아 skills/impeccable 폴더를 복사합니다(이 방법은 훅이 없습니다).
에이전트 없이 터미널·CI에서 검사만 할 수도 있습니다.
```
npx impeccable detect src/
npx impeccable detect http://localhost:5173
```

훅·live 모드·사용 기록, 미리 알아 둘 것
- npx impeccable은 npm에서 CLI를 내려받아 실행합니다. 스킬은 함께 들어 있는 엔진 실행 파일을 쓰거나, 한 번 ~/.impeccable/bin/ 으로 내려받습니다.
- README 경고: Claude Code에 설치된 훅은 에이전트 명령을 거절해도 실행되므로, 첫 수정 때 엔진을 내려받을 수 있습니다. 지켜보지 않고 돌릴 때는 설치된 훅을 먼저 확인하시기 바랍니다.
- live 모드는 내 PC의 작업 폴더에서만 쓰라고 안내합니다. 문구 수정을 적용할 때 package.json의 impeccable:manual-edit-validate 스크립트를 내 권한으로 실행하므로, 낯선 저장소에서는 그 스크립트부터 확인하시기 바랍니다.
- 사용 기록 전송: 새 디자인을 시작할 때 impeccable.style에서 시각 방향 목록을 받고, 켜 두면 어떤 방향을 보여 주고 골랐는지 익명으로 기록합니다. 프로젝트 이름·파일·코드·PRODUCT.md는 보내지 않는다고 적혀 있습니다. 끄려면 npx impeccable telemetry off 또는 DO_NOT_TRACK=1을 씁니다.
- 작업 파일은 .impeccable/ 폴더에 생깁니다. README에 .gitignore에 넣을 목록이 있습니다.

라이선스
Apache 2.0 (iOS·Android 참고 문서는 platform-design-skills(MIT)를 다듬은 것이고, 크롬 확장 글꼴은 OFL 1.1입니다)

원문: https://github.com/pbakaus/impeccable
~~~~
