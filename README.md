# Tonwa 🚀

Hosting 24/7 con GitHub → Vercel → Cloudflare en www.tonwa.cl

## Status Actual

✓ Código listo (index.html + vercel.json)  
✓ Commit local (aa98ace)  
⏳ Push a GitHub (bloqueado por credencial)  
⏳ Vercel deployment  
⏳ Cloudflare DNS  

## ⚡ 1 Paso para Poner Live

### Opción Rápida (recomendada)

```bash
cd /private/tmp/tonwa_cl
./push-github.sh <TOKEN>
```

**Token:** Ve a https://github.com/settings/tokens?type=beta → "Generate new token (beta)" → scope `repo` → copia el token (empieza con `ghp_`)

### Después del Push

1. **Vercel:** https://vercel.com/tonwa
   - Click "Connect Git Repository"
   - Selecciona `dondecarlos/tonwa_cl`
   - Vercel deploya automático (1 min)

2. **Cloudflare:** https://dash.cloudflare.com
   - DNS records:
     - CNAME: `www` → `tonwa.vercel.app`
     - A (apex): `76.76.19.21`
   - SSL/TLS: Full mode
   - Espera 5 min para DNS propagación

3. **Listo:** Abre www.tonwa.cl en 5-10 min ✓

---

## Documentación Completa

Ver `DEPLOY.md` para:
- Setup detallado por fase
- Checks de verificación
- Rollback en caso de error
