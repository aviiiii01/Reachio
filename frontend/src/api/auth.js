import { apiRequest } from "./client";

export const fetchAuthMeta = (onUnauth) =>
  apiRequest("/api/dashboard/auth-meta", {}, onUnauth);

export const loginUser = (creds, onUnauth) =>
  apiRequest(
    "/api/auth/login",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(creds),
    },
    onUnauth
  );

export const registerUser = (payload, onUnauth) =>
  apiRequest(
    "/api/auth/register",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
    onUnauth
  );

export const fetchMe = (onUnauth) => apiRequest("/api/auth/me", {}, onUnauth);

export const saveMailSettings = (payload, onUnauth) =>
  apiRequest(
    "/api/auth/mail-settings",
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
    onUnauth
  );

export const revealMailPassword = (onUnauth) =>
  apiRequest("/api/auth/mail-settings/reveal", {}, onUnauth);

export const saveOutreachPreferences = (payload, onUnauth) =>
  apiRequest(
    "/api/auth/preferences",
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
    onUnauth
  );

export const completeOnboarding = (onUnauth) =>
  apiRequest("/api/auth/onboarding/complete", { method: "POST" }, onUnauth);
