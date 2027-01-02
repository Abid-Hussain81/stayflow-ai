export function databaseVariable() {
  return process.env.VERCEL_ENV === "preview" ? "PREVIEW_DATABASE_URL" : "DATABASE_URL";
}

function target(url: URL) {
  // Direct and pooled Supabase endpoints can identify the same project.
  const host = url.hostname.toLowerCase();
  if (host.endsWith(".pooler.supabase.com")) {
    const ref = decodeURIComponent(url.username).split(".").at(-1);
    if (!ref || !url.username.includes(".")) throw new Error("Invalid Supabase pooler user");
    return "supabase:" + ref.toLowerCase();
  }
  const direct = /^db\.([^.]+)\.supabase\.co$/.exec(host);
  return direct ? "supabase:" + direct[1] : host + ":" + (url.port || "5432") + url.pathname;
}

export function databaseUrl() {
  const key = databaseVariable();
  const value = process.env[key]?.trim();
  if (!value) throw new Error(key + " is required");
  const url = URL.parse(value);
  if (!url?.hostname || !["postgres:", "postgresql:"].includes(url.protocol)) {
    throw new Error(key + " must be a PostgreSQL URL");
  }
  if (key === "PREVIEW_DATABASE_URL" && process.env.DATABASE_URL) {
    const other = URL.parse(process.env.DATABASE_URL);
    if (other && target(other) === target(url)) {
      throw new Error("Preview requires a separate database");
    }
  }
  return url;
}
