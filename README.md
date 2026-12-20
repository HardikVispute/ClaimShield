# ClaimShield — Hospital Bill Auditor, Medical Vault & Care Finder

> **Symbiosis Skill Hackathon 2.0 (SSH-2027)** | SUAS, Indore  
> **Domains:** Healthcare & AI-Powered Applications · Agentic AI · Cybersecurity & Digital Trust

ClaimShield helps Indian patients and families catch hospital billing overcharges **before** paying or filing an insurance claim, store their complete Medical ID & documents securely, chat with **Kavach AI**, and locate real nearby hospitals with doctor-style symptom intake.

---

## Core Capabilities

1. **Hospital Bill X-Ray Audit (`/`)**:
   - **NPPA Statutory Cap Audit:** Flags stents & implants billed above NPPA ceilings (e.g., Drug-Eluting Stent ceiling ₹38,260 under S.O. 1468(E)).
   - **IRDAI List-I Non-Payables & Duplicates:** Catches disallowed consumables, administrative fees, and exact duplicate billing rows.
   - **Proportionate Deduction & Scheme Comparison:** Switches live between **Private Insurance**, **PM-JAY (Ayushman Bharat)**, and **CGHS** rules.
   - **STG Claim Readiness Simulator & Official PDF Export:** Generates hospital-format ClaimShield audit reports and formal dispute letters via `fpdf2`.
2. **Kavach AI Health & Claim Assistant (`/ai`)**:
   - ChatGPT-style multi-conversation assistant grounded in the user's saved Medical Profile, audited hospital bills, and Vault documents.
   - Powered by Gemini with atomic AI credit tracking and bilingual **English / हिंदी** support.
3. **Real Nearby Hospitals & Doctor Intake (`/hospitals`)**:
   - Interactive **OpenStreetMap / Esri Satellite** map (`Leaflet`, zero API key required) with pan-India live GPS + city lookup.
   - 2-step OPQRST doctor-style follow-up questions feeding urgency triage, cost estimates, **Google Maps Directions**, and **1-Tap SOS Ambulance Hub** (`108`, `112`, `102`, Blinkit Ambulance, RED.Health, Medulance).
4. **Medical ID & Permanent Document Vault (`/profile`, `/bills`, `/rates`)**:
   - Complete health profile (vitals, allergies, conditions, vaccinations, primary doctor, TPA/policy, ABHA ID) with 1-click Medical ID PDF download.
   - Permanent vault for original uploaded bills, lab reports, prescriptions, and insurance policies, plus a room-rent proportionate deduction calculator.
5. **Security-Hardened Architecture**:
   - `scrypt` password hashing (with timing-equalized verification), SHA-256 hashed 7-day sessions, strict RBAC with hidden admin routes, Pydantic HTML/script sanitization, magic-byte upload validation, sliding-window rate limiting, brute-force login lockout, strict CORS, and CSP/HSTS security headers.

---

## Zero-Card Free Deployment (Cloudflare Pages + Render Free + Always-On Keep-Alive)

1. **Backend (Render Free — no credit card required):**
   - Open https://dashboard.render.com → **New → Blueprint** and select `HardikVispute/ClaimShield` (`render.yaml` is auto-detected).
   - Set environment variables: `GEMINI_API_KEY` (use a fresh rotated key), `CORS_ORIGINS` (your Cloudflare Pages URL), and optional `ADMIN_EMAILS`.
   - *(Alternative: deploy `backend/Dockerfile` to **Hugging Face Spaces** free 16 GB RAM CPU Docker.)*
2. **Frontend (Cloudflare Pages — Free, Unlimited Bandwidth, Never Sleeps, No Card):**
   - Open https://dash.cloudflare.com → **Workers & Pages → Create → Pages → Connect to Git** → select `HardikVispute/ClaimShield`.
   - Configure build settings:
     - **Root directory:** `frontend`
     - **Build command:** `npm run build`
     - **Build output directory:** `out`
   - Add environment variable: `NEXT_PUBLIC_API_URL=https://<your-render-service>.onrender.com`.
   - *(Cloudflare automatically sets `CF_PAGES=1`, enabling Next.js static export + native edge security headers from `frontend/public/_headers`.)*
   - Deploy, then paste the live `https://<your-app>.pages.dev` URL into `CORS_ORIGINS` on Render (and optionally set `CORS_ORIGIN_REGEX=^https://[a-z0-9-]+\.<your-app>\.pages\.dev$` for preview branches).
3. **Keep Backend Always Awake (Free):**
   - In GitHub repo **Settings → Secrets and variables → Actions → Variables**, add:
     `BACKEND_HEALTH_URL=https://<your-render-service>.onrender.com/api/health`
   - The included `.github/workflows/keep-alive.yml` pings `/api/health` every 10 minutes automatically. *(You can also add a free 5-minute monitor on https://uptimerobot.com.)*

---

## Local Quick-Start

### 1. FastAPI Backend
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env
uvicorn main:app --reload --port 8000
```

### 2. Next.js Frontend
```powershell
cd frontend
npm install
copy .env.example .env.local
npm run dev
```

Open **`http://localhost:3000`**.

---

## Open-Source & AI Attribution

Built for SSH-2027 using FastAPI, Uvicorn, Pydantic, pypdf, fpdf2, HTTPX, Next.js 16, React, Tailwind CSS, Framer Motion, Leaflet, OpenStreetMap, Esri World Imagery, and Gemini. Regulatory references are modeled on public NPPA notifications, IRDAI Health Insurance List-I guidelines, and NHA PM-JAY HBP 2.2 / STG protocols.
