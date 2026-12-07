"""Unit tests for the in-memory rate limiter.

The limiter guards both login attempts and LLM generation, so its window,
peek/allow split and reset semantics are worth pinning down: getting them wrong
either locks out real users or lets abuse through.
"""

from __future__ import annotations

import pytest
from app.core.rate_limit import InMemoryRateLimiter


def test_allows_requests_up_to_the_limit() -> None:
    limiter = InMemoryRateLimiter(window_seconds=60, max_requests=3)

    assert [limiter.allow("1.2.3.4") for _ in range(3)] == [True, True, True]


def test_blocks_requests_past_the_limit() -> None:
    limiter = InMemoryRateLimiter(window_seconds=60, max_requests=2)

    assert limiter.allow("1.2.3.4") is True
    assert limiter.allow("1.2.3.4") is True
    assert limiter.allow("1.2.3.4") is False


def test_limits_are_tracked_per_key() -> None:
    limiter = InMemoryRateLimiter(window_seconds=60, max_requests=1)

    assert limiter.allow("client-a") is True
    assert limiter.allow("client-a") is False
    # A different client must not be affected by the first one's usage.
    assert limiter.allow("client-b") is True


def test_peek_does_not_consume_quota() -> None:
    limiter = InMemoryRateLimiter(window_seconds=60, max_requests=1)

    assert limiter.peek("1.2.3.4") is True
    assert limiter.peek("1.2.3.4") is True
    # peek() reports availability without recording, so the real allowance is
    # still intact - this is what generation routes rely on.
    assert limiter.allow("1.2.3.4") is True
    assert limiter.peek("1.2.3.4") is False


def test_window_expiry_releases_quota(monkeypatch: pytest.MonkeyPatch) -> None:
    limiter = InMemoryRateLimiter(window_seconds=10, max_requests=1)
    clock = {"now": 1000.0}
    monkeypatch.setattr("app.core.rate_limit.time.monotonic", lambda: clock["now"])

    assert limiter.allow("1.2.3.4") is True
    assert limiter.allow("1.2.3.4") is False

    clock["now"] += 11

    assert limiter.allow("1.2.3.4") is True


def test_clear_resets_one_key_or_everything() -> None:
    limiter = InMemoryRateLimiter(window_seconds=60, max_requests=1)

    assert limiter.allow("client-a") is True
    assert limiter.allow("client-b") is True

    limiter.clear("client-a")
    assert limiter.allow("client-a") is True
    assert limiter.allow("client-b") is False

    limiter.clear()
    assert limiter.allow("client-b") is True
