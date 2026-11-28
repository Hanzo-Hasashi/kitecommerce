from dataclasses import dataclass

from google.auth.exceptions import TransportError
from google.auth.transport.requests import Request
from google.oauth2.id_token import verify_oauth2_token


class InvalidGoogleCredential(Exception):
    pass


class GoogleIdentityUnavailable(Exception):
    pass


@dataclass(frozen=True)
class GoogleIdentity:
    sub: str
    email: str
    name: str


def verify_google_credential(credential: str, client_id: str) -> GoogleIdentity:
    try:
        claims = verify_oauth2_token(credential, Request(), audience=client_id)
    except TransportError as exc:
        raise GoogleIdentityUnavailable from exc
    except ValueError as exc:
        raise InvalidGoogleCredential from exc

    email = claims.get("email")
    subject = claims.get("sub")
    if (
        claims.get("iss") not in {"accounts.google.com", "https://accounts.google.com"}
        or claims.get("email_verified") is not True
        or not isinstance(email, str)
        or not email
        or len(email) > 255
        or not isinstance(subject, str)
        or not subject
        or len(subject) > 255
    ):
        raise InvalidGoogleCredential

    name = claims.get("name")
    if not isinstance(name, str) or not name.strip():
        name = email.partition("@")[0]
    return GoogleIdentity(sub=subject, email=email.lower(), name=name.strip()[:160])
