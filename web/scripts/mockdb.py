"""화면 확인용 가짜 DB (Supabase REST 흉내). 개발 전용 — 실제 DB·키 없이 게시판·글 화면을 띄워 볼 때.
사용법은 web/scripts/shot.sh 참고. 포트 5498."""
import urllib.parse
import json, http.server, datetime
now=datetime.datetime.now(datetime.timezone.utc)
def t(m): return (now-datetime.timedelta(minutes=m)).isoformat()
posts=[
 dict(id=7,head="자유",title="커서로 만든 가계부 앱 점수 92 나옴",comment_count=4,card=dict(verified=True,grades=[dict(key="secrets",name="비밀값 관리",grade="A"),dict(key="web",name="웹 기본 보안",grade="S"),dict(key="stability",name="실행 안정성",grade="B")]),author=dict(nickname="코딩하는곰"),created_at=t(5),views=41,up=12,down=0),
 dict(id=8,head="스킬",title="UI 다듬기 스킬 모음 써 봤는데 괜찮음",comment_count=1,card=None,author=dict(nickname="밤샘개발"),created_at=t(20),views=40,up=4,down=0,repo=dict(full_name="example-dev/ui-skills",description="Agent skills for UI polish, accessibility and motion.",stars=1900,license="MIT")),
 dict(id=6,head="질문",title="Supabase RLS 켜니까 글이 안 보여요 어디를 봐야 하나요",comment_count=7,card=None,author=dict(nickname="초보바이버"),created_at=t(32),views=88,up=3,down=0),
 dict(id=5,head="정보",title="Vercel 환경 변수에 키 넣을 때 NEXT_PUBLIC 붙이면 안 되는 것들 정리",comment_count=12,card=None,author=dict(nickname="밤샘개발"),created_at=t(95),views=230,up=27,down=1),
 dict(id=4,head="자유",title="노션 연동 스크립트 고쳤더니 에러 처리 B → A",comment_count=2,card=None,author=dict(nickname="자동화덕후"),created_at=t(300),views=57,up=5,down=0),
 dict(id=9,head="공지",title="VIBEL 운영원칙 · 남의 앱은 \"소개\"로",comment_count=0,card=None,author=dict(nickname="운영자"),created_at=t(10),views=310,up=4,down=0),
 dict(id=8,head="정보",title="커서 vs 클로드 코드 한 달 써 본 비교",comment_count=9,card=None,author=dict(nickname="밤샘개발"),created_at=t(60),views=1204,up=31,down=2),
 dict(id=10,head="협업",title="노션 자동화 같이 만드실 분 (주말 2시간)",comment_count=3,card=None,author=dict(nickname="자동화덕후"),created_at=t(150),views=77,up=2,down=0),
 dict(id=3,head="자유",title="바이브 코딩 3주차 후기",comment_count=0,card=None,author=dict(nickname="무경"),created_at=t(1500),views=19,up=1,down=0),
 dict(id=2,head="질문",title="클로드 코드로 만든 크롬 확장도 점검되나요?",comment_count=1,card=None,author=dict(nickname="확장러"),created_at=t(3000),views=33,up=0,down=0),
 dict(id=1,head="정보",title="안녕하세요",comment_count=1,card=None,author=dict(nickname="무경"),created_at=t(4400),views=0,up=1,down=0),
]
apps=[
 dict(id=11,title="가계부 요정",up=14,comment_count=3,created_at=t(40),app=dict(category="금융",tagline="영수증 찍으면 알아서 분류되는 가계부",url="https://gagyebu.example.com",icon="m/icon1.webp",shots=["m/s1.webp","m/s2.webp","m/s3.webp"],platforms=["웹","iOS","Android"]),card=dict(verified=True,target_host="gagyebu.example.com")),
 dict(id=12,title="단어 폭탄",up=6,comment_count=1,created_at=t(200),app=dict(category="게임",tagline="60초 안에 끝말잇기로 폭탄 넘기기",url=None,icon="m/icon2.webp",shots=[],platforms=["iOS"])),
 dict(id=13,title="엑셀 정리 매크로",up=2,comment_count=0,created_at=t(900),app=dict(category="자동화",tagline="뽀모도로 + 과목별 기록",url="https://timer.example.com",icon=None,shots=[])),
 dict(id=14,title="AI 회의록 정리기",up=21,comment_count=8,created_at=t(1600),app=dict(category="AI",tagline="녹음 올리면 할 일만 뽑아 줌",url="https://notes.example.com",icon="m/icon3.webp",shots=["m/s2.webp"],platforms=["웹"])),
]
COLORS=["#B0244A","#FFC72C","#2F6F5E","#3A4A8C","#8C5A2B"]
RICH = "[big]환경 변수 정리[/big]\n[b]NEXT_PUBLIC_[/b]이 붙으면 [c=r]브라우저에 그대로 보임[/c].\n[i]기울임[/i] · [u]밑줄[/u] · [c=b]파랑[/c] · [c=g]회색[/c]\n```\nSUPABASE_SECRET_KEY=...   # 서버만\nNEXT_PUBLIC_SUPABASE_URL=https://x.supabase.co\n```\n글자 그대로: [[]b] 는 굵게가 아님\n인스타: https://instagram.com/vibel_test. 단축은 글자: https://bit.ly/x\n[b]굵은 https://github.com/kyung[/b]"

