# Active Session Memory

- **Project:** Plumora — Adaptive Personalized Learning-Path Recommendation & Management using Graph RL (`GNN-PPO v6.1`).
- **Production Baseline (`main`):** **`Plumora v11.3` (`D-76`, `489d931`)** — merged PR `#9` cleanly to `main`.
- **Active Branch (`fix/thesis-audit-rl-hardening`, cut from `489d931`):**
  - **RL & Service Audit Hardening (`backend/tests/test_thesis_audit_hardening.py`, `rl/tests/test_audit_fixes.py`):**
    - `rl/src/plumora_rl/`: fixed `graph_builder.py`, `guardrail.py`, `reward.py`, `eval_v6_gates.py`, and `numpy_gnn.py` for full inference parity & safety gate audit coverage.
    - `backend/app/modules/recommendation/` & `shared/`: hardened internal `llm_usage_logs` reporting across isolated schemas (`internal_client.py`, `llm_gateway.py`, `router_v2.py`), added `RECOMMENDATION_SERVICE_URL` in `docker-compose.yml`, and hardened `online_rl.py` / `online_rl_eval.py`.
  - **UI/UX Hardening & Back-Office Login Redesign:**
    - `EngineeringLabWorkspace.tsx`: dynamic context headings (`Bối cảnh Pull Request` / `Bối cảnh sự cố` / `Bối cảnh kiến trúc` / `Bối cảnh kỹ thuật`).
    - Removed internal `"RL"` / `"AI RL"` / `"Goal-Conditioned Subgraph"` jargon from `AdaptivePlacementCtaBanner.tsx`, `OnboardingDiscoveryPage.tsx`, `PathReplanDiffCard.tsx`, `PortalTransitionLoader.tsx`, `GoalChangeModal.tsx`.
    - Fixed Back-Office sticky sidebar columns (`ExpertQuestionListSidebar.tsx`, `BackOfficeAppShell.tsx` `overflow-x-clip`, `index.css` `transform: none` end-state).
    - Redesigned `BackOfficeLoginPage.tsx` in a balanced 50/50 split using `auth-backoffice-scene.webp` with clean crop/scrim and updated `v11_3_backoffice_ux_and_lab_modes.test.tsx`.
  - **Graduation Thesis Sources & Verification (`thesis/`):**
    - Complete 6-part thesis markdown in `thesis/chapters/00..05` (`52` diagrams/charts/DBeaver & live UI screenshots, `50` tables, `21` IEEE `[1]`–`[21]` verified citations), PlantUML/Draw.io/DBML sources in `thesis/diagrams/`, gallery `thesis/preview_diagrams.html`, pure-Python OOXML compiler & verifier (`thesis/scripts/build_docx.py`, `thesis/scripts/verify_docx.py`).
- **Live Stack State:** `docker compose` (`8/8` healthy containers + `db-migrate-seed` Exited 0).
