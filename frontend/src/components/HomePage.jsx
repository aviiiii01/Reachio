import React, { useEffect, useRef, useState } from "react";
import ThemeSlider from "./ThemeSlider";

const ROTATING_WORDS = [
  "Interviews.",
  "HR Replies.",
  "Referrals.",
  "Job Offers.",
];

const PREVIEW_LEADS = [
  { name: "Ananya Sharma", company: "Razorpay · Talent Acquisition", status: "Replied", badge: "status-Replied" },
  { name: "Rohan Mehta", company: "Zepto · Engineering HR", status: "Sent", badge: "status-Sent" },
  { name: "Priya Nair", company: "Postman · People Ops", status: "Drafted", badge: "status-Drafted" },
];

const TRUSTED_COMPANIES = [
  "Razorpay",
  "Zepto",
  "Postman",
  "CRED",
  "Atlassian",
  "Swiggy",
  "BrowserStack",
  "Meesho",
  "Flipkart",
  "PhonePe",
  "Groww",
  "Zomato",
  "Ola",
  "Paytm",
  "Myntra",
  "ShareChat",
  "Juspay",
  "Navi",
  "Slice",
  "Jupiter",
  "Setu",
  "Leadsquared",
  "Zoho",
  "Freshworks",
  "Cleartax",
  "Darwinbox",
  "Chargebee",
  "Hasura",
  "Innovaccer",
];

const DASHBOARD_MOCK_ROWS = [
  { hr: "Ananya Sharma", company: "Razorpay", email: "ananya.s@razorpay.com", status: "Replied", badge: "status-Replied" },
  { hr: "Rohan Mehta", company: "Zepto", email: "rohan.hr@zeptonow.com", status: "Sent", badge: "status-Sent" },
  { hr: "Priya Nair", company: "Postman", email: "priya.nair@postman.com", status: "Drafted", badge: "status-Drafted" },
  { hr: "Karthik Rao", company: "CRED", email: "karthik.talent@cred.club", status: "Sent", badge: "status-Sent" },
  { hr: "Meera Iyer", company: "BrowserStack", email: "meera.iyer@browserstack.com", status: "Pending", badge: "status-Pending" },
];

const USER_REVIEWS = [
  {
    initials: "AK",
    name: "Aarav Kulkarni",
    role: "AI/ML Engineer · Landed 4 interviews in 2 weeks",
    quote:
      "I uploaded 120 HR contacts from a CSV, parsed my resume in seconds, and got 11 recruiter replies directly in my Gmail inbox. Way cleaner than spreadsheets.",
  },
  {
    initials: "SN",
    name: "Sneha Nair",
    role: "Backend SDE · Ex-Startup to Series C",
    quote:
      "The one-by-one onboarding took under two minutes, and the AI template actually sounds like a human engineer wrote it — not a spammy mail merge.",
  },
  {
    initials: "RV",
    name: "Rishabh Verma",
    role: "Full Stack Developer · Immediate Joiner",
    quote:
      "Having Live SMTP with cooldown delays plus automatic IMAP reply detection saved me hours every week. I never accidentally followed up twice.",
  },
];

function RevealOnScroll({ children, delay = 0, className = "" }) {
  const ref = useRef(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.12, rootMargin: "0px 0px -32px 0px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      className={`reveal-up ${visible ? "is-visible" : ""} ${className}`}
      style={{ transitionDelay: `${delay}ms` }}
    >
      {children}
    </div>
  );
}

