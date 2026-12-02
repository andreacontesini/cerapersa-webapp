/** Tipi (parziali) delle risorse WooCommerce REST API v3 usate dalla cassa. */

export interface WooMetaData {
  id?: number;
  key: string;
  value: unknown;
}

export interface WooCategoryRef {
  id: number;
  name: string;
  slug: string;
}

export interface WooImage {
  id: number;
  src: string;
  alt: string;
}

export type WooProductStatus = "publish" | "draft" | "pending" | "private" | "future";

export interface WooProduct {
  id: number;
  name: string;
  status: WooProductStatus;
  type: "simple" | "variable" | "grouped" | "external" | string;
  /** Prezzo attuale (con eventuale saldo), stringa decimale: "18", "18.50" o "" */
  price: string;
  regular_price: string;
  sale_price: string;
  on_sale: boolean;
  manage_stock: boolean;
  stock_quantity: number | null;
  stock_status: "instock" | "outofstock" | "onbackorder";
  categories: WooCategoryRef[];
  images: WooImage[];
  meta_data: WooMetaData[];
  /** Pagina del prodotto sul sito */
  permalink?: string;
}

export interface WooLineItem {
  id?: number;
  product_id: number;
  quantity: number;
  /** Totale riga prima degli sconti (stringa decimale) */
  subtotal?: string;
  /** Totale riga dopo gli sconti (stringa decimale) */
  total?: string;
  name?: string;
  meta_data?: WooMetaData[];
}

export type WooOrderStatus =
  | "pending"
  | "processing"
  | "on-hold"
  | "completed"
  | "cancelled"
  | "refunded"
  | "failed"
  | "checkout-draft";

export interface WooOrder {
  id: number;
  number: string;
  status: WooOrderStatus;
  date_created: string;
  date_created_gmt: string;
  total: string;
  payment_method: string;
  payment_method_title: string;
  line_items: WooLineItem[];
  meta_data: WooMetaData[];
  billing?: { first_name?: string; last_name?: string; email?: string };
}
