"""BA Command Center — FastAPI Backend

Run with: uvicorn ai_agent.main:app --reload
from the project root directory.
"""

import json
import traceback
from datetime import datetime, timedelta
from pathlib import Path
from typing import Optional, List

from fastapi import FastAPI, File, HTTPException, UploadFile, Depends, status
from fastapi.security import OAuth2PasswordRequestForm
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
from sqlalchemy.orm import Session

from ai_agent.config import PROJECT_ROOT
from ai_agent import models, database, auth
from ai_agent.agents import (
    requirement_agent,
    meeting_agent,
    jira_agent,
    gap_agent,
    action_agent,
    minutes_agent,
    process_agent,
    roi_agent,
    risk_agent,
    glossary_agent,
    testcase_agent,
    orchestrator,
)
from ai_agent.rtm import rtm_engine

# Create database tables
models.Base.metadata.create_all(bind=database.engine)

def _init_demo_users():
    """Seed default demo accounts into DB if not present."""
    db = database.SessionLocal()
    try:
        demo_accounts = [
            ("analyst", "demo123"),
            ("admin", "admin123")
        ]
        for username, password in demo_accounts:
            existing = db.query(models.User).filter(models.User.username == username).first()
            if not existing:
                hashed = auth.get_password_hash(password)
                db.add(models.User(username=username, hashed_password=hashed))
        db.commit()
    except Exception as e:
        print(f"Demo user seeding warning: {e}")
        db.rollback()
    finally:
        db.close()

_init_demo_users()

# ── App ──────────────────────────────────────────────────────────────
app = FastAPI(
    title="BA Command Center API",
    description="AI-powered Business Analyst workflow assistant",
    version="3.0.0",
)

# ── CORS ─────────────────────────────────────────────────────────────
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ── Request Models ───────────────────────────────────────────────────
class UserCreate(BaseModel):
    username: str
    password: str

class TextInput(BaseModel):
    text: str


class MeetingInput(BaseModel):
    text: str
    topic: Optional[str] = ""
    attendees: Optional[str] = ""


class GapInput(BaseModel):
    as_is: str
    to_be: str


class SaveInput(BaseModel):
    agent: str
    result: dict
    filename: Optional[str] = ""

