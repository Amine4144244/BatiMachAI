export interface MaterialRequirement {
  name: string;
  category_slug?: string | null;
  quantity?: number | null;
  unit?: string | null;
  specifications?: Record<string, string | number | boolean>;
}

export interface ProcurementContext {
  city?: string | null;
  delivery_address?: string | null;
  delivery_required?: boolean | null;
  budget?: string | null;
  deadline?: string | null;
  notes?: string | null;
  materials?: MaterialRequirement[];
}

export interface CatalogueSource {
  number: number;
  supplier_id: string;
  product_id: string;
  title: string;
  image_url?: string | null;
  supplier_name?: string;
  supplier_type?: string;
  supplier_city?: string;
  supplier_verified?: boolean;
  url: string;
}

export interface ConversationSummary {
  id: string;
  title: string;
  is_archived: boolean;
  created_at: string;
  updated_at: string;
}

export interface AgentSupplierCard {
  supplier_id: string;
  slug: string;
  name: string;
  city: string;
  region: string;
  supplier_type: string;
  is_verified: boolean;
  delivery_cities: string[];
  match_reasons: string[];
  matching_products: {
    id: string;
    name: string;
    category_name: string;
    unit: string;
    min_order_qty: number;
    price_confirmed: boolean;
    price_negotiable?: boolean;
    unit_price: number | null;
    currency: string;
    availability_status: string;
  }[];
}

export interface ComparisonRow {
  supplier_id: string;
  slug: string;
  name: string;
  city: string;
  is_verified: boolean;
  product_name: string;
  unit_price_display: string;
  min_order_qty: string;
  delivery_display: string;
}

export interface RFQDraftData {
  title: string;
  delivery_city: string;
  delivery_address?: string | null;
  delivery_required: boolean;
  deadline_date?: string | null;
  notes?: string | null;
  items: {
    product_name: string;
    category_slug?: string | null;
    quantity: number;
    unit: string;
    specifications?: Record<string, unknown>;
  }[];
  suppliers: {
    supplier_id: string;
    slug: string;
    name: string;
    city: string;
    is_verified: boolean;
  }[];
}

export type StructuredBlock =
  | {
      type: "search_status";
      data: { mode: "hybrid" | "lexical"; indexed_products: number; worker: "running" | "stopped" | "error" | "unknown" };
    }
  | {
      type: "requirement_summary";
      data: ProcurementContext & { missing_fields?: string[] };
    }
  | {
      type: "follow_up_questions";
      data: { question: string; options: string[] };
    }
  | {
      type: "supplier_cards";
      data: { suppliers: AgentSupplierCard[] };
    }
  | {
      type: "product_cards";
      data: { products: AgentSupplierCard["matching_products"] & { supplier_name?: string; supplier_slug?: string }[] };
    }
  | {
      type: "comparison_table";
      data: { rows: ComparisonRow[] };
    }
  | {
      type: "rfq_review";
      data: RFQDraftData;
    }
  | {
      type: "empty_state";
      data: { message: string; suggestions: string[] };
    }
  | {
      type: "sources";
      data: { items: CatalogueSource[] };
    };

export interface ChatMessage {
  id: string;
  role: "user" | "assistant" | string;
  content: string;
  structured_blocks: StructuredBlock[];
  created_at: string;
}

export interface ConversationDetail extends ConversationSummary {
  context_jsonb: ProcurementContext;
  messages: ChatMessage[];
}
