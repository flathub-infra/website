import importlib
from types import SimpleNamespace

republish_app = importlib.import_module("app.worker.republish_app")


def test_publish_token_is_scoped_to_build_channel(monkeypatch):
    tokens = []
    monkeypatch.setattr(
        republish_app.utils,
        "create_flat_manager_token",
        lambda use, scopes, **kwargs: tokens.append((scopes, kwargs)) or "token",
    )
    monkeypatch.setattr(
        republish_app.http_client,
        "post",
        lambda *args, **kwargs: SimpleNamespace(raise_for_status=lambda: None),
    )

    republish_app.review_check(7, "Passed", None, 42, "beta")

    assert tokens[-1] == (["publish"], {"repos": ["beta"]})
