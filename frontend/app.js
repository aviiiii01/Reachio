const state = {
  leads: [],
  editingLeadId: null,
  queuePollTimer: null,
};

function getDraftOptions() {
  return {
    mode: document.getElementById("draftModeSelect").value,
    custom_note: document.getElementById("customNoteInput").value.trim(),
    template_subject: document.getElementById("tplSubject").value,
    template_body: document.getElementById("tplBody").value,
  };
}

async function loadTemplateDefaults() {
  const tpl = await api("/api/campaigns/template-defaults");
  document.getElementById("tplSubject").value = tpl.subject || "";
  document.getElementById("tplBody").value = tpl.body || "";
}

function showToast(msg, isError = false) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.classList.toggle("error", isError);
  el.classList.remove("hidden");
  setTimeout(() => el.classList.add("hidden"), 5000);
}

async function api(url, options = {}) {
  const res = await fetch(url, options);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.detail || `Request failed (${res.status})`);
  }
  return data;
}

async function loadProfile() {
  const prof = await api("/api/resume");
  if (!prof) return;
  document.getElementById("resumeFileBadge").textContent = prof.resume_filename || "Loaded";
  document.getElementById("profName").value = prof.full_name || "";
  document.getElementById("profEmail").value = prof.email || "";
  document.getElementById("profPhone").value = prof.phone || "";
  document.getElementById("profExp").value = prof.total_experience_years ?? 0;
  document.getElementById("profNotice").value = prof.notice_period || "Immediate Joiner";
  document.getElementById("profRoles").value = (prof.target_roles || []).join(", ");
  document.getElementById("profSkills").value = (prof.skills || []).join(", ");
}

async function loadLeads() {
  state.leads = await api("/api/leads");
  document.getElementById("leadCountBadge").textContent = `${state.leads.length} Lead(s)`;
  renderLeadsTable();
}

function statusClass(status) {
  if (status.startsWith("Dry-Run")) return "status-Dry-Run";
  return `status-${status}`;
}

function renderLeadsTable() {
  const tbody = document.getElementById("leadsTableBody");
  if (!state.leads.length) {
    tbody.innerHTML = `<tr><td colspan="8" class="empty-row">No HR leads imported yet. Sync a Google Sheet or upload a CSV above.</td></tr>`;
    return;
  }

  tbody.innerHTML = state.leads
    .map(
      (l) => `
      <tr>
        <td><input type="checkbox" class="lead-checkbox" value="${l.id}" /></td>
        <td>${escapeHtml(l.hr_name)}</td>
        <td>${escapeHtml(l.company_name)}</td>
        <td>${escapeHtml(l.email)}</td>
        <td>${escapeHtml(l.phone || "-")}</td>
        <td>${escapeHtml(l.source)}</td>
        <td><span class="badge ${statusClass(l.status)}" title="${escapeHtml(l.error_message || "")}">${escapeHtml(l.status)}</span></td>
        <td class="row-actions">
          <button class="btn btn-secondary btn-sm" onclick="draftSingle(${l.id})">Draft</button>
          <button class="btn btn-secondary btn-sm" onclick="openModal(${l.id})" ${l.draft_subject ? "" : "disabled"}>Preview/Edit</button>
          <button class="btn btn-danger btn-sm" onclick="deleteLead(${l.id})">Del</button>
        </td>
      </tr>`
    )
    .join("");
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

document.getElementById("uploadResumeBtn").addEventListener("click", async () => {
  const file = document.getElementById("resumeInput").files[0];
  if (!file) return showToast("Select a PDF or DOCX resume first.", true);
  const fd = new FormData();
  fd.append("file", file);
  try {
    showToast("Parsing resume...");
    await api("/api/resume/upload", { method: "POST", body: fd });
    await loadProfile();
    showToast("Resume uploaded & parsed successfully!");
  } catch (err) {
    showToast(err.message, true);
  }
});

document.getElementById("profileForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  try {
    await api("/api/resume", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        full_name: document.getElementById("profName").value.trim(),
        email: document.getElementById("profEmail").value.trim(),
        phone: document.getElementById("profPhone").value.trim(),
        total_experience_years: parseFloat(document.getElementById("profExp").value || "0"),
        notice_period: document.getElementById("profNotice").value.trim(),
        target_roles: document.getElementById("profRoles").value.split(",").map((s) => s.trim()).filter(Boolean),
        skills: document.getElementById("profSkills").value.split(",").map((s) => s.trim()).filter(Boolean),
      }),
    });
    showToast("Profile updated.");
  } catch (err) {
    showToast(err.message, true);
  }
});

