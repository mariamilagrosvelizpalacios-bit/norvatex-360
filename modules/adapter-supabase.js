
export const ORDER_STATUS = Object.freeze({
  received: 'Recibido',
  confirmed: 'Confirmado',
  in_production: 'En producción',
  ready_for_delivery: 'Listo para entrega',
  delivered: 'Entregado',
  cancelled: 'Cancelado'
});

export const PAYMENT_STATUS = Object.freeze({
  pending: 'Pendiente',
  submitted: 'Por verificar',
  verified: 'Verificado',
  rejected: 'Rechazado'
});

const number = value => Number(value ?? 0);

const sumMoney = values =>
  values.reduce(
    (total, value) => total + Math.round(number(value) * 100),
    0
  ) / 100;

export function buildDashboard(data) {

  const activeOrders = data.orders.filter(
    order => order.status !== 'cancelled'
  );

  const activeIds = new Set(
    activeOrders.map(order => order.id)
  );

  const items = data.orderItems.filter(
    item => activeIds.has(item.order_id)
  );

  const payments = data.payments.filter(
    payment => activeIds.has(payment.order_id)
  );

  const totalAmount = sumMoney(
    items.map(item => item.subtotal)
  );

  const verifiedAmount = sumMoney(
    payments
      .filter(payment => payment.status === 'verified')
      .map(payment => payment.amount)
  );

  const outstandingBalance = sumMoney([
    totalAmount,
    -verifiedAmount
  ]);

  const counts = Object.fromEntries(
    Object.values(ORDER_STATUS).map(
      status => [status, 0]
    )
  );

  for (const order of data.orders) {
    const status = ORDER_STATUS[order.status];

    if (status) {
      counts[status]++;
    }
  }

  const inventory = data.inventory.map(item => ({
    id: item.id,
    code: item.code,
    name: item.name,
    unit: item.unit,
    physical: number(item.physical_stock),
    reserved: number(item.reserved_stock),
    available: number(item.available_stock),
    minimum: number(item.minimum_stock),
    cost: number(item.unit_cost)
  }));

  const inventoryValue = sumMoney(
    inventory.map(
      item => item.available * item.cost
    )
  );

  const physicalInventoryValue = sumMoney(
    inventory.map(
      item => item.physical * item.cost
    )
  );

  return {
    totalOrders: data.orders.length,
    activeOrders: activeOrders.length,
    totalCustomers: data.customers.length,
    totalProducts: data.products.length,

    totalAmount,
    verifiedAmount,
    outstandingBalance,

    paymentPercentage: totalAmount > 0
      ? verifiedAmount / totalAmount * 100
      : 0,

    totalRolls: items.reduce(
      (sum, item) => sum + number(item.rolls), 0
    ),

    totalMeters: items.reduce(
      (sum, item) => sum + number(item.total_meters), 0
    ),

    deliveredOrders: counts['Entregado'],
    pendingOrders:
      counts['Recibido'] + counts['Confirmado'],

    counts,
    inventory,
    inventoryValue,
    physicalInventoryValue,

    lowStock: inventory.filter(
      item => item.available <= item.minimum
    )
  };
}
