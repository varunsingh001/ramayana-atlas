// CDP screenshot driver. Usage: node shot.mjs <url> <out.png> <width> <height> [steps]
// steps: comma list of actions after ready: "key:ArrowRight", "wait:1500", "shot:<file>"
import { spawn } from 'node:child_process';
import { writeFileSync, mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const [url, out, w = '1280', h = '860', stepsArg = ''] = process.argv.slice(2);
// steps may be given inline or as @file (one step per line)
const steps = stepsArg.startsWith('@') ? readFileSync(stepsArg.slice(1), 'utf8').split('\n').map(s => s.trim()).filter(Boolean).join(';;') : stepsArg;
const port = 9300 + Math.floor(Math.random() * 500);
const prof = mkdtempSync(join(process.env.SCRATCH ?? tmpdir(), 'prof-'));
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', [
  '--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${prof}`,
  '--use-angle=swiftshader', '--enable-unsafe-swiftshader', `--window-size=${w},${h}`, '--hide-scrollbars', 'about:blank',
], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));

try {
  let targets;
  for (let i = 0; i < 50; i++) {
    try { targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); break; } catch { await sleep(200); }
  }
  const page = targets.find(t => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise(r => ws.addEventListener('open', r));
  let id = 0;
  const pending = new Map();
  const logs = [];
  ws.addEventListener('message', ev => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
    if (m.method === 'Runtime.exceptionThrown') logs.push('EXCEPTION ' + JSON.stringify(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text));
    if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(m.params.type)) logs.push(m.params.type + ' ' + m.params.args.map(a => a.value ?? a.description).join(' '));
  });
  const send = (method, params = {}) => new Promise(r => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: +w, height: +h, deviceScaleFactor: 1, mobile: +w < 600 });
  await send('Page.navigate', { url });
  const t0 = Date.now();
  for (;;) {
    const r = await send('Runtime.evaluate', { expression: 'document.body && document.body.dataset.ready === "1"', returnByValue: true });
    if (r.result?.result?.value) break;
    if (Date.now() - t0 > 90000) { console.log('TIMEOUT waiting for ready'); break; }
    await sleep(300);
  }
  console.log(`ready after ${Date.now() - t0} ms`);
  await sleep(1500);
  const shoot = async file => {
    const s = await send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(file, Buffer.from(s.result.data, 'base64'));
    console.log('wrote', file);
  };
  for (const step of steps.split(';;').filter(Boolean)) {
    const [kind, arg] = step.split(/:(.*)/);
    if (kind === 'wait') await sleep(+arg);
    else if (kind === 'shot') await shoot(arg);
    else if (kind === 'key') {
      const code = arg === ' ' ? 'Space' : arg;
      await send('Input.dispatchKeyEvent', { type: 'keyDown', key: arg, code, windowsVirtualKeyCode: arg === 'ArrowRight' ? 39 : arg === 'ArrowLeft' ? 37 : 32 });
      await send('Input.dispatchKeyEvent', { type: 'keyUp', key: arg, code });
    } else if (kind === 'move') {
      const [x, y] = arg.split(':').map(Number);
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, pointerType: 'mouse' });
    } else if (kind === 'clickloc' || kind === 'click') {
      let x, y;
      if (kind === 'clickloc') {
        const r = await send('Runtime.evaluate', { returnByValue: true, expression:
          `(() => { const y = window.__yatra; const l = y.content.locations.get(${JSON.stringify(arg)}); const p = y.lonLatToPixel(l.lon, l.lat); return y.camera.toScreen(p.x, p.y); })()` });
        ({ x, y } = r.result.result.value);
      } else [x, y] = arg.split(':').map(Number);
      for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) {
        await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1, pointerType: 'mouse' });
      }
      console.log(`clicked ${arg} at ${Math.round(x)},${Math.round(y)}`);
    } else if (kind === 'eval') {
      const r = await send('Runtime.evaluate', { expression: arg, returnByValue: true, awaitPromise: true });
      const ex = r.result?.exceptionDetails;
      console.log('eval:', ex ? 'EXCEPTION ' + (ex.exception?.description ?? ex.text) : JSON.stringify(r.result?.result?.value));
    }
  }
  await shoot(out);
  for (const l of logs) console.log(l);
  ws.close();
} finally {
  chrome.kill();
  await new Promise(r => chrome.once('exit', r));
  // don't leave Chrome profiles behind (~12 MB each); retry while Chrome's helpers release files
  for (let i = 0; i < 10; i++) {
    try { rmSync(prof, { recursive: true, force: true, maxRetries: 3 }); break; } catch { await sleep(300); }
  }
}
