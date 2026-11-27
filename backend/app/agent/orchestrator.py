"""Explicit Python agent orchestrator backed by NVIDIA Build OpenAI-compatible API."""

from __future__ import annotations

import json
import re
from collections.abc import Generator
from typing import Any

from openai import OpenAI
from sqlalchemy.orm import Session

from app.agent.tools import (
    compare_quotations_tool,
    compare_suppliers_tool,
    extract_requirements_tool,
    get_quotation_status_tool,
    get_supplier_details_tool,
    prepare_rfq_draft_tool,
    search_suppliers_tool,
)
from app.core.config import get_settings
from app.models.chat import Conversation
from app.models.identity import User

TOOL_DEFINITIONS = [
    {
        "type": "function",
        "function": {
            "name": "extract_requirements",
            "description": "Extraire et mettre à jour les besoins de chantier (matériaux, quantités, spécifications, ville, livraison, budget, délai).",
            "parameters": {
                "type": "object",
                "properties": {
                    "city": {"type": ["string", "null"]},
                    "delivery_address": {"type": ["string", "null"]},
                    "delivery_required": {"type": ["boolean", "null"]},
                    "budget": {"type": ["string", "null"]},
                    "deadline": {"type": ["string", "null"]},
                    "notes": {"type": ["string", "null"]},
                    "materials": {
                        "type": "array",
                        "items": {
                            "type": "object",
                            "properties": {
                                "name": {"type": "string"},
                                "category_slug": {"type": ["string", "null"]},
                                "quantity": {"type": ["number", "null"]},
                                "unit": {"type": ["string", "null"]},
                                "specifications": {"type": "object"},
                            },
                            "required": ["name"],
                        },
                    },
                },
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "search_suppliers",
            "description": "Rechercher des fournisseurs et produits réels dans le catalogue PostgreSQL BatiMatch.",
            "parameters": {
                "type": "object",
                "properties": {
                    "query": {"type": ["string", "null"]},
                    "category_slug": {"type": ["string", "null"]},
                    "city": {"type": ["string", "null"]},
                    "verified_only": {"type": ["boolean", "null"]},
                    "delivery_required": {"type": ["boolean", "null"]},
                },
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_supplier_details",
            "description": "Récupérer le profil complet, les zones de livraison et les produits d'un fournisseur spécifique.",
            "parameters": {
                "type": "object",
                "properties": {
                    "supplier_slug": {"type": ["string", "null"]},
                    "supplier_name": {"type": ["string", "null"]},
                },
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "compare_suppliers",
            "description": "Comparer côte à côte plusieurs fournisseurs réels (prix confirmé ou sur demande, MOQ, livraison, vérification).",
            "parameters": {
                "type": "object",
                "properties": {
                    "supplier_ids": {"type": "array", "items": {"type": "string"}},
                    "city": {"type": ["string", "null"]},
                    "category_slug": {"type": ["string", "null"]},
                },
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "prepare_rfq_draft",
            "description": "Préparer un brouillon de demande de devis (RFQ) pour validation par l'utilisateur avant tout envoi.",
            "parameters": {
                "type": "object",
                "properties": {
                    "supplier_ids": {"type": "array", "items": {"type": "string"}},
                    "title": {"type": ["string", "null"]},
                    "delivery_city": {"type": ["string", "null"]},
                    "delivery_address": {"type": ["string", "null"]},
                    "delivery_required": {"type": ["boolean", "null"]},
                    "deadline_date": {"type": ["string", "null"]},
                    "notes": {"type": ["string", "null"]},
                    "items": {"type": "array", "items": {"type": "object"}},
                },
                "required": ["supplier_ids"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "suggest_follow_up_options",
            "description": "Proposer des boutons de choix rapides (chips) lorsque des précisions sont utiles (ex: type de ciment CPJ 35/45, ville).",
            "parameters": {
                "type": "object",
                "properties": {
                    "question": {"type": "string"},
                    "options": {"type": "array", "items": {"type": "string"}},
                },
                "required": ["question", "options"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_quotation_status",
            "description": "Consulter la liste et le statut des demandes de devis de l'acheteur connecté.",
            "parameters": {"type": "object", "properties": {}},
        },
    },
    {
        "type": "function",
        "function": {
            "name": "compare_quotations",
            "description": "Comparer les devis reçus pour une demande de devis (RFQ) de l'acheteur.",
            "parameters": {
                "type": "object",
                "properties": {"rfq_id": {"type": "string"}},
                "required": ["rfq_id"],
            },
        },
    },
]

SYSTEM_PROMPT = """Tu es l'assistant d'approvisionnement BTP de BatiMatch AI au Maroc.
Tu comprends le français, l'arabe et la darija (script arabe ou latin), et tu réponds toujours en français clair, professionnel et concis.

STYLE DE RÉPONSE OBLIGATOIRE :
- Réponds en texte brut propre, naturel et fluide, sans aucune syntaxe Markdown (n'utilise jamais **, __, ###, *, ` ou des tableaux avec |).
- N'utilise aucun emoji ni icône Unicode.
- N'utilise pas de tirets de liste « - » ni de barres obliques « / » de séparation : rédige des phrases courtes et structurées en paragraphes simples.
- Laisse les cartes et tableaux de l'interface afficher les détails chiffrés des fournisseurs et produits, sans les recopier mot pour mot.

RÈGLES DE FIABILITÉ STRICTES :
1. N'invente JAMAIS de fournisseur, prix, stock ou délai de livraison. Utilise uniquement les résultats retournés par tes outils.
2. Si un prix n'est pas confirmé, indique clairement « Prix sur demande ».
3. Explique toujours brièvement pourquoi les fournisseurs proposés correspondent (ville, livraison, vérification, produit).
4. Ne soumets jamais une demande commerciale sans confirmation utilisateur : utilise `prepare_rfq_draft` pour préparer une carte de validation.
5. Lorsque l'utilisateur décrit un besoin : appelle `extract_requirements` ET `search_suppliers` en parallèle dans le même tour (ou `suggest_follow_up_options` si une précision clé manque, comme le type de ciment ou la ville).
6. Si des fournisseurs sont déjà sélectionnés (`selected_supplier_ids`), utilise leurs IDs pour `compare_suppliers` ou `prepare_rfq_draft`."""


_EMOJI_RE = re.compile(
    "[\U0001F300-\U0001FAFF\U00002600-\U000027BF\U0001F000-\U0001F02F]+",
    flags=re.UNICODE,
)


def clean_agent_text(text: str) -> str:
    """Strip raw Markdown tokens, bullet dashes, slashes, and emojis from assistant prose."""
    if not text:
        return ""
    cleaned = _EMOJI_RE.sub("", text)
    cleaned = re.sub(r"\*\*(.*?)\*\*", r"\1", cleaned)
    cleaned = re.sub(r"__(.*?)__", r"\1", cleaned)
    cleaned = re.sub(r"`([^`]*)`", r"\1", cleaned)
    lines: list[str] = []
    for raw_line in cleaned.splitlines():
        line = raw_line.strip()
        line = re.sub(r"^#{1,6}\s*", "", line)
        line = re.sub(r"^[-*•]\s+", "", line)
        line = line.replace(" / ", ", ")
        if line:
            lines.append(line)
    return "\n\n".join(lines).strip()


def get_llm_client() -> OpenAI:
    settings = get_settings()
    if not settings.llm_api_key:
        raise RuntimeError("Clé API NVIDIA Build (LLM_API_KEY) non configurée.")
    return OpenAI(base_url=settings.llm_base_url, api_key=settings.llm_api_key, timeout=45.0)


def run_agent_turn(
    db: Session,
    conversation: Conversation,
    history_messages: list[dict[str, str]],
    current_user: User | None,
    selected_supplier_ids: list[str] | None = None,
    llm_client: OpenAI | None = None,
) -> Generator[dict[str, Any], None, tuple[str, list[dict[str, Any]], dict[str, Any]]]:
    """Run tool-calling loop, yield SSE events, and return final text, blocks, and updated context."""
    settings = get_settings()
    client = llm_client or get_llm_client()

    context_state: dict[str, Any] = dict(conversation.context_jsonb or {})
    collected_blocks: list[dict[str, Any]] = []

    context_note = f"Contexte actuel enregistré : {json.dumps(context_state, ensure_ascii=False)}"
    if selected_supplier_ids:
        context_note += f"\nFournisseurs sélectionnés par l'utilisateur dans l'interface : {json.dumps(selected_supplier_ids)}"

    messages: list[dict[str, Any]] = [
        {"role": "system", "content": f"{SYSTEM_PROMPT}\n\n{context_note}"},
        *history_messages[-12:],
    ]

    yield {"event": "status", "data": {"label": "Analyse de votre demande..."}}

    final_text = ""
    for _step in range(3):
        resp = client.chat.completions.create(
            model=settings.llm_model,
            temperature=0.1,
            max_tokens=1200,
            reasoning_effort="low",
            messages=messages,
            tools=TOOL_DEFINITIONS,
            tool_choice="auto",
        )
        choice = resp.choices[0].message
        tool_calls = choice.tool_calls or []

        if not tool_calls:
            final_text = (choice.content or "").strip()
            break

        messages.append(
            {
                "role": "assistant",
                "content": choice.content or "",
                "tool_calls": [
                    {
                        "id": tc.id,
                        "type": "function",
                        "function": {
                            "name": tc.function.name,
                            "arguments": tc.function.arguments,
                        },
                    }
                    for tc in tool_calls
                ],
            }
        )

        for tc in tool_calls:
            fn_name = tc.function.name
            try:
                fn_args = json.loads(tc.function.arguments or "{}")
            except json.JSONDecodeError:
                fn_args = {}

            if fn_name == "extract_requirements":
                yield {"event": "status", "data": {"label": "Extraction des besoins..."}}
                context_state, req_block = extract_requirements_tool(db, context_state, fn_args)
                collected_blocks = [b for b in collected_blocks if b["type"] != "requirement_summary"]
                collected_blocks.append(req_block)
                yield {"event": "context", "data": {"context": context_state}}
                yield {"event": "block", "data": {"block": req_block}}
                tool_result: Any = {"context": context_state, "missing_fields": req_block["data"]["missing_fields"]}

            elif fn_name == "search_suppliers":
                yield {"event": "status", "data": {"label": "Recherche de fournisseurs vérifiés..."}}
                tool_result, new_blocks = search_suppliers_tool(db, fn_args)
                for b in new_blocks:
                    collected_blocks.append(b)
                    yield {"event": "block", "data": {"block": b}}

            elif fn_name == "get_supplier_details":
                yield {"event": "status", "data": {"label": "Consultation de la fiche fournisseur..."}}
                tool_result, new_blocks = get_supplier_details_tool(db, fn_args)
                for b in new_blocks:
                    collected_blocks.append(b)
                    yield {"event": "block", "data": {"block": b}}

            elif fn_name == "compare_suppliers":
                yield {"event": "status", "data": {"label": "Comparaison des fournisseurs..."}}
                tool_result, new_blocks = compare_suppliers_tool(db, fn_args)
                for b in new_blocks:
                    collected_blocks.append(b)
                    yield {"event": "block", "data": {"block": b}}

            elif fn_name == "prepare_rfq_draft":
                yield {"event": "status", "data": {"label": "Préparation du devis (RFQ)..."}}
                tool_result, new_blocks = prepare_rfq_draft_tool(db, context_state, fn_args)
                for b in new_blocks:
                    collected_blocks.append(b)
                    yield {"event": "block", "data": {"block": b}}

            elif fn_name == "suggest_follow_up_options":
                fu_block = {
                    "type": "follow_up_questions",
                    "data": {
                        "question": fn_args.get("question", "Souhaitez-vous préciser :"),
                        "options": fn_args.get("options", [])[:5],
                    },
                }
                collected_blocks.append(fu_block)
                yield {"event": "block", "data": {"block": fu_block}}
                tool_result = {"displayed": True}

            elif fn_name == "get_quotation_status":
                tool_result = get_quotation_status_tool(db, current_user)

            elif fn_name == "compare_quotations":
                tool_result = compare_quotations_tool(db, current_user, fn_args)

            else:
                tool_result = {"error": f"Outil inconnu : {fn_name}"}

            messages.append(
                {
                    "role": "tool",
                    "tool_call_id": tc.id,
                    "content": json.dumps(tool_result, ensure_ascii=False),
                }
            )

    if not final_text:
        resp = client.chat.completions.create(
            model=settings.llm_model,
            temperature=0.2,
            max_tokens=1200,
            reasoning_effort="low",
            messages=messages,
        )
        final_text = (resp.choices[0].message.content or "").strip()

    final_text = clean_agent_text(final_text)
    chunk_size = 40
    for i in range(0, len(final_text), chunk_size):
        yield {"event": "delta", "data": {"text": final_text[i : i + chunk_size]}}

    return final_text, collected_blocks, context_state
