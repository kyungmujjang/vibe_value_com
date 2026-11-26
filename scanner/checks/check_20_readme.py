"""점검 항목 20: 설명서(README)·실행 방법 없음. **⑤ 저장소 전체에서만** (④ 붙여넣기는 미점검).

실패 조건 (CLAUDE.md): README 없음 또는 실행 방법 없음.
1. 저장소 맨 위의 README(README, README.md, README.txt, README.rst…, 대소문자 무관)를 찾는다. 하위 폴더 README는 인정하지 않는다.
2. 실행 방법 단서가 하나라도 있으면 통과:
   - 설치·실행 명령: `npm install`·`npm run`·`npm start`·`yarn`·`pnpm`·`npx`·`bun`·`pip install`·`python …`·`node …`·`uvicorn`·`streamlit run`·`docker`
   - 실행·설치·배포 방법 제목·문구: 실행·설치·사용법·시작하기·배포, Getting Started·Usage·Install·Run·Setup·Deploy·Vercel
   배포 방법도 인정한다: 바이브 코딩 웹앱은 "Vercel에 이렇게 올린다"가 곧 다른 사람이 돌려 보는 방법이라서 (정답지 1~5·7호).
3. 비어 있는 README(제목 한 줄뿐 등)는 단서가 없으므로 실패.
"""
from __future__ import annotations

import re
from pathlib import PurePosixPath

from scanner.code_input import CodeInput
from scanner.result import CheckResult, Status

ITEM_ID = 20
NOT_COMPLETE = "붙여 넣은 파일만으로는 저장소에 README가 없는지 알 수 없어 미점검 (GitHub 저장소 연결 시 점검)"

_README = re.compile(r"(?i)^readme(?:\.(?:md|markdown|txt|rst|adoc))?$")
_RUN_HINT = re.compile(
    r"(?im)\b(?:npm\s+(?:i|install|ci|run|start)|yarn(?:\s+\w+)?|pnpm\s+\w+|npx\s+\S+|bun\s+(?:install|run|dev)|"
    r"pip3?\s+install|python3?\s+\S+\.py|python3?\s+-m\s+\S+|node\s+\S+\.m?js|uvicorn\s+\S+|streamlit\s+run|docker(?:\s+compose)?\s+\w+)"
    r"|(?:실행|설치|사용\s*법|사용\s*방법|시작하기|배포)"
    r"|\b(?:getting\s+started|usage|install(?:ation)?|how\s+to\s+run|run(?:ning)?\s+locally|setup|deploy(?:ment)?|vercel|netlify)\b"
)


def find_readme(code: CodeInput):
    tops = [f for f in code.files if len(PurePosixPath(f.path).parts) == 1 and _README.match(f.name)]
    return sorted(tops, key=lambda f: (not f.name.lower().endswith(".md"), f.path))[0] if tops else None


def check(code: CodeInput, **_: object) -> CheckResult:
    if not code.complete:
        return CheckResult(ITEM_ID, Status.NOT_CHECKED, [NOT_COMPLETE])
    readme = find_readme(code)
    if readme is None:
        nested = [f.path for f in code.files if _README.match(f.name)]
        why = "저장소 맨 위에 README가 없음"
        return CheckResult(ITEM_ID, Status.FAIL, [why + (f" (하위 폴더에만 있음: {', '.join(nested[:3])})" if nested else "")])
    m = _RUN_HINT.search(readme.text)
    if not m:
        return CheckResult(ITEM_ID, Status.FAIL, [f"{readme.path}에 설치·실행(또는 배포) 방법이 없음"])
    return CheckResult(ITEM_ID, Status.PASS, [f"{readme.path}에 실행 방법 단서 있음 ('{m.group(0).strip()[:30]}')"])
