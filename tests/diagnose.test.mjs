// Quy tắc đánh giá hình dạng và số lần: npm run test:unit
import { test } from 'node:test';
import assert from 'node:assert';
import { diagnose } from '../public/diagnose.js';

const NOW = new Date(2026, 11, 30, 20, 0);
// days(n, types): mỗi phần tử trong types là một lần đi, cách đây n ngày
const day = (ago, ...types) => types.map((k, i) => ({ t: new Date(2026, 11, 30 - ago, 6 + i, 0).getTime(), k }));
const each = (from, to, ...types) => Array.from({ length: to - from + 1 }, (_, i) => day(from + i, ...types)).flat();
const run = entries => diagnose(entries.sort((a, b) => a.t - b.t), NOW);

test('chưa ghi gì thì chưa đủ dữ liệu', () => {
  const d = run([]);
  assert.strictEqual(d.level, 'unknown');
  assert.deepStrictEqual(d.advice, []);
  assert.deepStrictEqual(d.notes, []);
});
test('mỗi ngày một lần loại 4 là ổn', () => {
  const d = run(each(0, 6, 4));
  assert.deepStrictEqual([d.level, d.shape.code, d.frequency.code], ['ok', 'ok', 'ok']);
  assert.deepStrictEqual(d.byType, [0, 0, 0, 7, 0, 0, 0]);
});
test('mới ghi vài ngày thì chưa kết luận về số lần', () => {
  const d = run(each(0, 2, 4));
  assert.strictEqual(d.frequency.code, 'unknown');
  assert.strictEqual(d.level, 'unknown');
});
test('phân cứng trên một phần tư số lần', () => {
  const d = run([...each(0, 3, 4), ...each(4, 6, 1)]);
  assert.strictEqual(d.shape.code, 'hard');
  assert.strictEqual(d.title, 'Có dấu hiệu táo bón');
});
test('dưới 3 lần một tuần', () => {
  const d = run([...day(1, 4), ...day(5, 4), ...day(9, 4)]);
  assert.strictEqual(d.frequency.code, 'low');
  assert.strictEqual(d.title, 'Có dấu hiệu táo bón');
});
test('táo bón 3 tuần liền thì nên đi khám', () => {
  const d = run([0, 3, 8, 11, 15, 18].flatMap(ago => day(ago, 2)));
  assert.strictEqual(d.level, 'doctor');
});
test('một ngày tiêu chảy: để ý, chưa cần khám', () => {
  const d = run([...each(1, 6, 4), ...day(0, 7, 7, 6)]);
  assert.strictEqual(d.level, 'watch');
  assert.ok(d.notes.some(n => n.startsWith('Hôm nay')));
  assert.ok(d.advice.some(a => a.includes('oresol')));
});
test('tiêu chảy 3 ngày liền thì nên đi khám', () => {
  const d = run([...each(0, 2, 6, 7, 6), ...each(3, 6, 4)]);
  assert.strictEqual(d.level, 'doctor');
  assert.strictEqual(d.title, 'Nên đi khám');
});
test('số lần tăng gấp đôi so với thói quen', () => {
  const d = run([...each(0, 6, 4, 4), ...each(7, 27, 4)]);
  assert.strictEqual(d.frequency.code, 'up');
});
test('lâu không ghi thì nhắc, không tự kết luận', () => {
  const d = run(each(10, 20, 4));
  assert.strictEqual(d.level, 'unknown');
  assert.ok(d.notes.some(n => n.includes('10 ngày chưa ghi')));
});
