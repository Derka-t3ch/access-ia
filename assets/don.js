// Calcul du coût réel d'un don après réduction d'impôt de 66 %
const inp = document.getElementById("don-montant"), out = document.getElementById("don-cout");
const fmt = n => n.toLocaleString("fr-FR", { style: "currency", currency: "EUR" });
function calc() { const v = Math.max(0, parseFloat(inp.value) || 0); out.textContent = fmt(Math.round(v * 34) / 100); }
inp.addEventListener("input", calc);
document.querySelectorAll(".calc-chips button").forEach(b => b.addEventListener("click", () => { inp.value = b.dataset.v; calc(); }));
calc();
