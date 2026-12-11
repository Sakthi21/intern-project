<<<<<<< HEAD
# ShopEase – AI-Powered E-commerce Customer Support Portal

ShopEase is a full-stack e-commerce customer support portal built with **React (Vite)**, **Node.js / Express**, **MongoDB Atlas**, **Socket.IO**, **Redis**, **Google Gemini**, and **Pinecone**. It supports role-based workflows for **Customers**, **Support Agents**, and **Administrators**, including real-time chat, order ownership verification, Redis FAQ caching, and Retrieval-Augmented Generation (RAG) AI assistance.

---

## Objectives

- Provide Customers with a self-service portal to view orders, request returns, report issues, ask an AI FAQ assistant, and chat live with support agents.
- Enforce strict order ownership checks so customers can only submit returns or view details for their own orders.
- Equip Support Agents with ticket management, real-time Socket.IO chat, and editable AI-generated reply suggestions.
- Enable Admins to manage agents, monitor platform statistics, and maintain FAQs synced with Redis cache and Pinecone vector embeddings.
- Ensure AI responses remain grounded in verified FAQ policies and fall back to human support when information is unavailable or external AI services fail.

---

## Architecture Diagram

```mermaid
flowchart TD
    Client["React + Vite Frontend (Vercel)"]
    Client -->|"REST API (Axios + JWT)"| Express["Express.js API Server (Render)"]
    Client <-->|"WebSockets (Socket.IO + JWT)"| Express
    Express -->|"Mongoose ODM"| MongoDB[("MongoDB Atlas: shopease_db")]
    Express -->|"FAQ Cache (10m TTL) / Fallback"| Redis[("Redis Cache")]
    Express -->|"Embeddings & Generation"| Gemini["Google Gemini API"]
    Express -->|"Vector Similarity Search"| Pinecone[("Pinecone Vector DB")]
```

---

## Database Schema (`shopease_db`)

| Collection | Key Fields | References / Notes |
| --- | --- | --- |
| **User** | `name`, `email`, `password`, `role` | Roles: `CUSTOMER`, `AGENT`, `ADMIN`. Passwords hashed with `bcryptjs`. |
| **Order** | `customerId`, `orderId`, `products`, `totalAmount`, `orderStatus`, `purchaseDate` | `customerId` → `User`. Simulated sample orders: `ORD1001`, `ORD1002`, `ORD1003`. |
| **SupportRequest** | `customerId`, `orderId`, `requestType`, `issueCategory`, `reason`, `description`, `status`, `assignedAgent` | `customerId`, `assignedAgent` → `User`; `orderId` → `Order`. |
| **Message** | `supportRequestId`, `senderId`, `message`, `createdAt` | `supportRequestId` → `SupportRequest`; `senderId` → `User`. |
| **FAQ** | `question`, `answer`, `category` | Cached in Redis and indexed as embeddings in Pinecone. |

---

## API Documentation

### Health & Test
| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `GET` | `/` | Public | Basic server status message |
| `GET` | `/api/test` | Public | API test check |
| `GET` | `/api/health` | Public | Reports MongoDB (`shopease_db`) and Redis connection states |

### Authentication & Profile
| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `POST` | `/api/auth/register` | Public | Register as `CUSTOMER`, assign sample orders, return JWT |
| `POST` | `/api/auth/login` | Public | Authenticate user and return JWT |
| `GET` | `/api/auth/profile` | Authenticated | Get logged-in user profile |
| `PUT` | `/api/auth/profile` | Authenticated | Update name or password |

### Orders & Support Requests
| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `GET` | `/api/orders/my` | `CUSTOMER` | List logged-in customer's orders |
| `GET` | `/api/orders/:id` | `CUSTOMER`, `AGENT`, `ADMIN` | Fetch order by `_id` or `orderId` (enforces ownership for customers) |
| `POST` | `/api/support` | `CUSTOMER` | Create `RETURN` or `ISSUE` request (verifies order ownership) |
| `GET` | `/api/support/my` | `CUSTOMER` | List customer's support requests |
| `GET` | `/api/support/agent/dashboard` | `AGENT`, `ADMIN` | Ticket summary counts (total, pending, in-progress, resolved) |
| `GET` | `/api/support` | `AGENT`, `ADMIN` | List all support requests with optional `status` / `requestType` filters |
| `GET` | `/api/support/:id` | Authenticated | View ticket details (ownership enforced for customers) |
| `PATCH` | `/api/support/:id/status` | `AGENT`, `ADMIN` | Accept, reject, or update request status and sync return order status |

### Real-Time Chat & Messages
| Method / Event | Endpoint / Event Name | Access | Description |
| --- | --- | --- | --- |
| `GET` | `/api/messages/:supportRequestId` | Owner `CUSTOMER`, `AGENT`, `ADMIN` | Fetch conversation message history |
| `POST` | `/api/messages/:supportRequestId` | Owner `CUSTOMER`, `AGENT`, `ADMIN` | Save message and emit `receive_message` |
| Socket | `join_request`, `send_message`, `receive_message` | JWT Socket Auth | Real-time conversation per support request |

