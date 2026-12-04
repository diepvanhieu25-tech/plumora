"""Shared helper for completing a Playbook in behavioral tests with server-verified Quick Check."""

from __future__ import annotations

import uuid
from typing import Any, Protocol


class _SyncHttpClient(Protocol):
    def get(self, url: str, *, headers: dict[str, str] | None = None) -> Any: ...

    def post(
        self,
        url: str,
        *,
        json: dict[str, Any] | None = None,
        headers: dict[str, str] | None = None,
    ) -> Any: ...


def complete_playbook_passing(
    client: _SyncHttpClient,
    domain_slug: str,
    concept_slug: str,
    *,
    headers: dict[str, str] | None = None,
    submission_id: str | None = None,
) -> dict[str, Any]:
    """Verify Learner API hides correct_key, then submit DB ground-truth quick_check_answers."""
    from app.db.models import DomainConceptMapModel, SessionLocal

    detail = client.get(
        f"/api/v2/domains/{domain_slug}/concepts/{concept_slug}",
        headers=headers,
    )
    assert detail.status_code == 200, detail.text
    client_dsl = detail.json().get("node", {}).get("diagram_dsl_json") or {}
    for mc in client_dsl.get("micro_checks") or []:
        if isinstance(mc, dict):
            assert "correct_key" not in mc, "Learner Playbook API must NOT leak correct_key!"

    with SessionLocal() as db:
        row = db.get(DomainConceptMapModel, (domain_slug, concept_slug))
        dsl = (row.diagram_dsl_json if row is not None else None) or {}
    checks = dsl.get("micro_checks") or []
    answers = [
        {"question_id": str(mc["id"]), "selected_option": str(mc["correct_key"])}
        for mc in checks
        if isinstance(mc, dict) and mc.get("id") and mc.get("correct_key")
    ]
    res = client.post(
        f"/api/v2/domains/{domain_slug}/concepts/{concept_slug}/playbook/complete",
        json={
            "submission_id": submission_id or str(uuid.uuid4()),
            "quick_check_answers": answers,
        },
        headers=headers,
    )
    assert res.status_code == 200, res.text
    data: dict[str, Any] = res.json()
    return data
