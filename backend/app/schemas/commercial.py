"""Shared schemas for supplier commercial/delivery/return terms and return notices."""

from __future__ import annotations

import uuid
from datetime import datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

ReturnPolicyType = Literal[
    "accepted_unopened",
    "exchange_only",
    "on_delivery_only",
    "no_returns",
    "custom",
]

ReturnReason = Literal[
    "non_conforming",
    "damaged_delivery",
    "missing_quantity",
    "wrong_reference",
    "unopened_surplus",
    "other",
]

ReturnRequestStatus = Literal[
    "reported",
    "under_review",
    "accepted",
    "rejected",
    "resolved",
]

RETURN_POLICY_LABELS: dict[str, str] = {
    "accepted_unopened": "Retours acceptés (produits non ouverts)",
    "exchange_only": "Échange ou avoir uniquement",
    "on_delivery_only": "Réclamation à la réception uniquement",
    "no_returns": "Ni repris ni échangé",
    "custom": "Selon conditions précisées",
}

RETURN_CONDITION_LABELS: dict[str, str] = {
    "emballage_intact": "Emballage d'origine intact et non ouvert",
    "bon_livraison_requis": "Bon de livraison ou facture obligatoire",
    "frais_retour_acheteur": "Frais de transport retour à la charge de l'acheteur",
    "hors_vrac_sur_mesure": "Hors vrac (sable, gravier), béton et découpe sur mesure",
    "hors_ciment_ouvert": "Hors sacs de ciment ouverts ou exposés à l'humidité",
    "controle_reception": "Contrôle obligatoire à la réception sur chantier",
}

DELIVERY_CONDITION_LABELS: dict[str, str] = {
    "bord_trottoir": "Livraison bord de trottoir / entrée chantier",
    "dechargement_client": "Déchargement à la charge du client",
    "dechargement_inclus": "Déchargement inclus (grue / chariot selon commande)",
    "acces_camion_requis": "Accès camion poids lourd requis",
    "controle_bon_livraison": "Contrôle quantitatif obligatoire à la signature du BL",
    "rendez_vous_obligatoire": "Confirmation de créneau requise avant départ camion",
}


class CommercialTerms(BaseModel):
    """Structured commercial, return, and delivery conditions set by a supplier."""

    return_policy: ReturnPolicyType | None = None
    return_window_days: int | None = Field(default=None, ge=0, le=90)
    return_conditions: list[str] = Field(default_factory=list, max_length=12)
    return_restrictions: str | None = Field(default=None, max_length=1000)
    delivery_conditions: list[str] = Field(default_factory=list, max_length=12)
    delivery_notes: str | None = Field(default=None, max_length=1000)

    @field_validator("return_conditions", "delivery_conditions", mode="before")
    @classmethod
    def clean_tag_list(cls, value: object) -> list[str]:
        if not value:
            return []
        if not isinstance(value, list):
            return []
        out: list[str] = []
        for item in value:
            if isinstance(item, str):
                cleaned = item.strip()[:80]
                if cleaned and cleaned not in out:
                    out.append(cleaned)
        return out

    @field_validator("return_restrictions", "delivery_notes", mode="before")
    @classmethod
    def clean_optional_text(cls, value: object) -> str | None:
        if not isinstance(value, str):
            return None
        cleaned = value.strip()
        return cleaned or None


def normalize_commercial_terms(raw: dict | None) -> CommercialTerms:
    """Safely parse stored JSONB into a CommercialTerms model."""
    if not raw or not isinstance(raw, dict):
        return CommercialTerms()
    try:
        return CommercialTerms.model_validate(raw)
    except Exception:
        return CommercialTerms()


def has_commercial_terms(terms: CommercialTerms) -> bool:
    return bool(
        terms.return_policy
        or terms.return_window_days is not None
        or terms.return_conditions
        or terms.return_restrictions
        or terms.delivery_conditions
        or terms.delivery_notes
    )


def format_commercial_terms_text(raw: dict | None) -> str | None:
    """Plain-text French summary for grounded AI responses."""
    terms = normalize_commercial_terms(raw)
    if not has_commercial_terms(terms):
        return None
    parts: list[str] = []
    if terms.return_policy:
        label = RETURN_POLICY_LABELS.get(terms.return_policy, terms.return_policy)
        if terms.return_window_days is not None:
            delay = "à la réception" if terms.return_window_days == 0 else f"sous {terms.return_window_days} jour(s)"
            parts.append(f"Politique de retour : {label} ({delay}).")
        else:
            parts.append(f"Politique de retour : {label}.")
    elif terms.return_window_days is not None:
        delay = "à la réception" if terms.return_window_days == 0 else f"{terms.return_window_days} jour(s)"
        parts.append(f"Délai de retour : {delay}.")
    if terms.return_conditions:
        conds = ", ".join(RETURN_CONDITION_LABELS.get(c, c) for c in terms.return_conditions)
        parts.append(f"Conditions de retour : {conds}.")
    if terms.return_restrictions:
        parts.append(f"Restrictions : {terms.return_restrictions}")
    if terms.delivery_conditions:
        dconds = ", ".join(DELIVERY_CONDITION_LABELS.get(c, c) for c in terms.delivery_conditions)
        parts.append(f"Conditions de livraison : {dconds}.")
    if terms.delivery_notes:
        parts.append(f"Précisions livraison : {terms.delivery_notes}")
    return " ".join(parts)


class ReturnRequestCreate(BaseModel):
    quotation_item_id: uuid.UUID | None = None
    product_name: str = Field(min_length=2, max_length=220)
    quantity_affected: Decimal | None = Field(default=None, gt=0)
    unit: str | None = Field(default=None, max_length=50)
    reason: ReturnReason
    description: str = Field(min_length=5, max_length=2000)


class ReturnRequestUpdateStatus(BaseModel):
    status: Literal["under_review", "accepted", "rejected", "resolved"]
    supplier_response: str | None = Field(default=None, max_length=2000)


class ReturnRequestResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    reference: str
    quotation_id: uuid.UUID
    quotation_reference: str
    rfq_id: uuid.UUID
    rfq_reference: str
    rfq_title: str
    supplier_id: uuid.UUID
    supplier_name: str
    buyer_user_id: uuid.UUID
    buyer_name: str
    buyer_phone: str | None = None
    buyer_email: str | None = None
    quotation_item_id: uuid.UUID | None
    product_name: str
    quantity_affected: Decimal | None
    unit: str | None
    reason: ReturnReason
    description: str
    status: ReturnRequestStatus
    supplier_response: str | None
    commercial_terms_snapshot: CommercialTerms | None = None
    resolved_at: datetime | None
    created_at: datetime
    updated_at: datetime
