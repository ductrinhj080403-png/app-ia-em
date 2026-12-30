// Hai tài khoản chung sổ trên trình giả lập Firebase: npm run test:e2e
// Bài kiểm tra tự mở máy chủ tĩnh cho public/, SDK Firebase lấy từ node_modules.
const { chromium } = require('playwright');
const assert = require('assert');
const fs = require('fs');
const http = require('http');
const path = require('path');

const PUBLIC = path.join(__dirname, '..', 'public');
const SDK = path.dirname(require.resolve('firebase/package.json'));
const BASE = 'http://127.0.0.1:5000/';
const PASSWORD = 'matkhau123'; // chỉ dùng cho tài khoản giả trên trình giả lập
const CONFIG = 'export const firebaseConfig={apiKey:"fake",authDomain:"demo-sodiia.firebaseapp.com",projectId:"demo-sodiia",appId:"1:1:web:1",useEmulator:true};';
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const errors = [];

const server = http.createServer((req, res) => {
  const name = path.basename(new URL(req.url, BASE).pathname) || 'index.html';
  const file = path.join(PUBLIC, name);
  if (!fs.existsSync(file)) return res.writeHead(404).end();
  res.writeHead(200, { 'content-type': TYPES[path.extname(name)] }).end(fs.readFileSync(file));
});

async function device(browser, label) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.route('**/config.js', r => r.fulfill({ contentType: 'text/javascript', body: CONFIG }));
  await ctx.route('https://www.gstatic.com/firebasejs/**', r => r.fulfill({
    contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' },
    body: fs.readFileSync(path.join(SDK, path.basename(r.request().url())))
  }));
  const p = await ctx.newPage();
  p.on('pageerror', e => errors.push(label + ': ' + e.message));
  p.on('console', m => { if (m.type() === 'error') errors.push(label + ' console: ' + m.text().slice(0, 200)); });
  return p;
}
const cards = p => p.$$eval('#people .person', a => a.map(x => x.querySelector('.who').textContent + '=' + x.querySelector('.big').textContent));
const settle = p => p.waitForTimeout(1500);
const step = name => console.log('ok  ' + name);
async function signUp(p, name, email) {
  await p.waitForSelector('#auth', { state: 'visible' });
  if ((await p.textContent('#switch')).startsWith('Chưa')) await p.click('#switch');
  await p.fill('#name', name);
  await p.fill('#email', email);
  await p.fill('#password', PASSWORD);
  await p.click('#submit');
  await p.waitForSelector('#app', { state: 'visible' });
}

