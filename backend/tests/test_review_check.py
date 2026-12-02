import importlib

import httpx
import pytest

republish_app = importlib.import_module("app.worker.republish_app")


def _post(status, json=None):
    request = httpx.Request("POST", "http://flat-manager")

    def post(url, **kwargs):
        if url.endswith("/publish"):
            return httpx.Response(status, json=json, request=request)
        return httpx.Response(204, request=request)

    return post


def test_publish_token_is_scoped_to_build_channel(monkeypatch):
    tokens = []
    monkeypatch.setattr(
        republish_app.utils,
        "create_flat_manager_token",
        lambda use, scopes, **kwargs: tokens.append((scopes, kwargs)) or "token",
    )
    monkeypatch.setattr(republish_app.http_client, "post", _post(200))

    republish_app.review_check(7, "Passed", None, 42, "beta")

    assert tokens[-1] == (["publish"], {"repos": ["beta"]})


@pytest.mark.parametrize(
    ("state", "succeeds"),
    [("publishing", True), ("published", True), ("failed", False)],
)
def test_publish_conflict_only_succeeds_once_published(monkeypatch, state, succeeds):
    monkeypatch.setattr(
        republish_app.utils, "create_flat_manager_token", lambda *a, **k: "token"
    )
    monkeypatch.setattr(
        republish_app.http_client,
        "post",
        _post(400, {"error-type": "wrong-published-state", "current-state": state}),
    )

    if succeeds:
        republish_app.review_check(7, "Passed", None, 42)
    else:
        with pytest.raises(httpx.HTTPStatusError):
            republish_app.review_check(7, "Passed", None, 42)
