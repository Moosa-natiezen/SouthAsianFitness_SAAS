"""Shared pytest fixtures.

The AI response cache and cost metrics are process-wide singletons. Without
a per-test reset, cache state leaks across test modules (a test that
generates a plan makes later identical requests skip the mocked LLM). The
autouse fixture below guarantees every test starts with cold, isolated
cache/metric state.

NOTE: pytest imports conftest before any test module, so the standard test
env defaults must be set HERE (before the app imports below) — same pattern
as every test module uses.
"""

from __future__ import annotations

import os
import sys

os.environ.setdefault("DATABASE_URL", "sqlite://")
os.environ.setdefault("SECRET_KEY", "test-secret-key-1234567890abcdefg")
os.environ.setdefault("CSRF_SECRET_KEY", "test-csrf-secret-key-1234567890abcdef")
os.environ.setdefault("ENVIRONMENT", "testing")

import app.core.config as config_module
import pytest
from app.core.ai_cache import reset_ai_cache
from app.core.ai_metrics import ai_metrics
from app.core.rate_limit import generation_ip_limiter, login_rate_limiter


@pytest.fixture(autouse=True)
def _sync_settings_identity() -> None:
    """Keep every app module pointed at the one canonical Settings instance.

    A few test modules (test_ai_context, test_ai_streaming, test_billing) call
    importlib.reload(app.core.config) at import time to apply their env vars.
    That rebinds app.core.config.settings to a NEW object, while modules
    imported earlier (routes, services, app.main) still hold the previous one.
    Mutating settings in a later test then has no effect on the handlers,
    which is why e.g. the production-cookie test saw SameSite=Lax.
    """
    canonical = config_module.settings
    for module in list(sys.modules.values()):
        # Test modules bind `from app.core.config import settings` at import
        # time too, so they need the same re-pointing as the app modules.
        # Checked structurally (not isinstance): importlib.reload redefines the
        # Settings class, so instances of the reloaded class fail isinstance
        # against the class this file imported.
        bound = getattr(module, "settings", None)
        if bound is None or bound is canonical:
            continue
        if type(bound).__name__ == "Settings":
            module.settings = canonical  # type: ignore[attr-defined]


@pytest.fixture(autouse=True)
def _reset_ai_caches() -> None:
    """Reset AI cache + cost metrics before every test."""
    reset_ai_cache()
    ai_metrics.reset()


@pytest.fixture(autouse=True)
def _reset_rate_limiters() -> None:
    """Reset the process-wide rate limiters before every test.

    Both limiters are module-level singletons keyed by client IP, and the test
    client always reuses the same IP. Without a reset, attempts accumulate
    across the 5-minute login window and later tests fail with 429 for reasons
    unrelated to the code under test.
    """
    login_rate_limiter.clear()
    generation_ip_limiter.clear()


@pytest.fixture(autouse=True)
def _restore_environment() -> None:
    """Restore settings.environment after tests that set it to production."""
    original = config_module.settings.environment
    yield
    config_module.settings.environment = original
