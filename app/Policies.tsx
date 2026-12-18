export default function Policies() {
  const email = process.env.NEXT_PUBLIC_CONTACT;
  return (
    <details>
      <summary>Règles, confidentialité et contact</summary>
      <p>
        <b>Conditions d’utilisation</b> — Réseau gratuit et indépendant, réservé
        aux étudiants et anciens de la prépa TSI du Lycée Technique d’Abidjan.
        L’accès exige une validation. Une adresse déclarée ne prouve pas
        l’identité du demandeur. Chaque membre conserve les droits sur ses
        contenus.
      </p>
      <p>
        <b>Confidentialité</b> — Supabase gère l’identité, les échanges et les
        profils. Brevo peut traiter les adresses pour les e-mails de service.
        Les publications, les votes et les profils sont accessibles aux membres
        actifs. Les messages sont réservés aux participants dans l’application
        et ne sont pas chiffrés de bout en bout. L’exploitant de la base dispose
        d’un accès technique.
      </p>
      <p>
        <b>Règlement</b> — Respectez la vie privée et les droits des auteurs. Le
        harcèlement, les fraudes, le spam, les contenus haineux et le partage de
        documents sans autorisation sont interdits. Vérifiez toute offre avant
        de vous engager.
      </p>
      <p>
        <b>Modération</b> — Signalez une publication par son menu. L’équipe peut
        supprimer du contenu ou restreindre, suspendre ou bannir un compte. Pour
        contester, indiquez la date et les faits au contact ci-dessous.
      </p>
      <p>
        <b>Conservation</b> — Une story cesse d’être visible après 24 h. Les
        autres contenus restent stockés jusqu’à leur suppression. Une demande
        incomplète conserve le nom, la promotion, le statut étudiant et des
        empreintes techniques pendant 14 jours, puis est purgée au prochain
        passage horaire. La désactivation conserve les données. Demandez
        l’accès, la rectification, l’export intégral ou l’effacement à
        l’administration.
      </p>
      <p>
        <b>Contact administratif</b> —{" "}
        {email ? (
          <a href={"mailto:" + email}>{email}</a>
        ) : (
          "Adresse de contact en attente de confirmation."
        )}
      </p>
    </details>
  );
}
