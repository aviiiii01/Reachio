import React, { useCallback, useEffect, useState } from "react";
import { apiRequest, downloadCsvExport, getToken, setToken } from "./api/client";
import Sidebar from "./components/Sidebar";
import Topbar from "./components/Topbar";
import AuthCard from "./components/AuthCard";
import MailSettingsCard from "./components/MailSettingsCard";
import ResumeCard from "./components/ResumeCard";
import LeadSourcesCard from "./components/LeadSourcesCard";
import TemplateCard from "./components/TemplateCard";
import OutreachQueueCard from "./components/OutreachQueueCard";
import DraftModal from "./components/DraftModal";

export default function App() {
  const [user, setUser] = useState(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [activeTab, setActiveTab] = useState("outreach");
  const [toast, setToast] = useState({ msg: "", isError: false });

  const [profile, setProfile] = useState(null);
  const [leads, setLeads] = useState([]);

  const [sheetUrl, setSheetUrl] = useState("");
  const [worksheetName, setWorksheetName] = useState("");

  const [tplSubject, setTplSubject] = useState("");
  const [tplBody, setTplBody] = useState("");
  const [tplSaved, setTplSaved] = useState(false);
  const [tplGenerating, setTplGenerating] = useState(false);

  const [mode, setMode] = useState("template");
  const [limit, setLimit] = useState(40);
  const [llmDelay, setLlmDelay] = useState(60);
  const [customNote, setCustomNote] = useState("");
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [queueStatus, setQueueStatus] = useState(null);
  const [editingLead, setEditingLead] = useState(null);

  const notify = useCallback((msg, isError = false) => {
    setToast({ msg, isError });
    setTimeout(() => setToast((t) => (t.msg === msg ? { msg: "", isError: false } : t)), 5000);
  }, []);

  const handleLogout = useCallback(() => {
    setToken("");
    setUser(null);
    setProfile(null);
    setLeads([]);
    setQueueStatus(null);
  }, []);

  const api = useCallback(
    (path, options = {}) => apiRequest(path, options, handleLogout),
    [handleLogout]
  );

  const loadWorkspaceData = useCallback(async () => {
    const [prof, tpl, leadRows, qSt] = await Promise.all([
      api("/api/resume"),
      api("/api/template"),
      api("/api/leads"),
      api("/api/campaigns/queue/status"),
    ]);
    setProfile(prof);
    setTplSubject((prev) => prev || tpl.subject || "");
    setTplBody((prev) => prev || tpl.body || "");
    setLeads(leadRows);
    setQueueStatus(qSt);
  }, [api]);

  const applyUserPreferences = useCallback((u) => {
    if (!u) return;
    if (u.outreach_mode) setMode(u.outreach_mode);
    if (u.queue_limit !== undefined && u.queue_limit !== null) setLimit(u.queue_limit);
    if (u.llm_delay_seconds !== undefined && u.llm_delay_seconds !== null) {
      setLlmDelay(u.llm_delay_seconds);
    }
    if (u.custom_note !== undefined && u.custom_note !== null) setCustomNote(u.custom_note);
  }, []);

  useEffect(() => {
    (async () => {
      if (!getToken()) {
        setAuthChecked(true);
        return;
      }
      try {
        const me = await api("/api/auth/me");
        setUser(me);
        applyUserPreferences(me);
        await loadWorkspaceData();
      } catch (_) {
        handleLogout();
      } finally {
        setAuthChecked(true);
      }
    })();
  }, [api, applyUserPreferences, handleLogout, loadWorkspaceData]);

  useEffect(() => {
    if (!user || !queueStatus?.running) return;
    const timer = setInterval(async () => {
      try {
        const [st, leadRows] = await Promise.all([
          api("/api/campaigns/queue/status"),
          api("/api/leads"),
        ]);
        setQueueStatus(st);
        setLeads(leadRows);
      } catch (_) {}
    }, 2000);
    return () => clearInterval(timer);
  }, [user, queueStatus?.running, api]);

  const handleLogin = async (creds) => {
    try {
      const res = await api("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(creds),
      });
      setToken(res.access_token);
      setUser(res.user);
      applyUserPreferences(res.user);
      await loadWorkspaceData();
      notify("Signed in.");
    } catch (err) {
      notify(err.message, true);
    }
  };

  const handleRegister = async (payload) => {
    try {
      const res = await api("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      setToken(res.access_token);
      setUser(res.user);
      applyUserPreferences(res.user);
      await loadWorkspaceData();
      notify("Account created.");
    } catch (err) {
      notify(err.message, true);
    }
  };

  const handleSaveMailSettings = async (payload) => {
    try {
      const updated = await api("/api/auth/mail-settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      setUser(updated);
      notify("Mail settings saved.");
    } catch (err) {
      notify(err.message, true);
    }
  };

  const handleRevealMailPassword = async () => {    try {
      const res = await api("/api/auth/mail-settings/reveal");
      return res.smtp_password || "";
    } catch (err) {
      notify(err.message, true);
      return "";
    }
  };

  const handleSaveTemplate = async (subject, body) => {
    try {
      await api("/api/template", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subject, body }),
      });
      setTplSaved(true);
      notify("Template saved.");
      setTimeout(() => setTplSaved(false), 3000);
    } catch (err) {
      notify(err.message, true);
    }
  };

  const handleGenerateTemplate = async (userInstruction = "") => {
    setTplGenerating(true);
    try {
      const res = await api("/api/template/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ user_instruction: userInstruction }),
      });
      setTplSubject(res.subject || "");
      setTplBody(res.body || "");
      setTplSaved(false);
      notify("AI template generated — review and save it.");
    } catch (err) {
      notify(err.message, true);
    } finally {
      setTplGenerating(false);
    }
  };

  const handleUploadResume = async (file) => {
    const fd = new FormData();
    fd.append("file", file);
    try {
      notify("Parsing resume...");
      const prof = await api("/api/resume/upload", { method: "POST", body: fd });
      setProfile(prof);
      notify("Resume uploaded and parsed.");
    } catch (err) {
      notify(err.message, true);
    }
  };

  const handleSaveProfile = async (payload) => {
    try {
      const updated = await api("/api/resume", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      setProfile(updated);
      notify("Profile saved.");
    } catch (err) {
      notify(err.message, true);
    }
  };

  const handleSyncSheet = async () => {
    try {
      const res = await api("/api/leads/sync-sheet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sheet_url_or_id: sheetUrl.trim(),
          worksheet_name: worksheetName.trim() || null,
        }),
      });
      setLeads(await api("/api/leads"));
      notify(`Sheet synced: ${res.inserted} added, ${res.skipped_duplicates} duplicates skipped.`);
    } catch (err) {
      notify(err.message, true);
    }
  };

  const handleUploadCsv = async (file) => {
    const fd = new FormData();
    fd.append("file", file);
    try {
      const res = await api("/api/leads/upload-csv", { method: "POST", body: fd });
      setLeads(await api("/api/leads"));
      notify(`CSV imported: ${res.inserted} added, ${res.skipped_duplicates} duplicates skipped.`);
    } catch (err) {
      notify(err.message, true);
    }
  };

  const draftPayload = (leadIds) => ({
    lead_ids: leadIds,
    mode,
    custom_note: customNote.trim(),
    template_subject: tplSubject,
    template_body: tplBody,
  });

  const handleDraftSelected = async (leadIds) => {
    if (!leadIds.length) return notify("Select at least one HR lead to draft.", true);
    try {
      const res = await api("/api/campaigns/draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draftPayload(leadIds)),
      });
      setLeads(await api("/api/leads"));
      notify(res.message);
    } catch (err) {
      notify(err.message, true);
    }
  };

  const handleDraftAll = async () => {
    try {
      const res = await api("/api/campaigns/draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draftPayload(null)),
      });
      setLeads(await api("/api/leads"));
      notify(res.message);
    } catch (err) {
      notify(err.message, true);
    }
  };

  const handleDraftSingle = async (leadId) => {
    try {
      await api("/api/campaigns/draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draftPayload([leadId])),
      });
      setLeads(await api("/api/leads"));
      notify("Draft generated.");
    } catch (err) {
      notify(err.message, true);
    }
  };

  const handleSaveDraft = async (leadId, draft_subject, draft_body) => {
    try {
      await api(`/api/campaigns/draft/${leadId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ draft_subject, draft_body }),
      });
      setEditingLead(null);
      setLeads(await api("/api/leads"));
      notify("Draft saved.");
    } catch (err) {
      notify(err.message, true);
    }
  };

  const handleDeleteLead = async (leadId) => {
    try {
      await api(`/api/leads/${leadId}`, { method: "DELETE" });
      setLeads(await api("/api/leads"));
    } catch (err) {
      notify(err.message, true);
    }
  };

  const handleSavePreferences = async () => {
    setSavingPrefs(true);
    try {
      const updated = await api("/api/auth/preferences", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          outreach_mode: mode,
          queue_limit: limit,
          llm_delay_seconds: llmDelay,
          custom_note: customNote,
        }),
      });
      setUser(updated);
      notify("Outreach settings saved.");
    } catch (err) {
      notify(err.message, true);
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleSendSelected = async (leadIds) => {
    if (!leadIds.length) return notify("Select at least one drafted lead to send.", true);
    try {
      notify("Sending emails via Live SMTP with resume attached...");
      const res = await api("/api/campaigns/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lead_ids: leadIds,
          dry_run: false,
          sheet_url_or_id: sheetUrl.trim() || null,
          worksheet_name: worksheetName.trim() || null,
        }),
      });
      setLeads(await api("/api/leads"));
      notify(`Sent: ${res.sent}, Failed: ${res.failed}, Skipped: ${res.skipped}`);
    } catch (err) {
      notify(err.message, true);
    }
  };

  const handleStartQueue = async (selectedIds) => {
    try {
      const st = await api("/api/campaigns/queue/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lead_ids: selectedIds.length ? selectedIds : null,
          mode,
          dry_run: false,
          max_items: limit,
          llm_delay_seconds: llmDelay,
          custom_note: customNote.trim(),
          template_subject: tplSubject,
          template_body: tplBody,
          sheet_url_or_id: sheetUrl.trim() || null,
          worksheet_name: worksheetName.trim() || null,
        }),
      });
      setQueueStatus(st);
      notify("Background queue started (Live SMTP).");
    } catch (err) {
      notify(err.message, true);
    }
  };

  const handleStopQueue = async () => {
    const st = await api("/api/campaigns/queue/stop", { method: "POST" });
    setQueueStatus(st);
    notify("Stopping queue...");
  };

  const handleCheckReplies = async () => {
    try {
      const res = await api("/api/campaigns/check-replies", { method: "POST" });
      setLeads(await api("/api/leads"));
      notify(`Reply check complete: ${res.replied_count} new reply/replies found.`);
    } catch (err) {
      notify(err.message, true);
    }
  };

  const handleExportCsv = async () => {
    try {
      await downloadCsvExport();
    } catch (err) {
      notify(err.message, true);
    }
  };

  if (!authChecked) {
    return null;
  }

  return (
    <>
      {toast.msg && (
        <div className={`toast ${toast.isError ? "error" : ""}`}>{toast.msg}</div>
      )}

      {!user ? (
        <AuthCard onLogin={handleLogin} onRegister={handleRegister} />
      ) : (
        <div className="workspace-shell">
          <Sidebar
            activeTab={activeTab}
            onSelectTab={setActiveTab}
            user={user}
            leadCount={leads.length}
            hasResume={Boolean(profile?.resume_filename)}
            onLogout={() => {
              handleLogout();
              notify("Signed out.");
            }}
          />

          <div className="workspace-main">
            <Topbar
              activeTab={activeTab}
              onCheckReplies={handleCheckReplies}
              onExportCsv={handleExportCsv}
            />

            <main className="page-content">
              {activeTab === "outreach" && (
                <>
                  <div className="stats-grid">
                    <div className="stat-card">
                      <div className="stat-label">Total Leads</div>
                      <div className="stat-value tabular">{leads.length}</div>
                      <div className="stat-sub">Synced from Sheets &amp; CSV</div>
                    </div>
                    <div className="stat-card">
                      <div className="stat-label">Drafted</div>
                      <div className="stat-value tabular">
                        {leads.filter((l) => l.status === "Drafted").length}
                      </div>
                      <div className="stat-sub">Ready to send</div>
                    </div>
                    <div className="stat-card">
                      <div className="stat-label">Sent</div>
                      <div className="stat-value tabular">
                        {leads.filter((l) => l.status === "Sent").length}
                      </div>
                      <div className="stat-sub">Resume attached</div>
                    </div>
                    <div className="stat-card">
                      <div className="stat-label">HR Replies</div>
                      <div className="stat-value tabular">
                        {leads.filter((l) => l.status === "Replied").length}
                      </div>
                      <div className="stat-sub">Detected via IMAP</div>
                    </div>
                  </div>

                  <OutreachQueueCard
                    leads={leads}
                    queueStatus={queueStatus}
                    mode={mode}
                    limit={limit}
                    llmDelay={llmDelay}
                    customNote={customNote}
                    onModeChange={setMode}
                    onLimitChange={setLimit}
                    onLlmDelayChange={setLlmDelay}
                    onCustomNoteChange={setCustomNote}
                    onSavePreferences={handleSavePreferences}
                    savingPrefs={savingPrefs}
                    onDraftSelected={handleDraftSelected}
                    onDraftAll={handleDraftAll}
                    onDraftSingle={handleDraftSingle}
                    onSendSelected={handleSendSelected}
                    onStartQueue={handleStartQueue}
                    onStopQueue={handleStopQueue}
                    onPreviewEdit={setEditingLead}
                    onDeleteLead={handleDeleteLead}
                  />
                </>
              )}

              {activeTab === "resume" && (
                <ResumeCard
                  profile={profile}
                  onUpload={handleUploadResume}
                  onSaveProfile={handleSaveProfile}
                />
              )}

              {activeTab === "sources" && (
                <LeadSourcesCard
                  leadCount={leads.length}
                  sheetUrl={sheetUrl}
                  worksheetName={worksheetName}
                  onSheetUrlChange={setSheetUrl}
                  onWorksheetNameChange={setWorksheetName}
                  onSyncSheet={handleSyncSheet}
                  onUploadCsv={handleUploadCsv}
                />
              )}

              {activeTab === "template" && (
                <TemplateCard
                  subject={tplSubject}
                  body={tplBody}
                  onSubjectChange={(v) => { setTplSubject(v); setTplSaved(false); }}
                  onBodyChange={(v) => { setTplBody(v); setTplSaved(false); }}
                  onSave={handleSaveTemplate}
                  onGenerate={handleGenerateTemplate}
                  isSaved={tplSaved}
                  isGenerating={tplGenerating}
                />
              )}

              {activeTab === "settings" && (
                <MailSettingsCard
                  user={user}
                  onSave={handleSaveMailSettings}
                  onRevealPassword={handleRevealMailPassword}
                />
              )}
            </main>
          </div>
        </div>
      )}

      <DraftModal
        lead={editingLead}
        onClose={() => setEditingLead(null)}
        onSave={handleSaveDraft}
      />
    </>
  );
}
