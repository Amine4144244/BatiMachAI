"""Idempotent database seed script for BatiMatch AI MVP."""

from datetime import datetime, timezone
from decimal import Decimal

from sqlalchemy import select

from app.core.database import SessionLocal
from app.core.security import hash_password
from app.models import (
    AvailabilityStatus,
    Category,
    Product,
    Supplier,
    SupplierDeliveryZone,
    SupplierMember,
    User,
    UserRole,
    VerificationStatus,
)


CATEGORIES_DATA = [
    {
        "slug": "ciment-beton",
        "name_fr": "Ciment et béton",
        "name_ar": "الإسمنت والخرسانة",
        "description_fr": "Ciments CPJ 35/45/55, mortiers et béton prêt à l'emploi.",
        "synonyms": ["ciment", "sima", "سيمة", "cpj", "cpj 35", "cpj 45", "beton", "béton", "bpe"],
        "sort_order": 1,
    },
    {
        "slug": "fer-a-beton",
        "name_fr": "Fer à béton",
        "name_ar": "حديد البناء",
        "description_fr": "Ronds à béton haute adhérence, treillis soudés et armatures.",
        "synonyms": ["fer", "fer a beton", "fer à béton", "lhadid", "حديد", "tor", "ha", "treillis", "acier"],
        "sort_order": 2,
    },
    {
        "slug": "sable-granulats",
        "name_fr": "Sable et granulats",
        "name_ar": "الرمل والحصى",
        "description_fr": "Sable de carrière, gravette, tout-venant et granulats lavés.",
        "synonyms": ["sable", "rmel", "رمل", "gravier", "gravette", "kayass", "كياص", "granulats", "tout-venant"],
        "sort_order": 3,
    },
    {
        "slug": "briques-blocs",
        "name_fr": "Briques et blocs",
        "name_ar": "الآجر والبلوك",
        "description_fr": "Briques creuses en terre cuite, agglos et hourdis.",
        "synonyms": ["brique", "briques", "yajour", "ياجور", "agglo", "parpaing", "hourdis", "bloc"],
        "sort_order": 4,
    },
    {
        "slug": "electricite",
        "name_fr": "Électricité",
        "name_ar": "الكهرباء",
        "description_fr": "Câbles, gaines, tableaux électriques et appareillage chantier.",
        "synonyms": ["electricite", "électricité", "cable", "câble", "fil", "disjoncteur", "gaine", "trisinti"],
        "sort_order": 5,
    },
    {
        "slug": "plomberie",
        "name_fr": "Plomberie",
        "name_ar": "السباكة",
        "description_fr": "Tubes PVC, PPR, PER, raccords et évacuation.",
        "synonyms": ["plomberie", "pvc", "ppr", "per", "tuyau", "tube", "raccord", "robinetterie"],
        "sort_order": 6,
    },
    {
        "slug": "isolation",
        "name_fr": "Isolation",
        "name_ar": "العزل",
        "description_fr": "Étanchéité bitumineuse, polystyrène extrudé et laine minérale.",
        "synonyms": ["isolation", "etancheite", "étanchéité", "xps", "polystyrene", "laine de roche", "bitume"],
        "sort_order": 7,
    },
    {
        "slug": "finitions",
        "name_fr": "Finitions",
        "name_ar": "التشطيبات",
        "description_fr": "Enduits, colles à carrelage, peintures bâtiment et revêtements.",
        "synonyms": ["finitions", "enduit", "peinture", "carrelage", "colle", "platre", "plâtre", "zellige", "sbagha"],
        "sort_order": 8,
    },
]

