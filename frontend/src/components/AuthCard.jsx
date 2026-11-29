import React, { useState } from "react";
import ThemeSlider from "./ThemeSlider";

export default function AuthCard({
  onLogin,
  onRegister,
  initialTab = "login",
  onSwitchTab,
  onBackHome,
  themeT,
  onThemeChange,
}) {
  const [tab, setTab] = useState(initialTab);

  const selectTab = (nextTab) => {
    setTab(nextTab);
    if (onSwitchTab) onSwitchTab(nextTab);
  };
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (tab === "login") {
        await onLogin({ email: email.trim(), password });
      } else {
        await onRegister({ full_name: fullName.trim(), email: email.trim(), password });
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-page" style={{ animation: "fadeIn 0.3s ease both" }}>
      <header className="auth-topbar">
        <a
          href="/"
          className="auth-brand"
          style={{ textDecoration: "none", cursor: "pointer" }}
          onClick={(e) => {
            if (onBackHome) {
              e.preventDefault();
              onBackHome();
            }
          }}
        >
          <span className="brand-square">R</span>
          <span className="auth-brand-name">Reachio</span>
        </a>

        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <ThemeSlider value={themeT} onChange={onThemeChange} />
          {onBackHome && (
            <button type="button" className="btn-nav-ghost" onClick={onBackHome}>
              ← Home
            </button>
          )}
        </div>
      </header>

      <div className="auth-split">
        {/* Left Editorial Column */}
        <div className="auth-editorial">
          <span className="auth-eyebrow">REACHIO WORKSPACE</span>
          <h2>
            Direct to the HR inbox,{" "}
            <span className="serif-italic" style={{ color: "var(--accent)" }}>
              without
            </span>{" "}
            the noise.
          </h2>
          <p className="auth-editorial-sub">
            Your resume, recruiter contacts, AI-tailored templates, and encrypted Gmail
            outreach — organized in one calm workspace.
          </p>

          <div className="auth-highlights">
            <div className="auth-highlight-row">
              <span className="auth-highlight-icon">01</span>
              <span>Guided 1-by-1 onboarding with instant resume skill extraction</span>
            </div>
            <div className="auth-highlight-row">
              <span className="auth-highlight-icon">02</span>
              <span>Live Gmail SMTP sending with your resume auto-attached</span>
            </div>
            <div className="auth-highlight-row">
              <span className="auth-highlight-icon">03</span>
              <span>Automatic IMAP reply detection across every HR lead</span>
            </div>
          </div>

          <div className="auth-quote-box">
            <p>
              &ldquo;Uploaded 120 HR contacts from a CSV and got 11 recruiter replies
              directly in my Gmail inbox within two weeks.&rdquo;
            </p>
            <div className="auth-quote-meta">AARAV KULKARNI · AI/ML ENGINEER</div>
          </div>
        </div>

        {/* Right Auth Card */}
        <section className="auth-card" style={{ animation: "scaleIn 0.35s var(--ease-out-expo) both" }}>
          <div className="auth-header">
            <h1>{tab === "login" ? "Welcome back" : "Create your account"}</h1>
            <p>
              {tab === "login"
                ? "Sign in to continue to your Reachio workspace."
                : "Set up your isolated outreach workspace in under 2 minutes."}
            </p>
          </div>

          <div className="auth-tabs">
            <button
              type="button"
              className={`tab-btn ${tab === "login" ? "active" : ""}`}
              onClick={() => selectTab("login")}
            >
              Sign In
            </button>
            <button
              type="button"
              className={`tab-btn ${tab === "register" ? "active" : ""}`}
              onClick={() => selectTab("register")}
            >
              Create Account
            </button>
          </div>

          <form onSubmit={handleSubmit} className="auth-form">
            {tab === "register" && (
              <label>
                Full Name
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Full Name"
                />
              </label>
            )}
            <label>
              Email Address
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@gmail.com"
              />
            </label>
            <label>
              Password {tab === "register" ? "(min 6 characters)" : ""}
              <div className="password-wrap">
                <input
                  type={showPw ? "text" : "password"}
                  required
                  minLength={tab === "register" ? 6 : undefined}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                />
                <button
                  type="button"
                  className="pw-toggle"
                  onClick={() => setShowPw((v) => !v)}
                >
                  {showPw ? "Hide" : "Show"}
                </button>
              </div>
            </label>

            <button type="submit" className="btn-auth-submit" disabled={submitting}>
              <span>
                {submitting
                  ? "Please wait..."
                  : tab === "login"
                  ? "Sign In to Reachio"
                  : "Create Account"}
              </span>
              {!submitting && <span aria-hidden="true">→</span>}
            </button>
          </form>

          <p className="auth-footer-note">
            Your resume, leads, and Gmail App Password are stored isolated per account.
          </p>
        </section>
      </div>
    </div>
  );
}