# ── Helper ───────────────────────────────────────────────────────────
def _result_to_markdown(agent_key: str, result: dict) -> str:
    """Convert a result dict to readable Markdown."""
    lines = [f"# BA Command Center — {agent_key.replace('-', ' ').title()}\n"]
    lines.append(f"_Generated: {datetime.utcnow().isoformat()}_\n")

    if agent_key == "requirements":
        lines.append("## User Stories\n")
        for s in result.get("userStories", []):
            lines.append(f"### {s.get('id', '')}")
            lines.append(f"**As a** {s.get('role', 'user')}, **I want** {s.get('want', '')}, **so that** {s.get('benefit', '')}\n")
        lines.append("## Acceptance Criteria\n")
        for ac in result.get("acceptanceCriteria", []):
            lines.append(f"- **{ac.get('storyId', '')}**: Given {ac.get('given', '')} | When {ac.get('when', '')} | Then {ac.get('then', '')}")
        lines.append("\n## Ambiguities\n")
        for a in result.get("ambiguities", []):
            lines.append(f"- ⚠️ {a}")
        lines.append("\n## Assumptions\n")
        for a in result.get("assumptions", []):
            lines.append(f"- 💡 {a}")
        lines.append("\n## Edge Cases\n")
        for e in result.get("edgeCases", []):
            lines.append(f"- 🔄 {e}")

    elif agent_key == "meeting-prep":
        lines.append(f"## Meeting: {result.get('meetingTopic', '')}\n")
        lines.append(f"**Duration:** {result.get('duration', '')}  ")
        lines.append(f"**Attendees:** {', '.join(result.get('attendeeList', []))}\n")
        lines.append("## Agenda\n")
        for a in result.get("agenda", []):
            lines.append(f"| {a.get('time', '')} | {a.get('item', '')} | {a.get('desc', '')} |")
        lines.append("\n## Questions\n")
        for cat, qs in result.get("questions", {}).items():
            lines.append(f"### {cat.title()}")
            for q in qs:
                lines.append(f"- {q}")
        lines.append("\n## Risks\n")
        for r in result.get("risks", []):
            lines.append(f"- **{r.get('type', '')}**: {r.get('desc', '')}")
        lines.append("\n## Checklist\n")
        for c in result.get("checklist", []):
            lines.append(f"- [ ] {c}")

    elif agent_key == "jira":
        lines.append(f"## {result.get('title', '')}\n")
        lines.append(f"**User Story:** {result.get('userStory', '')}\n")
        lines.append(f"**Story Points:** {result.get('storyPoints', {}).get('points', '?')} — {result.get('storyPoints', {}).get('reasoning', '')}\n")
        lines.append(f"**Labels:** {', '.join(result.get('labels', []))}\n")
        lines.append("### Acceptance Criteria\n")
        for ac in result.get("acceptanceCriteria", []):
            lines.append(f"- **AC-{ac.get('id', '')}**: Given {ac.get('given', '')} | When {ac.get('when', '')} | Then {ac.get('then', '')}")
        lines.append("\n### Dependencies\n")
        for d in result.get("dependencies", []):
            lines.append(f"- {d}")
        lines.append("\n### Definition of Done\n")
        for d in result.get("definitionOfDone", []):
            lines.append(f"- [ ] {d}")

    elif agent_key == "gap-analysis":
        lines.append(f"**As-Is items:** {result.get('asIsCount', 0)} | **To-Be items:** {result.get('toBeCount', 0)}\n")
        lines.append("## Gaps\n")
        for g in result.get("gaps", []):
            lines.append(f"- **[{g.get('severity', '')}] {g.get('type', '')}**: {g.get('item', '')} — {g.get('desc', '')}")
        lines.append("\n## Conflicts\n")
        for c in result.get("conflicts", []):
            lines.append(f"- As-Is: {c.get('asIs', '')} → To-Be: {c.get('toBe', '')} — {c.get('desc', '')}")
        lines.append("\n## Recommendations\n")
        for r in result.get("recommendations", []):
            lines.append(f"- **[{r.get('priority', '')}]** {r.get('action', '')} (Effort: {r.get('effort', '')})")
        lines.append("\n## Impact\n")
        lines.append("### Business")
        for i in result.get("impact", {}).get("business", []):
            lines.append(f"- {i}")
        lines.append("### Technical")
        for i in result.get("impact", {}).get("technical", []):
            lines.append(f"- {i}")

    elif agent_key == "action-items":
        lines.append(f"## Summary\n{result.get('summary', '')}\n")
        lines.append("## Decisions\n")
        for d in result.get("decisions", []):
            lines.append(f"- ✅ {d}")
        lines.append("\n## Action Items\n")
        lines.append("| # | Task | Owner | Deadline |")
        lines.append("|---|------|-------|----------|")
        for i, a in enumerate(result.get("actionItems", []), 1):
            lines.append(f"| {i} | {a.get('task', '')} | {a.get('owner', 'TBD')} | {a.get('deadline', 'TBD')} |")
        lines.append("\n## Open Questions\n")
        for q in result.get("openQuestions", []):
            lines.append(f"- ❓ {q}")
        lines.append("\n## Risks\n")
        for r in result.get("risks", []):
            lines.append(f"- ⚠️ {r}")

    else:
        lines.append(f"```json\n{json.dumps(result, indent=2)}\n```")

    return "\n".join(lines)


def _save_output_to_db(agent_key: str, result: dict, user: models.User, db: Session, filename: str = "") -> dict:
    ts = datetime.utcnow().strftime("%Y%m%d_%H%M%S")
    base = filename or f"{agent_key}_{ts}"
    base = base.replace(" ", "_").replace("/", "_")
    
    md_content = _result_to_markdown(agent_key, result)
    
    db_output = models.AgentOutput(
        agent_key=agent_key,
        filename=base,
        raw_input=result.get("rawInput", ""),
        json_result=json.dumps(result, ensure_ascii=False),
        markdown_result=md_content,
        owner_id=user.id
    )
    db.add(db_output)
    db.commit()
    db.refresh(db_output)
    
    return {
        "saved": True,
        "id": db_output.id,
        "filename": db_output.filename
    }

# ── Auth Endpoints ───────────────────────────────────────────────────

@app.post("/api/register")
def register_user(user: UserCreate, db: Session = Depends(database.get_db)):
    db_user = db.query(models.User).filter(models.User.username == user.username).first()
    if db_user:
        raise HTTPException(status_code=400, detail="Username already registered")
    
    hashed_password = auth.get_password_hash(user.password)
    db_user = models.User(username=user.username, hashed_password=hashed_password)
    db.add(db_user)
    db.commit()
    db.refresh(db_user)
    return {"message": "User created successfully"}

