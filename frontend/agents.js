/**
 * Agent configuration and export formatters for BA Command Center
 * Covers Auto-Detect Mode + the 11 backend agents.
 */
const AGENT_CONFIGS = {
  "auto": {
    name: "Auto-Detect Mode",
    shortName: "Auto-Detect",
    subtitle: "Automatically detect the best document type from your notes.",
    endpoint: "/api/detect-intent",
    placeholder: "Paste notes from your last client call, drop a .txt / .md / .docx file here, or click Try an example…"
  },
  "requirements": {
    name: "Requirements Clarifier",
    shortName: "Requirements",
    subtitle: "User stories, Gherkin acceptance criteria, ambiguities, and edge cases.",
    endpoint: "/api/requirements",
    placeholder: "Paste feature notes, client requests, or raw requirements…"
  },
  "jira": {
    name: "JIRA Ticket Drafter",
    shortName: "JIRA ticket",
    subtitle: "Ready-to-import JIRA ticket with acceptance criteria, story points, and labels.",
    endpoint: "/api/jira",
    placeholder: "Describe the feature or bug to draft into a JIRA ticket…"
  },
  "gap-analysis": {
    name: "Gap Analysis",
    shortName: "Gap analysis",
    subtitle: "Compare current (As-Is) vs desired (To-Be) state with recommendations.",
    endpoint: "/api/gap-analysis",
    isDualInput: true,
    placeholder: "Paste the As-Is (current state) system or workflow description…"
  },
  "test-cases": {
    name: "QA Test Case Generator",
    shortName: "Test cases",
    subtitle: "Happy path, edge cases, negative scenarios, and test data requirements.",
    endpoint: "/api/test-cases",
    placeholder: "Paste a user story or acceptance criteria to build QA test cases…"
  },
  "meeting-prep": {
    name: "Meeting Prep",
    shortName: "Meeting prep",
    subtitle: "Timeboxed agenda, stakeholder questions, risks, and prep checklist.",
    endpoint: "/api/meeting-prep",
    isMeetingInput: true,
    placeholder: "Enter background context or goals for the upcoming meeting…"
  },
  "minutes": {
    name: "Meeting Minutes",
    shortName: "Meeting minutes",
    subtitle: "Executive summary, discussion consensus, decision log, and next steps.",
    endpoint: "/api/minutes",
    placeholder: "Paste a meeting transcript or call notes…"
  },
  "action-items": {
    name: "Action Items Extractor",
    shortName: "Action items",
    subtitle: "Decisions, action items with owners and deadlines, and open questions.",
    endpoint: "/api/action-items",
    placeholder: "Paste meeting notes or a call recap to extract owners and deadlines…"
  },
  "process-model": {
    name: "Process Modeler",
    shortName: "Process model",
    subtitle: "Swimlanes, decision points, bottlenecks, handoffs, and Mermaid flowchart.",
    endpoint: "/api/process-model",
    placeholder: "Describe the business workflow or approval process step-by-step…"
  },
  "business-case": {
    name: "Business Case & ROI",
    shortName: "Business case",
    subtitle: "Cost-benefit breakdown, payback period, and executive recommendation.",
    endpoint: "/api/business-case",
    placeholder: "Describe the proposed initiative, current pain point, cost, and expected savings…"
  },
  "risk-log": {
    name: "Risk Log (RAID)",
    shortName: "Risk log",
    subtitle: "Risks scored 1–9, assumptions, issues, dependencies, and mitigations.",
    endpoint: "/api/risk-log",
    placeholder: "Paste project notes or architecture context to build a RAID log…"
  },
  "glossary": {
    name: "Data Glossary",
    shortName: "Glossary",
    subtitle: "Domain terms, acronyms, data entities, and attributes.",
    endpoint: "/api/glossary",
    placeholder: "Paste technical specs or domain notes to extract a glossary…"
  }
};

const SAMPLE_CLIENT_CALL = `Client discovery call — Checkout & Order Portal (18 mins)
Attendees: Maya (Head of Operations), Liam (Product), Priya (BA)

Maya: Right now customers email support whenever they want to check delivery status or download an invoice. Last month we got 1,400 status tickets.
We need a self-service portal where logged-in customers can track their order in real time and download a PDF invoice.
Liam: Should guest checkout users also see tracking?
Maya: Yes, via a signed tracking link from their confirmation email, without logging in. Also, admins should be able to resend the link if a customer typos their email.
Priya: Any constraints on latency or notifications?
Maya: Keep map updates fast — maybe every 15 seconds? Not sure yet if SMS alerts are Phase 1 or Phase 2. Also we're worried our legacy warehouse CSV sync only runs hourly, so real-time tracking might lag unless we add webhooks.`;

