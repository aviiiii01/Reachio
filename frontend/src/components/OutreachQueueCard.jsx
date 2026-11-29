import React, { useMemo, useState } from "react";

function statusClass(status) {
  if (status.startsWith("Dry-Run")) return "status-Dry-Run";
  return `status-${status}`;
}

const FILTERS = ["All", "Pending", "Drafted", "Sent", "Replied", "Failed"];

export default function OutreachQueueCard({
  leads,
  queueStatus,
  mode,
  limit,
  llmDelay,
  customNote,
  onModeChange,
  onLimitChange,
  onLlmDelayChange,
  onCustomNoteChange,
  onSavePreferences,
  savingPrefs,
  onDraftSelected,
  onDraftAll,
  onDraftSingle,
  onSendSelected,
  onStartQueue,
  onStopQueue,
  onPreviewEdit,
  onDeleteLead,
}) {
  const [selectedIds, setSelectedIds] = useState([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");

  const filteredLeads = useMemo(() => {
    const q = search.trim().toLowerCase();
    return leads.filter((l) => {
      if (statusFilter !== "All" && l.status !== statusFilter) return false;
      if (!q) return true;
      return (
        (l.hr_name || "").toLowerCase().includes(q) ||
        (l.company_name || "").toLowerCase().includes(q) ||
        (l.email || "").toLowerCase().includes(q)
      );
    });
  }, [leads, search, statusFilter]);

  const allChecked =
    filteredLeads.length > 0 &&
    filteredLeads.every((l) => selectedIds.includes(l.id));

  const toggleAll = (checked) => {
    if (checked) {
      setSelectedIds(filteredLeads.map((l) => l.id));
    } else {
      setSelectedIds([]);
    }
  };

  const toggleOne = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const showQueueBar =
    queueStatus &&
    (queueStatus.running || queueStatus.total > 0 || queueStatus.last_message !== "Idle");

  const progressPct =
    queueStatus?.total > 0
      ? Math.round((queueStatus.processed / queueStatus.total) * 100)
      : 0;

  return (
    <section className="card">
      <div className="card-header" style={{ marginBottom: 14 }}>
        <div>
          <h2>Outreach Queue &amp; Contacts</h2>
          <p className="card-desc" style={{ marginBottom: 0, marginTop: 2 }}>
            Configure your drafting mode, queue limits, and launch outreach.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={onSavePreferences}
          disabled={savingPrefs}
          title="Save template mode, limits, and note for your account"
        >
          {savingPrefs ? "Saving..." : "Save Settings"}
        </button>
      </div>

      <div className="queue-settings-grid">
        <label>
          Drafting Mode
          <select
            value={mode}
            onChange={(e) => onModeChange(e.target.value)}
          >
            <option value="template">General Template (Instant, 0 API wait)</option>
            <option value="ai">AI Personalized (LLM + cooldown)</option>
          </select>
        </label>

        <label title="Max emails to process in one queue run">
          Queue Limit
          <input
            type="number"
            min="1"
            max="500"
            value={limit}
            onChange={(e) => onLimitChange(Number(e.target.value || 40))}
          />
        </label>

        <label title="Seconds to wait after each LLM API call">
          LLM Wait (s)
          <input
            type="number"
            min="0"
            max="300"
            value={llmDelay}
            onChange={(e) => onLlmDelayChange(Number(e.target.value || 60))}
          />
        </label>

        <label>
          Custom Note (optional)
          <input
            type="text"
            value={customNote}
            onChange={(e) => onCustomNoteChange(e.target.value)}
            placeholder="e.g. Highlight GenAI projects"
          />
        </label>
      </div>

      <div className="action-bar">
        <div className="action-bar-group">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => onDraftSelected(selectedIds)}
          >
            Draft Selected ({selectedIds.length})
          </button>
          <button type="button" className="btn btn-secondary" onClick={onDraftAll}>
            Draft All Pending
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => onSendSelected(selectedIds)}
          >
            Send Selected ({selectedIds.length})
          </button>
        </div>

        <div className="action-bar-group" style={{ marginLeft: "auto" }}>
          {queueStatus?.running && (
            <button type="button" className="btn btn-danger" onClick={onStopQueue}>
              Stop Queue
            </button>
          )}
          <button
            type="button"
            className="btn btn-accent"
            disabled={queueStatus?.running}
            onClick={() => onStartQueue(selectedIds)}
          >
            <span>Start Auto-Queue (Draft + Send)</span>
            <span aria-hidden="true">→</span>
          </button>
        </div>
      </div>

      {showQueueBar && (
        <div className="queue-status">
          <div className="queue-status-top">
            <span>{queueStatus.last_message}</span>
            <span className="badge badge-neutral">
              Processed {queueStatus.processed}/{queueStatus.total} · Sent{" "}
              {queueStatus.sent} · Failed {queueStatus.failed}
            </span>
          </div>
          <div className="progress-track">
            <div className="progress-fill" style={{ width: `${progressPct}%` }} />
          </div>
        </div>
      )}

      <div className="filter-bar">
        <input
          type="text"
          className="search-input"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search HR name, company, or email..."
        />
        <div className="filter-pills">
          {FILTERS.map((f) => (
            <button
              key={f}
              type="button"
              className={`filter-pill ${statusFilter === f ? "active" : ""}`}
              onClick={() => setStatusFilter(f)}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>
                <input
                  type="checkbox"
                  checked={allChecked}
                  onChange={(e) => toggleAll(e.target.checked)}
                />
              </th>
              <th>HR Name</th>
              <th>Company</th>
              <th>Email</th>
              <th>Phone</th>
              <th>Source</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {!filteredLeads.length ? (
              <tr>
                <td colSpan={8} className="empty-row">
                  {leads.length
                    ? "No leads match your current search/filter."
                    : "No HR leads imported yet. Sync a Google Sheet or upload a CSV above."}
                </td>
              </tr>
            ) : (
              filteredLeads.map((l) => (
                <tr key={l.id}>
                  <td>
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(l.id)}
                      onChange={() => toggleOne(l.id)}
                    />
                  </td>
                  <td>{l.hr_name}</td>
                  <td>{l.company_name}</td>
                  <td>{l.email}</td>
                  <td>{l.phone || "-"}</td>
                  <td>{l.source}</td>
                  <td>
                    <span
                      className={`badge ${statusClass(l.status)}`}
                      title={l.error_message || ""}
                    >
                      {l.status}
                    </span>
                  </td>
                  <td className="row-actions">
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => onDraftSingle(l.id)}
                    >
                      Draft
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={!l.draft_subject}
                      onClick={() => onPreviewEdit(l)}
                    >
                      Preview/Edit
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      onClick={() => onDeleteLead(l.id)}
                    >
                      Del
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
