# Business Analyst (BA) Command Center

An AI-powered BA Command Center web application featuring 5 specialized agents that assist with common Business Analyst tasks.

## Architecture

This project uses a separated frontend and backend architecture:

1. **Frontend:** Vanilla HTML/CSS/JS with a modern, glassmorphism UI.
2. **Backend:** FastAPI (Python) server handling routing and API requests.
3. **AI Integration:** Anthropic Claude (claude-sonnet-4-6) via `anthropic` SDK.
4. **File System:** Outputs are automatically saved as JSON and Markdown into categorized folders.

## Features & Agents

- **Smart Routing (Orchestrator):** Automatically detects the intent of pasted text and routes it to the correct agent.
- **Requirements Clarifier:** Extracts structured User Stories, Acceptance Criteria, Edge Cases, and Ambiguities from raw client notes.
- **Meeting Prep:** Generates an agenda, questions, risks, and a checklist based on a topic and attendees.
- **JIRA Ticket Drafter:** Converts a feature description into a complete JIRA ticket with story points, labels, and acceptance criteria.
- **Gap Analysis:** Compares an As-Is document against a To-Be document to identify gaps, conflicts, and recommendations.
- **Action Items Extractor:** Parses meeting transcripts/notes to extract decisions, action items, owners, and open questions.

## Setup Instructions

### 1. Requirements

- Python 3.10+
- Anthropic API Key

### 2. Environment Setup

From the root project folder (`agent/`), install the required Python packages:

```bash
pip install -r requirements.txt
```

### 3. API Key

Edit the `.env` file in the root directory and add your Anthropic API Key:

```env
ANTHROPIC_API_KEY=your_actual_key_here
LLM_MODEL=claude-sonnet-4-6
LLM_MAX_TOKENS=4096
```

### 4. Running the Application

Start the FastAPI backend server (which also serves the frontend):

```bash
uvicorn ai_agent.main:app --reload
```

The application will be available at: [http://localhost:8000](http://localhost:8000)

## Output Folders

When agents process input, they automatically generate a `.json` and `.md` file in the appropriate directory:
- `Action_Items/`
- `Gap_Analysis/`
- `Jira_Tickets/`
- `Meetings/`
- `Requirements/`

You can view these files directly via the "Files" button in the top navigation bar of the UI.
