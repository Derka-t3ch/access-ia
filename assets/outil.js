// =====================================================================
// Avant de partager — outil de vérification (tout s'exécute sur l'appareil)
// =====================================================================

const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// ---------- Questions de contexte ----------
const QUESTIONS = [
  { id: "source", text: "Savez-vous qui l'a publié ou envoyé en premier ?", hint: "Un média connu, un proche, une administration…", opts: [["oui","Oui, une source connue"],["non","Non"],["nsp","Je ne sais pas"]] },
  { id: "emotion", text: "Vous fait-il ressentir une émotion forte ?", hint: "Colère, peur, indignation, urgence d'agir ou de partager.", opts: [["oui","Oui"],["non","Non"]] },
  { id: "argent", text: "Vous demande-t-il de l'argent, un code ou des informations personnelles ?", hint: "Virement, code reçu par SMS, carte bancaire, placement « garanti »…", opts: [["oui","Oui"],["non","Non"]] },
  { id: "celebre", text: "Une personne connue ou un proche y dit-il quelque chose d'inhabituel ?", hint: "Une star qui vante un placement, un proche en détresse qui réclame de l'aide.", opts: [["oui","Oui"],["non","Non"]] },
  { id: "secret", text: "Prétend-il révéler ce que « les médias cachent » ?", hint: "« Partagez avant que ce soit supprimé », « personne n'en parle »…", opts: [["oui","Oui"],["non","Non"]] },
];

// ---------- Fichiers : signatures et détails ----------
const AI_TOOLS = ["Midjourney","DALL-E","DALL·E","ChatGPT","GPT-4o","gpt-image","Stable Diffusion","StableDiffusion","ComfyUI","Automatic1111","NovelAI","Firefly","Imagen","Gemini","Nano Banana","black-forest-labs","FLUX.1","Ideogram","Leonardo.Ai","Runway","Sora","Kling","Hailuo","Pika","Dream Machine","Veo","ElevenLabs","Suno","Udio","Grok","Aurora","Meta AI","Recraft","Dreamina","Jimeng","Made with Google AI","Edited with Google AI"];
const EDITORS = ["Photoshop","Lightroom","Snapseed","Facetune","Picsart","PicsArt","Canva","GIMP","Pixelmator","Affinity","FaceApp","Remini","Lensa","Meitu","CapCut","VSCO"];
const AI_SIZES = ["1024x1024","1024x1792","1792x1024","1536x1024","1024x1536","512x512","768x768","896x1152","1152x896","1216x832","832x1216","1344x768","768x1344","2048x2048"];

async function readText(file) {
  const MAX = 4 * 1048576;
  const parts = file.size <= MAX * 2 ? [file] : [file.slice(0, MAX), file.slice(file.size - MAX)];
  let out = "";
  for (const p of parts) {
    const buf = new Uint8Array(await p.arrayBuffer());
    let s = ""; for (let i = 0; i < buf.length; i += 32768) s += String.fromCharCode.apply(null, buf.subarray(i, i + 32768));
    out += s;
  }
  return out;
}

function imageSize(file) {
  return new Promise(res => { const img = new Image(); img.onload = () => res(img.naturalWidth + "x" + img.naturalHeight); img.onerror = () => res(null); img.src = URL.createObjectURL(file); });
}

// Lecteur EXIF minimal pour les JPEG : date, appareil, logiciel, GPS
async function readExif(file) {
  if (!/jpe?g$/i.test(file.type.split("/")[1] || "") && !/\.jpe?g$/i.test(file.name)) return null;
  const v = new DataView(await file.slice(0, 256 * 1024).arrayBuffer());
  if (v.byteLength < 4 || v.getUint16(0) !== 0xFFD8) return null;
  let off = 2;
  while (off + 4 < v.byteLength) {
    const marker = v.getUint16(off), len = v.getUint16(off + 2);
    if (marker === 0xFFE1 && v.getUint32(off + 4) === 0x45786966) return parseTiff(v, off + 10);
    if ((marker & 0xFF00) !== 0xFF00) break;
    off += 2 + len;
  }
  return null;
}
function parseTiff(v, t) {
  try {
    const le = v.getUint16(t) === 0x4949;
    const u16 = o => v.getUint16(t + o, le), u32 = o => v.getUint32(t + o, le);
    const str = (o, n) => { let s = ""; for (let i = 0; i < n; i++) { const c = v.getUint8(t + o + i); if (!c) break; s += String.fromCharCode(c); } return s.trim(); };
    const readIfd = o => {
      const out = {}; const n = u16(o);
      for (let i = 0; i < n; i++) {
        const e = o + 2 + i * 12, tag = u16(e), type = u16(e + 2), cnt = u32(e + 4);
        if (type === 2) out[tag] = str(cnt <= 4 ? e + 8 : u32(e + 8), cnt);
        else if (type === 4 || type === 3) out[tag] = type === 4 ? u32(e + 8) : u16(e + 8);
        else out[tag] = true;
      }
      return out;
    };
    const ifd0 = readIfd(u32(4));
    const exif = ifd0[0x8769] ? readIfd(ifd0[0x8769]) : {};
    let gps = false;
    if (ifd0[0x8825]) { const g = readIfd(ifd0[0x8825]); gps = !!(g[2] || g[4]); }
    return { make: ifd0[0x010F] || "", model: ifd0[0x0110] || "", software: ifd0[0x0131] || "", date: exif[0x9003] || ifd0[0x0132] || "", gps };
  } catch (e) { return null; }
}
function frDate(exifDate) {
  const m = /^(\d{4}):(\d{2}):(\d{2})/.exec(exifDate || "");
  if (!m) return null;
  const d = new Date(+m[1], +m[2] - 1, +m[3]);
  return { year: +m[1], text: d.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }) };
}

