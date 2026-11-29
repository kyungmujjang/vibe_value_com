"""화면 확인용 가짜 DB (Supabase REST 흉내). 개발 전용 — 실제 DB·키 없이 게시판·글 화면을 띄워 볼 때.
사용법은 web/scripts/shot.sh 참고. 포트 5498."""
import json, http.server, datetime
now=datetime.datetime.now(datetime.timezone.utc)
def t(m): return (now-datetime.timedelta(minutes=m)).isoformat()
posts=[
 dict(id=7,head="자랑",title="커서로 만든 가계부 앱 점수 92 나옴",comment_count=4,card=dict(score=92,prev_score=74,scope="놓치기 쉬운 18가지 중 11가지 점검",verified=True,by_group={"보안":1}),author=dict(nickname="코딩하는곰"),created_at=t(5),views=41,up=12,down=0),
 dict(id=6,head="질문",title="Supabase RLS 켜니까 글이 안 보여요 어디를 봐야 하나요",comment_count=7,card=None,author=dict(nickname="초보바이버"),created_at=t(32),views=88,up=3,down=0),
 dict(id=5,head="정보",title="Vercel 환경 변수에 키 넣을 때 NEXT_PUBLIC 붙이면 안 되는 것들 정리",comment_count=12,card=None,author=dict(nickname="밤샘개발"),created_at=t(95),views=230,up=27,down=1),
 dict(id=4,head="점수",title="노션 연동 스크립트 점수 61 — 에러 삼키는 곳이 많았네요",comment_count=2,card=dict(score=61,prev_score=None,scope="놓치기 쉬운 18가지 중 9가지 점검",verified=True,by_group={"완성도":2}),author=dict(nickname="자동화덕후"),created_at=t(300),views=57,up=5,down=0),
 dict(id=3,head="잡담",title="바이브 코딩 3주차 후기",comment_count=0,card=None,author=dict(nickname="무경"),created_at=t(1500),views=19,up=1,down=0),
 dict(id=2,head="질문",title="클로드 코드로 만든 크롬 확장도 점검되나요?",comment_count=1,card=None,author=dict(nickname="확장러"),created_at=t(3000),views=33,up=0,down=0),
 dict(id=1,head="정보",title="안녕하세요",comment_count=1,card=None,author=dict(nickname="무경"),created_at=t(4400),views=0,up=1,down=0),
]
class H(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        if "/auth/v1/user" in self.path and self.headers.get("Authorization"):  # 화면 확인용 가짜 로그인 (닉네임 없는 새 회원)
            data={"id":"00000000-0000-4000-8000-000000000001"}
        elif "/rest/v1/posts" in self.path: data=[dict(x,body="커서로 만들었고 Supabase 씀.\n키 노출 고치고 다시 내니 74 → 92.") for x in posts]
        elif "/rest/v1/comments" in self.path: data=[dict(id=1,author_id=None,anon_nick="손님",anon_no=1,body="오 저도 해봐야겠네요",created_at=posts[0]["created_at"],author=None),dict(id=2,author_id="u",anon_nick=None,anon_no=None,body="RLS 확인해 보세요",created_at=posts[0]["created_at"],author=dict(nickname="밤샘개발")),dict(id=3,author_id=None,anon_nick="손님",anon_no=2,body="점수 몇 나왔어요?",created_at=posts[0]["created_at"],author=None)]
        else: data=[]
        body=json.dumps(data).encode()
        self.send_response(200); self.send_header("Content-Type","application/json"); self.end_headers(); self.wfile.write(body)
    def log_message(self,*a): pass
http.server.HTTPServer(("127.0.0.1",5498),H).serve_forever()
