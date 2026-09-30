# ARCHITECTURE DOCUMENTATION — Techhanu Hospital Platform

## Layer Breakdown

1. **Layer 1: WhatsApp Gateway Abstraction (`WhatsAppService`)**
   - Encapsulates OpenWA API methods (`sendText`, `sendTemplate`, `sendImage`, `getSessionStatus`, `sendBulkMessage`).
   - Decoupled via abstraction; swapping OpenWA requires updating only this file.

2. **Layer 2: Orchestration Engine (n8n)**
   - 20 modular workflow definitions handling event routing, reminders, imports, and reporting.

3. **Layer 3: Core Node.js Express Backend**
   - Enforces business logic, atomic slot locking transactions, RBAC, multi-tenant `hospital_id` scoping, and input schema validation.

4. **Layer 4: PostgreSQL Database**
   - 24 normalized tables with strict foreign keys, indexes, and audit logging support.

5. **Layer 5: Pluggable AI Service (`AIService`)**
   - Converts unstructured Hinglish text to structured JSON patient data.
   - Low-literacy dialogue generation using numbered options.
   - Immediate human handoff escalation on medical emergency keywords.

6. **Layer 6: WordPress-Style React Dashboard**
   - Clean UI designed for hospital staff readability (`#f0f0f1` background, `#1d2327` slate sidebar, `#2271b1` blue buttons).
