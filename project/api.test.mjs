import assert from 'node:assert/strict';
import test from 'node:test';
import { once } from 'node:events';
import { createServer } from './server.mjs';
import { createApi } from './api.mjs';

async function boot(t, options) {
  const server = createServer(options).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = 'http://127.0.0.1:' + server.address().port;
  return { base, api: createApi(base) };
}

test('главная и оба модуля загружаются', async t => {
  const { base } = await boot(t);
  for (const path of ['/', '/api.mjs', '/app.mjs']) {
    assert.equal((await fetch(base + path)).status, 200);
  }
});
test('поиск, пустая выдача и статус', async t => {
  const { api } = await boot(t);
  assert.deepEqual((await api.list({ query: ' МОНиТОР ' })).map(x => x.id), [1]);
  assert.deepEqual(await api.list({ query: 'несуществующая модель' }), []);
  assert.deepEqual((await api.list({ status: 'done' })).map(x => x.id), [3]);
});
test('создание, чтение, обновление и удаление', async t => {
  const { api } = await boot(t);
  const created = await api.create(' Клавиатура не работает ');
  assert.equal(created.title, 'Клавиатура не работает');
  assert.equal(created.status, 'new');
  assert.deepEqual(await api.read(created.id), created);
  const updated = await api.update(created, 'in_progress');
  assert.equal(updated.version, 2);
  assert.equal(await api.remove(updated.id), null);
  await assert.rejects(api.read(updated.id), { status: 404 });
});
test('пустой заголовок и конфликт версии', async t => {
  const { api } = await boot(t);
  await assert.rejects(api.create('  '), { status: 400 });
  const original = await api.read(1);
  await api.update(original, 'done');
  await assert.rejects(api.update(original, 'in_progress'), { status: 409 });
});
test('первый временный сбой проходит после повтора', async t => {
  const { api } = await boot(t, { failFirstList: true });
  await assert.rejects(api.list(), { status: 503 });
  assert.equal((await api.list()).length, 3);
});