(async () => {
  await fetch('http://127.0.0.1:8080/emulator/v1/projects/demo-sodiia/databases/(default)/documents', { method: 'DELETE' });
  await fetch('http://127.0.0.1:9099/emulator/v1/projects/demo-sodiia/accounts', { method: 'DELETE' });
  await new Promise(done => server.listen(5000, '127.0.0.1', done));
  const browser = await chromium.launch();
  const a = await device(browser, 'A'), b = await device(browser, 'B'), c = await device(browser, 'C');

  await a.goto(BASE);
  await signUp(a, 'Anh', 'anh@example.com');
  await settle(a);
  await a.click('#go');
  await a.click('#bristol button:nth-child(4)');
  await settle(a);
  assert.deepStrictEqual(await cards(a), ['Bạn=1']);
  assert.strictEqual(await a.$eval('#list select', s => s.value), '4');
  step('đăng ký, ghi một lần, chọn loại');
  assert.strictEqual(await a.textContent('#verdict'), 'Chưa đủ dữ liệu');
  assert.deepStrictEqual(await a.$$eval('#dist b', x => x.map(e => e.textContent)), ['0', '0', '0', '1', '0', '0', '0']);
  step('chẩn đoán đếm đúng loại và chờ đủ dữ liệu');
  await a.click('#backBox summary');
  await a.fill('#back', '0026-01-01T10:00');
  await a.click('#addBack');
  await settle(a);
  assert.match(await a.textContent('#notice'), /từ năm 2000/);
  assert.strictEqual(await a.inputValue('#back'), '0026-01-01T10:00');
  assert.strictEqual(await a.textContent('#sTotal'), '1');
  step('ghi bù gõ nhầm năm bị chặn');

  const link = await a.inputValue('#link');
  assert.match(link, /#moi=\w+\.\w{20}$/);
  await b.goto(link);
  await signUp(b, 'Em', 'em@example.com');
  await b.waitForSelector('#invite', { state: 'visible' });
  await b.click('#inviteYes');
  await settle(b); await settle(a);
  assert.deepStrictEqual(await cards(b), ['Bạn=0', 'Anh=1']);
  assert.deepStrictEqual(await cards(a), ['Bạn=1', 'Em=0']);
  step('nhận lời mời, hai bên thấy nhau');

  await b.click('#go');
  await b.click('#bristol button:nth-child(3)');
  await b.waitForTimeout(1300);
  await b.click('#go');
  await settle(a);
  assert.deepStrictEqual(await cards(a), ['Bạn=1', 'Em=2']);
  await a.click('#done');
  await a.click('#people .person:nth-child(2)');
  await settle(a);
  assert.strictEqual(await a.textContent('#viewing'), 'Sổ của Em');
  assert.strictEqual(await a.$$eval('#list li', l => l.length), 2);
  assert.strictEqual(await a.$$eval('#list select', l => l.length), 0);
  assert.ok(await a.isHidden('#backBox'));
  step('cập nhật trực tiếp, sổ người kia chỉ xem');

  await a.reload();
  await a.waitForSelector('#app', { state: 'visible' });
  await settle(a);
  assert.deepStrictEqual(await cards(a), ['Bạn=1', 'Em=2']);
  step('tải lại vẫn còn dữ liệu');

  await b.click('#undo');
  await settle(b); await settle(a);
  assert.deepStrictEqual(await cards(a), ['Bạn=1', 'Em=1']);
  await b.click('#list li button');
  await b.click('#list li button');
  await settle(b); await settle(a);
  assert.deepStrictEqual(await cards(a), ['Bạn=1', 'Em=0']);
  step('hoàn tác và xóa');

  await c.goto(BASE);
  await signUp(c, 'Lạ', 'la@example.com');
  await settle(c);
  assert.deepStrictEqual(await cards(c), ['Bạn=0']);
  step('người thứ ba chỉ thấy mình');

  await a.click('summary >> text=Đang chung sổ với ai');
  await a.click('#shares button');
  await a.click('#shares button');
  await settle(a); await settle(b);
  assert.deepStrictEqual(await cards(a), ['Bạn=1']);
  assert.deepStrictEqual(await cards(b), ['Bạn=0']);
  await b.goto('about:blank');
  await b.goto(link);
  await b.waitForSelector('#invite', { state: 'visible' });
  await b.click('#inviteYes');
  await settle(b);
  assert.match(await b.textContent('#notice'), /hết hiệu lực/);
  assert.deepStrictEqual(await cards(b), ['Bạn=0']);
  step('ngừng chia sẻ, link cũ bị từ chối');

  await a.click('#logout');
  await a.waitForSelector('#auth', { state: 'visible' });
  await settle(a);
  if ((await a.textContent('#switch')).startsWith('Đã')) await a.click('#switch');
  await a.fill('#email', 'anh@example.com');
  await a.fill('#password', PASSWORD);
  await a.click('#submit');
  await a.waitForSelector('#app', { state: 'visible' });
  await settle(a);
  assert.deepStrictEqual(await cards(a), ['Bạn=1']);
  step('đăng xuất rồi đăng nhập lại');

  assert.ok(await a.isHidden('#external'));
  step('trình duyệt thường không thấy khung mở ngoài');

  // Link bấm trong Zalo trên Android: tự chuyển ra ngoài, kể cả khi mạng chậm, và trang vẫn phải chạy.
  const zalo = await browser.newContext({ userAgent: 'Mozilla/5.0 (Linux; Android 14; wv) AppleWebKit/537.36 Chrome/126 Mobile Safari/537.36 Zalo' });
  await zalo.route('https://app.test/**', async r => {
    const name = path.basename(new URL(r.request().url()).pathname) || 'index.html';
    if (name === 'app.js') await new Promise(done => setTimeout(done, 1500));
    const body = name === 'config.js' ? 'export const firebaseConfig = null;' : fs.readFileSync(path.join(PUBLIC, name));
    await r.fulfill({ contentType: TYPES[path.extname(name)], body });
  });
  await zalo.route('https://www.gstatic.com/firebasejs/**', r => r.fulfill({
    contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' },
    body: fs.readFileSync(path.join(SDK, path.basename(r.request().url())))
  }));
  const z = await zalo.newPage();
  const redirects = [];
  z.on('request', r => { if (r.url().startsWith('intent:')) redirects.push(r.url()); });
  await z.goto('https://app.test/#moi=abc.12345678', { waitUntil: 'commit' });
  await z.waitForSelector('#setup', { state: 'visible', timeout: 15000 });
  await z.waitForTimeout(1500);
  assert.ok(await z.isVisible('#external'));
  assert.match(await z.getAttribute('#openOutside', 'href'), /^intent:\/\/app\.test\/#moi=abc\.12345678#Intent;/);
  assert.strictEqual(redirects.length, 1);
  await zalo.close();
  step('mở trong Zalo: tự chuyển một lần, trang không bị kẹt');

  assert.deepStrictEqual(errors, []);
  step('không có lỗi trên trang');
  await browser.close();
  server.close();
})().catch(e => { console.error(e.message, errors); process.exit(1); });
