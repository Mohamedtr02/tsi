import Policies from "./Policies";
import { Turnstile } from "@marsidev/react-turnstile";
import ConfirmEmail from "./ConfirmEmail";
import { useEffect, useState } from "react";
import { client, Payload } from "./service";
export default function Auth({
  state,
  send,
}: {
  state: string;
  send: (p: Payload) => Promise<boolean>;
}) {
  const [mode, set] = useState("Connexion"),
    [msg, say] = useState(""),
    [show, toggle] = useState(false);
  const [captchaToken, token] = useState(""),
    [attempt, retry] = useState(0),
    key = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  const [busy, wait] = useState(false),
    [address, remember] = useState(""),
    [sent, stamp] = useState(0);
  const [otp, configure] = useState(false);
  useEffect(() => {
    client
      ?.rpc("tsi_otp_required")
      .then(({ data }) => configure(data === true));
  }, []);
  const verifying = otp && !state && !!address;
  const enterCode = otp && !state && mode === "J’ai un code";
  const signup = state === "Inscription" || (!state && mode === "Inscription"),
    reset = !state && mode === "Mot de passe oublié",
    change = state === "Nouveau mot de passe";
  return (
    <main className="auth card">
      <h1>
        <span className="badge">
          <i className="fa-solid fa-graduation-cap" aria-hidden />
        </span>
        TSI <em>Connect</em>
      </h1>
      <div className="slogan">
        La prépa nous a réunis, le réseau nous garde unis.
      </div>
      <h2>{verifying ? "Vérifie ton e-mail" : state || mode}</h2>
      {verifying && (
        <ConfirmEmail
          key={address}
          address={address}
          sent={sent}
          back={() => {
            remember("");
            say("");
            set("Connexion");
            stamp(0);
          }}
        />
      )}
      {state === "En attente" && (
        <p>
          Un administrateur doit encore vérifier votre appartenance à la prépa
          TSI.
        </p>
      )}
      {!verifying && (!state || signup || change) && client && (
        <form
          key={state || mode}
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy) return;
            if (enterCode) {
              stamp(0);
              remember(
                String(new FormData(e.currentTarget).get("email"))
                  .trim()
                  .toLowerCase(),
              );
              return;
            }
            wait(true);
            say("");
            let saved = false;
            const f = new FormData(e.currentTarget),
              email = String(f.get("email")).trim().toLowerCase(),
              password = String(f.get("password"));
            try {
              if (
                (signup || change) &&
                !state.startsWith("Inscription") &&
                password !== f.get("confirm")
              )
                throw Error("Mots de passe différents");
              const profile = {
                op: "register",
                tsi_app: "connect",
                body: f.get("prenom") + " " + f.get("nom"),
                promo: f.get("promo"),
                bio: f.get("bio"),
                accepted: true,
              };
              if (
                signup &&
                (profile.body.trim().length < 4 || profile.body.length > 80)
              )
                throw Error(
                  "Le nom complet doit contenir entre 4 et 80 caractères.",
                );
              if (state === "Inscription") return await send(profile);
              let requireOtp = false;
              if (signup) {
                const flag = await client!.rpc("tsi_otp_required");
                if (typeof flag.data !== "boolean")
                  throw Error(
                    "Inscription indisponible. Réessaie dans un instant.",
                  );
                requireOtp = flag.data;
                configure(requireOtp);
                if (!requireOtp) {
                  const res = await fetch("/api/request", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ ...profile, email, password }),
                    signal: AbortSignal.timeout(22000),
                  });
                  if (!res.ok)
                    throw Error(
                      res.status === 429
                        ? "Trop de tentatives. Réessaie plus tard."
                        : res.status === 400
                          ? "Vérifie les champs et le mot de passe (10 caractères minimum, 72 octets maximum)."
                          : "Inscription indisponible. Réessaie plus tard.",
                    );
                } else
                  try {
                    saved = (
                      await fetch("/api/request", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ email, ...profile }),
                        signal: AbortSignal.timeout(8000),
                      })
                    ).ok;
                  } catch {}
              }
              const { error } = await (change
                ? client!.auth.updateUser({ password })
                : reset
                  ? client!.auth.resetPasswordForEmail(email, {
                      captchaToken,
                      redirectTo: location.origin + "/",
                    })
                  : requireOtp
                    ? client!.auth.signUp({
                        email,
                        password,
                        options: {
                          data: profile,
                          captchaToken,
                          emailRedirectTo: location.origin + "/",
                        },
                      })
                    : client!.auth.signInWithPassword({
                        email,
                        password,
                        options: { captchaToken },
                      }));
              if (error?.status === 429) {
                retry(attempt + 1);
                token("");
                throw Error(
                  (saved
                    ? "Demande enregistrée. Ton inscription reste à terminer. "
                    : "") +
                    (requireOtp
                      ? "Le service a atteint sa limite d’envoi. Réessaie dans une heure. Si tu as déjà reçu un code, sélectionne « J’ai un code »."
                      : "Trop de tentatives de connexion. Réessaie plus tard."),
                );
              }
              if (otp && error?.code === "email_not_confirmed") {
                remember(email);
                stamp(0);
                retry(attempt + 1);
                token("");
                throw Error(
                  "Adresse à confirmer. Ouvre le dernier lien reçu ou demande un nouvel envoi.",
                );
              }
              if (error?.code === "weak_password")
                throw Error("Choisis un mot de passe plus robuste.");
              if (error?.code === "captcha_failed")
                throw Error("Vérification anti-robot expirée. Réessaie.");
              if (error) {
                retry(attempt + 1);
                token("");
                throw Error(
                  "Échec de la demande. Vérifiez vos informations ou réessayez plus tard.",
                );
              }
              if (requireOtp) {
                remember(email);
                stamp(Date.now());
                retry(attempt + 1);
                token("");
                say(
                  "Demande enregistrée. Pour un nouveau compte, ouvre le lien de confirmation dans ce navigateur, puis connecte-toi. Vérifie aussi les spams. Si tu as déjà un compte, connecte-toi directement.",
                );
                return;
              }
              if (change) location.replace("/");
              say(
                reset || requireOtp
                  ? "Consultez votre messagerie et ouvrez le lien dans ce même navigateur."
                  : "Connexion…",
              );
            } catch (e) {
              say((e as Error).message || "Impossible de terminer la demande.");
            } finally {
              wait(false);
            }
          }}
        >
          {!state && (
            <input name="email" placeholder="E-mail" type="email" required />
          )}
          {!enterCode && !reset && state !== "Inscription" && (
            <>
              <input
                name="password"
                placeholder={
                  signup || change
                    ? "Mot de passe · 10 caractères minimum"
                    : "Mot de passe"
                }
                type={show ? "text" : "password"}
                minLength={signup || change ? 10 : 1}
                required
              />
              <button type="button" onClick={() => toggle(!show)}>
                {show ? "Masquer" : "Afficher le mot de passe"}
              </button>
              {(signup || change) && (
                <input
                  name="confirm"
                  required
                  type="password"
                  placeholder="Confirmation"
                />
              )}
            </>
          )}
          {signup && (
            <>
              <input required name="prenom" placeholder="Prénom" />
              <input required name="nom" placeholder="Nom" />
              <input
                required
                type="number"
                min="1950"
                max="2100"
                name="promo"
                placeholder="Promotion (année d’entrée)"
              />
              <select name="bio">
                <option>TSI 1</option>
                <option>TSI 2</option>
                <option>Ancien étudiant</option>
              </select>
              <label>
                <input type="checkbox" required /> J’accepte de respecter les
                membres, les droits d’auteur et la confidentialité des échanges.
                Tout abus peut entraîner une suspension.
              </label>
              <label>
                <input type="checkbox" required /> J’accepte le stockage de mon
                compte et de mes contenus pour ce réseau privé. Mon profil sera
                visible des membres validés. Je peux contacter un administrateur
                pour exercer mes droits.
              </label>
            </>
          )}
          {key && !state && !enterCode && (
            <Turnstile
              key={attempt}
              siteKey={key}
              onSuccess={token}
              onExpire={() => token("")}
            />
          )}
          {msg && (
            <div
              role="status"
              style={{
                padding: 14,
                background: "var(--tint)",
                borderRadius: 12,
              }}
            >
              {msg}
            </div>
          )}
          <button
            hidden={!!address}
            disabled={
              busy ||
              !!address ||
              (!!key && !state && !enterCode && !captchaToken)
            }
            className="primary"
          >
            {busy
              ? "Traitement…"
              : enterCode
                ? "Saisir le code"
                : change
                  ? "Enregistrer"
                  : signup
                    ? "Demander mon accès"
                    : reset
                      ? "Envoyer le lien"
                      : "Se connecter"}
          </button>
        </form>
      )}
      {!state &&
        !verifying &&
        [
          "Connexion",
          "Inscription",
          "Mot de passe oublié",
          ...(otp ? ["J’ai un code"] : []),
        ]
          .filter((x) => x !== mode)
          .map((x) => (
            <button
              className="switch"
              key={x}
              onClick={() => {
                set(x);
                token("");
                toggle(false);
                remember("");
                say("");
              }}
            >
              {x}
            </button>
          ))}
      {state && client && (
        <button onClick={() => client!.auth.signOut()}>Déconnexion</button>
      )}

      <Policies />
      <small>Communauté indépendante du Lycée Technique d’Abidjan</small>
    </main>
  );
}
