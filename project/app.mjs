import { createApi } from './api.mjs';

const api = createApi();
const form = document.querySelector('#create');
const query = document.querySelector('#query');
const filter = document.querySelector('#filter');
const list = document.querySelector('#tickets');
const status = document.querySelector('#status');
const errorText = document.querySelector('#action-error');

const labels = { new: 'Новая', in_progress: 'В работе', done: 'Готова' };
const next = { new: 'in_progress', in_progress: 'done' };
let activeRequest;
let searchTimer;

async function refresh() {
  activeRequest?.abort();
  const controller = new AbortController();
  activeRequest = controller;
  status.textContent = 'Загружаем заявки…';
  try {
    const items = await api.list({
      query: query.value, status: filter.value, signal: controller.signal
    });
    if (controller !== activeRequest) return;
    list.replaceChildren(...items.map(buildRow));
    status.textContent = items.length ? 'Найдено: ' + items.length : 'Нет заявок по этому фильтру.';
  } catch (error) {
    if (controller !== activeRequest || error.name === 'AbortError') return;
    status.textContent = 'Не удалось загрузить список. Нажмите «Обновить список». ' + error.message;
  }
}

function buildRow(ticket) {
  const row = document.createElement('li');
  const title = document.createElement('span');
  title.className = 'ticket-title';
  title.textContent = '#' + ticket.id + ' ' + ticket.title + ' · ' + labels[ticket.status];
  row.append(title);

  function addAction(label, action) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.addEventListener('click', async () => {
      const buttons = [...row.querySelectorAll('button')];
      buttons.forEach(item => { item.disabled = true; });
      errorText.textContent = '';
      try {
        await action();
        await refresh();
      } catch (error) {
        errorText.textContent = error.message;
      } finally {
        buttons.forEach(item => { item.disabled = false; });
      }
    });
    row.append(button);
  }

  if (next[ticket.status]) {
    const target = next[ticket.status];
    addAction('Сменить статус на «' + labels[target] + '»', () => api.update(ticket, target));
  }
  addAction('Удалить', () => window.confirm('Удалить заявку #' + ticket.id + '?') ? api.remove(ticket.id) : undefined);
  return row;
}

form.addEventListener('submit', async event => {
  event.preventDefault();
  const button = form.querySelector('button');
  if (button.disabled) return;
  const title = new FormData(form).get('title').trim();
  if (!title) {
    errorText.textContent = 'Введите название заявки.';
    return;
  }
  button.disabled = true;
  errorText.textContent = '';
  try {
    await api.create(title);
    form.reset();
    await refresh();
  } catch (error) {
    errorText.textContent = error.message;
  } finally {
    button.disabled = false;
  }
});

query.addEventListener('input', () => {
  activeRequest?.abort();
  activeRequest = null;
  clearTimeout(searchTimer);
  searchTimer = setTimeout(refresh, 200);
});
filter.addEventListener('change', refresh);
document.querySelector('#refresh').addEventListener('click', refresh);
refresh();
