export async function sender(key, preferred) {
  key = key?.trim();
  if (!key) return { status: "missing_key" };
  const r = await fetch("https://api.brevo.com/v3/senders", {
    headers: { "api-key": key },
    cache: "no-store",
    signal: AbortSignal.timeout(6000),
  });
  if (!r.ok) {
    const detail = await r.json().catch(() => ({}));
    const message = String(detail.message || "");
    const reason = /\bip\b|unrecogni[sz]ed|allowlist/i.test(message)
      ? "ip_restricted"
      : /key not found|invalid.*key|key.*invalid|key.*expired/i.test(message)
        ? "invalid_key"
        : "unknown";
    const ip = message.match(/\b(?:[0-9]{1,3}\.){3}[0-9]{1,3}\b/)?.[0];
    return {
      status:
        "api_" +
        r.status +
        "_" +
        reason +
        (ip ? "_" + ip.replaceAll(".", "_") : ""),
    };
  }
  const { senders } = await r.json();
  const active = senders.filter(
    (s) =>
      s.active === true &&
      s.email &&
      (!preferred || s.email.toLowerCase() === preferred.toLowerCase()),
  );
  if (active.length !== 1)
    return { status: active.length ? "multiple" : "none" };
  return { status: "verified", email: active[0].email };
}
