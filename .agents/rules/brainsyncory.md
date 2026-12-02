

# Project Memory — network-map-interaktif
> 111 notes | Score threshold: >40

## Safety — Never Run Destructive Commands

> Dangerous commands are actively monitored.
> Critical/high risk commands trigger error notifications in real-time.

- **NEVER** run `rm -rf`, `del /s`, `rmdir`, `format`, or any command that deletes files/directories without EXPLICIT user approval.
- **NEVER** run `DROP TABLE`, `DELETE FROM`, `TRUNCATE`, or any destructive database operation.
- **NEVER** run `git push --force`, `git reset --hard`, or any command that rewrites history.
- **NEVER** run `npm publish`, `docker rm`, `terraform destroy`, or any irreversible deployment/infrastructure command.
- **NEVER** pipe remote scripts to shell (`curl | bash`, `wget | sh`).
- **ALWAYS** ask the user before running commands that modify system state, install packages, or make network requests.
- When in doubt, **show the command first** and wait for approval.

**Stack:** JavaScript · DB: MySQL

## 📝 NOTE: 1 uncommitted file(s) in working tree.\n\n## Active: `js/map`

- **Fixed null crash in Math — offloads heavy computation off the main thread — confirmed 6x**
- **how-it-works in map-3d-nextgen-perf.js**
- **Fixed null crash in Emerald — hardens HTTP security headers — confirmed 4x**
- **Fixed null crash in Math — hardens HTTP security headers**
- **Fixed null crash in Remove — hardens HTTP security headers**

## Project Standards

- Fixed null crash in Math — offloads heavy computation off the main thread — confirmed 6x
- Fixed null crash in Emerald — hardens HTTP security headers — confirmed 4x
- Fixed null crash in Quick — prevents XSS injection attacks — confirmed 4x
- Git Commit: feat: implement 3D map engine subsystems, layouts, and works — confirmed 3x
- Git Commit: feat: add core UI components, layout, topology simulation, a — confirmed 3x

## Learned Patterns

- When encountering this, fix by: Fixed null crash in Displays — prevents null/undefined runtime crashes (seen 2x)
- Always: Git Commit: feat: implement interactive 3D map engine, models, and UI co — confirmed 3x (seen 2x)
- Always: Git Commit: feat: implement interactive 3D map engine, models, and UI co — confirmed 3x (seen 3x)
- Agent generates new migration for every change (squash related changes)
- Agent installs packages without checking if already installed

### 📚 Core Framework Rules: [czlonkowski/n8n-code-javascript]
# JavaScript Code Node

Expert guidance for writing JavaScript code in n8n Code nodes.

---

## Quick Start



### Essential Rules

1. **Choose "Run Once for All Items" mode** (recommended for most use cases)
2. **Access data**: `$input.all()`, `$input.first()`, or `$input.item`
3. **CRITICAL**: Must return `[{json: {...}}]` format
4. **CRITICAL**: Webhook data is under `$json.body` (not `$json` directly)
5. **Built-ins available**: $helpers.httpRequest(), DateTime (Luxon), $jmespath()

---

## Mode Selection Guide

The Code node offers two execution modes. Choose based on your use case:

### Run Once for All Items (Recommended - Default)

**Use this mode for:** 95% of use cases

- **How it works**: Code executes **once** regardless of input count
- **Data access**: `$input.all()` or `items` array
- **Best for**: Aggregation, filtering, batch processing, transformations, API calls with all data
- **Performance**: Faster for multiple items (single execution)



**When to use:**
- ✅ Comparing items across the dataset
- ✅ Calculating totals, averages, or statistics
- ✅ Sorting or ranking items
- ✅ Deduplication
- ✅ Building aggregated reports
- ✅ Combining data from multiple items

##...
(truncated)

- [JavaScript/TypeScript] Use === not == (strict equality prevents type coercion bugs)
- [JavaScript/TypeScript] Use const by default, let when reassignment needed, never var
- [Docker] Use multi-stage builds to reduce image size
- [Docker] Don't run as root in containers (use USER directive)

## Available Tools (ON-DEMAND only)
- `sys_core_01(q)` — Deep search when stuck
- `sys_core_05(query)` — Full-text lookup
> Context above IS your context. Do NOT call sys_core_14() at startup.
