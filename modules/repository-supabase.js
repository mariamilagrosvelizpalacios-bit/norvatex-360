
import { supabase } from './supabase.js';

// NORVATEX 360 V2.0
// Repositorio centralizado de datos reales.

// Consultas de lectura con seguridad RLS.
async function readTable(table) {
  const rows = [];
  const pageSize = 500;
  let offset = 0;

  while (true) {
    const { data, error } = await supabase
      .from(table)
      .select('*')
      .order('id', { ascending: true })
      .range(offset, offset + pageSize - 1);

    if (error) {
      throw new Error(`${table}: ${error.message}`);
    }

    rows.push(...(data ?? []));

    if (!data || data.length < pageSize) break;

    offset += pageSize;
  }

  return rows;
}

// Ejecución centralizada de funciones SQL.
async function executeRPC(name, params = {}) {
  const { data, error } = await supabase.rpc(
    name,
    params
  );

  if (error) {
    throw new Error(error.message);
  }

  return data;
}

// Carga de datos según el usuario autenticado.
export async function loadRealData() {
  const { data: auth, error: authError } =
    await supabase.auth.getUser();

  if (authError || !auth?.user) {
    throw new Error('No existe una sesión válida.');
  }

  const { data: profile, error: profileError } =
    await supabase
      .from('profiles')
      .select('id, full_name, role')
      .eq('id', auth.user.id)
      .single();

  if (profileError || !profile) {
    throw new Error('No se pudo obtener el perfil.');
  }

  if (!['admin', 'client'].includes(profile.role)) {
    throw new Error('Perfil no autorizado.');
  }

  const isAdmin = profile.role === 'admin';

  const tables = [
    'customers',
    'products',
    'orders',
    'order_items',
    'payments'
  ];

  if (isAdmin) {
    tables.push(
      'inventory',
      'product_requirements',
      'order_inventory_reservations',
      'profiles'
    );
  }

  const entries = await Promise.all(
    tables.map(async table => [
      table,
      await readTable(table)
    ])
  );

  const result = Object.fromEntries(entries);

  const customer = isAdmin
    ? null
    : result.customers.find(
        item => item.profile_id === auth.user.id
      ) ?? null;

  return {
    profile,
    isAdmin,
    customer,
    customers: result.customers ?? [],
    products: result.products ?? [],
    orders: result.orders ?? [],
    orderItems: result.order_items ?? [],
    payments: result.payments ?? [],
    inventory: result.inventory ?? [],
    requirements: result.product_requirements ?? [],
    reservations:
      result.order_inventory_reservations ?? [],
    profiles: result.profiles ?? []
  };
}

// Gestión de clientes.
export const createCustomer = params =>
  executeRPC('create_customer', params);

export const updateCustomer = params =>
  executeRPC('update_customer', params);

export const linkCustomerProfile = (
  customerId,
  profileId
) =>
  executeRPC('link_customer_profile', {
    p_customer_id: customerId,
    p_profile_id: profileId
  });

// Gestión del catálogo.
export const createProduct = params =>
  executeRPC('create_product', params);

export const updateProduct = params =>
  executeRPC('update_product', params);

// Gestión de inventario.
export const createInventory = params =>
  executeRPC('create_inventory', params);

export const updateInventory = params =>
  executeRPC('update_inventory', params);

// Requerimientos de insumos.
export const createRequirement = (
  productId,
  inventoryId,
  quantity
) =>
  executeRPC('create_product_requirement', {
    p_product_id: productId,
    p_inventory_id: inventoryId,
    p_quantity_per_unit: quantity
  });

export const updateRequirement = (
  requirementId,
  quantity,
  active
) =>
  executeRPC('update_product_requirement', {
    p_requirement_id: requirementId,
    p_quantity_per_unit: quantity,
    p_active: active
  });

// Gestión de pedidos.
export const createOrder = (
  customerId,
  items,
  notes = null,
  deliveryDate = null
) =>
  executeRPC('create_order', {
    p_customer_id: customerId,
    p_items: items,
    p_notes: notes,
    p_delivery_date: deliveryDate
  });

export const updateOrderStatus = (
  orderId,
  status
) =>
  executeRPC('update_order_status', {
    p_order_id: orderId,
    p_new_status: status
  });

// Gestión de pagos.
export const registerPayment = (
  orderId,
  amount,
  method,
  reference
) =>
  executeRPC('register_payment', {
    p_order_id: orderId,
    p_amount: amount,
    p_payment_method: method,
    p_operation_reference: reference
  });

export const verifyPayment = (
  paymentId,
  approved
) =>
  executeRPC('verify_payment', {
    p_payment_id: paymentId,
    p_approved: approved
  });

export async function getPaymentSummary(orderId) {
  const data = await executeRPC(
    'get_order_payment_summary',
    { p_order_id: orderId }
  );

  return Array.isArray(data)
    ? data[0] ?? null
    : data;
}
