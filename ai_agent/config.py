"""Configuration loader — reads .env and exposes settings."""

import os
from pathlib import Path
from dotenv import load_dotenv

# Load .env from project root (one level up from ai_agent/)
_env_path = Path(__file__).resolve().parent.parent / ".env"
load_dotenv(_env_path)

ANTHROPIC_API_KEY: str = os.getenv("ANTHROPIC_API_KEY", "")
LLM_MODEL: str = os.getenv("LLM_MODEL", "claude-sonnet-4-6")
LLM_MAX_TOKENS: int = int(os.getenv("LLM_MAX_TOKENS", "4096"))

import tempfile

# Output folders (relative to project root or tempdir for serverless)
PROJECT_ROOT = Path(__file__).resolve().parent.parent

if os.environ.get("VERCEL"):
    tmp_base = Path(tempfile.gettempdir())
    OUTPUT_DIRS = {
        "requirements": tmp_base / "Requirements",
        "meeting-prep": tmp_base / "Meetings",
        "jira": tmp_base / "Jira_Tickets",
        "gap-analysis": tmp_base / "Gap_Analysis",
        "action-items": tmp_base / "Action_Items",
    }
else:
    OUTPUT_DIRS = {
        "requirements": PROJECT_ROOT / "Requirements",
        "meeting-prep": PROJECT_ROOT / "Meetings",
        "jira": PROJECT_ROOT / "Jira_Tickets",
        "gap-analysis": PROJECT_ROOT / "Gap_Analysis",
        "action-items": PROJECT_ROOT / "Action_Items",
    }

# Ensure output dirs exist
for d in OUTPUT_DIRS.values():
    try:
        d.mkdir(parents=True, exist_ok=True)
    except OSError:
        pass

