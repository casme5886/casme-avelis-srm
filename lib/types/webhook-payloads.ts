/**
 * Casme/Avelis'dan keladigan webhook payload shakli.
 * ESLATMA: bu — TAXMINIY shakl. Haqiqiy integratsiyada Casme/Avelis
 * texnik hujjatidagi aniq maydon nomlariga moslab yangilanishi kerak.
 */
export type ExternalOrderPayload = {
  order_id: string; // tashqi tizimdagi buyurtma ID'si (external_order_id)
  customer: {
    full_name: string;
    phone: string;
    address?: string;
  };
  items: Array<{
    product_sku: string; // biz SKU orqali o'z product_id'imizni topamiz
    quantity: number;
  }>;
  payment?: {
    type: 'naqd' | 'karta' | 'click' | 'payme';
    amount: number;
  };
  delivery_address?: string;
  comment?: string;
};
