"""Dec 21: a racing buyer must not be told "no stock" while another order holds the lots.

SKIP LOCKED is a no-op on SQLite, so the race itself is proven on Postgres by
scripts/pg_money_proof.py. These tests pin the retry rule that fixes it.
"""
import pytest

from app.errors import ApiError
from app.orders import service
from tests.test_orders import BUYER, order, stock  # noqa: F401  (client/hdr fixtures come with them)


def test_place_retries_when_a_racer_hides_the_stock(monkeypatch):
    stock()
    real, calls = service._try_place, []

    def flaky(*a, **kw):
        calls.append(1)
        if len(calls) <= 2:  # two attempts see every lot locked away by a concurrent order
            raise ApiError(409, "insufficient_supply", "not enough fresh stock", {"availableKg": 0.0})
        return real(*a, **kw)

    monkeypatch.setattr(service, "_try_place", flaky)
    r = order(kg=10, key="race-retry")
    assert r.status_code == 201, r.text
    assert len(calls) == 3


def test_really_empty_stock_still_answers_409(monkeypatch):
    real, calls = service._try_place, []

    def counted(*a, **kw):
        calls.append(1)
        return real(*a, **kw)

    monkeypatch.setattr(service, "_try_place", counted)
    r = order(kg=10, key="race-empty")  # no stock listed at all
    assert r.status_code == 409, r.text
    assert r.json()["error"]["code"] == "insufficient_supply"
    assert len(calls) == 5  # it looked again, then told the truth


def test_other_conflicts_are_not_retried(monkeypatch):
    stock()
    calls = []

    def price_moved(*a, **kw):
        calls.append(1)
        raise ApiError(409, "price_changed", "price moved", {"price": 41.0})

    monkeypatch.setattr(service, "_try_place", price_moved)
    r = order(kg=10, key="race-price")
    assert r.status_code == 409 and r.json()["error"]["code"] == "price_changed"
    assert len(calls) == 1