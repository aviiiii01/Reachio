import { apiRequest } from "./client";

export const fetchResumeProfile = (onUnauth) =>
  apiRequest("/api/resume", {}, onUnauth);

export const uploadResumeFile = (file, onUnauth) => {
  const fd = new FormData();
  fd.append("file", file);
  return apiRequest("/api/resume/upload", { method: "POST", body: fd }, onUnauth);
};

export const updateResumeProfile = (payload, onUnauth) =>
  apiRequest(
    "/api/resume",
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
    onUnauth
  );
