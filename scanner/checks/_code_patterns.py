"""코드 항목(19·21번)이 같이 쓰는 패턴: 내 PC 경로."""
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
