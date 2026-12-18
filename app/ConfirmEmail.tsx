import { useEffect, useRef, useState } from "react";
import { Turnstile } from "@marsidev/react-turnstile";
import { client } from "./service";

const duration = 600000;
const key = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
const format = (s: number) =>
  Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
export default function ConfirmEmail({
  address,
  sent,
  back,
}: {
  address: string;
  sent: number;
  back: () => void;
}) {
  const storage = "tsi-confirm:" + address;
  const [saved] = useState(() => {
    try {
      const cached = JSON.parse(sessionStorage.getItem(storage) || "null");
      if (!sent && cached && cached.until >= Date.now() - 86400000)
        return cached as { start: number; failed: number; until: number };
    } catch {}
    return { start: sent, failed: 0, until: Date.now() };
  });
  const [digits, set] = useState(""),
    [now, tick] = useState(Date.now),
    [start, restart] = useState(saved.start),
    [failed, fail] = useState(saved.failed),
    [busy, wait] = useState(false),
    [message, say] = useState(""),
    [captchaToken, token] = useState(""),
    [attempt, retry] = useState(0),
    [until, block] = useState(saved.until);
  useEffect(() => {
    try {
      sessionStorage.setItem(
        storage,
        JSON.stringify({ start, failed, until: Math.max(start, until) }),
      );
    } catch {}
  }, [storage, start, failed, until]);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const t = setInterval(() => tick(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const seconds = Math.max(0, Math.ceil((start + duration - now) / 1000));
  const delay = Math.max(
    0,
    Math.ceil((Math.max(start + 60000, until) - now) / 1000),
  );
  const expired = !!start && !seconds,
    locked = failed >= 5;
  const disabled = busy || (!!key && !captchaToken);
  async function submit(resend: boolean) {
    if (!client || disabled) return;
    if (
      resend
        ? delay > 0
        : locked ||
          digits.length !== 6 ||
          (!!start && Date.now() >= start + duration)
    )
      return;
    wait(true);
    say("");
    try {
      if (resend) {
        const { error } = await client.auth.resend({
          type: "signup",
          email: address,
          options: { captchaToken, emailRedirectTo: location.origin + "/" },
        });
        if (error) {
          if (error.status === 429) block(Date.now() + 60000);
          say(
            error.status === 429
              ? "Envois limités. Réessaie plus tard."
              : "Renvoi impossible. Vérifie ta connexion et réessaie.",
          );
          return;
        }
        const time = Date.now();
        restart(time);
        tick(time);
        fail(0);
        set("");
        say("Consulte le dernier e-mail reçu et vérifie aussi les spams.");
      } else {
        const { error, data } = await client.auth.verifyOtp({
          type: "signup",
          email: address,
          token: digits,
          options: { captchaToken },
        });
        if (error) {
          if (error.status === 429) {
            block(Date.now() + 60000);
            fail(5);
            say(
              "Trop de tentatives. Patiente avant de demander un autre code.",
            );
          } else {
            fail((n) => n + 1);
            say("Code incorrect ou expiré. Vérifie le dernier message reçu.");
          }
          set("");
          return;
        }
        try {
          sessionStorage.removeItem(storage);
        } catch {}
        say(
          data.session
            ? "Adresse confirmée. Ouverture de ton espace…"
            : "Adresse confirmée. Connecte-toi pour continuer.",
        );
        if (!data.session) back();
      }
    } catch {
      say("Connexion interrompue. Réessaie dans un instant.");
    } finally {
      wait(false);
      token("");
      retry((n) => n + 1);
      setTimeout(() => input.current?.focus(), 0);
    }
  }
  return (
    <form
      className="verification"
      onSubmit={(e) => {
        e.preventDefault();
        submit(false);
      }}
    >
      <p>
        Pour confirmer ton adresse, saisis les six chiffres du message envoyé à{" "}
        <strong>{address}</strong>.
      </p>
      <label className="otp">
        <input
          aria-label="Code de confirmation à six chiffres"
          autoFocus
          ref={input}
          inputMode="numeric"
          autoComplete="one-time-code"
          type="text"
          value={digits}
          onChange={(e) => set(e.target.value.replace(/\D/g, "").slice(0, 6))}
          onPaste={(e) => {
            e.preventDefault();
            set(e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6));
          }}
          onKeyDown={(e) => {
            if (e.key === "End")
              input.current?.setSelectionRange(digits.length, digits.length);
          }}
          disabled={busy || locked || expired}
        />
        {Array.from({ length: 6 }, (_, i) => (
          <span
            key={i}
            aria-hidden="true"
            className={i === Math.min(digits.length, 5) ? "cursor" : ""}
          >
            {digits[i]}
          </span>
        ))}
      </label>
      <small>
        {locked
          ? "Limite de tentatives atteinte. Demande un nouveau code."
          : expired
            ? "Délai écoulé. Demande un nouveau code."
            : start
              ? "Temps de saisie restant · " + format(seconds)
              : "Utilise le dernier code reçu."}
        {failed > 0 && !locked ? " · Essais restants " + (5 - failed) : ""}
      </small>
      {key && (
        <Turnstile
          key={attempt}
          siteKey={key}
          onSuccess={token}
          onExpire={() => token("")}
        />
      )}
      {message && <div role="status">{message}</div>}
      <button
        type="submit"
        className="primary"
        disabled={disabled || locked || expired || digits.length !== 6}
      >
        {busy ? "Traitement…" : "Vérifier mon adresse"}
      </button>
      <button
        type="button"
        className="light"
        disabled={disabled || delay > 0}
        onClick={() => submit(true)}
      >
        {delay ? "Renvoi possible dans " + delay + " s" : "Renvoyer le code"}
      </button>
      <small>
        Ton e-mail contient seulement un lien ? Ouvre-le dans le navigateur
        utilisé pour l’inscription. Si ton compte est déjà confirmé,
        connecte-toi directement.
      </small>
      <button type="button" onClick={back} disabled={busy}>
        Retour à la connexion
      </button>
    </form>
  );
}
