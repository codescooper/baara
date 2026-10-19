# Portable installation

The skill folder is deliberately vendor-neutral. Keep `SKILL.md` and `references/` together.

- Codex: copy the folder into the configured Codex skills directory or a repository skills directory recognized by the workspace.
- Claude: copy the same folder into the project or user skills location supported by the installed Claude environment. If that environment only reads a main instruction file, point it to `SKILL.md` without rewriting the workflow.
- Other agents: load `SKILL.md` as the reusable QA instruction and allow access to the linked references on demand.

Do not copy application secrets, test databases, visual baselines, or provider credentials with the skill. Those remain project-specific. The consuming agent must first inspect the target repository and adapt commands, selectors, environments, and critical-path inventory.
