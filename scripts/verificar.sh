#!/usr/bin/env bash
# Verificación única para personas, agentes y CI. Falla si no hay nada que verificar.
set -euo pipefail
cd "$(dirname "$0")/.."

# Si el proyecto define sus propios comandos, mandan ellos.
if [ -f scripts/verificar.local.sh ]; then
  exec bash scripts/verificar.local.sh
fi

export CI=true
ejecutadas=0

# shortcut: solo Node y Python, en la raíz y un nivel abajo; otros casos usan verificar.local.sh.
for dir in . */; do
  dir="${dir%/}"
  [ "$dir" = "node_modules" ] && continue

  if [ -f "$dir/package.json" ]; then
    gestor=npm
    if [ -f "$dir/pnpm-lock.yaml" ]; then gestor=pnpm; elif [ -f "$dir/yarn.lock" ]; then gestor=yarn; fi
    for tarea in lint test build; do
      if node -e 'const p=require(require("path").resolve(process.argv[1]));process.exit(p.scripts&&p.scripts[process.argv[2]]?0:1)' "$dir/package.json" "$tarea"; then
        echo "==> $dir: $gestor run $tarea"
        (cd "$dir" && "$gestor" run "$tarea")
        ejecutadas=$((ejecutadas + 1))
      fi
    done
  fi

  if [ -f "$dir/pyproject.toml" ] || [ -f "$dir/pytest.ini" ]; then
    echo "==> $dir: python3 -m pytest"
    (cd "$dir" && python3 -m pytest)
    ejecutadas=$((ejecutadas + 1))
  fi
done

if [ "$ejecutadas" -eq 0 ]; then
  echo "ERROR: no se detectó ninguna verificación. Crea scripts/verificar.local.sh con los comandos del proyecto." >&2
  exit 1
fi
echo "OK: $ejecutadas verificaciones."