document.getElementById("syncSheetBtn").addEventListener("click", async () => {
  const sheet_url_or_id = document.getElementById("sheetUrlInput").value.trim();
  const worksheet_name = document.getElementById("worksheetInput").value.trim() || null;
  if (!sheet_url_or_id) return showToast("Enter a Google Sheet URL or ID.", true);
  try {
    const res = await api("/api/leads/sync-sheet", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sheet_url_or_id, worksheet_name }),
    });
    await loadLeads();
    showToast(`Sheet synced: ${res.inserted} added, ${res.skipped_duplicates} duplicates skipped.`);
  } catch (err) {
    showToast(err.message, true);
  }
});

document.getElementById("uploadCsvBtn").addEventListener("click", async () => {
  const file = document.getElementById("csvInput").files[0];
  if (!file) return showToast("Select a .csv file first.", true);
  const fd = new FormData();
  fd.append("file", file);
  try {
    const res = await api("/api/leads/upload-csv", { method: "POST", body: fd });
    await loadLeads();
    showToast(`CSV imported: ${res.inserted} added, ${res.skipped_duplicates} duplicates skipped.`);
  } catch (err) {
    showToast(err.message, true);
  }
});

document.getElementById("draftSelectedBtn").addEventListener("click", async () => {
  const lead_ids = Array.from(document.querySelectorAll(".lead-checkbox:checked")).map((cb) =>
    parseInt(cb.value, 10)
  );
  if (!lead_ids.length) return showToast("Select at least one HR lead to draft.", true);
  try {
    showToast("Generating drafts for selected leads...");
    const res = await api("/api/campaigns/draft", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lead_ids, ...getDraftOptions() }),
    });
    await loadLeads();
    showToast(res.message);
  } catch (err) {
    showToast(err.message, true);
  }
});

document.getElementById("draftAllBtn").addEventListener("click", async () => {
  try {
    showToast("Generating drafts for pending leads...");
    const res = await api("/api/campaigns/draft", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lead_ids: null, ...getDraftOptions() }),
    });
    await loadLeads();
    showToast(res.message);
  } catch (err) {
    showToast(err.message, true);
  }
});

window.draftSingle = async (leadId) => {
  try {
    await api("/api/campaigns/draft", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lead_ids: [leadId], ...getDraftOptions() }),
    });
    await loadLeads();
    showToast("Draft generated.");
  } catch (err) {
    showToast(err.message, true);
  }
};

window.deleteLead = async (leadId) => {
  try {
    await api(`/api/leads/${leadId}`, { method: "DELETE" });
    await loadLeads();
  } catch (err) {
    showToast(err.message, true);
  }
};

window.openModal = (leadId) => {
  const lead = state.leads.find((l) => l.id === leadId);
  if (!lead) return;
  state.editingLeadId = leadId;
  document.getElementById("modalTitle").textContent = `Draft for ${lead.hr_name} (${lead.company_name})`;
  document.getElementById("modalSubject").value = lead.draft_subject || "";
  document.getElementById("modalBody").value = lead.draft_body || "";
  document.getElementById("draftModal").classList.remove("hidden");
};

function closeModal() {
  document.getElementById("draftModal").classList.add("hidden");
  state.editingLeadId = null;
}

document.getElementById("closeModalBtn").addEventListener("click", closeModal);
document.getElementById("cancelModalBtn").addEventListener("click", closeModal);

