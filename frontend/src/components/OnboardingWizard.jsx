import React, { useEffect, useRef, useState } from "react";
import ThemeSlider from "./ThemeSlider";

const NOTICE_OPTIONS = [
  "Immediate Joiner",
  "15 Days",
  "30 Days",
  "45 Days",
  "60 Days",
  "90 Days",
];

const EXP_PRESETS = [
  { label: "Fresher (0 yrs)", value: 0 },
  { label: "1 Year", value: 1 },
  { label: "2 Years", value: 2 },
  { label: "3 Years", value: 3 },
  { label: "5+ Years", value: 5 },
];

const SUGGESTED_ROLES = [
  "AI/ML Engineer",
  "GenAI Engineer",
  "SDE",
  "Backend Engineer",
  "Full Stack Developer",
  "Frontend Engineer",
  "Data Scientist",
  "DevOps Engineer",
];

const TOTAL_STEPS = 10;

export default function OnboardingWizard({
  user,
  profile,
  leadCount,
  onSaveProfile,
  onUploadResume,
  onUploadCsv,
  onSaveMailSettings,
  onComplete,
  onLogout,
  onGoHome,
  themeT,
  onThemeChange,
}) {
  const [step, setStep] = useState(0);

  const [fullName, setFullName] = useState(profile?.full_name || user?.full_name || "");
  const [email, setEmail] = useState(profile?.email || user?.email || "");
  const [phone, setPhone] = useState(profile?.phone || "");
  const [experience, setExperience] = useState(profile?.total_experience_years ?? 0);
  const [noticePeriod, setNoticePeriod] = useState(profile?.notice_period || "Immediate Joiner");
  const [rolesText, setRolesText] = useState(
    (profile?.target_roles && profile.target_roles.length
      ? profile.target_roles
      : ["AI/ML Engineer", "GenAI Engineer", "SDE"]
    ).join(", ")
  );

  // Step 8: SMTP Email & App Password
  const [smtpUser, setSmtpUser] = useState(user?.smtp_user || user?.email || "");
  const [smtpPassword, setSmtpPassword] = useState("");
  const [showSmtpPw, setShowSmtpPw] = useState(false);
  const [showAppPwModal, setShowAppPwModal] = useState(false);

  const [saving, setSaving] = useState(false);
  const [uploadingResume, setUploadingResume] = useState(false);
  const [uploadingCsv, setUploadingCsv] = useState(false);
  const [savingSmtp, setSavingSmtp] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [csvImportSummary, setCsvImportSummary] = useState("");
  const [error, setError] = useState("");

  const inputRef = useRef(null);

  useEffect(() => {
    setError("");
    const t = setTimeout(() => inputRef.current?.focus(), 120);
    return () => clearTimeout(t);
  }, [step]);

  useEffect(() => {
    if (!profile) return;
    setFullName((prev) => prev || profile.full_name || "");
    setEmail((prev) => prev || profile.email || "");
    setPhone((prev) => prev || profile.phone || "");
    if (profile.total_experience_years && Number(experience) === 0) {
      setExperience(profile.total_experience_years);
    }
    if (profile.notice_period && noticePeriod === "Immediate Joiner") {
      setNoticePeriod(profile.notice_period);
    }
  }, [profile]);

  const parsedRoles = rolesText
    .split(",")
    .map((r) => r.trim())
    .filter(Boolean);

  const toggleSuggestedRole = (role) => {
    const exists = parsedRoles.some((r) => r.toLowerCase() === role.toLowerCase());
    const next = exists
      ? parsedRoles.filter((r) => r.toLowerCase() !== role.toLowerCase())
      : [...parsedRoles, role];
    setRolesText(next.join(", "));
  };

  const buildProfilePayload = (overrides = {}) => ({
    full_name: fullName.trim(),
    email: email.trim(),
    phone: phone.trim(),
    total_experience_years: Number(overrides.experience ?? experience) || 0,
    notice_period: (overrides.noticePeriod ?? noticePeriod).trim() || "Immediate Joiner",
    target_roles: parsedRoles,
  });

  const goNext = async (overrides = {}) => {
    setError("");

    if (step === 0 && !fullName.trim()) {
      return setError("Please enter your name to continue.");
    }
    if (step === 1) {
      if (!email.trim()) return setError("Please enter your contact email.");
      setSmtpUser((prev) => prev || email.trim());
    }
    if (step === 2 && !phone.trim()) {
      return setError("Please enter your phone number.");
    }
    if (step === 5 && !parsedRoles.length) {
      return setError("Select or enter at least one target role.");
    }

    if (step === 5) {
      setSaving(true);
      try {
        await onSaveProfile(buildProfilePayload(overrides));
      } finally {
        setSaving(false);
      }
    }

    setStep((s) => Math.min(s + 1, TOTAL_STEPS - 1));
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      goNext();
    }
  };

  const handleResumeChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError("");
    setUploadingResume(true);
    try {
      await onUploadResume(file);
      await onSaveProfile(buildProfilePayload());
    } finally {
      setUploadingResume(false);
    }
  };

  const handleCsvChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError("");
    setUploadingCsv(true);
    try {
      const res = await onUploadCsv(file);
      if (res) {
        setCsvImportSummary(
          `Imported ${res.inserted} HR lead(s) (${res.skipped_duplicates} duplicates skipped).`
        );
      } else {
        setCsvImportSummary(`Uploaded ${file.name}.`);
      }
    } finally {
      setUploadingCsv(false);
    }
  };

  const handleSaveSmtpStep = async () => {
    setError("");
    if (!smtpUser.trim()) {
      return setError("Please enter your Gmail / SMTP email address.");
    }
    if (!smtpPassword.trim() && !user?.smtp_configured) {
      return setError("Please enter your 16-character Gmail App Password (or click Skip for now).");
    }
    setSavingSmtp(true);
    try {
      await onSaveMailSettings({
        sender_name: fullName.trim(),
        smtp_user: smtpUser.trim(),
        smtp_password: smtpPassword.trim() || null,
        smtp_host: "smtp.gmail.com",
        smtp_port: 587,
        imap_host: "imap.gmail.com",
        imap_port: 993,
      });
      setStep(9);
    } finally {
      setSavingSmtp(false);
    }
  };

  const handleFinish = async () => {
    setCompleting(true);
    try {
      await onSaveProfile(buildProfilePayload());
      await onComplete();
    } finally {
      setCompleting(false);
    }
  };

  const progressPct = ((step + 1) / TOTAL_STEPS) * 100;
  const stepCode = String(step + 1).padStart(2, "0");
  const totalCode = String(TOTAL_STEPS).padStart(2, "0");

  return (
    <div className="ob-shell">
      <div className="ob-top-progress">
        <div className="ob-top-progress-fill" style={{ width: `${progressPct}%` }} />
      </div>

      <header className="ob-header">
        <a
          href="/"
          style={{ display: "flex", alignItems: "center", gap: 10, textDecoration: "none", color: "var(--ink)", cursor: "pointer" }}
          onClick={(e) => {
            if (onGoHome) {
              e.preventDefault();
              onGoHome();
            }
          }}
        >
          <span className="brand-square">R</span>
          <span className="home-logo-text" style={{ fontSize: "1.05rem" }}>
            Reachio
          </span>
        </a>

        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <ThemeSlider value={themeT} onChange={onThemeChange} />
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={handleFinish}
            disabled={completing}
          >
            Skip setup
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onLogout}>
            Sign out
          </button>
        </div>
      </header>

      <main className="ob-stage">
        <div key={step} className="ob-question-wrap">
          <div className="ob-step-tag">
            <span>{stepCode}</span>
            <span style={{ opacity: 0.45 }}>/</span>
            <span style={{ opacity: 0.6 }}>{totalCode}</span>
            <span style={{ opacity: 0.45 }}>·</span>
            <span>REACHIO ONBOARDING</span>
          </div>

          {error && (
            <div className="ob-error-banner">
              {error}
            </div>
          )}

          {/* 01: Full Name */}
          {step === 0 && (
            <div>
              <h1 className="ob-question-title">
                First, what should we <span className="serif-italic">call you?</span>
              </h1>
              <p className="ob-question-sub">
                Your name appears in your email signature and outreach introductions.
              </p>
              <input
                ref={inputRef}
                type="text"
                className="ob-big-input"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Type your full name..."
              />
              <div className="ob-actions">
                <span className="ob-enter-hint">Press Enter ↵</span>
                <button type="button" className="btn-hero-primary" onClick={() => goNext()}>
                  Continue →
                </button>
              </div>
            </div>
          )}

          {/* 02: Email */}
          {step === 1 && (
            <div>
              <h1 className="ob-question-title">
                Where should HR <span className="serif-italic">replies</span> land?
              </h1>
              <p className="ob-question-sub">
                Confirm the contact email you want recruiters to see on your profile.
              </p>
              <input
                ref={inputRef}
                type="email"
                className="ob-big-input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="you@gmail.com"
              />
              <div className="ob-actions">
                <button type="button" className="btn btn-secondary" onClick={() => setStep(0)}>
                  ← Back
                </button>
                <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                  <span className="ob-enter-hint">Press Enter ↵</span>
                  <button type="button" className="btn-hero-primary" onClick={() => goNext()}>
                    Continue →
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* 03: Phone Number */}
          {step === 2 && (
            <div>
              <h1 className="ob-question-title">
                What&apos;s your <span className="serif-italic">phone number?</span>
              </h1>
              <p className="ob-question-sub">
                Included in your outreach signature so HRs can reach you directly for interviews.
              </p>
              <input
                ref={inputRef}
                type="tel"
                className="ob-big-input"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="+91 98765 43210"
              />
              <div className="ob-actions">
                <button type="button" className="btn btn-secondary" onClick={() => setStep(1)}>
                  ← Back
                </button>
                <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                  <span className="ob-enter-hint">Press Enter ↵</span>
                  <button type="button" className="btn-hero-primary" onClick={() => goNext()}>
                    Continue →
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* 04: Experience */}
          {step === 3 && (
            <div>
              <h1 className="ob-question-title">
                How many years of <span className="serif-italic">experience</span> do you have?
              </h1>
              <p className="ob-question-sub">
                Pick a preset or enter an exact number below.
              </p>

              <div className="ob-options-grid">
                {EXP_PRESETS.map((opt) => (
                  <button
                    key={opt.label}
                    type="button"
                    className={`ob-option-card ${Number(experience) === opt.value ? "selected" : ""}`}
                    onClick={() => {
                      setExperience(opt.value);
                      goNext({ experience: opt.value });
                    }}
                  >
                    <span>{opt.label}</span>
                    <span className="mono" style={{ fontSize: "0.75rem", opacity: 0.7 }}>
                      →
                    </span>
                  </button>
                ))}
              </div>

              <input
                ref={inputRef}
                type="number"
                step="0.5"
                min="0"
                max="40"
                className="ob-big-input"
                value={experience}
                onChange={(e) => setExperience(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Exact years (e.g. 2.5)"
              />

              <div className="ob-actions">
                <button type="button" className="btn btn-secondary" onClick={() => setStep(2)}>
                  ← Back
                </button>
                <button type="button" className="btn-hero-primary" onClick={() => goNext()}>
                  Continue →
                </button>
              </div>
            </div>
          )}

          {/* 05: Notice Period */}
          {step === 4 && (
            <div>
              <h1 className="ob-question-title">
                What&apos;s your <span className="serif-italic">notice period?</span>
              </h1>
              <p className="ob-question-sub">
                Recruiters filter candidates heavily by availability — select yours.
              </p>

              <div className="ob-options-grid">
                {NOTICE_OPTIONS.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    className={`ob-option-card ${noticePeriod === opt ? "selected" : ""}`}
                    onClick={() => {
                      setNoticePeriod(opt);
                      goNext({ noticePeriod: opt });
                    }}
                  >
                    <span>{opt}</span>
                    <span className="mono" style={{ fontSize: "0.75rem", opacity: 0.7 }}>
                      →
                    </span>
                  </button>
                ))}
              </div>

              <div className="ob-actions">
                <button type="button" className="btn btn-secondary" onClick={() => setStep(3)}>
                  ← Back
                </button>
                <button type="button" className="btn-hero-primary" onClick={() => goNext()}>
                  Continue →
                </button>
              </div>
            </div>
          )}

          {/* 06: Target Roles */}
          {step === 5 && (
            <div>
              <h1 className="ob-question-title">
                Which roles are you <span className="serif-italic">targeting?</span>
              </h1>
              <p className="ob-question-sub">
                Tap roles below or type your own (comma-separated).
              </p>

              <input
                ref={inputRef}
                type="text"
                className="ob-big-input"
                value={rolesText}
                onChange={(e) => setRolesText(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="AI/ML Engineer, SDE, Backend Engineer"
              />

              <div className="role-chips-wrap">
                {SUGGESTED_ROLES.map((role) => {
                  const selected = parsedRoles.some(
                    (r) => r.toLowerCase() === role.toLowerCase()
                  );
                  return (
                    <button
                      key={role}
                      type="button"
                      className={`role-chip ${selected ? "selected" : ""}`}
                      onClick={() => toggleSuggestedRole(role)}
                    >
                      {selected ? "✓ " : "+ "}
                      {role}
                    </button>
                  );
                })}
              </div>

              <div className="ob-actions">
                <button type="button" className="btn btn-secondary" onClick={() => setStep(4)}>
                  ← Back
                </button>
                <button
                  type="button"
                  className="btn-hero-primary"
                  disabled={saving}
                  onClick={() => goNext()}
                >
                  {saving ? "Saving Profile..." : "Save & Upload Resume →"}
                </button>
              </div>
            </div>
          )}

          {/* 07: Resume Submission */}
          {step === 6 && (
            <div>
              <h1 className="ob-question-title">
                Drop your <span className="serif-italic">resume</span> here
              </h1>
              <p className="ob-question-sub">
                Reachio extracts your skills with AI and attaches this file to every HR email.
              </p>

              <label
                className={`dropzone-box ${profile?.resume_filename ? "has-file" : ""}`}
                onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); }}
                onDrop={async (e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  const f = e.dataTransfer?.files?.[0];
                  if (f && !uploadingResume) {
                    await handleResumeChange({ target: { files: [f] } });
                  }
                }}
              >
                <input
                  type="file"
                  accept=".pdf,.docx"
                  style={{ display: "none" }}
                  onChange={handleResumeChange}
                  disabled={uploadingResume}
                />
                {uploadingResume ? (
                  <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
                    <span className="ai-spinner ai-spinner-lg" />
                    <div className="dropzone-title">Parsing resume with AI...</div>
                    <div className="dropzone-hint">Extracting skills and career highlights</div>
                  </div>
                ) : profile?.resume_filename ? (
                  <div>
                    <div className="dropzone-title" style={{ color: "var(--teal)" }}>
                      ✓ {profile.resume_filename} uploaded
                    </div>
                    <div className="dropzone-hint">
                      {profile.skills?.length || 0} skills extracted · Click to replace
                    </div>
                  </div>
                ) : (
                  <div>
                    <div className="dropzone-title">Click to upload PDF or DOCX</div>
                    <div className="dropzone-hint">Recommended: latest 1–2 page PDF resume</div>
                  </div>
                )}
              </label>

              <div className="ob-actions">
                <button type="button" className="btn btn-secondary" onClick={() => setStep(5)}>
                  ← Back
                </button>
                <div style={{ display: "flex", gap: 8 }}>
                  {!profile?.resume_filename && (
                    <button type="button" className="btn btn-secondary" onClick={() => setStep(7)}>
                      Skip for now
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn-hero-primary"
                    disabled={uploadingResume}
                    onClick={() => setStep(7)}
                  >
                    Continue to HR CSV →
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* 08: HR CSV Upload */}
          {step === 7 && (
            <div>
              <h1 className="ob-question-title">
                Import your <span className="serif-italic">HR contacts</span> CSV
              </h1>
              <p className="ob-question-sub">
                Upload a CSV with HR/recruiter emails (e.g.{" "}
                <code className="mono">hr_name</code>, <code className="mono">company_name</code>,{" "}
                <code className="mono">email</code>).
              </p>

              <label
                className={`dropzone-box ${leadCount > 0 ? "has-file" : ""}`}
                onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); }}
                onDrop={async (e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  const f = e.dataTransfer?.files?.[0];
                  if (f && !uploadingCsv) {
                    await handleCsvChange({ target: { files: [f] } });
                  }
                }}
              >
                <input
                  type="file"
                  accept=".csv"
                  style={{ display: "none" }}
                  onChange={handleCsvChange}
                  disabled={uploadingCsv}
                />
                {uploadingCsv ? (
                  <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
                    <span className="ai-spinner ai-spinner-lg" />
                    <div className="dropzone-title">Importing HR leads...</div>
                    <div className="dropzone-hint">Validating emails &amp; removing duplicates</div>
                  </div>
                ) : leadCount > 0 ? (
                  <div>
                    <div className="dropzone-title" style={{ color: "var(--teal)" }}>
                      ✓ {leadCount} HR Lead(s) Ready in Queue
                    </div>
                    <div className="dropzone-hint">
                      {csvImportSummary || "Click to upload another CSV"}
                    </div>
                  </div>
                ) : (
                  <div>
                    <div className="dropzone-title">Click to upload HR Leads CSV</div>
                    <div className="dropzone-hint">
                      You can also sync Google Sheets anytime inside Lead Sources
                    </div>
                  </div>
                )}
              </label>

              <div className="ob-actions">
                <button type="button" className="btn btn-secondary" onClick={() => setStep(6)}>
                  ← Back
                </button>
                <div style={{ display: "flex", gap: 8 }}>
                  {leadCount === 0 && (
                    <button type="button" className="btn btn-secondary" onClick={() => setStep(8)}>
                      Skip for now
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn-hero-primary"
                    disabled={uploadingCsv}
                    onClick={() => setStep(8)}
                  >
                    Configure SMTP Email →
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* 09: SMTP Email & App Password */}
          {step === 8 && (
            <div>
              <h1 className="ob-question-title">
                Connect your <span className="serif-italic">Gmail SMTP</span>
              </h1>
              <p className="ob-question-sub">
                Emails are sent directly from your own inbox. Your App Password is encrypted with Fernet before storage.
              </p>

              <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
                <label>
                  Gmail / SMTP Email Address
                  <input
                    ref={inputRef}
                    type="email"
                    className="ob-big-input"
                    value={smtpUser}
                    onChange={(e) => setSmtpUser(e.target.value)}
                    placeholder="you@gmail.com"
                  />
                </label>

                <label>
                  Gmail App Password (16 characters)
                  <div className="password-wrap">
                    <input
                      type={showSmtpPw ? "text" : "password"}
                      className="ob-big-input"
                      style={{ paddingRight: 64 }}
                      value={smtpPassword}
                      onChange={(e) => setSmtpPassword(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleSaveSmtpStep();
                        }
                      }}
                      placeholder={user?.smtp_configured ? "•••••••••••• (saved — leave blank to keep)" : "xxxx xxxx xxxx xxxx"}
                    />
                    <button
                      type="button"
                      className="pw-toggle"
                      onClick={() => setShowSmtpPw((v) => !v)}
                    >
                      {showSmtpPw ? "Hide" : "Show"}
                    </button>
                  </div>
                </label>

                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
                  <p className="hint" style={{ marginTop: 0 }}>
                    It&apos;s super easy and takes just <strong>1 minute</strong> to generate a Gmail App Password.
                  </p>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setShowAppPwModal(true)}
                  >
                    How to get App Password?
                  </button>
                </div>
              </div>

              <div className="ob-actions">
                <button type="button" className="btn btn-secondary" onClick={() => setStep(7)}>
                  ← Back
                </button>
                <div style={{ display: "flex", gap: 8 }}>
                  <button type="button" className="btn btn-secondary" onClick={() => setStep(9)}>
                    Skip for now
                  </button>
                  <button
                    type="button"
                    className="btn-hero-primary"
                    disabled={savingSmtp}
                    onClick={handleSaveSmtpStep}
                  >
                    {savingSmtp ? "Encrypting & Saving..." : "Save SMTP & Review →"}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* 10: Launch */}
          {step === 9 && (
            <div>
              <h1 className="ob-question-title">
                All set, <span className="serif-italic">{fullName.split(" ")[0] || "there"}.</span>
              </h1>
              <p className="ob-question-sub">
                Your Reachio workspace is configured and ready for outreach.
              </p>

              <div className="ob-summary-grid">
                <div className="summary-tile">
                  <div className="summary-tile-label">Contact</div>
                  <div className="summary-tile-val">{email || "—"}</div>
                  <div style={{ fontSize: "0.82rem", color: "var(--ink-secondary)", marginTop: 2 }}>
                    {phone || "—"}
                  </div>
                </div>

                <div className="summary-tile">
                  <div className="summary-tile-label">Experience &amp; Notice</div>
                  <div className="summary-tile-val">
                    {experience} yrs · {noticePeriod}
                  </div>
                </div>

                <div className="summary-tile">
                  <div className="summary-tile-label">Target Roles</div>
                  <div className="summary-tile-val">
                    {parsedRoles.length ? parsedRoles.join(", ") : "—"}
                  </div>
                </div>

                <div className="summary-tile">
                  <div className="summary-tile-label">Resume, Leads &amp; SMTP</div>
                  <div className="summary-tile-val">
                    {profile?.resume_filename ? `✓ ${profile.resume_filename}` : "No resume yet"}
                  </div>
                  <div style={{ fontSize: "0.8rem", color: "var(--teal)", marginTop: 3, fontWeight: 600 }}>
                    {leadCount} HR Lead(s) · {user?.smtp_configured ? "SMTP Ready ✓" : "SMTP Not Set"}
                  </div>
                </div>
              </div>

              <div className="ob-actions">
                <button type="button" className="btn btn-secondary" onClick={() => setStep(8)}>
                  ← Back
                </button>
                <button
                  type="button"
                  className="btn-hero-primary"
                  disabled={completing}
                  onClick={handleFinish}
                >
                  {completing ? "Launching..." : "Launch Reachio Dashboard →"}
                </button>
              </div>
            </div>
          )}
        </div>
      </main>

      {showAppPwModal && (
        <div className="modal" onClick={() => setShowAppPwModal(false)}>
          <div
            className="modal-content"
            style={{ maxWidth: 500 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <div>
                <h3>Get your Gmail App Password</h3>
                <span className="badge badge-info" style={{ marginTop: 6 }}>
                  Easy · Takes ~1 minute
                </span>
              </div>
              <button
                type="button"
                className="close-btn"
                onClick={() => setShowAppPwModal(false)}
                aria-label="Close"
              >
                ×
              </button>
            </div>

            <div className="modal-body">
              <p style={{ fontSize: "0.88rem", color: "var(--ink-secondary)" }}>
                Google requires a 16-character App Password instead of your main Gmail password
                for secure SMTP sending. Follow these 4 quick steps:
              </p>

              <ol className="app-pw-steps">
                <li>
                  Open your{" "}
                  <a
                    href="https://myaccount.google.com/security"
                    target="_blank"
                    rel="noreferrer"
                    style={{ color: "var(--accent)", fontWeight: 600 }}
                  >
                    Google Account Security
                  </a>{" "}
                  page.
                </li>
                <li>
                  Ensure <strong>2-Step Verification</strong> is turned <strong>ON</strong>.
                </li>
                <li>
                  Open{" "}
                  <a
                    href="https://myaccount.google.com/apppasswords"
                    target="_blank"
                    rel="noreferrer"
                    style={{ color: "var(--accent)", fontWeight: 600 }}
                  >
                    Google App Passwords
                  </a>{" "}
                  (or search &ldquo;App passwords&rdquo; in Google Account).
                </li>
                <li>
                  Type <strong>Reachio</strong> as the app name, click <strong>Create</strong>,
                  and paste the 16-character code here.
                </li>
              </ol>
            </div>

            <div className="modal-footer">
              <a
                href="https://myaccount.google.com/apppasswords"
                target="_blank"
                rel="noreferrer"
                className="btn btn-secondary"
                style={{ textDecoration: "none" }}
              >
                Open Google App Passwords ↗
              </a>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setShowAppPwModal(false)}
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
