import {clean, required, positive, date, choice, find, nextId} from './validation.js';
import {balances, stock, unitsIn, reserve, consume, release, hasPending, isLegacyProduction, transactionDay} from './inventory.js';

export {positive, find, nextId, stock};

export const states = ['Recibido', 'Confirmado', 'En producción', 'Listo para entrega', 'Entregado', 'Cancelado'];
export const productionStates = ['Planificada', 'En fabricación', 'Recibida', 'Cancelada'];
export const designs = ['Simple', 'Rayado', 'Personalizado'];
export const clientTypes = ['Nuevo', 'Recurrente'];

export function lineTotals(line) {
  const meters = line.rolls * line.meters;
  const cents = Math.round((meters * line.price + Number.EPSILON) * 100);
  if (!Number.isFinite(meters) || !Number.isSafeInteger(cents)) throw new Error('El importe excede el rango admitido.');
  return { meters, cents };
}
export function orderTotals(lines) {
  const total = lines.reduce((sum, line) => {
    const current = lineTotals(line);
    return { meters: sum.meters + current.meters, cents: sum.cents + current.cents };
  }, { meters: 0, cents: 0 });
  if (!Number.isSafeInteger(total.cents)) throw new Error('El importe excede el rango admitido.');
  return total;
}
export function addOrder(data, input, requestId, portal = false) {
  const existing = data.orders.find(order => order.requestId === requestId && requestId);
  if (existing) return existing;
  find(data.clients, input.client, 'Cliente');
  const requested = date(input.date, 'Fecha de solicitud');
  const due = date(input.due, 'Fecha estimada de entrega');
  if (due < requested) throw new Error('La entrega estimada debe ser igual o posterior a la solicitud.');
  if (!input.lines?.length) throw new Error('Agrega al menos un producto.');
  const lines = input.lines.map((line, index) => {
    const product = find(data.products, line.product, 'Producto');
    return {
      id: 'L' + (index + 1), product: product.id, name: product.name,
      color: choice(line.color, product.colors, 'Color'),
      design: choice(line.design, designs, 'Diseño'),
      rolls: positive(line.rolls, 'La cantidad de rollos', true),
      meters: positive(line.meters, 'Los metros por rollo'),
      price: positive(portal ? product.price : line.price, 'El precio por metro')
    };
  });
  orderTotals(lines);
  const order = { id: nextId(data.orders, 'PED'), requestId, client: input.client, date: requested, due,
    status: states[0], notes: clean(input.notes), lines };
  const status = portal ? states[0] : choice(input.status, states, 'Estado');
  applyOrderStatus(data, order, status);
  data.orders.push(order);
  return order;
}
export function saveClient(data, input, currentId) {
  const id = required(input.id, 'Código').toUpperCase();
  if (!/^[A-Z0-9-]+$/.test(id)) throw new Error('El código solo admite letras, números y guiones.');
  if (data.clients.some(c => c.id === id && c.id !== currentId)) throw new Error('Ya hay un cliente con ese código.');
  const email = required(input.email, 'Correo');
  if (!/^[^\s@]+@[^\s@]+\.invalid$/i.test(email)) throw new Error('Usa un correo ficticio con dominio .invalid.');
  const phone = required(input.phone, 'Teléfono');
  if (!/^000-000-\d{3}$/.test(phone)) throw new Error('Usa un teléfono ficticio con formato 000-000-000.');
  const client = { id, email, phone, name: required(input.name, 'Razón social'), city: required(input.city, 'Ciudad'),
    date: date(input.date, 'Fecha de registro'), type: choice(input.type, clientTypes, 'Tipo') };
  if (currentId) Object.assign(find(data.clients, currentId, 'Cliente'), client);
  else data.clients.push(client);
  return client;
}
// Autorregistro desde el portal mayorista: el correo es opcional.
export function registerClient(data, input) {
  const name = required(input.name, 'Razón social');
  const city = required(input.city, 'Ciudad');
  const phone = required(input.phone, 'Teléfono');
  if (!/^000-000-\d{3}$/.test(phone)) throw new Error('Usa un teléfono ficticio con formato 000-000-000.');
  const email = String(input.email ?? '').trim();
  if (email && !/^[^\s@]+@[^\s@]+\.invalid$/i.test(email)) throw new Error('Usa un correo ficticio con dominio .invalid o deja el campo vacío.');
  if (data.clients.some(c => c.name.trim().toLowerCase() === name.toLowerCase())) throw new Error('Ya existe un cliente con esa razón social. Ingresa con tu código de cliente.');
  const client = { id: nextId(data.clients, 'CLI'), name, city, phone, email, date: date(input.date, 'Fecha de registro'), type: 'Nuevo' };
  data.clients.push(client);
  return client;
}
export function addMovement(data, input) {
  const material = find(data.material, input.material, 'Insumo');
  const type = choice(input.type, ['Entrada', 'Salida'], 'Movimiento');
  const quantity = positive(input.quantity, 'La cantidad', material.unit === 'Unidad');
  if (Math.abs(quantity * 1000 - Math.round(quantity * 1000)) > 1e-7) throw new Error('Usa un máximo de tres decimales.');
  if (!Number.isSafeInteger(unitsIn(quantity)) || (type === 'Entrada' && !Number.isSafeInteger(unitsIn(balances(data, material).physical) + unitsIn(quantity)))) throw new Error('La cantidad excede el rango admitido.');
  if (type === 'Salida' && quantity > stock(data, material)) throw new Error('La salida supera el saldo disponible.');
  const movement = { id: nextId(data.movements, 'MOV'), material: material.id, type, quantity,
    date: date(input.date, 'Fecha'), notes: required(input.notes, 'Motivo') };
  data.movements.push(movement);
  return movement;
}
function applyOrderStatus(data, order, status) {
  const previous = order.status;
  const active = data.production.filter(op => op.order === order.id && ['Planificada', 'En fabricación'].includes(op.status));
  const legacy = isLegacyProduction(data, order);
  const day = transactionDay();
  if (status === 'Cancelado') {
    release(data, order, day);
    active.forEach(op => { op.status = 'Cancelada'; });
  } else {
    if (previous === 'Cancelado' && order.materialPlan) throw new Error('El pedido cancelado tiene historial de inventario. Registra un nuevo pedido para volver a producir.');
    if (active.length && !['Confirmado', 'En producción'].includes(status)) throw new Error('Recibe o cancela las órdenes de producción activas antes de cambiar el estado.');
    if (order.materialPlan && status === 'Recibido') throw new Error('Cancela el pedido para liberar la reserva.');
    if (order.materialPlan?.some(line => line.consumedRolls > 0) && status === 'Confirmado') throw new Error('El pedido ya inició la producción.');
    if (!legacy && ['Listo para entrega', 'Entregado'].includes(status) && (!order.materialPlan || hasPending(order))) {
      throw new Error('Registra el inicio de producción de todos los rollos antes de cerrar el pedido.');
    }
    if (['Confirmado', 'En producción'].includes(status)) reserve(data, order, day);
    if (status === 'En producción' && previous !== status) consume(data, order, day);
  }
  if (legacy) order.legacyProduction = true;
  order.status = status;
}

