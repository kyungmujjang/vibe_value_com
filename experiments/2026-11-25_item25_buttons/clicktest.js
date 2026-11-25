// 버튼을 하나씩 눌러 보고 "반응"이 있었는지 기록한다.
// 안전장치: GET이 아닌 요청과 다른 사이트로의 이동은 실제로 보내지 않고 막는다(시도만 기록).
const { chromium } = require('playwright');
const url = process.argv[2];
(async () => {
  const proxy = process.env.HTTPS_PROXY;
  const browser = await chromium.launch(url.startsWith('https') && proxy ? { proxy: { server: proxy } } : {});
  const results = [];
  const page0 = await browser.newPage();
  await page0.goto(url, { waitUntil: 'networkidle' });
  const n = await page0.locator('button, [role=button], input[type=submit]').count();
  await page0.close();
  for (let i = 0; i < n; i++) {
    const page = await browser.newPage();
    const host = new URL(url).host;
    let blocked = [], requests = [], dialogs = [];
    await page.route('**/*', r => {
      const req = r.request();
      if (req.method() !== 'GET' || new URL(req.url()).host !== host && req.isNavigationRequest()) { blocked.push(req.method()+' '+req.url()); return r.abort(); }
      return r.continue();
    });
    page.on('dialog', d => { dialogs.push(d.message()); d.dismiss(); });
    await page.goto(url, { waitUntil: 'networkidle' });
    const btn = page.locator('button, [role=button], input[type=submit]').nth(i);
    const label = (await btn.innerText().catch(() => '')) || (await btn.getAttribute('value')) || '?';
    // 기준선: 아무것도 안 누르고 1.5초 동안 생기는 변화 (자동 갱신 같은 배경 변화 측정)
    const measure = () => page.evaluate(() => new Promise(res => {
      let m = 0; const o = new MutationObserver(l => m += l.length);
      o.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true });
      setTimeout(() => { o.disconnect(); res(m); }, 1500);
    }));
    const reqBefore = requests.length;
    page.on('request', r => requests.push(r.url()));
    const baseline = await measure();
    const baseReq = requests.length;
    const urlBefore = page.url();
    const ls0 = await page.evaluate(() => JSON.stringify(localStorage));
    const pending = measure();
    await btn.click({ timeout: 3000 }).catch(e => blocked.push('click 실패'));
    const afterClick = await pending;
    const clickReq = requests.length - baseReq;
    const ls1 = await page.evaluate(() => JSON.stringify(localStorage));
    results.push({ label: label.trim().slice(0, 30), baselineMutations: baseline, mutationsAfterClick: afterClick,
      newRequests: clickReq, blocked, dialogs, navigated: page.url() !== urlBefore, localStorageChanged: ls0 !== ls1 });
    await page.close();
  }
  console.log(url); for (const r of results) console.log(' ', JSON.stringify(r));
  await browser.close();
})().catch(e => { console.error('ERR', e.message); process.exit(1); });
