import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire('/home/diepvanhieu/workspace/plumora/frontend/package.json');
const { chromium } = require('playwright');

const SNAPSHOT_PATH = '/home/diepvanhieu/workspace/plumora/thesis/assets/pg_schema_snapshot.json';
const DBML_EN_PATH = '/home/diepvanhieu/workspace/plumora/thesis/diagrams/plumora_erd.dbml';
const DBML_VI_PATH = '/home/diepvanhieu/workspace/plumora/thesis/diagrams/plumora_erd_vi.dbml';
const PNG_VI_PATH = '/home/diepvanhieu/workspace/plumora/thesis/assets/diagrams/fig_2_28a_erd_vi.png';
const PNG_EN_PATH = '/home/diepvanhieu/workspace/plumora/thesis/assets/diagrams/fig_2_28b_erd_en.png';

const BUSINESS_TABLES_BY_SCHEMA = {
  auth_svc: ['users', 'user_oauth_identities', 'email_verification_tokens'],
  content_svc: [
    'domains',
    'se_goal_blueprints',
    'domain_concept_map',
    'depth_questions',
    'grading_rubrics',
    'code_challenges',
  ],
  assess_svc: [
    'learner_discovery_profiles',
    'user_learning_paths',
    'user_node_competency',
    'assessment_sessions',
    'attempt_records',
    'user_notifications',
  ],
  rec_ai_svc: [
    'model_registry',
    'online_eval_runs',
    'llm_usage_logs',
    'recommendation_logs',
    'rl_experience_buffer',
    'backoffice_notifications',
  ],
};

// 1-to-1 Vietnamese-without-diacritics underscore mapping for conceptual ERD
const VI_SCHEMA_MAP = {
  auth_svc: 'xac_thuc',
  content_svc: 'hoc_lieu_do_thi',
  assess_svc: 'danh_gia_nang_luc',
  rec_ai_svc: 'khuyen_nghi_ai',
};

const VI_TABLE_MAP = {
  users: 'nguoi_dung',
  user_oauth_identities: 'danh_tinh_oauth',
  email_verification_tokens: 'ma_xac_minh_email',
  domains: 'linh_vuc',
  se_goal_blueprints: 'khuon_mau_muc_tieu',
  domain_concept_map: 'khai_niem_do_thi',
  depth_questions: 'cau_hoi_dao_sau',
  grading_rubrics: 'tieu_chi_cham_rubric',
  code_challenges: 'bai_thuc_hanh_lab',
  learner_discovery_profiles: 'ho_so_kham_pha',
  user_learning_paths: 'lo_trinh_hoc_tap',
  user_node_competency: 'nang_luc_khai_niem',
  assessment_sessions: 'phien_danh_gia',
  attempt_records: 'luot_nop_bai',
  user_notifications: 'thong_bao_hoc_vien',
  model_registry: 'so_dang_ky_mo_hinh',
  online_eval_runs: 'luot_kiem_dinh_truc_tuyen',
  llm_usage_logs: 'nhat_ky_su_dung_llm',
  recommendation_logs: 'nhat_ky_khuyen_nghi',
  rl_experience_buffer: 'bo_dem_kinh_nghiem_rl',
  backoffice_notifications: 'thong_bao_quan_tri',
};

