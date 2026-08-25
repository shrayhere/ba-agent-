"""Orchestrator — detects user intent and routes to the appropriate agent."""

from ai_agent.integrations.llm_client import call_llm_json

SYSTEM_PROMPT = """You are an intent detection system for a Business Analyst tool. Given user input text, determine which BA agent should handle it.

Available agents:
1. "requirements" — For raw client notes, feature requests, user needs, system requirements
2. "meeting-prep" — For upcoming meetings, agenda preparation, stakeholder discussions
3. "jira" — For feature descriptions that need to become JIRA tickets/user stories
4. "gap-analysis" — For comparing current vs desired state, migration planning
5. "action-items" — For meeting notes/transcripts that need decision/action extraction

You MUST respond with ONLY valid JSON — no markdown, no explanation:
{
  "agent": "requirements",
  "confidence": 0.85,
  "reasoning": "Brief explanation of why this agent was chosen"
}

Rules:
- Choose the MOST appropriate agent based on the content
- Confidence should be between 0.0 and 1.0
- If the text contains meeting notes with decisions → action-items
- If the text describes a feature to build → jira
- If the text mentions upcoming meetings → meeting-prep
- If the text compares current vs future states → gap-analysis
- If the text has raw client notes or requirements → requirements
- Default to "requirements" if truly ambiguous
"""


def detect_intent(text: str) -> dict:
    """Detect which agent should handle the given text."""
    result = call_llm_json(SYSTEM_PROMPT, text)
    return result
