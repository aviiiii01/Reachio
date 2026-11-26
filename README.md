# HR Outreach Mail Agent

An agentic system that connects to **Google Sheets** and **CSV files** containing HR contacts, parses your **Resume** to extract your total experience and domain fit (**AIML Engineer**, **AI/GenAI Engineer**, **SDE**), drafts personalized outreach emails, attaches your resume, sends emails with rate-limiting, and tracks responses.

---

## Quick Start

### 1. Create a Virtual Environment & Install Dependencies
```bash
cd /Users/aviiiii01/Documents/Mail_Agent
python3 -m venv .venv
source .venv/bin/activate
pip install -r backend/requirements.txt
```

### 2. Configure Environment Variables
```bash
cp .env.example .env
```
Edit `.env` with:
- **LLM API Key:** `GEMINI_API_KEY` (default) or `OPENAI_API_KEY` (set `LLM_PROVIDER=openai`). *(Without an API key, the app still works using built-in heuristic parsing & template drafting!)*
- **SMTP Credentials:** For Gmail, enable 2FA and generate an **App Password**, then set `SMTP_USER` and `SMTP_PASSWORD`.
- **Google Sheets (Optional):** Create a Service Account in Google Cloud Console, download the JSON key as `credentials.json` in the project root, and share your Google Sheet with the Service Account's email.

### 3. Run the App
```bash
cd backend
uvicorn app.main:app --reload --port 8000
```
Open **http://localhost:8000** in your browser.

---

## Workflow
1. **Upload Resume (PDF/DOCX):** Extracts your experience, skills, and target roles, and saves the file for attachment.
2. **Import HR Contacts:** Paste a Google Sheet URL/ID and click **Sync Sheet**, and/or upload a `.csv` file.
3. **Draft Emails:** Click **Draft All Pending** (or per-row **Draft**), then **Preview/Edit** any email.
4. **Send:** Keep **Dry-Run Mode** checked to test safely first, then uncheck it to send real emails with your resume attached.
5. **Track & Export:** Click **Check Replies** to scan your inbox for HR responses, and **Export CSV** anytime for an updated status report.