function resultToMarkdown(agentKey, r) {
  const title = (AGENT_CONFIGS[agentKey] && AGENT_CONFIGS[agentKey].name) || agentKey;
  const lines = [`# ${title}\n`];

  if (agentKey === "requirements") {
    lines.push("## User stories\n");
    (r.userStories || []).forEach(s => {
      lines.push(`- **${s.id || "US"}**: As a ${s.role || "user"}, I want ${s.want || ""}, so that ${s.benefit || ""}.`);
    });
    lines.push("\n## Acceptance criteria\n");
    (r.acceptanceCriteria || []).forEach(ac => {
      lines.push(`- **${ac.storyId || ""}**: Given ${ac.given || ""}, When ${ac.when || ""}, Then ${ac.then || ""}`);
    });
    if ((r.ambiguities || []).length) {
      lines.push("\n## Ambiguities\n");
      r.ambiguities.forEach(a => lines.push(`- ${a}`));
    }
    if ((r.assumptions || []).length) {
      lines.push("\n## Assumptions\n");
      r.assumptions.forEach(a => lines.push(`- ${a}`));
    }
    if ((r.edgeCases || []).length) {
      lines.push("\n## Edge cases\n");
      r.edgeCases.forEach(e => lines.push(`- ${e}`));
    }
    return lines.join("\n");
  }

  if (agentKey === "jira") {
    lines.push(`## ${r.title || "JIRA ticket"}\n`);
    if (r.description) lines.push(`${r.description}\n`);
    if (r.userStory) lines.push(`**User story:** ${r.userStory}\n`);
    if (r.storyPoints) lines.push(`**Story points:** ${r.storyPoints.points ?? "?"} — ${r.storyPoints.reasoning || ""}\n`);
    if ((r.labels || []).length) lines.push(`**Labels:** ${r.labels.join(", ")}\n`);
    lines.push("### Acceptance criteria\n");
    (r.acceptanceCriteria || []).forEach(ac => {
      lines.push(`- **AC-${ac.id ?? ""}**: Given ${ac.given || ""}, When ${ac.when || ""}, Then ${ac.then || ""}`);
    });
    if ((r.dependencies || []).length) {
      lines.push("\n### Dependencies\n");
      r.dependencies.forEach(d => lines.push(`- ${d}`));
    }
    if ((r.definitionOfDone || []).length) {
      lines.push("\n### Definition of done\n");
      r.definitionOfDone.forEach(d => lines.push(`- [ ] ${d}`));
    }
    return lines.join("\n");
  }

  if (agentKey === "meeting-prep") {
    lines.push(`## ${r.meetingTopic || "Meeting prep"}\n`);
    lines.push(`**Duration:** ${r.duration || "45 min"}`);
    if ((r.attendeeList || []).length) lines.push(`**Attendees:** ${r.attendeeList.join(", ")}\n`);
    lines.push("### Agenda\n");
    (r.agenda || []).forEach(a => lines.push(`- **${a.time || ""} — ${a.item || ""}**: ${a.desc || ""}`));
    lines.push("\n### Questions\n");
    Object.entries(r.questions || {}).forEach(([cat, qs]) => {
      lines.push(`#### ${cat}`);
      (qs || []).forEach(q => lines.push(`- ${q}`));
    });
    lines.push("\n### Checklist\n");
    (r.checklist || []).forEach(c => lines.push(`- [ ] ${c}`));
    return lines.join("\n");
  }

  if (agentKey === "gap-analysis") {
    lines.push(`As-Is items: ${r.asIsCount ?? 0} | To-Be items: ${r.toBeCount ?? 0}\n`);
    lines.push("## Gaps\n");
    (r.gaps || []).forEach(g => lines.push(`- **[${g.severity || ""}] ${g.item || ""}** (${g.type || ""}): ${g.desc || ""}`));
    lines.push("\n## Conflicts\n");
    (r.conflicts || []).forEach(c => lines.push(`- **${c.asIs || ""}** vs **${c.toBe || ""}**: ${c.desc || ""}`));
    lines.push("\n## Recommendations\n");
    (r.recommendations || []).forEach(rec => lines.push(`- **[${rec.priority || ""}]** ${rec.action || ""} (Effort: ${rec.effort || ""})`));
    return lines.join("\n");
  }

  if (agentKey === "action-items") {
    if (r.summary) lines.push(`## Summary\n${r.summary}\n`);
    lines.push("## Decisions\n");
    (r.decisions || []).forEach(d => lines.push(`- ${d}`));
    lines.push("\n## Action items\n");
    (r.actionItems || []).forEach(a => lines.push(`- [ ] ${a.task || ""} — **${a.owner || "TBD"}** (${a.deadline || "TBD"})`));
    if ((r.openQuestions || []).length) {
      lines.push("\n## Open questions\n");
      r.openQuestions.forEach(q => lines.push(`- ${q}`));
    }
    return lines.join("\n");
  }

  if (agentKey === "minutes") {
    lines.push(`## ${r.title || "Meeting minutes"}\n`);
    if (r.executiveSummary) lines.push(`${r.executiveSummary}\n`);
    lines.push("### Discussion points\n");
    (r.discussionPoints || []).forEach(dp => lines.push(`- **${dp.topic || ""}**: ${dp.summary || ""} (Consensus: ${dp.consensus || ""})`));
    lines.push("\n### Decisions\n");
    (r.decisions || []).forEach(d => lines.push(`- **${d.id || ""}**: ${d.decision || ""} (${d.owner || ""})`));
    lines.push("\n### Action items\n");
    (r.actionItems || []).forEach(a => lines.push(`- [ ] **${a.id || ""}**: ${a.task || ""} — ${a.owner || ""} (${a.dueDate || ""})`));
    return lines.join("\n");
  }

  if (agentKey === "process-model") {
    lines.push(`## ${r.processName || "Process model"}\n`);
    if (r.overview) lines.push(`${r.overview}\n`);
    (r.swimlanes || []).forEach(s => {
      lines.push(`### ${s.role || "Role"}`);
      (s.steps || []).forEach(st => lines.push(`- ${st}`));
    });
    if (r.mermaidDiagram) lines.push(`\n\`\`\`mermaid\n${r.mermaidDiagram}\n\`\`\``);
    return lines.join("\n");
  }

  if (agentKey === "business-case") {
    lines.push(`## ${r.projectTitle || "Business case"}\n`);
    if (r.problemStatement) lines.push(`**Problem:** ${r.problemStatement}\n`);
    if (r.proposedSolution) lines.push(`**Solution:** ${r.proposedSolution}\n`);
    if (r.financialSummary) {
      const f = r.financialSummary;
      lines.push(`- Estimated cost: ${f.estimatedCost || ""}`);
      lines.push(`- Annual savings: ${f.annualSavings || ""}`);
      lines.push(`- Payback period: ${f.paybackPeriod || ""}`);
      lines.push(`- Estimated ROI: ${f.estimatedRoi || ""}\n`);
    }
    if (r.recommendation) lines.push(`**Recommendation:** ${r.recommendation}`);
    return lines.join("\n");
  }

  if (agentKey === "risk-log") {
    lines.push(`## ${r.projectContext || "RAID log"}\n`);
    lines.push("### Risks\n");
    (r.risks || []).forEach(rk => lines.push(`- **${rk.id || ""}** [${rk.category || ""}] Score ${rk.score ?? "?"}/9: ${rk.description || ""} — Mitigation: ${rk.mitigationStrategy || ""}`));
    lines.push("\n### Assumptions\n");
    (r.assumptions || []).forEach(a => lines.push(`- **${a.id || ""}**: ${a.statement || ""} (${a.status || ""})`));
    return lines.join("\n");
  }

  if (agentKey === "glossary") {
    lines.push(`## ${r.domainName || "Glossary"}\n`);
    (r.glossary || []).forEach(g => lines.push(`- **${g.term || ""}** (${g.category || ""}): ${g.definition || ""}`));
    return lines.join("\n");
  }

  if (agentKey === "test-cases") {
    lines.push(`## ${r.featureTitle || "QA test suite"}\n`);
    if (r.summary) lines.push(`${r.summary}\n`);
    (r.testCases || []).forEach(tc => {
      lines.push(`### ${tc.id || ""}: ${tc.title || ""} (${tc.type || ""})`);
      lines.push(`- Preconditions: ${tc.preconditions || ""}`);
      (tc.steps || []).forEach(s => lines.push(`  - ${s}`));
      lines.push(`- Expected result: ${tc.expectedResult || ""}\n`);
    });
    return lines.join("\n");
  }

  lines.push("```json\n" + JSON.stringify(r, null, 2) + "\n```");
  return lines.join("\n");
}

function resultToJira(agentKey, r) {
  const md = resultToMarkdown(agentKey, r);
  return md
    .replace(/^### (.+)$/gm, "h3. $1")
    .replace(/^## (.+)$/gm, "h2. $1")
    .replace(/^# (.+)$/gm, "h1. $1")
    .replace(/\*\*(.+?)\*\*/g, "*$1*")
    .replace(/^- \[ \] /gm, "* [ ] ")
    .replace(/^- /gm, "* ");
}

function resultToConfluence(agentKey, r) {
  return resultToMarkdown(agentKey, r);
}

function resultToEmail(agentKey, r) {
  const title = (AGENT_CONFIGS[agentKey] && AGENT_CONFIGS[agentKey].name) || agentKey;
  const plain = resultToMarkdown(agentKey, r)
    .replace(/^#{1,4}\s+/gm, "")
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/```[\s\S]*?```/g, "");
  return `Subject: ${title} — Ready for review\n\nHi team,\n\nHere is the structured ${title.toLowerCase()} summary from our latest client notes:\n\n${plain.trim()}\n\nBest regards,\nBA Command Center`;
}