export function updateOrder(data, id, input) {
  const order = find(data.orders, id, 'Pedido');
  const status = choice(input.status, states, 'Estado');
  const due = date(input.due, 'Fecha estimada de entrega');
  if (due < order.date) throw new Error('La fecha de entrega no puede ser anterior a la solicitud.');
  applyOrderStatus(data, order, status);
  Object.assign(order, {due, notes: clean(input.notes)});
}
export function saveProduction(data, input, id) {
  const previous = id ? find(data.production, id, 'Orden de producción') : null;
  const order = find(data.orders, previous?.order ?? input.order, 'Pedido');
  const line = find(order.lines, previous?.line ?? input.line, 'Producto del pedido');
  const status = choice(input.status, productionStates, 'Estado de producción');
  if (['Recibido', 'Entregado', 'Cancelado'].includes(order.status) && (!previous || status !== previous.status)) {
    throw new Error('El pedido debe estar confirmado, en producción o listo para entrega.');
  }
  const active = ['Planificada', 'En fabricación'].includes(status);
  if (active && order.status === 'Listo para entrega') throw new Error('Cambia primero el pedido a En producción.');
  const allocated = data.production.filter(op => op.id !== id && op.order === order.id && op.line === line.id && (op.status !== 'Cancelada' || op.stockStarted))
    .reduce((sum, op) => sum + op.rolls, 0);
  const rolls = positive(input.rolls, 'La cantidad de rollos', true);
  if (previous?.stockStarted && (rolls !== previous.rolls || status === 'Planificada' ||
      (previous.status === 'Cancelada' && status !== 'Cancelada'))) {
    throw new Error('Una orden de producción iniciada conserva los rollos registrados y no puede replanificarse ni reabrirse.');
  }
  if (status !== 'Cancelada' && allocated + rolls > line.rolls) throw new Error('Los rollos exceden la cantidad pendiente de asignar de esta línea.');
  const sent = date(input.sent, 'Fecha de envío');
  const due = date(input.due, 'Fecha estimada de recepción');
  if (sent < order.date || due < sent) throw new Error('Verifica el orden de las fechas de solicitud, envío y recepción.');
  const entry = { id: id ?? nextId(data.production, 'OP'), order: order.id, line: line.id,
    supplier: find(data.suppliers, input.supplier, 'Proveedor').id, rolls, meters: rolls * line.meters,
    specs: required(input.specs, 'Especificaciones'), sent, due, status, notes: clean(input.notes) };
  const starts = ['En fabricación', 'Recibida'].includes(status) && !previous?.stockStarted;
  if (starts && !isLegacyProduction(data, order)) {
    const day = transactionDay();
    reserve(data, order, day);
    consume(data, order, day, entry);
    entry.stockStarted = true;
  }
  if (previous) Object.assign(previous, entry);
  else data.production.push(entry);
  if (['En fabricación', 'Recibida'].includes(status) && order.status === 'Confirmado') order.status = 'En producción';
  return entry;
}
export function metrics(data, orders) {
  const counts = Object.fromEntries(states.map(status => [status, 0]));
  const products = new Map();
  let cents = 0;
  for (const order of orders) {
    counts[order.status]++;
    if (order.status === 'Cancelado') continue;
    cents += orderTotals(order.lines).cents;
    for (const line of order.lines) {
      products.set(line.product, (products.get(line.product) ?? 0) + line.rolls);
    }
  }
  const units = {}, physicalUnits = {}, reservedUnits = {};
  let inventory = 0, physicalValue = 0;
  for (const material of data.material) {
    const {available, physical, reserved} = balances(data, material);
    for (const [totals, quantity] of [[units, available], [physicalUnits, physical], [reservedUnits, reserved]]) {
      totals[material.unit] = (unitsIn(totals[material.unit] ?? 0) + unitsIn(quantity)) / 1000;
    }
    inventory += available * material.cost;
    physicalValue += physical * material.cost;
  }
  return { counts, cents, total: orders.length, pending: counts.Recibido + counts.Confirmado,
    newClients: data.clients.filter(c => c.type === 'Nuevo').length,
    products: [...products].sort((a, b) => b[1] - a[1]),
    units, inventory, physicalUnits, reservedUnits, physicalValue };
}