class H(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        if "/storage/v1/object/public/" in self.path:  # 가짜 그림 (색 사각형 SVG)
            n=sum(map(ord,self.path))%len(COLORS); tall="/s" in self.path.rsplit("/",1)[-1][:2]
            w,h=(390,780) if tall else (256,256)
            svg=f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}"><rect width="100%" height="100%" fill="{COLORS[n]}"/><rect x="{w*0.15}" y="{h*0.12}" width="{w*0.7}" height="{h*0.1}" rx="8" fill="#fff" opacity=".6"/></svg>'.encode()
            self.send_response(200); self.send_header("Content-Type","image/svg+xml"); self.end_headers(); self.wfile.write(svg); return
        if "order=deleted_at" in self.path:  # 운영 화면 "숨긴 글·댓글" 확인용
            data=[dict(id=21,title="숨긴 광고 글",deleted_at=t(30))] if "/rest/v1/posts" in self.path else [dict(id=31,body="숨긴 욕설 댓글",deleted_at=t(90))]
        elif "/rest/v1/posts" in self.path and "apps!inner" in self.path:
            data=apps
        elif "/rest/v1/posts" in self.path and "id=eq.11" in self.path:
            a=apps[0]; data=[dict(id=11,head="앱",title=a["title"],views=120,up=a["up"],down=0,comment_count=3,created_at=a["created_at"],author=dict(nickname="코딩하는곰"),card=posts[0]["card"],app=a["app"],body="영수증 사진을 찍으면 날짜·가게·금액을 읽어서 식비·교통·생활로 나눠 줍니다.\n커서로 2주 만들었고 Supabase 씀.")]
        elif "/auth/v1/user" in self.path and self.headers.get("Authorization"):  # 화면 확인용 가짜 로그인 (닉네임 없는 새 회원)
            data={"id":"00000000-0000-4000-8000-000000000001","identities":[{"identity_id":"11111111-1111-4111-8111-111111111111","provider":"email"},{"identity_id":"22222222-2222-4222-8222-222222222222","provider":"github"}]}
        elif "/rest/v1/posts" in self.path and "head=eq.%EA%B3%B5%EC%A7%80" in self.path and "notice_board=" in self.path:  # 게시판마다 공지 (2026-12-02)
            nbq=urllib.parse.unquote(self.path.split("notice_board=")[1].split("&")[0])
            nb=None if nbq=="is.null" else nbq[3:]
            data=[dict(x,app=None,images=[],body="",notice_board=None) for x in posts if x["head"]=="공지"] if nb is None else [dict(id=90+i,head="공지",title=t,views=12,up=0,down=0,comment_count=0,created_at=posts[0]["created_at"],author=dict(nickname="운영자"),card=None,notice_board=nb,author_nick=None) for i,t in enumerate({"자유":["자유 게시판 이용 안내"],"앱":["프로젝트 올릴 때 사진은 5장까지"]}.get(nb,[]))]
        elif "/rest/v1/posts" in self.path and "head=eq.%EA%B3%B5%EC%A7%80" in self.path: data=[dict(x,app=None,images=[],body="") for x in posts if x["head"]=="공지"]  # 공지 고정만
        elif "/rest/v1/posts" in self.path and "id=eq.8&" in self.path: data=[dict(posts[1],app=None,author_id="00000000-0000-4000-8000-000000000008",images=[],body="써 본 소감: 접근성 점검이 꽤 꼼꼼함.",edited_at=None,notice_board=None,author_nick=None)]  # 저장소 상자 확인용
        elif "/rest/v1/posts" in self.path and "id=eq.6" in self.path: data=[dict(posts[2],app=None,author_id="00000000-0000-4000-8000-000000000006",deleted_at="2026-12-02T00:00:00Z",images=[],body="광고 글 본문",edited_at=None)]  # 숨긴 글 확인용
        elif "/rest/v1/posts" in self.path: data=[dict(x,app=None,author_id="00000000-0000-4000-8000-0000000000%02d"%x["id"],deleted_at=("2026-12-02T00:00:00Z" if x["id"]==6 else None),images=(["p-mock/s1.webp","p-mock/s2.webp"] if x["id"]==7 else []),body=(RICH+"\n[사진 1]\n끝." if __import__("os").environ.get("MOCK_RICH") and x["id"]==7 else "커서로 만든 가계부 첫 화면\n[사진 1]\n영수증 찍으면 이렇게 분류됨\n[사진 2]\n끝." if x["id"]==7 else RICH if x["id"]==5 else "커서로 만들었고 Supabase 씀.")) for x in posts]
        elif "/rest/v1/profiles" in self.path and "MOCK_NICK" in __import__("os").environ:
            data=[dict(id="00000000-0000-4000-8000-000000000001",nickname=__import__("os").environ["MOCK_NICK"])]
        elif "/rest/v1/llm_budget" in self.path: data=[dict(monthly_usd="1.00",updated_at=t(60))]  # 운영 화면 예산 확인용
        elif "/rest/v1/llm_usage" in self.path: data=[dict(usd="0.23")]
        elif "/rest/v1/bans" in self.path and "ip_hash=eq." in self.path: data=([dict(id=3,until=t(-60*24),reason="스팸·광고")] if __import__("os").environ.get("MOCK_IPBAN") else [])  # MOCK_IPBAN=1이면 손님 정지
        elif "/rest/v1/bans" in self.path and "user_id=eq." in self.path: data=([dict(id=1,until=None if __import__("os").environ.get("MOCK_BAN")=="forever" else t(-60*24),reason="스팸·광고")] if __import__("os").environ.get("MOCK_BAN") else [])  # MOCK_BAN=1·forever면 정지 중
        elif "/rest/v1/bans" in self.path: data=[dict(id=1,user_id="00000000-0000-4000-8000-000000000003",until=t(-60*24),reason="스팸·광고",created_at=t(30),created_by="운영자",user=dict(nickname="초보바이버")),dict(id=2,user_id="00000000-0000-4000-8000-000000000004",until=None,reason="악성 링크",created_at=t(90),created_by="운영자",user=dict(nickname="광고봇")),dict(id=3,user_id=None,label="손님",until=t(-60*24),reason="욕설·혐오",created_at=t(10),created_by="운영자",user=None)]
        elif "/rest/v1/site_notice" in self.path and "banner_first" in self.path: data=[dict(banner_first=__import__("os").environ.get("MOCK_BANNER","A"))]  # MOCK_BANNER=B면 B가 1번
        elif "/rest/v1/site_notice" in self.path: data=[dict(text="점검 12/3 02:00~03:00 · 글쓰기 잠시 멈춤",link="/p/9",enabled=__import__("os").environ.get("MOCK_NOTICE","1")=="1")]  # MOCK_NOTICE=0이면 꺼진 상태  # 알림 띠 확인용
        elif "/rest/v1/mail_usage" in self.path: data=[dict(day=(now+datetime.timedelta(hours=9)).date().isoformat(),n=86),dict(day="2026-12-01",n=0)]  # 운영 화면 메일 수 확인용
        elif "/rest/v1/reports" in self.path:  # 신고 목록 확인용
            data=[dict(target="post",target_id=7,reason="스팸·광고",created_at=t(3)),dict(target="post",target_id=7,reason="스팸·광고",created_at=t(4)),dict(target="post",target_id=7,reason="기타",created_at=t(8)),
                  dict(target="comment",target_id=3,reason="욕설·혐오",created_at=t(20)),dict(target="post",target_id=99,reason="사칭",created_at=t(50))]
        elif "/rest/v1/comments" in self.path: data=[dict(id=1,author_id=None,anon_nick="손님",anon_no=1,body="오 저도 해봐야겠네요",created_at=posts[0]["created_at"],author=None),dict(id=2,author_id="00000000-0000-4000-8000-0000000000aa",anon_nick=None,anon_no=None,body="RLS 확인해 보세요",created_at=posts[0]["created_at"],author=dict(nickname="밤샘개발")),dict(id=3,author_id=None,anon_nick="손님",anon_no=2,body="점수 몇 나왔어요?",created_at=posts[0]["created_at"],author=None,deleted_at="2026-12-02T00:00:00Z"),dict(id=4,author_id=None,anon_nick=None,anon_no=None,body="좋은 정보 감사합니다",created_at=posts[0]["created_at"],author=None,author_nick="떠난개발자"),dict(id=5,author_id="00000000-0000-4000-8000-0000000000bb",anon_nick=None,anon_no=None,body="저도 RLS부터 봤어요",created_at=posts[0]["created_at"],edited_at=t(1),author=dict(nickname="코딩하는곰"),parent_id=2),dict(id=6,author_id=None,anon_nick="손님",anon_no=3,body="감사합니다!",created_at=posts[0]["created_at"],author=None,parent_id=2),dict(id=8,author_id=None,anon_nick="손님",anon_no=1,body="원래 댓글은 지워진 답글",created_at=posts[0]["created_at"],author=None,parent_id=7)]
        else: data=[]
        body=json.dumps(data).encode()
        self.send_response(200); self.send_header("Content-Type","application/json"); self.end_headers(); self.wfile.write(body)
    def do_POST(self):  # 쓰기 흉내 (화면 확인용): rpc/bump_limit = true, 나머지는 성공만 돌려줌
        n = int(self.headers.get("Content-Length") or 0); self.rfile.read(n)
        body = b"true" if "/rpc/bump_limit" in self.path else b"[]"
        self.send_response(200); self.send_header("Content-Type","application/json"); self.end_headers(); self.wfile.write(body)
    do_PATCH = do_POST
    do_DELETE = do_POST
    def log_message(self,*a): pass
http.server.HTTPServer(("127.0.0.1",5498),H).serve_forever()
