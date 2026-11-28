import React, { useState } from "react";

export default function AuthCard({ onLogin, onRegister }) {
  const [tab, setTab] = useState("login");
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
    <div className="auth-page">
      <div className="auth-brand">
        <span className="brand-square">M</span>
        <span className="auth-brand-name">Mail Agent</span>
      </div>

      <section className="auth-card">
        <div className="auth-header">
          <h1>{tab === "login" ? "Sign in to your workspace" : "Create your account"}</h1>
          <p>
            {tab === "login"
              ? "Manage your resume, HR contacts, and outreach campaigns."
              : "Set up an isolated workspace for your job outreach."}
          </p>
        </div>

        <div className="auth-tabs">
          <button
            type="button"
            className={`tab-btn ${tab === "login" ? "active" : ""}`}
            onClick={() => setTab("login")}
          >
            Sign In
          </button>
          <button
            type="button"
            className={`tab-btn ${tab === "register" ? "active" : ""}`}
            onClick={() => setTab("register")}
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
                placeholder="Avinash Lodhi"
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
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting
              ? "Please wait..."
              : tab === "login"
              ? "Sign In"
              : "Create Account"}
          </button>
        </form>

        <p className="auth-footer-note">
          Your resume, leads, and Gmail App Password are stored isolated per account.
        </p>
      </section>
    </div>
  );
}
