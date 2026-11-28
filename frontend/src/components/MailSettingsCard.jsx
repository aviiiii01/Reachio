import React, { useEffect, useState } from "react";

function EyeIcon({ open }) {
  return open ? (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
      <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
      <line x1="1" y1="1" x2="23" y2="23" />
    </svg>
  ) : (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

export default function MailSettingsCard({ user, onSave, onRevealPassword }) {
  const [senderName, setSenderName] = useState(user.sender_name || "");
  const [smtpUser, setSmtpUser] = useState(user.smtp_user || "");
  const [smtpPassword, setSmtpPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [revealing, setRevealing] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setSenderName(user.sender_name || "");
    setSmtpUser(user.smtp_user || "");
    setSmtpPassword("");
    setShowPw(false);
  }, [user]);

  const handleToggleEye = async () => {
    if (showPw) {
      setShowPw(false);
      return;
    }
    if (!smtpPassword && user.smtp_configured && onRevealPassword) {
      setRevealing(true);
      try {
        const revealed = await onRevealPassword();
        if (revealed) {
          setSmtpPassword(revealed);
        }
      } finally {
        setRevealing(false);
      }
    }
    setShowPw(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave({
        sender_name: senderName.trim(),
        smtp_user: smtpUser.trim(),
        smtp_password: smtpPassword.trim() || null,
      });
      setSmtpPassword("");
      setShowPw(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="card">
      <div className="card-header">
        <h2>SMTP &amp; Reply Account</h2>
        <span className={`badge ${user.smtp_configured ? "status-Sent" : "status-Dry-Run"}`}>
          {user.smtp_configured ? `Connected: ${user.smtp_user}` : "Not Configured"}
        </span>
      </div>
      <p className="card-desc">
        Configure the Gmail account and 16-character App Password used to send your outreach
        emails and check IMAP replies.
      </p>

      <form onSubmit={handleSubmit}>
        <div className="mail-settings-grid">
          <label>
            Sender Display Name
            <input
              type="text"
              value={senderName}
              onChange={(e) => setSenderName(e.target.value)}
              placeholder="Avinash Lodhi"
            />
          </label>
          <label>
            Email Address (SMTP User)
            <input
              type="email"
              required
              value={smtpUser}
              onChange={(e) => setSmtpUser(e.target.value)}
              placeholder="you@gmail.com"
            />
          </label>
          <label>
            Gmail App Password
            <div className="password-wrap">
              <input
                type={showPw ? "text" : "password"}
                value={smtpPassword}
                onChange={(e) => setSmtpPassword(e.target.value)}
                placeholder={
                  user.smtp_configured
                    ? "•••••••••••••••• (click eye to view)"
                    : "Enter 16-char App Password"
                }
              />
              <button
                type="button"
                className="pw-toggle"
                onClick={handleToggleEye}
                disabled={revealing}
                title={showPw ? "Hide App Password" : "Show App Password"}
                aria-label={showPw ? "Hide App Password" : "Show App Password"}
                style={{ display: "inline-flex", alignItems: "center" }}
              >
                <EyeIcon open={showPw} />
              </button>
            </div>
          </label>
        </div>
        <p className="hint">
          Your App Password is encrypted with Fernet at rest. Click the eye icon to reveal your
          saved password.
        </p>
        <div className="form-actions">
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? "Saving..." : "Save Mail Settings"}
          </button>
        </div>
      </form>
    </section>
  );
}
