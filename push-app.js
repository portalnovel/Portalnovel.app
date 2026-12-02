/* Portal Novel · ajustes do APLICATIVO Android (só roda dentro do app; no site não faz nada)
   - tela cheia com respiro das barras do sistema
   - notificações push (FCM) mesmo com o app fechado
   - botão "voltar" do Android */
(function () {
  "use strict";
  var C = window.Capacitor;
  if (!C || !C.isNativePlatform || !C.isNativePlatform()) return;
  if (window.__pnApp) return; window.__pnApp = true;

  document.documentElement.classList.add("pn-app");
  var st = document.createElement("style");
  st.textContent =
    ".pn-app body{padding-top:env(safe-area-inset-top,0px);-webkit-tap-highlight-color:transparent;overscroll-behavior-y:none}" +
    ".pn-app .bottom-nav{padding-bottom:env(safe-area-inset-bottom,0px)}" +
    ".pn-app a[href^='http']{-webkit-touch-callout:none}";
  document.head.appendChild(st);

  var P = (C.Plugins || {}), tokenAtual = null;

  function registrarNoBanco() {
    if (!tokenAtual || typeof db === "undefined") return;
    db.auth.getSession().then(function (r) {
      if (r && r.data && r.data.session) db.rpc("registrar_push", { p_token: tokenAtual, p_plataforma: "android" });
    }).catch(function () {});
  }

  // Sem google-services.json o Android fecha o app ao registrar push. O build só cria
  // push-ativo.txt quando o Firebase está configurado; sem ele, o push fica desligado.
  var pushAtivo = null;
  function temPush() {
    if (!pushAtivo) pushAtivo = fetch("/push-ativo.txt").then(function (r) { return r.ok; }).catch(function () { return false; });
    return pushAtivo;
  }

  async function iniciarPush() {
    var PN = P.PushNotifications; if (!PN) return;
    if (!(await temPush())) return;
    try {
      if (PN.createChannel) await PN.createChannel({ id: "portalnovel", name: "Portal Novel", description: "Capítulos, histórias e avisos", importance: 4, visibility: 1 });
      PN.addListener("registration", function (t) { tokenAtual = t.value; registrarNoBanco(); });
      PN.addListener("registrationError", function (e) { console.warn("push:", e); });
      PN.addListener("pushNotificationActionPerformed", function (a) {
        var rota = a && a.notification && a.notification.data && a.notification.data.rota;
        if (rota) location.hash = String(rota).replace(/^#?/, "");
      });
      var perm = await PN.checkPermissions();
      if (perm.receive === "prompt" || perm.receive === "prompt-with-rationale") perm = await PN.requestPermissions();
      if (perm.receive === "granted") await PN.register();
    } catch (e) { console.warn("push:", e); }
  }

  // Botão voltar do Android
  if (P.App && P.App.addListener) {
    P.App.addListener("backButton", function () {
      var h = (location.hash || "#inicio").replace("#", "");
      if (h && h !== "inicio") history.back(); else if (P.App.minimizeApp) P.App.minimizeApp();
    });
  }

  var t = 0, espera = setInterval(function () {
    if (typeof db !== "undefined") {
      clearInterval(espera);
      // Ao sair da conta, desvincula este aparelho (não receber avisos do usuário anterior)
      var original = db.auth.signOut.bind(db.auth);
      db.auth.signOut = async function () {
        try { if (tokenAtual) await db.rpc("remover_push", { p_token: tokenAtual }); } catch (e) {}
        return original.apply(null, arguments);
      };
      db.auth.onAuthStateChange(function (ev, sessao) { if (sessao) { if (tokenAtual) registrarNoBanco(); else iniciarPush(); } });
      db.auth.getSession().then(function (r) { if (r && r.data && r.data.session) iniciarPush(); });
    } else if (++t > 100) clearInterval(espera);
  }, 300);
})();