document.getElementById("saveDraftBtn").addEventListener("click", async () => {
  if (!state.editingLeadId) return;
  try {
    await api(`/api/campaigns/draft/${state.editingLeadId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        draft_subject: document.getElementById("modalSubject").value,
        draft_body: document.getElementById("modalBody").value,
      }),
    });
    closeModal();
    await loadLeads();
    showToast("Draft saved.");
  } catch (err) {
    showToast(err.message, true);
  }
});

document.getElementById("selectAllCheckbox").addEventListener("change", (e) => {
  document.querySelectorAll(".lead-checkbox").forEach((cb) => {
    cb.checked = e.target.checked;
  });
});

document.getElementById("sendSelectedBtn").addEventListener("click", async () => {
  const lead_ids = Array.from(document.querySelectorAll(".lead-checkbox:checked")).map((cb) =>
    parseInt(cb.value, 10)
  );
  if (!lead_ids.length) return showToast("Select at least one drafted lead to send.", true);

  const dry_run = document.getElementById("dryRunToggle").checked;
  const sheet_url_or_id = document.getElementById("sheetUrlInput").value.trim() || null;
  const worksheet_name = document.getElementById("worksheetInput").value.trim() || null;

  try {
    showToast(dry_run ? "Running Dry-Run send..." : "Sending emails with resume attached...");
    const res = await api("/api/campaigns/send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lead_ids, dry_run, sheet_url_or_id, worksheet_name }),
    });
    await loadLeads();
    showToast(
      `${res.dry_run ? "[Dry-Run] " : ""}Sent: ${res.sent}, Failed: ${res.failed}, Skipped: ${res.skipped}`
    );
  } catch (err) {
    showToast(err.message, true);
  }
});

document.getElementById("checkRepliesBtn").addEventListener("click", async () => {
  try {
    const res = await api("/api/campaigns/check-replies", { method: "POST" });
    await loadLeads();
    showToast(`Reply check complete: ${res.replied_count} new reply/replies found.`);
  } catch (err) {
    showToast(err.message, true);
  }
});

async function pollQueueStatus() {
  try {
    const st = await api("/api/campaigns/queue/status");
    const bar = document.getElementById("queueStatusBar");
    const stopBtn = document.getElementById("stopQueueBtn");
    const startBtn = document.getElementById("startQueueBtn");

    bar.classList.remove("hidden");
    document.getElementById("queueStatusText").textContent = st.last_message;
    document.getElementById("queueCountsText").textContent =
      `Processed ${st.processed}/${st.total} · Sent ${st.sent} · Failed ${st.failed}`;

    if (st.running) {
      stopBtn.classList.remove("hidden");
      startBtn.disabled = true;
      await loadLeads();
    } else {
      stopBtn.classList.add("hidden");
      startBtn.disabled = false;
      if (state.queuePollTimer) {
        clearInterval(state.queuePollTimer);
        state.queuePollTimer = null;
        await loadLeads();
      }
    }
  } catch (_) {}
}

document.getElementById("startQueueBtn").addEventListener("click", async () => {
  const selectedIds = Array.from(document.querySelectorAll(".lead-checkbox:checked")).map((cb) =>
    parseInt(cb.value, 10)
  );
  const dry_run = document.getElementById("dryRunToggle").checked;
  const max_items = parseInt(document.getElementById("queueLimitInput").value || "40", 10);
  const llm_delay_seconds = parseInt(document.getElementById("llmDelayInput").value || "60", 10);
  const sheet_url_or_id = document.getElementById("sheetUrlInput").value.trim() || null;
  const worksheet_name = document.getElementById("worksheetInput").value.trim() || null;

  try {
    await api("/api/campaigns/queue/start", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        lead_ids: selectedIds.length ? selectedIds : null,
        ...getDraftOptions(),
        dry_run,
        max_items,
        llm_delay_seconds,
        sheet_url_or_id,
        worksheet_name,
      }),
    });
    showToast("Background queue started!");
    await pollQueueStatus();
    if (!state.queuePollTimer) {
      state.queuePollTimer = setInterval(pollQueueStatus, 2000);
    }
  } catch (err) {
    showToast(err.message, true);
  }
});

document.getElementById("stopQueueBtn").addEventListener("click", async () => {
  await api("/api/campaigns/queue/stop", { method: "POST" });
  showToast("Stopping queue...");
});

loadProfile();
loadTemplateDefaults();
loadLeads();
pollQueueStatus();
