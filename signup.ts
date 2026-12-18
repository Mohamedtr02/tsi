Deno.serve(async (req: Request) => {
  const done = (status: number) => new Response(null, { status });
  if (req.method !== "POST" || !req.headers.get("x-tsi-proof"))
    return done(403);
  const base = Deno.env.get("SUPABASE_URL"),
    key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const headers = {
    apikey: key,
    Authorization: "Bearer " + key,
    "Content-Type": "application/json",
  };
  try {
    const auth = await fetch(base + "/rest/v1/rpc/tsi_allow_signup", {
      method: "POST",
      headers,
      body: JSON.stringify({
        proof: req.headers.get("x-tsi-proof"),
        origin_hash: req.headers.get("x-tsi-source"),
      }),
    });
    if (!auth.ok) return done(503);
    if ((await auth.json()) !== true) return done(429);
    const { email, password, body, promo, bio, accepted } = await req.json();
    if (
      accepted !== true ||
      typeof password !== "string" ||
      password.length < 10 ||
      new TextEncoder().encode(password).length > 72 ||
      typeof email !== "string" ||
      typeof body !== "string" ||
      !Number.isInteger(promo) ||
      !["TSI 1", "TSI 2", "Ancien étudiant"].includes(bio)
    )
      return done(400);
    const response = await fetch(base + "/auth/v1/admin/users", {
      method: "POST",
      headers,
      body: JSON.stringify({
        email,
        password,
        email_confirm: true,
        app_metadata: { tsi_unverified: true },
        user_metadata: {
          op: "register",
          accepted,
          body,
          promo: String(promo),
          bio,
          tsi_app: "connect",
        },
      }),
    });
    if (response.ok) return done(204);
    const error = await response.json();
    if (["email_exists", "user_already_exists"].includes(error.error_code))
      return done(204);
    return done(response.status === 422 ? 400 : 503);
  } catch {
    return done(503);
  }
});
