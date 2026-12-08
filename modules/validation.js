export const clean = value => String(value ?? '').trim();
export function required(value, label) {
  if (!clean(value)) throw new Error('Completa el campo «' + label + '».');
  return clean(value);
}
export function positive(value, label, integer = false) {
  const number = Number(value);
  if (!clean(value) || !Number.isFinite(number) || number <= 0 || (integer && !Number.isSafeInteger(number))) {
    throw new Error(label + (integer ? ' debe ser un número entero mayor a cero.' : ' debe ser un número mayor a cero.'));
  }
  return number;
}
export function date(value, label) {
  const day = required(value, label);
  const parsed = new Date(day + 'T00:00:00Z');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || Number.isNaN(+parsed) || parsed.toISOString().slice(0, 10) !== day) {
    throw new Error(label + ' debe ser una fecha válida.');
  }
  return day;
}
export function choice(value, options, label) {
  if (!options.includes(value)) throw new Error('Selecciona un valor válido para «' + label + '».');
  return value;
}
export function find(items, id, label) {
  const item = items.find(entry => entry.id === id);
  if (!item) throw new Error('Selecciona un valor válido para «' + label + '».');
  return item;
}
export function nextId(items, prefix) {
  const max = Math.max(0, ...items.filter(item => item.id.startsWith(prefix)).map(item => Number(item.id.slice(prefix.length)) || 0));
  return prefix + String(max + 1).padStart(3, '0');
}
