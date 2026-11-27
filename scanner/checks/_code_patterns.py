"""코드 항목이 같이 쓰는 패턴: 내 PC 경로(19·21번), 화면 HTML 찾기(23·24번 파일 점검), HTML 한 장 프로그램(5·11번)."""
import re

# /Users/이름/…, /home/이름/…, C:\Users\이름\… (자리표시 이름은 제외)
PLACEHOLDER_USERS = {"user", "username", "you", "yourname", "your-name", "name", "me", "runner", "node", "app",
                     "ubuntu", "root", "admin", "shared", "public", "default", "<user>", "<username>", "$user", "%username%"}
LOCAL_PATH = re.compile(
    r"(?<![\w.])(?:/Users/|/home/|[A-Za-z]:\\{1,2}Users\\{1,2})([A-Za-z0-9._가-힣-]{2,40})(?=[/\\])"
)


def local_paths(text: str) -> list[tuple[str, str]]:
    """(경로 앞부분, 사용자 이름) 목록. 자리표시 이름은 뺀다."""
    out = []
    for m in LOCAL_PATH.finditer(text):
        user = m.group(1)
        if user.lower() in PLACEHOLDER_USERS:
            continue
        out.append((m.group(0), user))
    return out


_HEAD = re.compile(r"<head[\s>]", re.IGNORECASE)
_LOCAL_SCRIPT = re.compile(r"""<script\b[^>]*\bsrc\s*=\s*["']?(?!https?:|//)[^"'\s>]+""", re.IGNORECASE)
_LOCAL_IMPORT = re.compile(r"""\bimport\b[^'"\n]*['"]\.{1,2}/|\bfetch\(\s*['"`]\.{0,2}/?[\w./-]+\.js['"`]""")


def html_entry(files) -> tuple[str, str] | None:
    """코드 입력에서 화면의 첫 HTML(<head>가 있는 것). index.html·얕은 경로 우선. 없으면 None.
    23·24번을 배포 주소 없이 HTML 파일 글자로 볼 때 쓴다 (2026-11-27)."""
    cands = [(p, t) for p, t in files if p.lower().endswith((".html", ".htm")) and _HEAD.search(t)]
    if not cands:
        return None
    return min(cands, key=lambda pt: (pt[0].rsplit("/", 1)[-1].lower() != "index.html", pt[0].count("/"), pt[0]))


def self_contained_html(files) -> bool:
    """HTML 한 장이 프로그램 전부인가: 파일이 HTML 하나뿐이고, 내 컴퓨터의 다른 스크립트를 불러오지 않음.
    (CDN 주소 `<script src="https://…">`는 괜찮음.) 이런 파일은 5·11번을 '일부만 올림'으로 미루지 않는다."""
    if len(files) != 1:
        return False
    path, text = files[0]
    return path.lower().endswith((".html", ".htm")) and not _LOCAL_SCRIPT.search(text) and not _LOCAL_IMPORT.search(text)
