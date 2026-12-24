export type ReturnPolicyType =
  | "accepted_unopened"
  | "exchange_only"
  | "on_delivery_only"
  | "no_returns"
  | "custom";

export type ReturnReason =
  | "non_conforming"
  | "damaged_delivery"
  | "missing_quantity"
  | "wrong_reference"
  | "unopened_surplus"
  | "other";

export type ReturnRequestStatus =
  | "reported"
  | "under_review"
  | "accepted"
  | "rejected"
  | "resolved";

export interface CommercialTerms {
  return_policy: ReturnPolicyType | null;
  return_window_days: number | null;
  return_conditions: string[];
  return_restrictions: string | null;
  delivery_conditions: string[];
  delivery_notes: string | null;
}

export interface ReturnRequestItem {
  id: string;
  reference: string;
  quotation_id: string;
  quotation_reference: string;
  rfq_id: string;
  rfq_reference: string;
  rfq_title: string;
  supplier_id: string;
  supplier_name: string;
  buyer_user_id: string;
  buyer_name: string;
  buyer_phone: string | null;
  buyer_email: string | null;
  quotation_item_id: string | null;
  product_name: string;
  quantity_affected: string | null;
  unit: string | null;
  reason: ReturnReason;
  description: string;
  status: ReturnRequestStatus;
  supplier_response: string | null;
  commercial_terms_snapshot: CommercialTerms | null;
  resolved_at: string | null;
  created_at: string;
  updated_at: string;
}

export const EMPTY_COMMERCIAL_TERMS: CommercialTerms = {
  return_policy: null,
  return_window_days: null,
  return_conditions: [],
  return_restrictions: null,
  delivery_conditions: [],
  delivery_notes: null,
};

export const RETURN_POLICY_OPTIONS: { value: ReturnPolicyType; label: string }[] = [
  { value: "accepted_unopened", label: "Retours acceptés (produits non ouverts)" },
  { value: "exchange_only", label: "Échange ou avoir uniquement" },
  { value: "on_delivery_only", label: "Réclamation à la réception uniquement" },
  { value: "no_returns", label: "Ni repris ni échangé" },
  { value: "custom", label: "Selon conditions précisées" },
];

export const RETURN_POLICY_LABELS: Record<ReturnPolicyType, string> = {
  accepted_unopened: "Retours acceptés (produits non ouverts)",
  exchange_only: "Échange ou avoir uniquement",
  on_delivery_only: "Réclamation à la réception uniquement",
  no_returns: "Ni repris ni échangé",
  custom: "Selon conditions précisées",
};

export const RETURN_WINDOW_OPTIONS: { value: string; label: string }[] = [
  { value: "", label: "Non précisé" },
  { value: "0", label: "À la réception uniquement (0 j)" },
  { value: "1", label: "24 heures (1 jour)" },
  { value: "2", label: "48 heures (2 jours)" },
  { value: "3", label: "72 heures (3 jours)" },
  { value: "7", label: "7 jours" },
  { value: "14", label: "14 jours" },
  { value: "30", label: "30 jours" },
];

export const RETURN_CONDITION_OPTIONS: { key: string; label: string }[] = [
  { key: "emballage_intact", label: "Emballage d'origine intact et non ouvert" },
  { key: "bon_livraison_requis", label: "Bon de livraison ou facture obligatoire" },
  { key: "frais_retour_acheteur", label: "Frais de transport retour à la charge de l'acheteur" },
  { key: "hors_vrac_sur_mesure", label: "Hors vrac (sable, gravier), béton et découpe sur mesure" },
  { key: "hors_ciment_ouvert", label: "Hors sacs de ciment ouverts ou exposés à l'humidité" },
  { key: "controle_reception", label: "Contrôle obligatoire à la réception sur chantier" },
];

export const DELIVERY_CONDITION_OPTIONS: { key: string; label: string }[] = [
  { key: "bord_trottoir", label: "Livraison bord de trottoir / entrée chantier" },
  { key: "dechargement_client", label: "Déchargement à la charge du client" },
  { key: "dechargement_inclus", label: "Déchargement inclus (grue / chariot selon commande)" },
  { key: "acces_camion_requis", label: "Accès camion poids lourd requis" },
  { key: "controle_bon_livraison", label: "Contrôle quantitatif obligatoire à la signature du BL" },
  { key: "rendez_vous_obligatoire", label: "Confirmation de créneau requise avant départ camion" },
];

export const RETURN_REASON_OPTIONS: { value: ReturnReason; label: string }[] = [
  { value: "non_conforming", label: "Produit non conforme au devis" },
  { value: "damaged_delivery", label: "Produit endommagé à la livraison" },
  { value: "missing_quantity", label: "Quantité manquante / écart au BL" },
  { value: "wrong_reference", label: "Erreur de référence / classe / calibre" },
  { value: "unopened_surplus", label: "Surplus non ouvert (dans le délai)" },
  { value: "other", label: "Autre motif" },
];

export const RETURN_REASON_LABELS: Record<ReturnReason, string> = Object.fromEntries(
  RETURN_REASON_OPTIONS.map((o) => [o.value, o.label]),
) as Record<ReturnReason, string>;

export const RETURN_STATUS_META: Record<
  ReturnRequestStatus,
  { label: string; variant: "neutral" | "orange" | "verified" | "error" | "pending" }
> = {
  reported: { label: "Signalé", variant: "orange" },
  under_review: { label: "En examen", variant: "pending" },
  accepted: { label: "Accepté", variant: "verified" },
  rejected: { label: "Refusé", variant: "error" },
  resolved: { label: "Résolu", variant: "neutral" },
};

export function labelForReturnCondition(key: string): string {
  return RETURN_CONDITION_OPTIONS.find((o) => o.key === key)?.label ?? key;
}

export function labelForDeliveryCondition(key: string): string {
  return DELIVERY_CONDITION_OPTIONS.find((o) => o.key === key)?.label ?? key;
}

export function formatReturnWindow(days: number | null): string | null {
  if (days === null || days === undefined) return null;
  if (days === 0) return "À la réception uniquement";
  return days === 1 ? "Sous 24 heures (1 jour)" : `Sous ${days} jours`;
}

export function hasCommercialTerms(terms: CommercialTerms | null | undefined): boolean {
  if (!terms) return false;
  return Boolean(
    terms.return_policy ||
      terms.return_window_days !== null ||
      terms.return_conditions.length > 0 ||
      terms.return_restrictions ||
      terms.delivery_conditions.length > 0 ||
      terms.delivery_notes,
  );
}
