import React from "react";
import ThemeSlider from "./ThemeSlider";

const META = {
  outreach: {
    title: "Outreach & Leads",
    sub: "Draft, queue, and track HR cold outreach campaigns",
  },
  resume: {
    title: "Resume & Profile",
    sub: "Manage your parsed skills, experience, and attachment",
  },
  sources: {
    title: "Lead Sources",
    sub: "Import HR contacts via CSV or sync Google Sheets",
  },
  template: {
    title: "Email Template",
    sub: "Craft reusable outreach copy or generate with AI",
  },
  settings: {
    title: "Mail Settings",
    sub: "Configure your encrypted Gmail SMTP & IMAP credentials",
  },
};

export default function Topbar({
  activeTab,
  onCheckReplies,
  onExportCsv,
  themeT,
  onThemeChange,
}) {
  const info = META[activeTab] || { title: "Workspace", sub: "" };

  return (
    <header className="topbar">
      <div className="topbar-title">
        <h1>{info.title}</h1>
        {info.sub && <span className="topbar-sub">{info.sub}</span>}
      </div>

      <div className="topbar-actions">
        <ThemeSlider value={themeT} onChange={onThemeChange} />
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
