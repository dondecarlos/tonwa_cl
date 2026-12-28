#!/usr/bin/env bash
# Comprueba que la estructura de agentes esté completa y sin enlaces rotos.
set -uo pipefail
cd "$(dirname "$0")/.."
fallas=0
falla() { echo "FALLA: $1"; fallas=$((fallas + 1)); }

for f in AGENTS.md CLAUDE.md .mcp.json .worktreeinclude .claude/settings.json \
  .claude/docs/architecture.md .claude/docs/coding-standards.md scripts/verificar.sh; do
  [ -f "$f" ] || falla "falta $f"
done
grep -q '^@AGENTS.md' CLAUDE.md || falla "CLAUDE.md no importa AGENTS.md"
for f in .mcp.json .claude/settings.json; do
  python3 -c 'import json,sys;json.load(open(sys.argv[1]))' "$f" 2>/dev/null || falla "JSON inválido: $f"
done
for f in .agents/rules/*.md; do
  grep -q '^trigger:' "$f" || falla "sin trigger (Antigravity la descarta): $f"
  [ -f ".claude/rules/$(basename "$f")" ] || falla "sin enlace en .claude/rules: $f"
done
for d in .agents/skills/*/; do
  n="$(basename "$d")"
  [ -f ".claude/skills/$n/SKILL.md" ] || falla "skill sin enlace en .claude/skills: $n"
done
for f in .claude/agents/*.md; do
  n="$(basename "$f" .md)"
  [ -f ".codex/agents/$n.toml" ] || falla "agente sin versión Codex: $n"
  [ -f ".agents/agents/$n.md" ] || falla "agente sin versión Antigravity: $n"
done

if [ "$fallas" -gt 0 ]; then echo "$fallas fallas."; exit 1; fi
echo "OK: estructura completa."
