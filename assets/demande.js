const CONTACT_EMAIL = "accessIA.asso@hotmail.com";
const req = document.getElementById("req");
const mailEl = document.getElementById("mail");
mailEl.textContent = CONTACT_EMAIL || "Adresse e-mail de l'association (à venir)";
req.addEventListener("submit", async e => {
  e.preventDefault();
  const v = id => document.getElementById(id).value.trim();
  const org = (req.querySelector('input[name="type_structure"]:checked') || {}).value || "";
  const kinds = [...req.querySelectorAll('input[name="kind"]:checked')].map(i => i.value);
  const err = document.getElementById("r-err");
  const missing = [];
  if (!org) missing.push("le type de structure");
  if (!kinds.length) missing.push("ce que vous souhaitez");
  if (!v("r-msg")) missing.push("votre besoin");
  if (!v("r-contact")) missing.push("un e-mail ou un téléphone pour vous répondre");
  if (missing.length) { err.textContent = "Pour préparer votre demande, indiquez encore : " + missing.join(", ") + "."; err.hidden = false; document.getElementById("ready").hidden = true; return; }
  err.hidden = true;
  const lines = [
    "Bonjour,", "",
    `Je souhaite demander : ${kinds.join(", ").toLowerCase()}.`, "",
    `Structure : ${org}${v("r-structure") ? " – " + v("r-structure") : ""}`,
    v("r-ville") && `Ville : ${v("r-ville")}`,
    v("r-public") && `Public concerné : ${v("r-public")}`,
    v("r-nombre") && `Nombre de personnes : ${v("r-nombre")}`, "",
    "Notre besoin :", v("r-msg"), "",
    `Contact : ${v("r-nom") ? v("r-nom") + " – " : ""}${v("r-contact")}`, "",
    "Merci,"
  ].filter(l => l !== false && l !== "" || l === "");
  const text = lines.filter((l, i, a) => !(l === "" && a[i - 1] === "")).join("\n");
  document.getElementById("r-text").textContent = text;
  const subject = `Demande d'intervention – ${org}${v("r-structure") ? " – " + v("r-structure") : ""}`;
  document.getElementById("mailto").href = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`;
  document.getElementById("copied").hidden = true;
  const ready = document.getElementById("ready"), sent = document.getElementById("sent"), btn = document.getElementById("r-send");
  ready.hidden = true; sent.hidden = true;
  if (document.getElementById("r-hp").value) { sent.hidden = false; return; }
  document.getElementById("r-date").value = new Date().toLocaleString("fr-FR", { dateStyle: "full", timeStyle: "short" });
  document.getElementById("r-demandes").value = kinds.join(", ");
  const fd = new FormData(req);
  fd.delete("kind");
  ["nom_structure", "ville", "public", "nombre", "nom"].forEach(k => { if (!String(fd.get(k) || "").trim()) fd.set(k, "Non précisé"); });
  btn.disabled = true; btn.textContent = "Envoi en cours…";
  let ok = false;
  try {
    // Envoi au système de formulaires de Netlify (anti-spam intégré), qui transmet ensuite à l'association.
    const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 10000);
    const res = await fetch("/", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(fd).toString(), signal: ctrl.signal });
    clearTimeout(t); ok = res.ok;
  } catch (err2) { ok = false; }
  btn.disabled = false; btn.textContent = "Envoyer ma demande";
  if (ok) { sent.hidden = false; req.querySelectorAll("input:not([type=radio]):not([type=checkbox]), textarea").forEach(i => i.value = ""); req.querySelectorAll("input[type=radio], input[type=checkbox]").forEach(i => i.checked = false); sent.scrollIntoView({ block: "nearest" }); }
  else { ready.hidden = false; ready.scrollIntoView({ block: "nearest" }); }
});
document.getElementById("copy").addEventListener("click", () => {
  const pre = document.getElementById("r-text");
  const done = () => { document.getElementById("copied").hidden = false; };
  try {
    navigator.clipboard.writeText(pre.textContent).then(done, () => { selectText(pre); });
  } catch (e) { selectText(pre); }
});
function selectText(el) { const r = document.createRange(); r.selectNodeContents(el); const s = getSelection(); s.removeAllRanges(); s.addRange(r); }
