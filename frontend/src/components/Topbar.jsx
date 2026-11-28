import React from "react";

const TITLES = {
  outreach: "Outreach & Leads",
  resume: "Resume & Profile",
  sources: "Lead Sources",
  template: "Email Template",
  settings: "Mail Settings",
};

export default function Topbar({
  activeTab,
  onCheckReplies,
  onExportCsv,
}) {
  return (
    <header className="topbar">
      <div className="topbar-title">
        <h1>{TITLES[activeTab] || "Workspace"}</h1>
      </div>

      <div className="topbar-actions">
        <span className="badge status-Sent" title="Emails are sent via Live SMTP">
          Live SMTP
        </span>
        <button type="button" className="btn btn-secondary btn-sm" onClick={onCheckReplies}>
          Check Replies
        </button>
        <button type="button" className="btn btn-secondary btn-sm" onClick={onExportCsv}>
          Export CSV
        </button>
      </div>
    </header>
  );
}
