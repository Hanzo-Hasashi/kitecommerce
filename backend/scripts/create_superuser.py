"""Create the first super administrator: python -m scripts.create_superuser EMAIL (password read from SUPERUSER_PASSWORD)."""
import os
import sys

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.db import get_engine
from app.core.security import hash_password
from app.models import Role, User
from app.services.rbac import seed_rbac


def main() -> None:
    email, password = sys.argv[1].lower(), os.environ.get("SUPERUSER_PASSWORD", "")
    if len(password) < 12:
        sys.exit("Set SUPERUSER_PASSWORD (12+ characters) in the environment")
    with Session(get_engine()) as db:
        seed_rbac(db)
        role = db.scalar(select(Role).where(Role.name == "super_admin"))
        if db.scalar(select(User).where(User.email == email)):
            sys.exit("User already exists")
        db.add(User(email=email, password_hash=hash_password(password), full_name="Super Administrator",
                    role_id=role.id, email_verified=True))
        db.commit()
    print(f"Created super administrator {email}")


if __name__ == "__main__":
    main()
