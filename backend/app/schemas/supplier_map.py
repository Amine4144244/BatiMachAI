import uuid
from typing import Literal

from pydantic import BaseModel


class SupplierMapPoint(BaseModel):
    id: uuid.UUID
    name: str
    slug: str
    city: str
    supplier_type: str
    categories: list[str]
    is_verified: Literal[True] = True
    latitude: float
    longitude: float
    location_precision: Literal["exact", "approximate"]
    location_label: str
    # Populated only once an approved-model publication workflow exists.
    model_url: str | None = None


class SupplierMapCluster(BaseModel):
    id: str
    latitude: float
    longitude: float
    count: int


class SupplierMapResponse(BaseModel):
    mode: Literal["points", "clusters"]
    bbox: tuple[float, float, float, float]
    limit: int
    total: int
    items: list[SupplierMapPoint]
    clusters: list[SupplierMapCluster]
