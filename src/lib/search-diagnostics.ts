import { databaseVariable } from "./database-config";

// Drizzle wraps the driver error. Never log the exception, SQL, URL or prompt.
const reasons = new Map([
  ["28P01", "database password rejected"], ["28000", "database authorization failed"],
  ["42501", "database permission denied"], ["42P01", "missing table"],
  ["42703", "missing column"], ["53300", "connection limit reached"],
  ["3D000", "unknown database"], ["57014", "query cancelled"],
  ["ENOTFOUND", "DNS lookup failed"], ["EAI_AGAIN", "DNS unavailable"],
  ["ENETUNREACH", "network unreachable"], ["ECONNREFUSED", "connection refused"],
  ["CONNECT_TIMEOUT", "connection timed out"], ["ETIMEDOUT", "network timeout"],
  ["ECONNRESET", "connection reset"], ["CONNECTION_CLOSED", "connection closed"],
  ["SELF_SIGNED_CERT_IN_CHAIN", "TLS certificate chain rejected"],
  ["UNABLE_TO_VERIFY_LEAF_SIGNATURE", "TLS verification failed"],
]);

export function logSearchFailure(step: "catalog" | "availability" | "planner", error: unknown) {
  const url = URL.parse(process.env[databaseVariable()] ?? "");
  const pooler = url?.hostname.endsWith(".pooler.supabase.com");
  const target = !url ? "missing or invalid URL" : pooler
    ? url.port === "6543" ? "transaction pooler" : url.port === "5432" ? "session pooler" : "unexpected pooler port"
    : url.hostname.endsWith(".supabase.co") ? "direct Supabase" : "other database";
  let reason = "unclassified failure";
  let current = error;
  for (let depth = 0; depth < 6 && current instanceof Error; depth++, current = current.cause) {
    if (/tenant or user not found/i.test(current.message)) {
      reason = "pooler tenant or username rejected";
      break;
    }
    if (/password authentication failed/i.test(current.message)) {
      reason = "database password rejected";
      break;
    }
    if ("code" in current && typeof current.code === "string" && reasons.has(current.code)) {
      reason = current.code + " " + reasons.get(current.code);
      break;
    }
    if (current.name === "DrizzleQueryError") reason = "database query failed";
    if (current.name === "TimeoutError") reason = "request timeout";
    if (current.name === "AI_NoObjectGeneratedError") reason = "invalid structured output";
    if ("statusCode" in current && typeof current.statusCode === "number") {
      reason = "upstream HTTP " + current.statusCode;
    }
  }
  const upstream = step === "planner" && (reason.startsWith("upstream HTTP") || reason === "invalid structured output");
  const provider = process.env.GEMINI_API_KEY?.trim() ? "Google Gemini" : "Vercel AI Gateway";
  console.error("[StayFlow]", step, reason, upstream ? { provider } : { databaseTarget: target });
}