const VI_COL_MAP = {
  'users.id': 'id',
  'users.username': 'ten_dang_nhap',
  'users.display_name': 'ten_hien_thi',
  'users.password_hash': 'mat_khau_bam',
  'users.state_version': 'phien_ban_trang_thai',
  'users.created_at': 'ngay_tao',
  'users.role': 'vai_tro',
  'users.cohort_type': 'nhom_thu_nghiem',
  'users.is_active': 'dang_hoat_dong',
  'users.email': 'email',
  'users.email_verified': 'da_xac_minh_email',
  'users.auth_provider': 'phuong_thuc_dang_nhap',
  'users.avatar_url': 'avatar_url',
  'users.last_login_at': 'lan_dang_nhap_cuoi',

  'user_oauth_identities.id': 'id',
  'user_oauth_identities.user_id': 'nguoi_dung_id',
  'user_oauth_identities.provider': 'nha_cung_cap',
  'user_oauth_identities.provider_user_id': 'tai_khoan_oauth_id',
  'user_oauth_identities.email': 'email',
  'user_oauth_identities.created_at': 'ngay_lien_ket',

  'email_verification_tokens.id': 'id',
  'email_verification_tokens.user_id': 'nguoi_dung_id',
  'email_verification_tokens.token_hash': 'token_hash',
  'email_verification_tokens.expires_at': 'thoi_han_hieu_luc',
  'email_verification_tokens.used_at': 'thoi_diem_su_dung',
  'email_verification_tokens.created_at': 'ngay_tao',

  'domains.slug': 'slug',
  'domains.title': 'tieu_de',
  'domains.description': 'mo_ta',
  'domains.is_published': 'da_xuat_ban',
  'domains.graph_version': 'phien_ban_do_thi',
  'domains.created_at': 'ngay_tao',
  'domains.lifecycle_status': 'trang_thai_vong_doi',
  'domains.content_version': 'phien_ban_noi_dung',

  'se_goal_blueprints.slug': 'slug',
  'se_goal_blueprints.title': 'tieu_de',
  'se_goal_blueprints.description': 'mo_ta',
  'se_goal_blueprints.target_role': 'vai_tro_muc_tieu',
  'se_goal_blueprints.primary_domain_slug': 'linh_vuc_chinh_slug',
  'se_goal_blueprints.goal_nodes_json': 'danh_sach_nut_dich',
  'se_goal_blueprints.default_weekly_minutes': 'so_phut_tuan_mac_dinh',
  'se_goal_blueprints.is_published': 'da_xuat_ban',
  'se_goal_blueprints.created_at': 'ngay_tao',
  'se_goal_blueprints.path_mode': 'che_do_lo_trinh',

  'domain_concept_map.domain_slug': 'linh_vuc_slug',
  'domain_concept_map.concept_slug': 'khai_niem_slug',
  'domain_concept_map.node_idx': 'chi_so_nut',
  'domain_concept_map.title': 'ten_khai_niem',
  'domain_concept_map.tier': 'bac_do_kho',
  'domain_concept_map.is_shared': 'la_truc_loi_chung',
  'domain_concept_map.prerequisites_json': 'ds_tien_quyet',
  'domain_concept_map.lesson_markdown': 'noi_dung_bai_hoc',
  'domain_concept_map.sdlc_cluster': 'cum_chuyen_mon',
  'domain_concept_map.lifecycle_status': 'trang_thai_kiem_duyet',
  'domain_concept_map.diagram_dsl_json': 'dac_ta_so_do',
  'domain_concept_map.implicit_review_weights_json': 'trong_so_on_ngam',

  'depth_questions.id': 'id',
  'depth_questions.concept_slug': 'khai_niem_slug',
  'depth_questions.depth_tier': 'tang_do_sau',
  'depth_questions.task_type': 'loai_cau_hoi',
  'depth_questions.prompt': 'de_bai',
  'depth_questions.options_json': 'cac_lua_chon',
  'depth_questions.correct_option_key': 'dap_an_dung',
  'depth_questions.is_placement_eligible': 'dung_xep_lop',
  'depth_questions.is_active': 'dang_hoat_dong',
  'depth_questions.version': 'phien_ban',
  'depth_questions.display_order': 'thu_tu_hien_thi',
  'depth_questions.question_role': 'vai_tro_cau_hoi',

  'grading_rubrics.id': 'id',
  'grading_rubrics.question_id': 'cau_hoi_id',
  'grading_rubrics.criteria_json': 'ds_tieu_chi_cham',
  'grading_rubrics.reference_explanation': 'giai_thich_chuan',

  'code_challenges.id': 'id',
  'code_challenges.concept_slug': 'khai_niem_slug',
  'code_challenges.title': 'tieu_de',
  'code_challenges.language': 'ngon_ngu',
  'code_challenges.prompt': 'mo_ta_de_bai',
  'code_challenges.buggy_starter_code': 'ma_khoi_dau_co_loi',
  'code_challenges.solution_code': 'ma_loi_giai_chuan',
  'code_challenges.test_cases_json': 'tap_kiem_thu',
  'code_challenges.timeout_ms': 'gioi_han_thoi_gian_ms',
  'code_challenges.memory_limit_mb': 'gioi_han_ram_mb',
  'code_challenges.setup_sql': 'tap_lenh_khoi_tao_sql',
  'code_challenges.is_active': 'dang_hoat_dong',
  'code_challenges.version': 'phien_ban',
  'code_challenges.display_order': 'thu_tu_hien_thi',
  'code_challenges.lab_type': 'loai_bai_lab',
  'code_challenges.lab_config_json': 'cau_hinh_lab',

  'learner_discovery_profiles.user_id': 'nguoi_dung_id',
  'learner_discovery_profiles.interest_tracks_json': 'nhom_nganh_quan_tam',
  'learner_discovery_profiles.experience_level': 'trinh_do_nen_tang',
  'learner_discovery_profiles.weekly_minutes': 'so_phut_hoc_tuan',
  'learner_discovery_profiles.cluster_scores_json': 'diem_uoc_luong_cum',
  'learner_discovery_profiles.recommended_blueprints_json': 'khuon_mau_de_xuat',
  'learner_discovery_profiles.answered_question_ids_json': 'ds_cau_hoi_da_tra_loi',
  'learner_discovery_profiles.skipped': 'da_bo_qua',
  'learner_discovery_profiles.completed_at': 'thoi_diem_hoan_tat',
  'learner_discovery_profiles.updated_at': 'ngay_cap_nhat',

  'user_learning_paths.id': 'id',
  'user_learning_paths.user_id': 'nguoi_dung_id',
  'user_learning_paths.domain_slug': 'linh_vuc_slug',
  'user_learning_paths.goal_blueprint_slug': 'khuon_mau_slug',
  'user_learning_paths.goal_type': 'kieu_muc_tieu',
  'user_learning_paths.target_concept_slugs_json': 'ds_khai_niem_dich',
  'user_learning_paths.weekly_minutes': 'so_phut_hoc_tuan',
  'user_learning_paths.active_graph_version': 'phien_ban_do_thi',
  'user_learning_paths.status': 'trang_thai',
  'user_learning_paths.created_at': 'ngay_tao',
  'user_learning_paths.updated_at': 'ngay_cap_nhat',
  'user_learning_paths.path_mode': 'che_do_lo_trinh',

  'user_node_competency.user_id': 'nguoi_dung_id',
  'user_node_competency.concept_slug': 'khai_niem_slug',
  'user_node_competency.depth_level_norm': 'do_sau_chuan_hoa',
  'user_node_competency.peak_depth_level_norm': 'do_sau_cao_nhat',
  'user_node_competency.depth_label': 'nhan_cap_do',
  'user_node_competency.confidence': 'do_tu_tin',
  'user_node_competency.stability_s': 'do_ben_tri_nho_s',
  'user_node_competency.last_practiced_at': 'lan_thuc_hanh_cuoi',
  'user_node_competency.code_practice_score': 'diem_thuc_hanh_lab',
  'user_node_competency.updated_at': 'ngay_cap_nhat',
  'user_node_competency.playbook_completed_at': 'ngay_xong_playbook',
  'user_node_competency.effective_mastery': 'lam_chu_hieu_dung',
  'user_node_competency.uncertainty': 'do_bat_dinh',
  'user_node_competency.fail_streak': 'chuoi_that_bai',
  'user_node_competency.hint_usage_rate': 'ty_le_xin_goi_y',
  'user_node_competency.avg_latency_ms': 'do_tre_trung_binh_ms',
  'user_node_competency.placement_cleared': 'da_qua_xep_lop',
  'user_node_competency.highest_verified_tier': 'tang_xac_thuc_cao_nhat',
  'user_node_competency.review_snoozed_until': 'hoan_nhac_on_den',

  'assessment_sessions.id': 'id',
  'assessment_sessions.user_id': 'nguoi_dung_id',
  'assessment_sessions.domain_slug': 'linh_vuc_slug',
  'assessment_sessions.concept_slug': 'khai_niem_slug',
  'assessment_sessions.session_mode': 'che_do_phien',
  'assessment_sessions.status': 'trang_thai',
  'assessment_sessions.current_depth_tier': 'tang_hien_tai',
  'assessment_sessions.consecutive_fails_at_tier': 'so_lan_sai_lien_tiep',
  'assessment_sessions.highest_passed_tier': 'tang_dat_cao_nhat',
  'assessment_sessions.steps_completed': 'so_buoc_da_xong',
  'assessment_sessions.state_json': 'trang_thai_chi_tiet',
  'assessment_sessions.created_at': 'ngay_bat_dau',
  'assessment_sessions.updated_at': 'ngay_cap_nhat',

  'attempt_records.id': 'id',
  'attempt_records.user_id': 'nguoi_dung_id',
  'attempt_records.submission_id': 'luot_gui_id',
  'attempt_records.session_id': 'phien_id',
  'attempt_records.concept_slug': 'khai_niem_slug',
  'attempt_records.attempt_type': 'loai_danh_gia',
  'attempt_records.question_or_challenge_id': 'cau_hoi_hoac_lab_id',
  'attempt_records.step_score': 'diem_buoc',
  'attempt_records.passed': 'ket_qua_dat',
  'attempt_records.grader_source': 'nguon_cham_diem',
  'attempt_records.response_json': 'chi_tiet_bai_lam',
  'attempt_records.created_at': 'ngay_nop',
  'attempt_records.latency_ms': 'thoi_gian_lam_ms',
  'attempt_records.hint_count': 'so_luot_goi_y',
  'attempt_records.runs_to_pass': 'so_lan_chay_thu',
  'attempt_records.content_version': 'phien_ban_noi_dung',
  'attempt_records.zpd_feedback': 'phan_hoi_zpd',

  'user_notifications.id': 'id',
  'user_notifications.user_id': 'nguoi_dung_id',
  'user_notifications.category': 'phan_loai',
  'user_notifications.severity': 'muc_do_uu_tien',
  'user_notifications.title': 'tieu_de',
  'user_notifications.body': 'noi_dung',
  'user_notifications.action_url': 'action_url',
  'user_notifications.dedupe_key': 'khoa_chong_trung',
  'user_notifications.is_read': 'da_doc',
  'user_notifications.created_at': 'ngay_tao',

  'model_registry.id': 'id',
  'model_registry.version_tag': 'nhan_phien_ban',
  'model_registry.checkpoint_path': 'duong_dan_trong_so',
  'model_registry.checkpoint_sha256': 'checkpoint_sha256',
  'model_registry.kl_divergence': 'do_phan_ky_kl',
  'model_registry.gate_verdict': 'ket_qua_cong_an_toan',
  'model_registry.is_active': 'dang_phuc_vu',
  'model_registry.eval_metrics_json': 'chi_so_danh_gia',
  'model_registry.created_at': 'ngay_tao',
  'model_registry.activated_at': 'ngay_kich_hoat',
  'model_registry.num_layers': 'so_lop_gnn',
  'model_registry.retrain_recommended': 'de_xuat_huan_luyen_lai',
  'model_registry.training_history_json': 'lich_su_huan_luyen',
  'model_registry.benchmark_4tier_json': 'ket_qua_doi_sanh',
  'model_registry.sanity_checks_json': 'kiem_dinh_su_pham',

  'online_eval_runs.id': 'id',
  'online_eval_runs.candidate_model_id': 'mo_hinh_ung_vien_id',
  'online_eval_runs.gate_verdict': 'ket_qua_cong_an_toan',
  'online_eval_runs.invalid_action_rate_unmasked': 'ty_le_vi_pham_tho',
  'online_eval_runs.masked_violation_rate': 'ty_le_vi_pham_che',
  'online_eval_runs.mean_reward_ratio_vs_prod': 'ty_le_thuong_so_ban_chinh',
  'online_eval_runs.created_at': 'ngay_kiem_dinh',

  'llm_usage_logs.id': 'id',
  'llm_usage_logs.caller_feature': 'tinh_nang_goi',
  'llm_usage_logs.model_name': 'ten_mo_hinh_llm',
  'llm_usage_logs.status': 'trang_thai',
  'llm_usage_logs.latency_ms': 'do_tre_ms',
  'llm_usage_logs.tokens_total': 'tong_so_token',
  'llm_usage_logs.error_summary': 'tom_tat_loi',
  'llm_usage_logs.created_at': 'ngay_ghi',

  'recommendation_logs.id': 'id',
  'recommendation_logs.user_id': 'nguoi_dung_id',
  'recommendation_logs.state_version': 'phien_ban_trang_thai',
  'recommendation_logs.policy_source': 'nguon_chinh_sach',
  'recommendation_logs.state_source': 'nguon_du_lieu_trang_thai',
  'recommendation_logs.guardrail_applied': 'da_ap_rao_chan',
  'recommendation_logs.checkpoint_sha256': 'checkpoint_sha256',
  'recommendation_logs.created_at': 'ngay_tao',
  'recommendation_logs.domain_slug': 'linh_vuc_slug',
  'recommendation_logs.recommended_concept_slug': 'khai_niem_de_xuat_slug',
  'recommendation_logs.recommended_mode': 'che_do_de_xuat',
  'recommendation_logs.graph_version': 'phien_ban_do_thi',
  'recommendation_logs.unmasked_valid': 'hanh_dong_tho_hop_le',
  'recommendation_logs.predicted_value_v': 'gia_tri_du_bao_v',
  'recommendation_logs.behavior_prob': 'xac_suat_hanh_vi',
  'recommendation_logs.outcome_status': 'trang_thai_doi_soat',
  'recommendation_logs.resolved_at': 'thoi_diem_doi_soat',

  'rl_experience_buffer.id': 'id',
  'rl_experience_buffer.event_id': 'su_kien_id',
  'rl_experience_buffer.user_id': 'nguoi_dung_id',
  'rl_experience_buffer.domain_slug': 'linh_vuc_slug',
  'rl_experience_buffer.concept_slug': 'khai_niem_slug',
  'rl_experience_buffer.action_mode': 'che_do_hoc',
  'rl_experience_buffer.reward': 'phan_thuong',
  'rl_experience_buffer.obs_before_json': 'trang_thai_truoc',
  'rl_experience_buffer.obs_after_json': 'trang_thai_sau',
  'rl_experience_buffer.created_at': 'ngay_nap',
  'rl_experience_buffer.graph_version': 'phien_ban_do_thi',
  'rl_experience_buffer.content_version': 'phien_ban_noi_dung',
  'rl_experience_buffer.behavior_prob': 'xac_suat_hanh_vi',
  'rl_experience_buffer.goal_mastered': 'da_dat_muc_tieu',
  'rl_experience_buffer.cohort_type': 'nhom_thu_nghiem',
  'rl_experience_buffer.node_order_json': 'thu_tu_nut_do_thi',
  'rl_experience_buffer.adj_snapshot_json': 'anh_chup_canh_do_thi',
  'rl_experience_buffer.has_lab_mask_json': 'mat_na_co_lab',

  'backoffice_notifications.id': 'id',
  'backoffice_notifications.dedupe_key': 'khoa_chong_trung',
  'backoffice_notifications.category': 'phan_loai',
  'backoffice_notifications.severity': 'muc_do',
  'backoffice_notifications.title': 'tieu_de',
  'backoffice_notifications.message': 'thong_diep',
  'backoffice_notifications.target_role': 'vai_tro_nhan',
  'backoffice_notifications.target_view': 'man_hinh_dich',
  'backoffice_notifications.target_tab': 'the_con_dich',
  'backoffice_notifications.domain_slug': 'linh_vuc_slug',
  'backoffice_notifications.concept_slug': 'khai_niem_slug',
  'backoffice_notifications.action_url': 'action_url',
  'backoffice_notifications.read_at': 'thoi_diem_doc',
  'backoffice_notifications.dismissed_at': 'thoi_diem_an',
  'backoffice_notifications.resolved_at': 'thoi_diem_xu_ly',
  'backoffice_notifications.created_at': 'ngay_tao',
  'backoffice_notifications.updated_at': 'ngay_cap_nhat',
};

