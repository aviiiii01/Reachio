import React, { useState } from "react";
import FileDropzone from "./FileDropzone";

export default function LeadSourcesCard({
  leadCount,
  sheetUrl,
  worksheetName,
  onSheetUrlChange,
  onWorksheetNameChange,
  onSyncSheet,
  onUploadCsv,
}) {
  const [csvFile, setCsvFile] = useState(null);
  const [syncing, setSyncing] = useState(false);
  const [importing, setImporting] = useState(false);

  const handleSync = async () => {
    if (!sheetUrl.trim()) return;
    setSyncing(true);
    try {
      await onSyncSheet();
    } finally {
      setSyncing(false);
    }
  };

  const handleCsv = async () => {
    if (!csvFile) return;
    setImporting(true);
    try {
      await onUploadCsv(csvFile);
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="card">
      <div className="card-header">
        <h2>HR Lead Sources</h2>
        <span className="badge badge-neutral tabular">{leadCount} Lead(s)</span>
      </div>

      <div className="source-block">
        <h3>Google Sheet Sync</h3>
        <div className="input-group">
          <input
            type="text"
            value={sheetUrl}
            onChange={(e) => onSheetUrlChange(e.target.value)}
            placeholder="Paste Google Sheet URL or Spreadsheet ID"
          />
          <input
            type="text"
            value={worksheetName}
            onChange={(e) => onWorksheetNameChange(e.target.value)}
            placeholder="Tab name (optional)"
            className="small-input"
          />
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleSync}
            disabled={!sheetUrl.trim() || syncing}
          >
            {syncing ? "Syncing..." : "Sync Sheet"}
          </button>
        </div>
        <p className="hint">
          Share your Google Sheet with your Service Account email as Editor/Viewer.
        </p>
      </div>

      <hr className="divider" />

      <div className="source-block">
        <h3>Upload CSV File</h3>
        <div style={{ display: "flex", flexDirection: "column", gap: 12, marginTop: 10 }}>
          <FileDropzone
            accept=".csv"
            file={csvFile}
            onFileSelect={setCsvFile}
            loading={importing}
            loadingText="Importing HR leads..."
            title="Drag & drop your HR leads CSV here, or click to browse"
            hint="Supports columns: HR Name, Company Name, Email, Phone, Company Type"
          />
          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleCsv}
              disabled={!csvFile || importing}
            >
              {importing ? "Importing..." : "Import CSV"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
