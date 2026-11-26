"""네트워크 없는 가짜 요청 함수 (14~17번 테스트용)."""
from scanner.http import Response


class FakeWeb:
    """routes: 주소 → Response 또는 예외. 없는 주소는 404. 요청한 주소를 asked에 기록."""

    def __init__(self, routes):
        self.routes = routes
        self.asked = []

    def __call__(self, url):
        self.asked.append(url)
        r = self.routes.get(url)
        if isinstance(r, Exception):
            raise r
        if r is None:
            return Response(url, 404, {}, "The page could not be found NOT_FOUND iad1::abc12-1795681500408")
        status, headers, text = r
        return Response(url, status, {k.lower(): v for k, v in headers.items()}, text)
