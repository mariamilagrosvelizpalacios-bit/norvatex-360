import {find, nextId, positive} from './validation.js';

const scale = 1000;
const display = new Intl.NumberFormat('es-PE', {maximumFractionDigits: 3});
export const transactionDay = () => new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Lima', year: 'numeric', month: '2-digit', day: '2-digit'
}).format(new Date());
export const unitsIn = quantity => Math.round(quantity * scale);

export function balances(data, material) {
  let physical = unitsIn(material.initial);
  let reserved = 0;
  for (const movement of data.movements) {
    if (movement.material !== material.id) continue;
    const amount = unitsIn(movement.quantity);
    switch (movement.type) {
      case 'Entrada': physical += amount; break;
      case 'Salida': physical -= amount; break;
      case 'Reserva': reserved += amount; break;
      case 'Liberación': reserved -= amount; break;
      case 'Consumo': physical -= amount; reserved -= amount; break;
    }
  }
  return {physical: physical / scale, reserved: reserved / scale, available: (physical - reserved) / scale};
}

export const stock = (data, material) => balances(data, material).available;

export function isLegacyProduction(data, order) {
  return !order.materialPlan && (order.legacyProduction ||
    ['En producción', 'Listo para entrega', 'Entregado'].includes(order.status) ||
    data.production.some(op => op.order === order.id && ['En fabricación', 'Recibida'].includes(op.status)));
}

export function buildPlan(data, lines) {
  return lines.map(line => {
    const sheet = data.sheets.find(item => item.product === line.product);
    if (!sheet?.inputs.length) throw new Error('Falta la ficha técnica de «' + line.name + '».');
    const items = new Map();
    for (const factor of sheet.inputs) {
      if (factor.color && factor.color !== line.color) continue;
      const material = find(data.material, factor.material, 'Insumo de la ficha técnica');
      const perBasis = positive(factor.quantity, 'El factor de conversión');
      const basis = factor.basis === 'rollo' ? line.rolls : line.rolls * line.meters;
      const quantity = basis * perBasis;
      items.set(material.id, (items.get(material.id) ?? 0) + quantity);
    }
    if (!items.size) throw new Error('La ficha técnica no tiene insumos aplicables para «' + line.name + '».');
    return {line: line.id, rolls: line.rolls, consumedRolls: 0, inputs: [...items].map(([id, quantity]) => {
      const material = find(data.material, id, 'Insumo');
      const multiplier = material.unit === 'Unidad' ? 1 : scale;
      const raw = quantity * multiplier;
      const nearest = Math.round(raw);
      const rounded = Math.abs(raw - nearest) <= Number.EPSILON * Math.max(1, raw) * 4
        ? Math.max(1, nearest)
        : Math.ceil(raw);
      const amount = rounded * (scale / multiplier);
      if (!Number.isSafeInteger(amount)) throw new Error('El requerimiento de materia prima excede el rango admitido.');
      return {material: id, amount, quantum: scale / multiplier};
    })};
  });
}

export function requirements(plan) {
  const totals = new Map();
  for (const line of plan) {
    for (const item of line.inputs) {
      const total = (totals.get(item.material) ?? 0) + item.amount;
      if (!Number.isSafeInteger(total)) throw new Error('El requerimiento total excede el rango admitido.');
      totals.set(item.material, total);
    }
  }
  return [...totals].map(([material, amount]) => ({material, amount}));
}

function append(data, order, type, items, day, production) {
  for (const {material, amount} of items) {
    if (!amount) continue;
    data.movements.push({id: nextId(data.movements, 'MOV'), material, type, quantity: amount / scale,
      date: day, order: order.id, ...(production ? {production} : {}), notes: 'Movimiento automático'});
  }
}

export function reserve(data, order, day) {
  if (order.materialPlan || isLegacyProduction(data, order)) return;
  const plan = buildPlan(data, order.lines);
  const expected = requirements(plan);
  const shortage = [];
  for (const item of expected) {
    const material = find(data.material, item.material, 'Insumo');
    const missing = item.amount - unitsIn(stock(data, material));
    if (missing > 0) shortage.push(material.name + ' (faltan ' + display.format(missing / scale) + ' ' + material.unit + ')');
  }
  if (shortage.length) throw new Error('Stock insuficiente: ' + shortage.join('; ') + '.');
  append(data, order, 'Reserva', expected, day);
  order.materialPlan = plan;
}

function amountAt(item, line, rolls) {
  // Los tubos se asignan en unidades enteras. El resto se registra en milésimas de kg.
  const quantum = item.quantum ?? 1;
  const numerator = BigInt(item.amount / quantum) * BigInt(rolls);
  const denominator = BigInt(line.rolls);
  return Number((numerator + denominator - 1n) / denominator) * quantum;
}

export function hasPending(order) {
  return Boolean(order.materialPlan?.some(line => line.consumedRolls < line.rolls));
}

export function consume(data, order, day, operation) {
  for (const line of order.materialPlan ?? []) {
    if (operation && operation.line !== line.line) continue;
    const before = line.consumedRolls;
    const after = operation ? Math.min(line.rolls, before + operation.rolls) : line.rolls;
    if (before === after) continue;
    append(data, order, 'Consumo', line.inputs.map(item => ({
      material: item.material, amount: amountAt(item, line, after) - amountAt(item, line, before)
    })), day, operation?.id);
    line.consumedRolls = after;
  }
}

export function release(data, order, day) {
  if (!order.materialPlan || order.status === 'Cancelado') return;
  for (const line of order.materialPlan) {
    append(data, order, 'Liberación', line.inputs.map(item => ({
      material:item.material, amount:item.amount - amountAt(item, line, line.consumedRolls)
    })), day);
  }
}

export function saveFactors(data, id, values) {
  const sheet = find(data.sheets, id, 'Ficha técnica');
  const quantities = sheet.inputs.map((_, index) => {
    const value = positive(values['factor-' + index], 'El factor de conversión');
    if (value > 1000000) throw new Error('El factor de conversión no puede superar 1 000 000.');
    return value;
  });
  sheet.inputs.forEach((item, index) => { item.quantity = quantities[index]; });
}
