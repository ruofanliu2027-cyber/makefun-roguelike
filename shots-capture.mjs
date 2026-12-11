// shots-capture.mjs — real renders of the game via headless Chromium (CDP).
// Stages deterministic scenes with ?scene= and saves 1280x900 JPEGs.
// Usage: node shots-capture.mjs
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const policy = '/tmp/hatch-webgl-policy.txt';
writeFileSync(policy, 'hatch-webgl-all-origins-v1\n');
const policySha = createHash('sha256').update('hatch-webgl-all-origins-v1\n').digest('hex');
const port = 9333;
const chrome = spawn('/opt/meta-chromium/chrome', [
  '--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars',
  '--allow-file-access-from-files',
  `--hatch-webgl-allowed-domains-file=${policy}`,
  `--hatch-webgl-allowed-domains-sha256=${policySha}`,
  `--remote-debugging-port=${port}`,
  '--window-size=1280,900',
  'about:blank',
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function wsUrl() {
  for (let i = 0; i < 50; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/list`);
      const list = await res.json();
      const page = list.find((t) => t.type === 'page');
      if (page) return page.webSocketDebuggerUrl;
    } catch { /* not up yet */ }
    await sleep(200);
  }
  throw new Error('chromium did not start');
}

const ws = new WebSocket(await wsUrl());
await new Promise((r) => ws.addEventListener('open', r, { once: true }));
let seq = 0;
const pending = new Map();
ws.addEventListener('message', (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    pending.get(msg.id)(msg.result);
    pending.delete(msg.id);
  }
});
const send = (method, params = {}) => new Promise((resolve) => {
  const id = ++seq;
  pending.set(id, resolve);
  ws.send(JSON.stringify({ id, method, params }));
});

await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', {
  width: 1280, height: 900, deviceScaleFactor: 1, mobile: false,
});

const scenes = [
  ['1-cover.jpg', 'cover'],
  ['2-encounter.jpg', 'encounter'],
  ['3-changed-pass.jpg', 'changed'],
  ['4-outcome.jpg', 'end'],
];
mkdirSync(join(here, 'screenshots'), { recursive: true });
for (const [name, scene] of scenes) {
  const url = `file://${join(here, 'game', 'index.html')}?scene=${scene}&seed=MOUNTAIN-7`;
  await send('Page.navigate', { url });
  await sleep(900);
  const shot = await send('Page.captureScreenshot', {
    format: 'jpeg', quality: 82, captureBeyondViewport: false,
  });
  writeFileSync(join(here, 'screenshots', name), Buffer.from(shot.data, 'base64'));
  console.log('wrote', name);
}
ws.close();
chrome.kill();
