# HR Outreach Mail Agent

A multi-user agentic system with a **React (Vite)** frontend and a **FastAPI** backend that connects to **Google Sheets** and **CSV files**, parses each user's **Resume**, drafts personalized outreach emails (General Template or AI with 60s cooldown), attaches the resume, sends emails using each user's encrypted Gmail App Password over a reused SMTP connection, and tracks replies.

---

## Quick Start (2 Terminals)

### 1. Backend (FastAPI on `:8000`)
```bash
cd /Users/aviiiii01/Documents/Mail_Agent
python3 -m venv .venv
source .venv/bin/activate
pip install -r backend/requirements.txt
cp .env.example .env
```
Edit `.env` with your `GEMINI_API_KEY` (or `OPENAI_API_KEY`) and optionally `credentials.json` for Google Sheets.

Start the FastAPI server:
```bash
cd /Users/aviiiii01/Documents/Mail_Agent/backend
../.venv/bin/uvicorn app.main:app --reload --port 8000
```

### 2. Frontend (React + Vite on `:5173`)
```bash
cd /Users/aviiiii01/Documents/Mail_Agent/frontend
npm install
npm run dev
```
Open **http://localhost:5173** in your browser.

---

## Workflow
1. **Register / Login:** Create an account (each user's resume, leads, and SMTP credentials are isolated).
2. **Mail Account Settings:** Enter your **Sender Name**, **Email**, and **16-char Gmail App Password** (encrypted at rest).
3. **Upload Resume (PDF/DOCX):** Extracts your experience, skills, and target roles, and saves the file for attachment.
4. **Import HR Contacts:** Paste a Google Sheet URL/ID and click **Sync Sheet**, and/or upload a `.csv` file.
5. **Draft & Send:** Choose **General Template** (instant `{hr_name}` & `{company_name}` substitution) or **AI Personalized** (`60s` LLM cooldown), then **Send Selected** or **Start Auto-Queue**.
6. **Track & Export:** Click **Check Replies** to scan your inbox for HR responses, and **Export CSV** anytime.
