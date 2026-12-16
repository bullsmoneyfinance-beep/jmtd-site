// Fonction Vercel : enregistre l'e-mail d'un visiteur du quiz dans une liste Brevo
// et lui envoie son profil de rangement.
// Variables d'environnement à définir dans Vercel :
//   BREVO_API_KEY       clé API Brevo (obligatoire)
//   BREVO_LIST_ID       numéro de la liste Brevo où ranger les contacts (obligatoire)
//   BREVO_SENDER_EMAIL  adresse d'expédition validée dans Brevo (facultatif : sans elle, pas d'e-mail de résultat)
//   BREVO_SENDER_NAME   nom d'expéditeur (facultatif, « H.O.O.M by Mymy » par défaut)

const PROFILS = {
  m: { nom: "Le Minimaliste", desc: "Vous avez le sens de l'essentiel. Votre défi n'est pas de trier, mais d'optimiser : créer des systèmes durables qui tiennent dans le temps.", conseil: "Commencez par votre espace de travail et vos affaires du quotidien. Une organisation fine des zones d'usage transformera votre efficacité." },
  c: { nom: "Le Collectionneur", desc: "Vous donnez de la valeur aux objets, et c'est une richesse. La méthode de Marie Kondo vous apprendra à distinguer ce qui mérite d'être gardé de ce qui vous alourdit.", conseil: "Débutez par vos vêtements : c'est la catégorie la plus facile à trier, et ce premier succès vous donnera de l'élan pour la suite." },
  t: { nom: "Le Tourbillon", desc: "Le désordre vous déborde et l'accumulation vous pèse. Une remise à zéro complète, guidée pas à pas, est exactement ce dont vous avez besoin.", conseil: "N'essayez pas en solo. Une prise en charge complète vous fera repartir sur de bonnes bases." },
  s: { nom: "Le Sentimental", desc: "Vous vivez au milieu d'objets pleins d'histoire et d'affection. La méthode respecte ce lien et vous accompagne en douceur, pour que chaque objet gardé soit un choix.", conseil: "Gardez les objets chargés de mémoire pour la fin. Commencez par le neutre, vêtements ou cuisine, pour vous échauffer." },
};

async function brevo(path, key, payload) {
  return fetch("https://api.brevo.com/v3" + path, {
    method: "POST",
    headers: { "api-key": key, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify(payload),
  });
}

module.exports = async function handler(req, res) {
  const key = process.env.BREVO_API_KEY;
  const list = Number(process.env.BREVO_LIST_ID);
  const ready = Boolean(key && list);

  if (req.method === "GET") return res.status(200).json({ ready });
  if (req.method !== "POST") return res.status(405).json({ error: "Méthode non autorisée." });
  if (!ready) return res.status(503).json({ error: "La collecte n'est pas encore configurée." });

  let body = req.body;
  if (typeof body === "string") { try { body = JSON.parse(body); } catch (e) { body = null; } }
  if (!body || typeof body !== "object") return res.status(400).json({ error: "Demande illisible." });

  const email = String(body.email || "").trim().toLowerCase();
  const profil = PROFILS[body.profil];
  if (body.site) return res.status(200).json({ ok: true, emailed: false }); // champ piège rempli : robot
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 200) return res.status(400).json({ error: "Adresse e-mail invalide." });
  if (!profil) return res.status(400).json({ error: "Profil inconnu." });
  if (body.consent !== true) return res.status(400).json({ error: "Le consentement est nécessaire." });

  try {
    const contact = await brevo("/contacts", key, { email, listIds: [list], updateEnabled: true });
    if (!contact.ok) return res.status(502).json({ error: "L'enregistrement a échoué." });

    let emailed = false;
    const sender = process.env.BREVO_SENDER_EMAIL;
    if (sender) {
      const html =
        '<div style="font-family:Arial,sans-serif;font-size:16px;line-height:1.6;color:#1C2A2E;max-width:560px">' +
        "<p>Bonjour,</p><p>Voici le résultat de votre quiz H.O.O.M.</p>" +
        '<h1 style="font-family:Georgia,serif;font-weight:400;font-style:italic;color:#B4500F;margin:16px 0 8px">' + profil.nom + "</h1>" +
        "<p>" + profil.desc + "</p>" +
        '<p style="background:#FFF0C4;border-radius:12px;padding:14px 16px"><strong>Le conseil de Mymy</strong><br>' + profil.conseil + "</p>" +
        "<p>Envie d'aller plus loin ? Le premier rendez-vous est offert et sans engagement : répondez simplement à ce message ou appelez le 05 96 63 13 08.</p>" +
        "<p>À bientôt,<br>Mymy, H.O.O.M</p></div>";
      const mail = await brevo("/smtp/email", key, {
        sender: { name: process.env.BREVO_SENDER_NAME || "H.O.O.M by Mymy", email: sender },
        to: [{ email }],
        subject: "Votre profil rangement : " + profil.nom,
        htmlContent: html,
      });
      emailed = mail.ok;
    }
    return res.status(200).json({ ok: true, emailed });
  } catch (e) {
    return res.status(502).json({ error: "Le service d'e-mail ne répond pas." });
  }
};
