import secrets

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import current_user, optional_user, require_permission
from app.core.db import get_db
from app.models import Order, SupportMessage, SupportTicket, User
from app.services.audit import audit
from app.services.notifications import notify

router = APIRouter(tags=["support"])
admin = APIRouter(prefix="/admin/support", tags=["admin-support"])
STATUSES = ("open", "pending", "resolved", "closed")


class TicketIn(BaseModel):
    email: EmailStr
    subject: str = Field(min_length=3, max_length=200)
    message: str = Field(min_length=5, max_length=4000)
    order_reference: str | None = None


class MessageIn(BaseModel):
    body: str = Field(min_length=1, max_length=4000)


def _ticket(db: Session, t: SupportTicket, with_messages=False) -> dict:
    d = {"reference": t.reference, "id": t.id, "subject": t.subject, "status": t.status, "email": t.email,
         "created_at": t.created_at.isoformat()}
    if with_messages:
        d["messages"] = [{"body": m.body, "is_staff": m.is_staff, "at": m.created_at.isoformat()} for m in
                         db.scalars(select(SupportMessage).where(SupportMessage.ticket_id == t.id).order_by(SupportMessage.id))]
    return d


@router.post("/support/tickets", status_code=201)
def open_ticket(body: TicketIn, user: User | None = Depends(optional_user), db: Session = Depends(get_db)):
    order = db.scalar(select(Order).where(Order.reference == body.order_reference.upper())) if body.order_reference else None
    if body.order_reference and not (order and ((user and order.user_id == user.id) or order.customer_email == body.email.lower())):
        raise HTTPException(404, "Order not found")
    t = SupportTicket(reference="TK-" + secrets.token_hex(3).upper(), user_id=user.id if user else None,
                      order_id=order.id if order else None, email=body.email.lower(), subject=body.subject)
    db.add(t)
    db.flush()
    db.add(SupportMessage(ticket_id=t.id, author_id=user.id if user else None, body=body.message))
    db.commit()
    return {"reference": t.reference, "status": t.status}


@router.get("/me/tickets")
def my_tickets(user: User = Depends(current_user), db: Session = Depends(get_db)):
    return [_ticket(db, t, True) for t in db.scalars(select(SupportTicket).where(SupportTicket.user_id == user.id).order_by(SupportTicket.id.desc()))]


@admin.get("/tickets")
def tickets(status: str | None = None, user: User = Depends(require_permission("support.manage")), db: Session = Depends(get_db)):
    stmt = select(SupportTicket)
    if status:
        stmt = stmt.where(SupportTicket.status == status)
    return [_ticket(db, t) for t in db.scalars(stmt.order_by(SupportTicket.id.desc()).limit(100))]


@admin.get("/tickets/{ticket_id}")
def ticket(ticket_id: int, user: User = Depends(require_permission("support.manage")), db: Session = Depends(get_db)):
    t = db.get(SupportTicket, ticket_id)
    if not t:
        raise HTTPException(404, "Ticket not found")
    return _ticket(db, t, True)


@admin.post("/tickets/{ticket_id}/reply")
def reply(ticket_id: int, body: MessageIn, user: User = Depends(require_permission("support.manage")), db: Session = Depends(get_db)):
    t = db.get(SupportTicket, ticket_id)
    if not t:
        raise HTTPException(404, "Ticket not found")
    db.add(SupportMessage(ticket_id=t.id, author_id=user.id, is_staff=True, body=body.body))
    t.status = "pending"
    notify(db, to=t.email, user_id=t.user_id, template="support_reply", reference=t.reference, body=body.body)
    audit(db, user.id, "support.reply", "ticket", t.id)
    db.commit()
    return _ticket(db, t, True)


@admin.post("/tickets/{ticket_id}/status")
def set_ticket_status(ticket_id: int, status: str, user: User = Depends(require_permission("support.manage")), db: Session = Depends(get_db)):
    t = db.get(SupportTicket, ticket_id)
    if not t or status not in STATUSES:
        raise HTTPException(404, "Ticket not found or invalid status")
    t.status = status
    db.commit()
    return _ticket(db, t)
