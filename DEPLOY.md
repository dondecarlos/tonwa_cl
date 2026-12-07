# DEPLOY.md — Pipeline Vercel + Cloudflare para tonwa_cl

**Dominio:** www.tonwa.cl  
**Cuenta:** cdiaz.sentra@gmail.com  
**Repositorio:** https://github.com/dondecarlos/tonwa_cl  
**Vercel Org:** https://vercel.com/tonwa

---

## Fase 1: Push a GitHub (Obligatorio primero)

```bash
git push -u origin main
```

Verifica en GitHub que los archivos estén:
- `index.html` (SPA landing page)
- `vercel.json` (config de deploy)
- `.gitignore` (node_modules, .env, .vercel)

**Status:** ⬜ PENDIENTE

---

## Fase 2: Conectar Vercel + GitHub

### Pasos en dashboard Vercel (https://vercel.com/tonwa):

1. **New Project** → selecciona `dondecarlos/tonwa_cl`
2. **Framework:** Auto-detect (detectará static)
3. **Build & Development Settings:**
   - Root Directory: `.` (default)
   - Build Command: (dejar vacío - es estático)
   - Output Directory: (dejar vacío - Vercel usa ./index.html)
4. **Environment Variables:** No son necesarias (vercel.json ya define VERCEL_ENV=production)
5. **Deploy**

Vercel creará automáticamente:
- Project URL: `tonwa.vercel.app` (temp, para testing)
- Deployment URL: se genera en cada push

### Verificación:
```bash
# Después de conectar, haz un push trivial:
echo "# tonwa" >> README.md
git add README.md
git commit -m "docs: readme"
git push origin main
```

Vercel debería deployar automáticamente en ~30 segundos.  
**URL de prueba:** https://tonwa.vercel.app → debe mostrar la landing page.

**Status:** ⬜ PENDIENTE

---

## Fase 3: Configurar Cloudflare DNS

### Pasos en Cloudflare (https://dash.cloudflare.com):

1. **Login:** cdiaz.sentra@gmail.com
2. **Selecciona dominio:** `tonwa.cl`
3. **DNS Records** → **Add record**

Crea los siguientes records:

| Type | Name | Content | TTL | Proxy |
|------|------|---------|-----|-------|
| CNAME | www | `tonwa.vercel.app` | Auto | Proxied (naranja) |
| A | tonwa.cl | `76.76.19.21` | Auto | Proxied (naranja) |

**Por qué dos records:**
- `www.tonwa.cl` → CNAME a tu deployment de Vercel (es lo que ves en el navegador)
- `tonwa.cl` (apex) → Alias a Vercel (Cloudflare solo, no es CNAME real)

**Verificar propagación:**
```bash
# En ~5 minutos debería resolver:
nslookup www.tonwa.cl
dig www.tonwa.cl +short
# Debe mostrar: 76.76.19.21 u otro IP de Vercel
```

**Status:** ⬜ PENDIENTE

---

## Fase 4: SSL/TLS en Cloudflare

### Pasos en Cloudflare:

1. **SSL/TLS** → **Overview**
2. **Encryption level:** Cambiar a **Full** (si no está)
   - Vercel tiene certificado automático
   - Cloudflare validará end-to-end
3. **Always Use HTTPS:** ON
4. **Minimum TLS Version:** 1.2

### Verificar HTTPS:
```bash
curl -I https://www.tonwa.cl
# Debe devolver: 200 OK con headers de Cloudflare
```

**Status:** ⬜ PENDIENTE

---

## Fase 5: Caché + Compresión

### En Cloudflare:

1. **Caching** → **Cache Rules**
   - Crear regla para `/` y `/index.html`:
     - Cache Level: Cache Everything
     - Browser TTL: 30 minutos
     - Cache TTL: 1 hora

2. **Speed** → **Optimization**
   - Brotli compression: ON
   - Minify HTML/CSS/JS: ON

3. **Page Rules** (si es necesario):
   - `www.tonwa.cl/*` → Cache Level: Cache Everything