const LOGICAL_REFS_SPEC = {
  'content_svc.se_goal_blueprints': new Set(['primary_domain_slug']),
  'content_svc.depth_questions': new Set(['concept_slug']),
  'content_svc.code_challenges': new Set(['concept_slug']),
  'assess_svc.user_learning_paths': new Set(['user_id', 'domain_slug', 'goal_blueprint_slug']),
  'assess_svc.user_node_competency': new Set(['user_id', 'concept_slug']),
  'assess_svc.learner_discovery_profiles': new Set(['user_id']),
  'assess_svc.assessment_sessions': new Set(['user_id', 'domain_slug', 'concept_slug']),
  'assess_svc.attempt_records': new Set(['user_id', 'session_id', 'concept_slug', 'question_or_challenge_id']),
  'assess_svc.user_notifications': new Set(['user_id']),
  'rec_ai_svc.recommendation_logs': new Set(['user_id', 'domain_slug', 'recommended_concept_slug']),
  'rec_ai_svc.rl_experience_buffer': new Set(['user_id', 'domain_slug', 'concept_slug']),
  'rec_ai_svc.backoffice_notifications': new Set(['domain_slug', 'concept_slug']),
};

function shortType(pgType) {
  const t = String(pgType || '').toLowerCase();
  if (t.startsWith('character varying(')) return t.replace('character varying(', 'varchar(');
  if (t === 'timestamp with time zone') return 'timestamptz';
  if (t === 'double precision') return 'float8';
  if (t === 'integer') return 'int4';
  if (t === 'boolean') return 'bool';
  return t;
}

function logicalType(pgType, forDbml = false) {
  const t = String(pgType || '').toLowerCase().trim();
  if (t === 'uuid') return forDbml ? 'uuid' : 'UUID';
  if (t.startsWith('character varying') || t.startsWith('varchar')) return forDbml ? 'string' : 'String';
  if (t === 'text') return forDbml ? 'text' : 'Text';
  if (t === 'integer' || t === 'int4') return forDbml ? 'int' : 'Int';
  if (t === 'double precision' || t === 'float8') return forDbml ? 'float' : 'Float';
  if (t === 'boolean' || t === 'bool') return forDbml ? 'bool' : 'Bool';
  if (t === 'timestamp with time zone' || t === 'timestamptz') return forDbml ? 'datetime' : 'DateTime';
  if (t === 'jsonb' || t === 'json') return forDbml ? 'json' : 'JSON';
  throw new Error(`Unsupported PG type for logicalType: ${pgType}`);
}

function escXml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatDbmlDefault(defVal, pgType) {
  if (defVal === null || defVal === undefined) return null;
  let d = String(defVal).trim();
  if (d === 'now()') return '`now()`';
  if (d.includes('::')) d = d.split('::')[0];
  if (d.startsWith("'") && d.endsWith("'")) return d;
  if (pgType === 'boolean' || pgType === 'integer' || pgType === 'double precision') return d;
  return `'${d}'`;
}

