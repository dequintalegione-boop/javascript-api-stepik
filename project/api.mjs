export class ApiError extends Error {
  constructor(status, text) {
    super(text);
    this.status = status;
  }
}

function isTicket(item) {
  return Number.isInteger(item?.id) && typeof item.title === 'string' &&
    ['new', 'in_progress', 'done'].includes(item.status) && Number.isInteger(item.version);
}

export function createApi(base = '') {
  async function send(path, { method = 'GET', data, signal } = {}) {
    const headers = { Accept: 'application/json' };
    if (data !== undefined) headers['Content-Type'] = 'application/json';
    const response = await fetch(base + path, {
      method, headers, signal, body: data === undefined ? undefined : JSON.stringify(data)
    });
    if (response.status === 204) return null;
    const value = await response.json().catch(error => {
      if (error.name === 'AbortError') throw error;
      if (!response.ok) throw new ApiError(response.status, 'Ошибка HTTP ' + response.status);
      throw new Error('В ответе сервера не удалось прочитать JSON');
    });
    if (!response.ok) throw new ApiError(response.status, value?.message ?? 'Ошибка HTTP ' + response.status);
    return value;
  }

  return {
    async list({ query = '', status = '', signal } = {}) {
      const params = new URLSearchParams({ q: query });
      if (status) params.set('status', status);
      const items = await send('/tickets?' + params, { signal });
      if (!Array.isArray(items) || !items.every(isTicket)) throw new Error('Ожидался список заявок');
      return items;
    },
    async read(id) {
      const ticket = await send('/tickets/' + id);
      if (!isTicket(ticket)) throw new Error('Ожидалась заявка');
      return ticket;
    },
    create(title) {
      return send('/tickets', { method: 'POST', data: { title } });
    },
    update(ticket, status) {
      return send('/tickets/' + ticket.id, { method: 'PATCH', data: { status, version: ticket.version } });
    },
    remove(id) {
      return send('/tickets/' + id, { method: 'DELETE' });
    }
  };
}