async function scanFile(file) {
  const txt = await readText(file);
  const low = txt.toLowerCase();
  const r = { kind: file.type.split("/")[0] || "fichier", signals: [], proof: false, alert: false, weak: 0 };
  const hasC2PA = low.includes("c2pa") || low.includes("jumbf");
  const aiSource = /trainedalgorithmicmedia|compositewithtrainedalgorithmicmedia|algorithmicmedia/.test(low);
  const sdParams = /steps: ?\d+.*sampler/i.test(txt) || low.includes('"class_type"') || low.includes("negative prompt:");
  const tool = AI_TOOLS.find(t => txt.includes(t));
  const exif = await readExif(file);

  if (aiSource) { r.proof = true; r.signals.push(["preuve", "Le fichier se déclare lui-même généré par IA", "Ses informations cachées contiennent la mention officielle utilisée par les outils d'IA pour signaler un contenu créé par un algorithme."]); }
  if (hasC2PA) r.signals.push([aiSource ? "preuve" : "info", "Signature d'origine (Content Credentials) présente", aiSource ? "Cette signature numérique retrace l'origine du fichier et confirme l'usage d'un outil d'IA." : "Le fichier porte une signature d'origine sans mention d'IA. C'est plutôt rassurant, sans être une garantie."]);
  if (sdParams) { r.proof = true; r.signals.push(["preuve", "Réglages de génération d'image trouvés", "Le fichier contient les paramètres techniques laissés par un générateur d'images (description demandée, nombre d'étapes, etc.)."]); }
  if (tool && !aiSource) { r.proof = true; r.signals.push(["preuve", `Nom d'un outil d'IA trouvé : ${esc(tool)}`, "Le nom de cet outil de création par IA apparaît dans les informations cachées du fichier."]); }

  if (exif) {
    const dev = [exif.make, exif.model].filter(Boolean).join(" ").replace(/^(\w+) \1/i, "$1");
    const d = frDate(exif.date);
    if (d || dev) {
      const old = d && d.year < new Date().getFullYear() - 1;
      r.signals.push([old ? "indice" : "info",
        `Photo prise ${d ? "le " + d.text : ""}${dev ? (d ? " avec " : "avec ") + esc(dev) : ""}`,
        old ? "Cette photo date de plusieurs années. Si on vous la présente comme récente, c'est un signe classique de fausse information : une vraie image sortie de son contexte."
            : "Le fichier indique quand et avec quel appareil il a été pris. Ces informations peuvent être modifiées, mais elles aident à vérifier ce qu'on vous raconte."]);
      if (old) r.weak++;
    }
    const ed = exif.software && EDITORS.find(e => exif.software.toLowerCase().includes(e.toLowerCase()));
    if (ed) r.signals.push(["indice", `Image retouchée avec ${esc(ed)}`, "Ce logiciel sert à modifier les photos. Une retouche n'est pas forcément trompeuse ni faite par IA, mais l'image n'est pas brute."]);
    if (exif.gps) r.signals.push(["info", "Cette photo contient une position GPS", "Elle indique l'endroit exact où elle a été prise. Bon réflexe pour vos propres photos : retirez la localisation avant de les partager, pour protéger votre vie privée."]);
  }
  if (r.kind === "image") {
    const size = await imageSize(file);
    if (size && AI_SIZES.includes(size) && !r.proof) { r.weak++; r.signals.push(["indice", `Format d'image typique des générateurs (${size.replace("x", " × ")})`, "Beaucoup d'outils d'IA produisent des images de cette taille exacte. Des appareils et des applications aussi : c'est un indice faible."]); }
  }
  if (!hasC2PA && !aiSource && !sdParams && !tool && !exif) r.signals.push(["info", "Aucune information d'origine dans le fichier", "C'est normal pour un contenu téléchargé depuis un réseau social ou reçu par messagerie : ces informations sont effacées. Cela ne prouve rien, dans un sens comme dans l'autre."]);
  if (r.kind === "video" || r.kind === "audio") r.signals.push(["info", "Analyse automatique des voix et des visages : à venir", "L'outil lit les signatures du fichier. Pour une voix ou une vidéo, fiez-vous surtout au contexte et aux réflexes ci-dessous."]);
  return r;
}

