"""Benchmark script for NVIDIA Build tool-calling & FR/Darija extraction."""

import json
import sys
from openai import OpenAI

from app.core.config import get_settings

TOOLS = [
    {
        "type": "function",
        "function": {
            "name": "extract_requirements",
            "description": "Extraire les besoins matériaux, quantités, spécifications, ville et livraison depuis le message utilisateur (français, arabe ou darija).",
            "parameters": {
                "type": "object",
                "properties": {
                    "city": {"type": ["string", "null"]},
                    "delivery_required": {"type": ["boolean", "null"]},
                    "materials": {
                        "type": "array",
                        "items": {
                            "type": "object",
                            "properties": {
                                "name": {"type": "string"},
                                "category_slug": {
                                    "type": "string",
                                    "enum": [
                                        "ciment-beton",
                                        "fer-a-beton",
                                        "sable-granulats",
                                        "briques-blocs",
                                        "electricite",
                                        "plomberie",
                                        "isolation",
                                        "finitions",
                                    ],
                                },
                                "quantity": {"type": ["number", "null"]},
                                "unit": {"type": ["string", "null"]},
                                "specifications": {"type": "object"},
                            },
                            "required": ["name", "category_slug"],
                        },
                    },
                },
                "required": ["materials"],
            },
        },
    }
]

TEST_PROMPTS = [
    ("FR", "Je cherche 500 sacs de ciment CPJ 45 à Casablanca avec livraison."),
    ("Darija-Latin", "Bghit 2 tonnes dyal lhadid 12mm f Rabat m3a livraison"),
    ("Darija-AR", "بغيت 300 خنشة ديال السيمة CPJ 45 ف مراكش"),
]


def benchmark_model(client: OpenAI, model_id: str) -> bool:
    print(f"\n=== Benchmarking model={model_id} ===")
    for label, prompt in TEST_PROMPTS:
        resp = client.chat.completions.create(
            model=model_id,
            temperature=0.1,
            max_tokens=400,
            messages=[
                {
                    "role": "system",
                    "content": (
                        "Tu es BatiMatch AI, assistant d'approvisionnement BTP au Maroc. "
                        "Appelle toujours extract_requirements dès que l'utilisateur mentionne un matériau ou une ville."
                    ),
                },
                {"role": "user", "content": prompt},
            ],
            tools=TOOLS,
            tool_choice="auto",
        )
        msg = resp.choices[0].message
        tool_calls = msg.tool_calls or []
        print(f"  [{label}] tool_calls={len(tool_calls)}")
        if tool_calls:
            for tc in tool_calls:
                args = json.loads(tc.function.arguments)
                print("   ", tc.function.name, json.dumps(args, ensure_ascii=False))
        else:
            print("    TEXT_ONLY:", (msg.content or "")[:200])

    stream = client.chat.completions.create(
        model=model_id,
        temperature=0.2,
        max_tokens=60,
        stream=True,
        messages=[
            {"role": "user", "content": "Réponds en une phrase courte en français : bonjour chantier."}
        ],
    )
    chunks = []
    for ev in stream:
        delta = ev.choices[0].delta.content if ev.choices else None
        if delta:
            chunks.append(delta)
    print("  [STREAM_OK]", len(chunks), "chunks ->", "".join(chunks).strip())
    return True


def main() -> int:
    settings = get_settings()
    if not settings.llm_api_key:
        print("ERROR: LLM_API_KEY is empty in .env")
        return 1

    client = OpenAI(base_url=settings.llm_base_url, api_key=settings.llm_api_key)
    candidates = sys.argv[1:] or [settings.llm_model]
    for model_id in candidates:
        try:
            benchmark_model(client, model_id)
        except Exception as exc:
            print(f"  FAILED {model_id}: {exc}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
