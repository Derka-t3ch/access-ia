// ---- Quiz « Testez vos réflexes » ----
const QUIZ = [
  { type: "Message vocal", text: "« Mamie, c'est moi, j'ai eu un accident. J'ai besoin de 800 € tout de suite, n'en parle à personne. »", answer: "mefiance", why: "Les voix se clonent aujourd'hui avec quelques secondes d'enregistrement. Urgence, secret et argent : les trois signaux d'alerte. Raccrochez et rappelez la personne sur son numéro habituel." },
  { type: "Vidéo sur les réseaux", text: "Une célébrité très connue recommande un placement « garanti » qui rapporte 30 % par mois.", answer: "mefiance", why: "C'est l'une des arnaques par deepfake les plus répandues. Aucun placement sérieux n'est garanti, et les célébrités ne font pas ce genre de publicité." },
  { type: "Site officiel", text: "Votre mairie publie sur son site officiel les nouveaux horaires de la déchetterie.", answer: "fiable", why: "Source officielle identifiée, aucune urgence, aucune demande d'argent : rien d'inquiétant. Les bons réflexes servent aussi à reconnaître ce qui est fiable." }
];
const qWrap2 = document.getElementById("quiz"), qScore = document.getElementById("qscore");
const qState = {};
function drawQuiz() {
  qWrap2.innerHTML = QUIZ.map((q, i) => {
    const st = qState[i];
    const fb = st ? `<div class="qfb ${st === q.answer ? "ok" : "ko"}"><b>${st === q.answer ? "Bon réflexe !" : "À bien y regarder…"}</b>${q.why}</div>` : `<div class="qbtns"><button type="button" data-i="${i}" data-a="mefiance">Je me méfie</button><button type="button" data-i="${i}" data-a="fiable">Ça me semble fiable</button></div>`;
    return `<article class="qcard"><span class="qtype">${q.type}</span><blockquote>${q.text}</blockquote>${fb}</article>`;
  }).join("");
  const done = Object.keys(qState).length;
  const good = QUIZ.filter((q, i) => qState[i] === q.answer).length;
  qScore.textContent = done === QUIZ.length ? `Résultat : ${good} bonne${good > 1 ? "s" : ""} réponse${good > 1 ? "s" : ""} sur ${QUIZ.length}. ${good === QUIZ.length ? "Bravo, vous avez les bons réflexes !" : "Notre outil « Avant de partager » peut vous aider."}` : "";
}
qWrap2.addEventListener("click", e => { const b = e.target.closest("button[data-i]"); if (!b) return; qState[b.dataset.i] = b.dataset.a; drawQuiz(); });
drawQuiz();
