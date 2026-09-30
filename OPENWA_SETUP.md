# OPENWA GATEWAY SETUP GUIDE

## Overview
OpenWA acts as the external WhatsApp Gateway layer. The backend communicates exclusively with OpenWA through `backend/src/services/WhatsAppService.js`.

---

## Configuration Steps

1. **Install & Run OpenWA Service**:
```bash
npx @open-wa/wa-automate --port 8080 --api-key "techhanu_openwa_secret_key_2026"
```

2. **Configure Webhook Target**:
Set OpenWA webhook endpoint to point to:
`http://localhost:5000/api/webhooks/openwa`

3. **QR Code Pairing**:
Scan the terminal/dashboard QR code with the hospital's dedicated WhatsApp device.

4. **Verify Session Heartbeat**:
Check OpenWA connection status on the Settings page or via `/api/health`.