@app.post("/api/login")
def login_for_access_token(form_data: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(database.get_db)):
    user = db.query(models.User).filter(models.User.username == form_data.username).first()
    if not user or not auth.verify_password(form_data.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect username or password",
            headers={"WWW-Authenticate": "Bearer"},
        )
    access_token_expires = timedelta(minutes=auth.ACCESS_TOKEN_EXPIRE_MINUTES)
    access_token = auth.create_access_token(
        data={"sub": user.username}, expires_delta=access_token_expires
    )
    return {"access_token": access_token, "token_type": "bearer"}

@app.get("/api/me")
def read_users_me(current_user: models.User = Depends(auth.get_current_user)):
    return {"username": current_user.username}

# ── API Endpoints ────────────────────────────────────────────────────

@app.post("/api/detect-intent")
async def detect_intent(body: TextInput, current_user: models.User = Depends(auth.get_current_user)):
    try:
        result = orchestrator.detect_intent(body.text)
        return JSONResponse(content=result)
    except Exception as e:
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/api/requirements")
async def process_requirements(body: TextInput, db: Session = Depends(database.get_db), current_user: models.User = Depends(auth.get_current_user)):
    try:
        result = requirement_agent.process(body.text)
        save_info = _save_output_to_db("requirements", result, current_user, db)
        result["_saveInfo"] = save_info
        return JSONResponse(content=result)
    except Exception as e:
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/api/meeting-prep")
async def process_meeting_prep(body: MeetingInput, db: Session = Depends(database.get_db), current_user: models.User = Depends(auth.get_current_user)):
    try:
        result = meeting_agent.process(body.text, body.topic, body.attendees)
        save_info = _save_output_to_db("meeting-prep", result, current_user, db)
        result["_saveInfo"] = save_info
        return JSONResponse(content=result)
    except Exception as e:
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/api/jira")
async def process_jira(body: TextInput, db: Session = Depends(database.get_db), current_user: models.User = Depends(auth.get_current_user)):
    try:
        result = jira_agent.process(body.text)
        save_info = _save_output_to_db("jira", result, current_user, db)
        result["_saveInfo"] = save_info
        return JSONResponse(content=result)
    except Exception as e:
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/api/gap-analysis")
async def process_gap_analysis(body: GapInput, db: Session = Depends(database.get_db), current_user: models.User = Depends(auth.get_current_user)):
    try:
        result = gap_agent.process(body.as_is, body.to_be)
        save_info = _save_output_to_db("gap-analysis", result, current_user, db)
        result["_saveInfo"] = save_info
        return JSONResponse(content=result)
    except Exception as e:
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/api/action-items")
async def process_action_items(body: TextInput, db: Session = Depends(database.get_db), current_user: models.User = Depends(auth.get_current_user)):
    try:
        result = action_agent.process(body.text)
        save_info = _save_output_to_db("action-items", result, current_user, db)
        result["_saveInfo"] = save_info
        return JSONResponse(content=result)
    except Exception as e:
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/api/minutes")
async def process_minutes(body: TextInput, db: Session = Depends(database.get_db), current_user: models.User = Depends(auth.get_current_user)):
    try:
        result = minutes_agent.process(body.text)
        save_info = _save_output_to_db("minutes", result, current_user, db)
        result["_saveInfo"] = save_info
        return JSONResponse(content=result)
    except Exception as e:
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/api/process-model")
async def process_workflow(body: TextInput, db: Session = Depends(database.get_db), current_user: models.User = Depends(auth.get_current_user)):
    try:
        result = process_agent.process(body.text)
        save_info = _save_output_to_db("process-model", result, current_user, db)
        result["_saveInfo"] = save_info
        return JSONResponse(content=result)
    except Exception as e:
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/api/business-case")
async def process_business_case(body: TextInput, db: Session = Depends(database.get_db), current_user: models.User = Depends(auth.get_current_user)):
    try:
        result = roi_agent.process(body.text)
        save_info = _save_output_to_db("business-case", result, current_user, db)
        result["_saveInfo"] = save_info
        return JSONResponse(content=result)
    except Exception as e:
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/api/risk-log")
async def process_risk_log(body: TextInput, db: Session = Depends(database.get_db), current_user: models.User = Depends(auth.get_current_user)):
    try:
        result = risk_agent.process(body.text)
        save_info = _save_output_to_db("risk-log", result, current_user, db)
        result["_saveInfo"] = save_info
        return JSONResponse(content=result)
    except Exception as e:
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/api/glossary")
async def process_glossary(body: TextInput, db: Session = Depends(database.get_db), current_user: models.User = Depends(auth.get_current_user)):
    try:
        result = glossary_agent.process(body.text)
        save_info = _save_output_to_db("glossary", result, current_user, db)
        result["_saveInfo"] = save_info
        return JSONResponse(content=result)
    except Exception as e:
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/api/test-cases")
async def process_test_cases(body: TextInput, db: Session = Depends(database.get_db), current_user: models.User = Depends(auth.get_current_user)):
    try:
        result = testcase_agent.process(body.text)
        save_info = _save_output_to_db("test-cases", result, current_user, db)
        result["_saveInfo"] = save_info
        return JSONResponse(content=result)
    except Exception as e:
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/api/rtm")
async def get_requirements_traceability_matrix(current_user: models.User = Depends(auth.get_current_user)):
    return JSONResponse(content=rtm_engine.get_rtm())