// ---------- Messages : signaux d'arnaque ----------
const MSG_RULES = [
  { re: /code (de |d'|à )?(confirmation|validation|s[ée]curit[ée]|v[ée]rification|re[çc]u|sms|à \d chiffres)|mot de passe|identifiant|cryptogramme|chiffres au dos|code pin|code secret/i, w: 3, alert: true, t: "Il demande un code ou un mot de passe", d: "Aucune banque, administration ou entreprise sérieuse ne vous demande un code reçu par SMS ou un mot de passe. C'est le signe le plus sûr d'une arnaque." },
  { re: /(nouveau|chang[ée] (de|mon)) (num[ée]ro|t[ée]l[ée]phone|portable|tel)|(t[ée]l[ée]phone|portable) (est )?(cass[ée]|en panne|tomb[ée]|perdu)/i, w: 2, t: "Un « proche » qui a changé de numéro", d: "C'est l'arnaque dite « Coucou maman » : quelqu'un se fait passer pour votre enfant ou un proche avec un nouveau numéro. Appelez la personne sur son numéro habituel avant toute chose." },
  { re: /virement|payer|paiement|r[ée]gler|frais|\d+[,.]?\d*\s?(€|euros?)|carte bancaire|\bcb\b|\brib\b|iban|transcash|\bpcs\b|neosurf|bitcoin|western union|carte cadeau|recharge/i, w: 1, t: "Il parle d'argent ou de paiement", d: "Une demande de paiement, même petite (« 1,99 € de frais »), sert souvent à récupérer vos coordonnées bancaires." },
  { re: /urgent|imm[ée]diatement|sous \d+ ?h|dans les \d+ ?h|dernier (rappel|d[ée]lai|avis)|expir|aujourd'hui|rapidement|\bvite\b|bloqu[ée]|suspendu|sera (supprim|cl[ôo]tur|d[ée]sactiv|annul)/i, w: 1, t: "Il vous met la pression", d: "L'urgence vous empêche de réfléchir. Un vrai organisme vous laisse toujours le temps de vérifier." },
  { re: /colis|livraison|chronopost|colissimo|la poste|\bdhl\b|\bups\b|mondial relay|r[ée]exp[ée]dition|douane/i, w: 1, t: "Il parle d'un colis ou d'une livraison", d: "Les faux avis de livraison sont parmi les arnaques par SMS les plus fréquentes. Suivez vos colis uniquement sur le site ou l'application du transporteur." },
  { re: /ameli|assurance maladie|carte vitale|imp[ôo]ts?|tr[ée]sor public|\bcaf\b|antai|amende|crit'?air|\bants\b|france travail|p[ôo]le emploi|\bcpf\b|compte formation|gendarmerie|police/i, w: 1, t: "Il se présente comme une administration", d: "Les escrocs imitent souvent l'Assurance maladie, les impôts ou les amendes. Connectez-vous vous-même au site officiel, sans passer par le lien reçu." },
  { re: /gagn[ée]|gagnant|cadeau|offert|loterie|tirage au sort|h[ée]ritage|r[ée]compense|s[ée]lectionn[ée]|f[ée]licitations/i, w: 1, t: "Il promet un gain ou un cadeau", d: "Si c'est trop beau pour être vrai, c'est probablement faux." },
  { re: /placement|investi|rendement|garanti|trading|crypto|doubler|sans risque|revenu passif|\d+ ?% par (mois|semaine|jour)/i, w: 1, t: "Il promet un placement rentable", d: "Aucun placement n'est à la fois très rentable et sans risque. Les fausses publicités avec des célébrités utilisent ces mots." },
  { re: /n'en parle (pas|à personne)|garde (ça|le) pour toi|ne (le )?dis (rien|pas)|confidentiel|entre nous/i, w: 2, t: "Il vous demande le secret", d: "Demander le secret sert à vous empêcher d'en parler à quelqu'un qui pourrait vous alerter. Parlez-en justement à un proche." },
];
// Limites de mots compatibles avec les accents (« café » ne doit pas déclencher « caf »)
const WB = "(?:(?<![\\p{L}\\d])(?=[\\p{L}\\d])|(?<=[\\p{L}\\d])(?![\\p{L}\\d]))";
MSG_RULES.forEach(r => { r.re = new RegExp(r.re.source.replace(/\\b/g, WB), "iu"); });
function analyzeMessage(text) {
  const out = { signals: [], score: 0, alert: false, links: [] };
  MSG_RULES.forEach(rule => { if (rule.re.test(text)) { out.score += rule.w; if (rule.alert) out.alert = true; out.signals.push([rule.alert ? "alerte" : "contexte", rule.t, rule.d]); } });
  const urls = text.match(/\b((https?:\/\/|www\.)[^\s<>"']+|[a-z0-9-]+(\.[a-z0-9-]+)*\.(fr|com|net|org|info|xyz|top|icu|click|live|shop|online|site|buzz|ly|io|me|co|cc|gl|link)(\/[^\s<>"']*)?)/gi) || [];
  out.links = [...new Set(urls)].slice(0, 3);
  return out;
}

// ---------- Liens : adresses piégées ----------
const SHORTENERS = ["bit.ly","tinyurl.com","t.co","goo.gl","ow.ly","is.gd","cutt.ly","rebrand.ly","shorturl.at","s.id","tiny.cc","rb.gy","t.ly","bl.ink","shorturl.com","urlz.fr","lnkd.in"];
const BAD_TLDS = ["xyz","top","icu","click","live","shop","online","site","buzz","cam","rest","monster","sbs","cfd","quest","bond","lol","work","support","info"];
const BRANDS = [
  ["ameli", ["ameli.fr"], "l'Assurance maladie"], ["impot", ["impots.gouv.fr"], "les impôts"], ["laposte", ["laposte.fr","laposte.net"], "La Poste"],
  ["colissimo", ["laposte.fr","colissimo.fr","colissimo.entreprise"], "Colissimo"], ["chronopost", ["chronopost.fr"], "Chronopost"], ["antai", ["antai.gouv.fr"], "l'ANTAI (amendes)"],
  ["caf", ["caf.fr"], "la CAF"], ["moncompteformation", ["moncompteformation.gouv.fr"], "Mon Compte Formation"], ["francetravail", ["francetravail.fr"], "France Travail"],
  ["paypal", ["paypal.com","paypal.fr"], "PayPal"], ["netflix", ["netflix.com"], "Netflix"], ["amazon", ["amazon.fr","amazon.com"], "Amazon"],
  ["vinted", ["vinted.fr","vinted.com"], "Vinted"], ["leboncoin", ["leboncoin.fr"], "Leboncoin"], ["creditagricole", ["credit-agricole.fr"], "le Crédit Agricole"], ["credit-agricole", ["credit-agricole.fr"], "le Crédit Agricole"], ["bnp", ["bnpparibas","bnpparibas.fr","bnpparibas.com"], "BNP Paribas"],
  ["societegenerale", ["societegenerale.fr","sg.fr"], "la Société Générale"], ["labanquepostale", ["labanquepostale.fr"], "La Banque Postale"], ["edf", ["edf.fr"], "EDF"],
  ["dhl", ["dhl.com","dhl.fr"], "DHL"], ["mondialrelay", ["mondialrelay.fr","mondialrelay.com"], "Mondial Relay"], ["whatsapp", ["whatsapp.com"], "WhatsApp"],
];
const TWO_LEVEL = ["gouv.fr","co.uk","com.fr","asso.fr","nom.fr","com.au"];
function registrable(host) {
  const p = host.split(".");
  const last2 = p.slice(-2).join(".");
  return TWO_LEVEL.includes(last2) && p.length >= 3 ? p.slice(-3).join(".") : last2;
}
function analyzeLink(raw) {
  const out = { signals: [], score: 0, alert: false, host: "" };
  let u;
  try { u = new URL(/^[a-z]+:\/\//i.test(raw) ? raw : "https://" + raw); } catch (e) { out.signals.push(["info", "Lien illisible", "Cette adresse n'a pas pu être analysée. Vérifiez qu'elle est complète."]); return out; }
  const host = u.hostname.toLowerCase().replace(/^www\./, ""); out.host = host;
  const reg = registrable(host);
  const H = esc(host);
  if (/^(tiktok|instagram|facebook|fb|youtube|youtu|x|twitter)\.(com|be|watch)$/.test(reg)) {
    const name = { tiktok: "TikTok", instagram: "Instagram", facebook: "Facebook", fb: "Facebook", youtube: "YouTube", youtu: "YouTube", x: "X", twitter: "X" }[reg.split(".")[0]];
    out.signals.push(["info", `Lien ${name} : regardez l'étiquette du post`, `Sur ${name}, vérifiez si le post affiche une mention du type « Info IA » ou « Généré par IA ». Pour analyser l'image elle-même, faites une capture et déposez-la dans l'onglet « Un fichier ».`]);
    return out;
  }
  if (/xn--/.test(host) || /[^\x00-\x7F]/.test(raw.split("/")[2] || raw)) { out.alert = true; out.score += 3; out.signals.push(["alerte", "Adresse avec des caractères piégés", `L'adresse ${H} utilise des lettres d'autres alphabets qui imitent nos lettres (un « о » cyrillique à la place d'un « o », par exemple). C'est une technique d'hameçonnage.`]); }
  if (u.username || raw.includes("@") && !/^mailto:/i.test(raw)) { out.alert = true; out.score += 3; out.signals.push(["alerte", "Adresse trompeuse (symbole @)", "Tout ce qui est écrit avant le @ dans une adresse est ignoré : le vrai site est après. C'est un piège pour faire croire à un site connu."]); }
  const tokens = host.split(/[-.]/);
  const joined = host.replace(/[-.]/g, "");
  const brand = BRANDS.find(([k]) => { const kk = k.replace(/-/g, ""); return tokens.some(t => t === kk || t === kk + "s" || (kk.length >= 6 && t.includes(kk))) || (kk.length >= 8 && joined.includes(kk)); });
  if (brand && !brand[1].some(d => reg === d || host === d || host.endsWith("." + d) || reg.startsWith(d))) {
    out.alert = true; out.score += 3;
    out.signals.push(["alerte", `Ce site imite ${brand[2]}`, `L'adresse contient le nom de ${brand[2]}, mais ce n'est pas son site officiel (${esc(brand[1][0])}). Ne saisissez aucune information sur ce site.`]);
  }
  if (SHORTENERS.includes(reg) || SHORTENERS.includes(host)) { out.score += 1; out.signals.push(["indice", "Lien raccourci", `${H} est un service qui cache la vraie destination du lien. Impossible de savoir où il mène avant de cliquer : méfiance.`]); }
  if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) { out.score += 2; out.signals.push(["indice", "Adresse composée de chiffres", "Les vrais sites utilisent un nom, pas une suite de chiffres."]); }
  const tld = host.split(".").pop();
  if (BAD_TLDS.includes(tld)) { out.score += 1; out.signals.push(["indice", `Extension « .${esc(tld)} » inhabituelle`, "Cette fin d'adresse est bon marché et très utilisée par les sites frauduleux. Les organismes français utilisent plutôt .fr ou .gouv.fr."]); }
  if (/(secur|verif|valid|connexion|login|compte|remboursement|update|maj|suivi|paiement|confirm)/.test(host) && !reg.endsWith("gouv.fr")) { out.score += 1; out.signals.push(["indice", "Mots rassurants dans l'adresse", `L'adresse ${H} contient des mots comme « sécurité », « vérification » ou « remboursement ». Les escrocs les ajoutent pour inspirer confiance.`]); }
  if ((host.match(/-/g) || []).length >= 2) { out.score += 1; out.signals.push(["indice", "Adresse à rallonge", "Beaucoup de tirets dans le nom du site : c'est fréquent sur les sites créés pour une arnaque."]); }
  if (u.protocol === "http:") out.signals.push(["info", "Connexion non sécurisée (http)", "Ne saisissez jamais d'informations personnelles sur un site dont l'adresse commence par http:// sans le « s »."]);
  if (!out.signals.length) {
    if (reg.endsWith("gouv.fr")) out.signals.push(["info", "Site officiel de l'État", `${H} se termine par .gouv.fr, une extension réservée aux administrations françaises.`]);
    else if (BRANDS.some(([, ds]) => ds.includes(reg))) out.signals.push(["info", "Adresse officielle reconnue", `${H} correspond au site officiel connu. Vérifiez quand même que vous avez bien tapé ou reçu cette adresse exacte.`]);
    else out.signals.push(["info", `Aucun piège repéré dans l'adresse ${H}`, "Cela ne garantit pas que le site est fiable : l'outil vérifie l'adresse, pas le contenu du site."]);
  }
  return out;
}

// ---------- Interface ----------
let current = { file: null, scan: null };
let mode = "fichier";

const qWrap = document.getElementById("questions");
QUESTIONS.forEach(q => {
  const fs = document.createElement("fieldset");
  fs.className = "q";
  fs.innerHTML = `<legend>${q.text}</legend><p class="hint">${q.hint}</p><div class="choices">${q.opts.map(([v, l]) => `<label><input type="radio" name="${q.id}" id="${q.id}-${v}" value="${v}"><span>${l}</span></label>`).join("")}</div>`;
  qWrap.appendChild(fs);
});

function setMode(m) {
  mode = m;
  document.querySelectorAll(".mode-tab").forEach(b => { const on = b.dataset.mode === m; b.setAttribute("aria-selected", String(on)); b.tabIndex = on ? 0 : -1; });
  document.querySelectorAll(".mode-panel").forEach(p => { p.hidden = p.dataset.mode !== m; });
  document.getElementById("need").hidden = true;
}
document.querySelectorAll(".mode-tab").forEach(b => b.addEventListener("click", () => setMode(b.dataset.mode)));
document.querySelector(".mode-tabs").addEventListener("keydown", e => {
  if (!["ArrowLeft", "ArrowRight"].includes(e.key)) return;
  const tabs = [...document.querySelectorAll(".mode-tab")]; const i = tabs.findIndex(t => t.dataset.mode === mode);
  const n = tabs[(i + (e.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length]; setMode(n.dataset.mode); n.focus();
});

const fileInput = document.getElementById("file"), drop = document.getElementById("drop"), chip = document.getElementById("chip");
drop.addEventListener("click", () => fileInput.click());
drop.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fileInput.click(); } });
drop.addEventListener("dragover", e => { e.preventDefault(); drop.classList.add("over"); });
drop.addEventListener("dragleave", () => drop.classList.remove("over"));
drop.addEventListener("drop", e => { e.preventDefault(); drop.classList.remove("over"); if (e.dataTransfer.files[0]) setFile(e.dataTransfer.files[0]); });
fileInput.addEventListener("change", () => { if (fileInput.files[0]) setFile(fileInput.files[0]); });
document.getElementById("clear").addEventListener("click", () => { current = { file: null, scan: null }; chip.hidden = true; drop.hidden = false; fileInput.value = ""; });
["url", "msg", "link"].forEach(id => document.getElementById(id).addEventListener("input", () => { document.getElementById("need").hidden = true; }));

function setFile(f) {
  document.getElementById("need").hidden = true;
  current.file = f; current.scan = null;
  drop.hidden = true; chip.hidden = false;
  document.getElementById("fname").textContent = `${f.name} · ${(f.size / 1048576).toFixed(1)} Mo`;
  const t = document.getElementById("thumb");
  if (f.type.startsWith("image/")) { t.src = URL.createObjectURL(f); t.hidden = false; } else t.hidden = true;
}

function answers() { const a = {}; QUESTIONS.forEach(q => { const el = document.querySelector(`input[name="${q.id}"]:checked`); a[q.id] = el ? el.value : null; }); return a; }

// ---------- Exemples pour s'entraîner (mode atelier) ----------
const EXAMPLES = [
  { label: "SMS de colis", mode: "message", value: "La Poste : votre colis est en attente de livraison. Des frais de réexpédition de 1,99 € sont nécessaires sous 24h, sinon il sera retourné. Réglez ici : https://laposte-suivi-colis.top/paiement" },
  { label: "« Coucou maman »", mode: "message", value: "Coucou maman c'est moi, j'ai cassé mon téléphone, c'est mon nouveau numéro. Tu peux me faire un virement de 450 € aujourd'hui ? C'est urgent, je t'explique plus tard. N'en parle pas à papa." },
  { label: "Faux remboursement Ameli", mode: "lien", value: "https://ameli-remboursement-securise.com/connexion" },
  { label: "Placement « garanti »", mode: "message", value: "EXCLUSIF : la méthode secrète qui rapporte 3 000 € par mois. Placement garanti sans risque, places limitées, inscrivez-vous vite : bit.ly/gain-rapide" },
  { label: "Code reçu par SMS", mode: "message", value: "Service client de votre banque : une opération suspecte a été détectée. Pour l'annuler, communiquez-nous immédiatement le code de confirmation que vous venez de recevoir par SMS." },
  { label: "Vrai site des impôts", mode: "lien", value: "https://www.impots.gouv.fr/accueil" },
];
const exWrap = document.getElementById("examples");
exWrap.innerHTML = EXAMPLES.map((e, i) => `<button type="button" class="ex-btn" data-i="${i}">${e.label}</button>`).join("");
exWrap.addEventListener("click", e => {
  const b = e.target.closest(".ex-btn"); if (!b) return;
  const ex = EXAMPLES[+b.dataset.i];
  setMode(ex.mode);
  document.getElementById(ex.mode === "message" ? "msg" : "link").value = ex.value;
  document.querySelectorAll('#questions input[type="radio"]').forEach(r => { r.checked = false; });
  document.getElementById("s2").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
});

// ---------- Évaluation ----------
function evaluate(a) {
  const signals = []; let score = 0, proof = false, alert = false;
  const kind = mode === "fichier" ? (current.scan ? current.scan.kind : "lien") : mode;
  if (mode === "fichier") {
    if (current.scan) { signals.push(...current.scan.signals); score += current.scan.weak; proof = current.scan.proof; }
    const post = document.getElementById("url").value.trim();
    if (post) { const l = analyzeLink(post); signals.push(...l.signals); score += l.score; alert = alert || l.alert; }
  } else if (mode === "message") {
    const m = analyzeMessage(document.getElementById("msg").value);
    signals.push(...m.signals); score += m.score; alert = m.alert;
    m.links.forEach(raw => { const l = analyzeLink(raw); l.signals.forEach(s => { if (s[0] !== "info") signals.push(s); }); score += l.score; alert = alert || l.alert; });
    if (!m.signals.length && !m.links.length) signals.push(["info", "Aucun signal d'arnaque repéré dans le texte", "L'outil cherche les pièges les plus courants. Restez attentif au contexte : connaissez-vous vraiment l'expéditeur ?"]);
  } else {
    const l = analyzeLink(document.getElementById("link").value.trim());
    signals.push(...l.signals); score += l.score; alert = l.alert;
  }
  if (a.source === "non" || a.source === "nsp") { score++; signals.push(["contexte", "Source inconnue", "On ne sait pas d'où vient ce contenu. Les fausses informations et les arnaques circulent souvent sans auteur identifiable."]); }
  if (a.emotion === "oui") { score++; signals.push(["contexte", "Il joue sur vos émotions", "Les contenus trompeurs cherchent à provoquer une réaction rapide, avant toute réflexion."]); }
  if (a.argent === "oui") { score += 2; signals.push(["contexte", "Il demande de l'argent, un code ou des informations", "C'est le signe le plus fréquent d'une arnaque, y compris avec de fausses voix ou de fausses vidéos."]); }
  if (a.celebre === "oui") { score++; signals.push(["contexte", "Une personne connue ou un proche agit de façon inhabituelle", "Les deepfakes et les faux messages imitent souvent des célébrités ou des proches pour inspirer confiance."]); }
  if (a.secret === "oui") { score++; signals.push(["contexte", "Il prétend révéler un secret", "« Ce que les médias cachent » est une formule classique des fausses informations."]); }
  // Dédoublonnage par titre
  const seen = new Set(); const uniq = signals.filter(s => { if (seen.has(s[1])) return false; seen.add(s[1]); return true; });
  const order = { preuve: 0, alerte: 1, indice: 2, contexte: 3, info: 4 };
  uniq.sort((x, y) => order[x[0]] - order[y[0]]);
  const level = proof || alert || score >= 3 ? "red" : score >= 1 ? "amber" : "green";
  return { level, signals: uniq, a, kind, proof, alert };
}

const LEVELS = {
  red: { tag: "Prudence forte",
    title: r => r.proof ? "Ce contenu a été créé ou modifié avec une IA." : r.alert ? "Ce contenu présente des signes clairs d'arnaque." : "Plusieurs signaux d'alerte se cumulent.",
    text: r => r.proof ? "Le fichier contient une preuve technique. Ne le partagez pas comme s'il était réel." : "Ne cliquez pas, ne payez rien, ne donnez aucun code et ne répondez pas avant d'avoir vérifié avec la liste ci-dessous." },
  amber: { tag: "À vérifier", title: () => "Quelques signaux invitent à la prudence.", text: () => "Rien ne prouve que c'est faux, mais prenez deux minutes pour vérifier avant de croire, de répondre ou de partager." },
  green: { tag: "Aucun signal détecté", title: () => "Nous n'avons pas trouvé de signal d'alerte.", text: () => "Cela ne garantit pas que le contenu est authentique. Gardez les bons réflexes ci-dessous." },
};

function checklistFor(r) {
  const items = [];
  if (r.kind === "message") items.push("Je ne clique sur aucun lien reçu par SMS ou message : je vais moi-même sur le site ou l'application officielle.", "Je ne communique jamais un code reçu par SMS, même à quelqu'un qui dit être ma banque.");
  if (r.kind === "lien") items.push("Je tape moi-même l'adresse du site officiel dans mon navigateur, au lieu de suivre le lien.", "Je ne saisis ni mot de passe ni carte bancaire sur une page ouverte depuis un lien reçu.");
  items.push("Je cherche qui l'a publié ou envoyé en premier.");
  if (r.kind === "image" || r.kind === "fichier") items.push("Je fais une recherche inversée de l'image pour voir si elle a déjà circulé, peut-être dans un autre contexte.", "Je regarde les détails : mains, texte flou, reflets, arrière-plan déformé.");
  if (r.kind === "video") items.push("Je regarde si les lèvres suivent bien la voix, et si le visage reste net quand la tête bouge.");
  if (r.kind === "audio" || r.a.celebre === "oui" || /proche/.test(r.signals.map(s => s[1]).join(" "))) items.push("Si c'est un proche, je raccroche et je le rappelle sur son numéro habituel. On peut aussi convenir d'un mot de passe familial.");
  if (r.a.argent === "oui" || r.alert) items.push("Je ne paie rien sous la pression. Une vraie demande peut toujours attendre une vérification.");
  if (r.a.emotion === "oui") items.push("Je laisse passer quelques minutes avant de réagir ou de partager.");
  items.push("En cas de doute, j'en parle à quelqu'un de confiance.");
  return items;
}

const VERIFY = [
  ["https://lens.google.com/", "Google Lens", "Retrouver une image sur internet"],
  ["https://tineye.com/", "TinEye", "Voir où et quand une image est apparue"],
  ["https://synthid.com/", "SynthID (Google)", "Filigrane IA de Google, OpenAI… en anglais, connexion requise"],
  ["https://factuel.afp.com/", "AFP Factuel", "Vérifications de l'AFP"],
  ["https://www.lemonde.fr/les-decodeurs/", "Les Décodeurs", "Vérifications du Monde"],
  ["https://www.francetvinfo.fr/vrai-ou-fake/", "Vrai ou Fake", "Vérifications de France Info"],
];

let lastResult = null;
function render(r) {
  lastResult = r;
  const L = LEVELS[r.level];
  const col = { red: ["--red", "--red-soft"], amber: ["--amber", "--amber-soft"], green: ["--green", "--green-soft"] }[r.level];
  const icon = { preuve: "Preuve", alerte: "Signal fort", indice: "Indice", contexte: "Contexte", info: "Information" };
  const sms = r.kind === "message" && r.level !== "green";
  document.getElementById("result").innerHTML = `
  <article class="result" style="--level: var(${col[0]}); --level-soft: var(${col[1]})">
    <div class="band" aria-hidden="true"></div>
    <div class="body">
      <div class="verdict">
        <p class="tag"><span class="dot" aria-hidden="true"></span>${L.tag}</p>
        <h3>${L.title(r)}</h3>
        <p>${L.text(r)}</p>
      </div>
      <div class="res-actions">
        <button type="button" class="res-btn" id="speak" aria-pressed="false"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4Z" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg><span>Écouter le résultat</span></button>
        <button type="button" class="res-btn" id="warn"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7M16 6l-4-4-4 4M12 2v13" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg><span>Prévenir un proche</span></button>
        <button type="button" class="res-btn" id="again"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.3-5.6M4 4v4h4" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg><span>Nouvelle vérification</span></button>
      </div>
      <div class="share-box" id="share-box" hidden>
        <p><strong>Message prêt à envoyer</strong></p>
        <pre id="share-text"></pre>
        <div class="share-btns"><button type="button" class="res-btn" id="share-copy">Copier le message</button><a class="res-btn" id="share-wa" href="#" target="_blank" rel="noopener">Envoyer sur WhatsApp</a><button type="button" class="res-btn" id="share-native" hidden>Partager…</button></div>
        <p class="share-ok" id="share-ok" hidden>Message copié. Collez-le dans un SMS ou une conversation.</p>
      </div>
      <div style="display:grid;gap:12px">
        <h3>Pourquoi ce résultat</h3>
        <ul class="signals">${r.signals.map(([k, t, d]) => `<li><span class="kind ${k}">${icon[k]}</span><strong>${t}</strong><span style="color:var(--muted)">${d}</span></li>`).join("")}</ul>
      </div>
      <div style="display:grid;gap:12px">
        <h3>Mes réflexes</h3>
        <ul class="checklist">${checklistFor(r).map((t, i) => `<li><label for="ck${i}"><input type="checkbox" id="ck${i}"><span>${t}</span></label></li>`).join("")}</ul>
      </div>
      <div style="display:grid;gap:12px">
        <h3>Vérifier par vous-même</h3>
        <div class="links">${VERIFY.map(([h, n, d]) => `<a href="${h}" target="_blank" rel="noopener"><b>${n}</b><span>${d}</span></a>`).join("")}</div>
      </div>
      ${r.level !== "green" ? `<div class="help">
        <h3>Besoin d'aide ou de signaler&nbsp;?</h3>
        ${sms ? `<div class="help-row"><strong>SMS frauduleux : transférez-le gratuitement</strong><span class="num">33700</span><small>Le service officiel de signalement des SMS et appels indésirables · <a href="https://www.33700.fr/" target="_blank" rel="noopener">33700.fr</a></small></div>` : ""}
        <div class="help-row"><strong>Victime d'une arnaque en ligne</strong><span class="num">17Cyber</span><small>Assistance officielle en ligne · <a href="https://www.17cyber.gouv.fr/" target="_blank" rel="noopener">17cyber.gouv.fr</a> · <a href="https://www.cybermalveillance.gouv.fr/" target="_blank" rel="noopener">cybermalveillance.gouv.fr</a></small></div>
        <div class="help-row"><strong>Contenu ou site illégal</strong><span class="num">Pharos</span><small><a href="https://www.internet-signalement.gouv.fr/" target="_blank" rel="noopener">internet-signalement.gouv.fr</a></small></div>
        <div class="help-row"><strong>Jeune victime de harcèlement ou de deepfake intime</strong><span class="num">3018</span><small>Gratuit, anonyme · <a href="https://e-enfance.org/numero-3018/" target="_blank" rel="noopener">e-enfance.org</a></small></div>
      </div>` : ""}
      <p class="disclaimer">Cet outil fournit une aide à la réflexion, pas une preuve. Il peut se tromper. Il ne juge jamais une personne, seulement le contenu que vous lui montrez.</p>
    </div>
  </article>`;
  wireResult(r);
}

// ---------- Écouter, prévenir un proche, recommencer ----------
const plain = h => h.replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">");
function wireResult(r) {
  const L = LEVELS[r.level];
  const speakBtn = document.getElementById("speak");
  if (!("speechSynthesis" in window)) speakBtn.hidden = true;
  speakBtn.addEventListener("click", () => {
    const synth = window.speechSynthesis;
    if (synth.speaking) { synth.cancel(); speakBtn.setAttribute("aria-pressed", "false"); speakBtn.querySelector("span").textContent = "Écouter le résultat"; return; }
    const parts = [L.tag + ".", L.title(r), L.text(r), "Pourquoi ce résultat :", ...r.signals.filter(s => s[0] !== "info").slice(0, 5).map(s => plain(s[1]) + ". " + plain(s[2]))];
    const u = new SpeechSynthesisUtterance(parts.join(" "));
    u.lang = "fr-FR"; u.rate = 0.95;
    const fr = synth.getVoices().find(v => v.lang && v.lang.toLowerCase().startsWith("fr")); if (fr) u.voice = fr;
    u.onend = u.onerror = () => { speakBtn.setAttribute("aria-pressed", "false"); speakBtn.querySelector("span").textContent = "Écouter le résultat"; };
    speakBtn.setAttribute("aria-pressed", "true"); speakBtn.querySelector("span").textContent = "Arrêter la lecture";
    synth.speak(u);
  });
  document.getElementById("warn").addEventListener("click", () => {
    const what = { message: "ce message", lien: "ce lien", image: "cette image", video: "cette vidéo", audio: "ce message vocal" }[r.kind] || "ce contenu";
    const reasons = r.signals.filter(s => s[0] !== "info").slice(0, 3).map(s => "- " + plain(s[1]));
    const txt = [
      r.level === "green" ? `J'ai vérifié ${what} avec l'outil « Avant de partager » : aucun signal d'alerte, mais restons prudents.` : `Attention : j'ai reçu ${what} et il semble suspect.`,
      ...(reasons.length ? ["L'outil « Avant de partager » relève :", ...reasons] : []),
      r.level === "green" ? "" : "Si tu reçois la même chose : ne clique pas, ne paie rien et ne donne aucun code.",
      "Pour vérifier toi aussi, gratuitement : https://access-ia.netlify.app/avant-de-partager/"
    ].filter(Boolean).join("\n");
    document.getElementById("share-text").textContent = txt;
    document.getElementById("share-wa").href = "https://wa.me/?text=" + encodeURIComponent(txt);
    const nat = document.getElementById("share-native");
    if (navigator.share) { nat.hidden = false; nat.onclick = () => navigator.share({ text: txt }).catch(() => {}); }
    const box = document.getElementById("share-box"); box.hidden = false; box.scrollIntoView({ block: "nearest" });
  });
  document.getElementById("share-copy").addEventListener("click", () => {
    const t = document.getElementById("share-text").textContent;
    const ok = () => { document.getElementById("share-ok").hidden = false; };
    try { navigator.clipboard.writeText(t).then(ok, () => {}); } catch (e) {}
  });
  document.getElementById("again").addEventListener("click", () => {
    if ("speechSynthesis" in window) speechSynthesis.cancel();
    current = { file: null, scan: null }; chip.hidden = true; drop.hidden = false; fileInput.value = "";
    ["url", "msg", "link"].forEach(id => { document.getElementById(id).value = ""; });
    document.querySelectorAll('#questions input[type="radio"]').forEach(x => { x.checked = false; });
    document.getElementById("step3").hidden = true;
    document.getElementById("s1").scrollIntoView({ block: "start" });
  });
}

document.getElementById("go").addEventListener("click", async () => {
  const btn = document.getElementById("go");
  const need = document.getElementById("need");
  const has = mode === "fichier" ? (current.file || document.getElementById("url").value.trim()) : document.getElementById(mode === "message" ? "msg" : "link").value.trim();
  if (!has) {
    need.textContent = { fichier: "Déposez d'abord un fichier ou collez le lien du post, puis appuyez sur « Vérifier ».", message: "Collez d'abord le message à vérifier, puis appuyez sur « Vérifier ».", lien: "Collez d'abord le lien à vérifier, puis appuyez sur « Vérifier »." }[mode];
    need.hidden = false; document.getElementById("step3").hidden = true; return;
  }
  need.hidden = true;
  btn.textContent = "Vérification…"; btn.disabled = true;
  try {
    if (mode === "fichier" && current.file && !current.scan) current.scan = await scanFile(current.file);
    render(evaluate(answers()));
    document.getElementById("step3").hidden = false;
    document.getElementById("s3").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
  } finally { btn.textContent = "Vérifier"; btn.disabled = false; }
});

// ---------- Grands caractères ----------
const bigBtn = document.getElementById("bigtext");
function paintBig() { const on = document.documentElement.classList.contains("big"); bigBtn.setAttribute("aria-pressed", String(on)); bigBtn.querySelector("span").textContent = on ? "Taille normale" : "Grands caractères"; }
try { if (localStorage.getItem("adp-big") === "1") document.documentElement.classList.add("big"); } catch (e) {}
bigBtn.addEventListener("click", () => { const on = document.documentElement.classList.toggle("big"); try { localStorage.setItem("adp-big", on ? "1" : "0"); } catch (e) {} paintBig(); });
paintBig();

// ---------- Installer l'application ----------
let deferredPrompt = null;
const installBtn = document.getElementById("install");
window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); deferredPrompt = e; installBtn.hidden = false; });
installBtn.addEventListener("click", async () => { if (!deferredPrompt) return; deferredPrompt.prompt(); await deferredPrompt.userChoice.catch(() => {}); deferredPrompt = null; installBtn.hidden = true; });
