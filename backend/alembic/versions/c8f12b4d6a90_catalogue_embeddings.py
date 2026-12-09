"""Index live catalogue products for hybrid chat retrieval."""

from alembic import op

revision = "c8f12b4d6a90"
down_revision = "b2e35a8c0d14"
branch_labels = None
depends_on = None


def upgrade():
    op.execute("""
        CREATE TABLE catalogue_product_embeddings (
            product_id uuid PRIMARY KEY REFERENCES products(id) ON DELETE CASCADE,
            model varchar(150) NOT NULL,
            content_hash varchar(64) NOT NULL,
            embedding vector(1024) NOT NULL,
            indexed_at timestamptz NOT NULL DEFAULT now()
        )
    """)
    op.execute("CREATE INDEX ix_catalogue_embeddings_hnsw ON catalogue_product_embeddings USING hnsw (embedding vector_cosine_ops)")
    op.execute("""
        CREATE FUNCTION invalidate_catalogue_product_embedding() RETURNS trigger AS $$
        BEGIN
            IF OLD.name IS DISTINCT FROM NEW.name OR
               OLD.description IS DISTINCT FROM NEW.description OR
               OLD.specifications IS DISTINCT FROM NEW.specifications THEN
                DELETE FROM catalogue_product_embeddings WHERE product_id = NEW.id;
            END IF;
            RETURN NEW;
        END;
        $$ LANGUAGE plpgsql
    """)
    op.execute("""
        CREATE TRIGGER trg_invalidate_catalogue_product_embedding
        AFTER UPDATE OF name, description, specifications ON products
        FOR EACH ROW EXECUTE FUNCTION invalidate_catalogue_product_embedding()
    """)
    op.execute("""
        CREATE FUNCTION invalidate_related_catalogue_embeddings() RETURNS trigger AS $$
        BEGIN
            IF TG_TABLE_NAME = 'suppliers' THEN
                DELETE FROM catalogue_product_embeddings WHERE product_id IN
                    (SELECT id FROM products WHERE supplier_id = NEW.id);
            ELSE
                DELETE FROM catalogue_product_embeddings WHERE product_id IN
                    (SELECT id FROM products WHERE category_id = NEW.id);
            END IF;
            RETURN NEW;
        END;
        $$ LANGUAGE plpgsql
    """)
    op.execute("""
        CREATE TRIGGER trg_invalidate_supplier_embeddings
        AFTER UPDATE OF name, description, supplier_type, city, region ON suppliers
        FOR EACH ROW EXECUTE FUNCTION invalidate_related_catalogue_embeddings()
    """)
    op.execute("""
        CREATE TRIGGER trg_invalidate_category_embeddings
        AFTER UPDATE OF name_fr, name_ar, synonyms ON categories
        FOR EACH ROW EXECUTE FUNCTION invalidate_related_catalogue_embeddings()
    """)
    op.execute("""
        CREATE INDEX ix_products_chat_text ON products USING gin (
            to_tsvector('simple', coalesce(name, '') || ' ' || coalesce(description, ''))
        )
    """)


def downgrade():
    op.execute("DROP INDEX ix_products_chat_text")
    op.execute("DROP TRIGGER trg_invalidate_category_embeddings ON categories")
    op.execute("DROP TRIGGER trg_invalidate_supplier_embeddings ON suppliers")
    op.execute("DROP FUNCTION invalidate_related_catalogue_embeddings()")
    op.execute("DROP TRIGGER trg_invalidate_catalogue_product_embedding ON products")
    op.execute("DROP FUNCTION invalidate_catalogue_product_embedding()")
    op.drop_table("catalogue_product_embeddings")
