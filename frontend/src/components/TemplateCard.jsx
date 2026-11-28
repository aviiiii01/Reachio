import React, { useState } from "react";

const PLACEHOLDERS = [
  "{hr_name}",
  "{company_name}",
  "{full_name}",
  "{experience}",
  "{roles}",
  "{skills}",
  "{notice_period}",
  "{email}",
  "{phone}",
];

const PROMPT_SUGGESTIONS = [
  "Keep it under 120 words with a direct, startup-friendly tone",
  "Highlight my GenAI / LLM projects and production impact",
  "Focus on backend & system design strengths for SDE roles",
  "Emphasize immediate availability and fast onboarding",
];

function SparkleIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3l1.5 4.5L18 9l-4.5 1.5L12 15l-1.5-4.5L6 9l4.5-1.5z" />
      <path d="M5 20l.9 2.7.9-2.7 2.7-.9-2.7-.9L5 17.2l-.9 2.7-2.7.9z" />
      <path d="M20 3l.5 1.5 1.5.5-1.5.5L20 7l-.5-1.5L18 5l1.5-.5z" />
    </svg>
  );
}

function SaveIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" />
      <polyline points="17 21 17 13 7 13 7 21" />
      <polyline points="7 3 7 8 15 8" />
    </svg>
  );
}

export default function TemplateCard({
  subject,
  body,
  onSubjectChange,
  onBodyChange,
  onSave,
  onGenerate,
  isSaved,
  isGenerating,
}) {
  const [localSaving, setLocalSaving] = useState(false);
  const [showPromptModal, setShowPromptModal] = useState(false);
  const [userPrompt, setUserPrompt] = useState("");

  const appendPlaceholder = (token) => {
    const sep = body && !body.endsWith(" ") ? " " : "";
    onBodyChange(`${body}${sep}${token}`);
  };

  const handleSave = async () => {
    if (!onSave) return;
    setLocalSaving(true);
    try {
      await onSave(subject, body);
    } finally {
      setLocalSaving(false);
    }
  };

  const handleConfirmGenerate = (e) => {
    e.preventDefault();
    setShowPromptModal(false);
    if (onGenerate) {
      onGenerate(userPrompt.trim());
    }
  };

  return (
    <section className="card">
      <div className="card-header">
        <h2>Email Template</h2>
        <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
          {isSaved && (
            <span
              className="badge status-Sent"
              style={{ fontSize: "11px", padding: "2px 8px" }}
            >
              ✓ Saved
            </span>
          )}
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => setShowPromptModal(true)}
            disabled={isGenerating}
            title="Generate best template using AI based on your resume"
            style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "13px" }}
          >
            {isGenerating ? <span className="ai-spinner" aria-hidden="true" /> : <SparkleIcon />}
            {isGenerating ? "Generating..." : "Generate with AI"}
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleSave}
            disabled={localSaving || isGenerating}
            style={{ display: "inline-flex", alignItems: "center", gap: "5px", fontSize: "13px" }}
          >
            <SaveIcon />
            {localSaving ? "Saving…" : "Save Template"}
          </button>
        </div>
      </div>

      <p className="card-desc">
        Used when drafting in Template mode. Click any placeholder chip to append it to the body.
        Use <strong>Generate with AI</strong> to auto-craft a personalised template from your resume.
      </p>

      {/* Placeholder chips */}
      <div className="chip-row">
        {PLACEHOLDERS.map((p) => (
          <button
            key={p}
            type="button"
            className="chip"
            disabled={isGenerating}
            onClick={() => appendPlaceholder(p)}
            title="Click to append to body"
          >
            {p}
          </button>
        ))}
      </div>

      {isGenerating && (
        <div className="ai-generating-banner" role="status" aria-live="polite">
          <span className="ai-spinner ai-spinner-lg" aria-hidden="true" />
          <div>
            <strong>AI is generating your email template…</strong>
            <div className="hint" style={{ marginTop: "2px" }}>
              Tailoring subject and body from your resume profile and instructions.
            </div>
          </div>
        </div>
      )}

      <div className={`template-grid ${isGenerating ? "is-loading" : ""}`}>
        <label>
          Template Subject
          <input
            type="text"
            disabled={isGenerating}
            value={subject}
            onChange={(e) => onSubjectChange(e.target.value)}
            placeholder="e.g. Immediate Joiner | ML Engineer — Opportunities at {company_name}"
          />
        </label>
        <label>
          Template Body
          <textarea
            rows={12}
            disabled={isGenerating}
            value={body}
            onChange={(e) => onBodyChange(e.target.value)}
            placeholder="Write your email body here, or click 'Generate with AI'…"
            style={{ resize: "vertical", lineHeight: "1.6" }}
          />
        </label>
      </div>

      <p className="hint" style={{ marginTop: "8px" }}>
        Placeholders like <code>{"{hr_name}"}</code> are replaced with actual values when each email is drafted.
        Your template is saved per-account and persists across sessions.
      </p>

      {showPromptModal && (
        <div className="modal" role="dialog" aria-modal="true" aria-labelledby="ai-prompt-title">
          <div className="modal-content" style={{ maxWidth: "560px" }}>
            <div className="modal-header">
              <h3 id="ai-prompt-title" style={{ display: "inline-flex", alignItems: "center", gap: "7px" }}>
                <SparkleIcon />
                Generate Email Template with AI
              </h3>
              <button
                type="button"
                className="close-btn"
                onClick={() => setShowPromptModal(false)}
                aria-label="Close"
              >
                &times;
              </button>
            </div>
            <form onSubmit={handleConfirmGenerate}>
              <div className="modal-body">
                <p className="card-desc" style={{ marginBottom: "4px" }}>
                  Add optional instructions to guide the AI (tone, key projects to emphasize,
                  target company type, or length). Leave blank to generate automatically from your resume.
                </p>
                <div className="chip-row" style={{ marginBottom: "4px" }}>
                  {PROMPT_SUGGESTIONS.map((s) => (
                    <button
                      key={s}
                      type="button"
                      className="chip"
                      onClick={() =>
                        setUserPrompt((prev) => (prev.trim() ? `${prev.trim()}. ${s}` : s))
                      }
                    >
                      + {s}
                    </button>
                  ))}
                </div>
                <label>
                  Your Instructions (Optional)
                  <textarea
                    rows={4}
                    autoFocus
                    value={userPrompt}
                    onChange={(e) => setUserPrompt(e.target.value)}
                    placeholder="e.g. Focus on my RAG & FastAPI projects, keep it under 120 words, and use a confident startup tone."
                  />
                </label>
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setShowPromptModal(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                  <SparkleIcon />
                  Generate Template
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
