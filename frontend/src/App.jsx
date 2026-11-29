import React, { useCallback, useEffect, useState } from "react";
import { downloadCsvExport, getToken, setToken } from "./api/client";
import {
  completeOnboarding,
  fetchAuthMeta,
  fetchMe,
  loginUser,
  registerUser,
  revealMailPassword,
  saveMailSettings,
  saveOutreachPreferences,
} from "./api/auth";
import { fetchDashboard, fetchOnboardingState } from "./api/dashboard";
import { fetchResumeProfile, updateResumeProfile, uploadResumeFile } from "./api/resume";
import { deleteLead, fetchLeads, syncLeadSheet, uploadLeadsCsv } from "./api/leads";
import { fetchTemplate, generateAiTemplate, saveTemplate } from "./api/template";
import {
  checkImapReplies,
  draftCampaign,
  fetchQueueStatus,
  sendCampaignEmails,
  startCampaignQueue,
  stopCampaignQueue,
  updateLeadDraft,
} from "./api/campaigns";
import { applyThemeProgress, getSavedThemeProgress, saveThemeProgress } from "./utils/theme";
import Sidebar from "./components/Sidebar";
import Topbar from "./components/Topbar";
import HomePage from "./components/HomePage";
import AuthCard from "./components/AuthCard";
import OnboardingWizard from "./components/OnboardingWizard";
import MailSettingsCard from "./components/MailSettingsCard";
import ResumeCard from "./components/ResumeCard";
import LeadSourcesCard from "./components/LeadSourcesCard";
import TemplateCard from "./components/TemplateCard";
import OutreachQueueCard from "./components/OutreachQueueCard";
import DraftModal from "./components/DraftModal";

const TAB_ROUTES = {
  outreach: "/dashboard",
  resume: "/dashboard/resume",
  sources: "/dashboard/sources",
  template: "/dashboard/template",
  settings: "/dashboard/settings",
};

// Every valid pathname in the app — anything else gets redirected
const KNOWN_ROUTES = new Set([
  "/",
  "/login",
  "/register",
  "/onboarding",
  "/dashboard",
  "/dashboard/resume",
  "/dashboard/sources",
  "/dashboard/template",
  "/dashboard/settings",
]);

function isKnownRoute(pathname) {
  return KNOWN_ROUTES.has(pathname);
}

function tabFromPath(pathname) {
  if (pathname === "/dashboard/resume") return "resume";
  if (pathname === "/dashboard/sources") return "sources";
  if (pathname === "/dashboard/template") return "template";
  if (pathname === "/dashboard/settings") return "settings";
  return "outreach";
}

