#!/bin/bash
set -e

# Script de push one-shot para tonwa_cl
# Uso: ./push-github.sh <TOKEN>
# Ejemplo: ./push-github.sh ghp_xxxxxxxxxxxxxxxxxxxx

if [ -z "$1" ]; then
    echo "❌ Token requerido"
    echo "Uso: ./push-github.sh <TOKEN>"
    echo ""
    echo "Cómo obtener token:"
    echo "1. Ve a https://github.com/settings/tokens?type=beta"
    echo "2. Click 'Generate new token (beta)'"
    echo "3. Name: 'tonwa-push'"
    echo "4. Permissions: Select scope 'repo'"
    echo "5. Generate y copia el token"
    exit 1
fi

TOKEN="$1"
REPO_URL="https://dondecarlos:${TOKEN}@github.com/dondecarlos/tonwa_cl.git"

echo "🚀 Pushing tonwa_cl a GitHub..."

git remote set-url origin "$REPO_URL"
git push -u origin main

echo "✓ Push exitoso!"
echo ""
echo "Próximos pasos:"
echo "1. Ve a https://vercel.com/tonwa"
echo "2. Conecta el repo (GitHub import)"
echo "3. Ve a Cloudflare y agrega DNS records"
echo "4. En ~5 min, www.tonwa.cl estará live"
