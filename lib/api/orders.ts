export const ORDER_SELECT =
  'id, order_number, channel, status, payment_status, total_amount, discount_amount, paid_amount, debt_amount, comment, warehouse_id, customer:customers(id, full_name, phone), items:order_items(product_id, quantity, price, subtotal, product:products(sku, barcode, name_i18n)), payments(payment_type, amount, paid_at), created_at, updated_at';

const nameOf = (i18n: Record<string, string> | null) => (i18n ? i18n.uz || i18n.ru || i18n.en || '' : '');

export function shapeOrder(o: any) {
  return {
    id: o.id,
    number: o.order_number,
    channel: o.channel,
    status: o.status,
    payment_status: o.payment_status,
    total: Number(o.total_amount),
    discount: Number(o.discount_amount ?? 0),
    paid: Number(o.paid_amount ?? 0),
    debt: Number(o.debt_amount ?? 0),
    comment: o.comment ?? null,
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
