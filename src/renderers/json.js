import { filterJsonpCallback } from '../utils/jsonp.js';

export function renderJson(res, data, { callback }) {
  const body = JSON.stringify(data);
  const jsonp = filterJsonpCallback(callback);

  if (jsonp) {
    res.type('application/javascript').send(`${jsonp}(${body});`);
    return;
  }

  res.type('application/json').send(body);
}
