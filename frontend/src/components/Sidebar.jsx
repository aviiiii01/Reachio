import React from "react";

const NAV_ITEMS = [
  {
    id: "outreach",
    label: "Outreach & Leads",
    icon: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M22 2L11 13" />
        <path d="M22 2l-7 20-4-9-9-4 20-7z" />
      </svg>
    ),
  },
  {
    id: "resume",
    label: "Resume & Profile",
    icon: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
        <polyline points="14 2 14 8 20 8" />
        <line x1="16" y1="13" x2="8" y2="13" />
        <line x1="16" y1="17" x2="8" y2="17" />
      </svg>
    ),
  },
  {
    id: "sources",
    label: "Lead Sources",
    icon: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <ellipse cx="12" cy="5" rx="9" ry="3" />
        <path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3" />
        <path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5" />
      </svg>
    ),
  },
  {
    id: "template",
    label: "Email Template",
    icon: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 20h9" />
        <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
      </svg>
    ),
  },
  {
    id: "settings",
    label: "Mail Settings",
    icon: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="3" />
        <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
      </svg>
    ),
  },
];

export default function Sidebar({
  activeTab,
  onSelectTab,
  user,
  leadCount,
  hasResume,
  onLogout,
  onGoHome,
  mobileOpen = false,
  onCloseMobile,
}) {
  const initial = (user?.full_name || user?.email || "U").charAt(0);

  return (
    <>
      {mobileOpen && (
        <div
          className="mobile-drawer-backdrop"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}
      <aside className={`sidebar ${mobileOpen ? "is-open" : ""}`}>
        <div>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <a
              href="/"
              className="sidebar-brand"
              style={{ textDecoration: "none", cursor: "pointer", flex: 1, marginBottom: 0, borderBottom: "none", paddingBottom: 4 }}
              onClick={(e) => {
                if (onGoHome) {
                  e.preventDefault();
                  onGoHome();
                }
                if (onCloseMobile) onCloseMobile();
              }}
            >
              <span className="brand-square">R</span>
              <div>
                <div className="sidebar-brand-title">Reachio</div>
                <div className="sidebar-brand-sub">HR Outreach Platform</div>
              </div>
            </a>
            {onCloseMobile && (
              <button
                type="button"
                className="mobile-drawer-close"
                onClick={onCloseMobile}
                aria-label="Close navigation"
              >
                ×
              </button>
            )}
          </div>
          <div style={{ borderBottom: "1px solid var(--border)", margin: "12px 0 16px" }} />

        <div className="sidebar-section-label">Workspace</div>
        <nav className="sidebar-nav">
          {NAV_ITEMS.map((item) => {
            const needsAttention =
              (item.id === "resume" && !hasResume) ||
              (item.id === "sources" && leadCount === 0) ||
              (item.id === "settings" && !user?.smtp_configured);

            return (
              <button
                key={item.id}
                type="button"
                className={`nav-item ${activeTab === item.id ? "active" : ""}`}
                onClick={() => {
                  onSelectTab(item.id);
                  if (onCloseMobile) onCloseMobile();
                }}
              >
                <span className="nav-item-left">
                  <span className="nav-icon">{item.icon}</span>
                  <span>{item.label}</span>
                </span>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                  {needsAttention && (
                    <span
                      className="nav-alert-dot"
                      title="Action needed — click to complete setup"
                    />
                  )}
                  {item.id === "outreach" && (
                    <span className="nav-count tabular">{leadCount}</span>
                  )}
                </span>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="sidebar-footer">
        <div className="user-card">
          <div className="user-meta">
            <span className="user-avatar">{initial}</span>
            <span className="user-email" title={user?.email}>
              {user?.email}
            </span>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onLogout}>
            Sign out
          </button>
        </div>
      </div>
      </aside>
    </>
  );
}
