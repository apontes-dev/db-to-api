import { ApiError } from '../errors.js';

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function renderHtml(res, data) {
  if (!data?.length) {
    throw new ApiError('No results found', 404);
  }

  const headers = Object.keys(data[0]);
  const headRow = headers.map((h) => `<th>${escapeHtml(h)}</th>`).join('');
  const bodyRows = data
    .map((row) => {
      const cells = headers.map((h) => `<td>${escapeHtml(row[h])}</td>`).join('');
      return `<tr>${cells}</tr>`;
    })
    .join('\n');

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Database to API — Results</title>
  <style>
    :root { color-scheme: light dark; font-family: system-ui, sans-serif; }
    body { margin: 2rem; line-height: 1.5; }
    table { width: 100%; border-collapse: collapse; }
    th, td { border: 1px solid #ccc; padding: 0.5rem 0.75rem; text-align: left; }
    th { background: #f4f4f4; }
    @media (prefers-color-scheme: dark) {
      th { background: #222; }
      th, td { border-color: #444; }
    }
  </style>
</head>
<body>
  <h1>Results</h1>
  <table>
    <thead><tr>${headRow}</tr></thead>
    <tbody>${bodyRows}</tbody>
  </table>
</body>
</html>`;

  res.type('text/html').send(html);
}
