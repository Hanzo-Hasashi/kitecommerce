import time
from collections import defaultdict, deque
from datetime import UTC, datetime, timedelta

import bcrypt
import jwt

from app.core.config import get_settings


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode()[:72], bcrypt.gensalt()).decode()


def verify_password(password: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(password.encode()[:72], hashed.encode())
    except ValueError:
        return False


def create_access_token(user_id: int) -> str:
    s = get_settings()
    now = datetime.now(UTC)
    payload = {"sub": str(user_id), "iat": now, "exp": now + timedelta(minutes=s.access_token_minutes)}
    return jwt.encode(payload, s.jwt_secret, algorithm=s.jwt_algorithm)


def decode_access_token(token: str) -> int | None:
    s = get_settings()
    try:
        data = jwt.decode(token, s.jwt_secret, algorithms=[s.jwt_algorithm])
        return int(data["sub"])
    except (jwt.PyJWTError, KeyError, ValueError):
        return None


class RateLimiter:
    """In-process sliding-window limiter. Use a shared store (Redis) when running several workers."""

    def __init__(self) -> None:
        self._hits: dict[str, deque[float]] = defaultdict(deque)

    def allow(self, key: str, limit: int, window: int) -> bool:
        now = time.monotonic()
        q = self._hits[key]
        while q and now - q[0] > window:
            q.popleft()
        if len(q) >= limit:
            return False
        q.append(now)
        return True

    def reset(self) -> None:
        self._hits.clear()


login_limiter = RateLimiter()


def create_purpose_token(user_id: int, purpose: str, minutes: int, binder: str = "") -> str:
    s = get_settings()
    now = datetime.now(UTC)
    return jwt.encode({"sub": str(user_id), "purpose": purpose, "b": binder, "iat": now,
                       "exp": now + timedelta(minutes=minutes)}, s.jwt_secret, algorithm=s.jwt_algorithm)


def decode_purpose_token(token: str, purpose: str) -> tuple[int, str] | None:
    s = get_settings()
    try:
        d = jwt.decode(token, s.jwt_secret, algorithms=[s.jwt_algorithm])
        if d.get("purpose") != purpose:
            return None
        return int(d["sub"]), d.get("b", "")
    except (jwt.PyJWTError, KeyError, ValueError):
        return None
