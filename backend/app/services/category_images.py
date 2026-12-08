"""Category-owned illustrative images shared by every product in that category."""
import uuid

from app.models.catalogue import Category

ILLUSTRATED_CATEGORIES = frozenset({
    "ciment-beton", "fer-a-beton", "sable-granulats", "briques-blocs",
    "electricite", "plomberie", "isolation", "finitions",
})


def category_image_url(category: Category, media_urls: dict[uuid.UUID, str] | None = None) -> str:
    if category.image_file_id and media_urls and category.image_file_id in media_urls:
        return media_urls[category.image_file_id]
    slug = category.slug if category.slug in ILLUSTRATED_CATEGORIES else "materiaux"
    return f"/images/products/categories/{slug}.svg"
