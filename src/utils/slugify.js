export function slugify(text, existing = new Set()) {
  let slug = String(text)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/[^-\w]/g, '');

  if (!slug) {
    slug = 'dataset';
  }

  let candidate = slug;
  let i = 1;
  while (existing.has(candidate)) {
    candidate = `${slug}-${i}`;
    i += 1;
  }
  return candidate;
}
