"""Adaptive Placement session start & DAG-navigated answer submission."""

from __future__ import annotations

import logging
import uuid
from datetime import UTC, datetime
from typing import Any

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.db.models import (
    AssessmentSessionModel,
    AttemptRecordModel,
    LearnerDiscoveryProfileModel,
    UserModel,
)
from app.db.uow import SqlAlchemyUnitOfWork
from app.modules.assessment.depth_state_machine import (
    depth_label_for_norm,
)
from app.modules.assessment.placement_engine import (
    MAX_PLACEMENT_QUESTIONS,
    PlacementDagNavigator,
)
from app.modules.assessment.schemas_v2 import (
    PlacementAnswerRequest,
    PlacementAnswerResponse,
    PlacementInitializedNode,
    PlacementQuestionItem,
    PlacementSkipResponse,
    PlacementStartResponse,
)
from app.modules.assessment.services.competency_helpers import (
    _bump_user_state_version_if_accessible,
    _get_or_create_competency,
    _invalidate_user_competency_cache,
)
from app.shared.contracts.adapters import get_content_catalog_port
from app.shared.contracts.dtos import DomainTopologyDTO
from app.shared.contracts.ports import ContentCatalogPort

logger = logging.getLogger(__name__)

SE_CORE_SPINE_SLUGS: frozenset[str] = frozenset(
    {"net-internet", "os-basics", "web-http", "db-relational", "docker-containers", "api-rest"}
)


def _resolve_placement_topology(
    catalog: ContentCatalogPort,
    domain_slug: str,
) -> DomainTopologyDTO | None:
    """Resolve placement topology; restrict se_adaptive strictly to the 6 Core Spine concepts."""
    topo = catalog.get_domain_topology(domain_slug)
    if topo is None or domain_slug != "se_adaptive":
        return topo
    core_nodes = [
        n.model_copy(
            update={"prerequisites": tuple(p for p in n.prerequisites if p in SE_CORE_SPINE_SLUGS)}
        )
        for n in topo.nodes
        if n.concept_slug in SE_CORE_SPINE_SLUGS
    ]
    core_questions = [q for q in topo.questions if q.concept_slug in SE_CORE_SPINE_SLUGS]
    return topo.model_copy(update={"nodes": tuple(core_nodes), "questions": tuple(core_questions)})


def start_placement_session(
    db: Session,
    user: UserModel,
    domain_slug: str,
    catalog_port: ContentCatalogPort | None = None,
) -> PlacementStartResponse:
    """Start an Adaptive Placement session (<= 6 DAG-stepping questions, cap 0.75, deduped from Step 1)."""
    catalog = catalog_port or get_content_catalog_port(db)
    topo = _resolve_placement_topology(catalog, domain_slug)
    if topo is None or not topo.nodes:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"error_code": "DOMAIN_NOT_FOUND", "message": f"Domain '{domain_slug}' not found."},
        )

    # Resume an existing active placement session (e.g. after F5 reload) before locking on progress
    from app.modules.assessment.services.placement_helpers import try_resume_active_placement

    resumed = try_resume_active_placement(db, user.id, domain_slug, topo)
    if resumed is not None:
        return resumed

    # Lock repeat placement when already completed or learner already started >= 1 node in this domain
    done_session = db.scalars(
        select(AssessmentSessionModel.id)
        .where(
            AssessmentSessionModel.user_id == user.id,
            AssessmentSessionModel.domain_slug == domain_slug,
            AssessmentSessionModel.session_mode == "placement",
            AssessmentSessionModel.status == "completed",
        )
        .limit(1)
    ).first()
    from app.modules.assessment.services.placement_helpers import has_domain_placement_progress

    has_progress = has_domain_placement_progress(
        db, user.id, domain_slug, {n.concept_slug for n in topo.nodes}, SE_CORE_SPINE_SLUGS
    )
    if done_session is not None or has_progress:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "error_code": "PLACEMENT_ALREADY_COMPLETED",
                "message": (
                    "Bạn đã hoàn thành định vị đầu vào hoặc đã bắt đầu học chuyên ngành này. "
                    "Hãy tiếp tục trực tiếp trên Lộ trình thích ứng."
                ),
            },
        )

    # Exclude questions already answered in Step 1 Onboarding Discovery when alternatives exist (D-51)
    discovery = db.get(LearnerDiscoveryProfileModel, user.id)
    step1_qids = set(discovery.answered_question_ids_json or []) if discovery is not None else set()

    nav = PlacementDagNavigator(topo.nodes)
    root_slugs = nav.initial_roots()
    first_slug = root_slugs[0]
    first_node = next(n for n in topo.nodes if n.concept_slug == first_slug)

    q_candidates = [
        q
        for q in topo.questions
        if q.is_active and q.concept_slug == first_slug and q.is_placement_eligible
    ]
    if not q_candidates:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"error_code": "NO_PLACEMENT_QUESTIONS", "message": "No placement questions seeded."},
        )
    fresh_candidates = [q for q in q_candidates if str(q.id) not in step1_qids]
    pool = fresh_candidates or q_candidates
    q = max(
        pool,
        key=lambda x: (1 if x.question_role == "diagnostic" else 0, x.depth_tier, -x.display_order),
    )

    session = AssessmentSessionModel(
        user_id=user.id,
        domain_slug=domain_slug,
        concept_slug=None,
        session_mode="placement",
        status="active",
        current_depth_tier=1,
        steps_completed=0,
        state_json={
            "queue": root_slugs[1:],
            "visited": [first_slug],
            "passed_slugs": [],
            "failed_slugs": [],
            "initialized": [],
            "current_question_id": str(q.id),
        },
    )
    db.add(session)
    db.commit()
    db.refresh(session)

    return PlacementStartResponse(
        session_id=session.id,
        domain_slug=domain_slug,
        max_questions=MAX_PLACEMENT_QUESTIONS,
        current_question=PlacementQuestionItem(
            question_id=q.id,
            concept_slug=first_slug,
            concept_title=first_node.title,
            tier=first_node.tier,
            prompt=q.prompt,
            options=q.options_json or {},
        ),
    )


