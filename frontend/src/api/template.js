import { apiRequest } from "./client";

export const fetchTemplate = (onUnauth) =>
  apiRequest("/api/template", {}, onUnauth);

export const saveTemplate = (subject, body, onUnauth) =>
  apiRequest(
    "/api/template",
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ subject, body }),
    },
    onUnauth
  );

export const generateAiTemplate = (userInstruction, onUnauth) =>
  apiRequest(
    "/api/template/generate",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ user_instruction: userInstruction || "" }),
    },
    onUnauth
  );