**Status:** ⬜ PENDIENTE

---

## Fase 6: Verificación End-to-End

Ejecuta estos checks en orden:

```bash
# 1. ¿Resuelve DNS?
nslookup www.tonwa.cl
# Debe resolver en <5 minutos

# 2. ¿Responde Vercel?
curl -I https://tonwa.vercel.app
# 200 OK

# 3. ¿Responde a través de Cloudflare?
curl -I https://www.tonwa.cl
# 200 OK + header "cf-cache-status: HIT" (caché)

# 4. ¿Sirve HTML correcto?
curl -s https://www.tonwa.cl | grep "<title>"
# Debe mostrar: <title>Tonwa - Hosting en Vercel + Cloudflare</title>

# 5. ¿SPA routing funciona?
curl -I https://www.tonwa.cl/cualquier/ruta
# 200 OK (no 404, porque vercel.json redirige a index.html)
```

---

## Próximos Checks (1 hora - 24 horas)

- [ ] DNS propagado globalmente (usar whatsmydns.net)
- [ ] Cloudflare caché activo (ver `cf-cache-status: HIT` en headers)
- [ ] SSL/TLS valid en navegador (cerrado verde)
- [ ] Landing page visible en www.tonwa.cl
- [ ] Monitorear alertas Vercel/Cloudflare

---

## Rollback (si algo falla)

**Si Cloudflare no resuelve:**
```bash
# Revertir DNS a Vercel directo
# En Cloudflare DNS, cambiar CNAME a "DNS only" (gris)
# Esperar 5 minutos
```

**Si Vercel deployment falla:**
```bash
# En Vercel: auto-rollback a último deployment exitoso
# O revert el commit de GitHub
git revert <commit-hash>
git push origin main
```

---

## Archivos de Configuración

### vercel.json
```json
{
  "name": "tonwa",
  "version": 2,
  "public": true,
  "builds": [{"src": "index.html", "use": "@vercel/static"}],
  "routes": [{"src": "/(.*)", "dest": "index.html"}],
  "env": {"VERCEL_ENV": {"default": "production"}}
}
```
✓ Listo. No requiere cambios.

### .gitignore
✓ Configurado. Excluye `.env`, `.vercel`, logs.

### index.html
✓ SPA landing page. Responsive, SSL-ready.

---

## Contactos

| Servicio | URL | Cuenta |
|----------|-----|--------|
| Vercel | https://vercel.com/tonwa | cdiaz.sentra@gmail.com |
| Cloudflare | https://dash.cloudflare.com | cdiaz.sentra@gmail.com |
| GitHub | https://github.com/dondecarlos/tonwa_cl | — |

---

## Estado Global

| Componente | Estado | Próximo |
|-----------|--------|---------|
| GitHub push | ⬜ PENDIENTE | Ejecutar `git push -u origin main` |
| Vercel connect | ⬜ PENDIENTE | Crear proyecto en Vercel dashboard |
| Cloudflare DNS | ⬜ PENDIENTE | Crear CNAME + A records |
| SSL/TLS | ⬜ PENDIENTE | Habilitar en Cloudflare |
| Caché | ⬜ PENDIENTE | Crear Cache Rules |
| DNS propagación | ⬜ PENDIENTE | Esperar 1-5 minutos después de DNS |
| **PRODUCCIÓN ACTIVA** | ⬜ PENDIENTE | Cuando todas las anteriores estén ✓ |

---

## Decisiones Tomadas

- **SPA routing:** vercel.json redirige todas las rutas a index.html (para apps JS futuras)
- **DNS:** CNAME para www (estándar), A record para apex (Cloudflare)
- **Caché:** Aggressive (SPA + estático cambia poco)
- **SSL:** Full mode (Cloudflare ↔ Vercel cifrado)
- **Environment vars:** Ninguna necesaria en Vercel (es estático)

Nota: Si el sitio evoluciona a aplicación dinámica (Node, Next.js, etc.), este setup seguirá funcionando.
