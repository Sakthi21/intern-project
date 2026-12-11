# ShopEase – Workflows & Test Cases

This document maps every ShopEase user workflow to concrete manual and automated test cases, along with the CI workflow that executes all tests.

---

## Automated CI Workflow

- **Workflow File:** [`.github/workflows/ci.yml`](../.github/workflows/ci.yml)
- **Triggers:** Every `push` and `pull_request` on `main` / `master`
- **Jobs:**
  1. `backend-tests` — Installs `backend/` dependencies and runs `npm test` (Jest + Supertest across all 6 test suites).
  2. `frontend-build` — Installs `frontend/` dependencies and verifies `npm run build` (Vite production bundle).

---

## End-to-End Workflows Overview

```mermaid
flowchart LR
    W1["WF-01: Customer Auth & Orders"] --> W2["WF-02: Return & Issue Submission"]
    W2 --> W3["WF-03: Agent Triage, AI Draft & Live Chat"]
    W4["WF-04: Admin FAQ + Redis + Pinecone Sync"] --> W5["WF-05: Customer AI RAG Assistant"]
```

---

## Test Case Matrix

### 1. Authentication, Validation & RBAC
| Test ID | Workflow | Scenario / Input | Expected Result | Automated Test |
| --- | --- | --- | --- | --- |
| `TC-01` | Customer Registration | Valid `name`, `email`, `password` (`POST /api/auth/register`) | `201 Created`, JWT issued, role forced to `CUSTOMER`, 3 sample orders assigned | `phase3.auth.test.js`, `workflows.e2e.test.js` |
| `TC-02` | Duplicate Email | Register using existing email | `409 Conflict` (`Email is already registered`) | `phase3.auth.test.js` |
| `TC-03` | Invalid Input | Short name, malformed email, or password `< 6` chars | `400 Bad Request` with validation errors array | `phase3.auth.test.js` |
| `TC-04` | User Login | Valid credentials (`POST /api/auth/login`) | `200 OK`, returns JWT and user profile | `phase3.auth.test.js` |
| `TC-05` | Invalid Login | Wrong password or unknown email | `401 Unauthorized` | `phase3.auth.test.js` |
| `TC-06` | Protected Route Access | `GET /api/auth/profile` without token or with tampered token | `401 Unauthorized` | `phase3.auth.test.js` |
| `TC-07` | Role Authorization | `CUSTOMER` calls `/api/admin/stats` or `/api/support/agent/dashboard` | `403 Forbidden` | `phase3.auth.test.js`, `phase4.orders-support-admin-faq.test.js` |

### 2. Customer Orders & Support Requests
| Test ID | Workflow | Scenario / Input | Expected Result | Automated Test |
| --- | --- | --- | --- | --- |
| `TC-08` | View My Orders | Authenticated `CUSTOMER` requests `GET /api/orders/my` | `200 OK`, returns only customer's own orders (`ORD1001`–`ORD1003`) | `phase4.orders-support-admin-faq.test.js` |
| `TC-09` | Order Ownership Check | Customer B requests `GET /api/orders/ORD1001` owned by Customer A | `403 Forbidden` | `phase4.orders-support-admin-faq.test.js` |
| `TC-10` | Return Without Order | `POST /api/support` with `requestType: "RETURN"` and missing `orderId` | `400 Bad Request` | `phase4.orders-support-admin-faq.test.js` |
| `TC-11` | Return Ownership Guard | Customer B submits return for Customer A's order | `403 Forbidden`, no `SupportRequest` created | `phase4.orders-support-admin-faq.test.js` |
| `TC-12` | Valid Return Request | Owner submits return for `ORD1001` | `201 Created`, order status becomes `RETURN_REQUESTED` | `phase4.orders-support-admin-faq.test.js` |
| `TC-13` | Issue Reporting | Owner submits `ISSUE` with category `DELIVERY` / `PAYMENT` / `PRODUCT` | `201 Created` with `PENDING` status; `400` if `issueCategory` missing | `phase4.orders-support-admin-faq.test.js`, `workflows.e2e.test.js` |

### 3. Agent Triage, Live Chat & AI Reply Suggestions
| Test ID | Workflow | Scenario / Input | Expected Result | Automated Test |
| --- | --- | --- | --- | --- |
| `TC-14` | Agent Dashboard Stats | `AGENT` calls `GET /api/support/agent/dashboard` | `200 OK` with total, pending, in-progress, resolved counts | `phase4.orders-support-admin-faq.test.js` |
| `TC-15` | Status Sync on Return | `AGENT` updates return ticket to `APPROVED` (`PATCH /api/support/:id/status`) | `200 OK`, ticket updated, linked order marked `RETURNED` | `phase4.orders-support-admin-faq.test.js`, `workflows.e2e.test.js` |
| `TC-16` | Editable AI Reply Draft | `AGENT` calls `POST /api/ai/suggest-reply` | `200 OK`, returns draft reply populated in editable textarea | `phase5.ai-rag.test.js`, `workflows.e2e.test.js` |
| `TC-17` | Chat Access Control | Customer B tries `GET /api/messages/:supportRequestId` of Customer A | `403 Forbidden`; owner & agents get `200 OK` | `phase6.chat-socket.test.js` |
| `TC-18` | Real-Time Chat Persist | Send message via Socket.IO / `POST /api/messages/:id` | Saved in MongoDB and broadcast as `receive_message` | `phase6.chat-socket.test.js`, `workflows.e2e.test.js` |
| `TC-19` | Socket JWT Auth | Unauthenticated Socket.IO handshake | Rejected by Socket.IO auth middleware | `phase6.chat-socket.test.js` |

### 4. AI RAG Assistant, Admin & Redis Caching
| Test ID | Workflow | Scenario / Input | Expected Result | Automated Test |
| --- | --- | --- | --- | --- |
| `TC-20` | FAQ Cache Hit / Miss | `GET /api/faqs` called twice with Redis running | 1st call `source: "database"` (600s TTL set), 2nd call `source: "cache"` | `phase4.orders-support-admin-faq.test.js` |
| `TC-21` | Redis Unavailable Fallback | `REDIS_URL` missing or Redis port unreachable | App logs warning, falls back to MongoDB without crashing | `phase2.models-redis.test.js` |
| `TC-22` | Admin FAQ CRUD Sync | `ADMIN` creates/updates/deletes FAQ | Redis `faqs:*` cache invalidated and Pinecone vector synced/deleted | `phase4`, `phase5`, `workflows.e2e.test.js` |
| `TC-23` | AI RAG Grounded Answer | Customer asks policy question matching an FAQ | `200 OK`, `grounded: true`, answer cites retrieved FAQ | `phase5.ai-rag.test.js`, `workflows.e2e.test.js` |
| `TC-24` | AI Fallback & Errors | No matching FAQ or Gemini/Pinecone throws error | Recommends human agent (`1800-XXX-XXXX`) or returns graceful `503` | `phase5.ai-rag.test.js` |

---

## Running the Test Suites Locally

```bash
cd backend
npm test
```

To verify the frontend build:

```bash
cd frontend
npm run build
```
