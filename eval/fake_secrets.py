"""코드 사례의 자리표시(`__FAKE_…__`)를 실행 중에 조각을 이어 만든 가짜 비밀값으로 바꾼다 (2026-11-26).

- 사례 저장소(`vibe_vuln_apps/code_cases`)에 이어진 가짜 토큰을 올리면 GitHub 비밀 키 차단(push protection)에 걸릴 수 있다.
  그래서 사례 파일에는 자리표시만 두고, 평가할 때만 이 함수로 채운다. 스캐너는 실제와 같은 파일 모양을 본다.
- 값은 모두 가짜이고 형식만 진짜와 같다. 이 파일에도 이어진 값은 없다 (조각을 이어 붙임).
"""
from __future__ import annotations

from scanner.code_input import CodeFile, CodeInput

_B = "Vb7Qk2Lm9Zt4Rw8Np3Hs6Jd1Fg5Cx0Ty"  # 반복 없는 가짜 몸통

FAKES = {
    "__FAKE_OPENAI__": "sk-" + "proj-" + "VIBEFAKE" + _B + "Pq",
    "__FAKE_GITHUB__": "gh" + "p_" + _B + "a1B2",
    "__FAKE_DISCORD_WEBHOOK__": "https://discord.com/api/" + "webhooks/" + "123456789012345678/" + _B + _B[::-1],
    "__FAKE_TELEGRAM__": "7123456" + "89:AA" + _B + "z",
    "__FAKE_DB_PASSWORD__": "Tr0ub4" + "dor9Zq",
    "__FAKE_ENV_VALUE__": "live-" + _B[:20],
}


def fill_text(text: str) -> str:
    for marker, value in FAKES.items():
        text = text.replace(marker, value)
    return text


def fill(code: CodeInput) -> CodeInput:
    return CodeInput([CodeFile(f.path, fill_text(f.text)) for f in code.files], code.complete, code.skipped)
