export const titleize = (value) => value?.replaceAll('_', ' ').replace(/\b\w/g, (character) => character.toUpperCase());

export function group(items, key) {
  return items.reduce((result, item) => ({ ...result, [item[key] || 'Unassigned']: (result[item[key] || 'Unassigned'] || 0) + 1 }), {});
}

export function filter(items, query) {
  return !query ? items : items.filter((item) => JSON.stringify(item).toLowerCase().includes(query.toLowerCase()));
}

export function daysUntil(endDate, today = new Date().toISOString().slice(0, 10)) {
  return Math.ceil((new Date(endDate) - new Date(today)) / 86400000);
}

export function downloadCsv(name, data) {
  const keys = [...new Set(data.flatMap(Object.keys))];
  const csv = [keys.join(','), ...data.map((record) => keys.map((key) => `"${String(record[key] ?? '').replaceAll('"', '""')}"`).join(','))].join('\n');
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  link.download = `${name.replaceAll(' ', '-').toLowerCase()}.csv`;
  link.click();
  URL.revokeObjectURL(link.href);
}
