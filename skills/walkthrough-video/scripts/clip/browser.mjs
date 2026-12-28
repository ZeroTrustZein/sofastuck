// Finds a browser that is already on this computer and lets it draw the clip, without a window.
// Page and video travel over a private address on this computer only (127.0.0.1), so nothing else is needed.
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';

export function findBrowser(asked = process.env.CLIP_BROWSER) {
  if (asked) { if (!fs.existsSync(asked)) throw new Error(`There is no browser at ${asked}.`); return asked; }
  const e = process.env, on = { win32: [e.PROGRAMFILES, e['PROGRAMFILES(X86)'], e.LOCALAPPDATA].filter(Boolean).flatMap((d) => ['Google/Chrome/Application/chrome.exe', 'Microsoft/Edge/Application/msedge.exe', 'BraveSoftware/Brave-Browser/Application/brave.exe', 'Chromium/Application/chrome.exe'].map((p) => path.join(d, p))),
    darwin: ['/Applications', path.join(os.homedir(), 'Applications')].flatMap((d) => ['Google Chrome', 'Microsoft Edge', 'Brave Browser', 'Chromium'].map((n) => `${d}/${n}.app/Contents/MacOS/${n}`)) };
  const list = on[process.platform] || (e.PATH || '').split(':').flatMap((d) => ['google-chrome', 'google-chrome-stable', 'microsoft-edge', 'microsoft-edge-stable', 'brave-browser', 'chromium', 'chromium-browser'].map((n) => path.join(d, n)));
  // the best known names first, wherever they are
  const order = (p) => ['chrome', 'edge', 'brave'].findIndex((n) => path.basename(p).toLowerCase().includes(n) && !/chromium/i.test(p)); return list.filter((p) => fs.existsSync(p)).sort((a, b) => (order(a) + 9) % 9 - (order(b) + 9) % 9)[0] || null;
}

/** Draws in `browser`. Resolves with the finished file, or with nothing when only single pictures were asked for. */
export function drawIn(browser, html, query, { onStep = () => {}, onPicture = () => {}, quiet = 120 } = {}) {
  const key = randomBytes(12).toString('hex'), own = fs.mkdtempSync(path.join(os.tmpdir(), 'clip-'));
  return new Promise((done, fail) => {
    let child = null, timer = null, over = false, said = ''; const stop = () => { child?.kill(); }; process.on('exit', stop); // never leaves a browser behind
    const end = (err, value) => { if (over) return; over = true; clearTimeout(timer); process.off('exit', stop); stop(); server.close(); server.closeAllConnections?.(); const tidy = (n) => { try { fs.rmSync(own, { recursive: true, force: true }); } catch { if (n) setTimeout(() => tidy(n - 1), 400); } }; setTimeout(() => tidy(50), 300); if (err) fail(err); else done(value); };
    const alive = () => { clearTimeout(timer); timer = setTimeout(() => end(new Error(`The browser stopped answering for ${quiet} seconds. Close other heavy programs and try again, or use "page" and press Save clip yourself.`)), quiet * 1000); };
    const server = http.createServer((q, s) => {
      if (q.method === 'GET') { if (new URL(q.url, 'http://x').searchParams.get('to') !== key) { s.statusCode = 404; return s.end(); } alive(); s.setHeader('content-type', 'text/html; charset=utf-8'); return s.end(html); }
      const [, k, what] = q.url.split('/'); if (k !== key) { s.statusCode = 404; return s.end(); }
      const parts = []; q.on('data', (d) => parts.push(d)); q.on('end', () => { s.end('ok'); alive(); const body = Buffer.concat(parts); if (what === 'step') onStep(Number(body)); else if (what.startsWith('picture-')) onPicture(what.slice(8), body); else if (what === 'file') end(null, body); else if (what === 'done') end(null, null); else if (what === 'fail') end(new Error(String(body))); });
    });
    server.listen(0, '127.0.0.1', () => {
      const url = `http://127.0.0.1:${server.address().port}/?${new URLSearchParams({ ...query, to: key })}`;
      child = spawn(browser, ['--headless=new', `--user-data-dir=${own}`, '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--mute-audio', '--window-size=800,600', '--enable-unsafe-swiftshader', ...(process.getuid?.() === 0 ? ['--no-sandbox'] : []), url], { stdio: ['ignore', 'ignore', 'pipe'] });
      child.stderr.on('data', (d) => { said = (said + d).slice(-600); }); child.on('error', (e) => end(new Error(`The browser could not be started: ${e.message}`))); child.on('exit', () => setTimeout(() => end(new Error(`The browser closed before the clip was ready.${said ? ` It said: ${said.trim().split('\n').pop()}` : ''}`)), 500)); alive();
    });
  });
}
