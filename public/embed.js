/*
 * SGA: agendamento online incorporado em outro site.
 * Uso (gerado em Captação > Página de agendamento > Incorporar):
 *   <div id="sga-agendamento"></div>
 *   <script src="https://SGA/embed.js" async data-alvo="#sga-agendamento" data-formato="quadro" data-cor="#2563EB" [data-empresa="slug-da-empresa"] ...></script>
 * Formatos: quadro (dentro da página), flutuante (botão fixo no canto) e botao (qualquer elemento com data-sga-agendar).
 * Só passa adiante dados que não são pessoais (altura do conteúdo e aviso de agendamento concluído).
 */
(function () {
  "use strict";
  var script = document.currentScript;
  if (!script || !script.src) return;
  var origin = new URL(script.src, location.href).origin;
  var d = script.dataset || {};
  var HEX = /^#[0-9a-fA-F]{6}$/;
  var COLOR = HEX.test(d.cor || "") ? d.cor : "#2563EB";
  var CORNERS = { retos: "4px", suaves: "10px", arredondados: "999px" };
  var radius = CORNERS[d.cantos] || CORNERS.suaves;
  var START = /^(todos|servico:\d{1,9}|agenda:[a-z0-9-]{2,80})$/;
  var SLUG = /^[a-z0-9](?:[a-z0-9-]{0,78}[a-z0-9])?$/;
  var empresa = SLUG.test((d.empresa || "").toLowerCase()) ? d.empresa.toLowerCase() : "";
  var frames = [];

  function embedUrl() {
    var q = new URLSearchParams();
    q.set("cor", COLOR.slice(1));
    q.set("cantos", CORNERS[d.cantos] ? d.cantos : "suaves");
    q.set("fonte", d.fonte === "padrao" ? "padrao" : "site");
    q.set("cabecalho", d.cabecalho === "nao" ? "nao" : "sim");
    q.set("consulta", d.consulta === "nao" ? "nao" : "sim");
    if (empresa) q.set("empresa", empresa);
    q.set("inicio", START.test(d.inicio || "") ? d.inicio : "todos");
    if (d.fonte !== "padrao") {
      try {
        var ff = String(getComputedStyle(document.body).fontFamily || "").slice(0, 120);
        if (/^[\w\s,'"-]{1,120}$/.test(ff)) q.set("ff", ff);
      } catch (e) { /* sem fonte: usa a padrão */ }
    }
    return origin + "/#/agendar/embed?" + q.toString();
  }

  function makeFrame(width) {
    var f = document.createElement("iframe");
    f.src = embedUrl();
    f.title = "Agendamento online";
    f.setAttribute("loading", "lazy");
    f.style.cssText = "width:" + width + ";max-width:100%;height:760px;border:0;display:block";
    frames.push(f);
    return f;
  }

  window.addEventListener("message", function (e) {
    if (e.origin !== origin) return;
    var m = e.data;
    if (!m || typeof m.type !== "string") return;
    if (m.type === "sga:altura" && typeof m.height === "number" && isFinite(m.height)) {
      for (var i = 0; i < frames.length; i++) {
        if (frames[i].contentWindow === e.source) frames[i].style.height = Math.min(Math.max(Math.ceil(m.height), 320), 5000) + "px";
      }
    } else if (m.type === "sga:agendamento-concluido" && d.evento !== "nao") {
      window.dispatchEvent(new CustomEvent("sga:agendamento-concluido", { detail: { servico: String(m.servico || ""), agenda: String(m.agenda || ""), data: String(m.data || "") } }));
    }
  });

  function openModal() {
    if (document.getElementById("sga-agendamento-janela")) return;
    var previous = document.activeElement;
    var overlay = document.createElement("div");
    overlay.id = "sga-agendamento-janela";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-label", "Agendamento online");
    overlay.style.cssText = "position:fixed;inset:0;z-index:2147483000;background:rgba(15,23,42,.55);display:flex;align-items:center;justify-content:center;padding:12px";
    var box = document.createElement("div");
    box.style.cssText = "position:relative;width:min(440px,100%);max-height:100%;overflow:auto;background:#fff;border-radius:" + (radius === "999px" ? "18px" : radius) + ";box-shadow:0 24px 60px rgba(15,23,42,.35)";
    var close = document.createElement("button");
    close.type = "button";
    close.setAttribute("aria-label", "Fechar agendamento");
    close.textContent = "×";
    close.style.cssText = "position:absolute;top:8px;right:8px;z-index:1;width:32px;height:32px;border-radius:50%;border:0;background:#F3F4F6;color:#374151;font-size:18px;line-height:1;cursor:pointer";
    function done() {
      document.removeEventListener("keydown", onKey);
      overlay.remove();
      if (previous && previous.focus) previous.focus();
    }
    function onKey(ev) { if (ev.key === "Escape") done(); }
    close.addEventListener("click", done);
    overlay.addEventListener("click", function (ev) { if (ev.target === overlay) done(); });
    document.addEventListener("keydown", onKey);
    box.appendChild(close);
    box.appendChild(makeFrame("100%"));
    overlay.appendChild(box);
    document.body.appendChild(overlay);
    close.focus();
  }

  function init() {
    var format = d.formato;
    if (format === "flutuante") {
      var b = document.createElement("button");
      b.type = "button";
      b.textContent = d.textoBotao || "Agendar atendimento";
      b.style.cssText = "position:fixed;bottom:24px;" + (d.posicao === "esquerda" ? "left" : "right") + ":24px;z-index:2147482000;height:52px;padding:0 22px;border:0;border-radius:999px;background:" + COLOR + ";color:#fff;font:inherit;font-size:15px;font-weight:700;cursor:pointer;box-shadow:0 10px 24px rgba(15,23,42,.3)";
      b.addEventListener("click", openModal);
      document.body.appendChild(b);
    } else if (format === "botao") {
      document.addEventListener("click", function (ev) {
        var t = ev.target && ev.target.closest ? ev.target.closest("[data-sga-agendar]") : null;
        if (t) { ev.preventDefault(); openModal(); }
      });
    } else {
      var target = null;
      try { target = d.alvo ? document.querySelector(d.alvo) : null; } catch (e) { target = null; }
      if (!target) { if (window.console) console.warn("SGA: elemento de destino do agendamento não encontrado."); return; }
      var w = d.largura && d.largura !== "auto" && /^\d{3,4}$/.test(d.largura) ? d.largura + "px" : "100%";
      target.appendChild(makeFrame(w));
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
