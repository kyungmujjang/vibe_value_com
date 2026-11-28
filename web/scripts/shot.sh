#!/bin/bash
# 화면 캡처: 가짜 DB로 빌드·실행하고 Playwright로 찍음 (개발 전용).
# 사용: web/scripts/shot.sh <저장 폴더> [주소 경로...]   예) web/scripts/shot.sh /tmp/shots / /p/7 /score
# NEXT_PUBLIC_* 값은 빌드 때 코드에 박히므로 가짜 DB 주소로 다시 빌드함 → 배포용 빌드와 섞지 말 것.
set -e
OUT=${1:?저장 폴더}; shift; PATHS=${@:-/}
HERE=$(cd "$(dirname "$0")" && pwd); WEB=$(dirname "$HERE")
mkdir -p "$OUT"
pkill -f mockdb.py || true; pkill -f next-server || true; sleep 1
python3 "$HERE/mockdb.py" & MOCK=$!
cd "$WEB"
export NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:5498 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=x
npm run build >/dev/null 2>&1
npx next start -p 3123 >/dev/null 2>&1 &
sleep 5
OUT="$OUT" PATHS="$PATHS" node -e '
const {chromium}=require("playwright");(async()=>{const b=await chromium.launch();
for (const path of process.env.PATHS.split(" ")) for (const [w,h,tag] of [[390,844,"m"],[1280,800,"d"]]) {
  const p=await b.newPage({viewport:{width:w,height:h}}); await p.goto("http://localhost:3123"+path); await p.waitForTimeout(800);
  const name=(path==="/"?"home":path.replace(/\//g,"_").replace(/^_/,""))+"-"+tag+".png";
  await p.screenshot({path:process.env.OUT+"/"+name, fullPage:true});
  const sw=await p.evaluate(()=>document.documentElement.scrollWidth); if (w===390 && sw>390) console.log("가로 넘침", path, sw);
  await p.close(); }
await b.close();})()'
kill $MOCK; pkill -f next-server || true
echo "저장: $OUT"
