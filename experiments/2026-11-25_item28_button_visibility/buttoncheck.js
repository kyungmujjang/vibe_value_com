// 버튼 가시성 검사: (1) axe-core 접근성 규칙 4개 (2) 클릭되는데 버튼·링크가 아닌 요소 (3) 밑줄 글자인데 링크가 아닌 요소
const { chromium, devices } = require('playwright');
const fs = require('fs');
const AXE = fs.readFileSync(process.argv[3], 'utf8');
const url = process.argv[2];
(async () => {
  const proxy = process.env.HTTPS_PROXY;
  const browser = await chromium.launch(url.startsWith('https') && proxy ? { proxy: { server: proxy } } : {});
  const ctx = await browser.newContext({ ...devices['iPhone 13'], bypassCSP: true });
  const page = await ctx.newPage();
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForTimeout(3000); // networkidle은 실시간 연결(Firestore 등) 앱에서 끝나지 않음 (9호, 2026-11-26)
  await page.addScriptTag({ content: AXE });
  const axe = await page.evaluate(async () => {
    const r = await axe.run(document, { runOnly: { type: 'rule', values: ['color-contrast', 'target-size', 'button-name', 'link-name'] } });
    return r.violations.map(v => ({ rule: v.id, count: v.nodes.length, sample: v.nodes[0].target.join(' '), why: (v.nodes[0].failureSummary || '').split('\n')[1]?.trim().slice(0, 90) }));
  });
  // 클릭되는 요소: 실제 처리 함수(개발자 도구로 확인)가 붙은 요소 중 버튼·링크·입력이 아닌 것
  const cdp = await ctx.newCDPSession(page);
  const { result } = await cdp.send('Runtime.evaluate', { expression: 'Array.from(document.body.querySelectorAll("*"))' });
  const { result: arr } = await cdp.send('Runtime.getProperties', { objectId: result.objectId, ownProperties: true });
  const fakeButtons = [];
  for (const p of arr.filter(p => /^\d+$/.test(p.name))) {
    const { listeners } = await cdp.send('DOMDebugger.getEventListeners', { objectId: p.value.objectId, depth: 0 });
    const hasClick = listeners.some(l => l.type === 'click');
    const info = (await cdp.send('Runtime.callFunctionOn', { objectId: p.value.objectId, returnByValue: true, functionDeclaration: `function(){
      const k = Object.keys(this).find(k => k.startsWith('__reactProps')); const react = k && this[k].onClick;
      const tag = this.tagName.toLowerCase();
      const interactive = ['button','a','input','select','textarea','label','summary','option','details'].includes(tag) || this.getAttribute('role') === 'button' || this.getAttribute('role') === 'link';
      return { tag, react: !!react, interactive, focusable: this.tabIndex >= 0, text: (this.innerText||'').trim().slice(0,20) };
    }` })).result.value;
    if ((hasClick || info.react) && !info.interactive) fakeButtons.push({ tag: info.tag, text: info.text, keyboard: info.focusable });
  }
  const underlinedNonLinks = await page.evaluate(() => Array.from(document.body.querySelectorAll('*')).filter(e =>
    e.childElementCount === 0 && (e.innerText || '').trim() && !e.closest('a') &&
    getComputedStyle(e).textDecorationLine.includes('underline')).map(e => e.innerText.trim().slice(0, 20)));
  console.log(url, JSON.stringify({ axe, fakeButtons, underlinedNonLinks }));
  await browser.close();
})().catch(e => { console.error('ERR', url, e.message); process.exit(1); });
