"""Hybrid catalogue retrieval. Eligibility and cited facts always come from live rows."""

from __future__ import annotations

import hashlib
import json
import logging
from typing import Any

from sqlalchemy import select, text
from sqlalchemy.orm import Session, selectinload

from app.core.config import get_settings
from app.models.catalogue import Product

log = logging.getLogger(__name__)


def product_embedding_text(product: Product) -> str:
    supplier = product.supplier
    category = product.category
    return " ".join(filter(None, [
        product.name, product.description or "",
        json.dumps(product.specifications or {}, ensure_ascii=False, sort_keys=True),
        category.name_fr, category.name_ar or "", " ".join(category.synonyms or []),
        supplier.name, supplier.description or "", supplier.supplier_type,
        supplier.city, supplier.region,
    ]))[:6000]


def product_content_hash(product: Product) -> str:
    return hashlib.sha256(product_embedding_text(product).encode("utf-8")).hexdigest()


def embed_texts(texts: list[str], input_type: str) -> list[list[float]]:
    from openai import OpenAI

    settings = get_settings()
    if not settings.llm_api_key:
        raise RuntimeError("LLM_API_KEY is required for catalogue embeddings")
    timeout = 8.0 if input_type == "query" else 30.0
    client = OpenAI(base_url=settings.llm_base_url, api_key=settings.llm_api_key, timeout=timeout, max_retries=0)
    result = client.embeddings.create(
        model=settings.embedding_model,
        input=texts,
        extra_body={"input_type": input_type, "truncate": "END", "dimensions": 1024},
    )
    vectors = [item.embedding for item in sorted(result.data, key=lambda item: item.index)]
    if len(vectors) != len(texts) or any(len(vector) != 1024 for vector in vectors):
        raise ValueError("Embedding model must return one 1024-dimensional vector per input")
    return vectors


def index_catalogue_batch(db: Session, limit: int = 32) -> int:
    """Refresh changed products; run repeatedly from the background worker."""
    products = db.scalars(select(Product).options(
        selectinload(Product.supplier), selectinload(Product.category),
    ).order_by(Product.updated_at.desc())).all()
    existing = {
        row.product_id: (row.content_hash, row.model)
        for row in db.execute(text("SELECT product_id, content_hash, model FROM catalogue_product_embeddings"))
    }
    model = get_settings().embedding_model
    changed = [p for p in products if existing.get(p.id) != (product_content_hash(p), model)][:limit]
    if not changed:
        return 0
    snapshots = [(p.id, product_content_hash(p), product_embedding_text(p)) for p in changed]
    vectors = embed_texts([item[2] for item in snapshots], "passage")
    indexed = 0
    for (product_id, original_hash, _), vector in zip(snapshots, vectors, strict=True):
        db.expire_all()
        fresh = db.scalar(select(Product).where(Product.id == product_id).with_for_update().options(
            selectinload(Product.supplier), selectinload(Product.category),
        ))
        if not fresh:
            continue
        db.execute(text("SELECT id FROM suppliers WHERE id = :id FOR SHARE"), {"id": fresh.supplier_id})
        db.execute(text("SELECT id FROM categories WHERE id = :id FOR SHARE"), {"id": fresh.category_id})
        db.expire(fresh, ["supplier", "category"])
        if product_content_hash(fresh) != original_hash:
            continue
        db.execute(text("""
            INSERT INTO catalogue_product_embeddings (product_id, model, content_hash, embedding, indexed_at)
            VALUES (:id, :model, :hash, CAST(:embedding AS vector), now())
            ON CONFLICT (product_id) DO UPDATE SET model = EXCLUDED.model,
                content_hash = EXCLUDED.content_hash, embedding = EXCLUDED.embedding,
                indexed_at = now()
        """), {"id": product_id, "model": model, "hash": original_hash, "embedding": json.dumps(vector)})
        indexed += 1
    db.commit()
    return indexed


