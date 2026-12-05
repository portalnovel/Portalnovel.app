/* Portal Novel · login Google DENTRO do aplicativo Android.
   No site nada muda. No app: abre o Google no navegador do celular e, ao terminar,
   o Android devolve o usuário para o app pelo endereço br.com.portalnovel.app://login */
(function () {
  "use strict";
  var C = window.Capacitor;
  if (!C || !C.isNativePlatform || !C.isNativePlatform()) return;
  if (window.__pnLoginApp) return; window.__pnLoginApp = true;

  var P = C.Plugins || {};
  var VOLTA = "br.com.portalnovel.app://login";

  function aviso(t) {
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
  async function tratarVolta(url) {
    if (!url || url.indexOf(VOLTA) !== 0) return;
    try { if (P.Browser && P.Browser.close) await P.Browser.close(); } catch (e) {}
    var sb = cliente(); if (!sb) return;
    try {
      var u = new URL(url.replace("#", "?"));
      var erro = u.searchParams.get("error_description");
      if (erro) { aviso("Login cancelado: " + erro); return; }
      var code = u.searchParams.get("code");
      var at = u.searchParams.get("access_token"), rt = u.searchParams.get("refresh_token");
      var r;
      if (code) r = await sb.auth.exchangeCodeForSession(code);
      else if (at && rt) r = await sb.auth.setSession({ access_token: at, refresh_token: rt });
      if (r && r.error) { aviso("Erro ao entrar: " + r.error.message); return; }
      location.hash = "inicio"; location.reload();
    } catch (e) { aviso("Não consegui concluir o login. Tente de novo."); }
  }

  if (P.App && P.App.addListener) {
    P.App.addListener("appUrlOpen", function (ev) { tratarVolta(ev && ev.url); });
    if (P.App.getLaunchUrl) P.App.getLaunchUrl().then(function (r) { if (r && r.url) tratarVolta(r.url); });
  }
})();