function trSchema(schema, lang) {
  return lang === 'vi' ? VI_SCHEMA_MAP[schema] : schema;
}
function trTable(tbl, lang) {
  return lang === 'vi' ? VI_TABLE_MAP[tbl] : tbl;
}
function trCol(tbl, col, lang) {
  if (lang !== 'vi') return col;
  const mapped = VI_COL_MAP[`${tbl}.${col}`];
  if (!mapped) throw new Error(`Missing VI column mapping for ${tbl}.${col}`);
  return mapped;
}

function generateDbml(snapshot, lang = 'en') {
  const isVi = lang === 'vi';
  const lines = isVi
    ? [
        '// Plumora Adaptive Learning — So do ERD muc Logic (21 thuc the nghiep vu doc lap DBMS)',
        '// Chuan dbdiagram.io DBML v2 — Dan truc tiep vao https://dbdiagram.io/d de xuat PNG/SVG',
        '',
        'Project plumora_database_vi {',
        "  database_type: 'PostgreSQL'",
        "  Note: '21 thuc the nghiep vu chia 4 phan he doc lap (khong khoa ngoai vat ly lien luoc do)'",
        '}',
        '',
      ]
    : [
        '// Plumora Adaptive Learning — Entity-Relationship Diagram (21 Business Tables across 4 PostgreSQL Schemas)',
        '// Auto-generated verbatim from thesis/assets/pg_schema_snapshot.json (dbdiagram.io DBML v2)',
        '// Paste directly into https://dbdiagram.io/d to render or customize layout',
        '',
        'Project plumora_database {',
        "  database_type: 'PostgreSQL'",
        "  Note: '4 bounded contexts: auth_svc, content_svc, assess_svc, rec_ai_svc (cross-schema isolation with zero physical cross-schema FKs)'",
        '}',
        '',
      ];

  const physicalRefs = [];

  for (const [schema, tblList] of Object.entries(BUSINESS_TABLES_BY_SCHEMA)) {
    const sOut = trSchema(schema, lang);
    lines.push(`// ============================================================================`);
    lines.push(`// ${isVi ? 'PHAN HE' : 'SCHEMA'}: ${sOut} (${tblList.length} ${isVi ? 'thuc the' : 'business tables'})`);
    lines.push(`// ============================================================================`);
    lines.push('');

    for (const tbl of tblList) {
      const tOut = trTable(tbl, lang);
      const info = snapshot.by_schema[schema][tbl];
      if (!info) throw new Error(`Missing ${schema}.${tbl} in pg_schema_snapshot.json`);

      const pkCols = new Set();
      const uqSingleCols = new Set();
      const fkByCol = new Map();
      for (const c of info.constraints || []) {
        if (c.constraint_type === 'p') {
          for (const col of c.columns) pkCols.add(col);
        } else if (c.constraint_type === 'u' && c.columns.length === 1) {
          uqSingleCols.add(c.columns[0]);
        } else if (c.constraint_type === 'f' && c.columns.length === 1) {
          const refTarget = c.definition.match(/REFERENCES\s+([^(]+)\(([^)]+)\)/i);
          if (refTarget) {
            const refTbl = refTarget[1].trim();
            const refCol = refTarget[2].trim();
            const cOut = trCol(tbl, c.columns[0], lang);
            const rtOut = trTable(refTbl, lang);
            const rcOut = trCol(refTbl, refCol, lang);
            fkByCol.set(c.columns[0], `${sOut}.${rtOut}.${rcOut}`);
            physicalRefs.push(`Ref: ${sOut}.${tOut}.${cOut} > ${sOut}.${rtOut}.${rcOut} [delete: cascade]`);
          }
        }
      }

      const logCols = LOGICAL_REFS_SPEC[`${schema}.${tbl}`] || new Set();
      lines.push(`Table ${sOut}.${tOut} {`);
      for (const col of info.columns) {
        const cname = col.column_name;
        const cOut = trCol(tbl, cname, lang);
        const dtype = isVi ? logicalType(col.data_type, true) : shortType(col.data_type);
        const attrs = [];
        if (pkCols.has(cname) && pkCols.size === 1) attrs.push('pk');
        if (!col.is_nullable) attrs.push('not null');
        if (uqSingleCols.has(cname)) attrs.push('unique');
        const defFmt = formatDbmlDefault(col.column_default, col.data_type);
        if (defFmt !== null) attrs.push(`default: ${defFmt}`);
        if (fkByCol.has(cname)) attrs.push(`note: '${isVi ? 'Khoa ngoai vat ly' : 'Physical FK'} -> ${fkByCol.get(cname)}'`);
        else if (logCols.has(cname)) attrs.push(`note: '${isVi ? 'Tham chieu logic' : 'Logical reference'}'`);
        const attrStr = attrs.length ? ` [${attrs.join(', ')}]` : '';
        lines.push(`  ${cOut} ${dtype}${attrStr}`);
      }

      if (pkCols.size > 1) {
        lines.push('');
        lines.push('  indexes {');
        lines.push(`    (${[...pkCols].map((c) => trCol(tbl, c, lang)).join(', ')}) [pk]`);
        lines.push('  }');
      }
      lines.push('}');
      lines.push('');
    }
  }

  const groupColors = {
    auth_svc: '#1E3A5F',
    content_svc: '#1D4ED8',
    assess_svc: '#0F766E',
    rec_ai_svc: '#4F46E5',
  };
  for (const [schema, tblList] of Object.entries(BUSINESS_TABLES_BY_SCHEMA)) {
    lines.push(`TableGroup ${trSchema(schema, lang)} [color: ${groupColors[schema]}] {`);
    for (const t of tblList) lines.push(`  ${trSchema(schema, lang)}.${trTable(t, lang)}`);
    lines.push('}');
    lines.push('');
  }

  const refPairs = [
    ['content_svc', 'domains', 'slug', 'content_svc', 'se_goal_blueprints', 'primary_domain_slug'],
    ['content_svc', 'domain_concept_map', 'concept_slug', 'content_svc', 'depth_questions', 'concept_slug'],
    ['content_svc', 'domain_concept_map', 'concept_slug', 'content_svc', 'code_challenges', 'concept_slug'],
    ['assess_svc', 'assessment_sessions', 'id', 'assess_svc', 'attempt_records', 'session_id'],
    ['assess_svc', 'user_node_competency', 'concept_slug', 'assess_svc', 'assessment_sessions', 'concept_slug'],
    ['auth_svc', 'users', 'id', 'assess_svc', 'learner_discovery_profiles', 'user_id'],
    ['auth_svc', 'users', 'id', 'assess_svc', 'user_learning_paths', 'user_id'],
    ['auth_svc', 'users', 'id', 'assess_svc', 'user_node_competency', 'user_id'],
    ['auth_svc', 'users', 'id', 'assess_svc', 'assessment_sessions', 'user_id'],
    ['auth_svc', 'users', 'id', 'assess_svc', 'attempt_records', 'user_id'],
    ['auth_svc', 'users', 'id', 'assess_svc', 'user_notifications', 'user_id'],
    ['auth_svc', 'users', 'id', 'rec_ai_svc', 'recommendation_logs', 'user_id'],
    ['auth_svc', 'users', 'id', 'rec_ai_svc', 'rl_experience_buffer', 'user_id'],
    ['content_svc', 'domains', 'slug', 'assess_svc', 'user_learning_paths', 'domain_slug'],
    ['content_svc', 'domains', 'slug', 'assess_svc', 'assessment_sessions', 'domain_slug'],
    ['content_svc', 'domains', 'slug', 'rec_ai_svc', 'recommendation_logs', 'domain_slug'],
    ['content_svc', 'domains', 'slug', 'rec_ai_svc', 'rl_experience_buffer', 'domain_slug'],
    ['content_svc', 'domain_concept_map', 'concept_slug', 'assess_svc', 'user_node_competency', 'concept_slug'],
    ['content_svc', 'domain_concept_map', 'concept_slug', 'assess_svc', 'attempt_records', 'concept_slug'],
    ['content_svc', 'domain_concept_map', 'concept_slug', 'rec_ai_svc', 'rl_experience_buffer', 'concept_slug'],
  ];

  lines.push(isVi ? '// Khoa ngoai vat ly noi luoc do (5 rang buoc)' : '// Physical Foreign Keys (5 intra-schema physical FKs)');
  lines.push(...physicalRefs);
  lines.push('');
  lines.push(isVi ? '// Tham chieu logic noi luoc do & lien dich vu' : '// Intra & Cross-Schema Logical References');
  for (const [s1, t1, c1, s2, t2, c2] of refPairs) {
    lines.push(
      `Ref: ${trSchema(s1, lang)}.${trTable(t1, lang)}.${trCol(t1, c1, lang)} < ${trSchema(s2, lang)}.${trTable(t2, lang)}.${trCol(t2, c2, lang)}`,
    );
  }
  lines.push('');

  return lines.join('\n');
}

