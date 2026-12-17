import pytest

from app.core.config import get_settings


@pytest.mark.parametrize(
    "secret",
    [
        "dev-only-change-me",
        "replace-this-with-a-long-random-string-in-production",
        "x" * 31,
    ],
)
def test_production_rejects_weak_or_placeholder_secret(monkeypatch, secret):
    monkeypatch.setenv("ENVIRONMENT", "production")
    monkeypatch.setenv("SECRET_KEY", secret)
    get_settings.cache_clear()
    try:
        with pytest.raises(RuntimeError, match="unique random value"):
            get_settings()
    finally:
        get_settings.cache_clear()


def test_production_accepts_long_unique_secret(monkeypatch):
    monkeypatch.setenv("ENVIRONMENT", "production")
    monkeypatch.setenv("SECRET_KEY", "a-unique-test-secret-with-more-than-32-characters")
    get_settings.cache_clear()
    try:
        settings = get_settings()
        assert settings.is_production
    finally:
        get_settings.cache_clear()
