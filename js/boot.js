/* BUSBIB – opstart: controleert onderhoud, browserondersteuning en laadt de app. */
(function () {
  var assetVersion = window.BB_ASSET_VERSION || "";
  var siteConfig = window.BB_SITE_CONFIG || {};
  var compatibilityCopy = {
    nl: {
      badge: "Browser update nodig",
      title: "BUSBIB is niet beschikbaar op dit toestel",
      body: "Je browser of Android-versie is te oud voor deze website. Update je browser of toestel en probeer opnieuw."
    },
    fr: {
      badge: "Mise à jour du navigateur requise",
      title: "BUSBIB n'est pas disponible sur cet appareil",
      body: "Votre navigateur ou votre version d'Android est trop ancien pour ce site. Mettez votre navigateur ou votre appareil à jour puis réessayez."
    },
    en: {
      badge: "Browser update required",
      title: "BUSBIB is not available on this device",
      body: "Your browser or Android version is too old for this website. Update your browser or device and try again."
    },
    de: {
      badge: "Browser-Update erforderlich",
      title: "BUSBIB ist auf diesem Gerät nicht verfügbar",
      body: "Ihr Browser oder Ihre Android-Version ist für diese Website zu alt. Aktualisieren Sie Ihren Browser oder Ihr Gerät und versuchen Sie es erneut."
    },
    pl: {
      badge: "Wymagana aktualizacja przeglądarki",
      title: "BUSBIB nie jest dostępny na tym urządzeniu",
      body: "Twoja przeglądarka lub wersja Androida jest zbyt stara dla tej strony. Zaktualizuj przeglądarkę lub urządzenie i spróbuj ponownie."
    },
    es: {
      badge: "Se requiere actualizar el navegador",
      title: "BUSBIB no está disponible en este dispositivo",
      body: "Tu navegador o versión de Android es demasiado antiguo para este sitio web. Actualiza tu navegador o dispositivo e inténtalo de nuevo."
    },
    ru: {
      badge: "Требуется обновление браузера",
      title: "BUSBIB недоступен на этом устройстве",
      body: "Ваш браузер или версия Android слишком устарели для этого сайта. Обновите браузер или устройство и попробуйте снова."
    }
  };

  function normalizeLanguage(language) {
    var normalized = String(language || "").toLowerCase().replace(/_/g, "-");
    var base = normalized.split("-")[0];
    return compatibilityCopy[base] ? base : "nl";
  }

  function getPreferredLanguage() {
    var candidates = [];
    if (window.navigator && window.navigator.languages && window.navigator.languages.length) {
      candidates = candidates.concat(window.navigator.languages);
    }
    candidates.push(window.navigator.language, window.navigator.userLanguage, window.navigator.browserLanguage);
    for (var i = 0; i < candidates.length; i += 1) {
      var language = normalizeLanguage(candidates[i]);
      if (compatibilityCopy[language]) {
        return language;
      }
    }
    return "nl";
  }

  function escapeHtml(value) {
    return String(value || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function supportsModernBrowser() {
    var ua = window.navigator && window.navigator.userAgent ? window.navigator.userAgent : "";
    var androidMatch = ua.match(/Android\s+(\d+(?:\.\d+)?)/i);
    var androidVersion = androidMatch ? parseFloat(androidMatch[1]) : NaN;
    if (!isNaN(androidVersion) && androidVersion < 7) {
      return false;
    }
    var elementPrototype = window.Element && window.Element.prototype;
    return !!(
      window.Promise &&
      window.fetch &&
      window.Map &&
      window.URL &&
      window.URLSearchParams &&
      window.matchMedia &&
      window.requestAnimationFrame &&
      window.CSS &&
      typeof window.CSS.supports === "function" &&
      elementPrototype &&
      typeof elementPrototype.closest === "function" &&
      "classList" in elementPrototype &&
      Array.prototype.includes
    );
  }

  function renderSiteDisabled() {
    document.body.classList.add("site-disabled");
    document.body.innerHTML = [
      '<div class="site-disabled-shell">',
      '  <div class="site-disabled-card" role="alert" aria-live="assertive">',
      '    <h1>' + escapeHtml(siteConfig.disabledTitle || "BUSBIB is tijdelijk niet beschikbaar") + '</h1>',
      '    <p>' + escapeHtml(siteConfig.disabledBody || "De website is momenteel uitgeschakeld. Zet de schakelaar terug op 1 om de site opnieuw te laden.") + '</p>',
      '  </div>',
      '</div>'
    ].join("");
  }

  function renderMaintenanceMode() {
    document.body.classList.add("site-disabled", "site-maintenance");
    document.body.innerHTML = [
      '<div class="site-disabled-shell">',
      '  <div class="site-disabled-card site-maintenance-card" role="alert" aria-live="assertive">',
      '    <span class="site-disabled-badge site-maintenance-badge">' + escapeHtml(siteConfig.maintenanceBadge || "Onderhoudsmodus") + '</span>',
      '    <h1>' + escapeHtml(siteConfig.maintenanceTitle || "BUSBIB is in onderhoud") + '</h1>',
      '    <p>' + escapeHtml(siteConfig.maintenanceBody || "De site is momenteel in onderhoudsmodus en is tijdelijk niet bereikbaar. Probeer het later opnieuw.") + '</p>',
      '  </div>',
      '</div>'
    ].join("");
  }

  function renderCompatibilityDisabled() {
    var language = getPreferredLanguage();
    var copy = compatibilityCopy[language] || compatibilityCopy.nl;
    document.documentElement.lang = language;
    document.body.classList.add("site-disabled");
    document.body.innerHTML = [
      '<div class="site-disabled-shell">',
      '  <div class="site-disabled-card" role="alert" aria-live="assertive">',
      '    <span class="site-disabled-badge">' + escapeHtml(copy.badge) + '</span>',
      '    <h1>' + escapeHtml(copy.title) + '</h1>',
      '    <p>' + escapeHtml(copy.body) + '</p>',
      '  </div>',
      '</div>'
    ].join("");
  }

  function loadScript(src, onload) {
    var script = document.createElement("script");
    script.src = src;
    script.defer = true;
    if (typeof onload === "function") script.onload = onload;
    document.body.appendChild(script);
  }

  var siteEnabled = window.BB_SITE_ENABLED ?? (siteConfig.siteEnabled ?? 1);
  if (Number(siteConfig.maintenanceModeEnabled ?? 0) === 1) {
    renderMaintenanceMode();
    return;
  }

  if (siteEnabled !== 1) {
    renderSiteDisabled();
    return;
  }

  if (!supportsModernBrowser()) {
    renderCompatibilityDisabled();
    return;
  }

  loadScript("js/translations.js?v=" + encodeURIComponent(assetVersion), function () {
    loadScript("js/app.js?v=" + encodeURIComponent(assetVersion));
  });
})();
