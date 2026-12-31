# Developer Selection & Role Routing

## Role Routing by Task Complexity

| Task Type | Required Roles | Approval Gate |
| :--- | :--- | :--- |
| Simple UI / copy / CSS | Frontend Developer + QA | Standard PR review |
| New API / RPC | Architect + Backend Developer + Database Engineer (if DB touched) + Security Specialist + QA | PR + Security Gate |
| Auth / RLS / Payment / Webhook | Architect + Backend Developer + Security Specialist + Database Engineer (if DB touched) + Independent Reviewer + QA | Mandatory human approval before implementation & release |
| Major cross-module change | Architect + Frontend + Backend + Database + Security + QA + Independent Reviewer | Mandatory human approval & Change Impact Analysis |

## Free-Tool & Model Policy

- Recommend only verified free/open-source tools and runtime-available models.
- Never claim an AI model is superior without reproducible task evidence.
- Never automatically switch to paid services or assume unverified model-switching APIs exist.
- Avoid activating unnecessary specialists for minor tasks.
