/* Portal Novel · login Google DENTRO do aplicativo Android.
   No site nada muda. No app: abre o Google no navegador do celular e, ao terminar,
   o Android devolve o usuário para o app pelo endereço br.com.portalnovel.app://login */
(function () {
  "use strict";
  var C = window.Capacitor;
  if (!C || !C.isNativePlatform || !C.isNativePlatform()) return;
  if (window.__pnLoginApp) return; window.__pnLoginApp = true;

  // CORREÇÃO: no Capacitor 8, sem bundler, Capacitor.Plugins.App/Browser costumam vir vazios.
  // registerPlugin("App") liga direto no plugin nativo e faz o ouvinte da volta funcionar.
  var P = {};
  try {
    if (C.registerPlugin) {
      P.App = C.registerPlugin("App");
      P.Browser = C.registerPlugin("Browser");
    }
  } catch (e0) {}
  var L = C.Plugins || {};
  if (!P.App) P.App = L.App;
  if (!P.Browser) P.Browser = L.Browser;

  var VOLTA = "br.com.portalnovel.app://login";

  // ---- DIAGNÓSTICO: faixa no topo da tela mostrando cada passo do login ----
  var VERSAO_LOGIN = "login-app v3 (diagnostico)";
  function faixa(t, ms) {
    try {
      var d = document.getElementById("pnDiag");
      if (!d) {
        d = document.createElement("div"); d.id = "pnDiag";
        d.style.cssText = "position:fixed;left:8px;right:8px;top:calc(env(safe-area-inset-top,0px) + 8px);z-index:2147483647;background:#111;color:#fff;border:2px solid #ff5e62;border-radius:10px;padding:10px 12px;font:14px/1.35 sans-serif;word-break:break-word";
        (document.body || document.documentElement).appendChild(d);
      }
      d.textContent = t; d.style.display = "block";
      clearTimeout(d._t); if (ms) d._t = setTimeout(function () { d.style.display = "none"; }, ms);
    } catch (e) {}
  }
  window.addEventListener("DOMContentLoaded", function () { faixa(VERSAO_LOGIN + " ativo", 6000); });
  if (document.readyState !== "loading") faixa(VERSAO_LOGIN + " ativo", 6000);


  function aviso(t) {
    faixa("AVISO: " + t, 20000);
    var a = document.getElementById("avisoLogin");
    if (a) { a.textContent = t; a.style.display = "block"; } else { alert(t); }
  }
  function cliente() {
    if (typeof db !== "undefined" && db && db.auth) return db;
    return window.__portalLoginClient || null;
  }

  // Troca o botão Google por uma versão que abre o navegador do sistema
  var entrar = async function (provedor) {
    try {
      var sb = cliente();
      if (!sb) { aviso("Conexão com o Supabase não disponível."); return; }
      var res = await sb.auth.signInWithOAuth({
        provider: provedor,
        options: { redirectTo: VOLTA, skipBrowserRedirect: true }
      });
      if (res.error) { aviso("Erro ao conectar com " + provedor + ": " + res.error.message); return; }
      faixa("Abrindo o Google no navegador...", 5000);
      if (P.Browser && P.Browser.open) await P.Browser.open({ url: res.data.url });
      else window.open(res.data.url, "_system");
    } catch (e) { aviso("Não foi possível iniciar o login com " + provedor + "."); }
  };

  // Trava a função: o legacy-1020-final.js carrega depois (no evento "load") e declara a
  // própria entrarComProvedorSocial, que troca esta versão e manda o login de volta para o
  // SITE (portalnovel.com.br). Por isso a nossa versão é reposta várias vezes nos primeiros
  // segundos, e fica valendo depois que o legacy terminar de carregar.
  function travar() {
    if (window.entrarComProvedorSocial === entrar) return;
    try { window.entrarComProvedorSocial = entrar; } catch (e) {}
    if (window.entrarComProvedorSocial !== entrar) {
      try {
        Object.defineProperty(window, "entrarComProvedorSocial", {
          configurable: true, get: function () { return entrar; }, set: function () {}
        });
      } catch (e2) {}
    }
  }
  travar();
  var voltas = 0;
  var relogio = setInterval(function () {
    travar();
    if (++voltas > 120) clearInterval(relogio);   // vigia por cerca de 30 segundos
  }, 250);
  window.addEventListener("load", function () {
    setTimeout(travar, 0); setTimeout(travar, 500); setTimeout(travar, 1500);
  });

  // Quando o Google termina, o Android abre o app com o endereço de volta
  var tratando = false;
  async function tratarVolta(url) {
    faixa("Retorno recebido: " + String(url).slice(0, 60) + "...", 0);
    if (!url || url.indexOf(VOLTA) !== 0) { faixa("Retorno ignorado (endereco diferente do esperado)", 15000); return; }
    if (tratando) return; tratando = true;
    try { if (P.Browser && P.Browser.close) await P.Browser.close(); } catch (e) {}
    // espera o cliente do Supabase existir (o legacy carrega depois do evento "load")
    var sb = cliente();
    for (var i = 0; !sb && i < 40; i++) {
      await new Promise(function (ok) { setTimeout(ok, 250); });
      sb = cliente();
    }
    if (!sb) { tratando = false; aviso("Conexão com o Supabase não disponível."); return; }
    try {
      var u = new URL(url.replace("#", "?"));
      var erro = u.searchParams.get("error_description");
      if (erro) { tratando = false; aviso("Login cancelado: " + erro); return; }
      var code = u.searchParams.get("code");
      var at = u.searchParams.get("access_token"), rt = u.searchParams.get("refresh_token");
      var r;
      faixa("Finalizando login (" + (code ? "codigo" : (at && rt ? "tokens" : "SEM codigo e SEM tokens")) + ")...", 0);
      if (code) r = await sb.auth.exchangeCodeForSession(code);
      else if (at && rt) r = await sb.auth.setSession({ access_token: at, refresh_token: rt });
      if (r && r.error) { tratando = false; aviso("Erro ao entrar: " + r.error.message); return; }
      faixa("Login concluido. Abrindo o app...", 0);
      setTimeout(function () { location.hash = "inicio"; location.reload(); }, 1200);
    } catch (e) { tratando = false; aviso("Não consegui concluir o login: " + (e && e.message ? e.message : e)); }
  }

  if (P.App && P.App.addListener) {
    P.App.addListener("appUrlOpen", function (ev) { tratarVolta(ev && ev.url); });
    faixa(VERSAO_LOGIN + " ativo · ouvinte de retorno registrado", 6000);
    if (P.App.getLaunchUrl) P.App.getLaunchUrl().then(function (r) { if (r && r.url) tratarVolta(r.url); });
  } else {
    aviso("Plugin de retorno do login não disponível no app.");
  }
})();
