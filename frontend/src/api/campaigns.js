import { apiRequest } from "./client";

export const draftCampaign = (payload, onUnauth) =>
  apiRequest(
    "/api/campaigns/draft",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
    onUnauth
  );

export const updateLeadDraft = (leadId, draft_subject, draft_body, onUnauth) =>
  apiRequest(
    `/api/campaigns/draft/${leadId}`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ draft_subject, draft_body }),
    },
    onUnauth
  );

export const sendCampaignEmails = (payload, onUnauth) =>
  apiRequest(
    "/api/campaigns/send",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
    onUnauth
  );

export const startCampaignQueue = (payload, onUnauth) =>
  apiRequest(
    "/api/campaigns/queue/start",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
    onUnauth
  );

export const stopCampaignQueue = (onUnauth) =>
  apiRequest("/api/campaigns/queue/stop", { method: "POST" }, onUnauth);

export const fetchQueueStatus = (onUnauth) =>
  apiRequest("/api/campaigns/queue/status", {}, onUnauth);

export const checkImapReplies = (onUnauth) =>
  apiRequest("/api/campaigns/check-replies", { method: "POST" }, onUnauth);
