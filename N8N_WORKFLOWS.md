# n8n Automation Engine - Vardan Hospital Bahraich

All n8n workflows in [`/n8n/`](./n8n/) follow production patterns from [`czlonkowski/n8n-skills`](https://github.com/czlonkowski/n8n-skills):
- **Webhook Contracts (`01`, `15`):** Explicit `responseMode: "responseNode"`, `$json.body` payload extraction, validation branches (`options.responseCode: 400`), and error handling (`options.responseCode: 502`).
- **Anti-Ban WhatsApp Controls (`06`, `08`, `14`, `17`):**
  - Workflow timezone explicitly set to `Asia/Kolkata` (`settings.timezone`).
  - `14_bulk_messaging.json` pulls batches via `GET /api/campaigns/pending-batch?limit=10` (enforcing `DAILY_WA_CAP=50` and `09:00-20:00 IST` window), uses `SplitInBatches` (`batchSize: 1`) + `Wait (25s)` + auto-appended `STOP` opt-out footer.
  - `17_failed_message_retry.json` flushes `wa_outbound_queue` safely whenever WhatsApp socket reports `CONNECTED`.
- **Resilience:** All HTTP Request nodes use `retryOnFail: true`, `maxTries: 3`, `waitBetweenTries: 5000`, and `onError: "continueErrorOutput"`.

## Environment Variables in n8n
Set these optional environment variables in your n8n instance:
- `VARDAN_BACKEND_URL` (default: `http://localhost:5000`, or your live Render URL e.g. `https://vardanbahraich.onrender.com`)
- `STAFF_ALERT_PHONE` (default: `918318141915`)

## Included Workflows
1. `n8n/01_incoming_whatsapp_message.json` — Inbound WhatsApp Webhook Router + Validation + AI/Bot Relay
2. `n8n/06_appointment_reminder.json` — Daily 9:00 AM IST Tomorrow Appointment Reminder Batch
3. `n8n/08_followup_reminder.json` — Daily 10:00 AM IST Follow-up Reminder Loop with 20s Anti-Ban Delay
4. `n8n/14_bulk_messaging.json` — Anti-Ban Bulk Broadcast Queue (15-min window 9AM–8PM IST, 10/batch, 25s Wait, `STOP` footer)
5. `n8n/15_human_handoff.json` — Emergency & Receptionist Staff Escalation Router
6. `n8n/17_failed_message_retry.json` — Persistent `wa_outbound_queue` Retry Flush on Reconnect
7. `n8n/20_system_health_monitoring.json` — 5-Minute Keep-Alive & Backend Health Watchdog
