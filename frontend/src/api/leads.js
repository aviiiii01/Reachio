import { apiRequest } from "./client";

export const fetchLeads = (onUnauth) => apiRequest("/api/leads", {}, onUnauth);

export const syncLeadSheet = (sheetUrl, worksheetName, onUnauth) =>
  apiRequest(
    "/api/leads/sync-sheet",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sheet_url_or_id: sheetUrl.trim(),
        worksheet_name: worksheetName?.trim() || null,
      }),
    },
    onUnauth
  );

export const uploadLeadsCsv = (file, onUnauth) => {
  const fd = new FormData();
  fd.append("file", file);
  return apiRequest("/api/leads/upload-csv", { method: "POST", body: fd }, onUnauth);
};

export const deleteLead = (leadId, onUnauth) =>
  apiRequest(`/api/leads/${leadId}`, { method: "DELETE" }, onUnauth);
