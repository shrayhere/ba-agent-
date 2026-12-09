# BA Command Center

Paste in messy client notes, a meeting transcript or a rough feature idea, and get back user stories, JIRA tickets, meeting minutes or a gap analysis. It figures out which one you need from the text itself.

Most of a BA's first drafts follow the same patterns, so I wanted a tool that does the boring first pass and leaves the thinking to the analyst.

**Live demo:** https://agentbyantigravity.vercel.app
Log in with the **Standard** demo chip (`analyst` / `demo123`).

The hosted demo doesn't have an API key, so it shows sample outputs. Run it locally with your own Anthropic key to get real output for your own text.

## What it can do

| Agent | You give it | You get |
|---|---|---|
| Auto-Detect | Anything | Routed to the right agent below |
| Requirements Clarifier | Client notes | User stories, Gherkin acceptance criteria, open questions |
| JIRA Ticket Drafter | A feature idea | Tickets with acceptance criteria, story points, labels, CSV export |
| Gap Analysis | Current vs target process | Gaps ranked by severity, plus a rollout plan |
| QA Test Cases | A feature or story | Happy-path, edge and negative test cases |
| Meeting Prep | Topic and attendees | Agenda, questions to ask, risks |
| Meeting Minutes | A transcript | Summary, decisions, next steps |
| Action Items | Meeting notes | Tasks with owners and due dates |
| Process Modeler | A workflow description | Swimlane steps and a Mermaid flowchart |
| Business Case & ROI | A proposal | Cost-benefit summary and payback period |
| Risk Log (RAID) | Project notes | Risks scored 1–9 with mitigations |
| Glossary | Any domain text | Terms, acronyms and data entities |

You can also upload `.txt`, `.md` or `.docx` files instead of pasting. Every result is saved to your history.

## How it's built

- **Backend:** FastAPI, SQLAlchemy, JWT login with bcrypt-hashed passwords
- **AI:** Anthropic Claude. Each agent has its own prompt and a fixed JSON output shape, so results come back consistent, and the parser copes with imperfect model responses.
- **Frontend:** plain HTML, CSS and JavaScript
- **Hosting:** Vercel. A Dockerfile and docker-compose file are included too.

## Run it locally

```bash
git clone https://github.com/shrayhere/ba-agent-.git
cd ba-agent-
python -m venv venv
venv\Scripts\activate          # macOS/Linux: source venv/bin/activate
pip install -r requirements.txt
```

Add a `.env` file in the project folder:

```env
ANTHROPIC_API_KEY=your_key_here
LLM_MODEL=claude-sonnet-4-6
JWT_SECRET_KEY=any_long_random_text
```

Then run `uvicorn ai_agent.main:app --reload` and open http://localhost:8000. With Docker, `docker compose up` does the same.

## Next

- Live AI on the hosted demo, with a daily limit per user
- Push tickets straight to JIRA instead of copying them

Made by **Shaurya Gupta** · [LinkedIn](https://linkedin.com/in/shaurya-gupta-26533b397)

## Customising the hero

- **Swap the hand images:** replace `frontend/assets/hand-human.png` and `frontend/assets/hand-robot.png` with transparent PNG or WebP images (matching the `width`/`height` attributes on `#img-hand-human` and `#img-hand-robot` in `frontend/index.html`, and adjusting `.tip-marker--human` / `.tip-marker--robot` in `frontend/styles.css` if the fingertip position changes).
- **Change timings:** update the timing CSS variables at the top of `frontend/styles.css` (`--t-entrance`, `--t-float`, `--t-robot-offset`, `--t-blob`, `--t-spark-delay`) and `HERO_CONFIG` in `frontend/app.js` (`entranceMs`, `sparkStartMs`).
- **Change the accent colour:** update `--accent`, `--accent-hover`, `--accent-soft`, and `--accent-glow` in `:root` (light) and `[data-theme="spotlight"]` (dark) in `frontend/styles.css`, plus `getAccentRgb()` in `frontend/app.js` for the spark canvas.
