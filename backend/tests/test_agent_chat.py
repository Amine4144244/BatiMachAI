import json
from types import SimpleNamespace

from app.agent.tools import (
    compare_suppliers_tool,
    extract_requirements_tool,
    prepare_rfq_draft_tool,
    search_suppliers_tool,
)
from app.agent.orchestrator import _select_chat_model, run_agent_turn
from app.agent.catalogue_search import hybrid_product_ids, product_embedding_text, product_content_hash


def test_catalogue_search_uses_lexical_results_before_embedding_migration(monkeypatch):
    product_id = "77f7dc1c-8656-4f37-9e30-cdfb8a208251"

    class SessionWithoutVectorTable:
        def execute(self, statement, params):
            assert "catalogue_product_embeddings" not in str(statement)
            return SimpleNamespace(all=lambda: [SimpleNamespace(id=product_id)])

        def scalar(self, statement):
            assert "to_regclass" in str(statement)
            return None

    monkeypatch.setattr("app.agent.catalogue_search.embed_texts", lambda *_: (_ for _ in ()).throw(AssertionError("embedding API called")))
    assert hybrid_product_ids(SessionWithoutVectorTable(), "ciment", city="Casablanca",
                              category_slug=None, verified_only=False, delivery_required=False) == [product_id]


def test_catalogue_embedding_includes_live_supplier_and_category_text():
    product = SimpleNamespace(
        name="Ciment CPJ 45", description="Sac de 50 kg", specifications={"classe": "45"},
        category=SimpleNamespace(name_fr="Ciment", name_ar="إسمنت", synonyms=["sima"]),
        supplier=SimpleNamespace(name="Atlas", description="Distributeur BTP", supplier_type="distributeur", city="Casablanca", region="Grand Casablanca"),
    )
    text = product_embedding_text(product)
    assert "Ciment CPJ 45" in text
    assert "إسمنت" in text
    assert "Distributeur BTP" in text
    original = product_content_hash(product)
    product.supplier.description = "Nouveau profil"
    assert product_content_hash(product) != original


def test_final_answer_streams_provider_chunks():
    class Completions:
        calls = []

        def create(self, **kwargs):
            self.calls.append(kwargs)
            if not kwargs.get("stream"):
                tool_call = SimpleNamespace(
                    id="call_1",
                    function=SimpleNamespace(name="suggest_follow_up_options", arguments=json.dumps({
                        "question": "Précisez la livraison", "options": ["Livraison", "Retrait"],
                    })),
                )
                return SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content="", tool_calls=[tool_call]))])
            return iter([
                SimpleNamespace(choices=[]),
                SimpleNamespace(choices=[SimpleNamespace(delta=SimpleNamespace(content="Atlas "))]),
                SimpleNamespace(choices=[SimpleNamespace(delta=SimpleNamespace(content=None))]),
                SimpleNamespace(choices=[SimpleNamespace(delta=SimpleNamespace(content="propose du ciment [1]."))]),
                SimpleNamespace(choices=[]),
            ])

    completions = Completions()
    client = SimpleNamespace(chat=SimpleNamespace(completions=completions))
    gen = run_agent_turn(None, SimpleNamespace(context_jsonb={}),
                         [{"role": "user", "content": "Ciment"}], None, llm_client=client)
    events = []
    while True:
        try:
            events.append(next(gen))
        except StopIteration as stop:
            answer, blocks, _ = stop.value
            break
    assert [event["data"]["text"] for event in events if event["event"] == "delta"] == [
        "Atlas ", "propose du ciment [1].",
    ]
    assert answer == "Atlas propose du ciment [1]."
    assert blocks[0]["type"] == "follow_up_questions"
    assert [call.get("stream", False) for call in completions.calls] == [False, True]
    assert all("reasoning_effort" not in call for call in completions.calls)


def test_answer_without_tools_reuses_first_completion():
    class Completions:
        calls = 0

        def create(self, **kwargs):
            self.calls += 1
            return SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(
                content="Bonjour, comment puis-je vous aider ?", tool_calls=[],
            ))])

    completions = Completions()
    client = SimpleNamespace(chat=SimpleNamespace(completions=completions))
    gen = run_agent_turn(None, SimpleNamespace(context_jsonb={}),
                         [{"role": "user", "content": "Bonjour"}], None, llm_client=client)
    events = []
    while True:
        try:
            events.append(next(gen))
        except StopIteration as stop:
            answer, _, _ = stop.value
            break
    assert answer == "Bonjour, comment puis-je vous aider ?"
    assert completions.calls == 1
    assert "".join(event["data"]["text"] for event in events if event["event"] == "delta") == answer