function parseColMetadata(schema, tbl, info, lang) {
  const pkCols = new Set();
  const uqCols = new Set();
  const fkCols = new Set();
  for (const c of info.constraints || []) {
    if (c.constraint_type === 'p') for (const col of c.columns) pkCols.add(col);
    if (c.constraint_type === 'u') for (const col of c.columns) if (c.columns.length === 1) uqCols.add(col);
    if (c.constraint_type === 'f') for (const col of c.columns) fkCols.add(col);
  }
  const logCols = LOGICAL_REFS_SPEC[`${schema}.${tbl}`] || new Set();
  return info.columns.map((col) => {
    const cname = col.column_name;
    let badge = '';
    if (pkCols.has(cname)) badge = 'PK';
    else if (fkCols.has(cname)) badge = 'FK';
    else if (uqCols.has(cname)) badge = 'UQ';
    else if (logCols.has(cname)) badge = 'LR';
    return {
      rawName: cname,
      name: trCol(tbl, cname, lang),
      dtype: (lang === 'vi' ? logicalType(col.data_type, false) : shortType(col.data_type)) + (col.is_nullable ? '?' : ''),
      badge,
    };
  });
}

function buildErdSvg(snapshot, lang = 'en') {
  const isVi = lang === 'vi';
  const W = 2240;
  const H = 1540;
  const ROW_H = 16;
  const HDR_H = 26;
  const FOOT_PAD = 6;
  const CARD_W = 290;

  const schemas = {
    auth_svc: {
      title: isVi
        ? 'PHÂN HỆ: xac_thuc  •  Định danh & OAuth (3 thực thể)'
        : 'SCHEMA: auth_svc  •  3 Business Tables (Identity & OAuth SSoT)',
      color: '#1E3A5F',
      fill: '#F8FAFC',
      x: 24,
      y: 68,
      w: 1020,
      h: 454,
    },
    assess_svc: {
      title: isVi
        ? 'PHÂN HỆ: danh_gia_nang_luc  •  Đánh giá Năng lực & Ebbinghaus (6 thực thể)'
        : 'SCHEMA: assess_svc  •  6 Business Tables (Assessment, Competency & Ebbinghaus)',
      color: '#0F766E',
      fill: '#F5FBFA',
      x: 24,
      y: 576,
      w: 1020,
      h: 884,
    },
    content_svc: {
      title: isVi
        ? 'PHÂN HỆ: hoc_lieu_do_thi  •  Đồ thị Tri thức, Rubric & Lab (6 thực thể)'
        : 'SCHEMA: content_svc  •  6 Business Tables (SE Knowledge Graph, Rubrics & Labs)',
      color: '#1D4ED8',
      fill: '#F7FAFF',
      x: 1196,
      y: 68,
      w: 1020,
      h: 626,
    },
    rec_ai_svc: {
      title: isVi
        ? 'PHÂN HỆ: khuyen_nghi_ai  •  Khuyến nghị AI, Online RL & Quản trị (6 thực thể)'
        : 'SCHEMA: rec_ai_svc  •  6 Business Tables (GNN-PPO Serving, Online RL & Governance)',
      color: '#4F46E5',
      fill: '#F9F8FF',
      x: 1196,
      y: 748,
      w: 1020,
      h: 712,
    },
  };

  const layout = {
    'auth_svc.users': { x: 48, y: 120, w: 316 },
    'auth_svc.user_oauth_identities': { x: 468, y: 120, w: 316 },
    'auth_svc.email_verification_tokens': { x: 468, y: 292, w: 316 },

    'assess_svc.learner_discovery_profiles': { x: 48, y: 624, w: CARD_W },
    'assess_svc.user_learning_paths': { x: 386, y: 624, w: CARD_W },
    'assess_svc.user_node_competency': { x: 724, y: 624, w: CARD_W },
    'assess_svc.assessment_sessions': { x: 48, y: 1058, w: CARD_W },
    'assess_svc.attempt_records': { x: 386, y: 1058, w: CARD_W },
    'assess_svc.user_notifications': { x: 724, y: 1058, w: CARD_W },

    'content_svc.domains': { x: 1220, y: 118, w: CARD_W },
    'content_svc.se_goal_blueprints': { x: 1558, y: 118, w: CARD_W },
    'content_svc.domain_concept_map': { x: 1896, y: 118, w: CARD_W },
    'content_svc.depth_questions': { x: 1220, y: 396, w: CARD_W },
    'content_svc.grading_rubrics': { x: 1558, y: 454, w: CARD_W },
    'content_svc.code_challenges': { x: 1896, y: 396, w: CARD_W },

    'rec_ai_svc.model_registry': { x: 1220, y: 794, w: CARD_W },
    'rec_ai_svc.online_eval_runs': { x: 1558, y: 794, w: CARD_W },
    'rec_ai_svc.llm_usage_logs': { x: 1896, y: 794, w: CARD_W },
    'rec_ai_svc.recommendation_logs': { x: 1220, y: 1134, w: CARD_W },
    'rec_ai_svc.rl_experience_buffer': { x: 1558, y: 1122, w: CARD_W },
    'rec_ai_svc.backoffice_notifications': { x: 1896, y: 1134, w: CARD_W },
  };

  const tables = {};
  for (const [schema, tblList] of Object.entries(BUSINESS_TABLES_BY_SCHEMA)) {
    for (const tbl of tblList) {
      const key = `${schema}.${tbl}`;
      const pos = layout[key];
      const info = snapshot.by_schema[schema][tbl];
      const cols = parseColMetadata(schema, tbl, info, lang);
      const cardH = HDR_H + cols.length * ROW_H + FOOT_PAD;
      const colY = {};
      cols.forEach((c, idx) => {
        colY[c.rawName] = pos.y + HDR_H + idx * ROW_H + ROW_H / 2 + 2;
      });
      tables[key] = {
        key,
        schema,
        tbl: trTable(tbl, lang),
        color: schemas[schema].color,
        x: pos.x,
        y: pos.y,
        w: pos.w,
        h: cardH,
        cols,
        colY,
      };
    }
  }

  const svgParts = [];
  const bannerTitle = isVi
    ? 'LOGICAL ENTITY-RELATIONSHIP DIAGRAM (ERD) — HỆ THỐNG PLUMORA'
    : 'PHYSICAL ENTITY-RELATIONSHIP DIAGRAM (ERD) — POSTGRESQL (4 SCHEMAS)';

  svgParts.push(`<rect x="0" y="0" width="${W}" height="${H}" fill="#FFFFFF"/>`);
  svgParts.push(`
    <rect x="24" y="14" width="${W - 48}" height="40" rx="6" fill="#EEF2F7" stroke="#1E3A5F" stroke-width="1.5"/>
    <text x="${W / 2}" y="39" text-anchor="middle" font-size="15" font-weight="700" fill="#0F172A">${escXml(bannerTitle)}</text>
  `);

  for (const sMeta of Object.values(schemas)) {
    svgParts.push(`
      <rect x="${sMeta.x}" y="${sMeta.y}" width="${sMeta.w}" height="${sMeta.h}" rx="10" fill="${sMeta.fill}" stroke="${sMeta.color}" stroke-width="1.6"/>
      <rect x="${sMeta.x}" y="${sMeta.y}" width="${sMeta.w}" height="32" rx="10" fill="${sMeta.color}"/>
      <rect x="${sMeta.x}" y="${sMeta.y + 18}" width="${sMeta.w}" height="14" fill="${sMeta.color}"/>
      <text x="${sMeta.x + 16}" y="${sMeta.y + 21}" font-size="12" font-weight="700" fill="#FFFFFF">${escXml(sMeta.title)}</text>
    `);
  }

  function orthoPath(pts, { stroke = '#1E293B', width = 1.6, dashed = false, oneEnd = 'none', manyEnd = 'none', label = '', labelPos = null }) {
    let d = `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
    const r = 6;
    for (let i = 1; i < pts.length - 1; i++) {
      const p0 = pts[i - 1], p1 = pts[i], p2 = pts[i + 1];
      const dx1 = p1[0] - p0[0], dy1 = p1[1] - p0[1];
      const dx2 = p2[0] - p1[0], dy2 = p2[1] - p1[1];
      const l1 = Math.hypot(dx1, dy1), l2 = Math.hypot(dx2, dy2);
      if (l1 < 1 || l2 < 1) {
        d += ` L ${p1[0].toFixed(1)} ${p1[1].toFixed(1)}`;
        continue;
      }
      const cr = Math.min(r, l1 / 2, l2 / 2);
      const ax = p1[0] - (dx1 / l1) * cr, ay = p1[1] - (dy1 / l1) * cr;
      const bx = p1[0] + (dx2 / l2) * cr, by = p1[1] + (dy2 / l2) * cr;
      d += ` L ${ax.toFixed(1)} ${ay.toFixed(1)} Q ${p1[0].toFixed(1)} ${p1[1].toFixed(1)} ${bx.toFixed(1)} ${by.toFixed(1)}`;
    }
    const last = pts[pts.length - 1];
    d += ` L ${last[0].toFixed(1)} ${last[1].toFixed(1)}`;

    const dashAttr = dashed ? ` stroke-dasharray="6 4"` : '';
    let markers = '';

    function drawMarker(pt, prevPt, kind) {
      const dx = pt[0] - prevPt[0];
      const dy = pt[1] - prevPt[1];
      const len = Math.hypot(dx, dy) || 1;
      const ux = dx / len, uy = dy / len;
      const px = -uy, py = ux;
      if (kind === 'one') {
        const bx = pt[0] - ux * 8, by = pt[1] - uy * 8;
        const bx2 = pt[0] - ux * 13, by2 = pt[1] - uy * 13;
        markers += `<line x1="${bx + px * 5}" y1="${by + py * 5}" x2="${bx - px * 5}" y2="${by - py * 5}" stroke="${stroke}" stroke-width="1.6"/>`;
        markers += `<line x1="${bx2 + px * 5}" y1="${by2 + py * 5}" x2="${bx2 - px * 5}" y2="${by2 - py * 5}" stroke="${stroke}" stroke-width="1.6"/>`;
      } else if (kind === 'many') {
        const forkX = pt[0] - ux * 11, forkY = pt[1] - uy * 11;
        markers += `<line x1="${forkX}" y1="${forkY}" x2="${pt[0] + px * 6}" y2="${pt[1] + py * 6}" stroke="${stroke}" stroke-width="1.6"/>`;
        markers += `<line x1="${forkX}" y1="${forkY}" x2="${pt[0] - px * 6}" y2="${pt[1] - py * 6}" stroke="${stroke}" stroke-width="1.6"/>`;
        markers += `<circle cx="${forkX - ux * 4}" cy="${forkY - uy * 4}" r="2.6" fill="#FFFFFF" stroke="${stroke}" stroke-width="1.4"/>`;
      }
    }

    if (oneEnd === 'start' || oneEnd === 'both') drawMarker(pts[0], pts[1], 'one');
    if (manyEnd === 'start') drawMarker(pts[0], pts[1], 'many');
    if (oneEnd === 'end' || oneEnd === 'both') drawMarker(last, pts[pts.length - 2], 'one');
    if (manyEnd === 'end') drawMarker(last, pts[pts.length - 2], 'many');

    let lblSvg = '';
    if (label && labelPos) {
      const bw = Math.max(48, label.length * 5.6 + 14);
      const bh = 18;
      lblSvg = `
        <rect x="${labelPos[0] - bw / 2}" y="${labelPos[1] - bh / 2}" width="${bw}" height="${bh}" rx="4" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="0.9"/>
        <text x="${labelPos[0]}" y="${labelPos[1] + 3.5}" text-anchor="middle" font-size="9.3" font-weight="600" fill="${stroke}">${escXml(label)}</text>
      `;
    }

    return `<g><path d="${d}" fill="none" stroke="${stroke}" stroke-width="${width}"${dashAttr}/>${markers}${lblSvg}</g>`;
  }

  // Cross-Schema Logical Corridor Bus
  const crossBusSvg = [];
  const uRef = tables['auth_svc.users'];
  const uncRef = tables['assess_svc.user_node_competency'];
  const sesRef = tables['assess_svc.assessment_sessions'];
  const rlRef = tables['rec_ai_svc.recommendation_logs'];
  const bufRef = tables['rec_ai_svc.rl_experience_buffer'];
  const domRef = tables['content_svc.domains'];

  crossBusSvg.push(orthoPath(
    [[uRef.x + uRef.w, uRef.colY.id], [416, uRef.colY.id], [416, 496], [1076, 496], [1076, 1106]],
    { stroke: '#475569', width: 1.5, dashed: true, oneEnd: 'start', label: isVi ? 'nguoi_dung_id' : 'user_id (ref)', labelPos: [1076, 548] },
  ));
  crossBusSvg.push(orthoPath(
    [[1076, 986], [120, 986], [120, sesRef.y]],
    { stroke: '#0F766E', width: 1.4, dashed: true, manyEnd: 'end', label: isVi ? 'nguoi_dung_id (6 bảng đánh giá)' : 'user_id (6 assess_svc tables)', labelPos: [470, 986] },
  ));
  crossBusSvg.push(orthoPath(
    [[1076, 1106], [1440, 1106], [1440, rlRef.y]],
    { stroke: '#4F46E5', width: 1.4, dashed: true, manyEnd: 'end', label: isVi ? 'nguoi_dung_id → AI' : 'user_id → rec_ai', labelPos: [1096, 1076] },
  ));
  crossBusSvg.push(orthoPath(
    [[domRef.x + 60, domRef.y + domRef.h], [domRef.x + 60, 342], [1164, 342], [1164, 1086]],
    { stroke: '#1D4ED8', width: 1.5, dashed: true, label: isVi ? 'linh_vuc / khai_niem' : 'domain / concept', labelPos: [1140, 721] },
  ));
  crossBusSvg.push(orthoPath(
    [[1164, uncRef.colY.concept_slug], [uncRef.x + uncRef.w, uncRef.colY.concept_slug]],
    { stroke: '#1D4ED8', width: 1.4, dashed: true, manyEnd: 'end' },
  ));
  crossBusSvg.push(orthoPath(
    [[1164, 1086], [1704, 1086], [1704, bufRef.y]],
    { stroke: '#1D4ED8', width: 1.4, dashed: true, manyEnd: 'end' },
  ));
  svgParts.push(crossBusSvg.join('\n'));

  for (const t of Object.values(tables)) {
    const rowsSvg = t.cols
      .map((c, idx) => {
        const ry = t.y + HDR_H + idx * ROW_H;
        const bg = idx % 2 === 1 ? '#F8FAFC' : '#FFFFFF';
        let badgeSvg = '';
        if (c.badge === 'PK') {
          badgeSvg = `<rect x="${t.x + 6}" y="${ry + 2.5}" width="18" height="11" rx="2.5" fill="#FEF3C7" stroke="#D97706" stroke-width="0.7"/><text x="${t.x + 15}" y="${ry + 10.5}" text-anchor="middle" font-size="7.3" font-weight="700" fill="#B45309">PK</text>`;
        } else if (c.badge === 'FK') {
          badgeSvg = `<rect x="${t.x + 6}" y="${ry + 2.5}" width="18" height="11" rx="2.5" fill="#DBEAFE" stroke="#1D4ED8" stroke-width="0.7"/><text x="${t.x + 15}" y="${ry + 10.5}" text-anchor="middle" font-size="7.3" font-weight="700" fill="#1E40AF">FK</text>`;
        } else if (c.badge === 'UQ') {
          badgeSvg = `<rect x="${t.x + 6}" y="${ry + 2.5}" width="18" height="11" rx="2.5" fill="#F1F5F9" stroke="#64748B" stroke-width="0.7"/><text x="${t.x + 15}" y="${ry + 10.5}" text-anchor="middle" font-size="7.3" font-weight="700" fill="#475569">UQ</text>`;
        } else if (c.badge === 'LR') {
          badgeSvg = `<rect x="${t.x + 6}" y="${ry + 2.5}" width="18" height="11" rx="2.5" fill="#F0FDFA" stroke="#0F766E" stroke-width="0.7" stroke-dasharray="2 1"/><text x="${t.x + 15}" y="${ry + 10.5}" text-anchor="middle" font-size="7.3" font-weight="700" fill="#0F766E">LR</text>`;
        }
        const weight = c.badge === 'PK' ? '700' : '500';
        return `
          <rect x="${t.x + 1}" y="${ry}" width="${t.w - 2}" height="${ROW_H}" fill="${bg}"/>
          ${badgeSvg}
          <text x="${t.x + 28}" y="${ry + 11.2}" font-size="9.4" font-weight="${weight}" fill="#0F172A">${escXml(c.name)}</text>
          <text x="${t.x + t.w - 8}" y="${ry + 11.2}" text-anchor="end" font-size="8.6" fill="#64748B">${escXml(c.dtype)}</text>
        `;
      })
      .join('\n');

    svgParts.push(`
      <g>
        <rect x="${t.x}" y="${t.y}" width="${t.w}" height="${t.h}" rx="6" fill="#FFFFFF" stroke="${t.color}" stroke-width="1.35"/>
        <rect x="${t.x}" y="${t.y}" width="${t.w}" height="${HDR_H}" rx="6" fill="${t.color}"/>
        <rect x="${t.x}" y="${t.y + 14}" width="${t.w}" height="12" fill="${t.color}"/>
        <text x="${t.x + 10}" y="${t.y + 17}" font-size="11" font-weight="700" fill="#FFFFFF">${escXml(t.tbl)}</text>
        <text x="${t.x + t.w - 8}" y="${t.y + 16.5}" text-anchor="end" font-size="8.8" fill="#E2E8F0">${t.cols.length} ${isVi ? 'cột' : 'cols'}</text>
        ${rowsSvg}
        <rect x="${t.x}" y="${t.y}" width="${t.w}" height="${t.h}" rx="6" fill="none" stroke="${t.color}" stroke-width="1.35"/>
      </g>
    `);
  }

  const rels = [];
  const u = tables['auth_svc.users'];
  const oa = tables['auth_svc.user_oauth_identities'];
  const ev = tables['auth_svc.email_verification_tokens'];
  rels.push(orthoPath(
    [[u.x + u.w, u.colY.id], [416, u.colY.id], [416, oa.colY.user_id], [oa.x, oa.colY.user_id]],
    { stroke: '#1E3A5F', width: 1.7, oneEnd: 'start', manyEnd: 'end', label: '1 : N (FK)', labelPos: [416, 148] },
  ));
  rels.push(orthoPath(
    [[u.x + u.w, u.colY.id], [416, u.colY.id], [416, ev.colY.user_id], [ev.x, ev.colY.user_id]],
    { stroke: '#1E3A5F', width: 1.7, oneEnd: 'start', manyEnd: 'end', label: '1 : N (FK)', labelPos: [416, 336] },
  ));

  const dom = tables['content_svc.domains'];
  const bp = tables['content_svc.se_goal_blueprints'];
  const dcm = tables['content_svc.domain_concept_map'];
  const dq = tables['content_svc.depth_questions'];
  const gr = tables['content_svc.grading_rubrics'];
  const cc = tables['content_svc.code_challenges'];

  rels.push(orthoPath(
    [[dom.x + dom.w, dom.colY.slug], [1534, dom.colY.slug], [1534, bp.colY.primary_domain_slug], [bp.x, bp.colY.primary_domain_slug]],
    { stroke: '#1D4ED8', width: 1.4, dashed: true, oneEnd: 'start', manyEnd: 'end' },
  ));
  rels.push(orthoPath(
    [[dom.x + 170, dom.y + dom.h], [dom.x + 170, 354], [2040, 354], [2040, dcm.y + dcm.h]],
    { stroke: '#1D4ED8', width: 1.8, oneEnd: 'start', manyEnd: 'end', label: isVi ? '1 : N (FK: linh_vuc_slug)' : '1 : N (Physical FK: domain_slug)', labelPos: [1704, 354] },
  ));
  rels.push(orthoPath(
    [[dcm.x + 70, dcm.y + dcm.h], [dcm.x + 70, 376], [1365, 376], [1365, dq.y]],
    { stroke: '#1D4ED8', width: 1.4, dashed: true, oneEnd: 'start', manyEnd: 'end', label: isVi ? '1 : N (khai_niem_slug)' : '1 : N (concept_slug)', labelPos: [1534, 376] },
  ));
  rels.push(orthoPath(
    [[dcm.x + 215, dcm.y + dcm.h], [dcm.x + 215, cc.y]],
    { stroke: '#1D4ED8', width: 1.4, dashed: true, oneEnd: 'start', manyEnd: 'end', label: '1 : N', labelPos: [dcm.x + 215, 368] },
  ));
  rels.push(orthoPath(
    [[dq.x + dq.w, dq.colY.id], [1534, dq.colY.id], [1534, gr.colY.question_id], [gr.x, gr.colY.question_id]],
    { stroke: '#1D4ED8', width: 1.8, oneEnd: 'both', label: '1:1 FK', labelPos: [1534, 412] },
  ));

  const ulp = tables['assess_svc.user_learning_paths'];
  const unc = tables['assess_svc.user_node_competency'];
  const ses = tables['assess_svc.assessment_sessions'];
  const att = tables['assess_svc.attempt_records'];
  rels.push(orthoPath(
    [[ses.x + ses.w, ses.colY.id], [362, ses.colY.id], [362, att.colY.session_id], [att.x, att.colY.session_id]],
    { stroke: '#0F766E', width: 1.5, dashed: true, oneEnd: 'start', manyEnd: 'end', label: '1:N', labelPos: [362, 1082] },
  ));
  rels.push(orthoPath(
    [[ses.x + 178, ses.y], [ses.x + 178, 1022], [869, 1022], [869, unc.y + unc.h]],
    { stroke: '#0F766E', width: 1.5, dashed: true, manyEnd: 'start', oneEnd: 'end', label: isVi ? 'N : 1 (cập nhật năng lực)' : 'N : 1 (updates competency)', labelPos: [540, 1022] },
  ));
  rels.push(orthoPath(
    [[ulp.x + ulp.w, ulp.colY.domain_slug], [700, ulp.colY.domain_slug], [700, unc.colY.concept_slug], [unc.x, unc.colY.concept_slug]],
    { stroke: '#0F766E', width: 1.4, dashed: true, oneEnd: 'start', manyEnd: 'end' },
  ));

  const mr = tables['rec_ai_svc.model_registry'];
  const oer = tables['rec_ai_svc.online_eval_runs'];
  const rl = tables['rec_ai_svc.recommendation_logs'];
  const buf = tables['rec_ai_svc.rl_experience_buffer'];
  rels.push(orthoPath(
    [[mr.x + mr.w, mr.colY.id], [1534, mr.colY.id], [1534, oer.colY.candidate_model_id], [oer.x, oer.colY.candidate_model_id]],
    { stroke: '#4F46E5', width: 1.8, oneEnd: 'start', manyEnd: 'end', label: '1:N FK', labelPos: [1534, 836] },
  ));
  rels.push(orthoPath(
    [[mr.x + 48, mr.y + mr.h], [mr.x + 48, rl.y]],
    { stroke: '#4F46E5', width: 1.4, dashed: true, oneEnd: 'start', manyEnd: 'end', label: 'checkpoint_sha256', labelPos: [mr.x + 86, 1086] },
  ));
  rels.push(orthoPath(
    [[rl.x + rl.w, rl.colY.behavior_prob], [1534, rl.colY.behavior_prob], [1534, buf.colY.behavior_prob], [buf.x, buf.colY.behavior_prob]],
    { stroke: '#4F46E5', width: 1.4, dashed: true, oneEnd: 'start', manyEnd: 'end' },
  ));

  svgParts.push(rels.join('\n'));

  const legendTitle = isVi ? 'CHÚ GIẢI ERD:' : 'ERD LEGEND:';
  const lblPk = isVi ? 'Khóa chính' : 'Primary Key';
  const lblFk = isVi ? 'Khóa ngoại vật lý' : 'Physical Foreign Key';
  const lblLr = isVi ? 'Tham chiếu logic' : 'Logical Reference';
  const lblUq = isVi ? 'Duy nhất (? = NULL)' : 'Unique (? = Nullable)';
  const lblSolid = isVi ? 'Nét liền: Quan hệ vật lý (1:1 / 1:N)' : 'Solid: Physical FK (1:1 / 1:N)';
  const lblDashed = isVi ? 'Nét đứt: Tham chiếu logic' : 'Dashed: Logical Reference';

  svgParts.push(`
    <rect x="24" y="1476" width="${W - 48}" height="48" rx="8" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1.2"/>
    <text x="44" y="1504" font-size="11.5" font-weight="700" fill="#0F172A">${escXml(legendTitle)}</text>

    <rect x="220" y="1493" width="24" height="14" rx="2.5" fill="#FEF3C7" stroke="#D97706" stroke-width="0.9"/>
    <text x="232" y="1503.5" text-anchor="middle" font-size="8.2" font-weight="700" fill="#B45309">PK</text>
    <text x="252" y="1504" font-size="11" fill="#334155">${escXml(lblPk)}</text>

    <rect x="430" y="1493" width="24" height="14" rx="2.5" fill="#DBEAFE" stroke="#1D4ED8" stroke-width="0.9"/>
    <text x="442" y="1503.5" text-anchor="middle" font-size="8.2" font-weight="700" fill="#1E40AF">FK</text>
    <text x="462" y="1504" font-size="11" fill="#334155">${escXml(lblFk)}</text>

    <rect x="700" y="1493" width="24" height="14" rx="2.5" fill="#F0FDFA" stroke="#0F766E" stroke-width="0.9" stroke-dasharray="2 1"/>
    <text x="712" y="1503.5" text-anchor="middle" font-size="8.2" font-weight="700" fill="#0F766E">LR</text>
    <text x="732" y="1504" font-size="11" fill="#334155">${escXml(lblLr)}</text>

    <rect x="965" y="1493" width="24" height="14" rx="2.5" fill="#F1F5F9" stroke="#64748B" stroke-width="0.9"/>
    <text x="977" y="1503.5" text-anchor="middle" font-size="8.2" font-weight="700" fill="#475569">UQ</text>
    <text x="997" y="1504" font-size="11" fill="#334155">${escXml(lblUq)}</text>

    <line x1="1290" y1="1500" x2="1342" y2="1500" stroke="#1E3A5F" stroke-width="2"/>
    <text x="1352" y="1504" font-size="11" fill="#334155">${escXml(lblSolid)}</text>

    <line x1="1740" y1="1500" x2="1792" y2="1500" stroke="#0F766E" stroke-width="1.8" stroke-dasharray="6 4"/>
    <text x="1802" y="1504" font-size="11" fill="#334155">${escXml(lblDashed)}</text>
  `);

  return {
    width: W,
    height: H,
    svg: `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="'DejaVu Sans', Arial, sans-serif">\n${svgParts.join('\n')}\n</svg>`,
  };
}

function findChromiumExecutable() {
  const home = process.env.HOME || '/home/diepvanhieu';
  const cacheDir = path.join(home, '.cache', 'ms-playwright');
  if (!fs.existsSync(cacheDir)) return undefined;
  const dirs = fs.readdirSync(cacheDir).sort().reverse();
  for (const d of dirs) {
    if (d.startsWith('chromium-')) {
      const candidate = path.join(cacheDir, d, 'chrome-linux64', 'chrome');
      if (fs.existsSync(candidate)) return candidate;
    }
    if (d.startsWith('chromium_headless_shell-')) {
      const candidate = path.join(cacheDir, d, 'chrome-headless-shell-linux64', 'chrome-headless-shell');
      if (fs.existsSync(candidate)) return candidate;
    }
  }
  return undefined;
}

async function renderPng(browser, svg, width, height, outPath) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 2 });
  await page.setContent(
    `<!DOCTYPE html><html><body style="margin:0;padding:0;background:#fff;overflow:hidden;">${svg}</body></html>`,
    { waitUntil: 'load' },
  );
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  await page.screenshot({ path: outPath, type: 'png' });
  await page.close();
  console.log('Rendered ERD PNG:', outPath, `${width}x${height}@2x`);
}

async function main() {
  const snapshot = JSON.parse(fs.readFileSync(SNAPSHOT_PATH, 'utf-8'));

  const dbmlEn = generateDbml(snapshot, 'en');
  const dbmlVi = generateDbml(snapshot, 'vi');
  fs.mkdirSync(path.dirname(DBML_EN_PATH), { recursive: true });
  fs.writeFileSync(DBML_EN_PATH, dbmlEn, 'utf-8');
  fs.writeFileSync(DBML_VI_PATH, dbmlVi, 'utf-8');
  console.log('Generated DBML EN:', DBML_EN_PATH, `(${dbmlEn.split('\n').length} lines)`);
  console.log('Generated DBML VI:', DBML_VI_PATH, `(${dbmlVi.split('\n').length} lines)`);

  const executablePath = findChromiumExecutable();
  const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });
  try {
    const erdVi = buildErdSvg(snapshot, 'vi');
    await renderPng(browser, erdVi.svg, erdVi.width, erdVi.height, PNG_VI_PATH);
    const erdEn = buildErdSvg(snapshot, 'en');
    await renderPng(browser, erdEn.svg, erdEn.width, erdEn.height, PNG_EN_PATH);
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
