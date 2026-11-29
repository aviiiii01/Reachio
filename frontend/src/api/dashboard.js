import { apiRequest } from "./client";

export const fetchDashboard = (onUnauth) =>
  apiRequest("/api/dashboard", {}, onUnauth);

export const fetchOnboardingState = (onUnauth) =>
  apiRequest("/api/dashboard/onboarding", {}, onUnauth);
