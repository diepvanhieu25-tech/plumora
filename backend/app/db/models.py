"""Central ORM metadata registry re-exporting all bounded-context models & DB session helpers."""

from __future__ import annotations

from app.db.base import Base
from app.db.session import DbSession, SessionLocal, engine, get_db
from app.modules.assessment.models import (
    AssessmentSessionModel,
    AttemptRecordModel,
    LearnerDiscoveryProfileModel,
    UserLearningPathModel,
    UserNodeCompetencyModel,
    UserNotificationModel,
)
from app.modules.auth.models import (
    EmailVerificationTokenModel,
    UserModel,
    UserOAuthIdentityModel,
)
from app.modules.content.models import (
    CodeChallengeModel,
    DepthQuestionModel,
    DomainConceptMapModel,
    DomainModel,
    GradingRubricModel,
    SeGoalBlueprintModel,
)
from app.modules.recommendation.models import (
    BackOfficeNotificationModel,
    LlmUsageLogModel,
    ModelRegistryModel,
    OnlineEvalRunModel,
    OnlineRlJobModel,
    RecommendationLogModel,
    RlExperienceBufferModel,
)
from app.shared.events.models import ConsumedEventModel, OutboxEventModel

__all__ = [
    "AssessmentSessionModel",
    "AttemptRecordModel",
    "BackOfficeNotificationModel",
    "Base",
    "CodeChallengeModel",
    "ConsumedEventModel",
    "DbSession",
    "DepthQuestionModel",
    "DomainConceptMapModel",
    "DomainModel",
    "EmailVerificationTokenModel",
    "GradingRubricModel",
    "LearnerDiscoveryProfileModel",
    "LlmUsageLogModel",
    "ModelRegistryModel",
    "OnlineEvalRunModel",
    "OnlineRlJobModel",
    "OutboxEventModel",
    "RecommendationLogModel",
    "RlExperienceBufferModel",
    "SeGoalBlueprintModel",
    "SessionLocal",
    "UserLearningPathModel",
    "UserModel",
    "UserNodeCompetencyModel",
    "UserNotificationModel",
    "UserOAuthIdentityModel",
    "engine",
    "get_db",
]
