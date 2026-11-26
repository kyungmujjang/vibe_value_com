// 27·23번 정답 확인용: 실제 브라우저(아이폰 13)로 열어 30초 동안 요청 주소별 횟수 + 문서 폭을 출력.
// 사용: node eval/tools/observe30s.js <주소>   (networkidle 대신 load: Firestore 등 실시간 연결 앱은 networkidle에 도달하지 않음)
const { chromium, devices } = require('playwright');
(async () => { const b = await chromium.launch(); const c = await b.newContext({ ...devices['iPhone 13'] }); const p = await c.newPage();
const counts = {}; p.on('request', r => { const k = r.method()+' '+r.url(); counts[k]=(counts[k]||0)+1; });
await p.goto(process.argv[2], { waitUntil: 'load' }); await p.waitForTimeout(30000);
console.log(JSON.stringify({ counts, w: await p.evaluate(() => ({ doc: document.documentElement.scrollWidth })) }, null, 1)); await b.close(); })();