USERS_DATA = [
    {
        "email": "admin@batimatch.ma",
        "full_name": "Administrateur BatiMatch",
        "phone": "+212 522 00 00 01",
        "city": "Casablanca",
        "role": UserRole.ADMIN,
    },
    {
        "email": "buyer@batimatch.ma",
        "full_name": "Youssef El Amrani",
        "phone": "+212 661 10 20 30",
        "city": "Casablanca",
        "role": UserRole.BUYER,
    },
    {
        "email": "contact@atlas-materiaux.ma",
        "full_name": "Karim Bennani",
        "phone": "+212 522 35 12 40",
        "city": "Casablanca",
        "role": UserRole.SUPPLIER,
        "supplier_slug": "atlas-materiaux-casablanca",
    },
    {
        "email": "ventes@maghreb-acier.ma",
        "full_name": "Salma Tazi",
        "phone": "+212 537 68 44 10",
        "city": "Rabat",
        "role": UserRole.SUPPLIER,
        "supplier_slug": "maghreb-acier-fer",
    },
]

SUPPLIERS_DATA = [
    {
        "slug": "atlas-materiaux-casablanca",
        "name": "Atlas Matériaux Casablanca",
        "description": "Distributeur majeur de ciments, mortiers et gros œuvre pour chantiers résidentiels et industriels sur le Grand Casablanca.",
        "supplier_type": "grossiste",
        "city": "Casablanca",
        "region": "Casablanca-Settat",
        "address": "Zone Industrielle Lissasfa, Lot 14, Casablanca",
        "phone": "+212 522 35 12 40",
        "email": "contact@atlas-materiaux.ma",
        "verification_status": VerificationStatus.VERIFIED,
        "payment_terms": "Virement, chèque certifié ou paiement à la livraison (sous conditions)",
        "business_hours": "Lun - Sam : 07h30 - 18h30",
        "zones": [
            ("Casablanca", "Casablanca-Settat", True, 1, "Livraison offerte dès 100 sacs"),
            ("Mohammedia", "Casablanca-Settat", True, 1, None),
            ("El Jadida", "Casablanca-Settat", True, 2, "Commande minimum 5 tonnes"),
            ("Settat", "Casablanca-Settat", True, 2, None),
        ],
    },
    {
        "slug": "maghreb-acier-fer",
        "name": "Maghreb Acier & Fer",
        "description": "Spécialiste des armatures métalliques, fers à béton haute adhérence et treillis soudés certifiés NM.",
        "supplier_type": "distributeur",
        "city": "Rabat",
        "region": "Rabat-Salé-Kénitra",
        "address": "Quartier Industriel Takaddoum, Rabat",
        "phone": "+212 537 68 44 10",
        "email": "ventes@maghreb-acier.ma",
        "verification_status": VerificationStatus.VERIFIED,
        "payment_terms": "Virement bancaire ou traite 30 jours pour comptes pros",
        "business_hours": "Lun - Ven : 08h00 - 18h00, Sam : 08h00 - 13h00",
        "zones": [
            ("Rabat", "Rabat-Salé-Kénitra", True, 1, None),
            ("Salé", "Rabat-Salé-Kénitra", True, 1, None),
            ("Témara", "Rabat-Salé-Kénitra", True, 1, None),
            ("Kénitra", "Rabat-Salé-Kénitra", True, 2, "Camion grue disponible"),
            ("Casablanca", "Casablanca-Settat", True, 2, "Minimum 3 tonnes"),
        ],
    },
    {
        "slug": "tensift-beton-agregats",
        "name": "Tensift Béton & Agrégats",
        "description": "Fourniture de ciment, béton prêt à l'emploi, sable lavé et gravette pour la région de Marrakech-Safi.",
        "supplier_type": "fabricant",
        "city": "Marrakech",
        "region": "Marrakech-Safi",
        "address": "Route de Safi Km 9, Marrakech",
        "phone": "+212 524 33 71 20",
        "email": "devis@tensift-beton.ma",
        "verification_status": VerificationStatus.VERIFIED,
        "payment_terms": "Virement ou chèque à la commande",
        "business_hours": "Lun - Sam : 07h00 - 18h00",
        "zones": [
            ("Marrakech", "Marrakech-Safi", True, 1, "Toupie 8m3 disponible"),
            ("Ben Guerir", "Marrakech-Safi", True, 2, None),
            ("Essaouira", "Marrakech-Safi", True, 3, "Sur devis transport"),
        ],
    },
    {
        "slug": "nord-brique-ceramique",
        "name": "Nord Brique & Céramique",
        "description": "Briqueterie et négoce de matériaux de maçonnerie pour chantiers du Nord du Maroc.",
        "supplier_type": "fabricant",
        "city": "Tanger",
        "region": "Tanger-Tétouan-Al Hoceïma",
        "address": "Zone Franche Logistique Gzenaya, Tanger",
        "phone": "+212 539 39 55 80",
        "email": "commercial@nordbrique.ma",
        "verification_status": VerificationStatus.VERIFIED,
        "payment_terms": "Paiement à la livraison ou virement",
        "business_hours": "Lun - Sam : 08h00 - 18h00",
        "zones": [
            ("Tanger", "Tanger-Tétouan-Al Hoceïma", True, 1, None),
            ("Tétouan", "Tanger-Tétouan-Al Hoceïma", True, 1, None),
            ("Larache", "Tanger-Tétouan-Al Hoceïma", True, 2, None),
        ],
    },
    {
        "slug": "souss-gros-oeuvre",
        "name": "Souss Gros Œuvre",
        "description": "Négoce multi-spécialiste : ciment, ferraillage, parpaings et agrégats à Agadir et dans le Souss.",
        "supplier_type": "grossiste",
        "city": "Agadir",
        "region": "Souss-Massa",
        "address": "Zone Industrielle Tassila, Agadir",
        "phone": "+212 528 83 41 09",
        "email": "contact@soussgrosoeuvre.ma",
        "verification_status": VerificationStatus.VERIFIED,
        "payment_terms": "Virement ou espèces plafonnées selon loi",
        "business_hours": "Lun - Sam : 08h00 - 18h30",
        "zones": [
            ("Agadir", "Souss-Massa", True, 1, None),
            ("Inezgane", "Souss-Massa", True, 1, None),
            ("Taroudant", "Souss-Massa", True, 2, None),
        ],
    },
    {
        "slug": "saiss-negoce-btp",
        "name": "Saïss Négoce BTP",
        "description": "Approvisionnement complet en gros œuvre, plomberie et électricité pour Fès et Meknès.",
        "supplier_type": "distributeur",
        "city": "Fès",
        "region": "Fès-Meknès",
        "address": "Quartier Industriel Sidi Brahim, Fès",
        "phone": "+212 535 64 29 18",
        "email": "info@saissnegoce.ma",
        "verification_status": VerificationStatus.VERIFIED,
        "payment_terms": "Virement, chèque ou bon de commande validé",
        "business_hours": "Lun - Sam : 08h00 - 18h00",
        "zones": [
            ("Fès", "Fès-Meknès", True, 1, None),
            ("Meknès", "Fès-Meknès", True, 1, None),
            ("Sefrou", "Fès-Meknès", True, 2, None),
        ],
    },
    {
        "slug": "casa-fluides-elec",
        "name": "Casa Fluides & Élec",
        "description": "Grossiste second œuvre : câbles électriques, appareillage, tubes PPR/PER et évacuation PVC.",
        "supplier_type": "grossiste",
        "city": "Casablanca",
        "region": "Casablanca-Settat",
        "address": "Boulevard Ahl Loghlam, Sidi Bernoussi, Casablanca",
        "phone": "+212 522 75 90 12",
        "email": "devis@casafluides.ma",
        "verification_status": VerificationStatus.VERIFIED,
        "payment_terms": "Virement ou chèque certifié",
        "business_hours": "Lun - Ven : 08h30 - 18h30, Sam : 08h30 - 13h30",
        "zones": [
            ("Casablanca", "Casablanca-Settat", True, 1, None),
            ("Mohammedia", "Casablanca-Settat", True, 1, None),
            ("Rabat", "Rabat-Salé-Kénitra", True, 2, None),
        ],
    },
    {
        "slug": "maroc-isolation-finitions",
        "name": "Maroc Isolation & Finitions",
        "description": "Solutions d'étanchéité toiture, isolation thermique XPS et enduits de façade techniques.",
        "supplier_type": "importateur",
        "city": "Rabat",
        "region": "Rabat-Salé-Kénitra",
        "address": "Avenue Hassan II, Salé",
        "phone": "+212 537 81 14 66",
        "email": "technique@marocisolation.ma",
        "verification_status": VerificationStatus.VERIFIED,
        "payment_terms": "50% à la commande, 50% à la livraison",
        "business_hours": "Lun - Ven : 08h30 - 18h00",
        "zones": [
            ("Rabat", "Rabat-Salé-Kénitra", True, 1, None),
            ("Casablanca", "Casablanca-Settat", True, 1, None),
            ("Marrakech", "Marrakech-Safi", True, 3, None),
        ],
    },
    {
        "slug": "kenitra-carrieres-sable",
        "name": "Kénitra Carrières & Sable",
        "description": "Exploitation de granulats, sable lavé et tout-venant livrés par semi-remorque.",
        "supplier_type": "carriere",
        "city": "Kénitra",
        "region": "Rabat-Salé-Kénitra",
        "address": "Route de Sidi Yahya, Kénitra",
        "phone": "+212 537 36 08 42",
        "email": "ventes@kenitracarrieres.ma",
        "verification_status": VerificationStatus.UNDER_REVIEW,
        "payment_terms": "Paiement à la livraison",
        "business_hours": "Lun - Sam : 07h00 - 17h30",
        "zones": [
            ("Kénitra", "Rabat-Salé-Kénitra", True, 1, None),
            ("Rabat", "Rabat-Salé-Kénitra", True, 2, None),
        ],
    },
    {
        "slug": "marrakech-finitions-plus",
        "name": "Marrakech Finitions Plus",
        "description": "Peintures, enduits décoratifs et colles à carrelage pour chantiers hôteliers et villas.",
        "supplier_type": "distributeur",
        "city": "Marrakech",
        "region": "Marrakech-Safi",
        "address": "Quartier Industriel Sidi Ghanem, Marrakech",
        "phone": "+212 524 35 60 11",
        "email": "contact@marrakechfinitions.ma",
        "verification_status": VerificationStatus.PENDING,
        "payment_terms": "À convenir selon volume",
        "business_hours": "Lun - Sam : 09h00 - 18h00",
        "zones": [
            ("Marrakech", "Marrakech-Safi", True, 1, None),
        ],
    },
]