@app.post("/api/upload")
async def upload_file(file: UploadFile = File(...), current_user: models.User = Depends(auth.get_current_user)):
    if not file.filename:
        raise HTTPException(status_code=400, detail="No file provided")

    ext = Path(file.filename).suffix.lower()
    if ext not in (".txt", ".docx", ".md"):
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file type: {ext}. Use .txt, .md, or .docx",
        )

    content = await file.read()

    if ext in (".txt", ".md"):
        text = content.decode("utf-8", errors="replace")
    elif ext == ".docx":
        import zipfile
        import io
        import re as re_mod
        try:
            with zipfile.ZipFile(io.BytesIO(content)) as z:
                xml = z.read("word/document.xml").decode("utf-8")
                text = re_mod.sub(r"<[^>]+>", " ", xml)
                text = re_mod.sub(r"\s+", " ", text).strip()
        except Exception:
            raise HTTPException(status_code=400, detail="Failed to parse .docx file")
    else:
        text = content.decode("utf-8", errors="replace")

    return JSONResponse(content={"text": text, "filename": file.filename})


@app.get("/api/saved-files")
async def list_saved_files(db: Session = Depends(database.get_db), current_user: models.User = Depends(auth.get_current_user)):
    """List all saved output files for the current user."""
    outputs = db.query(models.AgentOutput).filter(models.AgentOutput.owner_id == current_user.id).order_by(models.AgentOutput.created_at.desc()).all()
    
    files = {
        "requirements": [],
        "meeting-prep": [],
        "jira": [],
        "gap-analysis": [],
        "action-items": []
    }
    
    for output in outputs:
        if output.agent_key in files:
            files[output.agent_key].append({
                "id": output.id,
                "name": output.filename,
                "modified": output.created_at.isoformat(),
            })
            
    return JSONResponse(content=files)


@app.get("/api/saved-files/{file_id}")
async def get_saved_file(file_id: int, db: Session = Depends(database.get_db), current_user: models.User = Depends(auth.get_current_user)):
    """Get contents of a saved file from DB."""
    output = db.query(models.AgentOutput).filter(models.AgentOutput.id == file_id, models.AgentOutput.owner_id == current_user.id).first()
    if not output:
        raise HTTPException(status_code=404, detail="File not found")
        
    return JSONResponse(content={
        "id": output.id,
        "filename": output.filename,
        "agent_key": output.agent_key,
        "json_result": json.loads(output.json_result),
        "markdown_result": output.markdown_result
    })

@app.post("/api/save")
async def save_output(body: SaveInput, db: Session = Depends(database.get_db), current_user: models.User = Depends(auth.get_current_user)):
    """Manually save a result to the DB."""
    try:
        save_info = _save_output_to_db(body.agent, body.result, current_user, db, body.filename)
        return JSONResponse(content=save_info)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/api/health")
async def health_check():
    """Health check endpoint."""
    from ai_agent.config import ANTHROPIC_API_KEY
    return {
        "status": "ok",
        "api_key_configured": bool(ANTHROPIC_API_KEY) and ANTHROPIC_API_KEY != "your_anthropic_api_key_here",
        "version": "3.0.0",
        "db": "connected"
    }


# ── Serve Frontend Static Files ─────────────────────────────────────
frontend_dir = PROJECT_ROOT / "frontend"
if frontend_dir.exists():
    @app.get("/")
    async def serve_index():
        return FileResponse(frontend_dir / "index.html")

    app.mount("/", StaticFiles(directory=str(frontend_dir)), name="static")