def hybrid_product_ids(
    db: Session, query: str, *, city: str | None, category_slug: str | None,
    verified_only: bool, delivery_required: bool | None,
    diagnostics: dict[str, Any] | None = None,
) -> list[str]:
    """Fuse lexical and semantic rankings after hard catalogue filters."""
    if diagnostics is not None:
        diagnostics.update(mode="lexical", indexed_products=0, worker="unknown")
    if not query.strip():
        return []
    params: dict[str, Any] = {
        "query": query[:300], "city": city, "category": category_slug,
        "verified": verified_only, "delivery": bool(delivery_required),
        "model": get_settings().embedding_model,
    }
    base = """
        FROM products p JOIN suppliers s ON s.id = p.supplier_id
        JOIN categories c ON c.id = p.category_id
        WHERE p.is_active AND s.is_active AND c.is_active
          AND (CAST(:category AS text) IS NULL OR c.slug = :category)
          AND (NOT :verified OR s.verification_status = 'verified')
          AND (CAST(:city AS text) IS NULL OR lower(s.city) = lower(:city) OR EXISTS (
              SELECT 1 FROM supplier_delivery_zones z WHERE z.supplier_id = s.id
              AND z.delivery_available AND lower(z.city) = lower(:city)))
          AND (NOT :delivery OR CAST(:city AS text) IS NULL OR EXISTS (
              SELECT 1 FROM supplier_delivery_zones z WHERE z.supplier_id = s.id
              AND z.delivery_available AND lower(z.city) = lower(:city)))
    """
    lexical = db.execute(text("""
        SELECT p.id, ts_rank_cd(to_tsvector('simple', coalesce(p.name,'') || ' ' ||
            coalesce(p.description,'')),
            websearch_to_tsquery('simple', :query)) AS score
    """ + base + """
        AND (to_tsvector('simple', coalesce(p.name,'') || ' ' || coalesce(p.description,''))
            @@ websearch_to_tsquery('simple', :query)
            OR p.name ILIKE :pattern OR CAST(p.specifications AS text) ILIKE :pattern
            OR s.name ILIKE :pattern OR s.description ILIKE :pattern
            OR s.supplier_type ILIKE :pattern OR c.name_fr ILIKE :pattern)
        ORDER BY score DESC, p.name LIMIT 60
    """), {**params, "pattern": f"%{query[:100]}%"}).all()
    ranks: dict[str, float] = {}
    for rank, row in enumerate(lexical, 1):
        ranks[str(row.id)] = 1 / (60 + rank)
    # A newly deployed API can briefly run before Alembic creates the vector
    # table. to_regclass returns NULL without aborting the current transaction.
    embedding_table = db.scalar(text("SELECT to_regclass('catalogue_product_embeddings')"))
    if embedding_table is None:
        return sorted(ranks, key=lambda key: -ranks[key])
    indexed_count = db.scalar(text("SELECT count(*) FROM catalogue_product_embeddings WHERE model = :model"), {"model": params["model"]}) or 0
    if diagnostics is not None:
        diagnostics["indexed_products"] = indexed_count
        if db.scalar(text("SELECT to_regclass('catalogue_indexer_heartbeat')")) is not None:
            heartbeat = db.execute(text("""
                SELECT checked_at > now() - interval '90 seconds' AS recent, last_error
                FROM catalogue_indexer_heartbeat WHERE id = 1
            """)).first()
            diagnostics["worker"] = (
                "running" if heartbeat and heartbeat.recent and not heartbeat.last_error
                else "error" if heartbeat and heartbeat.recent and heartbeat.last_error
                else "stopped"
            )
    if not indexed_count:
        return sorted(ranks, key=lambda key: -ranks[key])
    try:
        vector = embed_texts([query[:2000]], "query")[0]
        with db.begin_nested():
            semantic = db.execute(text("""
                SELECT p.id
            """ + base.replace("FROM products p", "FROM catalogue_product_embeddings e JOIN products p ON p.id = e.product_id") + """
                AND e.model = :model
                ORDER BY e.embedding <=> CAST(:embedding AS vector) LIMIT 60
            """), {**params, "embedding": json.dumps(vector)}).all()
        for rank, row in enumerate(semantic, 1):
            key = str(row.id)
            ranks[key] = ranks.get(key, 0) + 1 / (60 + rank)
        if diagnostics is not None:
            diagnostics["mode"] = "hybrid"
    except Exception:
        log.exception("Semantic catalogue retrieval unavailable; using lexical results")
    return sorted(ranks, key=lambda key: -ranks[key])
