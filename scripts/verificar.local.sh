# Mismos controles que .github/workflows/deploy.yml, sin desplegar.
set -euo pipefail
# Regenera .next/types: los obsoletos hacen fallar tsc.
echo "==> tipos de Next"; npx next typegen
echo "==> tsc";   npx tsc --noEmit --incremental false
echo "==> lint";  npm run lint -- --ignore-pattern "dist-cf/**" --ignore-pattern "dist/**" --ignore-pattern ".vinext/**" --ignore-pattern ".cloudflare/**" --ignore-pattern ".wrangler/**" --ignore-pattern "playwright-report/**"
echo "==> build"; NODE_ENV=production npx vite build --mode production
echo "OK: tipos, lint y build."