function ScreenshotStack() {
  const sectionRef = useRef(null);
  const [progress, setProgress] = useState(0);
  const [demoNotice, setDemoNotice] = useState("Immediate Joiner");
  const [demoSkills, setDemoSkills] = useState([
    "Python",
    "FastAPI",
    "React",
    "PyTorch",
    "PostgreSQL",
    "Docker",
  ]);
  const [demoSubject, setDemoSubject] = useState(
    "AI/ML Engineer · 2.5 yrs exp · Immediate Joiner"
  );
  const [demoBody, setDemoBody] = useState(
    "Hi {{hr_name}}, noticed {{company_name}} is scaling its engineering team. I bring 2.5 yrs building production FastAPI & GenAI systems..."
  );

  const toggleDemoSkill = (sk) => {
    setDemoSkills((prev) =>
      prev.includes(sk) ? prev.filter((x) => x !== sk) : [...prev, sk]
    );
  };

  useEffect(() => {
    let rafId = 0;
    const update = () => {
      const el = sectionRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const total = Math.max(1, el.offsetHeight - window.innerHeight);
      const scrolled = Math.min(total, Math.max(0, -rect.top + 64));
      setProgress(scrolled / total);
    };
    const onScroll = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", update);
    };
  }, []);

  const cards = [
    {
      id: "dashboard",
      tag: "01 · OUTREACH WORKSPACE",
      url: "reachio.app/workspace",
      content: (
        <div style={{ display: "flex", flexDirection: "column", gap: 14, height: "100%" }}>
          <div className="dash-mock-kpis">
            <div className="dash-mock-kpi">
              <div className="dash-mock-kpi-label">Total Leads</div>
              <div className="dash-mock-kpi-val tabular">148</div>
            </div>
            <div className="dash-mock-kpi">
              <div className="dash-mock-kpi-label">Drafted</div>
              <div className="dash-mock-kpi-val tabular">36</div>
            </div>
            <div className="dash-mock-kpi">
              <div className="dash-mock-kpi-label">Sent</div>
              <div className="dash-mock-kpi-val tabular">92</div>
            </div>
            <div className="dash-mock-kpi">
              <div className="dash-mock-kpi-label">HR Replies</div>
              <div className="dash-mock-kpi-val tabular" style={{ color: "var(--teal)" }}>14</div>
            </div>
          </div>
          <div className="dash-mock-table-card" style={{ flex: 1 }}>
            <div className="dash-mock-row header">
              <span>HR Name</span>
              <span>Company</span>
              <span>Email</span>
              <span>Status</span>
            </div>
            {DASHBOARD_MOCK_ROWS.slice(0, 4).map((row) => (
              <div key={row.email} className="dash-mock-row">
                <span style={{ fontWeight: 600 }}>{row.hr}</span>
                <span style={{ color: "var(--ink-secondary)" }}>{row.company}</span>
                <span className="mono" style={{ fontSize: "0.73rem", color: "var(--ink-muted)" }}>{row.email}</span>
                <span><span className={`badge ${row.badge}`}>{row.status}</span></span>
              </div>
            ))}
          </div>
        </div>
      ),
    },
    {
      id: "onboarding",
      tag: "02 · 1-BY-1 ONBOARDING",
      url: "reachio.app/onboarding",
      content: (
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", height: "100%", maxWidth: 560, margin: "0 auto", width: "100%" }}>
          <div className="mono" style={{ fontSize: "0.74rem", color: "var(--accent)", fontWeight: 600, marginBottom: 8 }}>
            05 / 10 · REACHIO ONBOARDING
          </div>
          <div style={{ fontFamily: "var(--font-display)", fontSize: "1.65rem", fontWeight: 700, letterSpacing: "-0.025em", marginBottom: 6 }}>
            What&apos;s your <span className="serif-italic">notice period?</span>
          </div>
          <p style={{ fontSize: "0.86rem", color: "var(--ink-secondary)", marginBottom: 18 }}>
            Recruiters filter candidates heavily by availability — select yours.
          </p>
          <div className="ob-options-grid" style={{ marginBottom: 0 }}>
            {["Immediate Joiner", "15 Days", "30 Days", "60 Days"].map((opt) => (
              <button
                key={opt}
                type="button"
                className={`ob-option-card ${demoNotice === opt ? "selected" : ""}`}
                onClick={() => setDemoNotice(opt)}
              >
                <span>{opt}</span>
                <span className="mono" style={{ fontSize: "0.74rem" }}>→</span>
              </button>
            ))}
          </div>
        </div>
      ),
    },
    {
      id: "template",
      tag: "03 · AI RESUME & TEMPLATE STUDIO",
      url: "reachio.app/templates",
      content: (
        <div style={{ display: "grid", gridTemplateColumns: "0.95fr 1.25fr", gap: 16, height: "100%", alignItems: "stretch" }}>
          <div className="dash-mock-kpi" style={{ display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
            <div>
              <div className="dash-mock-kpi-label">Parsed Resume Skills (Click to toggle)</div>
              <div style={{ fontFamily: "var(--font-display)", fontWeight: 700, fontSize: "0.95rem", marginTop: 6 }}>
                Candidate_Resume.pdf
              </div>
              <div className="role-chips-wrap" style={{ marginTop: 10 }}>
                {["Python", "FastAPI", "React", "PyTorch", "PostgreSQL", "Docker"].map((sk) => {
                  const active = demoSkills.includes(sk);
                  return (
                    <button
                      key={sk}
                      type="button"
                      className={`role-chip ${active ? "selected" : ""}`}
                      style={{ padding: "4px 10px", fontSize: "0.72rem" }}
                      onClick={() => toggleDemoSkill(sk)}
                    >
                      {active ? "✓ " : "+ "}
                      {sk}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="mono" style={{ fontSize: "0.72rem", color: "var(--teal)" }}>
              ✓ {demoSkills.length} skill(s) selected · Auto-attached
            </div>
          </div>
          <div className="dash-mock-kpi" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <div className="dash-mock-kpi-label">AI Generated Template (Editable)</div>
            <input
              type="text"
              value={demoSubject}
              onChange={(e) => setDemoSubject(e.target.value)}
              style={{ fontSize: "0.81rem", fontWeight: 600, padding: "7px 10px" }}
            />
            <textarea
              value={demoBody}
              onChange={(e) => setDemoBody(e.target.value)}
              rows={5}
              style={{ fontSize: "0.79rem", lineHeight: 1.55, resize: "none", flex: 1 }}
            />
          </div>
        </div>
      ),
    },
    {
      id: "smtp",
      tag: "04 · LIVE SMTP & IMAP TRACKER",
      url: "reachio.app/mail-settings",
      content: (
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", height: "100%", gap: 14 }}>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <div className="dash-mock-kpi">
              <div className="dash-mock-kpi-label">Encrypted SMTP</div>
              <div style={{ fontFamily: "var(--font-display)", fontSize: "1.05rem", fontWeight: 700, marginTop: 4 }}>
                smtp.gmail.com:587
              </div>
              <div style={{ fontSize: "0.76rem", color: "var(--teal)", marginTop: 4 }}>
                ✓ App Password Fernet-encrypted
              </div>
            </div>
            <div className="dash-mock-kpi">
              <div className="dash-mock-kpi-label">IMAP Reply Watcher</div>
              <div style={{ fontFamily: "var(--font-display)", fontSize: "1.05rem", fontWeight: 700, marginTop: 4 }}>
                14 Replies Matched
              </div>
              <div style={{ fontSize: "0.76rem", color: "var(--ink-secondary)", marginTop: 4 }}>
                Auto-stops follow-ups on reply
              </div>
            </div>
          </div>
          <div className="queue-status" style={{ marginBottom: 0 }}>
            <div className="queue-status-top">
              <strong>Live Campaign Queue · 36 / 40 Sent</strong>
              <span className="badge status-Sent">Cooldown: 20s</span>
            </div>
            <div className="progress-track">
              <div className="progress-fill" style={{ width: "90%" }} />
            </div>
          </div>
        </div>
      ),
    },
  ];

  const cardProgress = progress * (cards.length - 1);
  const activeIndex = Math.min(cards.length - 1, Math.round(cardProgress));

  return (
    <section id="preview" ref={sectionRef} className="stack-scroll-section">
      <div className="stack-sticky-viewport">
        <div className="stack-header">
          <div className="section-eyebrow">Inside the Platform</div>
          <h2 className="section-title">
            RECENT <span className="serif-italic">Screens</span>
          </h2>
          <p className="section-desc" style={{ marginTop: 6 }}>
            Scroll to peel through the Dashboard, 1-by-1 Onboarding, AI Studio &amp; Live SMTP
          </p>
        </div>

        <div className="stack-deck">
          {cards.map((card, i) => {
            const local = cardProgress - i;
            let transform = "";
            let opacity = 1;

            if (local > 0) {
              const peel = Math.min(1, local);
              const ty = peel * 115;
              const sc = 1 - peel * 0.04;
              transform = `translateY(${ty}%) scale(${sc})`;
              opacity = Math.max(0, 1 - Math.pow(peel, 1.7));
            } else {
              const depth = Math.max(0, -local);
              const ty = -depth * 18;
              const sc = 1 - depth * 0.035;
              transform = `translateY(${ty}px) scale(${sc})`;
              opacity = depth > 2.7 ? 0 : 1;
            }

            return (
              <div
                key={card.id}
                className="stack-card"
                style={{
                  zIndex: cards.length - i,
                  transform,
                  opacity,
                  pointerEvents: local > 0.5 ? "none" : "auto",
                }}
              >
                <div className="stack-card-bar">
                  <div className="preview-dots">
                    <span />
                    <span />
                    <span />
                  </div>
                  <div className="dash-url-pill">{card.url}</div>
                  <span className="stack-card-tag">{card.tag}</span>
                </div>
                <div className="stack-card-body">{card.content}</div>
              </div>
            );
          })}
        </div>

        <div className="stack-progress-dots" aria-hidden="true">
          {cards.map((c, idx) => (
            <span key={c.id} className={`stack-dot ${idx === activeIndex ? "active" : ""}`} />
          ))}
        </div>
      </div>
    </section>
  );
}

export default function HomePage({ onGetStarted, onSignIn, user, onGoDashboard, themeT, onThemeChange }) {
  const [wordIndex, setWordIndex] = useState(0);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const interval = setInterval(() => {
      setWordIndex((prev) => (prev + 1) % ROTATING_WORDS.length);
    }, 2800);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY;
      setScrolled((prev) => (prev ? y > 16 : y > 48));
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const scrollToSection = (id) => {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <div className="home-shell">
      <header className={`home-nav ${scrolled ? "is-scrolled" : ""}`}>
        <div className="home-nav-inner">
          <button
            type="button"
            className="home-logo"
            onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          >
            <span className="brand-square">R</span>
            <span className="home-logo-text">Reachio</span>
          </button>

          <nav className="home-nav-links">
            <button type="button" onClick={() => scrollToSection("preview")}>Dashboard</button>
            <button type="button" onClick={() => scrollToSection("workflow")}>How it works</button>
            <button type="button" onClick={() => scrollToSection("features")}>Features</button>
            <button type="button" onClick={() => scrollToSection("reviews")}>Reviews</button>
          </nav>

          <div className="home-nav-actions">
            <ThemeSlider value={themeT} onChange={onThemeChange} />
            {user ? (
              <button type="button" className="btn-nav-cta" onClick={onGoDashboard}>
                <span>Open Dashboard</span>
                <span aria-hidden="true">→</span>
              </button>
            ) : (
              <>
                <button type="button" className="btn-nav-ghost" onClick={onSignIn}>
                  Sign In
                </button>
                <button type="button" className="btn-nav-cta" onClick={onGetStarted}>
                  <span>Get Started</span>
                  <span aria-hidden="true">→</span>
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="home-container">
        {/* Hero */}
        <section className="hero-section">
          <div>
            <div className="hero-eyebrow">
              DIRECT TO HIRING TEAMS · BUILT FOR JOB SEEKERS
            </div>

            <h1 className="hero-title">
              Cold HR outreach that turns applications into{" "}
              <span className="hero-rotating-wrap">
                <span key={wordIndex} className="hero-rotating-word">
                  {ROTATING_WORDS[wordIndex]}
                </span>
              </span>
            </h1>

            <p className="hero-subtitle">
              Reachio parses your resume, ingests HR contacts from CSV or Google Sheets,
              crafts tailored outreach emails with AI, and sends directly from your own
              Gmail with automatic reply tracking.
            </p>

            <div className="hero-cta-row">
              <button type="button" className="btn-hero-primary" onClick={onGetStarted}>
                <span>Start Free Onboarding</span>
                <span aria-hidden="true">→</span>
              </button>
              <button type="button" className="btn-hero-secondary" onClick={onSignIn}>
                Sign in to Workspace
              </button>
            </div>

            <div className="hero-trust-row">
              <span className="hero-trust-item">
                <span className="hero-trust-check">✓</span> Resume auto-attached
              </span>
              <span className="hero-trust-item">
                <span className="hero-trust-check">✓</span> Encrypted Gmail SMTP
              </span>
              <span className="hero-trust-item">
                <span className="hero-trust-check">✓</span> Live IMAP reply detection
              </span>
            </div>
          </div>

          {/* Compact Live Hero Preview */}
          <div className="hero-preview-wrap">
            <div className="hero-preview-card">
              <div className="preview-topbar">
                <div className="preview-dots">
                  <span />
                  <span />
                  <span />
                </div>
                <span className="preview-status-pill">Reachio · Live SMTP Queue</span>
              </div>

              <div className="preview-metrics">
                <div className="preview-metric-box">
                  <div className="preview-metric-label">HR Leads</div>
                  <div className="preview-metric-val tabular">148</div>
                </div>
                <div className="preview-metric-box">
                  <div className="preview-metric-label">Sent</div>
                  <div className="preview-metric-val tabular">92</div>
                </div>
                <div className="preview-metric-box">
                  <div className="preview-metric-label">Replies</div>
                  <div className="preview-metric-val tabular" style={{ color: "var(--teal)" }}>
                    14
                  </div>
                </div>
              </div>

              <div className="preview-feed">
                {PREVIEW_LEADS.map((item) => (
                  <div key={item.name} className="preview-feed-row">
                    <div className="preview-feed-info">
                      <span className="preview-feed-name">{item.name}</span>
                      <span className="preview-feed-sub">{item.company}</span>
                    </div>
                    <span className={`badge ${item.badge}`}>{item.status}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="preview-floating-chip">
              <span className="ai-spinner" />
              <span>AI Tailoring + Resume Attached</span>
            </div>
          </div>
        </section>

        {/* Trusted Companies */}
        <RevealOnScroll>
          <section className="trusted-strip">
            <div className="trusted-label">
              Trusted by job seekers reaching hiring teams at
            </div>
            <div className="trusted-marquee-wrap">
              <div className="trusted-logos">
                {/* Render list twice for seamless infinite scroll */}
                <div className="trusted-logos-half">
                  {TRUSTED_COMPANIES.map((company) => (
                    <span key={company} className="trusted-logo-item">
                      {company}
                    </span>
                  ))}
                </div>
                <div className="trusted-logos-half" aria-hidden="true">
                  {TRUSTED_COMPANIES.map((company) => (
                    <span key={`dup-${company}`} className="trusted-logo-item">
                      {company}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </section>
        </RevealOnScroll>

        {/* Scroll-Peel Stacked Screenshots Showcase */}
        <ScreenshotStack />

        {/* How it works */}
        <section id="workflow" className="home-section">
          <RevealOnScroll>
            <div className="section-header">
              <div className="section-eyebrow">Guided Onboarding</div>
              <h2 className="section-title">From resume upload to HR inbox in three steps</h2>
              <p className="section-desc">
                Sign up once, complete your conversational Reachio setup, and launch your outreach pipeline.
              </p>
            </div>
          </RevealOnScroll>

          <div className="steps-grid">
            <RevealOnScroll delay={60}>
              <div className="step-feature-card">
                <div className="step-num-badge">01</div>
                <h3>Profile &amp; Resume Parsing</h3>
                <p>
                  Add your phone, experience, notice period, and target roles, then upload your
                  PDF/DOCX resume. Reachio extracts your skills and highlights automatically.
                </p>
              </div>
            </RevealOnScroll>

            <RevealOnScroll delay={140}>
              <div className="step-feature-card">
                <div className="step-num-badge">02</div>
                <h3>Import HR Leads &amp; Connect SMTP</h3>
                <p>
                  Upload your recruiter CSV or connect a Google Sheet, and link your Gmail App
                  Password (Fernet-encrypted) so emails send from your own address.
                </p>
              </div>
            </RevealOnScroll>

            <RevealOnScroll delay={220}>
              <div className="step-feature-card">
                <div className="step-num-badge">03</div>
                <h3>AI Draft, Send &amp; Track Replies</h3>
                <p>
                  Generate tailored messages or use your saved template, send safely via Live SMTP
                  with rate-limit cooldowns, and detect HR replies automatically via IMAP.
                </p>
              </div>
            </RevealOnScroll>
          </div>
        </section>

        {/* Features */}
        <section id="features" className="home-section">
          <RevealOnScroll>
            <div className="section-header">
              <div className="section-eyebrow">Built for Precision</div>
              <h2 className="section-title">Everything you need for high-conversion outreach</h2>
              <p className="section-desc">
                Designed for engineers and job seekers who want structured, spam-free cold outreach.
              </p>
            </div>
          </RevealOnScroll>

          <div className="features-bento">
            <RevealOnScroll delay={60}>
              <div className="bento-card">
                <h3>AI Template &amp; Per-Lead Personalization</h3>
                <p>
                  Choose fast template mode with dynamic placeholders or full AI drafting powered by
                  your parsed resume highlights and custom recruiter instructions.
                </p>
              </div>
            </RevealOnScroll>

            <RevealOnScroll delay={120}>
              <div className="bento-card">
                <h3>Smart Queue &amp; Anti-Spam Cooldowns</h3>
                <p>
                  Control daily queue limits and per-email LLM/SMTP delays so your outreach stays
                  natural, reliable, and compliant with Gmail sending thresholds.
                </p>
              </div>
            </RevealOnScroll>

            <RevealOnScroll delay={180}>
              <div className="bento-card">
                <h3>Automatic IMAP Reply Detection</h3>
                <p>
                  Check replies in one click. Reachio matches incoming HR responses against your
                  sent leads so you never accidentally follow up twice.
                </p>
              </div>
            </RevealOnScroll>

            <RevealOnScroll delay={240}>
              <div className="bento-card">
                <h3>Isolated &amp; Encrypted Workspaces</h3>
                <p>
                  Every Reachio account has its own PostgreSQL-backed lead queue, resume storage,
                  and Fernet-encrypted Gmail App Password.
                </p>
              </div>
            </RevealOnScroll>
          </div>
        </section>

        {/* User Reviews */}
        <section id="reviews" className="home-section">
          <RevealOnScroll>
            <div className="section-header">
              <div className="section-eyebrow">Candidate Stories</div>
              <h2 className="section-title">
                Loved by engineers <span className="serif-italic">skipping</span> the job-board queue
              </h2>
              <p className="section-desc">
                Real feedback from job seekers using Reachio to get directly into HR inboxes.
              </p>
            </div>
          </RevealOnScroll>

          <div className="reviews-grid">
            {USER_REVIEWS.map((rev, idx) => (
              <RevealOnScroll key={rev.name} delay={idx * 90}>
                <article className="review-card" style={{ height: "100%" }}>
                  <div>
                    <div className="review-stars" aria-label="5 out of 5 stars">
                      ★★★★★
                    </div>
                    <p className="review-quote">&ldquo;{rev.quote}&rdquo;</p>
                  </div>

                  <div className="review-author">
                    <span className="review-avatar">{rev.initials}</span>
                    <div>
                      <div className="review-name">{rev.name}</div>
                      <div className="review-role">{rev.role}</div>
                    </div>
                  </div>
                </article>
              </RevealOnScroll>
            ))}
          </div>
        </section>

        {/* Bottom CTA */}
        <RevealOnScroll>
          <section className="home-cta-banner">
            <h2>Ready to land your next role faster?</h2>
            <p>
              Create your Reachio account, complete the guided onboarding in under 2 minutes, and
              start sending personalized HR outreach today.
            </p>
            <button type="button" className="btn-hero-primary" onClick={onGetStarted}>
              Create Your Reachio Account →
            </button>
          </section>
        </RevealOnScroll>
      </main>

      <footer className="home-footer">
        <div className="home-container home-footer-inner">
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span className="brand-square" style={{ width: 22, height: 22, fontSize: "0.72rem" }}>
              R
            </span>
            <strong style={{ color: "var(--ink)" }}>Reachio</strong>
            <span>— AI HR Outreach Platform</span>
          </div>
          <span>Isolated Multi-User Workspace · Live SMTP &amp; IMAP</span>
        </div>
      </footer>
    </div>
  );
}
