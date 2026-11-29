/** API javoblari uchun yagona shakllar (route'lar va webhooklar birga ishlatadi). */

export const nameOf = (i18n: Record<string, string> | null | undefined) =>
  i18n ? i18n.uz || i18n.ru || i18n.en || Object.values(i18n)[0] || '' : '';

export const PRODUCT_SELECT =
  'id, sku, barcode, name_i18n, unit, sale_price, wholesale_price, image_url, is_active, is_bundle, is_weighted, parent_id, is_variant_parent, variant_attributes, deleted_at, category:categories(id, name), brand:brands(id, name), created_at, updated_at';

export function shapeProduct(p: any) {
  return {
    id: p.id,
    sku: p.sku,
    barcode: p.barcode,
    name: nameOf(p.name_i18n),
    names: p.name_i18n ?? {},
    unit: p.unit,
    price: Number(p.sale_price),
    wholesale_price: p.wholesale_price == null ? null : Number(p.wholesale_price),
    image_url: p.image_url,
    is_active: p.is_active && !p.deleted_at,
    is_bundle: p.is_bundle,
    is_weighted: !!p.is_weighted,
    parent_id: p.parent_id ?? null,
    is_variant_parent: !!p.is_variant_parent,
    variant_attributes: p.variant_attributes ?? null,
    category: p.category ?? null,
    brand: p.brand ?? null,
    created_at: p.created_at,
    updated_at: p.updated_at,
  };
}

export const STOCK_SELECT =
  'product_id, warehouse_id, total_quantity, reserved_quantity, available_quantity, min_quantity, updated_at, product:products!inner(sku, barcode)';

export function shapeStock(s: any) {
  return {
    product_id: s.product_id,
    sku: s.product?.sku ?? null,
    barcode: s.product?.barcode ?? null,
    warehouse_id: s.warehouse_id,
    quantity: Number(s.total_quantity),
    reserved: Number(s.reserved_quantity),
    available: Number(s.available_quantity),
    min_quantity: Number(s.min_quantity),
    updated_at: s.updated_at,
  };
}

export const ORDER_SELECT =
  'id, order_number, channel, status, payment_status, fulfillment_status, total_amount, discount_amount, paid_amount, debt_amount, comment, delivery_address, warehouse_id, customer:customers(id, full_name, phone), items:order_items(product_id, quantity, price, subtotal, product:products(sku, barcode, name_i18n)), payments(payment_type, amount, paid_at), ext:external_order_map(external_order_id), created_at, updated_at';

export function shapeOrder(o: any) {
  const ext = Array.isArray(o.ext) ? o.ext[0] : o.ext;
  return {
    id: o.id,
    number: o.order_number,
    external_id: ext?.external_order_id ?? null,
    channel: o.channel,
    status: o.status,
    payment_status: o.payment_status,
    fulfillment_status: o.fulfillment_status ?? null,
    total: Number(o.total_amount),
    discount: Number(o.discount_amount ?? 0),
    paid: Number(o.paid_amount ?? 0),
    debt: Number(o.debt_amount ?? 0),
    comment: o.comment ?? null,
    delivery_address: o.delivery_address ?? null,
    warehouse_id: o.warehouse_id,
    customer: o.customer ? { id: o.customer.id, name: o.customer.full_name, phone: o.customer.phone } : null,
    items: (o.items ?? []).map((i: any) => ({
      product_id: i.product_id,
      sku: i.product?.sku ?? null,
      barcode: i.product?.barcode ?? null,
      name: nameOf(i.product?.name_i18n ?? null),
      quantity: Number(i.quantity),
      price: Number(i.price),
      subtotal: Number(i.subtotal),
    })),
    payments: (o.payments ?? []).map((p: any) => ({ type: p.payment_type, amount: Number(p.amount), paid_at: p.paid_at })),
    created_at: o.created_at,
    updated_at: o.updated_at,
  };
}

export const CUSTOMER_SELECT = 'id, full_name, phone, gender, bonus_balance, total_debt, tier:loyalty_tiers(id, name), created_at, updated_at';

export function shapeCustomer(c: any) {
  return {
    id: c.id,
    name: c.full_name,
    phone: c.phone,
    gender: c.gender ?? null,
    bonus_balance: Number(c.bonus_balance),
    debt: Number(c.total_debt),
    tier: c.tier ?? null,
    created_at: c.created_at,
    updated_at: c.updated_at,
  };
}