def submit_placement_answer(
    db: Session,
    user: UserModel,
    domain_slug: str,
    session_id: uuid.UUID,
    payload: PlacementAnswerRequest,
    catalog_port: ContentCatalogPort | None = None,
) -> PlacementAnswerResponse:
    """Evaluate one Adaptive Placement answer with Strict Branch Ceiling & Transitive Promotion."""
    catalog = catalog_port or get_content_catalog_port(db)
    topo = _resolve_placement_topology(catalog, domain_slug)
    if topo is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"error_code": "DOMAIN_NOT_FOUND", "message": f"Domain '{domain_slug}' not found."},
        )
    q_map = {q.id: q for q in topo.questions}
    node_map = {n.concept_slug: n for n in topo.nodes}
    nav = PlacementDagNavigator(topo.nodes)

    uow = SqlAlchemyUnitOfWork(db)
    try:
        with uow.atomic_user_mutation(user.id):
            existing = db.scalars(
                select(AttemptRecordModel).where(
                    AttemptRecordModel.user_id == user.id,
                    AttemptRecordModel.submission_id == payload.submission_id,
                )
            ).first()
            if existing is not None:
                if (
                    existing.session_id != session_id
                    or existing.question_or_challenge_id != payload.question_id
                ):
                    raise HTTPException(
                        status_code=status.HTTP_409_CONFLICT,
                        detail={"error_code": "SUBMISSION_ID_CONFLICT", "message": "submission_id already used."},
                    )
                cached = dict(existing.response_json)
                cached["idempotent_replay"] = True
                return PlacementAnswerResponse(**cached)

            session = db.get(AssessmentSessionModel, session_id)
            if session is None or session.user_id != user.id or session.domain_slug != domain_slug:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail={"error_code": "SESSION_NOT_FOUND", "message": "Placement session not found."},
                )
            if session.session_mode != "placement":
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail={"error_code": "SESSION_MODE_MISMATCH", "message": "Session is not a placement session."},
                )
            if session.status != "active":
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail={
                        "error_code": "SESSION_CLOSED",
                        "message": f"Placement session is already '{session.status}'.",
                    },
                )

            q = q_map.get(payload.question_id)
            if q is None:
                other_slug = catalog.find_question_concept_slug(payload.question_id)
                if other_slug is not None and other_slug not in node_map:
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail={
                            "error_code": "QUESTION_DOMAIN_MISMATCH",
                            "message": f"Question does not belong to domain '{domain_slug}'.",
                        },
                    )
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail={"error_code": "QUESTION_NOT_FOUND", "message": "Question not found."},
                )
            if q.concept_slug not in node_map:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail={
                        "error_code": "QUESTION_DOMAIN_MISMATCH",
                        "message": f"Question does not belong to domain '{domain_slug}'.",
                    },
                )
            state = dict(session.state_json or {})
            expected_q_id = state.get("current_question_id")
            if not expected_q_id or str(payload.question_id) != str(expected_q_id):
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail={
                        "error_code": "QUESTION_STEP_MISMATCH",
                        "message": "Submitted question_id does not match the current placement question.",
                    },
                )

            selected_norm = payload.selected_option.strip().upper()
            is_unsure = selected_norm == "UNSURE"
            passed = (
                False
                if is_unsure
                else selected_norm == (q.correct_option_key or "").strip().upper()
            )
            queue: list[str] = list(state.get("queue", []))
            visited: list[str] = list(state.get("visited", []))
            passed_slugs: set[str] = set(state.get("passed_slugs", []))
            failed_slugs: set[str] = set(state.get("failed_slugs", []))
            initialized: list[dict[str, Any]] = list(state.get("initialized", []))

            inits, queue = nav.evaluate_step(
                concept_slug=q.concept_slug,
                passed=passed,
                queue=queue,
                visited=visited,
                passed_slugs=passed_slugs,
                failed_slugs=failed_slugs,
            )

            now = datetime.now(UTC)
            for node_init in inits:
                comp = _get_or_create_competency(db, user.id, node_init.concept_slug)
                is_direct = node_init.concept_slug == q.concept_slug
                # Cautious initialization (v10.7): direct & transitive placement cap at 0.50 (Applied),
                # while setting placement_cleared=True to unlock DAG descendants without inflating 75% mastery.
                effective_init_depth = min(0.50, node_init.depth_level_norm)
                init_uncertainty = 0.25 if (passed and is_direct) else (0.55 if passed else 0.90)
                if node_init.placement_cleared:
                    comp.placement_cleared = True
                if effective_init_depth > comp.depth_level_norm:
                    comp.depth_level_norm = effective_init_depth
                    comp.peak_depth_level_norm = max(
                        comp.peak_depth_level_norm, effective_init_depth
                    )
                    comp.effective_mastery = round(effective_init_depth, 4)
                    comp.uncertainty = init_uncertainty
                    comp.depth_label = depth_label_for_norm(effective_init_depth)
                    comp.confidence = max(comp.confidence, node_init.confidence)
                    comp.stability_s = node_init.stability_s
                    comp.last_practiced_at = now
                elif not passed and comp.confidence == 0.0:
                    comp.confidence = node_init.confidence
                    comp.uncertainty = 1.0 if is_unsure else 0.85
                comp.updated_at = now
                node_meta = node_map.get(node_init.concept_slug)
                initialized.append(
                    {
                        "concept_slug": node_init.concept_slug,
                        "concept_title": node_meta.title if node_meta is not None else node_init.concept_slug,
                        "depth_level_norm": effective_init_depth,
                        "confidence": node_init.confidence,
                        "stability_s": node_init.stability_s,
                        "uncertainty": init_uncertainty,
                        "placement_cleared": bool(comp.placement_cleared),
                    }
                )

            session.steps_completed += 1
            next_q_item: PlacementQuestionItem | None = None
            placement_status = "completed"

            if session.steps_completed < MAX_PLACEMENT_QUESTIONS and queue:
                while queue:
                    nxt_slug = queue.pop(0)
                    if nxt_slug in visited:
                        continue
                    visited.append(nxt_slug)
                    nxt_cands = [
                        cand_q
                        for cand_q in topo.questions
                        if cand_q.is_active
                        and cand_q.concept_slug == nxt_slug
                        and cand_q.is_placement_eligible
                    ]
                    nxt_q = (
                        max(
                            nxt_cands,
                            key=lambda x: (
                                1 if x.question_role == "diagnostic" else 0,
                                x.depth_tier,
                                -x.display_order,
                            ),
                        )
                        if nxt_cands
                        else None
                    )
                    if nxt_q is not None:
                        next_q_item = PlacementQuestionItem(
                            question_id=nxt_q.id,
                            concept_slug=nxt_slug,
                            concept_title=node_map[nxt_slug].title,
                            tier=node_map[nxt_slug].tier,
                            prompt=nxt_q.prompt,
                            options=nxt_q.options_json or {},
                        )
                        placement_status = "in_progress"
                        break

            session.status = "completed" if placement_status == "completed" else "active"
            session.state_json = {
                "queue": queue,
                "visited": visited,
                "passed_slugs": sorted(passed_slugs),
                "failed_slugs": sorted(failed_slugs),
                "initialized": initialized,
                "current_question_id": str(next_q_item.question_id) if next_q_item else None,
            }
            session.updated_at = now
            _bump_user_state_version_if_accessible(db, user.id)
            db.flush()

            # D-44: Diagnostic Placement ONLY initializes belief state s0 — NEVER emits RL reward into buffer!
            from app.modules.assessment.services.telemetry_helpers import (
                compute_se_competency_radar,
            )
            from app.shared.contracts.adapters import SqlCompetencyReaderAdapter

            snap_radar = SqlCompetencyReaderAdapter(db).get_user_competency_snapshot(user.id).by_slug()
            radar = compute_se_competency_radar(topo, snap_radar)

            resp_obj = PlacementAnswerResponse(
                idempotent_replay=False,
                step_passed=passed,
                is_unsure=is_unsure,
                placement_status=placement_status,
                next_question=next_q_item,
                initialized_nodes=[PlacementInitializedNode(**item) for item in initialized],
                se_competency_radar=radar,
            )
            db.add(
                AttemptRecordModel(
                    user_id=user.id,
                    submission_id=payload.submission_id,
                    session_id=session.id,
                    concept_slug=q.concept_slug,
                    attempt_type="placement",
                    question_or_challenge_id=q.id,
                    step_score=1.0 if passed else 0.0,
                    passed=passed,
                    grader_source="deterministic_mcq",
                    response_json=resp_obj.model_dump(mode="json"),
                )
            )
        _invalidate_user_competency_cache(user.id)
        return resp_obj
    except IntegrityError as exc:
        replayed = db.scalars(
            select(AttemptRecordModel).where(
                AttemptRecordModel.user_id == user.id,
                AttemptRecordModel.submission_id == payload.submission_id,
            )
        ).first()
        if replayed is None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail={"error_code": "SUBMISSION_CONFLICT", "message": "Concurrent submission conflict."},
            ) from exc
        if replayed.session_id != session_id or replayed.question_or_challenge_id != payload.question_id:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail={"error_code": "SUBMISSION_ID_CONFLICT", "message": "submission_id already used."},
            ) from exc
        cached = dict(replayed.response_json)
        cached["idempotent_replay"] = True
        return PlacementAnswerResponse(**cached)


