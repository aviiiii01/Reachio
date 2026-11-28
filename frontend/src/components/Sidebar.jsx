import React from "react";

const NAV_ITEMS = [
  { id: "outreach", label: "Outreach & Leads" },
  { id: "resume", label: "Resume & Profile" },
  { id: "sources", label: "Lead Sources" },
  { id: "template", label: "Email Template" },
  { id: "settings", label: "Mail Settings" },
];

export default function Sidebar({
  activeTab,
  onSelectTab,
  user,
  leadCount,
  hasResume,
  onLogout,
}) {
  const initial = (user?.full_name || user?.email || "U").charAt(0);

  return (
    <aside className="sidebar">
      <div>
        <div className="sidebar-brand">
          <span className="brand-square">M</span>
          <div>
            <div className="sidebar-brand-title">Mail Agent</div>
            <div className="sidebar-brand-sub">HR Outreach Workspace</div>
          </div>
        </div>

        <nav className="sidebar-nav">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`nav-item ${activeTab === item.id ? "active" : ""}`}
              onClick={() => onSelectTab(item.id)}
            >
              <span className="nav-item-left">{item.label}</span>
              {item.id === "outreach" && (
                <span className="nav-count tabular">{leadCount}</span>
              )}
            </button>
          ))}
        </nav>
      </div>

      <div className="sidebar-footer">
        <div className="setup-checklist">
          <div className="check-row">
            <span className={`dot ${user?.smtp_configured ? "dot-ok" : "dot-warn"}`} />
            <span>{user?.smtp_configured ? "SMTP Connected" : "SMTP Not Set"}</span>
          </div>
          <div className="check-row">
            <span className={`dot ${hasResume ? "dot-ok" : "dot-warn"}`} />
            <span>{hasResume ? "Resume Uploaded" : "Resume Missing"}</span>
          </div>
        </div>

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
  );
}
