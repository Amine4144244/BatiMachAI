import json
from types import SimpleNamespace

from app.agent.tools import (
    compare_suppliers_tool,
    extract_requirements_tool,
    prepare_rfq_draft_tool,
    search_suppliers_tool,
)


def test_deterministic_tools_extract_search_compare_and_draft(db_session):
    ctx, req_block = extract_requirements_tool(
        db_session,
        {},
        {
            "city": "casa",
            "delivery_required": True,
            "materials": [
                {
                    "name": "sima CPJ 45",
                    "quantity": 500,
                    "unit": "sacs",
                    "specifications": {"classe": "CPJ 45"},
                }
            ],
        },
    )
    assert ctx["city"] == "Casablanca"
    assert ctx["materials"][0]["category_slug"] == "ciment-beton"
    assert req_block["type"] == "requirement_summary"

    search_res, search_blocks = search_suppliers_tool(
        db_session,
        {
            "query": "CPJ 45",
            "category_slug": "ciment-beton",
            "city": "Casablanca",
            "delivery_required": True,
        },
    )
    assert search_res["count"] >= 1
    assert search_blocks[0]["type"] == "supplier_cards"
    sup_ids = [s["supplier_id"] for s in search_res["suppliers"]]

    # Empty search never invents suppliers
    empty_res, empty_blocks = search_suppliers_tool(
        db_session,
        {"query": "Ciment", "city": "Dakhla", "delivery_required": True},
    )
    assert empty_res["count"] == 0
    assert empty_blocks[0]["type"] == "empty_state"

    cmp_res, cmp_blocks = compare_suppliers_tool(
        db_session,
        {"supplier_ids": sup_ids, "city": "Casablanca", "category_slug": "ciment-beton"},
    )
    assert len(cmp_res["rows"]) >= 1
    assert cmp_blocks[0]["type"] == "comparison_table"

    draft_res, draft_blocks = prepare_rfq_draft_tool(
        db_session,
        ctx,
        {"supplier_ids": sup_ids[:1]},
    )
    assert draft_res["ready"] is True
    assert draft_blocks[0]["type"] == "rfq_review"


def test_conversation_crud_isolation_and_streaming_chat(client, monkeypatch):
    # Unauthenticated visitor cannot access AI chat endpoints -> 401
    assert (
        client.post(
            "/api/conversations",
            json={"initial_message": "Je veux 300 sacs de ciment."},
        ).status_code
        == 401
    )

    buyer_login = client.post(
        "/api/auth/login",
        json={"email": "buyer@batimatch.ma", "password": "BatiMatch2026!"},
    )
    buyer_headers = {"Authorization": f"Bearer {buyer_login.json()['access_token']}"}

    sup_login = client.post(
        "/api/auth/login",
        json={"email": "contact@atlas-materiaux.ma", "password": "BatiMatch2026!"},
    )
    other_headers = {"Authorization": f"Bearer {sup_login.json()['access_token']}"}

    created = client.post(
        "/api/conversations",
        json={"initial_message": "Je veux 300 sacs de ciment CPJ 45 à Casablanca."},
        headers=buyer_headers,
    )
    assert created.status_code == 201
    conv_id = created.json()["id"]

    # Another user cannot access this conversation -> 403
    other_user_res = client.get(f"/api/conversations/{conv_id}", headers=other_headers)
    assert other_user_res.status_code == 403

    # Update right-hand context
    patch_ctx = client.patch(
        f"/api/conversations/{conv_id}/context",
        json={"city": "Casablanca", "delivery_required": True, "budget": "30000 MAD"},
        headers=buyer_headers,
    )
    assert patch_ctx.status_code == 200
    assert patch_ctx.json()["context"]["budget"] == "30000 MAD"

    # Mock OpenAI client for deterministic SSE chat test (verifying markdown/emoji stripping too)
    calls = {"n": 0}

    class FakeCompletions:
        def create(self, **kwargs):
            calls["n"] += 1
            if calls["n"] == 1:
                tc = SimpleNamespace(
                    id="call_1",
                    function=SimpleNamespace(
                        name="search_suppliers",
                        arguments=json.dumps(
                            {"query": "CPJ 45", "city": "Casablanca", "category_slug": "ciment-beton"}
                        ),
                    ),
                )
                return SimpleNamespace(
                    choices=[SimpleNamespace(message=SimpleNamespace(content="", tool_calls=[tc]))]
                )
            return SimpleNamespace(
                choices=[
                    SimpleNamespace(
                        message=SimpleNamespace(
                            content="### Résultat\n- **Atlas Matériaux** propose ce produit à Casablanca. 😊",
                            tool_calls=[],
                        )
                    )
                ]
            )

    fake_client = SimpleNamespace(chat=SimpleNamespace(completions=FakeCompletions()))
    monkeypatch.setattr("app.agent.orchestrator.get_llm_client", lambda: fake_client)

    stream_res = client.post(
        f"/api/conversations/{conv_id}/messages",
        json={"trigger_pending": True},
        headers=buyer_headers,
    )
    assert stream_res.status_code == 200
    assert "event: block" in stream_res.text
    assert "supplier_cards" in stream_res.text
    assert "event: delta" in stream_res.text
    assert "event: done" in stream_res.text
    assert "**" not in stream_res.text
    assert "###" not in stream_res.text
    assert "😊" not in stream_res.text

    # Rename & delete conversation
    ren = client.patch(
        f"/api/conversations/{conv_id}",
        json={"title": "Chantier Casa"},
        headers=buyer_headers,
    )
    assert ren.status_code == 200
    assert ren.json()["title"] == "Chantier Casa"

    deleted = client.delete(f"/api/conversations/{conv_id}", headers=buyer_headers)
    assert deleted.status_code == 204
