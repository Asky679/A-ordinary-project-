from typing import Any

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

from .config import settings
from .diagnosis_graph import DiagnosisAgent, api_authorization as diagnosis_api_authorization
from .graph import InterviewAgent
from .job_graph import JobRecommendationAgent
from .job_tools import api_authorization as job_api_authorization
from .match_graph import MatchAgent
from .tools import get_context, set_context

app = FastAPI(title="CareerNav LangGraph Agent Service", version="1.1.0")
agent = InterviewAgent()
job_agent = JobRecommendationAgent()
diagnosis_agent = DiagnosisAgent()
match_agent = MatchAgent()


class StartRequest(BaseModel):
    sessionId: str
    resume: dict[str, Any] = Field(default_factory=dict)
    job: dict[str, Any] = Field(default_factory=dict)
    difficulty: str = "标准"
    interviewMode: str = "综合面"
    projectEvidence: dict[str, Any] = Field(default_factory=dict)
    jobBlueprint: dict[str, Any] = Field(default_factory=dict)
    storyBank: list[dict[str, Any]] = Field(default_factory=list)
    interviewPlan: list[str] = Field(default_factory=list)


class AnswerRequest(BaseModel):
    answer: str
    expectedRound: int | None = None
    interviewMode: str | None = None
    resume: dict[str, Any] | None = None
    job: dict[str, Any] | None = None
    projectEvidence: dict[str, Any] | None = None
    jobBlueprint: dict[str, Any] | None = None


class UndoRequest(BaseModel):
    expectedRound: int | None = None
    expectedDone: bool | None = None


def ensure_interview_state(context: dict[str, Any], expected_round: int | None, expected_done: bool) -> None:
    if expected_round is None:
        return
    if (not context.get("interview_plan") or context.get("round") != expected_round
            or bool(context.get("done")) != expected_done):
        raise HTTPException(status_code=409, detail="interview state does not match the saved round")


class JobAgentRequest(BaseModel):
    resumeId: int
    city: str = ""
    excludedCities: str = ""
    limit: int = 8
    authorization: str = ""


class DiagnosisAgentRequest(BaseModel):
    resumeId: int
    jobId: int | None = None
    authorization: str = ""


class MatchRequest(BaseModel):
    resume: dict[str, Any] = Field(default_factory=dict)
    jobs: list[dict[str, Any]] = Field(default_factory=list)


@app.get("/health")
def health() -> dict[str, Any]:
    return {"status": "ok", **agent.status(), "jobAgent": job_agent.status(), "diagnosisAgent": diagnosis_agent.status(), "matchAgent": match_agent.status()}


@app.post("/v1/interviews/start")
def start(request: StartRequest) -> dict[str, Any]:
    return agent.start(
        request.sessionId, request.resume, request.job, request.difficulty,
        request.interviewMode, request.projectEvidence, request.jobBlueprint,
        request.storyBank, request.interviewPlan or None,
    )


@app.post("/v1/interviews/{session_id}/answer")
def answer(session_id: str, request: AnswerRequest) -> dict[str, Any]:
    if not request.answer.strip():
        raise HTTPException(status_code=400, detail="answer cannot be empty")
    current = get_context(session_id)
    ensure_interview_state(current, request.expectedRound, False)
    if request.interviewMode or request.resume or request.job or request.projectEvidence or request.jobBlueprint:
        current.update({
            "interview_mode": request.interviewMode or current.get("interview_mode") or "综合面",
            "resume": request.resume or current.get("resume") or {},
            "job": request.job or current.get("job") or {},
            "project_evidence": request.projectEvidence or current.get("project_evidence") or {},
            "job_blueprint": request.jobBlueprint or current.get("job_blueprint") or {},
        })
        set_context(session_id, current)
    return agent.answer(session_id, request.answer)


@app.post("/v1/interviews/{session_id}/undo")
def undo(session_id: str, request: UndoRequest | None = None) -> dict[str, Any]:
    if request is not None:
        ensure_interview_state(get_context(session_id), request.expectedRound, bool(request.expectedDone))
    try:
        return agent.undo(session_id)
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc


@app.get("/v1/interviews/{session_id}")
def snapshot(session_id: str) -> dict[str, Any]:
    return agent.snapshot(session_id)


@app.post("/v1/diagnosis/agent")
def diagnose_jobs(request: JobAgentRequest) -> dict[str, Any]:
    """简历诊断岗位推荐 Agent：读简历 -> 语义召回 -> 算法精排 -> 反思重试 -> 输出报告。

    每个岗位的匹配分都来自 Java 侧的加权算法，模型只负责理解简历和组织结论。
    """
    if request.resumeId is None or request.resumeId <= 0:
        raise HTTPException(status_code=400, detail="resumeId is required")
    with job_api_authorization(request.authorization):
        return job_agent.run(request.resumeId, request.city, request.excludedCities, request.limit)


@app.post("/v1/diagnosis/analyze")
def analyze_diagnosis(request: DiagnosisAgentRequest) -> dict[str, Any]:
    """简历诊断 Agent：自主决定查哪些证据，返回增强后的诊断建议与工具调用轨迹。"""
    with diagnosis_api_authorization(request.authorization):
        return diagnosis_agent.analyze(request.resumeId, request.jobId)


@app.post("/v1/match/rerank")
def rerank_jobs(request: MatchRequest) -> dict[str, Any]:
    """岗位匹配 Agent：返回岗位受限权重和逐条证据，最终分由 Java 规则引擎计算。"""
    return match_agent.rerank(request.resume, request.jobs)