def test_fast_model_only_handles_clear_french_requests(monkeypatch):
    settings = SimpleNamespace(
        llm_fast_model="nvidia/nemotron-3.5-bolt-e4b",
        llm_model="mistralai/mistral-large-4-1t-a52b",
        llm_base_url="https://integrate.api.nvidia.com/v1",
    )
    monkeypatch.setattr("app.agent.orchestrator.get_settings", lambda: settings)
    for message, expected in [
        ("Je cherche 500 sacs de ciment à Casablanca.", settings.llm_fast_model),
        ("كنقلب على 500 كيس ديال السيمة فكازا", settings.llm_model),
        ("Bghit 500 sac dyal sima f Casa", settings.llm_model),
    ]:
        assert _select_chat_model([{"role": "user", "content": message}]) == expected


def test_fast_model_without_catalogue_tools_retries_primary():
    class Completions:
        models = []

        def create(self, **kwargs):
            self.models.append(kwargs["model"])
            content = "Réponse sans données" if len(self.models) == 1 else "Veuillez préciser le produit."
            return SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(
                content=content, tool_calls=[],
            ))])

    completions = Completions()
    client = SimpleNamespace(chat=SimpleNamespace(completions=completions))
    gen = run_agent_turn(None, SimpleNamespace(context_jsonb={}),
                         [{"role": "user", "content": "Je cherche du ciment"}], None, llm_client=client)
    while True:
        try:
            next(gen)
        except StopIteration as stop:
            answer, _, _ = stop.value
            break
    assert answer == "Veuillez préciser le produit."
    assert completions.models == ["nvidia/nemotron-3.5-bolt-e4b", "mistralai/mistral-large-4-1t-a52b"]


def test_catalogue_search_answers_after_one_tool_batch(monkeypatch):
    monkeypatch.setattr("app.agent.orchestrator.search_suppliers_tool", lambda _db, _args: (
        {"count": 1, "suppliers": [{"name": "Exemple"}]},
        [{"type": "supplier_cards", "data": {"suppliers": []}}],
    ))

    class Completions:
        calls = []

        def create(self, **kwargs):
            self.calls.append(kwargs)
            if not kwargs.get("stream"):
                tc = SimpleNamespace(id="call_1", function=SimpleNamespace(
                    name="search_suppliers", arguments=json.dumps({"query": "ciment"}),
                ))
                return SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(
                    content="", tool_calls=[tc],
                ))])
            return iter([SimpleNamespace(choices=[SimpleNamespace(delta=SimpleNamespace(
                content="Un fournisseur correspond [1].",
            ))])])

    completions = Completions()
    client = SimpleNamespace(chat=SimpleNamespace(completions=completions))
    gen = run_agent_turn(None, SimpleNamespace(context_jsonb={}),
                         [{"role": "user", "content": "Je cherche du ciment"}], None, llm_client=client)
    while True:
        try:
            next(gen)
        except StopIteration as stop:
            answer, blocks, _ = stop.value
            break
    assert answer == "Un fournisseur correspond [1]."
    assert blocks[0]["type"] == "supplier_cards"
    assert [call.get("stream", False) for call in completions.calls] == [False, True]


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
    assert '"type": "sources"' in stream_res.text
    assert "event: delta" in stream_res.text
    assert "event: done" in stream_res.text
    assert "**" not in stream_res.text
    assert "###" not in stream_res.text
    assert "😊" not in stream_res.text

    # Replaying a pending first message must not produce a second answer.
    replay = client.post(
        f"/api/conversations/{conv_id}/messages",
        json={"trigger_pending": True},
        headers=buyer_headers,
    )
    assert replay.status_code == 200
    assert '"already_answered": true' in replay.text
    assert calls["n"] == 2
    current = client.get(f"/api/conversations/{conv_id}", headers=buyer_headers)
    assert [m["role"] for m in current.json()["messages"]] == ["user", "assistant"]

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