### FAQs, AI Assistant & Admin
| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `GET` | `/api/faqs` | Public | Fetch FAQs (Redis cache with MongoDB fallback) |
| `POST` | `/api/faqs` | `ADMIN` | Create FAQ, invalidate Redis cache, upsert Pinecone vector |
| `PUT` | `/api/faqs/:id` | `ADMIN` | Update FAQ, invalidate Redis cache, update Pinecone vector |
| `DELETE` | `/api/faqs/:id` | `ADMIN` | Delete FAQ, invalidate Redis cache, delete Pinecone vector |
| `POST` | `/api/faqs/sync-vectors` | `ADMIN` | Re-sync all MongoDB FAQs into Pinecone |
| `POST` | `/api/ai/ask` | `CUSTOMER`, `AGENT`, `ADMIN` | RAG FAQ Assistant (Gemini + Pinecone) |
| `POST` | `/api/ai/suggest-reply` | `AGENT`, `ADMIN` | Generate editable draft reply for a support request |
| `GET` | `/api/admin/stats` | `ADMIN` | Overall platform counts and ticket status breakdown |
| `GET` | `/api/admin/agents` | `ADMIN` | List all support agents |
| `POST` | `/api/admin/agents` | `ADMIN` | Create a new support agent |
| `DELETE` | `/api/admin/agents/:id` | `ADMIN` | Remove an agent account |

---

## AI RAG Workflow (Gemini + Pinecone)

1. Admin creates or updates an FAQ in MongoDB.
2. Backend generates a vector embedding via Gemini (`gemini-embedding-001`, 768 dimensions) and upserts it into Pinecone with FAQ metadata.
3. When a customer asks a question on the **AI Assistant** page (`POST /api/ai/ask`), the backend embeds the question and queries Pinecone for the top matching FAQs.
4. If relevant FAQs meet the similarity threshold, the retrieved context and question are sent to Gemini (`gemini-3.5-flash-lite`) with strict grounding instructions not to invent company policies.
5. If no relevant FAQ exists—or if Gemini/Pinecone fails or is unconfigured—the system safely recommends contacting a human agent (`Chat with Agent` or `1800-XXX-XXXX`, Mon–Sat, 9 AM–6 PM).
6. For Agents, `POST /api/ai/suggest-reply` drafts a polite response populated into an editable textarea before sending.

---

## Redis Caching Strategy

- **Key Structure:** `faqs:all` and `faqs:category:<category>`.
- **TTL:** 10 minutes (`600` seconds).
- **Invalidation:** Any FAQ create, update, or delete calls `invalidateCachePrefix('faqs:')` so stale answers are never served.
- **Resilience:** If `REDIS_URL` is omitted or Redis becomes unreachable, `config/redis.js` logs a warning and transparently falls back to MongoDB without crashing Express.
- **Local Windows Setup (No Docker):** Install/run **Memurai** (native Redis-compatible Windows service on port `6379`) or local Redis and set `REDIS_URL=redis://127.0.0.1:6379` in `backend/.env`.

---

## Installation & Local Setup

### 1. Backend Setup
```bash
cd backend
npm install
```
Copy `backend/.env.example` to `backend/.env` and fill in your credentials:
```env
PORT=5000
MONGO_URI=your_mongodb_atlas_connection_string
JWT_SECRET=your_jwt_secret
GEMINI_API_KEY=your_gemini_api_key
PINECONE_API_KEY=your_pinecone_api_key
PINECONE_INDEX=your_pinecone_index_name
REDIS_URL=redis://127.0.0.1:6379
CLIENT_URL=http://localhost:5173
```
Seed demo accounts (`customer@shopease.com`, `agent@shopease.com`, `admin@shopease.com`, password: `password123`), sample orders (`ORD1001`–`ORD1003`), and starter FAQs:
```bash
npm run seed
npm run dev
```

### 2. Frontend Setup
```bash
cd frontend
npm install
```
Copy `frontend/.env.example` to `frontend/.env`:
```env
VITE_API_URL=http://localhost:5000/api
VITE_SOCKET_URL=http://localhost:5000
```
Start the Vite development server:
```bash
npm run dev
```

---

## Testing Instructions

Backend tests use **Jest** and **Supertest** with mocked external Gemini, Pinecone, Redis, and Mongoose models where isolated:
```bash
cd backend
npm test
```
Tests cover:
- Registration, login, duplicate email (`409`), and invalid input validation (`400`)
- Unauthorized access (`401`) and role-based access control (`403`)
- Customer order ownership checks and support/return request creation
- AI RAG workflow, human-agent fallback, and AI service failure handling (`503`)
- Real-time chat history permissions and Socket.IO JWT middleware
- Redis 10-minute TTL and fallback when unavailable

To verify the frontend production bundle:
```bash
cd frontend
npm run build
```

---

## Deployment Instructions (No Docker)

### Backend on Render
1. Push your repository to GitHub (`.gitignore` excludes `node_modules/` and `.env` files).
2. In Render, create a **New Web Service** from your GitHub repo (or use the included `render.yaml`):
   - **Root Directory:** `backend`
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
   - **Health Check Path:** `/api/health`
3. Add all variables from `backend/.env.example` under **Environment Variables**, setting `CLIENT_URL` to your deployed Vercel URL.

### Frontend on Vercel
1. In Vercel, import the same GitHub repository:
   - **Root Directory:** `frontend`
   - **Framework Preset:** `Vite`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
2. Add environment variables in Vercel:
   - `VITE_API_URL=https://<your-render-backend>.onrender.com/api`
   - `VITE_SOCKET_URL=https://<your-render-backend>.onrender.com`
3. `frontend/vercel.json` handles client-side React Router rewrites automatically.
=======
# intern-project
>>>>>>> b0965e6e4f686aded5749505bfb43747ab079e4f