PRODUCTS_DATA = [
    ("atlas-materiaux-casablanca", "ciment-beton", "Ciment Portland CPJ 45", "ciment-cpj-45", "Ciment gris CPJ 45 en sacs de 50 kg conforme à la norme NM 10.1.004 pour béton armé.", {"classe": "CPJ 45", "norme": "NM 10.1.004", "conditionnement": "Sac 50 kg"}, "sac 50 kg", Decimal("40"), True, Decimal("78.50"), AvailabilityStatus.IN_STOCK),
    ("atlas-materiaux-casablanca", "ciment-beton", "Ciment Maçonnerie CPJ 35", "ciment-cpj-35", "Ciment CPJ 35 adapté aux travaux de maçonnerie, enduits et chapes.", {"classe": "CPJ 35", "norme": "NM 10.1.004", "conditionnement": "Sac 50 kg"}, "sac 50 kg", Decimal("40"), True, Decimal("71.00"), AvailabilityStatus.IN_STOCK),
    ("atlas-materiaux-casablanca", "fer-a-beton", "Fer à béton HA Ø12 (barre 12m)", "fer-ha-12", "Acier haute adhérence FeE500 pour poteaux, poutres et fondations.", {"diametre": "12 mm", "nuance": "FeE500", "longueur": "12 m"}, "tonne", Decimal("1"), False, None, AvailabilityStatus.IN_STOCK),
    ("atlas-materiaux-casablanca", "briques-blocs", "Brique creuse 12 trous", "brique-creuse-12", "Brique céramique 12 trous pour cloisonnement et murs doubles.", {"dimensions": "20x25x15 cm", "trous": 12}, "palette (240 u)", Decimal("2"), True, Decimal("890.00"), AvailabilityStatus.IN_STOCK),

    ("maghreb-acier-fer", "fer-a-beton", "Fer à béton HA Ø10 (barre 12m)", "fer-ha-10", "Rond à béton haute adhérence diamètre 10 mm certifié NM 01.4.096.", {"diametre": "10 mm", "nuance": "FeE500", "longueur": "12 m"}, "tonne", Decimal("1"), True, Decimal("9450.00"), AvailabilityStatus.IN_STOCK),
    ("maghreb-acier-fer", "fer-a-beton", "Fer à béton HA Ø12 (barre 12m)", "fer-ha-12-ma", "Rond à béton haute adhérence diamètre 12 mm pour gros œuvre.", {"diametre": "12 mm", "nuance": "FeE500", "longueur": "12 m"}, "tonne", Decimal("1"), True, Decimal("9350.00"), AvailabilityStatus.IN_STOCK),
    ("maghreb-acier-fer", "fer-a-beton", "Treillis soudé ST25 (6m x 2,4m)", "treillis-soude-st25", "Panneau de treillis soudé pour dalles et radiers.", {"maille": "150x300 mm", "fil": "7 mm", "dimensions": "6x2.4 m"}, "panneau", Decimal("10"), True, Decimal("410.00"), AvailabilityStatus.ON_ORDER),

    ("tensift-beton-agregats", "ciment-beton", "Ciment Portland CPJ 45", "ciment-cpj-45-tensift", "Sacs de ciment CPJ 45 stockés à l'abri pour chantiers Marrakech-Safi.", {"classe": "CPJ 45", "conditionnement": "Sac 50 kg"}, "sac 50 kg", Decimal("50"), True, Decimal("81.00"), AvailabilityStatus.IN_STOCK),
    ("tensift-beton-agregats", "ciment-beton", "Béton prêt à l'emploi B25", "beton-b25", "Béton dosé à 350 kg/m3 livré par camion toupie avec pompe en option.", {"classe_resistance": "B25", "dosage": "350 kg/m3"}, "m3", Decimal("6"), False, None, AvailabilityStatus.ON_ORDER),
    ("tensift-beton-agregats", "sable-granulats", "Sable de concassage lavé 0/4", "sable-0-4", "Sable lavé propre pour béton et mortier.", {"granulometrie": "0/4 mm", "origine": "concassage"}, "m3", Decimal("10"), True, Decimal("195.00"), AvailabilityStatus.IN_STOCK),
    ("tensift-beton-agregats", "sable-granulats", "Gravier 8/15 (Gravette)", "gravier-8-15", "Gravette calibrée 8/15 mm pour béton armé.", {"granulometrie": "8/15 mm"}, "m3", Decimal("10"), True, Decimal("175.00"), AvailabilityStatus.IN_STOCK),

    ("nord-brique-ceramique", "briques-blocs", "Brique creuse 8 trous", "brique-creuse-8", "Brique terre cuite légère 8 trous pour cloisons intérieures.", {"dimensions": "10x20x30 cm", "trous": 8}, "palette (300 u)", Decimal("2"), True, Decimal("760.00"), AvailabilityStatus.IN_STOCK),
    ("nord-brique-ceramique", "briques-blocs", "Agglo creux 15x20x50", "agglo-creux-15", "Parpaing vibré haute résistance mécanique.", {"dimensions": "15x20x50 cm"}, "unité", Decimal("200"), True, Decimal("6.20"), AvailabilityStatus.IN_STOCK),
    ("nord-brique-ceramique", "ciment-beton", "Ciment CPJ 45", "ciment-cpj-45-nord", "Ciment CPJ 45 disponible au départ de Tanger.", {"classe": "CPJ 45", "conditionnement": "Sac 50 kg"}, "sac 50 kg", Decimal("50"), False, None, AvailabilityStatus.IN_STOCK),

    ("souss-gros-oeuvre", "ciment-beton", "Ciment CPJ 45", "ciment-cpj-45-souss", "Ciment CPJ 45 en sacs de 50 kg avec livraison Agadir/Inezgane.", {"classe": "CPJ 45", "conditionnement": "Sac 50 kg"}, "sac 50 kg", Decimal("50"), True, Decimal("80.00"), AvailabilityStatus.IN_STOCK),
    ("souss-gros-oeuvre", "fer-a-beton", "Fer à béton HA Ø12", "fer-ha-12-souss", "Barres HA 12 mm pour armatures.", {"diametre": "12 mm", "longueur": "12 m"}, "tonne", Decimal("1"), False, None, AvailabilityStatus.IN_STOCK),
    ("souss-gros-oeuvre", "sable-granulats", "Sable de carrière 0/3", "sable-0-3-souss", "Sable fin pour enduits et maçonnerie.", {"granulometrie": "0/3 mm"}, "m3", Decimal("12"), True, Decimal("185.00"), AvailabilityStatus.IN_STOCK),

    ("saiss-negoce-btp", "ciment-beton", "Ciment CPJ 35", "ciment-cpj-35-saiss", "Ciment CPJ 35 en sacs de 50 kg.", {"classe": "CPJ 35", "conditionnement": "Sac 50 kg"}, "sac 50 kg", Decimal("40"), True, Decimal("72.50"), AvailabilityStatus.IN_STOCK),
    ("saiss-negoce-btp", "plomberie", "Tube PVC évacuation Ø110 (4m)", "tube-pvc-110", "Tube PVC assainissement NF/NM longueur 4 mètres.", {"diametre": "110 mm", "longueur": "4 m", "epaisseur": "3.2 mm"}, "barre 4m", Decimal("20"), True, Decimal("98.00"), AvailabilityStatus.IN_STOCK),

    ("casa-fluides-elec", "electricite", "Câble électrique R2V 3G2.5 (100m)", "cable-r2v-3g25", "Câble rigide U-1000 R2V 3x2,5 mm² en couronne de 100 m.", {"section": "3G2.5 mm2", "conditionnement": "Couronne 100m"}, "couronne 100m", Decimal("2"), True, Decimal("640.00"), AvailabilityStatus.IN_STOCK),
    ("casa-fluides-elec", "electricite", "Gaine ICTA Ø20 (100m)", "gaine-icta-20", "Gaine annelée cintrable diamètre 20 mm avec tire-fil.", {"diametre": "20 mm", "conditionnement": "Couronne 100m"}, "couronne 100m", Decimal("5"), True, Decimal("145.00"), AvailabilityStatus.IN_STOCK),
    ("casa-fluides-elec", "plomberie", "Tube PER pré-gainé Ø16 (100m)", "tube-per-16", "Tube PER BAO pour distribution eau chaude/froide.", {"diametre": "16 mm", "conditionnement": "Couronne 100m"}, "couronne 100m", Decimal("2"), False, None, AvailabilityStatus.IN_STOCK),

    ("maroc-isolation-finitions", "isolation", "Panneau Polystyrène Extrudé XPS 50mm", "xps-50mm", "Panneau isolant thermique haute compression pour toitures terrasses.", {"epaisseur": "50 mm", "resistance_thermique": "1.45 m2.K/W"}, "m2", Decimal("30"), True, Decimal("74.00"), AvailabilityStatus.IN_STOCK),
    ("maroc-isolation-finitions", "finitions", "Enduit monocouche façade blanc", "enduit-monocouche", "Enduit hydraulique imperméabilisant prêt à gâcher, sac 25 kg.", {"conditionnement": "Sac 25 kg", "teinte": "Blanc"}, "sac 25 kg", Decimal("20"), True, Decimal("68.00"), AvailabilityStatus.IN_STOCK),

    ("kenitra-carrieres-sable", "sable-granulats", "Sable lavé 0/4", "sable-lave-kenitra", "Sable lavé de carrière pour béton.", {"granulometrie": "0/4 mm"}, "m3", Decimal("15"), False, None, AvailabilityStatus.UNCONFIRMED),
    ("marrakech-finitions-plus", "finitions", "Colle à carrelage C2 haute adhérence", "colle-carrelage-c2", "Mortier-colle amélioré pour grès cérame grand format.", {"classe": "C2", "conditionnement": "Sac 25 kg"}, "sac 25 kg", Decimal("20"), False, None, AvailabilityStatus.IN_STOCK),
]


