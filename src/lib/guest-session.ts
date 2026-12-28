import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";

export async function guestOwner() {
  const jar = await cookies();
  const key = process.env.NODE_ENV === "production" ? "__Host-stayflow" : "stayflow";
  let token = jar.get(key)?.value;
  if (!token || !/^[a-f0-9]{64}$/.test(token)) {
    token = randomBytes(32).toString("hex");
  }
  jar.set(key, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 86400,
  });
  return createHash("sha256").update(token).digest("hex");
}