def skip_placement_session(
    db: Session,
    user: UserModel,
    domain_slug: str,
    catalog_port: ContentCatalogPort | None = None,
) -> PlacementSkipResponse:
    """Persist per-domain placement dismissal using AssessmentSessionModel.status='skipped' (0 migrations)."""
    catalog = catalog_port or get_content_catalog_port(db)
    topo = _resolve_placement_topology(catalog, domain_slug)
    if topo is None or not topo.nodes:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"error_code": "DOMAIN_NOT_FOUND", "message": f"Domain '{domain_slug}' not found."},
        )

    created_skip = False
    with SqlAlchemyUnitOfWork(db).atomic_user_mutation(user.id):
        existing = db.scalars(
            select(AssessmentSessionModel)
            .where(
                AssessmentSessionModel.user_id == user.id,
                AssessmentSessionModel.domain_slug == domain_slug,
                AssessmentSessionModel.session_mode == "placement",
                AssessmentSessionModel.status.in_(["completed", "skipped"]),
            )
            .order_by(AssessmentSessionModel.updated_at.desc())
            .limit(1)
        ).first()
        if existing is not None:
            return PlacementSkipResponse(
                domain_slug=domain_slug,
                status=str(existing.status),
                placement_completed=True,
            )

        active_sessions = db.scalars(
            select(AssessmentSessionModel).where(
                AssessmentSessionModel.user_id == user.id,
                AssessmentSessionModel.domain_slug == domain_slug,
                AssessmentSessionModel.session_mode == "placement",
                AssessmentSessionModel.status == "active",
            )
        ).all()
        for sess in active_sessions:
            sess.status = "abandoned"

        db.add(
            AssessmentSessionModel(
                user_id=user.id,
                domain_slug=domain_slug,
                concept_slug=None,
                session_mode="placement",
                status="skipped",
                current_depth_tier=1,
                steps_completed=0,
                state_json={"skipped_by_user": True},
            )
        )
        _bump_user_state_version_if_accessible(db, user.id)
        created_skip = True

    if created_skip:
        _invalidate_user_competency_cache(user.id)
    return PlacementSkipResponse(
        domain_slug=domain_slug,
        status="skipped",
        placement_completed=True,
    )


