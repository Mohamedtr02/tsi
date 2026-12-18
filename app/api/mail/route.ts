import { createClient } from "@supabase/supabase-js";
import { sender } from "../../../brevo.mjs";
import { z } from "zod";
const templates = {
  "En attente": [
    "Demande reçue",
    "Ton adresse est confirmée. Un administrateur va vérifier ton appartenance à la prépa TSI.",
  ],
  Actif: [
    "Bienvenue dans la communauté",
    "Ton compte est actif. Tu peux te connecter pour retrouver ta promotion.",
  ],
  Suspendu: [
    "Compte suspendu",
    "L’accès à ton compte est suspendu. Tu peux demander un réexamen en répondant à ce message.",
  ],
  Restreint: [
    "Accès restreint",
    "Ton accès est temporairement restreint. Réponds à cet e-mail pour contacter l’équipe.",
  ],
  Banni: [
    "Décision de modération",
    "Ton compte a été banni. Pour contester cette décision, réponds à ce message.",
  ],
  Désactivé: [
    "Compte désactivé",
    "Ton compte est désactivé. Contacte l’équipe si tu n’as pas demandé ce changement.",
  ],
  Refusé: [
    "Décision concernant ta demande",
    "Ta demande d’accès a été refusée. Tu peux répondre pour demander un réexamen.",
  ],
};
export async function POST(req: Request) {
  const key = process.env.BREVO_API_KEY?.trim(),
    url = process.env.NEXT_PUBLIC_SUPABASE_URL,
    pub = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const empty = (status: number) => new Response(null, { status });
  if (!process.env.TSI_DISPATCH_SECRET || !key || !url || !pub)
    return empty(503);
  const input = z
    .object({ ticket: z.string().regex(/^[a-f0-9]{64}$/) })
    .safeParse(await req.json().catch(() => null));
  if (!input.success) return empty(403);
  const db = createClient(url, pub, { auth: { persistSession: false } });
  const { data, error } = await db.rpc("tsi_claim", {
    proof: process.env.TSI_DISPATCH_SECRET,
    ticket: input.data.ticket,
    cap: Number(process.env.MAIL_LIMIT || 20),
  });
  if (error) return empty(503);
  if (!data) return empty(403);
  let status = "failed";
  try {
    const identity = await sender(key, process.env.BREVO_SENDER);
    if (data.probe) {
      status = identity.status;
      return empty(204);
    }
    if (!identity.email) return empty(503);
    const [subject, body] = templates[data.decision as keyof typeof templates];
    const r = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "api-key": key, "Content-Type": "application/json" },
      signal: AbortSignal.timeout(8000),
      body: JSON.stringify({
        sender: { email: identity.email, name: "TSI Connect" },
        to: [{ email: z.email().parse(data.email) }],
        subject: "TSI Connect · " + subject,
        textContent: body + " https://tsi-connect.vercel.app/",
        htmlContent:
          '<div style="font:16px/1.6 Arial;color:#0f172a;max-width:560px;margin:auto"><h1 style="color:#2563eb">TSI Connect</h1><h2>' +
          subject +
          "</h2><p>" +
          body +
          '</p><p><a href="https://tsi-connect.vercel.app/">Accéder à TSI Connect</a></p><small>La prépa nous a réunis, le réseau nous garde unis.</small></div>',
      }),
    });
    if (r.ok) status = "sent";
  } catch {
    return empty(502);
  } finally {
    await db.rpc("tsi_finish", { receipt: data.receipt, outcome: status });
  }
  return empty(status === "sent" ? 204 : 502);
}
