import { arrowLine, robustnessNode, svgShell } from './svg_helpers.mjs';

function buildRobustnessSvg({ title, actor, boundaries, controls, entities, links }) {
  const width = 1220;
  const maxRows = Math.max(boundaries.length, controls.length, entities.length, 1);
  const height = Math.max(460, 120 + maxRows * 145);

  const colX = { actor: 105, b: 340, c: 670, e: 1020 };
  const nodeMap = {};

  const placeCol = (items, x, prefix, kind) => {
    const step = (height - 110) / Math.max(items.length, 1);
    items.forEach((it, idx) => {
      const cy = Math.round(95 + step * idx + step / 2);
      nodeMap[it.id] = { x, y: cy, kind, label: it.label };
    });
  };

  nodeMap[actor.id] = { x: colX.actor, y: Math.round(height / 2), kind: 'actor', label: actor.label };
  placeCol(boundaries, colX.b, 'b', 'boundary');
  placeCol(controls, colX.c, 'c', 'control');
  placeCol(entities, colX.e, 'e', 'entity');

  let out = `
    <text x="${colX.actor}" y="68" text-anchor="middle" font-size="11" font-weight="700" fill="#475569">Actor</text>
    <text x="${colX.b}" y="68" text-anchor="middle" font-size="11" font-weight="700" fill="#0F766E">&lt;&lt;Boundary&gt;&gt;</text>
    <text x="${colX.c}" y="68" text-anchor="middle" font-size="11" font-weight="700" fill="#1F4E79">&lt;&lt;Control&gt;&gt;</text>
    <text x="${colX.e}" y="68" text-anchor="middle" font-size="11" font-weight="700" fill="#B45309">&lt;&lt;Entity&gt;&gt;</text>
  `;

  for (const [fromId, toId, lbl] of links) {
    const a = nodeMap[fromId];
    const b = nodeMap[toId];
    if (!a || !b) continue;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dist = Math.hypot(dx, dy) || 1;
    const padA = a.kind === 'actor' ? 32 : 34;
    const padB = b.kind === 'actor' ? 32 : 34;
    const x1 = a.x + (dx / dist) * padA;
    const y1 = a.y + (dy / dist) * padA;
    const x2 = b.x - (dx / dist) * padB;
    const y2 = b.y - (dy / dist) * padB;
    out += arrowLine(x1, y1, x2, y2, lbl || '', { stroke: '#475569' });
  }

  for (const n of Object.values(nodeMap)) {
    out += robustnessNode(n.x, n.y, n.kind, n.label);
  }

  return svgShell(width, height, title, out);
}