def seed() -> None:
    now = datetime.now(timezone.utc)
    with SessionLocal() as db:
        categories_by_slug: dict[str, Category] = {}
        for item in CATEGORIES_DATA:
            cat = db.scalar(select(Category).where(Category.slug == item["slug"]))
            if not cat:
                cat = Category(**item)
                db.add(cat)
                db.flush()
            else:
                cat.name_fr = item["name_fr"]
                cat.name_ar = item["name_ar"]
                cat.description_fr = item["description_fr"]
                cat.synonyms = item["synonyms"]
                cat.sort_order = item["sort_order"]
            categories_by_slug[cat.slug] = cat

        suppliers_by_slug: dict[str, Supplier] = {}
        for s_data in SUPPLIERS_DATA:
            zones = s_data["zones"]
            supplier = db.scalar(select(Supplier).where(Supplier.slug == s_data["slug"]))
            if not supplier:
                supplier = Supplier(
                    slug=s_data["slug"],
                    name=s_data["name"],
                    description=s_data["description"],
                    supplier_type=s_data["supplier_type"],
                    city=s_data["city"],
                    region=s_data["region"],
                    address=s_data["address"],
                    phone=s_data["phone"],
                    email=s_data["email"],
                    verification_status=s_data["verification_status"],
                    payment_terms=s_data["payment_terms"],
                    business_hours=s_data["business_hours"],
                )
                db.add(supplier)
                db.flush()
                for city, region, available, delay, note in zones:
                    db.add(
                        SupplierDeliveryZone(
                            supplier_id=supplier.id,
                            city=city,
                            region=region,
                            delivery_available=available,
                            estimated_delay_days=delay,
                            min_order_note=note,
                        )
                    )
            suppliers_by_slug[supplier.slug] = supplier

        for u_data in USERS_DATA:
            user = db.scalar(select(User).where(User.email == u_data["email"]))
            if not user:
                user = User(
                    email=u_data["email"],
                    password_hash=hash_password("BatiMatch2026!"),
                    full_name=u_data["full_name"],
                    phone=u_data["phone"],
                    city=u_data["city"],
                    role=u_data["role"],
                    email_verified=True,
                )
                db.add(user)
                db.flush()

            supplier_slug = u_data.get("supplier_slug")
            if supplier_slug and supplier_slug in suppliers_by_slug:
                supplier = suppliers_by_slug[supplier_slug]
                existing_member = db.scalar(
                    select(SupplierMember).where(
                        SupplierMember.supplier_id == supplier.id,
                        SupplierMember.user_id == user.id,
                    )
                )
                if not existing_member:
                    db.add(
                        SupplierMember(
                            supplier_id=supplier.id,
                            user_id=user.id,
                            member_role="owner",
                        )
                    )

        for (
            supplier_slug,
            cat_slug,
            name,
            slug,
            description,
            specs,
            unit,
            min_qty,
            price_confirmed,
            unit_price,
            availability,
        ) in PRODUCTS_DATA:
            supplier = suppliers_by_slug[supplier_slug]
            category = categories_by_slug[cat_slug]
            product = db.scalar(
                select(Product).where(
                    Product.supplier_id == supplier.id,
                    Product.slug == slug,
                )
            )
            if not product:
                db.add(
                    Product(
                        supplier_id=supplier.id,
                        category_id=category.id,
                        name=name,
                        slug=slug,
                        description=description,
                        specifications=specs,
                        unit=unit,
                        min_order_qty=min_qty,
                        price_confirmed=price_confirmed,
                        unit_price=unit_price,
                        availability_status=availability,
                        price_updated_at=now if price_confirmed else None,
                    )
                )

        db.commit()
    print("Seed completed successfully.")


if __name__ == "__main__":
    seed()
