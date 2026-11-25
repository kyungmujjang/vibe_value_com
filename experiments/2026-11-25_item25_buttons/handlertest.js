// 버튼을 누르지 않고, 각 버튼에 연결된 처리 코드를 꺼내 본다 (Chrome 개발자 도구 프로토콜).
const { chromium } = require('playwright');
const EMPTY = /^\s*(async\s*)?(function\s*\w*\s*\([^)]*\)|\([^)]*\)|\w+)\s*(=>)?\s*\{\s*\}\s*$/;
const CLICKISH = ['click', 'mousedown', 'mouseup', 'pointerdown', 'pointerup', 'touchstart', 'touchend'];
const url = process.argv[2];
// 압축된 한 줄에서 함수 하나만 잘라 낸다: 화살표/본문의 중괄호 짝을 맞춘다 (문자열 안의 괄호는 건너뜀).
function cut(text) {
  let i = text.indexOf('=>'), j = text.indexOf('{');
  let start = text.indexOf('{', i >= 0 ? i : 0);
  if (i >= 0) { const after = text.slice(i + 2).trimStart(); if (!after.startsWith('{')) { // 식 본문: 괄호 균형이 깨지는 , ; ) 에서 끝
      let d = 0, k = i + 2; for (; k < text.length; k++) { const c = text[k]; if ('([{'.includes(c)) d++; else if (')]}'.includes(c)) { if (d === 0) break; d--; } else if ((c === ',' || c === ';') && d === 0) break; } return text.slice(0, k); } }
  if (start < 0) return text;
  let d = 0, q = null;
  for (let k = start; k < text.length; k++) { const c = text[k];
    if (q) { if (c === '\\') k++; else if (c === q) q = null; continue; }
    if (c === '"' || c === "'" || c === '`') { q = c; continue; }
    if (c === '{') d++; else if (c === '}') { d--; if (d === 0) return text.slice(0, k + 1); } }
  return text;
}
(async () => {
  const proxy = process.env.HTTPS_PROXY;
  const browser = await chromium.launch(url.startsWith('https') && proxy ? { proxy: { server: proxy } } : {});
  const page = await browser.newPage();
  await page.goto(url, { waitUntil: 'networkidle' });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Runtime.enable'); await cdp.send('Debugger.enable');
  const src = async (obj) => (await cdp.send('Runtime.callFunctionOn', { objectId: obj.objectId, functionDeclaration: 'function(){return String(this)}', returnByValue: true })).result.value;
  const listenersOf = async (objectId, types) => {
    const { listeners } = await cdp.send('DOMDebugger.getEventListeners', { objectId, depth: 0 });
    const out = [];
    for (const l of listeners.filter(l => types.includes(l.type))) {
      let code = l.handler ? await src(l.handler) : null;
      if (code === null && l.scriptId) { const { scriptSource } = await cdp.send('Debugger.getScriptSource', { scriptId: l.scriptId }); const lines = scriptSource.split('\n'); code = cut((lines[l.lineNumber] || '').slice(l.columnNumber, l.columnNumber + 2000)); }
      out.push({ type: l.type, code: code ?? '?' });
    }
    return out;
  };
  const { result: list } = await cdp.send('Runtime.evaluate', { expression: 'Array.from(document.querySelectorAll("button, input[type=submit], [role=button]"))' });
  const { result: props } = await cdp.send('Runtime.getProperties', { objectId: list.objectId, ownProperties: true });
  const els = props.filter(p => /^\d+$/.test(p.name)).map(p => p.value);
  console.log(url);
  for (const el of els) {
    const info = (await cdp.send('Runtime.callFunctionOn', { objectId: el.objectId, returnByValue: true, functionDeclaration: `function(){
      const k = Object.keys(this).find(k => k.startsWith('__reactProps'));
      const rp = k ? this[k] : null;
      const isSubmit = !!this.form && (this.type === 'submit');
      return { label: (this.innerText || this.value || '').trim().slice(0, 30),
               reactOnClick: rp ? (rp.onClick ? String(rp.onClick) : null) : undefined,
               isSubmit, formHasAction: isSubmit && !!this.form.getAttribute('action'),
               reactOnSubmit: isSubmit ? (() => { const fk = Object.keys(this.form).find(k => k.startsWith('__reactProps')); return fk && this.form[fk].onSubmit ? String(this.form[fk].onSubmit) : null; })() : null,
               inLink: !!this.closest('a[href]') };
    }` })).result.value;
    const own = await listenersOf(el.objectId, CLICKISH);
    let formListeners = [];
    if (info.isSubmit) {
      const form = (await cdp.send('Runtime.callFunctionOn', { objectId: el.objectId, functionDeclaration: 'function(){return this.form}' })).result;
      formListeners = await listenersOf(form.objectId, ['submit']);
    }
    const reactManaged = info.reactOnClick !== undefined; // React가 관리하는 버튼이면 React가 붙인 빈 자리표시 함수는 무시
    const handlers = [...(reactManaged ? [] : own.map(h => h.code)), ...formListeners.map(h => h.code), info.reactOnClick, info.reactOnSubmit].filter(Boolean);
    let verdict;
    if (info.inLink || info.formHasAction) verdict = '처리 있음 (링크/폼 action)';
    else if (handlers.length === 0) verdict = '처리 없음';
    else if (handlers.every(h => EMPTY.test(h))) verdict = '빈 처리';
    else verdict = '처리 있음';
    console.log('  ' + JSON.stringify({ label: info.label, verdict, handlers: handlers.map(h => h.replace(/\s+/g, ' ').slice(0, 70)) }));
  }
  await browser.close();
})().catch(e => { console.error('ERR', e.message); process.exit(1); });