export function buildRobustnessDiagrams() {
  return {
    fig_2_10_rob_uc01: buildRobustnessSvg({
      title: 'Hình 2.10: Sơ đồ Robustness — UC-01 Đăng ký, Đăng nhập & Ghost-JWT',
      actor: { id: 'a', label: 'Learner / Staff' },
      boundaries: [
        { id: 'b1', label: 'LearnerAuthPage (/login, /register)' },
        { id: 'b2', label: 'BackOfficeLoginPage (/backoffice/login)' },
        { id: 'b3', label: 'API Gateway & RBAC Middleware' },
      ],
      controls: [
        { id: 'c1', label: 'AuthService (Argon2id & JWT HS256)' },
        { id: 'c2', label: 'OAuthController (Google / GitHub)' },
        { id: 'c3', label: 'GhostJwtRevocationGuard' },
      ],
      entities: [
        { id: 'e1', label: 'UserModel (auth_svc.users)' },
        { id: 'e2', label: 'UserOAuthIdentityModel' },
        { id: 'e3', label: 'Redis Revoked Keys (jti)' },
      ],
      links: [
        ['a', 'b1', 'Nhập form'],
        ['a', 'b2', 'Staff login'],
        ['b1', 'b3', 'HTTPS'],
        ['b2', 'b3', 'HTTPS'],
        ['b3', 'c1', 'Verify'],
        ['b3', 'c2', 'Callback'],
        ['b3', 'c3', 'Check token'],
        ['c1', 'e1', 'Read/Write'],
        ['c2', 'e2', 'Link OAuth'],
        ['c3', 'e3', 'Check/Set'],
      ],
    }),

    fig_2_11_rob_uc02: buildRobustnessSvg({
      title: 'Hình 2.11: Sơ đồ Robustness — UC-02 Discovery & Adaptive Placement',
      actor: { id: 'a', label: 'Học viên (Learner)' },
      boundaries: [
        { id: 'b1', label: 'OnboardingDiscoveryPage' },
        { id: 'b2', label: 'AdaptivePlacementPage' },
      ],
      controls: [
        { id: 'c1', label: 'DiscoveryFitScoreController' },
        { id: 'c2', label: 'AdaptivePlacementEngine (Cap <= 0.50)' },
      ],
      entities: [
        { id: 'e1', label: 'LearnerDiscoveryProfileModel' },
        { id: 'e2', label: 'SeGoalBlueprintModel & UserLearningPath' },
        { id: 'e3', label: 'UserNodeCompetencyModel' },
      ],
      links: [
        ['a', 'b1', 'Khảo sát'],
        ['a', 'b2', 'Trả lời'],
        ['b1', 'c1', 'POST discover'],
        ['b2', 'c2', 'POST placement'],
        ['c1', 'e1', 'Lưu profile'],
        ['c1', 'e2', 'Đặt Active Goal'],
        ['c2', 'e3', 'Cap 0.50 + cleared'],
      ],
    }),

    fig_2_12_rob_uc03: buildRobustnessSvg({
      title: 'Hình 2.12: Sơ đồ Robustness — UC-03 Playbook SVG & Quick Check',
      actor: { id: 'a', label: 'Học viên (Learner)' },
      boundaries: [
        { id: 'b1', label: 'LessonPlaybookPage (5 Khối)' },
        { id: 'b2', label: 'ArchitectureMotionPlayer (SVG)' },
        { id: 'b3', label: 'PlaybookQuickCheckPanel' },
      ],
      controls: [
        { id: 'c1', label: 'PlaybookContentController' },
        { id: 'c2', label: 'ServerQuickCheckGrader (>= 80%)' },
      ],
      entities: [
        { id: 'e1', label: 'DomainConceptMapModel (DSL & MD)' },
        { id: 'e2', label: 'UserNodeCompetencyModel (Surface 25%)' },
      ],
      links: [
        ['a', 'b1', 'Đọc bài'],
        ['a', 'b2', 'Tương tác'],
        ['a', 'b3', 'Làm Quiz'],
        ['b1', 'c1', 'GET bundle'],
        ['b3', 'c2', 'POST complete'],
        ['c1', 'e1', 'Fetch SVG/MD'],
        ['c2', 'e2', 'Cập nhật 0.25'],
      ],
    }),

    fig_2_13_rob_uc04: buildRobustnessSvg({
      title: 'Hình 2.13: Sơ đồ Robustness — UC-04 Đào sâu 5 Tầng & Rubric 3 Lượt',
      actor: { id: 'a', label: 'Học viên (Learner)' },
      boundaries: [
        { id: 'b1', label: 'DepthProbePage (Split-Pane 5/7)' },
        { id: 'b2', label: 'AiTutorRubricDrawer' },
      ],
      controls: [
        { id: 'c1', label: 'DepthSessionStateMachine (3-Phase UoW)' },
        { id: 'c2', label: 'SharedLlmGatewayAdapter (+Fallback)' },
        { id: 'c3', label: 'OutboxEventPublisher' },
      ],
      entities: [
        { id: 'e1', label: 'DepthQuestion & GradingRubric' },
        { id: 'e2', label: 'AssessmentSession & AttemptRecord' },
        { id: 'e3', label: 'UserNodeCompetency & OutboxEvent' },
      ],
      links: [
        ['a', 'b1', 'Nộp câu trả lời'],
        ['a', 'b2', 'Xem Rubric/Gợi ý'],
        ['b1', 'c1', 'POST submit'],
        ['c1', 'e1', 'Lấy đề & Rubric'],
        ['c1', 'c2', 'Chấm Tầng 3–5'],
        ['c1', 'e2', 'Cộng dồn 3 lượt'],
        ['c1', 'c3', 'Emit event'],
        ['c3', 'e3', 'ACID TX'],
      ],
    }),

    fig_2_14_rob_uc05: buildRobustnessSvg({
      title: 'Hình 2.14: Sơ đồ Robustness — UC-05 Engineering Lab Cô lập (Code / PR / Incident)',
      actor: { id: 'a', label: 'Học viên (Learner)' },
      boundaries: [
        { id: 'b1', label: 'CodeSandboxPage (Split-Pane IDE)' },
        { id: 'b2', label: 'InteractiveReviewLabPanel' },
        { id: 'b3', label: 'LabOutcomeView (Inline)' },
      ],
      controls: [
        { id: 'c1', label: 'Tier5LabGateGuard (depth>=0.75 & T5)' },
        { id: 'c2', label: 'IsolatedCodeSandboxRunner' },
        { id: 'c3', label: 'ReviewLabGrader (0.35/0.25/0.40)' },
      ],
      entities: [
        { id: 'e1', label: 'CodeChallengeModel (15/10/8)' },
        { id: 'e2', label: 'UserNodeCompetency (1.00 Mastery)' },
        { id: 'e3', label: 'AttemptRecord & OutboxEvent' },
      ],
      links: [
        ['a', 'b1', 'Run / Submit Code'],
        ['a', 'b2', 'Review PR / Log'],
        ['b1', 'c1', 'Check Gate'],
        ['c1', 'c2', 'Execute <=3s'],
        ['b2', 'c3', 'POST review-submit'],
        ['c2', 'b3', 'Kết quả'],
        ['c3', 'b3', 'Feedback'],
        ['c2', 'e1', 'Read tests'],
        ['c2', 'e2', 'Update 1.00'],
        ['c3', 'e3', 'Save TX'],
      ],
    }),

    fig_2_15_rob_uc06: buildRobustnessSvg({
      title: 'Hình 2.15: Sơ đồ Robustness — UC-06 Khuyến nghị GNN-PPO & Ôn tập Ebbinghaus',
      actor: { id: 'a', label: 'Học viên (Learner)' },
      boundaries: [
        { id: 'b1', label: 'MultiDomainRoadmapPage' },
        { id: 'b2', label: 'PlumiCompanionDock & FitAdvisor' },
      ],
      controls: [
        { id: 'c1', label: 'RedisFeatureStoreAdapter (14-dim)' },
        { id: 'c2', label: 'NumpyGnnPredictor (Zero-Torch)' },
        { id: 'c3', label: 'PolicyGuardrailStrategy (ZPD + Ebbinghaus)' },
      ],
      entities: [
        { id: 'e1', label: 'Redis Feature Cache & KG Epoch' },
        { id: 'e2', label: 'ModelRegistryModel (gnn_ppo_v6_1)' },
        { id: 'e3', label: 'RecommendationLogModel' },
      ],
      links: [
        ['a', 'b1', 'Xem DAG'],
        ['a', 'b2', 'Hỏi Plumi / Snooze'],
        ['b1', 'c1', 'POST recommendations'],
        ['b2', 'c3', 'Check R(t)/ZPD'],
        ['c1', 'e1', 'Read state'],
        ['c1', 'c2', 'Obs 14-dim'],
        ['c2', 'e2', 'Load weights'],
        ['c2', 'c3', 'Action probs'],
        ['c3', 'e3', 'Audit log'],
      ],
    }),

    fig_2_16_rob_uc07: buildRobustnessSvg({
      title: 'Hình 2.16: Sơ đồ Robustness — UC-07 Back-Office 2-Space CMS & Safe Online RL',
      actor: { id: 'a', label: 'Expert / Admin' },
      boundaries: [
        { id: 'b1', label: 'ExpertDomainsPage (2-Space CMS)' },
        { id: 'b2', label: 'RubricDryRunPanel & LabConfig' },
        { id: 'b3', label: 'AdminAiCenterPage & UsersRBAC' },
      ],
      controls: [
        { id: 'c1', label: 'CmsReadinessGate & KahnCycleCheck' },
        { id: 'c2', label: 'ExpertRubricDryRunService' },
        { id: 'c3', label: 'SafeOnlineRlTrainer (KL<=0.02 + Gate)' },
      ],
      entities: [
        { id: 'e1', label: 'Domain / Concept / Rubric / Lab' },
        { id: 'e2', label: 'RlExperienceBufferModel' },
        { id: 'e3', label: 'ModelRegistry & OnlineEvalRun' },
      ],
      links: [
        ['a', 'b1', 'Biên soạn DAG'],
        ['a', 'b2', 'Chấm thử Rubric'],
        ['a', 'b3', 'Vận hành RL'],
        ['b1', 'c1', 'Publish check'],
        ['b2', 'c2', 'POST dry-run'],
        ['b3', 'c3', 'Micro-batch / Rollback'],
        ['c1', 'e1', 'Update version'],
        ['c2', 'e1', 'Read Rubric'],
        ['c3', 'e2', 'Filter cohort!=demo'],
        ['c3', 'e3', 'Activate / Audit'],
      ],
    }),
  };
}
