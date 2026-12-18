import { createClient } from "@supabase/supabase-js";
import { createHmac } from "node:crypto";
import { z } from "zod";
export async function POST(req: Request) {
  const {
    NEXT_PUBLIC_SUPABASE_URL: url,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: key,
    TSI_DISPATCH_SECRET: proof,
  } = process.env;
  const done = (status: number) =>
    new Response(null, { status, headers: { "Cache-Control": "no-store" } });
  if (!proof || !url || !key) return done(503);
  if (
    !req.headers.get("content-type")?.startsWith("application/json") ||
    Number(req.headers.get("content-length")) > 2048
  )
    return done(400);
  const parsed = z
    .object({
      password: z
        .string()
        .min(10)
        .refine((v) => Buffer.byteLength(v) <= 72)
        .optional(),
      email: z.email().max(254),
      body: z.string().trim().min(4).max(80),
      promo: z.coerce.number().int().min(1950).max(2100),
      bio: z.enum(["TSI 1", "TSI 2", "Ancien étudiant"]),
      accepted: z.literal(true),
    })
    .safeParse(await req.json().catch(() => null));
  if (!parsed.success) return done(400);
  const x = parsed.data;
  const origin_hash = createHmac("sha256", proof)
    .update(
      req.headers.get("x-vercel-forwarded-for") ||
        req.headers.get("x-real-ip") ||
        "unknown",
    )
    .digest("hex");
  const db = createClient(url, key, { auth: { persistSession: false } });
  if (x.password !== undefined) {
    if (new URL(url).origin !== "https://vimtkiflsjocrqfquhvt.supabase.co")
      return done(503);
    const response = await fetch(
      "https://vimtkiflsjocrqfquhvt.supabase.co/functions/v1/tsi-signup",
      {
        method: "POST",
        redirect: "error",
        headers: {
          "Content-Type": "application/json",
          "x-tsi-proof": proof,
          "x-tsi-source": origin_hash,
        },
        body: JSON.stringify(x),
        signal: AbortSignal.timeout(18000),
      },
    ).catch(() => null);
    return done(
      response && [204, 400, 429].includes(response.status)
        ? response.status
        : 503,
    );
  }
  if ((await db.rpc("tsi_otp_required")).data !== true) return done(409);
  const { data, error } = await db.rpc("tsi_request", {
    proof,
    address: x.email,
    label: x.body,
    promo: x.promo,
    course: x.bio,
    origin_hash,
  });
  return done(error ? 503 : data ? 204 : 429);
}
