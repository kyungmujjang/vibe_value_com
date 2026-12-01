"""무료 코드 점검 규칙을 브라우저(JS)용으로 뽑아낸다 (2026-11-29, 사용자 결정: 코드 점검은 브라우저에서, JS판).

규칙 글자(정규식·목록)는 **이 파이썬 코드가 원본**이고, JS(`web/lib/check/`)는 여기서 만든 `rules.gen.json`만 읽는다.
→ 규칙을 고치면 `python3 -m scanner.export_js_rules`로 다시 만들어야 하고, `tests/test_js_rules.py`가 최신인지 검사한다.
판정 흐름(어느 규칙을 어떤 순서로 쓰나)은 JS에 따로 있어, `python3 -m eval.parity_js`로 실제 파일 수백 개를 양쪽에 넣어 대조한다.

파이썬 정규식 → JS(u 플래그) 바꾸기:
- `\\w`·`\\b`·`\\d`는 파이썬에서 유니코드 기준(한글도 글자) → JS `[\\p{L}\\p{N}_]`·같은 기준의 경계·`\\p{Nd}`로.
- `(?P<이름>…)` → `(?<이름>…)`, `(?P=이름)` → `\\k<이름>`, 맨 앞 `(?i)`·`(?m)`은 JS 플래그로.
- u 플래그는 쓸데없는 역슬래시(`\\"` 등)를 오류로 보므로 뺀다.
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

OUT = Path(__file__).resolve().parents[1] / "web" / "lib" / "check" / "rules.gen.json"

_W = r"\p{L}\p{N}_"
_SYNTAX = set("^$\\.*+?()[]{}|/")


def py2js(pattern: str, flags: int = 0) -> dict:
    js_flags = {"u"}
    if flags & re.I:
        js_flags.add("i")
    if flags & re.M:
        js_flags.add("m")
    if flags & re.S:
        js_flags.add("s")
    m = re.match(r"\(\?([imsx]+)\)", pattern)
    if m:
        for f in m.group(1):
            if f == "x":
                raise ValueError("x 플래그는 바꾸지 않음")
            js_flags.add(f)
        pattern = pattern[m.end():]
    out, i, in_class, n = [], 0, False, len(pattern)
    while i < n:
        c = pattern[i]
        if c == "\\" and i + 1 < n:
            d = pattern[i + 1]
            i += 2
            if d == "w":
                out.append(_W if in_class else f"[{_W}]")
            elif d == "W":
                if in_class:
                    raise ValueError(f"클래스 안 \\W: {pattern}")
                out.append(f"[^{_W}]")
            elif d == "d":
                out.append(r"\p{Nd}")
            elif d == "D":
                out.append(r"\P{Nd}")
            elif d == "b":
                if in_class:
                    raise ValueError(f"클래스 안 \\b: {pattern}")
                out.append(f"(?:(?<=[{_W}])(?![{_W}])|(?<![{_W}])(?=[{_W}]))")
            elif d == "Z":
                out.append(r"(?![\s\S])")
            elif d == "A":
                out.append(r"(?<![\s\S])")
            elif d.isalnum():
                out.append("\\" + d)  # \s \S \n \t \x.. \u.... 역참조 숫자
            elif d in _SYNTAX or (in_class and d == "-"):
                out.append("\\" + d)
            else:
                out.append(d)  # \" \' \` \- 등 쓸데없는 역슬래시
            continue
        if not in_class and pattern.startswith("(?P<", i):
            out.append("(?<")
            i += 4
            continue
        if not in_class and pattern.startswith("(?P=", i):
            j = pattern.index(")", i)
            out.append(f"\\k<{pattern[i + 4:j]}>")
            i = j + 1
            continue
        if not in_class and re.match(r"\(\?[imsx]", pattern[i:]):
            raise ValueError(f"중간 인라인 플래그: {pattern}")
        if c == "[" and not in_class:
            in_class = True
            out.append(c)
            i += 1
            if i < n and pattern[i] == "^":
                out.append("^")
                i += 1
            if i < n and pattern[i] == "]":  # 맨 앞 ] 는 글자
                out.append("\\]")
                i += 1
            continue
        if c == "]" and in_class:
            in_class = False
        elif in_class and c == "[":
            out.append("\\[")
            i += 1
            continue
        out.append(c)
        i += 1
    return {"source": "".join(out), "flags": "".join(sorted(js_flags))}


def _rx(p: re.Pattern) -> dict:
    return py2js(p.pattern, p.flags & (re.I | re.M | re.S))


def build() -> dict:
    from scanner import code_input, grades, quick
    from scanner.checks import (_code_patterns as cp, check_01_api_keys as c01, check_02_payment_social_keys as c02,
                                check_03_db_admin_keys as c03, check_04_secret_files as c04,
                                check_08_excess_permissions as c08, check_13_lockfile as c13, check_20_readme as c20, check_19_personal_info_in_code as c19,
                                check_21_portability as c21, check_24_title_og as c24, check_30_swallowed_errors as c30,
                                check_31_business_info as c31, check_29_data_destinations as c29)
    from scanner import git_history as gh
    from scanner.llm import snippets

    return {
        "_note": "생성 파일 — 손으로 고치지 말 것. python3 -m scanner.export_js_rules",
        "input": {"skipDirs": sorted(code_input.SKIP_DIRS), "binaryExt": sorted(code_input.BINARY_EXT),
                  "lockfiles": sorted(code_input.LOCKFILES), "pyExt": list(code_input.PY_EXT), "jsExt": list(code_input.JS_EXT),
                  "maxFiles": code_input.MAX_FILES, "maxFileBytes": code_input.MAX_FILE_BYTES, "maxTotalBytes": code_input.MAX_TOTAL_BYTES},
        "c01": {"patterns": [[k, _rx(v)] for k, v in c01.PATTERNS.items()],
                "extra": [[k, _rx(v)] for k, v in c01.EXTRA_PATTERNS.items()], "placeholder": _rx(c01._PLACEHOLDER)},
        "c02": {"toss": _rx(c02.TOSS_SECRET), "namedQuoted": _rx(c02._NAMED_QUOTED), "namedEnv": _rx(c02._NAMED_ENV),
                "kakaoAk": _rx(c02._KAKAO_AK), "hex32": _rx(c02._HEX32), "alnum": _rx(c02._ALNUM), "placeholder": _rx(c02._PLACEHOLDER)},
        "c03": {"jwt": _rx(c03._JWT), "sbSecret": _rx(c03.SB_SECRET), "serviceAccount": _rx(c03._SERVICE_ACCOUNT),
                "privateKey": _rx(c03._PRIVATE_KEY), "dbUrl": _rx(c03._DB_URL), "pwPlaceholder": _rx(c03._PW_PLACEHOLDER),
                "localHost": _rx(c03._LOCAL_HOST)},
        "c04": {"envName": _rx(c04._ENV_NAME), "notReal": _rx(c04._NOT_REAL), "line": _rx(c04._LINE), "placeholder": _rx(c04._PLACEHOLDER)},
        "paths": {"local": _rx(cp.LOCAL_PATH), "placeholderUsers": sorted(cp.PLACEHOLDER_USERS), "head": _rx(cp._HEAD),
                  "localScript": _rx(cp._LOCAL_SCRIPT), "localImport": _rx(cp._LOCAL_IMPORT)},
        "c08": {"broad": [[k, _rx(p)] for k, p, _ in c08.BROAD], "declared": [[k, _rx(p)] for k, p in c08.DECLARED],
                "configFiles": c08.CONFIG_FILES, "docExt": sorted(c08.DOC_EXT), "testFile": _rx(c08._TEST_FILE),
                "electron": _rx(c08._ELECTRON), "scriptFiles": sorted(c08._SCRIPT_FILES), "scriptExt": sorted(c08._SCRIPT_EXT),
                "pyDoc": _rx(c08._PY_DOC), "commentLine": _rx(c08._COMMENT_LINE)},
        "c13": {"npmLocks": list(c13.NPM_LOCKS), "pyLocks": list(c13.PY_LOCKS), "reqFile": _rx(c13.REQ_FILE)},
        "c20": {"readme": _rx(c20._README), "runHint": _rx(c20._RUN_HINT)},
        "zip": {"maxZipBytes": code_input.MAX_ZIP_BYTES, "maxEntries": code_input.MAX_ZIP_ENTRIES, "maxFiles": code_input.MAX_ZIP_FILES,
                "maxTextBytes": code_input.MAX_ZIP_TEXT_BYTES},
        "c19": {"email": _rx(c19._EMAIL), "reserved": _rx(c19._RESERVED), "noreplyUser": _rx(c19._NOREPLY_USER),
                "fileTld": sorted(c19._FILE_TLD), "phone": _rx(c19._PHONE), "fakePhone": sorted(map(list, c19._FAKE_PHONE)),
                "contactHint": _rx(c19._CONTACT_HINT), "listingMin": c19.LISTING_MIN},
        "c21": {"depLists": list(c21.DEP_LISTS), "jsImport": _rx(c21._JS_IMPORT), "pyImport": _rx(c21._PY_IMPORT),
                "nodeBuiltins": sorted(c21._NODE_BUILTINS), "pipInNotebook": _rx(c21._PIP_IN_NOTEBOOK),
                "stdlib": sorted(sys.stdlib_module_names)},
        "c24": {"defaultTitles": sorted(c24.DEFAULT_TITLES), "title": _rx(c24._TITLE), "meta": _rx(c24._META), "attr": _rx(c24._ATTR)},
        "c30": {"io": _rx(c30._IO), "pyExcept": _rx(c30._PY_EXCEPT), "pyEmpty": _rx(c30._PY_EMPTY),
                "jsEmptyCatch": _rx(c30._JS_EMPTY_CATCH), "pyExt": list(c30.PY_EXT), "jsExt": list(c30.JS_EXT),
                "tryWindow": c30.TRY_WINDOW, "lookback": c30.LOOKBACK_LINES},
        "c31": {"payment": [[k, _rx(v)] for k, v in c31.PAYMENT.items()], "bizNo": _rx(c31._BIZ_NO), "bizLabel": _rx(c31._BIZ_LABEL),
                "ftcLink": _rx(c31._FTC_LINK), "hangul": _rx(c31._HANGUL), "labelWindow": c31.LABEL_WINDOW},
        "lite": {"limitHint": _rx(quick._LIMIT_HINT), "bulkDelete": _rx(quick._BULK_DELETE), "loopDelete": _rx(quick._LOOP_DELETE),
                 "confirmHint": _rx(quick._CONFIRM_HINT), "codeExt": list(quick._CODE_EXT), "rmTarget": _rx(quick._RM_TARGET),
                 "mkdir": _rx(quick._MKDIR), "loc5": [_rx(p) for p in snippets.LOCATORS[5]],
                 "loc11": [_rx(p) for p in snippets.LOCATORS[11]], "loc11gs": [_rx(p) for p in snippets.GS_LOCATORS[11]]},
        "c09": {"fail": [[why, _rx(p)] for p, why in snippets._RULE_FAIL_9], "loc": [_rx(p) for p in snippets.LOCATORS[9]],
                "comment": _rx(quick._COMMENT_LINE)},
        "c29": {"known": c29.KNOWN, "sdks": [[_rx(p), h] for p, h in c29.SDKS], "dbUrl": _rx(c29._DB_URL), "url": _rx(c29._URL),
                "netLine": _rx(c29._NET_LINE), "comment": _rx(c29._COMMENT), "reserved": _rx(c29._RESERVED), "codeExt": list(c29.CODE_EXT),
                "sendsMax": quick.SENDS_MAX},
        "git": {"maxFile": gh.MAX_GIT_FILE_BYTES, "maxTotal": gh.MAX_GIT_TOTAL_BYTES, "maxInflated": gh.MAX_INFLATED,
                "maxObjects": gh.MAX_OBJECTS, "maxDelta": gh.MAX_DELTA_DEPTH, "maxCommits": gh.MAX_COMMITS, "maxBlob": gh.MAX_BLOB_BYTES},
        "summary": {"alarmItems": list(quick.ALARM_ITEMS), "alarmTitles": {str(k): v for k, v in quick.ALARM_TITLES.items()},
                    "otherTitles": {str(k): v for k, v in quick.OTHER_TITLES.items()},
                    "polishTitles": {str(k): v for k, v in quick.POLISH_TITLES.items()}, "keyItems": list(quick.KEY_ITEMS),
                    "readsEnv": _rx(grades._READS_ENV), "gitignoreEnv": _rx(grades._GITIGNORE_ENV), "envExamples": list(grades.ENV_EXAMPLES)},
    }


def render() -> str:
    return json.dumps(build(), ensure_ascii=False, indent=1, sort_keys=True) + "\n"


if __name__ == "__main__":
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(render(), encoding="utf-8")
    print(f"썼음: {OUT}")
