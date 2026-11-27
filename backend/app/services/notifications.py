"""Central notification layer. Email via SMTP when configured; every attempt is recorded.
SMS/WhatsApp can be added by registering another sender in SENDERS."""
import smtplib
from email.message import EmailMessage

from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models import Notification

TEMPLATES = {
    "order_confirmation": ("Your KiteCommerce order {reference}",
                           "Hi {name},\n\nWe received your order {reference} for {total} ZMW.\nPay using {payment_method}, then submit your payment reference on the order page. We confirm the order only after verifying payment.\n\nKiteCommerce"),
    "payment_verified": ("Payment verified for {reference}", "Hi {name},\n\nYour payment for order {reference} has been verified."),
    "payment_rejected": ("Payment could not be verified for {reference}", "Hi {name},\n\nWe could not verify the payment for order {reference}. Please contact support with your payment details."),
    "order_status": ("Update on order {reference}", "Hi {name},\n\nYour order {reference} is now: {status_label}.\n{status_help}"),
    "email_verification": ("Verify your KiteCommerce email", "Hi {name},\n\nVerify your email: {link}"),
    "password_reset": ("Reset your KiteCommerce password", "Hi {name},\n\nReset your password (valid 30 minutes): {link}\nIf you did not ask for this, ignore this email."),
    "support_reply": ("Reply to your support request {reference}", "Hi,\n\nOur team replied to {reference}:\n\n{body}"),
}


def _send_email(to: str, subject: str, body: str) -> None:
    s = get_settings()
    if not s.smtp_host:
        raise RuntimeError("SMTP not configured")
    msg = EmailMessage()
    msg["From"], msg["To"], msg["Subject"] = s.smtp_from, to, subject
    msg.set_content(body)
    with smtplib.SMTP(s.smtp_host, s.smtp_port, timeout=10) as smtp:
        smtp.starttls()
        if s.smtp_user:
            smtp.login(s.smtp_user, s.smtp_password or "")
        smtp.send_message(msg)


SENDERS = {"email": _send_email}


def notify(db: Session, *, to: str, template: str, user_id: int | None = None, channel: str = "email", **ctx) -> Notification:
    """Never raises: a failed notification must not fail the business action. Failures are recorded."""
    subject_t, body_t = TEMPLATES[template]
    n = Notification(user_id=user_id, recipient=to, channel=channel, template=template, payload={k: str(v) for k, v in ctx.items() if k != "link"})
    try:
        n.attempts = 1
        SENDERS[channel](to, subject_t.format(**ctx), body_t.format(**ctx))
        n.status = "sent"
    except Exception as e:  # noqa: BLE001
        n.status, n.error = ("queued" if "not configured" in str(e) else "failed"), str(e)[:300]
    db.add(n)
    return n
