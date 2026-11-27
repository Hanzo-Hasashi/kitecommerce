from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Permission, Role

PERMISSIONS = {
    "suppliers.read": "View suppliers and offers",
    "suppliers.write": "Create/edit suppliers and record offers",
    "suppliers.verify": "Verify, suspend or reject suppliers",
    "products.read": "View all products including unpublished",
    "products.write": "Create/edit products and variants",
    "products.approve": "Approve variants and publish products",
    "pricing.manage": "Manage pricing rules",
    "orders.read": "View orders",
    "orders.manage": "Progress orders, assign suppliers, record procurement",
    "payments.verify": "Verify or reject payments, process refunds",
    "users.read": "View customers",
    "users.manage_roles": "Assign staff roles",
    "support.manage": "Manage support tickets",
    "reports.read": "View reports and dashboard",
    "audit.read": "View audit logs",
}

ROLES = {
    "super_admin": list(PERMISSIONS),
    "administrator": [p for p in PERMISSIONS if p != "users.manage_roles"],
    "sourcing_manager": [
        "suppliers.read", "suppliers.write", "products.read", "products.write", "reports.read",
    ],
    "order_manager": ["orders.read", "orders.manage", "payments.verify", "products.read", "suppliers.read", "reports.read"],
    "customer_support": ["orders.read", "support.manage", "users.read"],
}


def seed_rbac(db: Session) -> None:
    """Idempotent. Safe to run on every deploy."""
    perms = {p.code: p for p in db.scalars(select(Permission))}
    for code, desc in PERMISSIONS.items():
        if code not in perms:
            perms[code] = Permission(code=code, description=desc)
            db.add(perms[code])
    db.flush()
    roles = {r.name: r for r in db.scalars(select(Role))}
    for name, codes in ROLES.items():
        role = roles.get(name) or Role(name=name, description=name.replace("_", " ").title())
        if role.id is None:
            db.add(role)
        role.permissions = [perms[c] for c in codes]
    db.commit()
