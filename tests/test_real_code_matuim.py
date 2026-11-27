"""2026-11-27 첫 실제 코드 입력(맞후임 zip)에서 나온 오탐 4개의 재발 방지. 인터넷 없이 돈다."""
from scanner import quick
from scanner.checks import check_19_personal_info_in_code as c19, check_29_data_destinations as c29
from scanner.code_input import from_pasted
from scanner.llm.snippets import find_snippets
from scanner.result import Status

P1 = "010-" + "5123-4567"


def test_11_build_tool_regenerating_its_own_folder_is_not_flagged():
    tool = 'const OUT = path.join(root, "fonts");\nfs.rmSync(OUT, { recursive: true, force: true });\nfs.mkdirSync(path.join(OUT, "files"), { recursive: true });\n'
    code = from_pasted([("tools/vendor_fonts.js", tool)])
    assert quick._check_11_lite(code).status is not Status.FAIL
    real = 'fs.rmSync(userDir, { recursive: true });\nconsole.log("done");\n'
    assert quick._check_11_lite(from_pasted([("clean.js", real)])).status is Status.FAIL


def test_19_contact_listing_is_not_my_info_but_single_number_is():
    rows = "\n".join(f'"{i}","가게{i}","010-{1000 + i * 7}-{2000 + i * 11}"' for i in range(6))
    r = c19.check(from_pasted([("data/shops.csv", rows)]))
    assert r.status is Status.PASS and any("목록 파일" in e for e in r.evidence)
    mine = c19.check(from_pasted([("notify.py", f'MY_PHONE = "{P1}"\n')]))
    assert mine.status is Status.FAIL


def test_29_clickable_link_field_is_not_a_destination():
    r = c29.check(from_pasted([("js/quests.js", '{name:"독립기념관", url:"https://i815.or.kr/tour.do"},')]))
    assert r.evidence[0].startswith("바깥으로 보내는 곳을 찾지 못함")
    sent = c29.check(from_pasted([("a.js", 'const API_URL = "https://api.notion.com/v1";')]))
    assert "api.notion.com" in str(sent.evidence)


def test_9_regex_exec_is_not_command_execution():
    code = from_pasted([("parse.js", "const re=/[0-9]+/g; let m;\nwhile((m=re.exec(text))){ out.push(m[0]); }\n")])
    assert find_snippets(code, 9) == []
    shell = from_pasted([("run.js", 'const { exec } = require("child_process");\nexec(cmd);\n')])
    assert find_snippets(shell, 9)


def test_19_public_contact_email_for_privacy_policy_is_not_a_leak():
    em = "operator" + "@" + "gmail.com"
    legal = f'// 운영자 연락처 — 약관·개인정보 처리방침 문의 칸\nconst LEGAL_EMAIL = "{em}";\n'
    assert c19.check(from_pasted([("js/legal.js", legal)])).status is Status.PASS
    stray = f'def notify():\n    send_mail(to="{em}", body=report)\n'
    assert c19.check(from_pasted([("notify.py", stray)])).status is Status.FAIL