export default function App() {
  const [route, setRoute] = useState(() => window.location.pathname || "/");
  const [user, setUser] = useState(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [toast, setToast] = useState({ msg: "", isError: false });
  const [themeT, setThemeT] = useState(() => getSavedThemeProgress());

  const [profile, setProfile] = useState(null);
  const [leads, setLeads] = useState([]);
  const [stats, setStats] = useState(null);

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
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const activeTab = tabFromPath(route);

  const navigate = useCallback((path, replace = false) => {
    if (window.location.pathname !== path) {
      if (replace) {
        window.history.replaceState({}, "", path);
      } else {
        window.history.pushState({}, "", path);
      }
    }
    setRoute(path);
  }, []);

  useEffect(() => {
    if (window.location.hash) {
      window.history.replaceState({}, "", window.location.pathname || "/");
    }
    const onPop = () => setRoute(window.location.pathname || "/");
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  // Smart redirect: unknown routes → best destination based on auth state
  useEffect(() => {
    if (!authChecked) return; // wait until we know who the user is
    if (isKnownRoute(route)) return; // valid route, do nothing

    const destination = user
      ? user.onboarding_completed
        ? "/dashboard"
        : "/onboarding"
      : "/";

    window.history.replaceState({}, "", destination);
    setRoute(destination);
  }, [route, user, authChecked]);

  useEffect(() => {
    applyThemeProgress(themeT);
    saveThemeProgress(themeT);
  }, [themeT]);

  const notify = useCallback((msg, isError = false) => {
    setToast({ msg, isError });
    setTimeout(() => setToast((t) => (t.msg === msg ? { msg: "", isError: false } : t)), 5000);
  }, []);

  const handleLogout = useCallback(() => {
    setToken("");
    setUser(null);
    setProfile(null);
    setLeads([]);
    setStats(null);
    setQueueStatus(null);
    navigate("/", true);
  }, [navigate]);

  const applyUserPreferences = useCallback((u) => {
    if (!u) return;
    if (u.outreach_mode) setMode(u.outreach_mode);
    if (u.queue_limit !== undefined && u.queue_limit !== null) setLimit(u.queue_limit);
    if (u.llm_delay_seconds !== undefined && u.llm_delay_seconds !== null) {
      setLlmDelay(u.llm_delay_seconds);
    }
    if (u.custom_note !== undefined && u.custom_note !== null) setCustomNote(u.custom_note);
  }, []);

  const loadDashboardFromApi = useCallback(async () => {
    const data = await fetchDashboard(handleLogout);
    setUser(data.user);
    applyUserPreferences(data.user);
    setProfile(data.profile);
    setLeads(data.leads || []);
    setStats(data.stats || null);
    setTplSubject((prev) => prev || data.template?.subject || "");
    setTplBody((prev) => prev || data.template?.body || "");
    setQueueStatus(data.queue_status || null);
    return data;
  }, [applyUserPreferences, handleLogout]);

  // Initial session hydration on app boot
  useEffect(() => {
    (async () => {
      if (!getToken()) {
        if (route === "/login" || route === "/register") {
          fetchAuthMeta().catch(() => {});
        }
        setAuthChecked(true);
        return;
      }
      try {
        const me = await fetchMe(handleLogout);
        setUser(me);
        applyUserPreferences(me);
        if (!me.onboarding_completed) {
          const ob = await fetchOnboardingState(handleLogout);
          setProfile(ob.profile);
          if (route !== "/onboarding") navigate("/onboarding", true);
        } else {
          await loadDashboardFromApi();
          if (route === "/" || route === "/login" || route === "/register" || route === "/onboarding") {
            navigate("/dashboard", true);
          }
        }
      } catch (_) {
        handleLogout();
      } finally {
        setAuthChecked(true);
      }
    })();
  }, []);

  // Fetch route-specific backend API whenever route changes
  useEffect(() => {
    if (!authChecked) return;
    if (!user) {
      if (route === "/login" || route === "/register") {
        fetchAuthMeta().catch(() => {});
      }
      return;
    }

    if (route === "/onboarding") {
      fetchOnboardingState(handleLogout)
        .then((ob) => setProfile(ob.profile))
        .catch(() => {});
    } else if (route === "/dashboard") {
      loadDashboardFromApi().catch(() => {});
    } else if (route === "/dashboard/resume") {
      fetchResumeProfile(handleLogout).then(setProfile).catch(() => {});
    } else if (route === "/dashboard/sources") {
      fetchLeads(handleLogout).then(setLeads).catch(() => {});
    } else if (route === "/dashboard/template") {
      fetchTemplate(handleLogout)
        .then((tpl) => {
          setTplSubject((prev) => prev || tpl.subject || "");
          setTplBody((prev) => prev || tpl.body || "");
        })
        .catch(() => {});
    } else if (route === "/dashboard/settings") {
      fetchMe(handleLogout).then(setUser).catch(() => {});
    }
  }, [route, user?.id, authChecked]);

  // Poll queue status while running
  useEffect(() => {
    if (!user || !queueStatus?.running) return;
    const timer = setInterval(async () => {
      try {
        const [st, leadRows] = await Promise.all([
          fetchQueueStatus(handleLogout),
          fetchLeads(handleLogout),
        ]);
        setQueueStatus(st);
        setLeads(leadRows);
      } catch (_) {}
    }, 2000);
    return () => clearInterval(timer);
  }, [user, queueStatus?.running, handleLogout]);

  const handleLogin = async (creds) => {
    try {
      const res = await loginUser(creds, handleLogout);
      setToken(res.access_token);
      setUser(res.user);
      applyUserPreferences(res.user);
      if (!res.user.onboarding_completed) {
        const ob = await fetchOnboardingState(handleLogout);
        setProfile(ob.profile);
        navigate("/onboarding", true);
      } else {
        await loadDashboardFromApi();
        navigate("/dashboard", true);
      }
      notify("Signed in.");
    } catch (err) {
      notify(err.message, true);
    }
  };

  const handleRegister = async (payload) => {
    try {
      const res = await registerUser(payload, handleLogout);
      setToken(res.access_token);
      setUser(res.user);
      applyUserPreferences(res.user);
      await fetchOnboardingState(handleLogout).then((ob) => setProfile(ob.profile)).catch(() => {});
      navigate("/onboarding", true);
      notify("Account created.");
    } catch (err) {
      notify(err.message, true);
    }
  };

  const handleSaveMailSettings = async (payload) => {
    try {
      const updated = await saveMailSettings(payload, handleLogout);
      setUser(updated);
      notify("Mail settings saved.");
    } catch (err) {
      notify(err.message, true);
    }
  };

  const handleRevealMailPassword = async () => {
    try {
      const res = await revealMailPassword(handleLogout);
      return res.smtp_password || "";
    } catch (err) {
      notify(err.message, true);
      return "";
    }
  };

  const handleSaveTemplate = async (subject, body) => {
    try {
      await saveTemplate(subject, body, handleLogout);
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
      const res = await generateAiTemplate(userInstruction, handleLogout);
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
    try {
      notify("Parsing resume...");
      const prof = await uploadResumeFile(file, handleLogout);
      setProfile(prof);
      notify("Resume uploaded and parsed.");
    } catch (err) {
      notify(err.message, true);
    }
  };

  const handleSaveProfile = async (payload) => {
    try {
      const updated = await updateResumeProfile(payload, handleLogout);
      setProfile(updated);
      notify("Profile saved.");
    } catch (err) {
      notify(err.message, true);
    }
  };

  const handleSyncSheet = async () => {
    try {
      const res = await syncLeadSheet(sheetUrl, worksheetName, handleLogout);
      setLeads(await fetchLeads(handleLogout));
      notify(`Sheet synced: ${res.inserted} added, ${res.skipped_duplicates} duplicates skipped.`);
    } catch (err) {
      notify(err.message, true);
    }
  };

  const handleUploadCsv = async (file) => {
    try {
      const res = await uploadLeadsCsv(file, handleLogout);
      setLeads(await fetchLeads(handleLogout));
      notify(`CSV imported: ${res.inserted} added, ${res.skipped_duplicates} duplicates skipped.`);
      return res;
    } catch (err) {
      notify(err.message, true);
      return null;
    }
  };

  const handleCompleteOnboarding = async () => {
    try {
      const updated = await completeOnboarding(handleLogout);
      setUser(updated);
      await loadDashboardFromApi();
      navigate("/dashboard", true);
      notify("Welcome to Reachio! Your workspace is ready.");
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
      const res = await draftCampaign(draftPayload(leadIds), handleLogout);
      setLeads(await fetchLeads(handleLogout));
      notify(res.message);
    } catch (err) {
      notify(err.message, true);
    }
  };

  const handleDraftAll = async () => {
    try {
      const res = await draftCampaign(draftPayload(null), handleLogout);
      setLeads(await fetchLeads(handleLogout));
      notify(res.message);
    } catch (err) {
      notify(err.message, true);
    }
  };

  const handleDraftSingle = async (leadId) => {
    try {
      await draftCampaign(draftPayload([leadId]), handleLogout);
      setLeads(await fetchLeads(handleLogout));
      notify("Draft generated.");
    } catch (err) {
      notify(err.message, true);
    }
  };

  const handleSaveDraft = async (leadId, draft_subject, draft_body) => {
    try {
      await updateLeadDraft(leadId, draft_subject, draft_body, handleLogout);
      setEditingLead(null);
      setLeads(await fetchLeads(handleLogout));
      notify("Draft saved.");
    } catch (err) {
      notify(err.message, true);
    }
  };

  const handleDeleteLead = async (leadId) => {
    try {
      await deleteLead(leadId, handleLogout);
      setLeads(await fetchLeads(handleLogout));
    } catch (err) {
      notify(err.message, true);
    }
  };

  const handleSavePreferences = async () => {
    setSavingPrefs(true);
    try {
      const updated = await saveOutreachPreferences(
        {
          outreach_mode: mode,
          queue_limit: limit,
          llm_delay_seconds: llmDelay,
          custom_note: customNote,
        },
        handleLogout
      );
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
      const res = await sendCampaignEmails(
        {
          lead_ids: leadIds,
          dry_run: false,
          sheet_url_or_id: sheetUrl.trim() || null,
          worksheet_name: worksheetName.trim() || null,
        },
        handleLogout
      );
      setLeads(await fetchLeads(handleLogout));
      notify(`Sent: ${res.sent}, Failed: ${res.failed}, Skipped: ${res.skipped}`);
    } catch (err) {
      notify(err.message, true);
    }
  };

  const handleStartQueue = async (selectedIds) => {
    try {
      const st = await startCampaignQueue(
        {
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
        },
        handleLogout
      );
      setQueueStatus(st);
      notify("Background queue started (Live SMTP).");
    } catch (err) {
      notify(err.message, true);
    }
  };

  const handleStopQueue = async () => {
    const st = await stopCampaignQueue(handleLogout);
    setQueueStatus(st);
    notify("Stopping queue...");
  };

  const handleCheckReplies = async () => {
    try {
      const res = await checkImapReplies(handleLogout);
      setLeads(await fetchLeads(handleLogout));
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

  const totalLeadsCount = stats?.total_leads ?? leads.length;
  const draftedCount = leads.filter((l) => l.status === "Drafted").length;
  const sentCount = leads.filter((l) => l.status === "Sent" || l.status === "Replied").length;
  const repliedCount = leads.filter((l) => l.status === "Replied").length;
  const replyRate = sentCount > 0 ? Math.round((repliedCount / sentCount) * 100) : 0;

  return (
    <>
      {toast.msg && (
        <div className={`toast ${toast.isError ? "error" : ""}`}>{toast.msg}</div>
      )}

      {route === "/" ? (
        <HomePage
          user={user}
          themeT={themeT}
          onThemeChange={setThemeT}
          onGetStarted={() => navigate("/register")}
          onSignIn={() => navigate("/login")}
          onGoDashboard={() => navigate(user?.onboarding_completed ? "/dashboard" : "/onboarding")}
        />
      ) : !user ? (
        route === "/login" || route === "/register" ? (
          <AuthCard
            key={route}
            initialTab={route === "/register" ? "register" : "login"}
            onSwitchTab={(nextTab) => navigate(nextTab === "register" ? "/register" : "/login")}
            themeT={themeT}
            onThemeChange={setThemeT}
            onLogin={handleLogin}
            onRegister={handleRegister}
            onBackHome={() => navigate("/")}
          />
        ) : (
          <HomePage
            themeT={themeT}
            onThemeChange={setThemeT}
            onGetStarted={() => navigate("/register")}
            onSignIn={() => navigate("/login")}
          />
        )
      ) : !user.onboarding_completed ? (
        <OnboardingWizard
          user={user}
          profile={profile}
          leadCount={leads.length}
          themeT={themeT}
          onThemeChange={setThemeT}
          onSaveProfile={handleSaveProfile}
          onUploadResume={handleUploadResume}
          onUploadCsv={handleUploadCsv}
          onSaveMailSettings={handleSaveMailSettings}
          onComplete={handleCompleteOnboarding}
          onGoHome={() => navigate("/")}
          onLogout={() => {
            handleLogout();
            notify("Signed out.");
          }}
        />
      ) : (
        <div className="workspace-shell">
          <Sidebar
            activeTab={activeTab}
            onSelectTab={(tab) => { navigate(TAB_ROUTES[tab] || "/dashboard"); setMobileMenuOpen(false); }}
            user={user}
            leadCount={leads.length}
            hasResume={Boolean(profile?.resume_filename)}
            mobileOpen={mobileMenuOpen}
            onCloseMobile={() => setMobileMenuOpen(false)}
            onGoHome={() => navigate("/")}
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
              themeT={themeT}
              onThemeChange={setThemeT}
              onOpenMenu={() => setMobileMenuOpen(true)}
              hasPendingSetup={!profile?.resume_filename || leads.length === 0 || !user?.smtp_configured}
            />

            <main className="page-content" key={activeTab}>
              {activeTab === "outreach" && (
                <>
                  <div className="dash-welcome">
                    <div>
                      <h2>
                        Welcome back,{" "}
                        <span className="serif-italic">
                          {(user?.full_name || user?.email || "").split(" ")[0]}
                        </span>
                      </h2>
                      <p>
                        {leads.length
                          ? `You have ${leads.filter((l) => l.status === "Pending").length} pending lead(s) and ${draftedCount} drafted email(s) ready.`
                          : "Import your HR leads CSV or sync a Google Sheet to launch your first campaign."}
                      </p>
                    </div>
                  </div>

                  <div className="stats-grid">
                    <div className="stat-card">
                      <div className="stat-top">
                        <div className="stat-label">Total Leads</div>
                        <span className="stat-icon-badge">
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                            <circle cx="9" cy="7" r="4" />
                            <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                            <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                          </svg>
                        </span>
                      </div>
                      <div className="stat-value tabular">{totalLeadsCount}</div>
                      <div className="stat-sub">Synced from Sheets &amp; CSV</div>
                    </div>

                    <div className="stat-card">
                      <div className="stat-top">
                        <div className="stat-label">Drafted</div>
                        <span className="stat-icon-badge">
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <path d="M12 20h9" />
                            <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
                          </svg>
                        </span>
                      </div>
                      <div className="stat-value tabular">{draftedCount}</div>
                      <div className="stat-sub">Ready to send</div>
                    </div>

                    <div className="stat-card">
                      <div className="stat-top">
                        <div className="stat-label">Sent</div>
                        <span className="stat-icon-badge">
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <line x1="22" y1="2" x2="11" y2="13" />
                            <polygon points="22 2 15 22 11 13 2 9 22 2" />
                          </svg>
                        </span>
                      </div>
                      <div className="stat-value tabular">{sentCount}</div>
                      <div className="stat-sub">Resume attached</div>
                    </div>

                    <div className="stat-card">
                      <div className="stat-top">
                        <div className="stat-label">HR Replies</div>
                        <span className="stat-icon-badge" style={{ color: "var(--teal)" }}>
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <polyline points="9 11 12 14 22 4" />
                            <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
                          </svg>
                        </span>
                      </div>
                      <div className="stat-value tabular" style={{ color: "var(--teal)" }}>
                        {repliedCount}
                      </div>
                      <div className="stat-sub">{replyRate}% reply rate via IMAP</div>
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
