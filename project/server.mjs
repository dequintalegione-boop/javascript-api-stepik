import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const staticFiles = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/app.mjs', ['app.mjs', 'text/javascript; charset=utf-8']],
  ['/api.mjs', ['api.mjs', 'text/javascript; charset=utf-8']]
]);
const statuses = new Set(['new', 'in_progress', 'done']);
const initial = [
  { id: 1, title: 'Монитор не включается', status: 'new', version: 1 },
  { id: 2, title: 'Ноутбук шумит', status: 'in_progress', version: 1 },
  { id: 3, title: 'Заменить кабель питания', status: 'done', version: 1 }
];

function json(res, status, value) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(value));
}

async function body(req) {
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] ?? '')) {
    return null;
  }
  let text = '';
  for await (const chunk of req) text += chunk;
  try {
    const value = JSON.parse(text);
    return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
}

export function createServer({ failFirstList = false } = {}) {
  const tickets = new Map(initial.map(item => [item.id, { ...item }]));
  let nextId = initial.length + 1;
  let mustFail = failFirstList;
  return http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      const { pathname, searchParams } = url;
      if (req.method === 'GET' && staticFiles.has(pathname)) {
        const [file, type] = staticFiles.get(pathname);
        const contents = await readFile(new URL(file, import.meta.url));
        res.writeHead(200, { 'Content-Type': type });
        return res.end(contents);
      }
      if (req.method === 'GET' && pathname === '/tickets') {
        if (mustFail) {
          mustFail = false;
          return json(res, 503, { message: 'Учебный временный сбой. Попробуйте ещё раз.' });
        }
        const query = (searchParams.get('q') ?? '').trim().toLowerCase();
        const status = searchParams.get('status') ?? '';
        if (status && !statuses.has(status)) return json(res, 400, { message: 'Неизвестный статус' });
        return json(res, 200, [...tickets.values()].filter(ticket =>
          ticket.title.toLowerCase().includes(query) && (!status || ticket.status === status)
        ));
      }
      if (req.method === 'POST' && pathname === '/tickets') {
        const fields = await body(req);
        const title = typeof fields?.title === 'string' ? fields.title.trim() : '';
        if (!title || title.length > 100) return json(res, 400, { message: 'Введите название от 1 до 100 символов' });
        const ticket = { id: nextId++, title, status: 'new', version: 1 };
        tickets.set(ticket.id, ticket);
        res.setHeader('Location', '/tickets/' + ticket.id);
        return json(res, 201, ticket);
      }
      const match = pathname.match(/^\/tickets\/(\d+)$/);
      if (match) {
        const id = Number(match[1]);
        if (req.method === 'GET') {
          const ticket = tickets.get(id);
          return ticket ? json(res, 200, ticket) : json(res, 404, { message: 'Заявка не найдена' });
        }
        if (req.method === 'PATCH') {
          const fields = await body(req);
          // Читаем текущую версию после ожидания тела, перед изменением записи.
          const ticket = tickets.get(id);
          if (!ticket) return json(res, 404, { message: 'Заявка не найдена' });
          if (!statuses.has(fields?.status) || !Number.isInteger(fields?.version)) {
            return json(res, 400, { message: 'Укажите статус и версию заявки' });
          }
          if (fields.version !== ticket.version) return json(res, 409, { message: 'Заявка уже изменилась. Обновите список.' });
          const updated = { ...ticket, status: fields.status, version: ticket.version + 1 };
          tickets.set(id, updated);
          return json(res, 200, updated);
        }
        if (req.method === 'DELETE') {
          if (!tickets.delete(id)) return json(res, 404, { message: 'Заявка не найдена' });
          res.writeHead(204);
          return res.end();
        }
      }
      return json(res, 404, { message: 'Маршрут не найден' });
    } catch {
      return json(res, 500, { message: 'Не удалось обработать запрос' });
    }
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT ?? 8000);
  createServer({ failFirstList: process.argv.includes('--fail-first') })
    .listen(port, '127.0.0.1', () => console.log('Доска заявок: http://127.0.0.1:' + port));
}
