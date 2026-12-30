// Nhận ra trình duyệt trong ứng dụng và tạo link mở ngoài: npm run test:unit
import { test } from 'node:test';
import assert from 'node:assert';
import { externalTarget } from '../public/open-external.js';

const PAGE = 'https://example.github.io/app/#moi=abc.12345678';
const UA = {
  chromeAndroid: 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36',
  zaloAndroid: 'Mozilla/5.0 (Linux; Android 14; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/126.0 Mobile Safari/537.36 Zalo android/1',
  safari: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
  chromeIos: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/126.0 Mobile/15E148 Safari/604.1',
  messengerIos: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/MessengerForiOS;FBAV/470.0]',
  unknownIosApp: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148',
  desktop: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36'
};

test('trình duyệt thật thì không chuyển', () => {
  for (const name of ['chromeAndroid', 'safari', 'chromeIos', 'desktop']) assert.strictEqual(externalTarget(UA[name], PAGE), null, name);
});
test('Android trong Zalo: intent giữ nguyên mã mời', () => {
  const t = externalTarget(UA.zaloAndroid, PAGE);
  assert.strictEqual(t.os, 'android');
  assert.ok(t.url.startsWith('intent://example.github.io/app/#moi=abc.12345678#Intent;scheme=https;'));
});
test('iPhone trong Messenger hoặc app lạ: thử mở Safari', () => {
  for (const name of ['messengerIos', 'unknownIosApp'])
    assert.strictEqual(externalTarget(UA[name], PAGE).url, 'x-safari-https://example.github.io/app/#moi=abc.12345678', name);
});
test('app đã thêm vào màn hình chính thì không chuyển', () => {
  assert.strictEqual(externalTarget(UA.unknownIosApp, PAGE, true), null);
});
