import { renderJson } from './json.js';
import { renderXml } from './xml.js';
import { renderHtml } from './html.js';

const renderers = {
  json: renderJson,
  xml: renderXml,
  html: renderHtml,
};

export function renderResponse(res, format, data, request) {
  const renderer = renderers[format] ?? renderers.json;
  renderer(res, data, request);
}
