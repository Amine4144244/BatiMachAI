"""Idempotent production bootstrap: base material categories and initial admin account."""

import os
import sys

from sqlalchemy import select

from app.core.database import SessionLocal
from app.core.security import hash_password
from app.models import Category, User, UserRole
from scripts.seed import CATEGORIES_DATA


def bootstrap_production() -> None:
    admin_email = os.environ.get("ADMIN_EMAIL", "").strip().lower()
    admin_password = os.environ.get("ADMIN_PASSWORD", "")
    admin_name = os.environ.get("ADMIN_FULL_NAME", "Admin BatiMatch").strip()

    if not admin_email or len(admin_password) < 12:
        print(
            "ERROR: ADMIN_EMAIL and a strong ADMIN_PASSWORD (min 12 chars) are required.",
            file=sys.stderr,
        )
        raise SystemExit(1)

    with SessionLocal() as db:
        for cat in CATEGORIES_DATA:
            existing = db.scalar(select(Category).where(Category.slug == cat["slug"]))
            if not existing:
                db.add(Category(**cat))

        admin = db.scalar(select(User).where(User.email == admin_email))
        if not admin:
            db.add(
                User(
                    email=admin_email,
                    password_hash=hash_password(admin_password),
                    full_name=admin_name,
                    role=UserRole.ADMIN,
                    is_active=True,
                    email_verified=True,
                )
            )
            print(f"Created initial admin account: {admin_email}")
        else:
            print(f"Admin account already exists: {admin_email}")

        db.commit()
    print("Production bootstrap completed successfully.")


if __name__ == "__main__":
    bootstrap_production()
