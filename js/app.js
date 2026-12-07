// Opstartscherm: korte welkomst (~1 s) met geanimeerd logo
const splash = document.getElementById("splash");
const SPLASH_MIN_VISIBLE_MS = 1000;
function hideSplash(ms = 260) {
  const s = splash;
  if (!s || s.dataset.hiding === "1") return;
  const bootAt = Number(window.BB_BOOT_AT) || Date.now();
  const reduceMotion = document.documentElement.getAttribute("data-reduce-motion") === "true"
    || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const minVisible = reduceMotion ? 450 : SPLASH_MIN_VISIBLE_MS;
  const wait = Math.max(0, minVisible - (Date.now() - bootAt));
  s.dataset.hiding = "1";
  window.setTimeout(() => {
    s.classList.add("hidden");
    document.documentElement.classList.add("bb-ready");
    focusHomeSearchOnOpen();
    const cleanup = () => {
      if (s.parentNode) s.parentNode.removeChild(s);
    };
    s.addEventListener("transitionend", cleanup, { once: true });
    setTimeout(cleanup, ms + 160);
  }, wait);
}
setTimeout(() => hideSplash(180), 3200);

// Bij het openen meteen in het zoekveld staan (niet bij een voertuig, andere pagina of open venster)
function focusHomeSearchOnOpen() {
  const input = document.getElementById("voertuignummer");
  if (!input) return;
  const path = window.location.pathname.replace(/\/+$/, "") || "/";
  const params = new URLSearchParams(window.location.search);
  if (path !== "/" || params.has("vehicle") || params.has("bus")) return;
  if (document.querySelector(".pdf-modal:not([hidden])")) return;
  if (document.activeElement && document.activeElement !== document.body && document.activeElement.id !== "favoritesToggleBtn") return;
  try {
    input.focus({ preventScroll: true });
  } catch (error) {
    input.focus();
  }
}

// Startactie via PWA-snelkoppeling (?action=search / ?action=upload)
const BB_LAUNCH_ACTION = (() => {
  try {
    const url = new URL(window.location.href);
    const action = url.searchParams.get("action") || "";
    if (url.searchParams.has("action") || url.searchParams.has("source")) {
      url.searchParams.delete("action");
      url.searchParams.delete("source");
      window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
    }
    return ["search", "upload", "random", "sharedphoto"].includes(action) ? action : "";
  } catch (error) {
    return "";
  }
})();

// Install Prompt (beter gecontroleerde PWA-installatie)
let deferredPrompt = null;
const INSTALL_STATE_KEY = "bb_install_state_v1";
const installBtn = document.getElementById("footerInstallBtn");
const halteSearchToggleBtn = document.getElementById("halteSearchToggleBtn");
const lineSearchToggleBtn = document.getElementById("lineSearchToggleBtn");
const settingsInfoBtn = document.getElementById("settingsInfoBtn");
const appShellEl = document.querySelector(".app-shell");
const favoritesBackdropEl = document.getElementById("favoritesBackdrop");
const favoritesToggleBtn = document.getElementById("favoritesToggleBtn");
const favoritesPanelEl = document.getElementById("favoritesPanel");
const routePageOutletEl = document.getElementById("routePageOutlet");
const favoritesPanelCloseBtn = document.getElementById("favoritesPanelCloseBtn");
const favoritesTopEl = document.querySelector(".favorites-top");
const headerActionsEl = document.querySelector(".header-actions");
const headerSearchRowEl = document.querySelector(".search-row");
const primaryNavigationEl = document.getElementById("primaryNavigation");
const navHomeBtn = document.getElementById("navHomeBtn");
const navHalteBtn = document.getElementById("navHalteBtn");
const navLineBtn = document.getElementById("navLineBtn");
const navMoreBtn = document.getElementById("navMoreBtn");
window.addEventListener('beforeinstallprompt', (e) => {
  // The site has its own install action and calls prompt() after a user click.
  e.preventDefault();
  deferredPrompt = e;
  syncInstallButtonVisibility();
});
installBtn?.addEventListener("click", async () => {
  if (deferredPrompt) {
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === "accepted") {
      rememberInstalledOnThisDevice();
    }
    deferredPrompt = null;
  } else if (isIosInstallable()) {
    showInstallGuideModal();
  }
  syncInstallButtonVisibility();
});
window.addEventListener('appinstalled', () => {
  rememberInstalledOnThisDevice();
  hideInstallGuideModal();
  deferredPrompt = null;
  syncPlatformBodyClasses();
  syncInstallButtonVisibility();
});

function syncHeaderActionPlacement() {
  if (!favoritesTopEl || !headerActionsEl || !headerSearchRowEl || !window.matchMedia) return;
  const shouldInlineMenu = true;
  const targetParent = shouldInlineMenu ? headerSearchRowEl : headerActionsEl;
  if (favoritesTopEl.parentElement !== targetParent) {
    targetParent.appendChild(favoritesTopEl);
  }
  document.body.classList.toggle("menu-inline-search", shouldInlineMenu);
}

function syncTrackingStatusBanner() {
  if (!trackingStatusBannerEl || !trackingStatusBannerTextEl) return;
  const config = window.BB_SITE_CONFIG || {};
  const isEnabled = Number(config.trackingStatusBannerEnabled ?? config.bannerEnabled ?? TRACKING_STATUS_BANNER_ENABLED) === 1;
  trackingStatusBannerEl.hidden = !isEnabled;
  trackingStatusBannerEl.setAttribute("aria-hidden", String(!isEnabled));
  {
    // De beheertekst in config.js is Nederlands; in andere talen tonen we de vertaling.
    const configText = config.trackingStatusBannerText || config.bannerText;
    trackingStatusBannerTextEl.textContent = (isDutchInterface() && configText) || getLabel("trackingStatusBanner", "Live-informatie is tijdelijk niet beschikbaar.");
  }
}

function isTrackingTemporarilyUnavailable() {
  const config = window.BB_SITE_CONFIG || {};
  return Number(config.trackingUnavailableEnabled ?? config.bannerEnabled ?? TRACKING_STATUS_BANNER_ENABLED) === 1;
}

function isDutchInterface() {
  return (window.settings?.language || document.documentElement.lang || "nl").startsWith("nl");
}

function syncPhotoDelayBanner() {
  if (!photoDelayBannerEl || !photoDelayBannerTextEl) return;
  const config = window.BB_SITE_CONFIG || {};
  const isEnabled = Number(config.photoDelayEnabled ?? 0) === 1;
  photoDelayBannerEl.hidden = !isEnabled;
  photoDelayBannerEl.setAttribute("aria-hidden", String(!isEnabled));
  {
    photoDelayBannerTextEl.textContent = (isDutchInterface() && config.photoDelayText) || getLabel("photoDelayBanner", "Foto's worden later online gezet dan normaal.");
  }
}

// Constants
const BASE_URL = `${window.location.origin}/dataset`;
const API_URL = "https://busbib.be/api";
const PYTHON_MAIN_DOWNLOAD_URL = "https://busbib.be/downloads/BUSBIB.py";
const REPORT_FORM_URL = "https://forms.gle/DKKPFHfSAgA2jo6B7";
const REVIEW_FORM_URL = "https://docs.google.com/forms/d/e/1FAIpQLSeuWQPblp0uBjQ2W2EKwd3LH_qVITWjQcS2EQhHQcbubS7KRw/viewform";
const SOURCES_PAGE_URL = "https://sites.google.com/view/delijn-busspotter/sources";
const DE_LIJN_VEHICLE_TRACKING_URL = "https://vehicletracking.delijn.be/";
const BUSINFO_URL = "https://businfo.be/";
const LEAFLET_CSS_URL = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
const LEAFLET_JS_URL = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";
const PUBLIC_TRANSPORT_TILE_URL = "https://tile.memomaps.de/tilegen/{z}/{x}/{y}.png";
const PUBLIC_TRANSPORT_TILE_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/">OpenStreetMap</a> contributors &amp; <a href="https://www.xn--pnvkarte-m4a.de/">OPNVKarte</a>';
const FALLBACK_TILE_URL = "https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png";
const FALLBACK_TILE_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/">OpenStreetMap</a> contributors &amp; <a href="https://carto.com/">CARTO</a>';
const BUSBIB_PUBLIC_BUS_URL = "https://busbib.be/";
// Het ene, vaste adres van een voertuig: https://busbib.be/voertuig/689030
function getVehiclePublicUrl(vehicleId) {
  return `${BUSBIB_PUBLIC_BUS_URL}voertuig/${encodeURIComponent(String(vehicleId || "").trim())}`;
}
const NETWORK_CHECK_URL = `${window.location.origin}/manifest.json?network-check=1`;
const NETWORK_CHECK_TIMEOUT_MS = 5000;
const NETWORK_CHECK_CACHE_MS = 60000;
const PRIMARY_VEHICLE_QUERY_MAX_LENGTH = 10;
const WEATHER_CACHE_MS = 5 * 60 * 1000;
const FAVORITES_KEY = "bb_favorites_v1";
const FAVORITE_LINES_KEY = "bb_favorite_lines_v1";
const FAVORITE_STOPS_KEY = "bb_favorite_stops_v1";
const SETTINGS_KEY = "bb_settings_v1";
const REALTIME_PERSISTED_CACHE_KEY = "bb_realtime_feed_cache_v1";
const REALTIME_PERSISTED_MAX_AGE_MS = 3 * 60 * 1000;
const HOME_GTFS_MAP_REFRESH_MS = 30000;
const ALLOWED_HOME_MAP_REFRESH_INTERVALS_SEC = [30, 60, 120];
const HOME_GTFS_MAP_SNAPSHOT_BATCH_SIZE = 48;
const HOME_GTFS_MAP_CENTER = [51.037861, 4.240528];
const HOME_GTFS_MAP_ZOOM = 9;
const HOME_GTFS_MAP_INACTIVITY_LIMIT_MS = 8 * 60 * 1000;
const TRACKING_STATUS_BANNER_ENABLED = Number(window.BB_SITE_CONFIG?.trackingStatusBannerEnabled ?? window.BB_SITE_CONFIG?.bannerEnabled ?? 0);
let updateIntervalMs = 10000;

const voertuigInput = document.getElementById("voertuignummer");
const suggestieLijst = document.getElementById("suggestielijst");
const realtimeEl = document.getElementById("realtime");
const weatherBlockEl = document.getElementById("weatherBlock");
const vasteDataEl = document.getElementById("vasteData");
const resultsWrapEl = document.querySelector(".results-wrap");
const resultsGridEl = document.getElementById("resultsGrid");
const closeBtnEl = document.getElementById("closeBtn");
const mobileVehicleCloseBtnEl = document.getElementById("mobileVehicleCloseBtn");
const mapEl = document.getElementById("map");
const searchBtn = document.getElementById("searchBtn");
const favoritesListEl = document.getElementById("favoritesList");
const homeFavoritesPanelEl = document.getElementById("homeFavoritesPanel");
const homeFavoriteVehiclesEl = document.getElementById("homeFavoriteVehicles");
const homeFavoriteLinesEl = document.getElementById("homeFavoriteLines");
const homeFavoriteStopsEl = document.getElementById("homeFavoriteStops");
const homePhotoWidgetEl = document.getElementById("homePhotoWidget");
const homePhotoWidgetListEl = document.getElementById("homePhotoWidgetList");
const showFavoriteWidgetToggle = document.getElementById("showFavoriteWidgetToggle");
const showPhotoWidgetToggle = document.getElementById("showPhotoWidgetToggle");
const favoriteAlertsPanelEl = document.getElementById("favoriteAlertsPanel");
const metaDescriptionEl = document.querySelector('meta[name="description"]');
const intervalSelect = document.getElementById("intervalSelect");
const themeSelect = document.getElementById("themeSelect");
const colorThemeSelect = document.getElementById("colorThemeSelect");
const languageSelect = document.getElementById("languageSelect");
const showHomeRealtimeMapToggle = document.getElementById("showHomeRealtimeMapToggle");
const showHomeRealtimeMapLabelEl = document.getElementById("showHomeRealtimeMapLabel");
const homeMapIntervalSelect = document.getElementById("homeMapIntervalSelect");
const homeMapInterval30OptEl = document.getElementById("homeMapInterval30Opt");
const textScaleSelect = document.getElementById("textScaleSelect");
const highContrastToggle = document.getElementById("highContrastToggle");
const reduceMotionToggle = document.getElementById("reduceMotionToggle");
const intervalOpt10El = document.getElementById("intervalOpt10");
const intervalOpt15El = document.getElementById("intervalOpt15");
const intervalOpt30El = document.getElementById("intervalOpt30");
const themeAutoOptEl = document.getElementById("themeAutoOpt");
const themeLightOptEl = document.getElementById("themeLightOpt");
const themeDarkOptEl = document.getElementById("themeDarkOpt");
const colorThemeLabelEl = document.getElementById("colorThemeLabel");
const colorClassicOptEl = document.getElementById("colorClassicOpt");
const colorYellowOptEl = document.getElementById("colorYellowOpt");
const colorGreenOptEl = document.getElementById("colorGreenOpt");
const colorBlueOptEl = document.getElementById("colorBlueOpt");
const colorOrangeOptEl = document.getElementById("colorOrangeOpt");
const colorRedOptEl = document.getElementById("colorRedOpt");
const colorGta6OptEl = document.getElementById("colorGta6Opt");
const colorPurpleOptEl = document.getElementById("colorPurpleOpt");
const themeColorMetaEls = Array.from(document.querySelectorAll('meta[name="theme-color"]'));
const colorSchemeMetaEl = document.querySelector('meta[name="color-scheme"]');
const prefersDarkScheme = window.matchMedia("(prefers-color-scheme: dark)");
const platformUserAgent = window.navigator.userAgent || "";
const appleTouchDesktopPlatform =
  /Mac/i.test(window.navigator.platform || "") &&
  (window.navigator.maxTouchPoints || 0) > 1;
const isIosPlatform = /iPhone|iPad|iPod/i.test(platformUserAgent) || appleTouchDesktopPlatform;
const isAndroidPlatform = /Android/i.test(platformUserAgent);
const isAndroidWebView = isAndroidPlatform && /\bwv\b|Version\/[\d.]+/i.test(platformUserAgent);
const isAndroidTvPlatform = isAndroidPlatform && /(TV|AFT|BRAVIA|GoogleTV|SmartTV|HbbTV)/i.test(platformUserAgent);
const androidVersionMatch = platformUserAgent.match(/Android\s+(\d+(?:\.\d+)?)/i);
const androidVersion = androidVersionMatch ? Number(androidVersionMatch[1]) : NaN;
const isAndroid6OrLower = isAndroidPlatform && Number.isFinite(androidVersion) && androidVersion <= 6;
const touchPointerMediaQuery = window.matchMedia ? window.matchMedia("(hover: none), (pointer: coarse)") : null;
touchPointerMediaQuery?.addEventListener?.("change", syncPlatformBodyClasses);

function isStandaloneDisplayMode() {
  if (window.matchMedia?.("(display-mode: standalone)")?.matches) return true;
  if (window.matchMedia?.("(display-mode: fullscreen)")?.matches) return true;
  if (window.matchMedia?.("(display-mode: minimal-ui)")?.matches) return true;
  return Boolean(window.navigator.standalone);
}

function isTouchPlatform() {
  return Boolean(touchPointerMediaQuery?.matches || window.navigator.maxTouchPoints > 0);
}

function getViewportWidth() {
  // Use the layout viewport for device/layout classes. visualViewport changes
  // during pinch zoom on iOS and must not make an iPad flip to phone styling.
  return window.innerWidth || document.documentElement.clientWidth || window.screen?.width || 0;
}

function getViewportHeight() {
  return window.innerHeight || document.documentElement.clientHeight || window.screen?.height || 0;
}

function isTabletLikeViewport() {
  const shortSide = Math.min(getViewportWidth(), getViewportHeight());
  const longSide = Math.max(getViewportWidth(), getViewportHeight());
  return shortSide >= 720 || (shortSide >= 600 && longSide >= 960);
}

function shouldLockPhoneAppZoom() {
  return isStandaloneDisplayMode() && (isIosPlatform || isAndroidPlatform) &&
    !isAndroidTvPlatform && !isTabletLikeViewport();
}

function syncPhoneAppViewport() {
  const viewport = document.querySelector('meta[name="viewport"]');
  if (!viewport) return;
  const base = "width=device-width, initial-scale=1.0, viewport-fit=cover";
  viewport.setAttribute("content", shouldLockPhoneAppZoom()
    ? `${base}, maximum-scale=1.0, user-scalable=no`
    : base);
}

// Knijpzoom wordt enkel geblokkeerd in de geïnstalleerde gsm-app. Gewoon
// scrollen met één vinger wordt nooit tegengehouden.
function preventPhoneAppPageZoom(event) {
  if (!shouldLockPhoneAppZoom() || !(event.target instanceof Element)) return;
  if (event.target.closest(".leaflet-container")) return;
  if (event.type === "touchmove" && event.touches.length < 2) return;
  if (event.cancelable) event.preventDefault();
}

function initPhoneAppZoomSupport() {
  syncPhoneAppViewport();
  document.addEventListener("gesturestart", preventPhoneAppPageZoom, { passive: false });
  document.addEventListener("gesturechange", preventPhoneAppPageZoom, { passive: false });
  // Een niet-passieve touchmove-luisteraar vertraagt scrollen. Daarom enkel in de
  // geïnstalleerde gsm-app, waar knijpzoom anders de lay-out verschuift.
  if (shouldLockPhoneAppZoom()) document.addEventListener("touchmove", preventPhoneAppPageZoom, { passive: false });
  window.addEventListener("resize", syncPhoneAppViewport, { passive: true });
  window.addEventListener("orientationchange", syncPhoneAppViewport, { passive: true });
}

function supportsEnhancedDialogs() {
  try {
    if (!window.CSS || typeof window.CSS.supports !== "function") return false;
    if (!window.CSS.supports("position", "fixed")) return false;
    if (isAndroid6OrLower || isAndroidTvPlatform) return false;
    return true;
  } catch (_) {
    return false;
  }
}

function syncPlatformBodyClasses() {
  if (!document.body) return;
  const isStandalone = isStandaloneDisplayMode();
  const isTablet = isTabletLikeViewport();
  const isLandscape = getViewportWidth() > getViewportHeight();
  document.body.classList.toggle("platform-touch", isTouchPlatform());
  document.body.classList.toggle("platform-ios", isIosPlatform);
  document.body.classList.toggle("platform-android", isAndroidPlatform);
  document.body.classList.toggle("platform-android-webview", isAndroidWebView);
  document.body.classList.toggle("platform-android-tv", isAndroidTvPlatform);
  document.body.classList.toggle("platform-tablet", isTablet);
  document.body.classList.toggle("platform-phone", !isTablet);
  document.body.classList.toggle("platform-landscape", isLandscape);
  document.body.classList.toggle("platform-portrait", !isLandscape);
  document.body.classList.toggle("platform-standalone", isStandalone);
  document.body.classList.toggle("platform-ios-standalone", isIosPlatform && isStandalone);
  document.body.classList.toggle("platform-android-standalone", isAndroidPlatform && isStandalone);
  document.body.classList.toggle("dialog-fallback", !supportsEnhancedDialogs());
}

function syncInstallButtonVisibility() {
  if (!installBtn) return;
  const shouldShow =
    !hasInstalledOnThisDevice() &&
    !isStandaloneDisplayMode() &&
    !isAndroidWebView &&
    !isAndroidTvPlatform &&
    (
      isIosInstallable() ||
      Boolean(deferredPrompt)
    );
  installBtn.hidden = !shouldShow;
}

function hasInstalledOnThisDevice() {
  if (isStandaloneDisplayMode()) return true;
  try {
    return window.localStorage?.getItem(INSTALL_STATE_KEY) === "1";
  } catch (_) {
    return false;
  }
}

function rememberInstalledOnThisDevice() {
  try {
    window.localStorage?.setItem(INSTALL_STATE_KEY, "1");
  } catch (_) {
    // Ignore storage failures.
  }
}

function updateAndroidViewportMetrics() {
  const visualViewport = window.visualViewport;
  const viewportHeight = visualViewport?.height || window.innerHeight || document.documentElement.clientHeight || 0;
  const viewportOffsetTop = visualViewport?.offsetTop || 0;
  const keyboardOffset = Math.max(0, (window.innerHeight || viewportHeight) - viewportHeight - viewportOffsetTop);
  document.documentElement.style.setProperty("--app-height", `${Math.round(viewportHeight)}px`);
  document.documentElement.style.setProperty("--visual-viewport-height", `${Math.round(viewportHeight)}px`);
  document.documentElement.style.setProperty("--visual-viewport-offset-top", `${Math.round(viewportOffsetTop)}px`);
  document.documentElement.style.setProperty("--keyboard-offset", `${Math.round(keyboardOffset)}px`);
  document.body?.classList.toggle("keyboard-open", isAndroidPlatform && keyboardOffset > 120);
}

function scheduleAndroidFocusedFieldIntoView() {
  if (!isAndroidPlatform) return;
  window.clearTimeout(androidKeyboardFocusHandle);
  androidKeyboardFocusHandle = window.setTimeout(() => {
    const activeElement = document.activeElement;
    if (!(activeElement instanceof HTMLElement)) return;
    if (!activeElement.matches("input, textarea, select")) return;
    const viewportHeight = window.visualViewport?.height || window.innerHeight || document.documentElement.clientHeight || 0;
    if (!viewportHeight) return;
    const rect = activeElement.getBoundingClientRect();
    const topInset = 18;
    const bottomInset = 18;
    const isFullyVisible = rect.top >= topInset && rect.bottom <= viewportHeight - bottomInset;
    if (isFullyVisible) return;
    activeElement.scrollIntoView({
      block: rect.top < topInset ? "start" : "nearest",
      inline: "nearest",
      behavior: "smooth"
    });
  }, 180);
}

function initAndroidViewportSupport() {
  if (androidViewportSyncInitialized) return;
  androidViewportSyncInitialized = true;
  const handleViewportUpdate = () => updateAndroidViewportMetrics();
  updateAndroidViewportMetrics();
  window.addEventListener("resize", handleViewportUpdate, { passive: true });
  window.addEventListener("orientationchange", handleViewportUpdate, { passive: true });
  window.visualViewport?.addEventListener("resize", handleViewportUpdate, { passive: true });
  window.visualViewport?.addEventListener("scroll", handleViewportUpdate, { passive: true });
  document.addEventListener("focusin", scheduleAndroidFocusedFieldIntoView);
  document.addEventListener("focusout", () => window.setTimeout(updateAndroidViewportMetrics, 60));
}

window.matchMedia?.("(display-mode: standalone)")?.addEventListener?.("change", () => {
  syncPlatformBodyClasses();
  syncInstallButtonVisibility();
  syncPhoneAppViewport();
});
window.matchMedia?.("(display-mode: fullscreen)")?.addEventListener?.("change", () => {
  syncPlatformBodyClasses();
  syncInstallButtonVisibility();
  syncPhoneAppViewport();
});
window.matchMedia?.("(display-mode: minimal-ui)")?.addEventListener?.("change", () => {
  syncPlatformBodyClasses();
  syncInstallButtonVisibility();
  syncPhoneAppViewport();
});
window.addEventListener("resize", syncPlatformBodyClasses, { passive: true });
window.addEventListener("orientationchange", syncPlatformBodyClasses, { passive: true });

const lastUpdateEl = document.getElementById("lastUpdate");
const trackingStatusBannerEl = document.getElementById("trackingStatusBanner");
const trackingStatusBannerTextEl = document.getElementById("trackingStatusBannerText");
const photoDelayBannerEl = document.getElementById("photoDelayBanner");
const photoDelayBannerTextEl = document.getElementById("photoDelayBannerText");
const appTitleBtnEl = document.getElementById("appTitleBtn");
const appTitleEl = document.getElementById("appTitle");
const appSubtitleEl = document.getElementById("appSubtitle");
const headerVisualKickerEl = document.getElementById("headerVisualKicker");
const headerVisualTitleEl = document.getElementById("headerVisualTitle");
const headerVisualRouteEl = document.querySelector(".header-visual-card-route");
const headerVisualDestinationEl = document.querySelector(".header-visual-card-destination");
const splashTitleEl = document.getElementById("splashTitle");
const splashCreditEl = document.getElementById("splashCredit");
const menuToggleTextEl = document.getElementById("menuToggleText");
const morePanelSubtitleEl = document.getElementById("morePanelSubtitle");
const moreFunctionsTitleEl = document.getElementById("moreFunctionsTitle");
const closeBtnTextEl = document.getElementById("closeBtnText");
const favoritesTitleEl = document.getElementById("favoritesTitle");
const settingsTitleEl = document.getElementById("settingsTitle");
const settingsSummaryEl = document.getElementById("settingsSummary");
const settingsAppearanceTitleEl = document.getElementById("settingsAppearanceTitle");
const settingsRealtimeTitleEl = document.getElementById("settingsRealtimeTitle");
const settingsAccessTitleEl = document.getElementById("settingsAccessTitle");
const settingsLanguageTitleEl = document.getElementById("settingsLanguageTitle");
const intervalLabelEl = document.getElementById("intervalLabel");
const themeLabelEl = document.getElementById("themeLabel");
const languageLabelEl = document.getElementById("languageLabel");
const textScaleLabelEl = document.getElementById("textScaleLabel");
const highContrastLabelEl = document.getElementById("highContrastLabel");
const reduceMotionLabelEl = document.getElementById("reduceMotionLabel");
const homeMapIntervalLabelEl = document.getElementById("homeMapIntervalLabel");
const homeMapInterval60OptEl = document.getElementById("homeMapInterval60Opt");
const homeMapInterval120OptEl = document.getElementById("homeMapInterval120Opt");
const textScaleNormalOptEl = document.getElementById("textScaleNormalOpt");
const textScaleLargeOptEl = document.getElementById("textScaleLargeOpt");
const textScaleLargestOptEl = document.getElementById("textScaleLargestOpt");
const timeFormatSelect = document.getElementById("timeFormatSelect");
const timeFormatLabelEl = document.getElementById("timeFormatLabel");
const timeFormat24hOptEl = document.getElementById("timeFormat24hOpt");
const timeFormat12hOptEl = document.getElementById("timeFormat12hOpt");
const languageOptNlEl = document.getElementById("languageOptNl");
const languageOptFrEl = document.getElementById("languageOptFr");
const languageOptEnEl = document.getElementById("languageOptEn");
const languageOptDeEl = document.getElementById("languageOptDe");
const languageOptPlEl = document.getElementById("languageOptPl");
const languageOptEsEl = document.getElementById("languageOptEs");
const languageOptRuEl = document.getElementById("languageOptRu");
const staticVehicleCardEl = document.getElementById("staticVehicleCard");
const realtimeVehicleCardEl = document.getElementById("realtimeVehicleCard");
const staticCardTitleEl = document.getElementById("staticCardTitle");
const realtimeCardTitleEl = document.getElementById("realtimeCardTitle");
const photoCardTitleEl = document.getElementById("photoCardTitle");
const vehiclePhotoCardEl = document.getElementById("vehiclePhotoCard");
const vehiclePhotoFrameEl = vehiclePhotoCardEl?.querySelector(".vehicle-photo-frame");
const vehiclePhotoInfoEl = vehiclePhotoCardEl?.querySelector(".vehicle-photo-info");
let vehiclePhotoImgEl = document.getElementById("vehiclePhotoImg");
let vehiclePhotoLoaderEl = document.getElementById("vehiclePhotoLoader");
const vehiclePhotoPrevBtn = document.getElementById("vehiclePhotoPrevBtn");
const vehiclePhotoNextBtn = document.getElementById("vehiclePhotoNextBtn");
const vehiclePhotoFullscreenBtn = document.getElementById("vehiclePhotoFullscreenBtn");
const vehiclePhotoCardActionsBtn = document.getElementById("vehiclePhotoCardActionsBtn");
const vehiclePhotoCardActionsMenuEl = document.getElementById("vehiclePhotoCardActionsMenu");
const vehiclePhotoCounterEl = document.getElementById("vehiclePhotoCounter");
const vehiclePhotoMetaEl = document.getElementById("vehiclePhotoMeta");
const vehiclePhotoCaptionEl = document.getElementById("vehiclePhotoCaption");
const vehiclePhotoEmptyStateEl = document.getElementById("vehiclePhotoEmptyState");
const vehiclePhotoEmptyTitleEl = document.getElementById("vehiclePhotoEmptyTitle");
const vehiclePhotoEmptyTextEl = document.getElementById("vehiclePhotoEmptyText");
const vehiclePhotoUploadBtn = document.getElementById("vehiclePhotoUploadBtn");
const vehiclePhotoAddBtn = document.getElementById("vehiclePhotoAddBtn");
const vehiclePhotoViewerEl = document.getElementById("vehiclePhotoViewer");
const vehiclePhotoViewerImgEl = document.getElementById("vehiclePhotoViewerImg");
const vehiclePhotoViewerCaptionEl = document.getElementById("vehiclePhotoViewerCaption");
const vehiclePhotoViewerCounterEl = document.getElementById("vehiclePhotoViewerCounter");
const vehiclePhotoViewerCloseBtn = document.getElementById("vehiclePhotoViewerCloseBtn");
const vehiclePhotoViewerPrevBtn = document.getElementById("vehiclePhotoViewerPrevBtn");
const vehiclePhotoViewerNextBtn = document.getElementById("vehiclePhotoViewerNextBtn");
const vehiclePhotoViewerActionsBtn = document.getElementById("vehiclePhotoViewerActionsBtn");
const vehiclePhotoViewerActionsMenuEl = document.getElementById("vehiclePhotoViewerActionsMenu");
const footerSocialsEl = document.getElementById("footerSocials");
const footerDonationLinkEl = document.getElementById("footerDonationLink");
const footerReviewBtn = document.getElementById("footerReviewBtn");
const footerTermsBtn = document.getElementById("footerTermsBtn");
const currentYearEl = document.getElementById("currentYear");
const infoModalEl = document.getElementById("infoModal");
const infoModalTitleEl = document.getElementById("infoModalTitle");
const infoModalBodyEl = document.getElementById("infoModalBody");
const infoModalSummaryEl = document.getElementById("infoModalSummary");
const infoModalCloseBtn = document.getElementById("infoModalCloseBtn");
const infoModalOkBtn = document.getElementById("infoModalOkBtn");
const resetSiteDataBtn = document.getElementById("resetSiteDataBtn");
const installGuideModalEl = document.getElementById("installGuideModal");
const installGuideTitleEl = document.getElementById("installGuideTitle");
const installGuideSummaryEl = document.getElementById("installGuideSummary");
const installGuideBodyEl = document.getElementById("installGuideBody");
const installGuideCloseBtn = document.getElementById("installGuideCloseBtn");
const installGuideOkBtn = document.getElementById("installGuideOkBtn");
const firstRunModalEl = document.getElementById("firstRunModal");
const appDialogModalEl = document.getElementById("appDialogModal");
const appDialogCardEl = document.getElementById("appDialogCard");
const appDialogTitleEl = document.getElementById("appDialogTitle");
const appDialogMessageEl = document.getElementById("appDialogMessage");
const appDialogCloseBtn = document.getElementById("appDialogCloseBtn");
const appDialogCancelBtn = document.getElementById("appDialogCancelBtn");
const appDialogConfirmBtn = document.getElementById("appDialogConfirmBtn");
const reviewModalEl = document.getElementById("reviewModal");
const reviewModalTitleEl = document.getElementById("reviewModalTitle");
const reviewModalSummaryEl = document.getElementById("reviewModalSummary");
const reviewModalCloseBtn = document.getElementById("reviewModalCloseBtn");
const reviewModalDoneBtn = document.getElementById("reviewModalDoneBtn");
const reviewFormFrameEl = document.getElementById("reviewFormFrame");
const reportModalEl = document.getElementById("reportModal");
const reportModalTitleEl = document.getElementById("reportModalTitle");
const reportModalSummaryEl = document.getElementById("reportModalSummary");
const reportModalCloseBtn = document.getElementById("reportModalCloseBtn");
const reportModalDoneBtn = document.getElementById("reportModalDoneBtn");
const reportFormFrameEl = document.getElementById("reportFormFrame");
const reportMobileLinkEl = document.getElementById("reportMobileLink");
const photoUploadModalEl = document.getElementById("photoUploadModal");
const photoUploadModalTitleEl = document.getElementById("photoUploadModalTitle");
const photoUploadModalSummaryEl = document.getElementById("photoUploadModalSummary");
const photoUploadModalCloseBtn = document.getElementById("photoUploadModalCloseBtn");
const photoUploadFormEl = document.getElementById("photoUploadForm");
const photoUploadChallengeEl = document.getElementById("photoUploadChallenge");
const photoUploadStatusEl = document.getElementById("photoUploadStatus");
const photoUploadSubmitEl = document.getElementById("photoUploadSubmit");
const photoUploadSuccessEl = document.getElementById("photoUploadSuccess");
const photoUploadSuccessTextEl = document.getElementById("photoUploadSuccessText");
let photoUploadChallengeId = null;
let photoUploadSubmitting = false;
const termsModalEl = document.getElementById("termsModal");
const termsModalTitleEl = document.getElementById("termsModalTitle");
const termsModalSummaryEl = document.getElementById("termsModalSummary");
const termsModalBodyEl = document.getElementById("termsModalBody");
const termsModalCloseBtn = document.getElementById("termsModalCloseBtn");
const termsModalDoneBtn = document.getElementById("termsModalDoneBtn");
const weatherModalEl = document.getElementById("weatherModal");
const weatherModalTitleEl = document.getElementById("weatherModalTitle");
const weatherModalSummaryEl = document.getElementById("weatherModalSummary");
const weatherModalBodyEl = document.getElementById("weatherModalBody");
const weatherModalCloseBtn = document.getElementById("weatherModalCloseBtn");
const weatherModalDoneBtn = document.getElementById("weatherModalDoneBtn");
const feedStatusEl = document.getElementById("feedStatus");
const funnyModalEl = document.getElementById("funnyModal");
const funnyModalTitleEl = document.getElementById("funnyModalTitle");
const funnyModalBodyEl = document.getElementById("funnyModalBody");
const funnyModalCloseBtn = document.getElementById("funnyModalCloseBtn");
const pageLoadingOverlayEl = document.getElementById("pageLoadingOverlay");
const pageLoadingTextEl = document.getElementById("pageLoadingText");
const compareCardEl = document.getElementById("compareCard");
const compareContentEl = document.getElementById("compareContent");
const compareCardTitleEl = document.getElementById("compareCardTitle");
const compareCardSummaryEl = document.getElementById("compareCardSummary");
const compareClearBtn = document.getElementById("compareClearBtn");
const compareModalEl = document.getElementById("compareModal");
const compareModalTitleEl = document.getElementById("compareModalTitle");
const compareModalSummaryEl = document.getElementById("compareModalSummary");
const compareFieldLabelEl = document.getElementById("compareFieldLabel");
const compareModalNoteEl = document.getElementById("compareModalNote");
const compareVehicleInputEl = document.getElementById("compareVehicleInput");
const compareModalCloseBtn = document.getElementById("compareModalCloseBtn");
const compareModalCancelBtn = document.getElementById("compareModalCancelBtn");
const compareModalConfirmBtn = document.getElementById("compareModalConfirmBtn");
const homeGtfsMapPanelEl = document.getElementById("homeGtfsMapPanel");
const homeGtfsMapTitleEl = document.getElementById("homeGtfsMapTitle");
const homeGtfsMapSummaryEl = document.getElementById("homeGtfsMapSummary");
const homeGtfsMapStatusEl = document.getElementById("homeGtfsMapStatus");
const homeGtfsMapEl = document.getElementById("homeGtfsMap");
const homeGtfsMapRefreshBtn = document.getElementById("homeGtfsMapRefreshBtn");
const homeMapModelFilterEl = document.getElementById("homeMapModelFilter");
const homeMapFilterLabelEl = document.getElementById("homeMapFilterLabel");
const favoriteAlertsEl = document.getElementById("favoriteAlerts");
const favoriteAlertsTitleEl = document.getElementById("favoriteAlertsTitle");
const favoriteAlertsContentEl = document.getElementById("favoriteAlertsContent");
const morePanelTitleEl = document.getElementById("morePanelTitle");
const haltModuleTitleEl = document.getElementById("haltModuleTitle");
const haltModuleDescriptionEl = document.getElementById("haltModuleDescription");
const haltSearchHelpEl = document.getElementById("haltSearchHelp");
const halteSearchModalEl = document.getElementById("halteSearchModal");
const halteSearchCloseBtn = document.getElementById("halteSearchCloseBtn");
const haltecodeInputEl = document.getElementById("haltecodeInput");
const haltecodeSearchBtn = document.getElementById("haltecodeSearchBtn");
const haltecodeErrorEl = document.getElementById("haltecodeError");
const halteNearbyBtnEl = document.getElementById("halteNearbyBtn");
const halteNearbyStatusEl = document.getElementById("halteNearbyStatus");
const halteNearbyResultsEl = document.getElementById("halteNearbyResults");
const lineSearchModalEl = document.getElementById("lineSearchModal");
const lineSearchTitleEl = document.getElementById("lineSearchTitle");
const lineSearchSummaryEl = document.getElementById("lineSearchSummary");
const lineSearchInputLabelEl = document.getElementById("lineSearchInputLabel");
const lineSearchCloseBtn = document.getElementById("lineSearchCloseBtn");
const lineSearchFormEl = document.getElementById("lineSearchForm");
const lineSearchInputEl = document.getElementById("lineSearchInput");
const lineSearchSubmitBtn = document.getElementById("lineSearchSubmitBtn");
const lineSearchSuggestionsEl = document.getElementById("lineSearchSuggestions");
const lineSearchStatusEl = document.getElementById("lineSearchStatus");
const lineSearchResultsEl = document.getElementById("lineSearchResults");
const haltSearchResultsListEl = document.getElementById("haltSearchResultsList");

routePageOutletEl?.append(
  ...[halteSearchModalEl, lineSearchModalEl, favoritesBackdropEl].filter(Boolean)
);

let voertuigen = [];
let trips = [];
let routes = [];
let stops = [];
let voertuigenLoadPromise = null;
const stopsById = new Map();
const tripsById = new Map();
const tripsByIdTail = new Map();
const tripsByRouteId = new Map();
const tripsByRouteKey = new Map();
const routesById = new Map();
const routesByKey = new Map();
const vehicleLookupById = new Map();
const vehicleLookupByPlate = new Map();
const vehicleLookupByHansea = new Map();
const vehicleLookupByLegacyId = new Map();
const vehicleLookupByLegacyPlate = new Map();
let vehicleSuggestionIndex = [];
let map, marker, refresh;
let trailLine = null;
let routeTrail = [];
let lastRealtimeMapCenter = null;
let lastRealtimeMapCenteredAt = 0;
let delayMinutes = 0;
let currentVehicleId = "";
let compareVehicleId = "";
let lastRealtimeRenderKey = "";
let lastWeatherRenderKey = "";
let compareEditTarget = "compare";
let homeGtfsMap = null;
let homeGtfsMapMarkers = null;
let homeGtfsMapRefreshHandle = null;
let homeGtfsMapRequestToken = 0;
let homeGtfsMapStarted = false;
let homeGtfsMapTripsDeferred = false;
let homeGtfsMapIsRefreshing = false;
let homeGtfsMapPausedByInactivity = false;
let homeGtfsMapSnapshots = [];
let favoriteAlertsData = null;
let favoriteAlertsState = "loading";
let favoriteAlertsLoading = null;
let favoriteAlertsFetchedAt = 0;
let currentPhotoVehicleId = "";
let currentVehiclePhotoEntries = [];
let currentVehiclePhotoIndex = 0;
let favorites = [];
let favoriteLines = [];
let favoriteStops = [];
let nearbyStopsRequestToken = 0;
let favoritesPanelOpen = false;
let currentPageView = "home";
let favoritesPanelRestoreFocusEl = null;
let feedEndDateValue = "";
let vehiclesSourceUpdatedAt = "";
let vehiclePhotoLookupToken = 0;
let vehiclePhotoRenderToken = 0;
const photoExifMetadataCache = new Map();
const photoReverseGeocodeCache = new Map();
const PHOTO_REVERSE_GEOCODE_URL = "https://nominatim.openstreetmap.org/reverse";
const PHOTO_TRANSIT_POI_URL = "https://overpass-api.de/api/interpreter";
const PHOTO_REVERSE_GEOCODE_TIMEOUT_MS = 5000;
const PHOTO_TRANSIT_POI_TIMEOUT_MS = 5000;
const PHOTO_TRANSIT_POI_RADIUS_METERS = 250;
const PHOTO_REVERSE_GEOCODE_MIN_INTERVAL_MS = 1100;
let photoReverseGeocodeQueue = Promise.resolve();
let photoReverseGeocodeLastRequestAt = 0;
let vehiclePlateFieldKey = "";
let oldVehicleNumbersFieldKey = "";
let oldLicensePlatesFieldKey = "";
let vehicleHideVinFieldKey = "";
const INACTIVITY_LIMIT_MS = 5 * 60 * 1000;
const INACTIVITY_CHECK_MS = 15000;
let lastUserInteractionAt = Date.now();
let realtimePausedByInactivity = false;
let deeplinkHandled = false;
let routeNavigationLocked = false;
let injectedInitialHomeHistoryState = false;
const APP_VERSION = "2026.11.19-24";
const dataLoadTimestamps = {
  realtime: 0
};
let inactivityCheckHandle = null;
let tripsLoadPromise = null;
let routesLoadPromise = null;
let stopsLoadPromise = null;
let lastVerifiedInternetAt = 0;
let lastVerifiedInternetState = true;
let internetVerificationPromise = null;
let realtimeRequestToken = 0;
let latestSearchToken = 0;
let weatherRequestToken = 0;
let realtimeFeedCacheData = null;
let realtimeFeedCacheFetchedAt = 0;
let realtimeFeedCachePromise = null;
let realtimeFeedDerivedCache = null;
let lastWeatherCacheKey = "";
let lastWeatherData = null;
let lastWeatherCoordinates = null;
let lastWeatherFetchedAt = 0;
let activeVehicleSuggestionInput = null;
let favoriteDragState = null;
let favoriteDragSuppressUntil = 0;
const vehiclePhotoEntriesCache = new Map();
let scheduledPhotoLoadHandle = null;
let scheduledPhotoLoadVehicleId = "";
const overlayModalElements = [];
const overlayModalRestoreFocusMap = new WeakMap();
let interactiveOverlayStack = [];
let appDialogResolve = null;
const usesOverlayCompatibilityMode = () =>
  isAndroidWebView ||
  isAndroidTvPlatform;
// Updated from the current contents of media/photos on 2026-11-29.
const PHOTO_LIBRARY_INDEX = {
    "089024": [
        "@busspotter_04/089024.jpeg"
    ],
    "2895": [
        "@busspotter_04/2895.jpeg"
    ],
    "5003": [
        "@busspotter_04/5003.jpeg",
        "@van.de.ven.robin/5003.jpeg"
    ],
    "635062": [
        "@busspotter_04/635062.jpeg"
    ],
    "2159": [
        "@delijn_busspotter/2159.jpeg"
    ],
    "2160": [
        "@delijn_busspotter/2160.jpeg"
    ],
    "220169": [
        "@delijn_busspotter/220169.jpeg",
        "@delijn_spotter_mori/220169.jpeg"
    ],
    "220561": [
        "@delijn_busspotter/220561.jpeg"
    ],
    "2889": [
        "@delijn_busspotter/2889.jpeg"
    ],
    "2894": [
        "@delijn_busspotter/2894.jpeg"
    ],
    "2899": [
        "@delijn_busspotter/2899.jpeg",
        "@van.de.ven.robin/2899.jpeg"
    ],
    "2999": [
        "@delijn_busspotter/2999.jpeg"
    ],
    "300812": [
        "@delijn_busspotter/300812.jpeg"
    ],
    "301880": [
        "@delijn_busspotter/301880.jpeg"
    ],
    "4450": [
        "@delijn_busspotter/4450.jpeg"
    ],
    "4451": [
        "@delijn_busspotter/4451 (2).jpeg",
        "@delijn_busspotter/4451 (3).jpeg",
        "@delijn_busspotter/4451.jpeg"
    ],
    "4453": [
        "@delijn_busspotter/4453.jpeg"
    ],
    "4454": [
        "@delijn_busspotter/4454 (2).jpeg",
        "@delijn_busspotter/4454.jpeg"
    ],
    "4455": [
        "@delijn_busspotter/4455.jpeg"
    ],
    "4456": [
        "@delijn_busspotter/4456.jpeg"
    ],
    "4457": [
        "@delijn_busspotter/4457.jpeg",
        "@van.de.ven.robin/4457.jpeg"
    ],
    "4458": [
        "@delijn_busspotter/4458.jpeg",
        "@van.de.ven.robin/4458.jpeg"
    ],
    "4459": [
        "@delijn_busspotter/4459 (2).jpeg",
        "@delijn_busspotter/4459.jpeg"
    ],
    "4477": [
        "@delijn_busspotter/4477.jpeg",
        "@delijn_spotter/4477 (2).jpeg",
        "@delijn_spotter/4477.jpeg"
    ],
    "4563": [
        "@delijn_busspotter/4563 (2).jpeg",
        "@delijn_busspotter/4563.jpeg"
    ],
    "4591": [
        "@delijn_busspotter/4591.jpeg"
    ],
    "4594": [
        "@delijn_busspotter/4594.jpeg"
    ],
    "4595": [
        "@delijn_busspotter/4595 (2).jpeg",
        "@delijn_busspotter/4595.jpeg"
    ],
    "4598": [
        "@delijn_busspotter/4598.jpeg"
    ],
    "4854": [
        "@delijn_busspotter/4854 (2).jpeg",
        "@delijn_busspotter/4854.jpeg"
    ],
    "4944": [
        "@delijn_busspotter/4944.jpeg"
    ],
    "4952": [
        "@delijn_busspotter/4952.jpeg",
        "@van.de.ven.robin/4952.jpeg"
    ],
    "4953": [
        "@delijn_busspotter/4953.jpeg"
    ],
    "4956": [
        "@delijn_busspotter/4956.jpeg"
    ],
    "4978": [
        "@delijn_busspotter/4978 (2).jpeg",
        "@delijn_busspotter/4978.jpeg"
    ],
    "4979": [
        "@delijn_busspotter/4979 (2).jpeg",
        "@delijn_busspotter/4979 (3).jpeg",
        "@delijn_busspotter/4979.jpeg"
    ],
    "4997": [
        "@delijn_busspotter/4997.jpeg"
    ],
    "5000": [
        "@delijn_busspotter/5000.jpeg"
    ],
    "500108": [
        "@delijn_busspotter/500108.jpeg"
    ],
    "500111": [
        "@delijn_busspotter/500111.jpeg"
    ],
    "5005": [
        "@delijn_busspotter/5005.jpeg"
    ],
    "5006": [
        "@delijn_busspotter/5006 (2).jpeg",
        "@delijn_busspotter/5006.jpeg"
    ],
    "5007": [
        "@delijn_busspotter/5007.jpeg",
        "@delijn_spotter/5007.jpeg"
    ],
    "5014": [
        "@delijn_busspotter/5014.jpeg"
    ],
    "502606": [
        "@delijn_busspotter/502606.jpeg"
    ],
    "5144": [
        "@delijn_busspotter/5144.jpeg"
    ],
    "5150": [
        "@delijn_busspotter/5150.jpeg"
    ],
    "5246": [
        "@delijn_busspotter/5246.jpeg"
    ],
    "5468": [
        "@delijn_busspotter/5468.jpeg"
    ],
    "550149": [
        "@delijn_busspotter/550149.jpeg"
    ],
    "550248": [
        "@delijn_busspotter/550248.jpeg"
    ],
    "550249": [
        "@delijn_busspotter/550249.jpeg"
    ],
    "550310": [
        "@delijn_busspotter/550310.jpeg"
    ],
    "550318": [
        "@delijn_busspotter/550318.jpeg"
    ],
    "550431": [
        "@delijn_busspotter/550431 (2).jpeg",
        "@delijn_busspotter/550431 (3).jpeg",
        "@delijn_busspotter/550431.jpeg"
    ],
    "550432": [
        "@delijn_busspotter/550432.jpeg"
    ],
    "550433": [
        "@delijn_busspotter/550433 (2).jpeg",
        "@delijn_busspotter/550433.jpeg"
    ],
    "550434": [
        "@delijn_busspotter/550434 (2).jpeg",
        "@delijn_busspotter/550434 (3).jpeg",
        "@delijn_busspotter/550434.jpeg"
    ],
    "550435": [
        "@delijn_busspotter/550435 (2).jpeg",
        "@delijn_busspotter/550435 (3).jpeg",
        "@delijn_busspotter/550435 (4).jpeg",
        "@delijn_busspotter/550435 (5).jpeg",
        "@delijn_busspotter/550435 (6).jpeg",
        "@delijn_busspotter/550435.jpeg"
    ],
    "550436": [
        "@delijn_busspotter/550436 + 550438.jpeg"
    ],
    "550438": [
        "@delijn_busspotter/550436 + 550438.jpeg"
    ],
    "550522": [
        "@delijn_busspotter/550522.jpeg"
    ],
    "550523": [
        "@delijn_busspotter/550523 (2).jpeg",
        "@delijn_busspotter/550523.jpeg"
    ],
    "550524": [
        "@delijn_busspotter/550524 (2).jpeg",
        "@delijn_busspotter/550524 (3).jpeg",
        "@delijn_busspotter/550524 (4).jpeg",
        "@delijn_busspotter/550524.jpeg"
    ],
    "550526": [
        "@delijn_busspotter/550526 (2).jpeg",
        "@delijn_busspotter/550526.jpeg"
    ],
    "550529": [
        "@delijn_busspotter/550529.jpeg"
    ],
    "550711": [
        "@delijn_busspotter/550711.jpeg"
    ],
    "550821": [
        "@delijn_busspotter/550821.jpeg"
    ],
    "550951": [
        "@delijn_busspotter/550951.jpeg"
    ],
    "5992": [
        "@delijn_busspotter/5992.jpeg"
    ],
    "5993": [
        "@delijn_busspotter/5993.jpeg"
    ],
    "5996": [
        "@delijn_busspotter/5996.jpeg"
    ],
    "607027": [
        "@delijn_busspotter/607027.jpeg"
    ],
    "610086": [
        "@delijn_busspotter/610086.jpeg"
    ],
    "635042": [
        "@delijn_busspotter/635042.jpeg"
    ],
    "635048": [
        "@delijn_busspotter/635048.jpeg"
    ],
    "635067": [
        "@delijn_busspotter/635067.jpeg"
    ],
    "635070": [
        "@delijn_busspotter/635070.jpeg"
    ],
    "643046": [
        "@delijn_busspotter/643046 (2).jpeg",
        "@delijn_busspotter/643046.jpeg"
    ],
    "646055": [
        "@delijn_busspotter/646055.jpeg"
    ],
    "646057": [
        "@delijn_busspotter/646057.jpeg"
    ],
    "646061": [
        "@delijn_busspotter/646061 (2).jpeg",
        "@delijn_busspotter/646061.jpeg"
    ],
    "646063": [
        "@delijn_busspotter/646063.jpeg",
        "@van.de.ven.robin/646063.jpeg"
    ],
    "646071": [
        "@delijn_busspotter/646071.jpeg"
    ],
    "646074": [
        "@delijn_busspotter/646074 (2).jpeg",
        "@delijn_busspotter/646074.jpeg"
    ],
    "646075": [
        "@delijn_busspotter/646075 (2).jpeg",
        "@delijn_busspotter/646075.jpeg",
        "@dln.spotter/646075 + 668017.jpeg",
        "@van.de.ven.robin/646075.jpeg"
    ],
    "646079": [
        "@delijn_busspotter/646079.jpeg",
        "@dln.spotter/646079.jpeg"
    ],
    "646080": [
        "@delijn_busspotter/646080.jpeg"
    ],
    "647016": [
        "@delijn_busspotter/647016.jpeg"
    ],
    "647017": [
        "@delijn_busspotter/647017.jpeg",
        "@van.de.ven.robin/647017.jpeg"
    ],
    "647019": [
        "@delijn_busspotter/647019 (2).jpeg",
        "@delijn_busspotter/647019.jpeg"
    ],
    "647026": [
        "@delijn_busspotter/647026.jpeg"
    ],
    "649014": [
        "@delijn_busspotter/649014.jpeg",
        "@van.de.ven.robin/649014.jpeg"
    ],
    "660044": [
        "@delijn_busspotter/660044.jpeg",
        "@van.de.ven.robin/660044.jpeg"
    ],
    "668015": [
        "@delijn_busspotter/668015.jpeg"
    ],
    "668019": [
        "@delijn_busspotter/668019 (2).jpeg",
        "@delijn_busspotter/668019.jpeg"
    ],
    "668024": [
        "@delijn_busspotter/668024.jpeg"
    ],
    "686043": [
        "@delijn_busspotter/686043 (2).jpeg",
        "@delijn_busspotter/686043.jpeg"
    ],
    "686049": [
        "@delijn_busspotter/686049.jpeg"
    ],
    "686054": [
        "@delijn_busspotter/686054.jpeg"
    ],
    "686055": [
        "@delijn_busspotter/686055.jpeg"
    ],
    "689026": [
        "@delijn_busspotter/689026.jpeg"
    ],
    "689030": [
        "@delijn_busspotter/689030.jpeg",
        "@van.de.ven.robin/689030.jpeg"
    ],
    "689031": [
        "@delijn_busspotter/689031 (2).jpeg",
        "@delijn_busspotter/689031 (3).jpeg",
        "@delijn_busspotter/689031 (4).jpeg",
        "@delijn_busspotter/689031.jpeg"
    ],
    "689037": [
        "@delijn_busspotter/689037.jpeg"
    ],
    "689038": [
        "@delijn_busspotter/689038.jpeg"
    ],
    "689039": [
        "@delijn_busspotter/689039.jpeg"
    ],
    "689040": [
        "@delijn_busspotter/689040 (2).jpeg",
        "@delijn_busspotter/689040.jpeg"
    ],
    "689042": [
        "@delijn_busspotter/689042.jpeg"
    ],
    "689044": [
        "@delijn_busspotter/689044 (2).jpeg",
        "@delijn_busspotter/689044.jpeg",
        "@dln.spotter/689044.jpeg"
    ],
    "689046": [
        "@delijn_busspotter/689046.jpeg"
    ],
    "689047": [
        "@delijn_busspotter/689047.jpeg",
        "@dln.spotter/689047 (1).jpeg",
        "@dln.spotter/689047.jpeg"
    ],
    "689049": [
        "@delijn_busspotter/689049.jpeg"
    ],
    "689060": [
        "@delijn_busspotter/689060.jpeg"
    ],
    "TRS68": [
        "@delijn_busspotter/TRS68.jpeg"
    ],
    "2144": [
        "@delijn_spotter/2144.jpeg"
    ],
    "2165": [
        "@delijn_spotter/2165.jpeg"
    ],
    "2385": [
        "@delijn_spotter/2385.jpeg"
    ],
    "2452": [
        "@delijn_spotter/2452.jpeg"
    ],
    "2463": [
        "@delijn_spotter/2463.jpeg"
    ],
    "2469": [
        "@delijn_spotter/2469.jpeg"
    ],
    "2476": [
        "@delijn_spotter/2476.jpeg"
    ],
    "2551": [
        "@delijn_spotter/2551.jpeg"
    ],
    "2592": [
        "@delijn_spotter/2592.jpeg"
    ],
    "4049": [
        "@delijn_spotter/4049.jpeg"
    ],
    "4174": [
        "@delijn_spotter/4174.jpeg"
    ],
    "4258": [
        "@delijn_spotter/4258.jpeg"
    ],
    "4266": [
        "@delijn_spotter/4266.jpeg"
    ],
    "4297": [
        "@delijn_spotter/4297.jpeg"
    ],
    "4299": [
        "@delijn_spotter/4299.jpeg"
    ],
    "4541": [
        "@delijn_spotter/4541.jpeg"
    ],
    "4590": [
        "@delijn_spotter/4590.jpeg"
    ],
    "4640": [
        "@delijn_spotter/4640.jpeg"
    ],
    "4691": [
        "@delijn_spotter/4691.jpeg"
    ],
    "4693": [
        "@delijn_spotter/4693.jpeg"
    ],
    "4772": [
        "@delijn_spotter/4772.jpeg"
    ],
    "4774": [
        "@delijn_spotter/4774.jpeg"
    ],
    "4838": [
        "@delijn_spotter/4838 (2).jpeg",
        "@delijn_spotter/4838.jpeg"
    ],
    "4841": [
        "@delijn_spotter/4841.jpeg"
    ],
    "4844": [
        "@delijn_spotter/4844 (2).jpeg",
        "@delijn_spotter/4844 (3).jpeg",
        "@delijn_spotter/4844.jpeg"
    ],
    "4847": [
        "@delijn_spotter/4847.jpeg"
    ],
    "4848": [
        "@delijn_spotter/4848.jpeg"
    ],
    "4858": [
        "@delijn_spotter/4858.jpeg"
    ],
    "4873": [
        "@delijn_spotter/4873.jpeg"
    ],
    "4896": [
        "@delijn_spotter/4896.jpeg"
    ],
    "4898": [
        "@delijn_spotter/4898.jpeg"
    ],
    "4901": [
        "@delijn_spotter/4901.jpeg"
    ],
    "4998": [
        "@delijn_spotter/4998.jpeg"
    ],
    "5058": [
        "@delijn_spotter/5058.jpeg"
    ],
    "5116": [
        "@delijn_spotter/5116.jpeg"
    ],
    "5151": [
        "@delijn_spotter/5151.jpeg"
    ],
    "5153": [
        "@delijn_spotter/5153.jpeg"
    ],
    "5159": [
        "@delijn_spotter/5159.jpeg"
    ],
    "5165": [
        "@delijn_spotter/5165.jpeg"
    ],
    "5243": [
        "@delijn_spotter/5243 (2).jpeg",
        "@delijn_spotter/5243.jpeg"
    ],
    "5311": [
        "@delijn_spotter/5311.jpeg"
    ],
    "5321": [
        "@delijn_spotter/5321.jpeg"
    ],
    "5351": [
        "@delijn_spotter/5351.jpeg"
    ],
    "5356": [
        "@delijn_spotter/5356.jpeg"
    ],
    "5466": [
        "@delijn_spotter/5466 (2).jpeg",
        "@delijn_spotter/5466.jpeg"
    ],
    "5472": [
        "@delijn_spotter/5472.jpeg"
    ],
    "5487": [
        "@delijn_spotter/5487.jpeg"
    ],
    "5517": [
        "@delijn_spotter/5517.jpeg"
    ],
    "5722": [
        "@delijn_spotter/5722.jpeg"
    ],
    "5800": [
        "@delijn_spotter/5800.jpeg"
    ],
    "5810": [
        "@delijn_spotter/5810.jpeg"
    ],
    "5811": [
        "@delijn_spotter/5811.jpeg"
    ],
    "5866": [
        "@delijn_spotter/5866.jpeg"
    ],
    "5875": [
        "@delijn_spotter/5875.jpeg"
    ],
    "5977": [
        "@delijn_spotter/5977.jpeg"
    ],
    "5979": [
        "@delijn_spotter/5979.jpeg"
    ],
    "6003": [
        "@delijn_spotter/6003.jpeg"
    ],
    "6018": [
        "@delijn_spotter/6018.jpeg"
    ],
    "6019": [
        "@delijn_spotter/6019.jpeg"
    ],
    "6102": [
        "@delijn_spotter/6102.jpeg"
    ],
    "6119": [
        "@delijn_spotter/6119.jpeg"
    ],
    "6148": [
        "@delijn_spotter/6148.jpeg"
    ],
    "6339": [
        "@delijn_spotter/6339.jpeg"
    ],
    "7085": [
        "@delijn_spotter/7085.jpeg"
    ],
    "7203": [
        "@delijn_spotter/7203.jpeg"
    ],
    "7206": [
        "@delijn_spotter/7206.jpeg"
    ],
    "7225": [
        "@delijn_spotter/7225.jpeg"
    ],
    "7236": [
        "@delijn_spotter/7236.jpeg"
    ],
    "010061": [
        "@delijn_spotter_mori/010061.jpeg"
    ],
    "104812": [
        "@delijn_spotter_mori/104812.jpeg"
    ],
    "105973": [
        "@delijn_spotter_mori/105973.jpeg"
    ],
    "110440": [
        "@delijn_spotter_mori/110440.jpeg"
    ],
    "110991": [
        "@delijn_spotter_mori/110991.jpeg"
    ],
    "2032": [
        "@delijn_spotter_mori/2032.jpeg"
    ],
    "2039": [
        "@delijn_spotter_mori/2039.jpeg"
    ],
    "220343": [
        "@delijn_spotter_mori/220343.jpeg"
    ],
    "2250": [
        "@delijn_spotter_mori/2250.jpeg"
    ],
    "2647": [
        "@delijn_spotter_mori/2647.jpeg"
    ],
    "2783": [
        "@delijn_spotter_mori/2783.jpeg"
    ],
    "2916": [
        "@delijn_spotter_mori/2916.jpeg"
    ],
    "2917": [
        "@delijn_spotter_mori/2917.jpeg"
    ],
    "4296": [
        "@delijn_spotter_mori/4296.jpeg"
    ],
    "4307": [
        "@delijn_spotter_mori/4307.jpeg"
    ],
    "4362": [
        "@delijn_spotter_mori/4362.jpeg"
    ],
    "4532": [
        "@delijn_spotter_mori/4532.jpeg"
    ],
    "4534": [
        "@delijn_spotter_mori/4534 (2).jpeg",
        "@delijn_spotter_mori/4534.jpeg"
    ],
    "4557": [
        "@delijn_spotter_mori/4557 (2).jpeg",
        "@delijn_spotter_mori/4557.jpeg"
    ],
    "4588": [
        "@delijn_spotter_mori/4588.jpeg"
    ],
    "4686": [
        "@delijn_spotter_mori/4686.jpeg"
    ],
    "4755": [
        "@delijn_spotter_mori/4755.jpeg"
    ],
    "4804": [
        "@delijn_spotter_mori/4804.jpeg"
    ],
    "4821": [
        "@delijn_spotter_mori/4821.jpeg"
    ],
    "4822": [
        "@delijn_spotter_mori/4822.jpeg"
    ],
    "4827": [
        "@delijn_spotter_mori/4827.jpeg"
    ],
    "4893": [
        "@delijn_spotter_mori/4893.jpeg"
    ],
    "5016": [
        "@delijn_spotter_mori/5016.jpeg"
    ],
    "5019": [
        "@delijn_spotter_mori/5019.jpeg"
    ],
    "5020": [
        "@delijn_spotter_mori/5020.jpeg"
    ],
    "5087": [
        "@delijn_spotter_mori/5087.jpeg"
    ],
    "5089": [
        "@delijn_spotter_mori/5089.jpeg"
    ],
    "5282": [
        "@delijn_spotter_mori/5282.jpeg"
    ],
    "5341": [
        "@delijn_spotter_mori/5341 (2).jpeg",
        "@delijn_spotter_mori/5341.jpeg"
    ],
    "5342": [
        "@delijn_spotter_mori/5342.jpeg"
    ],
    "5544": [
        "@delijn_spotter_mori/5544 (2).jpeg",
        "@delijn_spotter_mori/5544.jpeg"
    ],
    "5563": [
        "@delijn_spotter_mori/5563 (2).jpeg",
        "@delijn_spotter_mori/5563.jpeg"
    ],
    "5566": [
        "@delijn_spotter_mori/5566.jpeg"
    ],
    "5573": [
        "@delijn_spotter_mori/5573.jpeg"
    ],
    "5576": [
        "@delijn_spotter_mori/5576 (2).jpeg",
        "@delijn_spotter_mori/5576.jpeg"
    ],
    "5610": [
        "@delijn_spotter_mori/5610.jpeg"
    ],
    "5613": [
        "@delijn_spotter_mori/5613.jpeg"
    ],
    "5649": [
        "@delijn_spotter_mori/5649.jpeg"
    ],
    "5652": [
        "@delijn_spotter_mori/5652.jpeg"
    ],
    "5653": [
        "@delijn_spotter_mori/5653.jpeg"
    ],
    "5778": [
        "@delijn_spotter_mori/5778.jpeg"
    ],
    "5784": [
        "@delijn_spotter_mori/5784.jpeg"
    ],
    "5786": [
        "@delijn_spotter_mori/5786 (2).jpeg",
        "@delijn_spotter_mori/5786.jpeg"
    ],
    "5787": [
        "@delijn_spotter_mori/5787.jpeg"
    ],
    "5791": [
        "@delijn_spotter_mori/5791 (2).jpeg",
        "@delijn_spotter_mori/5791.jpeg"
    ],
    "5793": [
        "@delijn_spotter_mori/5793 (2).jpeg",
        "@delijn_spotter_mori/5793.jpeg"
    ],
    "5798": [
        "@delijn_spotter_mori/5798.jpeg"
    ],
    "5882": [
        "@delijn_spotter_mori/5882.jpeg"
    ],
    "5895": [
        "@delijn_spotter_mori/5895.jpeg"
    ],
    "5906": [
        "@delijn_spotter_mori/5906.jpeg"
    ],
    "610070": [
        "@delijn_spotter_mori/610070.jpeg"
    ],
    "6211": [
        "@delijn_spotter_mori/6211.jpeg"
    ],
    "632067": [
        "@delijn_spotter_mori/632067.jpeg"
    ],
    "662029": [
        "@delijn_spotter_mori/662029.jpeg"
    ],
    "7133": [
        "@delijn_spotter_mori/7133.jpeg"
    ],
    "7136": [
        "@delijn_spotter_mori/7136.jpeg"
    ],
    "7158": [
        "@delijn_spotter_mori/7158.jpeg"
    ],
    "7202": [
        "@delijn_spotter_mori/7202.jpeg"
    ],
    "7212": [
        "@delijn_spotter_mori/7212.jpeg"
    ],
    "7215": [
        "@delijn_spotter_mori/7215.jpeg"
    ],
    "7237": [
        "@delijn_spotter_mori/7237.jpeg"
    ],
    "7340": [
        "@delijn_spotter_mori/7340.jpeg"
    ],
    "2252": [
        "@delijn821/2252 + 669027.jpeg"
    ],
    "669027": [
        "@delijn821/2252 + 669027.jpeg"
    ],
    "2552": [
        "@delijn821/2552 (2).jpeg",
        "@delijn821/2552 (3).jpeg",
        "@delijn821/2552.jpeg"
    ],
    "550528": [
        "@delijn821/550528.jpeg"
    ],
    "676051": [
        "@delijn821/676051 (2).jpeg",
        "@delijn821/676051 (3).jpeg",
        "@delijn821/676051 (4).jpeg",
        "@delijn821/676051 (5).jpeg",
        "@delijn821/676051 (6).jpeg",
        "@delijn821/676051 (7).jpeg",
        "@delijn821/676051.jpeg"
    ],
    "678080": [
        "@delijn821/678080 (2).jpeg",
        "@delijn821/678080.jpeg"
    ],
    "678090": [
        "@delijn821/678090.jpeg"
    ],
    "680040": [
        "@delijn821/680040 (2).jpeg",
        "@delijn821/680040 (3).jpeg",
        "@delijn821/680040 (4).jpeg",
        "@delijn821/680040.jpeg"
    ],
    "331184": [
        "@delijnspotter2024/331184 (2).jpeg",
        "@delijnspotter2024/331184 (3).jpeg",
        "@delijnspotter2024/331184 (4).jpeg",
        "@delijnspotter2024/331184.jpeg"
    ],
    "104032": [
        "@dln.spotter/104032.jpeg"
    ],
    "143009": [
        "@dln.spotter/143009 + 2816.jpeg"
    ],
    "2816": [
        "@dln.spotter/143009 + 2816.jpeg"
    ],
    "154013": [
        "@dln.spotter/154013.jpeg"
    ],
    "154015": [
        "@dln.spotter/154015.jpeg"
    ],
    "220630": [
        "@dln.spotter/220630.jpeg"
    ],
    "220778": [
        "@dln.spotter/220778.jpeg"
    ],
    "221111": [
        "@dln.spotter/221111.jpeg"
    ],
    "221118": [
        "@dln.spotter/221118.jpeg"
    ],
    "221119": [
        "@dln.spotter/221119.jpeg"
    ],
    "222080": [
        "@dln.spotter/222080.jpeg"
    ],
    "2811": [
        "@dln.spotter/2811 (2).jpeg",
        "@dln.spotter/2811.jpeg"
    ],
    "2833": [
        "@dln.spotter/2833.jpeg"
    ],
    "3028": [
        "@dln.spotter/3028.jpeg"
    ],
    "3048": [
        "@dln.spotter/3048.jpeg"
    ],
    "5122": [
        "@dln.spotter/5122.jpeg"
    ],
    "5480": [
        "@dln.spotter/5480.jpeg"
    ],
    "550820": [
        "@dln.spotter/550820.jpeg"
    ],
    "618069": [
        "@dln.spotter/618069.jpeg"
    ],
    "618097": [
        "@dln.spotter/618097.jpeg"
    ],
    "627035": [
        "@dln.spotter/627035.jpeg"
    ],
    "643033": [
        "@dln.spotter/643033.jpeg"
    ],
    "643034": [
        "@dln.spotter/643034 (2).jpeg",
        "@dln.spotter/643034.jpeg"
    ],
    "643037": [
        "@dln.spotter/643037.jpeg"
    ],
    "643038": [
        "@dln.spotter/643038.jpeg"
    ],
    "643039": [
        "@dln.spotter/643039 (2).jpeg",
        "@dln.spotter/643039.jpeg"
    ],
    "643041": [
        "@dln.spotter/643041.jpeg"
    ],
    "643043": [
        "@dln.spotter/643043 (2).jpeg",
        "@dln.spotter/643043.jpeg"
    ],
    "643045": [
        "@dln.spotter/643045.jpeg"
    ],
    "643047": [
        "@dln.spotter/643047.jpeg"
    ],
    "644081": [
        "@dln.spotter/644081.jpeg"
    ],
    "646069": [
        "@dln.spotter/646069.jpeg"
    ],
    "668017": [
        "@dln.spotter/646075 + 668017.jpeg"
    ],
    "646086": [
        "@dln.spotter/646086.jpeg"
    ],
    "652034": [
        "@dln.spotter/652034.jpeg"
    ],
    "660046": [
        "@dln.spotter/660046.jpeg"
    ],
    "664039": [
        "@dln.spotter/664039.jpeg"
    ],
    "664040": [
        "@dln.spotter/664040.jpeg"
    ],
    "664053": [
        "@dln.spotter/664053 (2).jpeg",
        "@dln.spotter/664053.jpeg"
    ],
    "664054": [
        "@dln.spotter/664054.jpeg"
    ],
    "664055": [
        "@dln.spotter/664055 (2).jpeg",
        "@dln.spotter/664055.jpeg"
    ],
    "664057": [
        "@dln.spotter/664057.jpeg"
    ],
    "664059": [
        "@dln.spotter/664059 (2).jpeg",
        "@dln.spotter/664059.jpeg"
    ],
    "664062": [
        "@dln.spotter/664062 (2).jpeg",
        "@dln.spotter/664062.jpeg"
    ],
    "669039": [
        "@dln.spotter/669039.jpeg"
    ],
    "669044": [
        "@dln.spotter/669044.jpeg"
    ],
    "669045": [
        "@dln.spotter/669045 (2).jpeg",
        "@dln.spotter/669045.jpeg",
        "@van.de.ven.robin/669045.jpeg"
    ],
    "674102": [
        "@dln.spotter/674102.jpeg"
    ],
    "674123": [
        "@dln.spotter/674123.jpeg"
    ],
    "675006": [
        "@dln.spotter/675006.jpeg"
    ],
    "686053": [
        "@dln.spotter/686053.jpeg"
    ],
    "678069": [
        "@robbiebobbie2024/678069 (2).jpeg",
        "@robbiebobbie2024/678069 (3).jpeg",
        "@robbiebobbie2024/678069.jpeg"
    ],
    "678078": [
        "@robbiebobbie2024/678078 (2).jpeg"
    ],
    "678087": [
        "@robbiebobbie2024/678087.jpeg"
    ],
    "550710": [
        "@tuur_rdr/550710.jpeg"
    ],
    "105368": [
        "@van.de.ven.robin/105368.jpeg"
    ],
    "110206": [
        "@van.de.ven.robin/110206.jpeg"
    ],
    "111425": [
        "@van.de.ven.robin/111425.jpeg"
    ],
    "2015": [
        "@van.de.ven.robin/2015.jpeg"
    ],
    "2017": [
        "@van.de.ven.robin/2017.jpeg"
    ],
    "2053": [
        "@van.de.ven.robin/2053.jpeg"
    ],
    "2085": [
        "@van.de.ven.robin/2085.jpeg"
    ],
    "2087": [
        "@van.de.ven.robin/2087.jpeg"
    ],
    "2193": [
        "@van.de.ven.robin/2193.jpeg"
    ],
    "221766": [
        "@van.de.ven.robin/221766.jpeg"
    ],
    "2228": [
        "@van.de.ven.robin/2228.jpeg"
    ],
    "2229": [
        "@van.de.ven.robin/2229.jpeg"
    ],
    "2236": [
        "@van.de.ven.robin/2236.jpeg"
    ],
    "2357": [
        "@van.de.ven.robin/2357.jpeg"
    ],
    "2362": [
        "@van.de.ven.robin/2362.jpeg"
    ],
    "2448": [
        "@van.de.ven.robin/2448.jpeg"
    ],
    "2520": [
        "@van.de.ven.robin/2520.jpeg"
    ],
    "2548": [
        "@van.de.ven.robin/2548.jpeg"
    ],
    "2591": [
        "@van.de.ven.robin/2591.jpeg"
    ],
    "2876": [
        "@van.de.ven.robin/2876.jpeg"
    ],
    "2877": [
        "@van.de.ven.robin/2877.jpeg"
    ],
    "2890": [
        "@van.de.ven.robin/2890.jpeg"
    ],
    "2947": [
        "@van.de.ven.robin/2947.jpeg"
    ],
    "2953": [
        "@van.de.ven.robin/2953.jpeg"
    ],
    "2956": [
        "@van.de.ven.robin/2956.jpeg"
    ],
    "2966": [
        "@van.de.ven.robin/2966.jpeg"
    ],
    "2979": [
        "@van.de.ven.robin/2979.jpeg"
    ],
    "2982": [
        "@van.de.ven.robin/2982.jpeg"
    ],
    "2986": [
        "@van.de.ven.robin/2986.jpeg"
    ],
    "3015": [
        "@van.de.ven.robin/3015.jpeg"
    ],
    "301860": [
        "@van.de.ven.robin/301860 (2).jpeg",
        "@van.de.ven.robin/301860.jpeg"
    ],
    "3025": [
        "@van.de.ven.robin/3025.jpeg"
    ],
    "3036": [
        "@van.de.ven.robin/3036.jpeg"
    ],
    "3091": [
        "@van.de.ven.robin/3091.jpeg"
    ],
    "3112": [
        "@van.de.ven.robin/3112.jpeg"
    ],
    "3120": [
        "@van.de.ven.robin/3120.jpeg"
    ],
    "3298": [
        "@van.de.ven.robin/3298.jpeg"
    ],
    "3300": [
        "@van.de.ven.robin/3300.jpeg"
    ],
    "331235": [
        "@van.de.ven.robin/331235.jpeg"
    ],
    "441315": [
        "@van.de.ven.robin/441315.jpeg"
    ],
    "441520": [
        "@van.de.ven.robin/441520.jpeg"
    ],
    "4445": [
        "@van.de.ven.robin/4445.jpeg"
    ],
    "4575": [
        "@van.de.ven.robin/4575.jpeg"
    ],
    "4606": [
        "@van.de.ven.robin/4606.jpeg"
    ],
    "4660": [
        "@van.de.ven.robin/4660.jpeg"
    ],
    "4734": [
        "@van.de.ven.robin/4734.jpeg"
    ],
    "4748": [
        "@van.de.ven.robin/4748.jpeg"
    ],
    "4864": [
        "@van.de.ven.robin/4864.jpeg"
    ],
    "4907": [
        "@van.de.ven.robin/4907.jpeg"
    ],
    "4917": [
        "@van.de.ven.robin/4917.jpeg"
    ],
    "4977": [
        "@van.de.ven.robin/4977.jpeg"
    ],
    "5032": [
        "@van.de.ven.robin/5032.jpeg"
    ],
    "5163": [
        "@van.de.ven.robin/5163.jpeg"
    ],
    "5199": [
        "@van.de.ven.robin/5199.jpeg"
    ],
    "5239": [
        "@van.de.ven.robin/5239.jpeg"
    ],
    "5287": [
        "@van.de.ven.robin/5287 (2).jpeg",
        "@van.de.ven.robin/5287 (3).jpeg",
        "@van.de.ven.robin/5287.jpeg"
    ],
    "5299": [
        "@van.de.ven.robin/5299.jpeg"
    ],
    "5302": [
        "@van.de.ven.robin/5302.jpeg"
    ],
    "5343": [
        "@van.de.ven.robin/5343.jpeg"
    ],
    "5409": [
        "@van.de.ven.robin/5409.jpeg"
    ],
    "5470": [
        "@van.de.ven.robin/5470.jpeg"
    ],
    "5500": [
        "@van.de.ven.robin/5500.jpeg"
    ],
    "5508": [
        "@van.de.ven.robin/5508.jpeg"
    ],
    "5514": [
        "@van.de.ven.robin/5514 + 5300.jpeg"
    ],
    "5300": [
        "@van.de.ven.robin/5514 + 5300.jpeg"
    ],
    "5577": [
        "@van.de.ven.robin/5577.jpeg"
    ],
    "5643": [
        "@van.de.ven.robin/5643.jpeg"
    ],
    "5644": [
        "@van.de.ven.robin/5644.jpeg"
    ],
    "5738": [
        "@van.de.ven.robin/5738.jpeg"
    ],
    "5898": [
        "@van.de.ven.robin/5898.jpeg"
    ],
    "5931": [
        "@van.de.ven.robin/5931.jpeg"
    ],
    "5959": [
        "@van.de.ven.robin/5959.jpeg"
    ],
    "5966": [
        "@van.de.ven.robin/5966.jpeg"
    ],
    "607024": [
        "@van.de.ven.robin/607024.jpeg"
    ],
    "610073": [
        "@van.de.ven.robin/610073.jpeg"
    ],
    "610123": [
        "@van.de.ven.robin/610123.jpeg"
    ],
    "611082": [
        "@van.de.ven.robin/611082.jpeg"
    ],
    "6111": [
        "@van.de.ven.robin/6111 (2).jpeg",
        "@van.de.ven.robin/6111.jpeg"
    ],
    "6123": [
        "@van.de.ven.robin/6123 (2).jpeg",
        "@van.de.ven.robin/6123.jpeg"
    ],
    "6125": [
        "@van.de.ven.robin/6125 (2).jpeg",
        "@van.de.ven.robin/6125.jpeg"
    ],
    "615059": [
        "@van.de.ven.robin/615059.jpeg"
    ],
    "621112": [
        "@van.de.ven.robin/621112.jpeg"
    ],
    "623113": [
        "@van.de.ven.robin/623113.jpeg"
    ],
    "629053": [
        "@van.de.ven.robin/629053.jpeg"
    ],
    "6307": [
        "@van.de.ven.robin/6307.jpeg"
    ],
    "6312": [
        "@van.de.ven.robin/6312.jpeg"
    ],
    "6370": [
        "@van.de.ven.robin/6370.jpeg"
    ],
    "639035": [
        "@van.de.ven.robin/639035.jpeg"
    ],
    "645140": [
        "@van.de.ven.robin/645140.jpeg"
    ],
    "652039": [
        "@van.de.ven.robin/652039.jpeg"
    ],
    "656087": [
        "@van.de.ven.robin/656087.jpeg"
    ],
    "660045": [
        "@van.de.ven.robin/660045.jpeg"
    ],
    "660048": [
        "@van.de.ven.robin/660048.jpeg"
    ],
    "668020": [
        "@van.de.ven.robin/668020.jpeg"
    ],
    "669018": [
        "@van.de.ven.robin/669018.jpeg"
    ],
    "674113": [
        "@van.de.ven.robin/674113.jpeg"
    ],
    "674116": [
        "@van.de.ven.robin/674116.jpeg"
    ],
    "678115": [
        "@van.de.ven.robin/678115.jpeg"
    ],
    "678130": [
        "@van.de.ven.robin/678130.jpeg"
    ],
    "678132": [
        "@van.de.ven.robin/678132.jpeg"
    ],
    "678163": [
        "@van.de.ven.robin/678163.jpeg"
    ],
    "689029": [
        "@van.de.ven.robin/689029.jpeg"
    ],
    "689035": [
        "@van.de.ven.robin/689035.jpeg"
    ],
    "7205": [
        "@van.de.ven.robin/7205.jpeg"
    ],
    "7314": [
        "@van.de.ven.robin/7314.jpeg"
    ],
    "7405": [
        "@van.de.ven.robin/7405.jpeg"
    ],
    "7411": [
        "@van.de.ven.robin/7411.jpeg"
    ]
};

function registerOverlayModal(modalEl) {
  if (!modalEl || overlayModalElements.includes(modalEl)) return;
  modalEl.setAttribute("aria-hidden", String(modalEl.hidden));
  if ("inert" in modalEl) {
    if (usesOverlayCompatibilityMode()) {
      modalEl.inert = false;
      modalEl.removeAttribute("inert");
    } else {
      modalEl.inert = !!modalEl.hidden;
    }
  }
  overlayModalElements.push(modalEl);
}

[
  compareCardEl,
  compareModalEl,
  infoModalEl,
  installGuideModalEl,
  firstRunModalEl,
  appDialogModalEl,
  reviewModalEl,
  reportModalEl,
  photoUploadModalEl,
  vehiclePhotoViewerEl,
  termsModalEl,
  weatherModalEl,
  funnyModalEl,
  document.getElementById("photoWidgetModal")
].filter(Boolean).forEach(registerOverlayModal);

if ("inert" in favoritesPanelEl) {
  if (usesOverlayCompatibilityMode()) {
    favoritesPanelEl.inert = false;
    favoritesPanelEl.removeAttribute("inert");
  } else {
    favoritesPanelEl.inert = true;
  }
}

function isOverlayOpen(overlayEl) {
  if (!overlayEl) return false;
  if (overlayEl === favoritesBackdropEl) return favoritesPanelOpen && !favoritesBackdropEl.hidden;
  return !overlayEl.hidden;
}

function pushInteractiveOverlay(overlayEl) {
  if (!overlayEl) return;
  interactiveOverlayStack = interactiveOverlayStack.filter((entry) => entry && entry !== overlayEl);
  interactiveOverlayStack.push(overlayEl);
}

function removeInteractiveOverlay(overlayEl) {
  if (!overlayEl) return;
  interactiveOverlayStack = interactiveOverlayStack.filter((entry) => entry && entry !== overlayEl);
}

function getTopInteractiveOverlay() {
  interactiveOverlayStack = interactiveOverlayStack.filter((overlayEl) => isOverlayOpen(overlayEl));
  return interactiveOverlayStack.length ? interactiveOverlayStack[interactiveOverlayStack.length - 1] : null;
}

function getInteractiveOverlayFocusScope(overlayEl) {
  if (!overlayEl) return null;
  if (overlayEl === favoritesBackdropEl) return favoritesPanelEl || favoritesBackdropEl;
  if (overlayEl === vehiclePhotoViewerEl) return overlayEl;
  return overlayEl.querySelector(".pdf-modal-card, .funny-modal-card, .menu-sheet") || overlayEl.firstElementChild || overlayEl;
}

function isFocusableCandidate(element) {
  if (!(element instanceof HTMLElement)) return false;
  if (element.hasAttribute("disabled")) return false;
  if (element.getAttribute("aria-hidden") === "true") return false;
  if (element.hidden) return false;
  if (element.closest("[hidden], [inert]")) return false;
  return element.getClientRects().length > 0;
}

function getInteractiveOverlayFocusableElements(overlayEl) {
  const scopeEl = getInteractiveOverlayFocusScope(overlayEl);
  if (!scopeEl) return [];
  return Array.from(
    scopeEl.querySelectorAll("button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])")
  ).filter((element) => isFocusableCandidate(element));
}

function focusInteractiveOverlay(overlayEl, preferredTarget = null) {
  const scopeEl = getInteractiveOverlayFocusScope(overlayEl);
  if (!(scopeEl instanceof HTMLElement)) return;
  const preferredIsValid =
    preferredTarget instanceof HTMLElement &&
    (preferredTarget === scopeEl || scopeEl.contains(preferredTarget)) &&
    isFocusableCandidate(preferredTarget);
  // Zonder geldig doel: focus op het venster zelf, niet op de eerste knop (geen losse focusring bij openen).
  const nextFocusTarget = preferredIsValid ? preferredTarget : scopeEl;
  if (nextFocusTarget === scopeEl && !scopeEl.hasAttribute("tabindex")) {
    scopeEl.setAttribute("tabindex", "-1");
  }
  window.setTimeout(() => {
    try {
      nextFocusTarget.focus({ preventScroll: true });
    } catch (_) {
      nextFocusTarget.focus();
    }
  }, 30);
}

function syncOverlayModalBodyState() {
  const hasPdfStyleModalOpen = overlayModalElements.some((modalEl) =>
    modalEl &&
    !modalEl.hidden &&
    modalEl !== funnyModalEl
  );
  const hasFunnyModalOpen = Boolean(funnyModalEl && !funnyModalEl.hidden);
  document.body.classList.toggle("pdf-modal-open", hasPdfStyleModalOpen);
  document.body.classList.toggle("funny-open", hasFunnyModalOpen);
}

function syncInteractiveOverlayState() {
  const activeOverlayEl = getTopInteractiveOverlay();
  document.body.classList.toggle("overlay-open", !!activeOverlayEl);
  document.body.classList.toggle("overlay-compat-mode", usesOverlayCompatibilityMode());

  if (appShellEl) {
    Array.from(appShellEl.children).forEach((childEl) => {
      if (!(childEl instanceof HTMLElement) || !("inert" in childEl)) return;
      if (usesOverlayCompatibilityMode()) {
        childEl.inert = false;
        childEl.removeAttribute("inert");
      } else {
        childEl.inert = !!activeOverlayEl && childEl !== activeOverlayEl;
      }
    });
  }

  overlayModalElements.forEach((modalEl) => {
    if (!modalEl || !("inert" in modalEl)) return;
    if (usesOverlayCompatibilityMode()) {
      modalEl.inert = false;
      modalEl.removeAttribute("inert");
      return;
    }
    modalEl.inert = modalEl.hidden || modalEl !== activeOverlayEl;
  });

  if (favoritesPanelEl && "inert" in favoritesPanelEl) {
    if (usesOverlayCompatibilityMode()) {
      favoritesPanelEl.inert = false;
      favoritesPanelEl.removeAttribute("inert");
    } else {
      favoritesPanelEl.inert = !favoritesPanelOpen;
    }
  }
}

function openOverlayModal(modalEl, options = {}) {
  if (!modalEl) return;
  const {
    focusTarget = null,
    closeMenu = true
  } = options;
  if (closeMenu && !isMenuLikeView(getRouteStateFromLocation().view)) setFavoritesPanel(false);
  overlayModalRestoreFocusMap.set(
    modalEl,
    document.activeElement instanceof HTMLElement ? document.activeElement : null
  );
  modalEl.hidden = false;
  modalEl.setAttribute("aria-hidden", "false");
  modalEl.setAttribute("data-overlay-state", "open");
  modalEl.classList.add("is-open");
  modalEl.style.display = "grid";
  if (usesOverlayCompatibilityMode()) {
    modalEl.style.visibility = "visible";
    modalEl.style.opacity = "1";
    modalEl.style.pointerEvents = "auto";
  }
  if ("inert" in modalEl) modalEl.inert = false;
  pushInteractiveOverlay(modalEl);
  syncOverlayModalBodyState();
  syncInteractiveOverlayState();
  window.requestAnimationFrame(() => focusInteractiveOverlay(modalEl, focusTarget));
}

function closeOverlayModal(modalEl, options = {}) {
  if (!modalEl) return;
  const { onAfterClose = null, restoreFocus = true } = options;
  const restoreTarget = overlayModalRestoreFocusMap.get(modalEl);
  overlayModalRestoreFocusMap.delete(modalEl);
  modalEl.classList.remove("is-open");
  modalEl.setAttribute("aria-hidden", "true");
  modalEl.removeAttribute("data-overlay-state");
  modalEl.style.removeProperty("display");
  modalEl.style.removeProperty("visibility");
  modalEl.style.removeProperty("opacity");
  modalEl.style.removeProperty("pointer-events");
  modalEl.hidden = true;
  if ("inert" in modalEl) modalEl.inert = true;
  removeInteractiveOverlay(modalEl);
  syncOverlayModalBodyState();
  syncInteractiveOverlayState();
  if (typeof onAfterClose === "function") onAfterClose();
  if (restoreFocus && restoreTarget instanceof HTMLElement && restoreTarget.isConnected && isFocusableCandidate(restoreTarget)) {
    window.requestAnimationFrame(() => {
      try {
        restoreTarget.focus({ preventScroll: true });
      } catch (_) {
        restoreTarget.focus();
      }
    });
    return;
  }
  const activeOverlayEl = getTopInteractiveOverlay();
  if (activeOverlayEl) {
    window.requestAnimationFrame(() => focusInteractiveOverlay(activeOverlayEl));
    return;
  }
  if (restoreFocus && favoritesToggleBtn instanceof HTMLElement && isFocusableCandidate(favoritesToggleBtn)) {
    window.requestAnimationFrame(() => {
      try {
        favoritesToggleBtn.focus({ preventScroll: true });
      } catch (_) {
        favoritesToggleBtn.focus();
      }
    });
  }
}

function closeTransientOverlays() {
  setFavoritesPanel(false);
  hideCompareModal();
  hideCompareResultModal();
  hideInfoModal();
  hideInstallGuideModal();
  closeAppDialog(false, { restoreFocus: false });
  hideWeatherModal();
  hideReviewModal();
  hidePhotoUploadModal();
  hideTermsModal();
  hideFunnyModal();
}

const PAGE_PATHS = { home: "/", kaart: "/map", lijn: "/line", halte: "/stop", menu: "/menu", settings: "/settings" };

// Menu en Instellingen delen één paneel, maar zijn aparte pagina's met een eigen adres.
function isMenuLikeView(view) {
  return view === "menu" || view === "settings";
}

// Gedeelde tekst/links (share target, web+busbib:-links) omzetten naar een voertuignummer.
const narrowSearchQuery = typeof window !== "undefined" && window.matchMedia ? window.matchMedia("(max-width: 640px)") : null;
function applyVehicleSearchPlaceholder() {
  if (typeof voertuigInput === "undefined" || !voertuigInput) return;
  voertuigInput.placeholder = narrowSearchQuery?.matches
    ? getLabel("vehiclePlaceholderShort", "Nummer of plaat")
    : t("vehiclePlaceholder");
}
narrowSearchQuery?.addEventListener?.("change", () => {
  applyVehicleSearchPlaceholder();
  const pwSearchEl = document.getElementById("photoWidgetSearch");
  if (pwSearchEl) pwSearchEl.placeholder = getLabel("widgetSearchPlaceholder", "Nummer of model, bv. 4452 of Citaro");
  const randomBtnEl = document.getElementById("randomVehicleBtn");
  if (randomBtnEl) { const label = getLabel("randomVehicle", "Verras me: willekeurig voertuig"); randomBtnEl.title = label; randomBtnEl.setAttribute("aria-label", label); }
  const findInput = document.getElementById("homeMapFindInput");
  if (findInput) findInput.placeholder = narrowSearchQuery.matches ? getLabel("mapFindPlaceholderShort", "Bv. 2154") : getLabel("mapFindPlaceholder", "Zoek op de kaart, bv. 2154");
});

function getSharedVehicleId(params) {
  const shared = [params.get("shared"), params.get("shared_url"), params.get("shared_title")].filter(Boolean).join(" ");
  if (!shared) return "";
  let text = shared;
  try { text = decodeURIComponent(shared); } catch {}
  const fromLink = text.match(/[?&](?:vehicle|bus)=([A-Za-z0-9-]+)/i);
  if (fromLink) return fromLink[1];
  const fromProtocol = text.match(/web\+busbib:\/*(?:vehicle\/)?([A-Za-z0-9-]+)/i);
  if (fromProtocol) return fromProtocol[1];
  const number = text.match(/\b\d{3,6}\b/);
  return number ? number[0] : "";
}

function getRouteStateFromLocation() {
  const params = new URLSearchParams(window.location.search);
  const seoVehicleMatch = /^\/(?:voertuig|bus|tram)\/([^/]+)\/?$/i.exec(window.location.pathname);
  const bus = normalize(params.get("vehicle") || params.get("bus") || getSharedVehicleId(params) || (seoVehicleMatch ? decodeURIComponent(seoVehicleMatch[1]) : "") || "");
  const compare = normalize(params.get("compare") || "");
  const requestedView = params.get("view") || "";
  const pageViews = new Set(["kaart", "halte", "lijn", "menu", "settings"]);
  const pathname = window.location.pathname.replace(/\/+$/, "") || "/";
  const pathView = Object.keys(PAGE_PATHS).find((view) => PAGE_PATHS[view] === pathname);
  const view = bus
    ? "vehicle"
    : (pathView && pathView !== "home" ? pathView : (pageViews.has(requestedView) ? requestedView : "home"));
  return {
    view,
    bus,
    compare: bus ? compare : ""
  };
}

function getCurrentRouteState() {
  if (currentPageView !== "home") {
    return {
      view: currentPageView,
      bus: "",
      compare: ""
    };
  }
  return {
    view: currentVehicleId ? "vehicle" : "home",
    bus: currentVehicleId || "",
    compare: currentVehicleId ? (compareVehicleId || "") : ""
  };
}

function buildUrlForRouteState(routeState = {}) {
  const pageViews = new Set(["kaart", "halte", "lijn", "menu", "settings"]);
  const normalizedState = {
    view: pageViews.has(routeState.view) ? routeState.view : routeState.bus ? "vehicle" : "home",
    bus: normalize(routeState.bus || ""),
    compare: normalize(routeState.compare || "")
  };
  const url = new URL(window.location.href);

  url.searchParams.delete("bus");
  if (normalizedState.view !== "vehicle") {
    url.searchParams.delete("vehicle");
    url.searchParams.delete("compare");
  } else {
    if (normalizedState.bus) url.searchParams.set("vehicle", normalizedState.bus);
    else url.searchParams.delete("vehicle");

    if (normalizedState.bus && normalizedState.compare) url.searchParams.set("compare", normalizedState.compare);
    else url.searchParams.delete("compare");
  }

  url.pathname = PAGE_PATHS[normalizedState.view] || PAGE_PATHS.home;
  if (normalizedState.view === "vehicle" && normalizedState.bus) {
    // Eén vast, vindbaar adres per voertuig: /voertuig/689030 (oude /bus/, /tram/ en ?vehicle=-links blijven werken).
    const seoVehicle = typeof findVehicleFromGtfsVehicleId === "function" ? findVehicleFromGtfsVehicleId(normalizedState.bus) : null;
    const seoId = cleanText(seoVehicle?.Voertuignummer) || normalizedState.bus;
    url.pathname = `/voertuig/${encodeURIComponent(seoId)}`;
    url.searchParams.delete("vehicle");
  }
  url.searchParams.delete("view");
  ["q", "owner", "model"].forEach((key) => url.searchParams.delete(key));
  if (normalizedState.view !== "lijn") url.searchParams.delete("route");
  if (normalizedState.view !== "halte") url.searchParams.delete("stop");

  return `${url.pathname}${url.search}${url.hash}`;
}

function routeStatesEqual(a, b) {
  return (
    (a?.view || "home") === (b?.view || "home") &&
    normalize(a?.bus || "") === normalize(b?.bus || "") &&
    normalize(a?.compare || "") === normalize(b?.compare || "")
  );
}

function updateUrlState(mode = "replace") {
  if (routeNavigationLocked) return;
  // Op de zoekpagina blijft het adres /search?... staan tot er een voertuig gekozen wordt.
  if (window.location.pathname.replace(/\/+$/, "") === "/search" && !currentVehicleId) return;
  const currentState = getCurrentRouteState();
  const locationState = getRouteStateFromLocation();
  const nextUrl = buildUrlForRouteState(currentState);
  const historyState = {
    bbRoute: true,
    view: currentState.view,
    bus: currentState.bus,
    compare: currentState.compare
  };
  const shouldPush = mode === "push" && !routeStatesEqual(currentState, locationState);
  window.history[shouldPush ? "pushState" : "replaceState"](historyState, "", nextUrl);
}

function navigateToPage(view) {
  const pageViews = new Set(["home", "kaart", "halte", "lijn", "menu", "settings"]);
  if (!pageViews.has(view)) return;
  const nextState = { view, bus: "", compare: "" };
  const currentState = getCurrentRouteState();
  if (routeStatesEqual(currentState, nextState)) return;
  const fromView = currentVehicleId ? "vehicle" : currentPageView;
  bbRunPageTransition(fromView, view, () => {
    window.history.pushState({
      bbRoute: true,
      view,
      bus: "",
      compare: ""
    }, "", buildUrlForRouteState(nextState));
    void applyRouteStateFromLocation();
  });
}

// ===== Tabbladen wisselen als een app (gsm): schuifanimatie + scrollpositie per tabblad =====
const BB_TAB_ORDER = ["home", "kaart", "lijn", "halte", "menu", "settings"];
const bbScrollByView = Object.create(null);
function bbTabIndex(view) {
  const index = BB_TAB_ORDER.indexOf(view === "vehicle" ? "home" : view);
  return index < 0 ? 0 : index;
}
function bbIsPhoneLayout() {
  return window.matchMedia?.("(max-width: 680px)").matches === true;
}
function bbPrefersReducedMotion() {
  return document.documentElement.getAttribute("data-reduce-motion") === "true"
    || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;
}
function bbRunPageTransition(fromView, toView, update) {
  const root = document.documentElement;
  const fromKey = fromView === "vehicle" ? "home" : fromView;
  const toKey = toView === "vehicle" ? "home" : toView;
  if (fromKey && fromKey !== "kaart") bbScrollByView[fromKey] = window.scrollY;
  const apply = () => {
    update();
    const y = toKey === "kaart" || fromKey === toKey ? 0 : (bbScrollByView[toKey] || 0);
    window.scrollTo({ top: y, left: 0, behavior: "instant" });
  };
  if (fromKey === toKey) { apply(); return; }
  root.dataset.bbNavDir = bbTabIndex(toKey) >= bbTabIndex(fromKey) ? "forward" : "back";
  const canAnimate = bbIsPhoneLayout() && !bbPrefersReducedMotion() && typeof document.startViewTransition === "function" && !document.hidden;
  if (!canAnimate) { apply(); return; }
  root.classList.add("bb-vt");
  try {
    const transition = document.startViewTransition(apply);
    transition.finished.catch(() => {}).finally(() => root.classList.remove("bb-vt"));
  } catch (_) {
    root.classList.remove("bb-vt");
    apply();
  }
}
if ("scrollRestoration" in window.history) window.history.scrollRestoration = "manual";

function clearTransitLinkParameter(name) {
  const url = new URL(window.location.href);
  if (!url.searchParams.has(name)) return;
  url.searchParams.delete(name);
  window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
}

function isMobileMenuOverlay() {
  return false;
}

function syncFavoritesMenuPlacement() {
  if (!favoritesBackdropEl || !routePageOutletEl) return;
  const destination = isMobileMenuOverlay() ? document.body : routePageOutletEl;
  if (favoritesBackdropEl.parentElement !== destination) {
    destination.append(favoritesBackdropEl);
  }
}

function syncRoutePageBodyState(view = currentPageView) {
  document.body.dataset.pageView = view;
  document.body.classList.toggle(
    "route-page-open",
    view !== "home" && view !== "vehicle"
  );
}

function goBackFromRoutePage() {
  if (window.history.state?.bbRoute) {
    window.history.back();
    return;
  }
  navigateToPage("home");
}

function setCurrentPageView(view) {
  if (view !== "lijn" && lineSearchModalEl && !lineSearchModalEl.hidden) resetLineSearchPage();
  currentPageView = view;
  const pageElements = [halteSearchModalEl, lineSearchModalEl, favoritesBackdropEl];
  pageElements.forEach((pageEl) => {
    if (!pageEl) return;
    const isActive = pageEl.dataset.routeView === view || (pageEl === favoritesBackdropEl && isMenuLikeView(view));
    if (!isActive && pageEl.contains(document.activeElement)) document.activeElement.blur();
    pageEl.hidden = !isActive;
    pageEl.setAttribute("aria-hidden", String(!isActive));
  });
  const navButtonsByView = {
    home: navHomeBtn,
    kaart: document.getElementById("navMapBtn"),
    halte: navHalteBtn,
    lijn: navLineBtn,
    menu: navMoreBtn
  };
  Object.entries(navButtonsByView).forEach(([navView, buttonEl]) => {
    if (navView === view || (navView === "menu" && view === "settings")) buttonEl?.setAttribute("aria-current", "page");
    else buttonEl?.removeAttribute("aria-current");
  });
  setFavoritesPanel(isMenuLikeView(view));
  if (isMenuLikeView(view)) renderPhotoWidgetChoices();
  if (isMenuLikeView(view)) window.scrollTo({ top: 0 });
  syncRoutePageBodyState(view);
  updateDocumentTitle("");
}

function initializeRouteHistory() {
  if (injectedInitialHomeHistoryState) return;
  injectedInitialHomeHistoryState = true;
  const routeState = getRouteStateFromLocation();
  if (routeState.view === "home") {
    updateUrlState("replace");
    return;
  }

  routeNavigationLocked = true;
  const currentUrl = buildUrlForRouteState(routeState);
  const homeState = { bbRoute: true, view: "home", bus: "", compare: "" };
  window.history.replaceState(homeState, "", buildUrlForRouteState(homeState));
  window.history.pushState({
    bbRoute: true,
    view: routeState.view,
    bus: routeState.bus,
    compare: routeState.compare
  }, "", currentUrl);
}

let leafletLoadPromise = null;
let busIcon = null;
let homeGtfsCanvasLayerClass = null;
let androidViewportSyncInitialized = false;
let androidKeyboardFocusHandle = 0;
let hasStoredSettings = false;
let pageLoadingActive = false;

let settings = {
  intervalMs: 10000,
  homeMapRefreshIntervalSec: 30,
  theme: "auto",
  colorTheme: "classic",
  language: "nl",
  timeFormat: "24h",
  textScale: "normal",
  highContrast: false,
  reduceMotion: false,
  showHomeRealtimeMap: true,
  showFavoriteWidget: false,
  showPhotoWidget: false,
  photoWidgetChoices: [],
  hasCompletedOnboarding: false
};
const HALTE_CODE_REGEX = /^[1-5]\d{5}$/;
const HALTE_SEARCH_LIMIT = 8;
let halteSearchRequestToken = 0;
let lineSearchRequestToken = 0;
let lineSearchSuggestionToken = 0;
let lineSearchRouteIndex = null;
let lineSearchMaps = [];
let lineSearchMapObserver = null;
let lineSearchRefreshHandle = null;
let lineSearchRefreshing = false;
let photoWidgetVehicleCache = null;
let halteSearchIndex = null;
const halteSearchCache = new Map();

const translationsConfig = window.BB_TRANSLATIONS || {};
const i18n = translationsConfig.i18n || { nl: {} };
const localWordLabels = translationsConfig.localWordLabels || {};
const vehicleFieldLabels = translationsConfig.vehicleFieldLabels || {};
const localeMap = translationsConfig.localeMap || { nl: "nl-NL" };
const delayLexicon = translationsConfig.delayLexicon || {};

const DEFAULT_LANG = "nl";
const FALLBACK_LANG = "en";
const ALLOWED_LANGUAGES = ["nl", "fr", "en", "de", "pl", "es", "ru"];
const ALLOWED_COLOR_THEMES = ["classic", "blue", "green", "yellow", "orange", "red", "purple", "gta6"];
const ALLOWED_UPDATE_INTERVALS = [10000, 15000, 30000];
const ALLOWED_TEXT_SCALES = ["normal", "large", "largest"];
const REQUEST_TIMEOUT_MS = 12000;
const REALTIME_FETCH_TIMEOUT_MS = 10000;
const REALTIME_FEED_CACHE_MS = 9000;
const REALTIME_ROUTE_TRAIL_MAX_POINTS = 20;
const REALTIME_MAP_RECENTER_MIN_DISTANCE_METERS = 120;
const REALTIME_MAP_RECENTER_MIN_INTERVAL_MS = 15000;
const VEHICLE_DISPLAY_FIELD_MAP = {
  vehicle_id: "Voertuignummer",
  bus: "Type",
  tram: "Type",
  license_plate: "Nummerplaat",
  id_date: "In dienst",
  ud_date: "Uit dienst",
  nickname: "Bijnaam",
  yearbuilt: "Bouwjaar",
  owner: "Eigenaar",
  spotted: "Gespot?",
  service_area: "Werkgebied",
  specs: "Specificaties",
  hansea_id: "Hansea nummer",
  intern_id: "Intern nummer",
  vin: "VIN",
  "hide-vin": "hide-vin",
  old_vehicle_id: "Oude voertuignummers",
  old_license_plate: "Oude nummerplaten",
  operator: "Vervoersmaatschappij",
  notes: "Opmerkingen"
};
const VEHICLE_FIELD_TRANSLATION_FALLBACKS = {
  voertuignummer: {
    nl: "Voertuignummer",
    fr: "Numero de vehicule",
    en: "Vehicle number",
    de: "Fahrzeugnummer",
    pl: "Numer pojazdu",
    es: "Numero de vehiculo",
    ru: "\u041d\u043e\u043c\u0435\u0440 \u0442\u0440\u0430\u043d\u0441\u043f\u043e\u0440\u0442\u0430"
  },
  bijnaam: {
    nl: "Bijnaam",
    fr: "Surnom",
    en: "Nickname",
    de: "Spitzname",
    pl: "Pseudonim",
    es: "Apodo",
    ru: "Прозвище"
  },
  bouwjaar: {
    nl: "Bouwjaar",
    fr: "Année de construction",
    en: "Year built",
    de: "Baujahr",
    pl: "Rok produkcji",
    es: "Año de fabricación",
    ru: "Год выпуска"
  },
  werkgebied: {
    nl: "Werkgebied",
    fr: "Zone de service",
    en: "Service area",
    de: "Einsatzgebiet",
    pl: "Obszar obsługi",
    es: "Área de servicio",
    ru: "Зона обслуживания"
  },
  specificaties: {
    nl: "Specificaties",
    fr: "Spécifications",
    en: "Specifications",
    de: "Spezifikationen",
    pl: "Specyfikacje",
    es: "Especificaciones",
    ru: "Технические характеристики"
  },
  "gespot?": {
    nl: "Gespot?",
    fr: "Repere ?",
    en: "Spotted?",
    de: "Gesichtet?",
    pl: "Zauwazony?",
    es: "Visto?",
    ru: "\u0417\u0430\u043c\u0435\u0447\u0435\u043d?"
  },
  "intern nummer": {
    nl: "Intern nummer",
    fr: "Numero interne",
    en: "Internal number",
    de: "Interne Nummer",
    pl: "Numer wewnetrzny",
    es: "Numero interno",
    ru: "\u0412\u043d\u0443\u0442\u0440\u0435\u043d\u043d\u0438\u0439 \u043d\u043e\u043c\u0435\u0440"
  },
  vin: {
    nl: "VIN",
    fr: "VIN",
    en: "VIN",
    de: "FIN",
    pl: "VIN",
    es: "VIN",
    ru: "VIN"
  },
  opmerkingen: {
    nl: "Opmerkingen",
    fr: "Remarques",
    en: "Notes",
    de: "Notizen",
    pl: "Uwagi",
    es: "Notas",
    ru: "\u0417\u0430\u043c\u0435\u0442\u043a\u0438"
  }
};

function normalizeUpdateIntervalMs(intervalMs) {
  const value = Number(intervalMs);
  return ALLOWED_UPDATE_INTERVALS.includes(value) ? value : 10000;
}

function normalizeHomeMapRefreshIntervalSec(intervalSec) {
  const value = Number(intervalSec);
  if (!ALLOWED_HOME_MAP_REFRESH_INTERVALS_SEC.includes(value)) return isIosPlatform ? 60 : 30;
  return isIosPlatform ? Math.max(value, 60) : value;
}

function normalizeTextScale(textScale) {
  return ALLOWED_TEXT_SCALES.includes(textScale) ? textScale : "normal";
}

async function fetchWithTimeout(url, options = {}, timeoutMs = REQUEST_TIMEOUT_MS) {
  const controller = new AbortController();
  const timeoutHandle = setTimeout(() => controller.abort("timeout"), timeoutMs);

  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
    if (!response.ok) {
      const error = new Error(`HTTP ${response.status} voor ${url}`);
      const headerCode = response.headers.get("X-Photo-Upload-Error");
      const payload = await response.json().catch(() => null);
      error.photoUploadError = headerCode || (
        payload && typeof payload.error === "string" ? payload.error : ""
      );
      throw error;
    }
    return response;
  } catch (error) {
    if (error?.name === "AbortError") {
      throw new Error(`Timeout na ${timeoutMs}ms voor ${url}`);
    }
    throw error;
  } finally {
    clearTimeout(timeoutHandle);
  }
}

function openExternalUrl(url, options = {}) {
  const {
    preferSameTab = false,
    forceSameTab = false
  } = options;
  const targetUrl = String(url || "").trim();
  if (!targetUrl) return false;

  const shouldUseSameTab =
    forceSameTab ||
    (preferSameTab && (
      isTouchPlatform() ||
      isStandaloneDisplayMode() ||
      isAndroidWebView
    ));

  if (shouldUseSameTab) {
    window.location.assign(targetUrl);
    return true;
  }

  const openedWindow = window.open(targetUrl, "_blank", "noopener,noreferrer");
  if (openedWindow && typeof openedWindow.focus === "function") {
    try {
      openedWindow.focus();
    } catch (_) {
      // Ignore focus errors from strict browser contexts.
    }
    return true;
  }

  window.location.assign(targetUrl);
  return true;
}

function translateKey(key, language = settings.language) {
  return (
    i18n[language]?.[key] ??
    i18n[FALLBACK_LANG]?.[key] ??
    i18n[DEFAULT_LANG]?.[key] ??
    key
  );
}

const t = (key) => translateKey(key);
const localWord = (key) =>
  localWordLabels[key]?.[settings.language] ??
  localWordLabels[key]?.[FALLBACK_LANG] ??
  localWordLabels[key]?.[DEFAULT_LANG] ??
  key;

function normalizeFieldKey(key) {
  return (key || "")
    .toString()
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function translateVehicleFieldLabel(key) {
  const normalized = normalizeFieldKey(key);
  return (
    VEHICLE_FIELD_TRANSLATION_FALLBACKS[normalized]?.[settings.language] ||
    VEHICLE_FIELD_TRANSLATION_FALLBACKS[normalized]?.[FALLBACK_LANG] ||
    VEHICLE_FIELD_TRANSLATION_FALLBACKS[normalized]?.[DEFAULT_LANG] ||
    vehicleFieldLabels[settings.language]?.[normalized] ||
    vehicleFieldLabels[FALLBACK_LANG]?.[normalized] ||
    vehicleFieldLabels[DEFAULT_LANG]?.[normalized] ||
    key
  );
}

const localeForLanguage = (lang) => localeMap[lang] || localeMap[FALLBACK_LANG] || localeMap[DEFAULT_LANG] || "nl-NL";

function formatTimeForUi(date, options = {}) {
  const hasExplicitFields = ["hour", "minute", "second", "dateStyle", "timeStyle", "year", "month", "day", "weekday"]
    .some((key) => options[key] !== undefined);
  return new Intl.DateTimeFormat(localeForLanguage(settings.language), {
    ...(hasExplicitFields ? {} : { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
    ...options,
    hour12: settings.timeFormat === "12h"
  }).format(date);
}

function escapeHtml(value) {
  return (value ?? "")
    .toString()
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function translateTemplate(key, fallback) {
  const translated = t(key);
  return translated === key ? fallback : translated;
}

function fillTemplate(template, id) {
  return template.includes("{id}") ? template.replace("{id}", id) : `${template} ${id}`;
}

function getLabel(key, fallback) {
  const translated = t(key);
  return translated === key ? fallback : translated;
}

function fillNamedTemplate(template, values = {}) {
  return String(template || "").replace(/\{(\w+)\}/g, (match, key) => {
    const value = values[key];
    return value == null ? match : String(value);
  });
}

function formatYearTemplate(key, fallback, year = new Date().getFullYear()) {
  const template = getLabel(key, fallback);
  return template.includes("{year}") ? template.replace("{year}", String(year)) : `${template} ${year}`;
}

function updateCopyrightText() {
  const year = new Date().getFullYear();
  if (currentYearEl) currentYearEl.textContent = String(year);
  const copyrightTextEl = document.getElementById("copyrightText");
  if (copyrightTextEl) {
    copyrightTextEl.textContent = formatYearTemplate("copyrightFooter", "© Busspotter 95, 2023–{year}", year);
  }
}

function normalizeSearchText(value) {
  return (value || "")
    .toString()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/"/g, "")
    .trim();
}

function formatInfoTimestamp(timestamp) {
  if (!timestamp) return getLabel("notLoadedYet", "Nog niet geladen");
  return formatTimeForUi(new Date(timestamp), {
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit"
  });
}

function parseVehiclesSourceUpdatedAt(text = "") {
  const lines = text.split(/\r?\n/).slice(0, 8);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed.startsWith("#")) continue;
    const rawValue = trimmed.slice(1).trim();
    if (!rawValue) continue;

    const isoMatch = rawValue.match(/\b(\d{4}-\d{2}-\d{2})\b/);
    const slashMatch = rawValue.match(/\b(\d{4}\/\d{2}\/\d{2})\b/);
    const dottedMatch = rawValue.match(/\b(\d{2}[./-]\d{2}[./-]\d{4})\b/);
    const detectedValue = isoMatch?.[1] || slashMatch?.[1] || dottedMatch?.[1] || rawValue;
    const formatted = formatDateForUi(detectedValue, {
      day: "numeric",
      month: "long",
      year: "numeric"
    });
    if (formatted && formatted !== detectedValue) return formatted;
  }
  return "";
}

function showInfoModal() {
  if (!infoModalEl || !infoModalBodyEl) return;
  renderInfoModalContent();
  openOverlayModal(infoModalEl, { focusTarget: infoModalCloseBtn });

  void Promise.all([
    laadVoertuigen(),
    fetchRealtimeFeed().catch((error) => {
      console.warn("Realtime status voor site-info kon niet worden opgehaald", error);
      return null;
    })
  ]).then(renderInfoModalContent);
}

const INFO_ICONS = {
  version: '<path class="fi" d="M12 3 4 7v10l8 4 8-4V7z"/><path d="m4 7 8 4 8-4M12 11v10"/>',
  vehicles: '<rect class="fi" x="4" y="3.5" width="16" height="14" rx="3"/><path d="M4 11h16M8 17.5V20M16 17.5V20"/><circle cx="8" cy="14.3" r="0.8"/><circle cx="16" cy="14.3" r="0.8"/>',
  realtime: '<circle cx="12" cy="12" r="2"/><path d="M16.2 7.8a6 6 0 0 1 0 8.4M7.8 16.2a6 6 0 0 1 0-8.4M19.1 4.9a10 10 0 0 1 0 14.2M4.9 19.1a10 10 0 0 1 0-14.2"/>',
  code: '<path d="m8 8-4 4 4 4M16 8l4 4-4 4M13.5 5l-3 14"/>',
  heart: '<path class="fi" d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z"/>',
  arrow: '<path d="M7 17 17 7M9 7h8v8"/>'
};

function renderInfoModalContent() {
  if (!infoModalBodyEl) return;
  const icon = (name) => `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">${INFO_ICONS[name]}</svg>`;
  const row = ({ iconName, label, value, href }) => {
    const tag = href ? "a" : "div";
    const linkAttrs = href ? ` href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer"` : "";
    return `<${tag} class="bb-info-row${href ? " is-link" : ""}"${linkAttrs}>
      <span class="bb-set-icon">${icon(iconName)}</span>
      <span class="bb-info-text"><span class="bb-info-label">${escapeHtml(label)}</span><strong class="bb-info-value">${escapeHtml(value)}</strong></span>
      ${href ? `<span class="bb-info-arrow">${icon("arrow")}</span>` : ""}
    </${tag}>`;
  };
  const groups = [
    {
      title: getLabel("infoGroupData", "Versie en gegevens"),
      rows: [
        { iconName: "version", label: getLabel("infoWebsiteVersion", "Websiteversie"), value: APP_VERSION },
        { iconName: "vehicles", label: getLabel("infoVehicles", "Voertuigen"), value: vehiclesSourceUpdatedAt || getLabel("notLoadedYet", "Nog niet geladen") },
        { iconName: "realtime", label: getLabel("infoRealtimeApi", "Realtime API"), value: formatInfoTimestamp(dataLoadTimestamps.realtime) }
      ]
    },
    {
      title: getLabel("infoGroupProject", "Project"),
      rows: [
        { iconName: "code", label: getLabel("infoGithubProject", "Dit project op GitHub"), value: "SALAJEV/BUSBIB", href: "https://github.com/SALAJEV/BUSBIB" },
        { iconName: "heart", label: getLabel("donationLabel", "Steun BUSBIB"), value: getLabel("donationPrompt", "Vind je BUSBIB handig? Een kleine vrijwillige donatie is welkom."), href: "https://www.buymeacoffee.com/anzor" }
      ]
    }
  ];
  infoModalBodyEl.innerHTML = groups.map((group) => `
    <section class="bb-info-group">
      <h4 class="bb-photo-side-title">${escapeHtml(group.title)}</h4>
      <div class="bb-set-list">${group.rows.map(row).join("")}</div>
    </section>`).join("");
}

function hideInfoModal() {
  closeOverlayModal(infoModalEl);
}

function renderInstallGuideModalContent() {
  if (!installGuideBodyEl) return;
  const steps = [
    getLabel("installGuideStep1", "Open deze site in Safari."),
    getLabel("installGuideStep2", "Tik onderaan op 'Deel'."),
    getLabel("installGuideStep3", "Scroll in het deelmenu en kies 'Zet op beginscherm'."),
    getLabel("installGuideStep4", "Tik rechtsboven op 'Voeg toe'.")
  ];
  const note = getLabel("installGuideNote", "Gebruik je een andere browser op iPhone? Open deze pagina dan eerst in Safari.");
  installGuideBodyEl.innerHTML = `
    <div class="install-guide-copy">
      <ol class="install-guide-steps">
        ${steps.map((step) => `<li>${escapeHtml(step)}</li>`).join("")}
      </ol>
      <p class="install-guide-note">${escapeHtml(note)}</p>
    </div>
  `;
}

function showInstallGuideModal() {
  if (!installGuideModalEl) {
    void showAppAlert(getLabel("iosHint", "Op iPhone/iPad: tik op 'Deel' en kies 'Zet op beginscherm'."));
    return;
  }
  renderInstallGuideModalContent();
  openOverlayModal(installGuideModalEl, { focusTarget: installGuideCloseBtn });
}

function hideInstallGuideModal() {
  closeOverlayModal(installGuideModalEl);
}

// ===== Eerste bezoek: welkomstvenster in twee schermen =====
let firstRunScreen = 1;

function getOnboardEl(id) {
  return document.getElementById(id);
}

function showFirstRunSetupModal() {
  if (!firstRunModalEl) return;
  setFirstRunScreen(1, false);
  syncFirstRunSetupControls();
  renderFirstRunCopy();
  const obCard = firstRunModalEl.querySelector(".bb-ob-card");
  obCard?.setAttribute("tabindex", "-1");
  // Focus op de kaart zelf: geen focusring op een knop bij het openen.
  openOverlayModal(firstRunModalEl, {
    focusTarget: obCard || getOnboardEl("obPrimaryBtn"),
    closeMenu: false
  });
}

function hideFirstRunSetupModal() {
  closeOverlayModal(firstRunModalEl, { restoreFocus: false });
}

function setFirstRunScreen(screen, moveFocus = true) {
  firstRunScreen = screen === 2 ? 2 : 1;
  const card = firstRunModalEl?.querySelector(".bb-ob-card");
  if (card) card.dataset.obStep = String(firstRunScreen);
  firstRunModalEl?.querySelectorAll("[data-ob-screen]").forEach((panel) => {
    panel.hidden = panel.getAttribute("data-ob-screen") !== String(firstRunScreen);
  });
  firstRunModalEl?.querySelectorAll(".bb-ob-dot").forEach((dot, index) => {
    dot.classList.toggle("is-active", index === firstRunScreen - 1);
    dot.classList.toggle("is-done", index < firstRunScreen - 1);
  });
  renderFirstRunCopy();
  if (moveFocus) {
    const target = firstRunScreen === 2
      ? firstRunModalEl?.querySelector('[data-ob-theme][aria-pressed="true"]')
      : getOnboardEl("obPrimaryBtn");
    target?.focus({ preventScroll: true });
  }
  firstRunModalEl?.querySelector(".bb-ob-main")?.scrollTo?.({ top: 0 });
}

function renderFirstRunCopy() {
  if (!firstRunModalEl) return;
  const setText = (id, value) => {
    const element = getOnboardEl(id);
    if (element) element.textContent = value;
  };
  setText("obVisualKicker", getLabel("brandSloganDatabase", "De databank van het openbaar vervoer"));
  setText("obVisualSlogan", getLabel("brandSlogan", "Elk voertuig. Elk verhaal."));
  setText("obStepLabel", fillNamedTemplate(t("firstRunStepOf"), { step: firstRunScreen, total: 2 }));
  setText("obKicker", getLabel("splashWelcomeTo", "Welkom bij"));
  setText("obIntro", getLabel("obIntro", "Zoek bussen en trams op, volg ze live en ontdek hun verhaal."));
  setText("obFeat1Title", getLabel("obFeat1Title", "Zoek elk voertuig"));
  setText("obFeat1Text", getLabel("obFeat1Text", "Op voertuignummer, nummerplaat of intern nummer."));
  setText("obFeat2Title", getLabel("obFeat2Title", "Live op de kaart"));
  setText("obFeat2Text", getLabel("obFeat2Text", "Zie waar bussen en trams nu rijden."));
  setText("obFeat3Title", getLabel("obFeat3Title", "Foto's en geschiedenis"));
  setText("obFeat3Text", getLabel("obFeat3Text", "Gegevens, foto's en vroegere nummers per voertuig."));
  setText("obLanguageLabel", t("language"));
  setText("obTitle2", getLabel("obTitle2", "Maak BUSBIB van jou"));
  setText("obSummary2", getLabel("obSummary2", "Kies hoe de site eruitziet. Je kan dit later altijd wijzigen in het menu."));
  setText("obThemeLabel", t("theme"));
  setText("obThemeAuto", t("themeAuto"));
  setText("obThemeLight", t("themeLight"));
  setText("obThemeDark", t("themeDark"));
  setText("obColorLabel", t("colorTheme"));
  const colorKeys = { classic: "colorClassic", blue: "colorBlue", green: "colorGreen", yellow: "colorYellow", orange: "colorOrange", red: "colorRed", purple: "colorPurple", gta6: "colorGta6" };
  firstRunModalEl.querySelectorAll("[data-ob-color-name]").forEach((element) => {
    const key = colorKeys[element.getAttribute("data-ob-color-name")];
    element.textContent = key ? t(key) : "";
  });
  firstRunModalEl.querySelectorAll("[data-ob-color]").forEach((button) => {
    const key = colorKeys[button.getAttribute("data-ob-color")];
    if (key) {
      button.setAttribute("aria-label", t(key));
      button.setAttribute("title", t(key));
    }
  });
  setText("obColorCurrent", t(colorKeys[normalizeColorTheme(settings.colorTheme)] || "colorClassic"));
  setText("obTextLabel", textScaleLabelEl?.textContent || "Tekengrootte");
  const textOptions = textScaleSelect ? Array.from(textScaleSelect.options) : [];
  [["obTextNormal", "normal"], ["obTextLarge", "large"], ["obTextLargest", "largest"]].forEach(([id, value]) => {
    const option = textOptions.find((item) => item.value === value);
    if (option) setText(id, option.textContent);
  });
  setText("obMapLabel", showHomeRealtimeMapLabelEl?.textContent || "Realtime kaart op startscherm");
  setText("obMotionLabel", reduceMotionLabelEl?.textContent || "Minder beweging");
  setText("obContrastLabel", highContrastLabelEl?.textContent || "Hoog contrast");
  setText("obSecondaryBtn", firstRunScreen === 1 ? getLabel("obStartNow", "Meteen starten") : t("back"));
  setText("obPrimaryText", firstRunScreen === 1 ? getLabel("obCustomize", "Instellen") : getLabel("firstRunConfirm", "BUSBIB starten"));
  getOnboardEl("obPrimaryBtn")?.classList.toggle("is-final", firstRunScreen === 2);
}

function completeFirstRunSetup() {
  settings.hasCompletedOnboarding = true;
  window.settings = settings;
  syncPrimarySettingsControls();
  applyTheme(settings.theme);
  applyColorTheme(settings.colorTheme);
  applyAccessibilitySettings();
  applyTranslations();
  updateIntervalMs = settings.intervalMs;
  restartRealtimeRefresh();
  setHomeGtfsMapVisible(getCurrentRouteState().view === "home");
  restartHomeGtfsMapRefresh();
  if (settings.showHomeRealtimeMap && !homeGtfsMapStarted) {
    homeGtfsMapStarted = true;
    void refreshHomeGtfsMap({ force: true });
  }
  saveSettings();
  hideFirstRunSetupModal();
  window.setTimeout(() => focusHomeSearchOnOpen(), 260);
}

function applyFirstRunChange(changes = {}) {
  Object.assign(settings, changes);
  settings.language = normalizeLanguage(settings.language);
  settings.theme = normalizeTheme(settings.theme);
  settings.colorTheme = normalizeColorTheme(settings.colorTheme);
  settings.textScale = normalizeTextScale(settings.textScale);
  window.settings = settings;
  syncPrimarySettingsControls();
  applyTheme(settings.theme);
  applyColorTheme(settings.colorTheme);
  applyAccessibilitySettings();
  if ("language" in changes) applyTranslations();
  syncFirstRunSetupControls();
  renderFirstRunCopy();
}

function resolveAppDialog(result = false) {
  const resolve = appDialogResolve;
  appDialogResolve = null;
  if (typeof resolve === "function") resolve(result);
}

function closeAppDialog(result = false, options = {}) {
  if (!appDialogModalEl) {
    resolveAppDialog(result);
    return;
  }
  if (appDialogModalEl.hidden) {
    resolveAppDialog(result);
    return;
  }
  closeOverlayModal(appDialogModalEl, {
    restoreFocus: options.restoreFocus ?? true,
    onAfterClose: () => resolveAppDialog(result)
  });
}

function showAppDialog(options = {}) {
  const {
    kind = "alert",
    title = getLabel(kind === "confirm" ? "dialogConfirmTitle" : "dialogInfoTitle", kind === "confirm" ? "Bevestiging" : "Melding"),
    message = "",
    confirmLabel = getLabel("dialogOk", "OK"),
    cancelLabel = getLabel("cancel", "Annuleren")
  } = options;

  if (!appDialogModalEl || !appDialogTitleEl || !appDialogMessageEl || !appDialogConfirmBtn || !appDialogCancelBtn) {
    if (kind === "confirm") return Promise.resolve(window.confirm(message));
    window.alert(message);
    return Promise.resolve(true);
  }

  if (appDialogResolve) resolveAppDialog(false);
  if (!appDialogModalEl.hidden) {
    closeOverlayModal(appDialogModalEl, { restoreFocus: false });
  }

  if (appDialogCardEl) appDialogCardEl.dataset.dialogKind = kind;
  appDialogTitleEl.textContent = title;
  appDialogMessageEl.textContent = message;
  appDialogCancelBtn.hidden = kind !== "confirm";
  appDialogCancelBtn.textContent = cancelLabel;
  appDialogConfirmBtn.textContent = confirmLabel;

  return new Promise((resolve) => {
    appDialogResolve = resolve;
    openOverlayModal(appDialogModalEl, {
      focusTarget: appDialogConfirmBtn
    });
  });
}

function showAppAlert(message, options = {}) {
  return showAppDialog({
    kind: "alert",
    message,
    ...options
  });
}

function showAppConfirm(message, options = {}) {
  return showAppDialog({
    kind: "confirm",
    message,
    ...options
  });
}

function prepareHalteSearchPage() {
  if (!halteSearchModalEl) return;
  halteSearchRequestToken += 1;
  setHalteStatus("");
  clearHalteSearchResults();
  void laadStops().catch((error) => {
    console.warn("Haltes vooraf laden mislukt", error);
  });
}

function showHalteSearchModal() {
  navigateToPage("halte");
}

function hideHalteSearchModal() {
  halteSearchRequestToken += 1;
  if (haltecodeInputEl) haltecodeInputEl.value = "";
  setHalteStatus("");
  clearHalteSearchResults();
  if (currentPageView === "halte") goBackFromRoutePage();
}

function setLineSearchStatus(message, isError = false) {
  if (!lineSearchStatusEl) return;
  lineSearchStatusEl.textContent = message;
  lineSearchStatusEl.classList.toggle("is-error", isError);
}

function clearLineSearchSuggestions() {
  lineSearchSuggestionToken += 1;
  if (!lineSearchSuggestionsEl) return;
  lineSearchSuggestionsEl.replaceChildren();
  lineSearchSuggestionsEl.hidden = true;
}

function prepareLineSearchPage() {
  if (!lineSearchModalEl) return;
  lineSearchRequestToken += 1;
  if (lineSearchInputEl) lineSearchInputEl.value = "";
  if (lineSearchSubmitBtn) lineSearchSubmitBtn.disabled = false;
  clearLineSearchSuggestions();
  clearLineSearchResults();
  setLineSearchStatus("");
}

function showLineSearchModal() {
  navigateToPage("lijn");
}

function resetLineSearchPage() {
  lineSearchRequestToken += 1;
  if (lineSearchInputEl) lineSearchInputEl.value = "";
  if (lineSearchSubmitBtn) lineSearchSubmitBtn.disabled = false;
  clearLineSearchSuggestions();
  clearLineSearchResults();
  setLineSearchStatus("");
}

function hideLineSearchModal() {
  resetLineSearchPage();
  if (currentPageView === "lijn") goBackFromRoutePage();
}

function getLineSearchTerms(query) {
  const genericStopTerms = new Set(["station", "halte", "haltestelle", "stop", "gare", "bahnhof", "busstation"]);
  return normalizeSearchText(query)
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter((term) => term.length > 1 && !genericStopTerms.has(term));
}

function getLineSearchRouteIndex() {
  if (lineSearchRouteIndex) return lineSearchRouteIndex;
  const tripHeadsignsByRoute = new Map();
  trips.forEach((trip) => {
    const routeId = normalizeLookup(trip.route_id);
    const headsign = normalizeSearchText(trip.trip_headsign);
    if (!routeId || !headsign) return;
    if (!tripHeadsignsByRoute.has(routeId)) tripHeadsignsByRoute.set(routeId, new Set());
    tripHeadsignsByRoute.get(routeId).add(headsign);
  });

  lineSearchRouteIndex = routes.map((route) => {
    const routeId = normalizeLookup(route.route_id);
    const fields = [
      route.route_short_name,
      route.route_long_name,
      route.route_id,
      ...(tripHeadsignsByRoute.get(routeId) || [])
    ].map(normalizeSearchText).filter(Boolean);
    return {
      route,
      fields,
      searchText: fields.join(" ")
    };
  });
  return lineSearchRouteIndex;
}

function findLineSearchRoutes(query, { limit = 30 } = {}) {
  const normalizedQuery = normalizeSearchText(query);
  if (!normalizedQuery) return [];
  const words = normalizedQuery.replace(/[^a-z0-9]+/g, " ").trim().split(/\s+/).filter(Boolean);
  const hasLineNumber = /^\d+[a-z]?$/.test(words[0] || "");
  const lineNumber = hasLineNumber ? words[0] : "";
  const terms = getLineSearchTerms(hasLineNumber ? words.slice(1).join(" ") : query);
  if (!hasLineNumber && !terms.length) return [];

  return getLineSearchRouteIndex()
    .map(({ route, fields, searchText }) => {
      if (/^\d{5}$/.test(normalizedQuery) && words.length === 1) {
        const routeId = normalizeLookup(route.route_id);
        return routeId === normalizedQuery || normalizeLookup(getRouteKey(routeId)) === normalizedQuery
          ? { route, score: 0 }
          : null;
      }
      // 4 cijfers = lijncode (beide richtingen), 5de cijfer = richting
      if (/^\d{4}$/.test(normalizedQuery) && words.length === 1) {
        const routeId = normalizeLookup(route.route_id);
        if (/^\d{5}$/.test(getRouteKey(routeId)) && getRouteKey(routeId).slice(0, 4) === normalizedQuery) return { route, score: 0 };
      }
      if (hasLineNumber) {
        const shortName = normalizeSearchText(route.route_short_name);
        if (shortName !== lineNumber) return null;
        const destinationText = fields.filter((field) => field !== shortName).join(" ");
        return terms.every((term) => destinationText.includes(term)) ? { route, score: 0 } : null;
      }
      let score = fields.includes(normalizedQuery) ? 0 : Number.POSITIVE_INFINITY;
      if (!Number.isFinite(score) && fields.some((field) => field.startsWith(normalizedQuery))) score = 1;
      const allTermsMatch = terms.every((term) => searchText.includes(term));
      if (!Number.isFinite(score) && allTermsMatch) score = 2;
      return Number.isFinite(score) ? { route, score } : null;
    })
    .filter(Boolean)
    .sort((left, right) =>
      left.score - right.score ||
      cleanText(left.route.route_short_name).localeCompare(cleanText(right.route.route_short_name), undefined, { numeric: true }) ||
      cleanText(left.route.route_id).localeCompare(cleanText(right.route.route_id))
    )
    .slice(0, limit)
    .map(({ route }) => route);
}

function getLineSearchBadgeMarkup(route, className = "line-badge") {
  const bgRaw = cleanText(route?.route_color).replace(/[^0-9a-fA-F]/g, "").slice(0, 6);
  const fgRaw = cleanText(route?.route_text_color).replace(/[^0-9a-fA-F]/g, "").slice(0, 6);
  const bg = bgRaw.length === 6 ? `#${bgRaw}` : "#2563eb";
  const fg = fgRaw.length === 6 ? `#${fgRaw}` : "#ffffff";
  const label = cleanText(route?.route_short_name) || cleanText(route?.route_id);
  return `<span class="${className}" style="--line-badge-bg:${bg};--line-badge-fg:${fg};">${escapeHtml(label)}</span>`;
}

function renderLineSearchSuggestions(routeMatches) {
  if (!lineSearchSuggestionsEl) return;
  const routeMarkup = routeMatches.length
    ? `<div class="line-search-suggestion-group"><span class="line-search-suggestion-heading">${escapeHtml(getLabel("lineSearchRoutesHeading", "Lijnen"))}</span>${routeMatches.map((route) => {
        const routeId = cleanText(route.route_id);
        const lineName = cleanText(route.route_short_name) || routeId;
        const routeName = cleanText(route.route_long_name);
        return `<button class="line-search-suggestion" type="button" role="option" data-line-suggestion-type="route" data-route-id="${escapeHtml(routeId)}">${getLineSearchBadgeMarkup(route)}<span class="line-search-suggestion-copy"><strong>${escapeHtml(routeName || lineName)}</strong><small>${escapeHtml(routeId)}</small></span></button>`;
      }).join("")}</div>`
    : "";
  lineSearchSuggestionsEl.innerHTML = routeMarkup;
  lineSearchSuggestionsEl.hidden = !routeMarkup;
}

async function updateLineSearchSuggestions() {
  const query = cleanText(lineSearchInputEl?.value);
  const suggestionToken = ++lineSearchSuggestionToken;
  if (!lineSearchSuggestionsEl) return;
  if (query.length < 2) {
    lineSearchSuggestionsEl.replaceChildren();
    lineSearchSuggestionsEl.hidden = true;
    setLineSearchStatus("");
    return;
  }

  await Promise.all([laadRoutes(), laadTrips(), laadStops()]);
  if (suggestionToken !== lineSearchSuggestionToken || !lineSearchModalEl || lineSearchModalEl.hidden) return;
  if (!routes.length) {
    lineSearchSuggestionsEl.replaceChildren();
    lineSearchSuggestionsEl.hidden = true;
    setLineSearchStatus(getLabel("lineSearchError", "Lijngegevens konden niet worden opgehaald. Probeer het later opnieuw."), true);
    return;
  }
  const routeMatches = findLineSearchRoutes(query, { limit: 8 });
  renderLineSearchSuggestions(routeMatches);
  if (routeMatches.length) {
    setLineSearchStatus("");
  } else {
    setLineSearchStatus(getLabel("lineSearchNoRoutes", "Geen lijnen gevonden die overeenkomen met je zoekopdracht."));
  }
}

async function showLineSearchRoute(route) {
  if (!route) return;
  if (!routeNavigationLocked && currentPageView === "lijn") {
    const url = new URL(window.location.href);
    url.searchParams.set("route", cleanText(route.route_id));
    window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
  }
  const requestToken = ++lineSearchRequestToken;
  clearLineSearchSuggestions();
  clearLineSearchResults();
  setLineSearchStatus(getLabel("lineSearchLoading", "Lijnen en actuele voertuigen worden geladen…"));
  if (lineSearchSubmitBtn) lineSearchSubmitBtn.disabled = true;
  try {
    await Promise.all([laadTrips(), laadVoertuigen()]);
    const realtimeData = await fetchRealtimeFeed({ force: true });
    if (requestToken !== lineSearchRequestToken) return;
    renderLineSearchResults([route], getRealtimeFeedDerivedData(realtimeData));
  } catch (error) {
    console.warn("Actuele voertuigen voor lijn laden mislukt", error);
    if (requestToken === lineSearchRequestToken) {
      renderLineSearchResults([route], { gpsEntityByVehicleId: new Map() }, { realtimeUnavailable: true });
      setLineSearchStatus(
        getLabel("lineSearchError", "Lijngegevens konden niet worden opgehaald. Probeer het later opnieuw."),
        true
      );
    }
  } finally {
    if (requestToken === lineSearchRequestToken && lineSearchSubmitBtn) {
      lineSearchSubmitBtn.disabled = false;
    }
  }
}

function getLineSearchActiveTrips(route, derivedData) {
  const targetRouteId = normalizeLookup(route?.route_id);
  const tripsByKey = new Map();
  if (!targetRouteId) return [];

  for (const [vehicleId, entity] of derivedData.gpsEntityByVehicleId) {
    const vehiclePayload = getEntityVehiclePayload(entity);
    if (!vehiclePayload) continue;

    const vehicleDescriptor = extractTripDescriptor(vehiclePayload);
    let tripUpdate = getTripUpdateForVehicleFromDerivedData(
      derivedData,
      vehicleId,
      vehicleDescriptor.tripId
    );
    if (!tripUpdate) {
      const entityId = cleanText(entity?.id || entity?.entityId || entity?.entity_id || "");
      tripUpdate = getTripUpdateForEntityIdFromDerivedData(derivedData, entityId);
    }
    const tripUpdateDescriptor = extractTripDescriptor(tripUpdate);
    const tripStopIds = getTripUpdateStopIds(tripUpdate);
    const tripId = pickFirstText(vehicleDescriptor.tripId, tripUpdateDescriptor.tripId);
    const routeHint = pickFirstText(vehicleDescriptor.routeId, tripUpdateDescriptor.routeId);
    const headsign = pickFirstText(vehicleDescriptor.headsign, tripUpdateDescriptor.headsign);
    const tripData =
      (tripId && tripsById.get(cleanText(tripId))) ||
      findTripData(routeHint, tripId, headsign);
    const resolvedRouteId = normalizeLookup(
      tripData?.route_id ||
      routeHint ||
      getRouteKeyFromTripId(tripId)
    );
    const resolvedRoute = findRouteDataByRouteId(resolvedRouteId, tripId);
    const matchedRouteId = normalizeLookup(resolvedRoute?.route_id || resolvedRouteId);
    if (
      matchedRouteId !== targetRouteId &&
      (!getRouteKey(matchedRouteId) || getRouteKey(matchedRouteId) !== getRouteKey(targetRouteId))
    ) {
      continue;
    }

    const destination = pickFirstText(
      tripData?.trip_headsign,
      headsign,
      tripData?.trip_short_name
    );
    const groupKey = tripId
      ? `trip:${cleanText(tripId)}`
      : `vehicle:${normalizeLookup(vehicleId)}`;
    let tripGroup = tripsByKey.get(groupKey);
    if (!tripGroup) {
      tripGroup = {
        tripId: cleanText(tripId),
        destination,
        stopIds: tripStopIds,
        vehicles: new Map()
      };
      tripsByKey.set(groupKey, tripGroup);
    } else {
      if (!tripGroup.destination && destination) tripGroup.destination = destination;
      if (tripStopIds.length > tripGroup.stopIds.length) tripGroup.stopIds = tripStopIds;
    }

    if (!tripGroup.vehicles.has(normalizeLookup(vehicleId))) {
      const vehicle = findVehicleFromGtfsVehicleId(vehicleId);
      const displayId = pickFirstText(
        vehicle ? getVehicleDisplayId(vehicle) : "",
        getVisibleVehicleId(vehicleId),
        vehicleId
      );
      tripGroup.vehicles.set(normalizeLookup(vehicleId), {
        id: cleanText(vehicleId),
        vehicle,
        displayId,
        position: getLineSearchVehiclePosition(vehiclePayload.position)
      });
    }
  }

  return Array.from(tripsByKey.values())
    .map((trip) => ({
      ...trip,
      vehicles: Array.from(trip.vehicles.values()).sort((left, right) =>
        left.displayId.localeCompare(right.displayId, undefined, { numeric: true })
      )
    }))
    .sort((left, right) =>
      left.destination.localeCompare(right.destination, undefined, { sensitivity: "base" }) ||
      left.tripId.localeCompare(right.tripId, undefined, { numeric: true })
    );
}

function getTripUpdateStopIds(tripUpdate) {
  const updates = tripUpdate?.stopTimeUpdate || tripUpdate?.stop_time_update;
  if (!Array.isArray(updates)) return [];
  const ordered = updates
    .map((update, index) => ({
      stopId: cleanText(update?.stopId || update?.stop_id || ""),
      sequence: Number(update?.stopSequence ?? update?.stop_sequence ?? index)
    }))
    .filter((item) => item.stopId)
    .sort((a, b) => (Number.isFinite(a.sequence) ? a.sequence : 0) - (Number.isFinite(b.sequence) ? b.sequence : 0));
  const seen = new Set();
  return ordered.map((item) => item.stopId).filter((id) => !seen.has(id) && seen.add(id));
}

// Traject per richting: neemt per bestemming de rit met de meeste bekende haltes.
function getLineRoutePaths(activeTrips) {
  const byDestination = new Map();
  for (const trip of activeTrips || []) {
    const key = normalizeLookup(trip.destination || trip.tripId || "");
    const current = byDestination.get(key);
    if (!current || (trip.stopIds?.length || 0) > (current.stopIds?.length || 0)) byDestination.set(key, trip);
  }
  const paths = [];
  for (const trip of byDestination.values()) {
    const stops = (trip.stopIds || [])
      .map((stopId) => {
        const stop = getStopByStopId(stopId);
        const latitude = Number(stop?.stop_lat);
        const longitude = Number(stop?.stop_lon);
        if (!stop || !Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
        return {
          id: cleanText(stop.stop_id || stopId),
          code: cleanText(stop.stop_code || ""),
          name: cleanText(stop.stop_name) || getLabel("unknownStop", "Onbekende halte"),
          latitude,
          longitude
        };
      })
      .filter(Boolean);
    if (stops.length >= 2) paths.push({ destination: trip.destination, stops });
  }
  return paths.sort((a, b) => b.stops.length - a.stops.length).slice(0, 2);
}

function buildLineRouteListMarkup(paths) {
  if (!paths.length) {
    return `<p class="bb-line-route-empty">${escapeHtml(getLabel("lineRouteUnavailable", "Het traject is pas zichtbaar als er een voertuig op deze lijn rijdt."))}</p>`;
  }
  return paths.map((path, index) => `
    <details class="bb-line-route"${index === 0 ? " open" : ""}>
      <summary>
        <span class="bb-line-route-dir">${escapeHtml(getLabel("lineRouteTowards", "Richting {destination}").replace("{destination}", path.destination || "-"))}</span>
        <span class="bb-line-route-count">${escapeHtml(getLabel("lineRouteStops", "{count} haltes").replace("{count}", String(path.stops.length)))}</span>
      </summary>
      <ol class="bb-line-route-stops">
        ${path.stops.map((stop) => `<li><button type="button" class="bb-line-route-stop" data-line-route-stop="${escapeHtml(stop.code || stop.id)}" data-lat="${stop.latitude}" data-lng="${stop.longitude}"><span class="bb-line-route-dot" aria-hidden="true"></span><span>${escapeHtml(stop.name)}</span></button></li>`).join("")}
      </ol>
    </details>
  `).join("");
}

function drawLineRouteOnMap(entry) {
  if (!entry.map || !window.L) return [];
  if (!entry.routeLayer) entry.routeLayer = window.L.layerGroup().addTo(entry.map);
  entry.routeLayer.clearLayers();
  const paths = getLineRoutePaths(entry.activeTrips);
  const colorRaw = cleanText(entry.route?.route_color || "").replace(/[^0-9a-fA-F]/g, "").slice(0, 6);
  const color = colorRaw.length === 6 ? `#${colorRaw}` : getComputedStyle(document.documentElement).getPropertyValue("--accent").trim() || "#2563eb";
  const bounds = [];
  paths.forEach((path, index) => {
    const latLngs = path.stops.map((stop) => [stop.latitude, stop.longitude]);
    bounds.push(...latLngs);
    window.L.polyline(latLngs, { color, weight: 5, opacity: index === 0 ? 0.85 : 0.5, dashArray: index === 0 ? null : "8 8", lineJoin: "round" }).addTo(entry.routeLayer);
    path.stops.forEach((stop, stopIndex) => {
      const isEnd = stopIndex === 0 || stopIndex === path.stops.length - 1;
      const popup = document.createElement("div");
      popup.className = "line-map-popup";
      const title = document.createElement("strong");
      title.textContent = stop.name;
      popup.append(title);
      const button = document.createElement("button");
      button.type = "button";
      button.className = "btn line-map-popup-button";
      button.textContent = getLabel("lineRouteDepartures", "Vertrekken bekijken");
      button.addEventListener("click", () => openLineRouteStop(stop.code || stop.id));
      popup.append(button);
      window.L.circleMarker([stop.latitude, stop.longitude], {
        radius: isEnd ? 6 : 4,
        color,
        weight: 2,
        fillColor: "#ffffff",
        fillOpacity: 1
      }).bindTooltip(stop.name, { direction: "top", offset: [0, -4] }).bindPopup(popup).addTo(entry.routeLayer);
    });
  });
  const listEl = entry.section?.querySelector(".bb-line-route-list");
  if (listEl) {
    const openStates = Array.from(listEl.querySelectorAll("details"), (el) => el.open);
    listEl.innerHTML = buildLineRouteListMarkup(paths);
    if (openStates.length) listEl.querySelectorAll("details").forEach((el, i) => { if (i < openStates.length) el.open = openStates[i]; });
  }
  return bounds;
}

function openLineRouteStop(code) {
  const value = cleanText(code);
  if (!value) return;
  if (haltecodeInputEl) haltecodeInputEl.value = value;
  navigateToPage("halte");
  window.setTimeout(() => openHalteRealtime(value), 0);
}

function getLineSearchVehiclePosition(position) {
  const lat = position?.latitude ?? position?.lat;
  const lng = position?.longitude ?? position?.lon ?? position?.lng;
  if (lat == null || lng == null || String(lat).trim() === "" || String(lng).trim() === "") return null;
  const latitude = Number(lat);
  const longitude = Number(lng);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude) ||
      Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
  const bearing = Number(position.bearing);
  return { latitude, longitude, bearing: Number.isFinite(bearing) ? bearing : 0 };
}

function clearLineSearchResults() {
  if (lineSearchRefreshHandle) clearInterval(lineSearchRefreshHandle);
  lineSearchRefreshHandle = null;
  lineSearchMapObserver?.disconnect();
  lineSearchMapObserver = null;
  for (const entry of lineSearchMaps) {
    if (entry.map) {
      closeMapFullscreen(entry.container);
      entry.map.remove();
    }
  }
  lineSearchMaps = [];
  lineSearchResultsEl?.replaceChildren();
}

function openLineSearchVehicle(vehicleId) {
  if (!vehicleId) return;
  resetLineSearchPage();
  setVehicleInputResolvedId(voertuigInput, "");
  voertuigInput.value = getVisibleVehicleId(vehicleId);
  void zoekAlles({ queryOverride: vehicleId, closeKeyboard: true, historyMode: "push" });
}

function updateLineSearchMapMarkers(entry, fit = false) {
  if (!entry.map || !entry.markers) return;
  entry.markers.clearLayers();
  const routeBounds = drawLineRouteOnMap(entry);
  const bounds = [...routeBounds];
  for (const trip of entry.activeTrips) {
    for (const vehicle of trip.vehicles) {
      if (!vehicle.position) continue;
      const { latitude, longitude, bearing } = vehicle.position;
      const position = [latitude, longitude];
      bounds.push(position);
      const icon = window.L.divIcon({
        className: "line-map-vehicle-icon",
        html: `<img src="${getThemeNavIconSrc()}" alt="" style="transform:rotate(${bearing}deg)">`,
        iconSize: [32, 32],
        iconAnchor: [16, 16]
      });
      const label = (vehicle.vehicle && getVehicleKind(vehicle.vehicle) === "tram"
        ? getLabel("lineSearchTram", "Tram {vehicle}")
        : getLabel("lineSearchVehicle", "Bus {vehicle}")).replace("{vehicle}", vehicle.displayId);
      const popup = document.createElement("div");
      popup.className = "line-map-popup";
      const title = document.createElement("strong");
      title.textContent = label;
      popup.append(title);
      if (trip.destination) {
        const destination = document.createElement("span");
        destination.textContent = trip.destination;
        popup.append(destination);
      }
      const button = document.createElement("button");
      button.type = "button";
      button.className = "btn line-map-popup-button";
      button.textContent = getLabel("lineMapOpenVehicle", "Bekijk voertuig");
      button.addEventListener("click", () => openLineSearchVehicle(vehicle.id));
      popup.append(button);
      window.L.marker(position, { icon, title: label, alt: label })
        .bindPopup(popup)
        .addTo(entry.markers);
    }
  }
  if (fit && bounds.length === 1) entry.map.setView(bounds[0], 14, { animate: false });
  else if (fit && bounds.length > 1) entry.map.fitBounds(bounds, { padding: [36, 36], maxZoom: 15, animate: false });
}

if (typeof document !== "undefined") document.addEventListener("click", (event) => {
  const stopButton = event.target.closest?.("[data-line-route-stop]");
  if (!stopButton) return;
  const section = stopButton.closest(".line-search-route");
  const entry = lineSearchMaps.find((item) => item.section === section);
  const lat = Number(stopButton.dataset.lat);
  const lng = Number(stopButton.dataset.lng);
  if (entry?.map && Number.isFinite(lat) && Number.isFinite(lng)) {
    entry.map.setView([lat, lng], 16, { animate: !settings.reduceMotion });
    entry.container.scrollIntoView({ behavior: settings.reduceMotion ? "auto" : "smooth", block: "center" });
    entry.routeLayer?.eachLayer((layer) => {
      const ll = layer.getLatLng?.();
      if (ll && Math.abs(ll.lat - lat) < 1e-7 && Math.abs(ll.lng - lng) < 1e-7) layer.openPopup();
    });
  } else {
    openLineRouteStop(stopButton.dataset.lineRouteStop);
  }
});

async function initLineSearchMap(entry) {
  if (entry.loading || entry.map) return;
  entry.loading = true;
  try {
    const L = await ensureLeafletLoaded();
    if (!lineSearchMaps.includes(entry)) return;
    entry.map = L.map(entry.container, {
      zoomControl: true,
      preferCanvas: true,
      ...getScrollFriendlyMapOptions()
    }).setView(HOME_GTFS_MAP_CENTER, HOME_GTFS_MAP_ZOOM);
    addPublicTransportTileLayer(entry.map);
    addCurrentLocationControl(entry.map);
    addMapFullscreenControl(entry.map);
    entry.markers = L.layerGroup().addTo(entry.map);
    updateLineSearchMapMarkers(entry, true);
  } catch (error) {
    console.warn("Lijnkaart laden mislukt", error);
    if (lineSearchMaps.includes(entry)) {
      entry.container.textContent = getLabel("lineMapError", "De kaart kon niet worden geladen.");
      entry.container.classList.add("is-unavailable");
    }
  } finally {
    entry.loading = false;
  }
}

function updateLineSearchResults(routeResults) {
  for (const entry of routeResults) {
    const vehicleCount = entry.activeTrips.reduce((count, trip) => count + trip.vehicles.length, 0);
    const count = getLabel("lineSearchActiveTrips", "{trips} actieve ritten · {vehicles} voertuigen")
      .replace("{trips}", String(entry.activeTrips.length))
      .replace("{vehicles}", String(vehicleCount));
    entry.section.querySelector(".line-search-route-count").textContent = count;
    entry.section.querySelector(".line-search-route-content").innerHTML = buildLineSearchTripMarkup(entry.activeTrips);
    updateLineSearchMapMarkers(entry);
  }
  const trips = routeResults.reduce((count, entry) => count + entry.activeTrips.length, 0);
  const vehicles = routeResults.reduce((count, entry) => count + entry.activeTrips.reduce((n, trip) => n + trip.vehicles.length, 0), 0);
  setLineSearchStatus(getLabel("lineSearchActiveTrips", "{trips} actieve ritten · {vehicles} voertuigen")
    .replace("{trips}", String(trips)).replace("{vehicles}", String(vehicles)));
}

async function refreshLineSearchResults() {
  if (lineSearchRefreshing || document.hidden || lineSearchModalEl?.hidden || !lineSearchMaps.length) return;
  if (Date.now() - lastUserInteractionAt >= HOME_GTFS_MAP_INACTIVITY_LIMIT_MS) return;
  lineSearchRefreshing = true;
  const requestToken = lineSearchRequestToken;
  try {
    const data = await fetchRealtimeFeed({ force: true });
    if (requestToken !== lineSearchRequestToken || lineSearchModalEl?.hidden) return;
    const derivedData = getRealtimeFeedDerivedData(data);
    for (const entry of lineSearchMaps) entry.activeTrips = getLineSearchActiveTrips(entry.route, derivedData);
    updateLineSearchResults(lineSearchMaps);
  } catch (error) {
    console.warn("Realtime lijngegevens verversen mislukt", error);
    if (requestToken === lineSearchRequestToken) {
      setLineSearchStatus(getLabel("lineRealtimeUnavailable", "Actuele voertuigen zijn tijdelijk niet beschikbaar."), true);
    }
  } finally {
    lineSearchRefreshing = false;
  }
}

function buildLineSearchTripMarkup(activeTrips, realtimeUnavailable = false) {
  return activeTrips.length
    ? `<div class="line-search-trip-list">${activeTrips.map((trip) => {
        const tripLabel = trip.destination || getLabel("lineSearchTripFallback", "Rit {trip}")
          .replace("{trip}", trip.tripId || "?");
        const vehicleMarkup = trip.vehicles.map((vehicle) => {
          const ariaLabel = vehicle.vehicle?.Voertuigsoort === "tram"
            ? getLabel("lineSearchTram", "Tram {vehicle}").replace("{vehicle}", vehicle.displayId)
            : getLabel("lineSearchVehicle", "Bus {vehicle}").replace("{vehicle}", vehicle.displayId);
          return `<button class="line-search-vehicle" type="button" data-line-vehicle-id="${escapeHtml(vehicle.id)}" aria-label="${escapeHtml(ariaLabel)}">${buildVehicleIdMarkup(vehicle.vehicle || vehicle.id, vehicle.displayId)}</button>`;
        }).join("");
        return `<article class="line-search-trip"><div class="line-search-trip-heading"><strong>${escapeHtml(tripLabel)}</strong>${trip.tripId ? `<span>${escapeHtml(trip.tripId)}</span>` : ""}</div><div class="line-search-vehicles">${vehicleMarkup}</div></article>`;
      }).join("")}</div>`
    : `<p class="line-search-empty">${escapeHtml(realtimeUnavailable
        ? getLabel("lineRealtimeUnavailable", "Actuele voertuigen zijn tijdelijk niet beschikbaar.")
        : getLabel("lineSearchNoActiveVehicles", "Er zijn momenteel geen actieve ritten of voertuigen voor deze lijn gevonden."))}</p>`;
}

function renderLineSearchResults(matchedRoutes, derivedData, { realtimeUnavailable = false } = {}) {
  clearLineSearchResults();
  const routeResults = matchedRoutes.map((route) => ({
    route,
    activeTrips: getLineSearchActiveTrips(route, derivedData)
  }));
  const routeSections = routeResults.map(({ route, activeTrips }, index) => {
    const activeVehicleCount = activeTrips.reduce((count, trip) => count + trip.vehicles.length, 0);
    const routeShortName = cleanText(route.route_short_name) || cleanText(route.route_id);
    const routeLongName = cleanText(route.route_long_name);
    const routeId = cleanText(route.route_id);
    const isFavorite = favoriteLines.some((favorite) => normalize(favorite.id) === normalize(routeId));
    const favoriteLabel = isFavorite ? t("favoriteRemove") : t("favoriteAdd");
    const routeCount = realtimeUnavailable ? "" : getLabel("lineSearchActiveTrips", "{trips} actieve ritten · {vehicles} voertuigen")
      .replace("{trips}", String(activeTrips.length))
      .replace("{vehicles}", String(activeVehicleCount));
    const mapLabel = getLabel("lineMapTitle", "Voertuigen op de kaart");
    return `<section class="line-search-route"><header class="line-search-route-header">${getLineSearchBadgeMarkup(route)}<div class="line-search-route-copy"><h4>${escapeHtml(routeLongName || routeShortName)}</h4><p>${escapeHtml(routeId)}</p></div><span class="line-search-route-count">${escapeHtml(routeCount)}</span><div class="line-search-route-actions"><button class="btn transit-share-btn" type="button" data-share-line="${escapeHtml(routeId)}">${escapeHtml(getLabel("shareLink", "Delen"))}</button><button class="favorite-line-toggle${isFavorite ? " is-favorite" : ""}" type="button" data-line-favorite-toggle="${escapeHtml(routeId)}" aria-pressed="${String(isFavorite)}" aria-label="${escapeHtml(favoriteLabel)}">${isFavorite ? "★" : "☆"}</button></div></header><div class="line-search-map-heading">${escapeHtml(mapLabel)}</div><div class="line-search-map" data-line-map="${index}" role="region" aria-label="${escapeHtml(`${mapLabel}: ${routeLongName || routeShortName}`)}"></div><div class="bb-line-route-list">${buildLineRouteListMarkup(getLineRoutePaths(activeTrips))}</div><div class="line-search-route-content">${buildLineSearchTripMarkup(activeTrips, realtimeUnavailable)}</div></section>`;
  }).join("");

  lineSearchResultsEl.innerHTML = routeSections;
  lineSearchMaps = Array.from(lineSearchResultsEl.querySelectorAll("[data-line-map]"), (container, index) => ({
    ...routeResults[index],
    container,
    section: container.closest(".line-search-route"),
    map: null,
    markers: null,
    loading: false
  }));
  if ("IntersectionObserver" in window) {
    lineSearchMapObserver = new IntersectionObserver((entries) => {
      for (const observed of entries) {
        if (!observed.isIntersecting) continue;
        const entry = lineSearchMaps.find((item) => item.container === observed.target);
        lineSearchMapObserver?.unobserve(observed.target);
        if (entry) void initLineSearchMap(entry);
      }
    }, { rootMargin: "200px" });
    lineSearchMaps.forEach((entry) => lineSearchMapObserver.observe(entry.container));
  } else {
    lineSearchMaps.forEach((entry) => void initLineSearchMap(entry));
  }
  if (!realtimeUnavailable) {
    lineSearchRefreshHandle = setInterval(() => void refreshLineSearchResults(), getHomeGtfsMapRefreshIntervalMs());
  }
  const totalTrips = routeResults.reduce(
    (count, result) => count + result.activeTrips.length,
    0
  );
  const totalVehicles = routeResults.reduce(
    (count, result) => count + result.activeTrips
      .reduce((vehicleCount, trip) => vehicleCount + trip.vehicles.length, 0),
    0
  );
  setLineSearchStatus(
    getLabel("lineSearchActiveTrips", "{trips} actieve ritten · {vehicles} bussen")
      .replace("{trips}", String(totalTrips))
      .replace("{vehicles}", String(totalVehicles))
  );
}

async function searchLines() {
  const query = cleanText(lineSearchInputEl?.value);
  const requestToken = ++lineSearchRequestToken;
  clearLineSearchResults();
  if (!query) {
    if (lineSearchSubmitBtn) lineSearchSubmitBtn.disabled = false;
    setLineSearchStatus(getLabel("lineSearchPrompt", "Voer een lijnnummer, bestemming of lijncode in."), true);
    lineSearchInputEl?.focus();
    return;
  }

  setLineSearchStatus(getLabel("lineSearchLoading", "Lijnen en actuele voertuigen worden geladen…"));
  if (lineSearchSubmitBtn) lineSearchSubmitBtn.disabled = true;
  clearLineSearchSuggestions();
  try {
    await Promise.all([laadRoutes(), laadTrips(), laadStops(), laadVoertuigen()]);
    if (requestToken !== lineSearchRequestToken) return;
    if (!routes.length || !trips.length) {
      throw new Error("GTFS-routes of ritten zijn niet beschikbaar");
    }
    const realtimeData = await fetchRealtimeFeed({ force: true });
    if (requestToken !== lineSearchRequestToken) return;
    const derivedData = getRealtimeFeedDerivedData(realtimeData);
    const matchedRoutes = findLineSearchRoutes(query);
    if (!matchedRoutes.length) {
      setLineSearchStatus(getLabel("lineSearchNoRoutes", "Geen lijnen gevonden die overeenkomen met je zoekopdracht."));
      return;
    }
    renderLineSearchResults(matchedRoutes, derivedData);
  } catch (error) {
    console.warn("Lijn zoeken mislukt", error);
    if (requestToken === lineSearchRequestToken) {
      setLineSearchStatus(
        getLabel("lineSearchError", "Lijngegevens konden niet worden opgehaald. Probeer het later opnieuw."),
        true
      );
    }
  } finally {
    if (requestToken === lineSearchRequestToken && lineSearchSubmitBtn) {
      lineSearchSubmitBtn.disabled = false;
    }
  }
}

function shouldOpenExternalFormExperience() {
  return (
    isAndroidPlatform ||
    isTouchPlatform() ||
    (window.matchMedia?.("(max-width: 700px)")?.matches ?? false)
  );
}

function showReviewModal() {
  if (!reviewModalEl) return;
  if (shouldOpenExternalFormExperience()) {
    openExternalUrl(REVIEW_FORM_URL, { preferSameTab: true });
    return;
  }
  ensureEmbeddedFrameLoaded(reviewFormFrameEl);
  openOverlayModal(reviewModalEl, { focusTarget: reviewModalCloseBtn });
}

function hideReviewModal() {
  closeOverlayModal(reviewModalEl);
}

function showReportModal() {
  if (!reportModalEl) return;

  if (shouldOpenExternalFormExperience()) {
    openExternalUrl(REPORT_FORM_URL, { preferSameTab: true });
    return;
  }

  ensureEmbeddedFrameLoaded(reportFormFrameEl);
  openOverlayModal(reportModalEl, { focusTarget: reportModalCloseBtn || reportModalDoneBtn });
}

function hideReportModal() {
  closeOverlayModal(reportModalEl);
}

// ---------------------------------------------------------------------------
// Foto insturen
// Twee manieren om het formulier te openen:
//  - vanaf een voertuigpagina: het voertuignummer staat vast (niet aanpasbaar),
//    met een knop om toch een ander voertuig te kiezen;
//  - algemeen (menu, footer, knop in het formulier): voertuignummer vrij in te vullen.
// ---------------------------------------------------------------------------
const PHOTO_UPLOAD_MAX_BYTES = 8 * 1024 * 1024;
const PHOTO_UPLOAD_TYPES = ["image/jpeg", "image/png", "image/webp"];
const PHOTO_UPLOAD_VEHICLE_PATTERN = /^[a-zA-Z0-9 -]{1,30}$/;
const PHOTO_UPLOAD_NAME_KEY = "bb_photo_photographer";
const photoUploadState = { lockedVehicleId: "", mode: "free", previewUrl: "" };

function getPhotoUploadEl(id) {
  return document.getElementById(id);
}

function setPhotoUploadFieldError(fieldId, message) {
  const errorEl = getPhotoUploadEl(`${fieldId}Error`);
  const inputEl = getPhotoUploadEl(fieldId === "photoUploadFile" ? "photoUploadFile" : fieldId);
  if (errorEl) {
    errorEl.textContent = message || "";
    errorEl.hidden = !message;
  }
  if (inputEl) inputEl.setAttribute("aria-invalid", message ? "true" : "false");
  if (fieldId === "photoUploadFile") getPhotoUploadEl("photoUploadDrop")?.classList.toggle("is-invalid", !!message);
}

function clearPhotoUploadErrors() {
  ["photoUploadVehicle", "photoUploadPhotographer", "photoUploadFile", "photoUploadConsent"].forEach((id) => setPhotoUploadFieldError(id, ""));
}

function formatPhotoUploadSize(bytes) {
  if (!Number.isFinite(bytes)) return "";
  return bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} MB` : `${Math.max(1, Math.round(bytes / 1024))} kB`;
}

function getPhotoUploadFileProblem(file) {
  if (!(file instanceof File) || !file.size) return getLabel("uploadChooseFile", "Kies een foto om in te sturen.");
  // Grote foto's en iPhone-foto's (HEIC) worden voor het versturen automatisch omgezet naar JPEG.
  const looksLikeImage = /^image\//i.test(file.type) || /\.(jpe?g|png|webp|heic|heif|avif|gif|bmp)$/i.test(file.name || "");
  if (!looksLikeImage) return getLabel("uploadWrongType", "Dit bestandstype wordt niet ondersteund. Kies een JPEG-, PNG- of WebP-foto.");
  if (file.size > PHOTO_UPLOAD_SOURCE_MAX_BYTES) return getLabel("uploadTooLarge", "Deze foto is groter dan 8 MB. Kies een kleinere versie.");
  return "";
}

const PHOTO_UPLOAD_SOURCE_MAX_BYTES = 60 * 1024 * 1024;
const PHOTO_UPLOAD_MAX_SIDE = 4000;
async function decodePhotoForUpload(file) {
  if (typeof createImageBitmap === "function") {
    try { return await createImageBitmap(file, { imageOrientation: "from-image" }); } catch (_) { /* terugvallen op <img> */ }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = "async";
    await new Promise((resolve, reject) => { img.onload = resolve; img.onerror = reject; img.src = url; });
    return img;
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }
}
// Zorgt dat de foto altijd een JPEG/PNG/WebP onder 8 MB is, zodat de server ze aanvaardt.
async function preparePhotoForUpload(file) {
  if (PHOTO_UPLOAD_TYPES.includes(file.type) && file.size <= PHOTO_UPLOAD_MAX_BYTES) return file;
  let source;
  try { source = await decodePhotoForUpload(file); } catch (_) { const error = new Error("decode"); error.photoUploadError = "image"; throw error; }
  const width = source.naturalWidth || source.width;
  const height = source.naturalHeight || source.height;
  if (!width || !height) { const error = new Error("decode"); error.photoUploadError = "image"; throw error; }
  let scale = Math.min(1, PHOTO_UPLOAD_MAX_SIDE / Math.max(width, height));
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext("2d");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(source, 0, 0, canvas.width, canvas.height);
    const quality = attempt === 0 ? 0.9 : 0.85;
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
    if (blob && blob.size <= PHOTO_UPLOAD_MAX_BYTES) {
      try { source.close?.(); } catch (_) {}
      const baseName = String(file.name || "foto").replace(/\.[^.]+$/, "") || "foto";
      return new File([blob], `${baseName}.jpg`, { type: "image/jpeg", lastModified: Date.now() });
    }
    scale *= 0.75;
  }
  const error = new Error("too-large");
  error.photoUploadError = "size";
  throw error;
}

function renderPhotoUploadPreview() {
  const fileInput = getPhotoUploadEl("photoUploadFile");
  const file = fileInput?.files?.[0];
  const previewEl = getPhotoUploadEl("photoUploadPreview");
  const emptyEl = getPhotoUploadEl("photoUploadDrop")?.querySelector(".bb-upload-drop-empty");
  if (photoUploadState.previewUrl) {
    URL.revokeObjectURL(photoUploadState.previewUrl);
    photoUploadState.previewUrl = "";
  }
  const problem = file ? getPhotoUploadFileProblem(file) : "";
  if (!file || problem) {
    if (previewEl) previewEl.hidden = true;
    if (emptyEl) emptyEl.hidden = false;
    getPhotoUploadEl("photoUploadDrop")?.classList.remove("has-file");
    if (problem) setPhotoUploadFieldError("photoUploadFile", problem);
    return;
  }
  setPhotoUploadFieldError("photoUploadFile", "");
  photoUploadState.previewUrl = URL.createObjectURL(file);
  const imgEl = getPhotoUploadEl("photoUploadPreviewImg");
  if (imgEl) imgEl.src = photoUploadState.previewUrl;
  const nameEl = getPhotoUploadEl("photoUploadPreviewName");
  if (nameEl) nameEl.textContent = file.name;
  const sizeEl = getPhotoUploadEl("photoUploadPreviewSize");
  if (sizeEl) sizeEl.textContent = formatPhotoUploadSize(file.size);
  if (previewEl) previewEl.hidden = false;
  if (emptyEl) emptyEl.hidden = true;
  getPhotoUploadEl("photoUploadDrop")?.classList.add("has-file");
}

function updatePhotoUploadModalCopy() {
  const locked = photoUploadState.mode === "locked" && photoUploadState.lockedVehicleId;
  const displayId = getVehicleDisplayId(photoUploadState.lockedVehicleId) || photoUploadState.lockedVehicleId;
  if (photoUploadModalTitleEl) photoUploadModalTitleEl.textContent = getLabel("uploadTitle", "Foto insturen");
  if (photoUploadModalSummaryEl) {
    photoUploadModalSummaryEl.textContent = locked
      ? fillTemplate(getLabel("photoUploadSummary", "Help BUSBIB aanvullen met een foto van voertuig {id}."), displayId)
      : getLabel("uploadSummaryFree", "Heb je een foto van een bus of tram? Stuur ze in en help BUSBIB aanvullen.");
  }
  const labels = {
    photoUploadVehicleLockedLabel: ["uploadLockedLabel", "Foto voor voertuig"],
    photoUploadVehicleLabel: ["uploadVehicleLabel", "Voertuignummer"],
    photoUploadVehicleHint: ["uploadVehicleHint", "Het nummer dat op het voertuig staat. Alleen letters, cijfers, spaties en streepjes."],
    photoUploadPhotographerLabel: ["uploadPhotographerLabel", "Naam van de fotograaf"],
    photoUploadPhotographerHint: ["uploadPhotographerHint", "Wordt bij de foto vermeld, bijvoorbeeld je naam of Instagram-naam."],
    photoUploadFileLabel: ["uploadFileTitle", "Foto"],
    photoUploadDropTitle: ["uploadDropTitle", "Kies een foto"],
    photoUploadDropHint: ["uploadDropHint", "of sleep ze hierheen · JPEG, PNG of WebP · max. 8 MB"],
    photoUploadChangeText: ["uploadChangeFile", "Andere foto kiezen"],
    photoUploadConsentLabel: ["uploadConsentText", "Ik heb deze foto zelf gemaakt of mag ze delen, en BUSBIB mag ze met mijn naam publiceren."],
    photoUploadPrivacy: ["uploadPrivacyText", "Elke foto wordt eerst gecontroleerd voor ze online komt. Foto's kunnen locatiegegevens bevatten; verwijder die vooraf als je ze niet wilt delen."],
    photoUploadSubmitText: ["uploadSubmit", "Foto insturen"],
    photoUploadSuccessTitle: ["uploadSuccessTitle", "Bedankt!"],
    photoUploadSuccessText: ["uploadSuccessText", "Je foto is ontvangen. We controleren ze en zetten ze daarna online."],
    photoUploadAnotherBtn: ["uploadAnother", "Nog een foto insturen"],
    photoUploadDoneBtn: ["close", "Sluiten"]
  };
  Object.entries(labels).forEach(([id, [key, fallback]]) => {
    const element = getPhotoUploadEl(id);
    if (element) element.textContent = getLabel(key, fallback);
  });
  const vehicleInput = getPhotoUploadEl("photoUploadVehicle");
  if (vehicleInput) vehicleInput.placeholder = getLabel("uploadVehiclePlaceholder", "bv. 4452 of 689030");
  const switchText = getPhotoUploadEl("photoUploadSwitchText");
  if (switchText) {
    switchText.textContent = locked
      ? getLabel("uploadOtherVehicle", "Foto van een ander voertuig insturen?")
      : fillTemplate(getLabel("uploadBackToVehicle", "Terug naar voertuig {id}"), displayId);
  }
}

function setPhotoUploadMode(mode) {
  const canLock = !!photoUploadState.lockedVehicleId;
  photoUploadState.mode = mode === "locked" && canLock ? "locked" : "free";
  const locked = photoUploadState.mode === "locked";
  const vehicleInput = getPhotoUploadEl("photoUploadVehicle");
  const lockedEl = getPhotoUploadEl("photoUploadVehicleLocked");
  const fieldEl = getPhotoUploadEl("photoUploadVehicleField");
  const switchBtn = getPhotoUploadEl("photoUploadSwitchBtn");
  if (lockedEl) lockedEl.hidden = !locked;
  if (fieldEl) fieldEl.hidden = locked;
  if (switchBtn) switchBtn.hidden = !canLock;
  if (vehicleInput) {
    vehicleInput.readOnly = locked;
    vehicleInput.value = locked ? (getVehicleDisplayId(photoUploadState.lockedVehicleId) || photoUploadState.lockedVehicleId) : "";
  }
  if (locked) {
    const bus = findBusById(photoUploadState.lockedVehicleId);
    const idEl = getPhotoUploadEl("photoUploadVehicleLockedId");
    if (idEl) idEl.textContent = getVehicleDisplayId(bus || photoUploadState.lockedVehicleId) || photoUploadState.lockedVehicleId;
    const modelEl = getPhotoUploadEl("photoUploadVehicleLockedModel");
    if (modelEl) {
      const model = cleanText(bus?.Type);
      modelEl.textContent = model;
      modelEl.hidden = !model;
    }
  }
  setPhotoUploadFieldError("photoUploadVehicle", "");
  updatePhotoUploadModalCopy();
}

function resetPhotoUploadForm({ keepMode = true } = {}) {
  const mode = photoUploadState.mode;
  photoUploadFormEl?.reset();
  clearPhotoUploadErrors();
  renderPhotoUploadPreview();
  const nameInput = getPhotoUploadEl("photoUploadPhotographer");
  try {
    const savedName = localStorage.getItem(PHOTO_UPLOAD_NAME_KEY);
    if (nameInput && savedName) nameInput.value = savedName;
  } catch (_) {
    // Opslag is optioneel.
  }
  if (photoUploadStatusEl) {
    photoUploadStatusEl.textContent = "";
    delete photoUploadStatusEl.dataset.state;
  }
  if (photoUploadSuccessEl) photoUploadSuccessEl.hidden = true;
  if (photoUploadFormEl) photoUploadFormEl.hidden = false;
  setPhotoUploadMode(keepMode ? mode : "locked");
}

/**
 * Opent het formulier.
 * @param {{vehicleId?: string}} options  vehicleId → voertuignummer staat vast.
 */
function openPhotoUploadForm({ vehicleId = "" } = {}) {
  if (!photoUploadModalEl) return;
  photoUploadState.lockedVehicleId = normalize(vehicleId || "") ? (vehicleId || "").toString().trim() : "";
  photoUploadState.mode = photoUploadState.lockedVehicleId ? "locked" : "free";
  resetPhotoUploadForm({ keepMode: true });
  if (photoUploadChallengeId !== null && window.turnstile) window.turnstile.reset(photoUploadChallengeId);
  const focusTarget = photoUploadState.mode === "locked"
    ? getPhotoUploadEl("photoUploadPhotographer")
    : getPhotoUploadEl("photoUploadVehicle");
  openOverlayModal(photoUploadModalEl, { focusTarget: focusTarget || photoUploadModalCloseBtn });
  void initializePhotoUploadChallenge();
}

function validatePhotoUploadForm() {
  clearPhotoUploadErrors();
  let firstInvalid = null;
  const vehicleInput = getPhotoUploadEl("photoUploadVehicle");
  const vehicle = (vehicleInput?.value || "").trim();
  if (!PHOTO_UPLOAD_VEHICLE_PATTERN.test(vehicle)) {
    setPhotoUploadFieldError("photoUploadVehicle", vehicle
      ? getLabel("uploadVehicleInvalid", "Gebruik alleen letters, cijfers, spaties en streepjes (max. 30 tekens).")
      : getLabel("uploadVehicleRequired", "Vul het voertuignummer in."));
    if (photoUploadState.mode === "locked") setPhotoUploadMode("free");
    firstInvalid = firstInvalid || vehicleInput;
  }
  const nameInput = getPhotoUploadEl("photoUploadPhotographer");
  const name = (nameInput?.value || "").trim();
  if (name.length < 2 || name.length > 100) {
    setPhotoUploadFieldError("photoUploadPhotographer", getLabel("uploadNameRequired", "Vul een naam in van minstens 2 tekens."));
    firstInvalid = firstInvalid || nameInput;
  }
  const fileInput = getPhotoUploadEl("photoUploadFile");
  const fileProblem = getPhotoUploadFileProblem(fileInput?.files?.[0]);
  if (fileProblem) {
    setPhotoUploadFieldError("photoUploadFile", fileProblem);
    firstInvalid = firstInvalid || fileInput;
  }
  const consentInput = getPhotoUploadEl("photoUploadConsent");
  if (!consentInput?.checked) {
    setPhotoUploadFieldError("photoUploadConsent", getLabel("uploadConsentRequired", "Bevestig dat je de foto mag delen."));
    firstInvalid = firstInvalid || consentInput;
  }
  if (firstInvalid) {
    firstInvalid.focus?.();
    return false;
  }
  if (nameInput) nameInput.value = name;
  if (vehicleInput) vehicleInput.value = vehicle;
  return true;
}

function setPhotoUploadSending(isSending) {
  photoUploadSubmitting = isSending;
  if (photoUploadSubmitEl) {
    photoUploadSubmitEl.disabled = isSending;
    photoUploadSubmitEl.classList.toggle("is-sending", isSending);
    photoUploadSubmitEl.setAttribute("aria-busy", String(isSending));
  }
  photoUploadFormEl?.querySelectorAll("input, button.bb-upload-switch").forEach((element) => {
    if (element.id !== "photoUploadVehicle" || photoUploadState.mode !== "locked") element.disabled = isSending;
  });
}

function hidePhotoUploadModal() {
  closeOverlayModal(photoUploadModalEl);
}

async function initializePhotoUploadChallenge() {
  const siteKey = cleanText(window.BB_SITE_CONFIG?.photoUploadTurnstileSiteKey);
  if (!photoUploadChallengeEl || !photoUploadSubmitEl || !photoUploadStatusEl) return;
  if (!siteKey) {
    photoUploadSubmitEl.disabled = true;
    photoUploadStatusEl.dataset.state = "unavailable";
    photoUploadStatusEl.textContent = getLabel("photoUploadUnavailable", "Foto insturen is tijdelijk niet beschikbaar.");
    return;
  }
  if (photoUploadChallengeId !== null) return;
  photoUploadSubmitEl.disabled = true;
  try {
    await loadScriptOnce("https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit");
    if (!window.turnstile) throw new Error("Turnstile ontbreekt");
    photoUploadChallengeId = window.turnstile.render(photoUploadChallengeEl, {
      sitekey: siteKey,
      callback: () => {
        photoUploadSubmitEl.disabled = photoUploadSubmitting;
        if (photoUploadStatusEl.dataset.state === "unavailable") {
          photoUploadStatusEl.textContent = "";
          delete photoUploadStatusEl.dataset.state;
        }
      },
      "expired-callback": () => { photoUploadSubmitEl.disabled = true; },
      "error-callback": () => {
        photoUploadSubmitEl.disabled = true;
        photoUploadStatusEl.dataset.state = "unavailable";
        photoUploadStatusEl.textContent = getLabel("photoUploadUnavailable", "Foto insturen is tijdelijk niet beschikbaar.");
      }
    });
  } catch (error) {
    console.warn("Uploadbeveiliging laden mislukt", error);
    photoUploadStatusEl.dataset.state = "unavailable";
    photoUploadStatusEl.textContent = getLabel("photoUploadUnavailable", "Foto insturen is tijdelijk niet beschikbaar.");
  }
}

function ensureEmbeddedFrameLoaded(frameEl) {
  if (!(frameEl instanceof HTMLIFrameElement)) return;
  if (frameEl.src) return;
  const dataSrc = frameEl.dataset.src?.trim();
  if (!dataSrc) return;
  frameEl.src = dataSrc;
}

const TERMS_CONTACT_EMAIL = "flandribus@gmail.com";
const TERMS_LAST_UPDATED = "2026-11-29";

// Gebruiksvoorwaarden. Elke tekst heeft een vertaalsleutel; de Nederlandse tekst is de standaard.
const TERMS_SECTIONS = [
  {
    title: ["termsV2AboutTitle", "Over BUSBIB"],
    paragraphs: [["termsV2AboutBody", "BUSBIB is een onafhankelijk project van Anzor Salajev. Je zoekt er bussen, trams en andere voertuigen van het openbaar vervoer op en volgt ze in realtime. BUSBIB is niet verbonden aan De Lijn of een andere vervoermaatschappij en spreekt niet in hun naam."]]
  },
  {
    title: ["termsV2InfoTitle", "Juistheid van de informatie"],
    items: [
      ["termsV2Info1", "Realtime posities en vertrektijden komen uit openbare databronnen en kunnen vertraagd, onvolledig of fout zijn."],
      ["termsV2Info2", "Voertuiggegevens en foto's worden met zorg verzameld, maar zonder garantie op volledigheid of juistheid."],
      ["termsV2Info3", "Plan je reis altijd met de officiële informatie van de vervoermaatschappij. Aan de informatie op BUSBIB kunnen geen rechten worden ontleend."]
    ]
  },
  {
    title: ["termsV2UseTitle", "Toegelaten gebruik"],
    paragraphs: [["termsV2UseBody", "BUSBIB is bedoeld voor persoonlijk, informatief gebruik. Het is niet toegestaan om:"]],
    items: [
      ["termsV2Use1", "de website of de onderliggende gegevens geautomatiseerd en op grote schaal op te vragen of te overbelasten;"],
      ["termsV2Use2", "beveiligingen te omzeilen of de werking van de website te verstoren;"],
      ["termsV2Use3", "foto's over te nemen zonder toestemming van de fotograaf;"],
      ["termsV2Use4", "de website te gebruiken voor iets wat in strijd is met de wet."]
    ],
    after: [["termsV2UseAfter", "Bij misbruik kan BUSBIB de toegang tot (delen van) de website beperken."]]
  },
  {
    title: ["termsV2PhotosTitle", "Foto's insturen"],
    items: [
      ["termsV2Photos1", "Stuur alleen foto's in die je zelf hebt gemaakt of die je mag delen."],
      ["termsV2Photos2", "Je blijft eigenaar van je foto. Door ze in te sturen geef je BUSBIB toestemming om ze op de website te tonen met de naam die je opgeeft."],
      ["termsV2Photos3", "Elke foto wordt eerst gecontroleerd. BUSBIB kan een foto weigeren of later verwijderen."],
      ["termsV2Photos4", "Vermijd foto's waarop personen duidelijk herkenbaar zijn."],
      ["termsV2Photos5", "Foto's kunnen alleen gedownload worden als de fotograaf daar toestemming voor gaf."],
      ["termsV2Photos6", "Wil je dat een foto verwijderd wordt? Mail naar {email} met het voertuignummer."]
    ]
  },
  {
    title: ["termsV2PrivacyTitle", "Privacy"],
    items: [
      ["termsV2Privacy1", "BUSBIB werkt zonder accounts. Je instellingen en favorieten worden alleen in de browser op je eigen toestel bewaard. Je wist ze via Instellingen › Reset website."],
      ["termsV2Privacy2", "Als je een foto instuurt, bewaren we de foto, het voertuignummer en de naam van de fotograaf."],
      ["termsV2Privacy3", "Om misbruik te beperken geldt een maandelijkse uploadlimiet. Daarvoor wordt je IP-adres onherkenbaar gemaakt (gehasht); het IP-adres zelf wordt niet bewaard."],
      ["termsV2Privacy4", "Foto's kunnen locatiegegevens bevatten. Verwijder die vooraf als je ze niet wilt delen."],
      ["termsV2Privacy5", "Feedback en contact verlopen via Google Forms. Daarvoor geldt het privacybeleid van Google."]
    ]
  },
  {
    title: ["termsV2ExternalTitle", "Externe diensten"],
    paragraphs: [["termsV2ExternalBody", "BUSBIB gebruikt externe diensten, zoals kaarten van OpenStreetMap en ÖPNVKarte, een beveiligingscontrole van Cloudflare bij het insturen van foto's, en links naar sociale media zoals Instagram en Facebook. Voor die diensten gelden hun eigen voorwaarden en privacybeleid."]]
  },
  {
    title: ["termsV2LiabilityTitle", "Aansprakelijkheid"],
    paragraphs: [["termsV2LiabilityBody", "BUSBIB wordt aangeboden zoals het is. Er is geen garantie dat de website altijd beschikbaar of foutloos is. BUSBIB is niet aansprakelijk voor schade die ontstaat door het gebruik van de website of de informatie erop."]]
  },
  {
    title: ["termsV2ChangesTitle", "Wijzigingen en contact"],
    paragraphs: [["termsV2ChangesBody", "Deze voorwaarden kunnen worden aangepast. De meest recente versie staat altijd op de website. Vragen of opmerkingen? Mail naar {email}."]]
  }
];

function renderTermsText(entry) {
  const [key, fallback] = entry;
  const text = escapeHtml(getLabel(key, fallback));
  const mail = escapeHtml(TERMS_CONTACT_EMAIL);
  return text.replace("{email}", `<a href="mailto:${mail}">${mail}</a>`);
}

function formatTermsDate(isoDate) {
  try {
    return new Intl.DateTimeFormat(translationsConfig.localeMap?.[settings.language] || "nl-BE", { day: "numeric", month: "long", year: "numeric" })
      .format(new Date(`${isoDate}T12:00:00`));
  } catch (_) {
    return isoDate;
  }
}

function renderTermsModalContent() {
  if (!termsModalBodyEl) return;
  const summaryEl = document.getElementById("termsModalSummary");
  if (summaryEl) summaryEl.textContent = getLabel("termsV2Summary", "Wat je van BUSBIB mag verwachten en wat we van jou verwachten.");
  const sectionsHtml = TERMS_SECTIONS.map((section, index) => `
    <section class="bb-terms-section">
      <h4><span class="bb-terms-number">${index + 1}</span>${escapeHtml(getLabel(section.title[0], section.title[1]))}</h4>
      ${(section.paragraphs || []).map((entry) => `<p>${renderTermsText(entry)}</p>`).join("")}
      ${section.items ? `<ul>${section.items.map((entry) => `<li>${renderTermsText(entry)}</li>`).join("")}</ul>` : ""}
      ${(section.after || []).map((entry) => `<p>${renderTermsText(entry)}</p>`).join("")}
    </section>`).join("");
  termsModalBodyEl.innerHTML = `
    <div class="legal-copy bb-terms">
      <p class="bb-terms-intro">${escapeHtml(getLabel("termsV2Intro", "Deze voorwaarden gelden voor iedereen die BUSBIB gebruikt. Door de website te gebruiken, ga je ermee akkoord."))}</p>
      ${sectionsHtml}
      <div class="bb-terms-footer">
        <p class="bb-terms-updated">${escapeHtml(getLabel("termsV2Updated", "Laatst bijgewerkt"))}: ${escapeHtml(formatTermsDate(TERMS_LAST_UPDATED))}</p>
        <div class="bb-terms-actions">
          <a class="btn more-secondary-btn legal-sources-link" href="${escapeHtml(SOURCES_PAGE_URL)}" target="_blank" rel="noopener noreferrer">${escapeHtml(getLabel("termsSourcesButton", "Bekijk bronnen"))}</a>
          <a class="btn more-secondary-btn" href="mailto:${escapeHtml(TERMS_CONTACT_EMAIL)}">${escapeHtml(getLabel("termsV2Contact", "Contact opnemen"))}</a>
        </div>
      </div>
    </div>
  `;
}

function showTermsModal() {
  if (!termsModalEl) return;
  renderTermsModalContent();
  openOverlayModal(termsModalEl, { focusTarget: termsModalCloseBtn });
}

function hideTermsModal() {
  closeOverlayModal(termsModalEl);
}

function updateDocumentTitle(vehicleId = "") {
  const normalizedVehicleId = getVehicleDisplayId(vehicleId || currentVehicleId);
  document.body.classList.toggle("bb-vehicle-open", Boolean(currentVehicleId) && currentPageView === "home");
  const brand = getLabel("appTitle", "BUSBIB");
  if (normalizedVehicleId) {
    const model = normalize(findBusById(currentVehicleId)?.Type);
    const head = `${getLabel("vehicleTitlePrefix", "Voertuig")} ${normalizedVehicleId}`;
    document.title = `${model && model !== "/" ? `${head} · ${model}` : head} – ${brand}`;
    return;
  }
  const pageTitleByView = {
    kaart: document.getElementById("navMapText"),
    halte: haltModuleTitleEl,
    lijn: lineSearchTitleEl,
    menu: morePanelTitleEl,
    settings: document.getElementById("settingsTitle")
  };
  const pageTitle = pageTitleByView[currentPageView]?.textContent.trim();
  document.title = pageTitle
    ? `${pageTitle} – ${brand}`
    : getLabel("homePageTitleBrand", "BUSBIB – Elk voertuig. Elk verhaal.");
}

const DEFAULT_HEADER_ROUTE = "VI";
const DEFAULT_HEADER_DESTINATION = "Vice City";
const DEFAULT_HEADER_ROUTE_COLOR = "#0072CE";
const DEFAULT_HEADER_ROUTE_TEXT_COLOR = "#FFFFFF";

function updateHeaderVisualRoutePresentation(
  routeShort = DEFAULT_HEADER_ROUTE,
  destinationText = DEFAULT_HEADER_DESTINATION,
  routeColor = DEFAULT_HEADER_ROUTE_COLOR,
  routeTextColor = DEFAULT_HEADER_ROUTE_TEXT_COLOR
) {
  if (headerVisualRouteEl) {
    const normalizedRouteColor = normalizeRouteColor(routeColor, DEFAULT_HEADER_ROUTE_COLOR);
    const hex = normalizedRouteColor.replace("#", "");
    const red = Number.parseInt(hex.slice(0, 2), 16) || 0;
    const green = Number.parseInt(hex.slice(2, 4), 16) || 0;
    const blue = Number.parseInt(hex.slice(4, 6), 16) || 0;
    const luminance = ((red * 299) + (green * 587) + (blue * 114)) / 1000;
    const contrastOutline = luminance >= 168 ? "rgba(15, 23, 42, 0.42)" : "rgba(255, 255, 255, 0.74)";
    headerVisualRouteEl.textContent = cleanText(routeShort) || DEFAULT_HEADER_ROUTE;
    headerVisualRouteEl.style.setProperty("--header-banner-line-bg", normalizedRouteColor);
    headerVisualRouteEl.style.setProperty("--header-banner-line-fg", routeTextColor || DEFAULT_HEADER_ROUTE_TEXT_COLOR);
    headerVisualRouteEl.style.setProperty("--header-banner-line-border", normalizedRouteColor);
    headerVisualRouteEl.style.setProperty("--header-banner-line-outline", contrastOutline);
  }
  if (headerVisualDestinationEl) {
    const displayDestination = destinationText ? cleanText(destinationText) : DEFAULT_HEADER_DESTINATION;
    headerVisualDestinationEl.textContent = displayDestination;
  }
}

function normalizeRouteColor(value, fallback) {
  const raw = (value || "").toString().replace(/[^0-9a-fA-F]/g, "").slice(0, 6);
  return raw.length === 6 ? `#${raw}` : fallback;
}

function getVehicleDisplayValue(bus, fieldKey, rawValue) {
  const value = rawValue == null ? "" : rawValue.toString().trim();
  const key = fieldKey.toLowerCase();
  if (key.includes("in dienst")) {
    if (!value || value === "/") return getLabel("busNotYetInService", "Bus nog niet in dienst");
    return formatDateForUi(value, { year: "numeric", month: "long", day: "numeric" });
  }
  if (key.includes("uit dienst")) {
    if (getVehicleKind(bus) === "tram" && /^[01]$/.test(value)) {
      return value === "1" ? getLabel("yes", "Ja") : getLabel("no", "Nee");
    }
    // Nog in dienst: dat toont het label "In dienst" al, dus dit veld weglaten.
    if (!value || value === "/") return "";
    return formatDateForUi(value, { year: "numeric", month: "long", day: "numeric" });
  }
  if (key.includes("datum")) {
    if (!value || value === "/") return "";
    return formatDateForUi(value, { weekday: "long", year: "numeric", month: "long", day: "numeric" });
  }
  if (!value || value === "/") return "";
  return value;
}

function collectVehicleDisplayRows(bus) {
  const rows = [];
  if (!bus) return rows;
  const shouldHideVin = getVehicleField(bus, vehicleHideVinFieldKey) === "1" && normalize(getVehicleField(bus, "VIN")) !== "/";

  for (const [fieldKey, rawValue] of Object.entries(bus)) {
    if (fieldKey === "Vervoersmaatschappij" || fieldKey === "Voertuignummer" || fieldKey === "Voertuigsoort" || fieldKey === "Type" || fieldKey === vehicleHideVinFieldKey) continue;
    if (fieldKey === "VIN" && shouldHideVin) continue;
    if (fieldKey === "Gespot?" || fieldKey === "Opmerkingen") continue;

    const displayValue = getVehicleDisplayValue(bus, fieldKey, rawValue);
    if (!displayValue) continue;

    rows.push({
      key: normalizeFieldKey(fieldKey),
      label: translateVehicleFieldLabel(fieldKey),
      value: displayValue,
      isHansea: normalizeFieldKey(fieldKey) === "hansea nummer"
    });
  }

  return rows;
}

function showCompareModal() {
  if (!currentVehicleId || !compareModalEl) return;
  compareEditTarget = "compare";
  compareVehicleInputEl.value = "";
  setVehicleInputResolvedId(compareVehicleInputEl, "");
  openOverlayModal(compareModalEl, { focusTarget: compareVehicleInputEl });
  bindVehicleSuggestions(compareVehicleInputEl, () => {
    compareModalConfirmBtn?.click();
  });
}

function showComparePicker(target = "compare") {
  if (!currentVehicleId || !compareModalEl) return;
  compareEditTarget = target === "base" ? "base" : "compare";
  const initialVehicleId = compareEditTarget === "base" ? currentVehicleId : (compareVehicleId || "");
  compareVehicleInputEl.value = getVehicleDisplayId(initialVehicleId);
  setVehicleInputResolvedId(compareVehicleInputEl, initialVehicleId);
  openOverlayModal(compareModalEl, { focusTarget: compareVehicleInputEl });
  bindVehicleSuggestions(compareVehicleInputEl, () => {
    compareModalConfirmBtn?.click();
  });
  window.setTimeout(() => {
    compareVehicleInputEl?.focus();
    compareVehicleInputEl?.select();
  }, 20);
}

function hideCompareModal() {
  closeOverlayModal(compareModalEl);
}

function hideCompareResultModal() {
  if (compareCardEl && !compareCardEl.hidden) closeOverlayModal(compareCardEl);
}

function clearComparison() {
  compareVehicleId = "";
  hideCompareResultModal();
  if (compareCardEl) {
    compareCardEl.hidden = true;
    compareCardEl.setAttribute("aria-hidden", "true");
  }
  if (compareContentEl) compareContentEl.innerHTML = "";
  if (compareCardSummaryEl) {
    compareCardSummaryEl.textContent = "";
    compareCardSummaryEl.hidden = true;
  }
  updateUrlState();
}

function shouldHideComparisonField(fieldKey = "") {
  const normalizedKey = normalizeFieldKey(fieldKey).replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim();
  return normalizedKey.includes("hansea nummer") ||
    normalizedKey.includes("intern nummer") ||
    normalizedKey === "vin" ||
    normalizedKey.includes("oude voertuignummers") ||
    normalizedKey.includes("oude voertuignummer") ||
    normalizedKey.includes("oude nummerplaten") ||
    normalizedKey.includes("oude nummerplaat");
}

function collectComparisonRows(bus) {
  const rows = [];
  if (!bus) return rows;

  const typeValue = cleanText(bus.Type || "");
  if (typeValue && typeValue !== "/") {
    rows.push({
      key: "__type__",
      label: translateVehicleFieldLabel("Type"),
      value: typeValue,
      isHansea: false
    });
  }

  for (const row of collectVehicleDisplayRows(bus)) {
    if (shouldHideComparisonField(row.key)) continue;
    rows.push(row);
  }

  return rows;
}

var compareOnlyDifferences = false;
function renderComparison() {
  if (!compareCardEl || !compareContentEl || !currentVehicleId || !compareVehicleId) {
    clearComparison();
    return;
  }

  const baseBus = findBusById(currentVehicleId);
  const compareBus = findBusById(compareVehicleId);
  if (!baseBus || !compareBus) {
    clearComparison();
    return;
  }

  const baseDisplayId = getVehicleDisplayId(baseBus) || currentVehicleId;
  const compareDisplayId = getVehicleDisplayId(compareBus) || compareVehicleId;
  const baseRows = collectComparisonRows(baseBus);
  const compareRows = collectComparisonRows(compareBus);
  const comparisonDateDetails = buildComparisonDateDetails(baseBus, compareBus, baseDisplayId, compareDisplayId);
  const rowMap = new Map();

  for (const row of baseRows) rowMap.set(row.key, { label: row.label, left: row, right: null });
  for (const row of compareRows) {
    const existing = rowMap.get(row.key);
    if (existing) existing.right = row;
    else rowMap.set(row.key, { label: row.label, left: null, right: row });
  }

  // ---- Nieuwe vergelijking: twee voertuigkaarten, opvallende verschillen en rijen per eigenschap ----
  const rows = Array.from(rowMap.entries()).map(([key, row]) => {
    const left = row.left?.value ?? "";
    const right = row.right?.value ?? "";
    return { key, label: row.label, left: row.left, right: row.right, same: normalizeSearchText(left) === normalizeSearchText(right) };
  });
  const sameCount = rows.filter((row) => row.same).length;
  const kindOf = (bus) => (bus.Voertuigsoort === "tram" ? getLabel("mapTram", "Tram") : getLabel("aboutBus", "Bus"));
  const ownerOf = (bus) => cleanCatalogValue(getVehicleField(bus, "Eigenaar"));
  const highlights = [];
  if (cleanCatalogValue(baseBus.Type) && normalizeSearchText(baseBus.Type) === normalizeSearchText(compareBus.Type)) highlights.push(getLabel("cmpSameModel", "Zelfde model"));
  if (ownerOf(baseBus) && normalizeSearchText(ownerOf(baseBus)) === normalizeSearchText(ownerOf(compareBus))) highlights.push(getLabel("cmpSameOwner", "Zelfde eigenaar"));
  const ageDetail = comparisonDateDetails.get("in dienst");
  if (ageDetail?.left) {
    const older = /ouder|older|älter|plus vieux|mayor|starszy|старше/i.test(ageDetail.left) ? baseDisplayId : /ouder|older|älter|plus vieux|mayor|starszy|старше/i.test(ageDetail.right || "") ? compareDisplayId : "";
    const diff = (ageDetail.left.split("•")[1] || "").trim();
    if (older && diff) highlights.push(getLabel("cmpOlder", "{id} is {diff}").replace("{id}", older).replace("{diff}", diff));
  }
  const vehicleCard = (bus, displayId, side) => {
    const retired = isOutOfService(bus);
    return `<div class="bb-cmp-car bb-cmp-car--${side}">
      <span class="bb-cmp-car__kind">${escapeHtml(kindOf(bus))}</span>
      <strong class="bb-cmp-car__id">${buildVehicleIdMarkup(bus, displayId)}</strong>
      <span class="bb-cmp-car__model">${escapeHtml(cleanCatalogValue(bus.Type) || "–")}</span>
      <span class="bb-cmp-car__owner">${escapeHtml(ownerOf(bus) || "")}</span>
      <span class="bb-cmp-status${retired ? " is-retired" : ""}">${escapeHtml(retired ? getLabel("searchRetired", "Uit dienst") : getLabel("searchSince", "In dienst"))}</span>
      <span class="bb-cmp-car__actions">
        <button type="button" class="bb-cmp-mini" data-compare-target="${side === "a" ? "base" : "compare"}">${escapeHtml(getLabel("cmpChange", "Wijzig"))}</button>
        <button type="button" class="bb-cmp-mini" data-compare-open="${escapeHtml(side === "a" ? currentVehicleId : compareVehicleId)}">${escapeHtml(getLabel("cmpOpen", "Open"))}</button>
      </span>
    </div>`;
  };
  const cell = (row, side) => {
    const value = side === "a" ? row.left : row.right;
    if (!value) return `<span class="bb-cmp-val is-empty">–</span>`;
    const detail = comparisonDateDetails.get(row.key)?.[side === "a" ? "left" : "right"] || "";
    const main = value.isHansea ? `<span class="compare-hansea">${escapeHtml(value.value)}</span>` : escapeHtml(value.value);
    return `<span class="bb-cmp-val">${main}${detail ? `<small>${escapeHtml(detail)}</small>` : ""}</span>`;
  };
  const rowsHtml = rows.map((row) => row.same
    ? `<li class="bb-cmp-row is-same"><span class="bb-cmp-row__label">${escapeHtml(row.label)}</span><span class="bb-cmp-row__both"><span class="bb-cmp-eq" aria-label="${escapeHtml(getLabel("cmpSame", "Gelijk"))}">=</span>${cell(row, "a")}</span></li>`
    : `<li class="bb-cmp-row"><span class="bb-cmp-row__label">${escapeHtml(row.label)}</span>${cell(row, "a")}${cell(row, "b")}</li>`).join("");

  compareContentEl.innerHTML = `
    <div class="bb-cmp">
      <div class="bb-cmp-cars">
        ${vehicleCard(baseBus, baseDisplayId, "a")}
        <button type="button" class="bb-cmp-swap" data-compare-swap aria-label="${escapeHtml(getLabel("cmpSwap", "Wissel om"))}" title="${escapeHtml(getLabel("cmpSwap", "Wissel om"))}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7h11l-3-3M17 17H6l3 3"/></svg></button>
        ${vehicleCard(compareBus, compareDisplayId, "b")}
      </div>
      ${highlights.length ? `<ul class="bb-cmp-highlights">${highlights.map((text) => `<li>${escapeHtml(text)}</li>`).join("")}</ul>` : ""}
      <div class="bb-cmp-toolbar">
        <span>${escapeHtml(getLabel("cmpSummary", "{same} van {total} gegevens zijn gelijk").replace("{same}", String(sameCount)).replace("{total}", String(rows.length)))}</span>
        <label class="bb-sr-toggle"><input type="checkbox" data-compare-diff ${compareOnlyDifferences ? "checked" : ""}><span>${escapeHtml(getLabel("cmpOnlyDiff", "Alleen verschillen"))}</span></label>
      </div>
      <ul class="bb-cmp-rows${compareOnlyDifferences ? " only-diff" : ""}">${rowsHtml}</ul>
    </div>
  `;

  if (compareCardSummaryEl) {
    compareCardSummaryEl.textContent = "";
    compareCardSummaryEl.hidden = true;
    compareCardSummaryEl.removeAttribute("data-active-summary");
  }
  if (compareCardEl.hidden) openOverlayModal(compareCardEl, { focusTarget: compareClearBtn, closeMenu: false });
  updateUrlState();
}

async function applyDeepLinkIfNeeded() {
  if (deeplinkHandled) return;
  deeplinkHandled = true;
  await applyRouteStateFromLocation();
}

async function applyRouteStateFromLocation() {
  // De zoekpagina (/search) beheert zichzelf; de rest van de router laat ze met rust.
  if (window.location.pathname.replace(/\/+$/, "") === "/search") return;
  if (typeof closeSearchPage === "function") closeSearchPage();
  const routeState = getRouteStateFromLocation();
  const params = new URLSearchParams(window.location.search);
  const linkedRoute = routeState.view === "lijn" ? cleanText(params.get("route")) : "";
  const linkedStop = routeState.view === "halte" ? cleanText(params.get("stop")) : "";
  routeNavigationLocked = true;
  closeTransientOverlays();

  try {
    currentPageView = routeState.view === "vehicle" ? "home" : routeState.view;
    setCurrentPageView(currentPageView);
    if (routeState.bus && voertuigen.length === 0) await laadVoertuigen();

    if (routeState.bus) {
      const shouldLoadVehicle =
        currentVehicleId !== routeState.bus ||
        !resultsWrapEl.classList.contains("show");
      if (shouldLoadVehicle) {
        voertuigInput.value = routeState.bus;
        setVehicleInputResolvedId(voertuigInput, routeState.bus);
        await zoekAlles({
          queryOverride: routeState.bus,
          historyMode: "replace"
        });
      } else {
        updateDocumentTitle(routeState.bus);
      }
    } else if (currentVehicleId || resultsWrapEl.classList.contains("show")) {
      terug({ historyMode: "replace", scrollBehavior: "auto" });
    } else {
      compareVehicleId = "";
      updateDocumentTitle("");
    }

    if (routeState.bus) {
      const resolvedCompare = routeState.compare ? resolveVehicleSearch(routeState.compare) : null;
      compareVehicleId =
        resolvedCompare?.bus &&
        routeState.compare &&
        routeState.compare !== routeState.bus
          ? (resolvedCompare.vehicleId || routeState.compare)
          : "";
      renderComparison();
    } else {
      compareVehicleId = "";
      clearComparison();
    }

    setCurrentPageView(routeState.view === "vehicle" ? "home" : routeState.view);
    if (routeState.view === "home") resetHomeMapFiltersForWidget();
    setHomeGtfsMapVisible(routeState.view === "home" || routeState.view === "kaart" || isMobileMenuOverlay(), routeState.view === "kaart");
    if (routeState.view === "halte") prepareHalteSearchPage();
    if (routeState.view === "lijn") prepareLineSearchPage();
    if (linkedRoute) {
      await laadRoutes();
      if (getRouteStateFromLocation().view !== "lijn" || new URLSearchParams(window.location.search).get("route") !== linkedRoute) return;
      const route = routesById.get(normalize(linkedRoute));
      if (route) await showLineSearchRoute(route);
      else setLineSearchStatus(routes.length
        ? getLabel("favoriteLineUnavailable", "Deze lijn staat niet meer in de huidige dienstregeling.")
        : getLabel("lineSearchError", "Lijngegevens konden niet worden opgehaald. Probeer het later opnieuw."), true);
    }
    if (linkedStop) {
      if (!/^\d{1,12}$/.test(linkedStop) || !isValidHalteCode(linkedStop)) {
        setHalteStatus(getLabel("haltSearchInvalid", "Voer een haltecode of haltenaam in."));
      } else {
        if (haltecodeInputEl) haltecodeInputEl.value = linkedStop;
        try {
          const matches = await searchHaltesLocal(linkedStop);
          if (getRouteStateFromLocation().view !== "halte" || new URLSearchParams(window.location.search).get("stop") !== linkedStop) return;
          if (!stops.length) throw new Error("Haltegegevens niet beschikbaar");
          const exactMatches = matches.filter((stop) =>
            (stop.haltenummers || []).some((code) => normalizeHalteCode(code) === linkedStop)
          );
          renderHalteSearchResults(exactMatches);
          setHalteStatus(exactMatches.length ? "" : getLabel("haltSearchNoResults", "Geen haltes gevonden."));
        } catch (error) {
          console.warn("Gedeelde halte laden mislukt", error);
          setHalteStatus(getLabel("haltSearchFailed", "Haltes konden niet worden opgehaald."));
        }
      }
    }
  } finally {
    routeNavigationLocked = false;
    updateUrlState("replace");
  }
}

// Voertuigkaartje hangt vast aan het voertuig op de kaart: het beweegt mee bij slepen, zoomen en live updates.
function positionHomeGtfsVehicleCard() {
  const cardEl = document.getElementById("homeGtfsVehicleCard");
  const map = cardEl?._map;
  if (!cardEl || cardEl.hidden || !map || !cardEl._anchorLatLng) return;
  const container = map.getContainer();
  if (cardEl.parentElement !== container) {
    container.appendChild(cardEl);
    if (window.L?.DomEvent) {
      window.L.DomEvent.disableClickPropagation(cardEl);
      window.L.DomEvent.disableScrollPropagation(cardEl);
    }
  }
  cardEl.classList.remove("is-map-fullscreen-top");
  const size = map.getSize();
  const point = map.latLngToContainerPoint(cardEl._anchorLatLng);
  const margin = 10;
  const gap = 16;
  // Bedieningspaneel over de volle breedte (GSM)? Dan nooit eronder of erover schuiven.
  let minTop = margin;
  const side = homeGtfsMapPanelEl?.querySelector(".bb-map-side");
  if (side && side.offsetParent) {
    const sideRect = side.getBoundingClientRect();
    const boxRect = container.getBoundingClientRect();
    if (sideRect.width > boxRect.width * 0.6 && sideRect.bottom > boxRect.top) minTop = Math.max(minTop, sideRect.bottom - boxRect.top + 8);
  }
  const width = Math.min(300, size.x - margin * 2);
  cardEl.style.width = `${width}px`;
  const height = cardEl.offsetHeight;
  const outside = point.x < -20 || point.y < minTop - 20 || point.x > size.x + 20 || point.y > size.y + 20;
  cardEl.classList.toggle("is-offscreen", outside);
  const left = Math.min(Math.max(point.x - width / 2, margin), size.x - width - margin);
  const roomAbove = point.y - gap - height >= minTop;
  const roomBelow = point.y + gap + height <= size.y - margin;
  const placeAbove = roomAbove || !roomBelow;
  let top = placeAbove ? point.y - gap - height : point.y + gap;
  top = Math.min(Math.max(top, minTop), Math.max(minTop, size.y - height - margin));
  const tail = Math.min(Math.max(point.x - left, 22), width - 22);
  cardEl.style.transform = `translate3d(${Math.round(left)}px, ${Math.round(top)}px, 0)`;
  cardEl.style.left = "0px";
  cardEl.style.top = "0px";
  cardEl.style.setProperty("--tail-x", `${tail}px`);
  cardEl.classList.toggle("is-below", !placeAbove);
}

// Realtime kaart: status van filters, volgen en zoeken.
const homeMapViewState = { kind: "", followId: "" };

function getHomeMapSnapshotKind(snapshot) {
  // Alle trams staan in de tramlijst; elk voertuig dat daar niet in staat, is een bus.
  return snapshot?.vehicle ? getVehicleKind(snapshot.vehicle) : "bus";
}

function getHomeMapFavoriteId(snapshot) {
  return normalize(snapshot?.vehicle?.Voertuignummer || getHomeGtfsMapVehicleLinkId(snapshot));
}

function formatRealtimeAge(timestamp) {
  if (!Number.isFinite(timestamp)) return "";
  const seconds = Math.max(0, Math.round((Date.now() - timestamp) / 1000));
  if (seconds < 60) return fillTemplate(getLabel("mapAgeSeconds", "{id} s geleden"), String(seconds));
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return fillTemplate(getLabel("mapAgeMinutes", "{id} min geleden"), String(minutes));
  return "";
}

function buildVehicleMapPopup(snapshot) {
  const vehicleLinkId = getHomeGtfsMapVehicleLinkId(snapshot);
  const vehicleUrl = getHomeGtfsMapVehicleUrl(snapshot);
  const routeColor = snapshot.routeColor || "#2563eb";
  const routeTextColor = snapshot.routeTextColor || "#ffffff";
  const modelText = cleanText(snapshot.type) || getLabel("unknownVehicleModel", "Onbekend voertuigmodel");
  const ownerText = cleanText(snapshot.owner);
  const owner = ownerText && ownerText !== "/" ? ownerText : "–";
  const destinationText = cleanText(snapshot.destinationText);
  const destination = destinationText && destinationText !== "/" ? destinationText : getLabel("mapUnknownDestination", "Bestemming onbekend");
  const routeShort = cleanText(snapshot.routeShort) || "–";
  const currentStopText = cleanText(snapshot.currentStopName);
  const currentStop = currentStopText && currentStopText !== "/" ? currentStopText : getLabel("unknownStop", "Onbekende halte");
  const updatedText = formatRealtimeTimestampForUi(snapshot.updatedAt);
  const ageText = formatRealtimeAge(snapshot.updatedAt);
  const kind = getHomeMapSnapshotKind(snapshot);
  const kindLabel = kind === "tram" ? getLabel("mapTram", "Tram") : getLabel("mapBus", "Bus");
  const isFollowing = homeMapViewState.followId && normalizeLookup(homeMapViewState.followId) === normalizeLookup(vehicleLinkId);
  const isFavorite = favorites.includes(getHomeMapFavoriteId(snapshot));
  const closeLabel = getLabel("close", "Sluiten");
  const icon = (path) => `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">${path}</svg>`;
  return `
    <div class="bb-vcard" data-card-vehicle-id="${escapeHtml(vehicleLinkId)}" style="--route:${escapeHtml(routeColor)};">
      <div class="bb-vcard-head">
        <span class="bb-vcard-kind" title="${escapeHtml(kindLabel)}">${buildVehicleKindIconMarkup(snapshot.vehicle || snapshot.vehicleId)}</span>
        <span class="bb-vcard-title">
          <strong>${escapeHtml(snapshot.displayVehicleId || getVehicleDisplayId(snapshot.vehicle || snapshot.vehicleId) || snapshot.vehicleId)}</strong>
          <span>${escapeHtml(kindLabel)} · ${escapeHtml(modelText)}</span>
        </span>
        <button type="button" class="vehicle-card-close bb-vcard-close" data-vehicle-card-close aria-label="${escapeHtml(closeLabel)}" title="${escapeHtml(closeLabel)}">
          ${icon('<path d="M6 6l12 12M18 6L6 18"></path>')}
        </button>
      </div>
      <div class="bb-vcard-route">
        <span class="line-badge" style="--line-badge-bg:${escapeHtml(routeColor)};--line-badge-fg:${escapeHtml(routeTextColor)};">${escapeHtml(routeShort)}</span>
        <span class="bb-vcard-destination">
          <small>${escapeHtml(getLabel("mapDirection", "Richting"))}</small>
          <strong>${escapeHtml(destination)}</strong>
        </span>
      </div>
      <dl class="bb-vcard-facts">
        <div><dt>${escapeHtml(t("currentStop"))}</dt><dd>${escapeHtml(currentStop)}</dd></div>
        ${owner !== "–" ? `<div><dt>${escapeHtml(getLabel("vehicleOwnerLabel", "Eigenaar"))}</dt><dd>${escapeHtml(owner)}</dd></div>` : ""}
      </dl>
      ${updatedText ? `<p class="bb-vcard-updated"><span class="bb-vcard-live" aria-hidden="true"></span>${escapeHtml(ageText || updatedText)}</p>` : ""}
      <div class="bb-vcard-actions">
        <a class="btn bb-vcard-open" href="${escapeHtml(vehicleUrl || "#")}" data-home-gtfs-vehicle-id="${escapeHtml(vehicleLinkId)}">${escapeHtml(getLabel("mapOpenVehicle", "Voertuigfiche"))}</a>
        <button type="button" class="bb-vcard-btn${isFollowing ? " is-active" : ""}" data-vehicle-card-follow aria-pressed="${isFollowing}" title="${escapeHtml(getLabel("mapFollowHint", "Kaart blijft op dit voertuig gericht"))}">
          ${icon('<circle class="fi" cx="12" cy="12" r="3.5"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3"/>')}
          <span>${escapeHtml(isFollowing ? getLabel("mapFollowing", "Volgt") : getLabel("mapFollow", "Volgen"))}</span>
        </button>
        <button type="button" class="bb-vcard-btn bb-vcard-btn--icon${isFavorite ? " is-active" : ""}" data-vehicle-card-favorite aria-pressed="${isFavorite}" aria-label="${escapeHtml(isFavorite ? getLabel("mapFavoriteRemove", "Verwijderen uit favorieten") : getLabel("mapFavoriteAdd", "Toevoegen aan favorieten"))}" title="${escapeHtml(isFavorite ? getLabel("mapFavoriteRemove", "Verwijderen uit favorieten") : getLabel("mapFavoriteAdd", "Toevoegen aan favorieten"))}">
          ${icon('<path class="fi" d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9Z"/>')}
        </button>
        <button type="button" class="bb-vcard-btn bb-vcard-btn--icon" data-vehicle-card-share data-share-url="${escapeHtml(vehicleUrl || "")}" aria-label="${escapeHtml(getLabel("mapShare", "Delen"))}" title="${escapeHtml(getLabel("mapShare", "Delen"))}">
          ${icon('<circle class="fi" cx="18" cy="5.5" r="2.5"/><circle class="fi" cx="6" cy="12" r="2.5"/><circle class="fi" cx="18" cy="18.5" r="2.5"/><path d="m8.2 10.8 7.6-4.1M8.2 13.2l7.6 4.1"/>')}
        </button>
        <a class="bb-vcard-btn bb-vcard-btn--icon" href="${escapeHtml(BUSINFO_URL)}" target="_blank" rel="noopener noreferrer" aria-label="${escapeHtml(getLabel("tripHistoryTitle", "Rittenhistoriek"))}" title="${escapeHtml(getLabel("tripHistoryTitle", "Rittenhistoriek"))}">
          ${icon('<circle class="fi" cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>')}
        </a>
      </div>
    </div>
  `;
}

function openHomeGtfsVehicleCardFor(snapshot, map = homeGtfsMap) {
  const cardEl = document.getElementById("homeGtfsVehicleCard");
  if (!cardEl || !snapshot || !map) return;
  cardEl.innerHTML = buildHomeGtfsMapPopup(snapshot);
  cardEl.hidden = false;
  cardEl._anchorLatLng = [snapshot.latitude, snapshot.longitude];
  cardEl._map = map;
  if (cardEl._boundMap !== map) {
    cardEl._boundMap = map;
    let frame = 0;
    const reposition = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => { frame = 0; positionHomeGtfsVehicleCard(); });
    };
    map.on("move zoom resize viewreset", reposition);
    map.on("zoomstart", () => cardEl.classList.add("is-zooming"));
    map.on("zoomend", () => { cardEl.classList.remove("is-zooming"); positionHomeGtfsVehicleCard(); });
  }
  positionHomeGtfsVehicleCard();
}

function findHomeMapSnapshot(query) {
  const needle = normalizeLookup(query);
  if (!needle) return null;
  return homeGtfsMapSnapshots.find((snapshot) => [
    snapshot.displayVehicleId,
    snapshot.vehicleId,
    getHomeGtfsMapVehicleLinkId(snapshot),
    snapshot.vehicle?.Voertuignummer
  ].some((value) => value && normalizeLookup(value) === needle)) || null;
}

function setHomeMapFindMessage(message) {
  const messageEl = document.getElementById("homeMapFindMessage");
  if (!messageEl) return;
  messageEl.textContent = message || "";
  messageEl.hidden = !message;
}

async function focusHomeMapVehicle(snapshot, { zoom = 15 } = {}) {
  if (!snapshot || !homeGtfsMap) return;
  const selectedModel = homeMapModelFilterEl?.value || "";
  const hiddenByFilter =
    (homeMapViewState.kind && getHomeMapSnapshotKind(snapshot) !== homeMapViewState.kind) ||
    (selectedModel && getHomeMapModelKey(snapshot) !== selectedModel);
  if (hiddenByFilter) {
    homeMapViewState.kind = "";
    if (homeMapModelFilterEl) homeMapModelFilterEl.value = "";
    syncHomeMapKindButtons();
    await applyHomeMapFilter();
  }
  homeGtfsMap.setView([snapshot.latitude, snapshot.longitude], Math.max(homeGtfsMap.getZoom() || 0, zoom), { animate: !settings.reduceMotion });
  window.setTimeout(() => openHomeGtfsVehicleCardFor(snapshot), settings.reduceMotion ? 0 : 280);
}

function syncHomeMapKindButtons() {
  document.querySelectorAll("[data-map-kind]").forEach((button) => {
    const active = (button.getAttribute("data-map-kind") || "") === homeMapViewState.kind;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-pressed", String(active));
  });
}

let liveCardShownTotal = 0;
function animateLiveCardNumber(element, target) {
  const start = liveCardShownTotal;
  liveCardShownTotal = target;
  const locale = document.documentElement.lang || "nl";
  if (settings.reduceMotion || !start || start === target || typeof requestAnimationFrame !== "function") {
    element.textContent = target.toLocaleString(locale);
    return;
  }
  const began = performance.now();
  const step = (now) => {
    const t = Math.min(1, (now - began) / 700);
    const eased = 1 - Math.pow(1 - t, 3);
    element.textContent = Math.round(start + (target - start) * eased).toLocaleString(locale);
    if (t < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function updateHomeMapKindCounts() {
  const counts = { "": homeGtfsMapSnapshots.length, bus: 0, tram: 0, other: 0 };
  homeGtfsMapSnapshots.forEach((snapshot) => {
    const kind = getHomeMapSnapshotKind(snapshot);
    counts[kind === "tram" ? "tram" : "bus"] += 1;
  });
  const hasData = counts[""] > 0;
  const locale = document.documentElement.lang || "nl";
  document.querySelectorAll("[data-map-count]").forEach((element) => {
    const kind = element.getAttribute("data-map-count") || "";
    const value = counts[kind] ?? 0;
    const inLiveCard = Boolean(element.closest(".bb-live-card"));
    if (inLiveCard && !hasData) { element.textContent = "–"; return; }
    if (inLiveCard && kind === "") { animateLiveCardNumber(element, value); return; }
    element.textContent = value.toLocaleString(locale);
  });
  document.querySelectorAll("[data-live-bar]").forEach((bar) => {
    const kind = bar.getAttribute("data-live-bar");
    const share = hasData ? (counts[kind] / counts[""]) * 100 : 0;
    bar.style.width = `${share}%`;
  });
  const card = document.querySelector(".bb-live-card");
  card?.classList.toggle("is-waiting", !hasData);
  const labels = { "": getLabel("mapKindAll", "Alles"), bus: getLabel("mapBuses", "Bussen"), tram: getLabel("mapTrams", "Trams"), other: getLabel("mapOtherVehicles", "Overig") };
  document.querySelectorAll("[data-map-kind-label]").forEach((element) => {
    element.textContent = labels[element.getAttribute("data-map-kind-label") || ""];
  });
}

function updateHomeMapFollowBar() {
  const barEl = document.getElementById("homeMapFollowBar");
  if (!barEl) return;
  barEl.hidden = !homeMapViewState.followId;
  const textEl = document.getElementById("homeMapFollowText");
  if (textEl) textEl.textContent = fillTemplate(getLabel("mapFollowingBar", "Je volgt voertuig {id}"), homeMapViewState.followId);
  const stopBtn = document.getElementById("homeMapFollowStopBtn");
  if (stopBtn) stopBtn.textContent = getLabel("mapFollowStop", "Stoppen");
}

function setHomeMapFollow(vehicleLinkId) {
  homeMapViewState.followId = vehicleLinkId || "";
  void setScreenWakeLock(Boolean(homeMapViewState.followId));
  updateHomeMapFollowBar();
  const cardEl = document.getElementById("homeGtfsVehicleCard");
  const snapshot = homeMapViewState.followId ? findHomeMapSnapshot(homeMapViewState.followId) : null;
  if (snapshot) {
    homeGtfsMap?.panTo([snapshot.latitude, snapshot.longitude], { animate: !settings.reduceMotion });
    if (cardEl && !cardEl.hidden) openHomeGtfsVehicleCardFor(snapshot);
  } else if (cardEl && !cardEl.hidden) {
    const openId = cardEl.querySelector("[data-card-vehicle-id]")?.getAttribute("data-card-vehicle-id");
    const openSnapshot = openId ? findHomeMapSnapshot(openId) : null;
    if (openSnapshot) openHomeGtfsVehicleCardFor(openSnapshot);
  }
}

function followHomeMapVehicleAfterRefresh() {
  if (!homeMapViewState.followId || !homeGtfsMap) return;
  const snapshot = findHomeMapSnapshot(homeMapViewState.followId);
  if (!snapshot) {
    setHomeMapFindMessage(fillTemplate(getLabel("mapFollowLost", "Voertuig {id} is niet meer zichtbaar op de kaart. Volgen is gestopt."), homeMapViewState.followId));
    homeMapViewState.followId = "";
    updateHomeMapFollowBar();
    return;
  }
  homeGtfsMap.panTo([snapshot.latitude, snapshot.longitude], { animate: !settings.reduceMotion });
}

async function shareHomeMapVehicle(url, label) {
  if (!url) return;
  try {
    if (navigator.share) {
      await navigator.share({ title: `BUSBIB · ${label}`, url });
      return;
    }
    await navigator.clipboard.writeText(url);
    void showAppAlert(getLabel("mapLinkCopied", "Link gekopieerd."));
  } catch (error) {
    if (error?.name === "AbortError") return;
    void showAppAlert(fillTemplate(getLabel("mapShareFallback", "Kopieer deze link: {id}"), url));
  }
}

function buildLoadingSkeletonMarkup(label, lineCount = 3) {
  const lineClasses = ["long", "medium", "short", "medium", "long"];
  const lines = Array.from({ length: lineCount }, (_, index) =>
    `<span class="skeleton-line skeleton-line--${lineClasses[index % lineClasses.length]}"></span>`
  ).join("");
  return `<div class="loading-skeleton" role="status" aria-live="polite">
    <div class="loading-skeleton-head"><span class="spinner" aria-hidden="true"></span><span class="loading">${escapeHtml(label)}</span></div>
    ${lines}
  </div>`;
}

function setHomeGtfsMapStatus(message, tone = "") {
  if (!homeGtfsMapStatusEl) return;
  const errorEl = document.getElementById("homeGtfsMapError");
  if (tone === "error") {
    closeMapFullscreen(homeGtfsMapPanelEl);
    closeHomeGtfsVehicleCard();
    homeGtfsMapPanelEl?.classList.add("is-unavailable");
    if (errorEl) errorEl.hidden = false;
    if (document.activeElement === homeGtfsMapPanelEl) {
      document.getElementById("homeGtfsMapRetryBtn")?.focus({ preventScroll: true });
    }
  } else if (tone === "loading" || !homeGtfsMapPanelEl?.classList.contains("is-unavailable")) {
    homeGtfsMapPanelEl?.classList.remove("is-unavailable");
    if (errorEl) errorEl.hidden = true;
  }
  homeGtfsMapStatusEl.textContent = "";
  if (tone === "loading") {
    const spinnerEl = document.createElement("span");
    spinnerEl.className = "spinner";
    spinnerEl.setAttribute("aria-hidden", "true");
    homeGtfsMapStatusEl.append(spinnerEl, document.createTextNode(message));
  } else {
    homeGtfsMapStatusEl.textContent = message;
  }
  homeGtfsMapStatusEl.dataset.tone = tone;
}

function closeHomeGtfsVehicleCard() {
  const cardEl = document.getElementById("homeGtfsVehicleCard");
  if (!cardEl) return;
  cardEl.hidden = true;
  cardEl.replaceChildren();
}

// Op de startpagina is de kaart een compacte widget; op /map de volledige kaart met filters.
function resetHomeMapFiltersForWidget() {
  if (!homeMapViewState.kind && !homeMapModelFilterEl?.value) return;
  homeMapViewState.kind = "";
  if (homeMapModelFilterEl) homeMapModelFilterEl.value = "";
  syncHomeMapKindButtons();
  void applyHomeMapFilter().catch(() => {});
}

function setHomeGtfsMapVisible(visible, force = false) {
  if (!homeGtfsMapPanelEl) return;
  const shouldShow = visible && (force || settings.showHomeRealtimeMap);
  const wasHidden = homeGtfsMapPanelEl.hidden;
  if (!shouldShow) closeMapFullscreen(homeGtfsMapPanelEl);
  homeGtfsMapPanelEl.hidden = !shouldShow;
  homeGtfsMapPanelEl.setAttribute("aria-hidden", String(!shouldShow));
  if (!shouldShow) closeHomeGtfsVehicleCard();
  if (shouldShow && homeGtfsMap) {
    window.setTimeout(() => {
      if (homeGtfsMapPanelEl.hidden) return;
      homeGtfsMap.invalidateSize();
      if (wasHidden) {
        homeGtfsMap.setView(HOME_GTFS_MAP_CENTER, homeGtfsMap.getZoom() || HOME_GTFS_MAP_ZOOM, { animate: false });
      }
    }, 0);
  }
}

function addPublicTransportTileLayer(mapInstance) {
  if (!mapInstance || !window.L) return null;
  const L = window.L;
  mapInstance.attributionControl?.setPrefix('<a href="https://leafletjs.com" target="_blank" rel="noopener noreferrer">Leaflet</a>');
  const publicTransportLayer = L.tileLayer(PUBLIC_TRANSPORT_TILE_URL, {
    attribution: PUBLIC_TRANSPORT_TILE_ATTRIBUTION,
    maxZoom: 18,
    updateWhenIdle: true,
    updateWhenZooming: false,
    keepBuffer: 1
  });
  let fallbackAdded = false;
  publicTransportLayer.on("tileerror", () => {
    if (fallbackAdded) return;
    fallbackAdded = true;
    mapInstance.removeLayer(publicTransportLayer);
    L.tileLayer(FALLBACK_TILE_URL, {
      attribution: FALLBACK_TILE_ATTRIBUTION,
      updateWhenIdle: true,
      updateWhenZooming: false,
      keepBuffer: 1
    }).addTo(mapInstance);
  });
  return publicTransportLayer.addTo(mapInstance);
}

// Kaarten mogen de paginascroll niet vangen: wiel zoomt pas met Ctrl, slepen op touch vraagt twee vingers.
function isTouchMapDevice() {
  return !!(window.L?.Browser?.mobile || window.matchMedia?.("(pointer: coarse)").matches);
}

// Op aanraakschermen sleep je normaal met twee vingers (zodat de pagina gewoon scrolt).
// Op volledig scherm is er niets om te scrollen, dus dan werkt de kaart met één vinger.
function setMapFullscreenTouch(mapInstance, active) {
  if (!mapInstance?.dragging || !isTouchMapDevice()) return;
  if (active) mapInstance.dragging.enable();
  else mapInstance.dragging.disable();
}

function getScrollFriendlyMapOptions() {
  const isTouch = !!(window.L?.Browser?.mobile || window.matchMedia?.("(pointer: coarse)").matches);
  return {
    scrollWheelZoom: false,
    dragging: !isTouch,
    tap: false
  };
}

// Ctrl/Cmd + scrollwiel zoomt de kaart. De luisteraar hangt enkel aan kaarten,
// zodat gewoon scrollen op de pagina nooit op JavaScript hoeft te wachten.
function bindCtrlWheelZoom(L) {
  if (!L?.Map || L.Map.__bbCtrlWheel) return;
  L.Map.__bbCtrlWheel = true;
  L.Map.addInitHook(function bindWheel() {
    const mapInstance = this;
    mapInstance.getContainer().addEventListener("wheel", (event) => {
      if (!(event.ctrlKey || event.metaKey)) return;
      event.preventDefault();
      mapInstance.setZoom(mapInstance.getZoom() + (event.deltaY < 0 ? 1 : -1));
    }, { passive: false });
  });
}

async function initHomeGtfsMap() {
  if (!homeGtfsMapEl || homeGtfsMap) return;
  const L = await ensureLeafletLoaded();
  homeGtfsMap = L.map("homeGtfsMap", {
    zoomControl: true,
    preferCanvas: true,
    ...getScrollFriendlyMapOptions()
  }).setView(HOME_GTFS_MAP_CENTER, HOME_GTFS_MAP_ZOOM);
  addPublicTransportTileLayer(homeGtfsMap);
  addCurrentLocationControl(homeGtfsMap);
  addMapFullscreenControl(homeGtfsMap, homeGtfsMapPanelEl);
  homeGtfsMapMarkers = L.layerGroup().addTo(homeGtfsMap);
}

function updateMapFullscreenButton(button, active) {
  const label = active
    ? getLabel("mapExitFullscreen", "Volledig scherm sluiten")
    : getLabel("mapFullscreen", "Volledig scherm");
  button.title = label;
  button.setAttribute("aria-label", label);
  button.setAttribute("aria-pressed", String(active));
}

function syncMapFullscreenPage() {
  const active = Boolean(
    document.querySelector(".map-fullscreen-fallback") ||
    document.fullscreenElement?.querySelector(".leaflet-control-fullscreen-button")
  );
  document.documentElement.classList.toggle("map-fullscreen-open", active);
  document.body.classList.toggle("map-fullscreen-open", active);
}

function closeMapFullscreen(container) {
  if (!container) return;
  if (document.fullscreenElement === container) {
    void document.exitFullscreen().catch((error) => console.warn("Volledig scherm sluiten mislukt", error));
  }
  if (container.classList.contains("map-fullscreen-fallback")) {
    container.classList.remove("map-fullscreen-fallback");
    syncMapFullscreenPage();
    container.querySelector(".leaflet-control-fullscreen-button")?.focus({ preventScroll: true });
    const mapInstance = container === homeGtfsMapPanelEl || container === homeGtfsMapEl
      ? homeGtfsMap
      : lineSearchMaps.find((entry) => entry.container === container)?.map || map;
    setMapFullscreenTouch(mapInstance, false);
    window.requestAnimationFrame(() => {
      if (mapInstance?._loaded) mapInstance.invalidateSize(false);
      if (mapInstance === homeGtfsMap) positionHomeGtfsVehicleCard();
    });
    const button = container.querySelector(".leaflet-control-fullscreen-button");
    if (button) updateMapFullscreenButton(button, false);
  }
}

function addMapFullscreenControl(mapInstance, fullscreenContainer = mapInstance.getContainer()) {
  const L = window.L;
  const container = fullscreenContainer;
  const control = L.control({ position: "topleft" });
  let button;
  const sync = () => {
    const active = document.fullscreenElement === container || container.classList.contains("map-fullscreen-fallback");
    syncMapFullscreenPage();
    updateMapFullscreenButton(button, active);
    setMapFullscreenTouch(mapInstance, active);
    window.requestAnimationFrame(() => {
      if (mapInstance._loaded) mapInstance.invalidateSize(false);
      if (mapInstance === homeGtfsMap) positionHomeGtfsVehicleCard();
    });
  };
  control.onAdd = () => {
    const wrapper = L.DomUtil.create("div", "leaflet-bar leaflet-control-fullscreen");
    button = L.DomUtil.create("button", "leaflet-control-fullscreen-button", wrapper);
    button.type = "button";
    button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"></path></svg>';
    updateMapFullscreenButton(button, false);
    L.DomEvent.disableClickPropagation(wrapper);
    L.DomEvent.on(button, "click", async (event) => {
      L.DomEvent.stop(event);
      if (document.fullscreenElement === container || container.classList.contains("map-fullscreen-fallback")) {
        closeMapFullscreen(container);
        return;
      }
      if (container.requestFullscreen) {
        try {
          await container.requestFullscreen();
          return;
        } catch (error) {
          console.warn("Native volledig scherm niet beschikbaar; kaart wordt schermvullend weergegeven", error);
        }
      }
      container.classList.add("map-fullscreen-fallback");
      sync();
    });
    return wrapper;
  };
  control.addTo(mapInstance);
  const onKeyDown = (event) => {
    if (event.key === "Escape" && container.classList.contains("map-fullscreen-fallback")) closeMapFullscreen(container);
  };
  document.addEventListener("fullscreenchange", sync);
  document.addEventListener("keydown", onKeyDown);
  mapInstance.on("unload", () => {
    document.removeEventListener("fullscreenchange", sync);
    document.removeEventListener("keydown", onKeyDown);
  });
}

function addCurrentLocationControl(mapInstance) {
  const L = window.L;
  const locationLayer = L.layerGroup().addTo(mapInstance);
  const control = L.control({ position: "topleft" });

  control.onAdd = () => {
    const container = L.DomUtil.create("div", "leaflet-control-location leaflet-bar");
    const button = L.DomUtil.create("button", "leaflet-control-location-button", container);
    button.type = "button";
    button.title = t("mapCurrentLocation");
    button.setAttribute("aria-label", t("mapCurrentLocation"));
    button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path class="fi" d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"></path><circle class="fi" cx="12" cy="10" r="2.5"></circle></svg>';

    L.DomEvent.disableClickPropagation(container);
    L.DomEvent.on(button, "click", (event) => {
      L.DomEvent.stop(event);
      if (!navigator.geolocation) {
        window.alert(t("mapLocationUnsupported"));
        return;
      }

      button.disabled = true;
      button.setAttribute("aria-busy", "true");
      navigator.geolocation.getCurrentPosition(
        ({ coords }) => {
          locationLayer.clearLayers();
          L.circle([coords.latitude, coords.longitude], {
            radius: coords.accuracy,
            color: "#1677d2",
            weight: 2,
            fillColor: "#1677d2",
            fillOpacity: 0.12
          }).addTo(locationLayer);
          L.marker([coords.latitude, coords.longitude], {
            icon: L.divIcon({
              className: "leaflet-location-marker",
              html: '<svg viewBox="0 0 24 32" aria-hidden="true"><path d="M12 1C5.9 1 1 5.9 1 12c0 7.3 11 19 11 19s11-11.7 11-19C23 5.9 18.1 1 12 1Z"></path><circle cx="12" cy="12" r="4"></circle></svg>',
              iconSize: [32, 40],
              iconAnchor: [16, 40]
            })
          }).addTo(locationLayer);
          mapInstance.setView(
            [coords.latitude, coords.longitude],
            Math.max(mapInstance.getZoom(), 16)
          );
          button.disabled = false;
          button.removeAttribute("aria-busy");
        },
        (error) => {
          console.warn("Eigen locatie ophalen mislukt", error);
          button.disabled = false;
          button.removeAttribute("aria-busy");
          window.alert(t("mapLocationError"));
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 }
      );
    });

    return container;
  };
  control.addTo(mapInstance);
}

function findVehicleFromGtfsVehicleId(vehicleId = "") {
  const normalizedVehicleId = normalizeLookup(vehicleId);
  if (!normalizedVehicleId) return null;
  const directMatch = resolveVehicleSearch(vehicleId).bus;
  if (directMatch) return directMatch;
  return voertuigen.find((vehicle) => normalizeLookup(getVisibleVehicleId(vehicle?.Voertuignummer || "")) === normalizedVehicleId) || null;
}

function getHomeGtfsMapSnapshot(vehicleId, entity, derivedData = null) {
  const payload = getEntityVehiclePayload(entity);
  const position = payload?.position || {};
  const latitude = Number(position.latitude ?? position.lat);
  const longitude = Number(position.longitude ?? position.lon ?? position.lng);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;

  const vehicle = findVehicleFromGtfsVehicleId(vehicleId);
  const vehicleDescriptor = extractTripDescriptor(payload);
  let tripUpdate = derivedData
    ? getTripUpdateForVehicleFromDerivedData(derivedData, vehicleId, vehicleDescriptor.tripId)
    : null;
  if (!tripUpdate && derivedData) {
    const gpsEntityId = cleanText(entity?.id || entity?.entityId || entity?.entity_id || "");
    tripUpdate = getTripUpdateForEntityIdFromDerivedData(derivedData, gpsEntityId);
  }
  const tripUpdateDescriptor = extractTripDescriptor(tripUpdate);
  const descriptor = {
    tripId: vehicleDescriptor.tripId || tripUpdateDescriptor.tripId,
    routeId: vehicleDescriptor.routeId || tripUpdateDescriptor.routeId,
    routeShortName: vehicleDescriptor.routeShortName || tripUpdateDescriptor.routeShortName,
    headsign: vehicleDescriptor.headsign || tripUpdateDescriptor.headsign
  };
  const tripId = cleanText(descriptor.tripId);
  const provisionalRouteId = pickFirstText(cleanText(descriptor.routeId), getRouteKeyFromTripId(tripId));
  const tripData = findTripData(provisionalRouteId, tripId, descriptor.headsign);
  const routeId = pickFirstText(tripData?.route_id, provisionalRouteId, getRouteKeyFromTripId(tripId));
  const routeData = findRouteDataByRouteId(routeId, tripId);
  const currentStopContext = tripUpdate ? getCurrentStopContext(payload, tripUpdate) : { stopId: "", source: "unavailable" };
  const currentStopName = getStopDisplayName(currentStopContext.stopId);
  const timestamp = getEntityRealtimeTimestamp(entity);
  const routeColorRaw = (routeData?.route_color || "").replace(/[^0-9a-fA-F]/g, "").slice(0, 6);
  const routeTextColorRaw = (routeData?.route_text_color || "").replace(/[^0-9a-fA-F]/g, "").slice(0, 6);
  return {
    vehicleId: cleanText(vehicleId),
    vehicle,
    displayVehicleId: vehicle ? getVehicleDisplayId(vehicle) : cleanText(vehicleId),
    known: !!vehicle,
    type: vehicle?.Type || "",
    owner: getVehicleField(vehicle, "Eigenaar"),
    latitude,
    longitude,
    bearing: Number(position.bearing || 0),
    routeShort: pickFirstText(routeData?.route_short_name, descriptor.routeShortName, routeId) || "",
    routeColor: routeColorRaw.length === 6 ? `#${routeColorRaw}` : "#2563eb",
    routeTextColor: routeTextColorRaw.length === 6 ? `#${routeTextColorRaw}` : "#ffffff",
    destinationText: getDestinationDisplayName(
      pickFirstText(tripData?.trip_headsign, descriptor.headsign, tripData?.trip_short_name)
    ) || getTripUpdateDestination(tripUpdate),
    currentStopName,
    updatedAt: timestamp
  };
}

function getHomeGtfsMapVehicleLinkId(snapshot) {
  const vehicleId = snapshot?.vehicle?.Voertuignummer || snapshot?.vehicleId || "";
  return getVisibleVehicleId(vehicleId);
}

function getHomeGtfsMapVehicleUrl(snapshot) {
  const linkId = getHomeGtfsMapVehicleLinkId(snapshot);
  if (!linkId) return "";
  const url = new URL(getVehiclePublicUrl(linkId));
  return url.toString();
}

function buildHomeGtfsMapPopup(snapshot) {
  return buildVehicleMapPopup(snapshot);
}

function updateOpenHomeGtfsMapVehicleCard(snapshots) {
  const cardEl = document.getElementById("homeGtfsVehicleCard");
  if (!cardEl || cardEl.hidden) return;
  const vehicleLink = cardEl.querySelector("[data-card-vehicle-id]") || cardEl.querySelector("[data-home-gtfs-vehicle-id]");
  const vehicleId = vehicleLink?.getAttribute("data-card-vehicle-id") || vehicleLink?.getAttribute("data-home-gtfs-vehicle-id") || "";
  if (!vehicleId) return;

  const snapshot = snapshots.find(
    (candidate) => normalizeLookup(getHomeGtfsMapVehicleLinkId(candidate)) === normalizeLookup(vehicleId)
  );
  if (!snapshot) {
    closeHomeGtfsVehicleCard();
    return;
  }

  cardEl.innerHTML = buildHomeGtfsMapPopup(snapshot);
  cardEl._anchorLatLng = [snapshot.latitude, snapshot.longitude];
  positionHomeGtfsVehicleCard();
}

async function renderHomeGtfsMap(snapshots) {
  if (!homeGtfsMapPanelEl || !homeGtfsMapEl) return;
  await initHomeGtfsMap();
  if (!homeGtfsMapMarkers || !homeGtfsMap) return;
  homeGtfsMapMarkers.clearLayers();
  const CanvasLayer = getHomeGtfsCanvasLayerClass();
  if (CanvasLayer) {
    homeGtfsMapMarkers.addLayer(new CanvasLayer(snapshots));
  }

  window.setTimeout(() => homeGtfsMap.invalidateSize(), 0);
}

function getHomeMapModelKey(snapshot) {
  return JSON.stringify([getHomeMapSnapshotKind(snapshot), cleanText(snapshot.type)]);
}

function updateHomeMapFilterOptions() {
  if (!homeMapModelFilterEl) return;
  const selected = homeMapModelFilterEl.value;
  const selectedLabel = homeMapModelFilterEl.selectedOptions[0]?.textContent || "";
  const allOption = document.createElement("option");
  allOption.value = "";
  allOption.textContent = getLabel("mapAllVehicles", "Alle bussen en trams");
  homeMapModelFilterEl.replaceChildren(allOption);
  if (homeMapFilterLabelEl) homeMapFilterLabelEl.textContent = getLabel("mapFilterModel", "Filter op voertuigmodel");
  const kinds = [
    ["bus", getLabel("mapBuses", "Bussen")],
    ["tram", getLabel("mapTrams", "Trams")]
  ];
  for (const [kind, label] of kinds) {
    const models = new Map();
    for (const snapshot of homeGtfsMapSnapshots) {
      const snapshotKind = getHomeMapSnapshotKind(snapshot);
      if (snapshotKind !== kind) continue;
      const model = cleanText(snapshot.type);
      models.set(getHomeMapModelKey(snapshot), model || getLabel("unknownVehicleModel", "Onbekend voertuigmodel"));
    }
    if (!models.size) continue;
    const group = document.createElement("optgroup");
    group.label = label;
    for (const [key, name] of [...models].sort((a, b) => a[1].localeCompare(b[1]))) {
      const option = document.createElement("option");
      option.value = key;
      option.textContent = name;
      group.append(option);
    }
    homeMapModelFilterEl.append(group);
  }
  if (selected && !Array.from(homeMapModelFilterEl.options).some((option) => option.value === selected)) {
    const option = document.createElement("option");
    option.value = selected;
    option.textContent = selectedLabel;
    homeMapModelFilterEl.append(option);
  }
  if (Array.from(homeMapModelFilterEl.options).some((option) => option.value === selected)) {
    homeMapModelFilterEl.value = selected;
  }
}

async function applyHomeMapFilter() {
  const selected = homeMapModelFilterEl?.value || "";
  const kind = homeMapViewState.kind;
  const visible = homeGtfsMapSnapshots.filter((snapshot) =>
    (!selected || getHomeMapModelKey(snapshot) === selected) &&
    (!kind || getHomeMapSnapshotKind(snapshot) === kind)
  );
  await renderHomeGtfsMap(visible);
  updateOpenHomeGtfsMapVehicleCard(visible);
  updateHomeMapKindCounts();
  followHomeMapVehicleAfterRefresh();
  if (homeNearbyState.active) renderHomeNearbyList();
  setHomeGtfsMapStatus(getLabel("homeGtfsMapLoaded", "{count} voertuigen actief op de kaart").replace("{count}", String(visible.length)), visible.length ? "" : "muted");
}

const NEARBY_RADIUS_METERS = 800;
const NEARBY_ZOOM = 16;
let homeNearbyState = { active: false, latitude: null, longitude: null, marker: null };

function formatNearbyDistance(meters) {
  if (!Number.isFinite(meters)) return "";
  if (meters < 1000) return `${Math.max(10, Math.round(meters / 10) * 10)} m`;
  return `${(meters / 1000).toLocaleString(document.documentElement.lang || "nl", { maximumFractionDigits: 1 })} km`;
}

// "In de buurt": geen lijst meer, maar inzoomen op je locatie en een klein label op de kaart.
function getHomeNearbyChip() {
  const mapEl = document.getElementById("homeGtfsMap");
  if (!mapEl) return null;
  let chip = document.getElementById("homeNearbyChip");
  if (!chip) {
    chip = document.createElement("div");
    chip.id = "homeNearbyChip";
    chip.className = "bb-nearby-chip";
    chip.setAttribute("role", "status");
    chip.hidden = true;
    chip.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m20.5 3.5-17 7 7.2 2.3 2.3 7.2Z"/></svg><span id="homeNearbyChipText"></span><button id="homeNearbyChipClose" type="button" aria-label="Sluiten">&times;</button>';
    if (window.L?.DomEvent) { window.L.DomEvent.disableClickPropagation(chip); window.L.DomEvent.disableScrollPropagation(chip); }
    mapEl.appendChild(chip);
  }
  if (chip.parentElement !== mapEl) mapEl.appendChild(chip);
  return chip;
}

function setHomeNearbyChip(text, tone = "") {
  const chip = getHomeNearbyChip();
  if (!chip) return;
  if (!text) { chip.hidden = true; return; }
  chip.querySelector("#homeNearbyChipText").textContent = text;
  chip.dataset.tone = tone;
  const close = chip.querySelector("#homeNearbyChipClose");
  if (close) close.setAttribute("aria-label", getLabel("close", "Sluiten"));
  chip.hidden = false;
}

function renderHomeNearbyList() {
  const panel = document.getElementById("homeNearbyPanel");
  if (panel) panel.hidden = true;
  if (!homeNearbyState.active) return;
  const { latitude, longitude } = homeNearbyState;
  const count = homeGtfsMapSnapshots.filter((snapshot) => calculateApproxDistanceMeters(latitude, longitude, snapshot.latitude, snapshot.longitude) <= NEARBY_RADIUS_METERS).length;
  setHomeNearbyChip(count
    ? getLabel("nearbyCount", "{count} voertuigen binnen {radius}").replace("{count}", String(count)).replace("{radius}", formatNearbyDistance(NEARBY_RADIUS_METERS))
    : getLabel("nearbyNone", "Geen voertuigen binnen {radius} van je locatie.").replace("{radius}", formatNearbyDistance(NEARBY_RADIUS_METERS)), count ? "ok" : "muted");
}

function setHomeNearbyMarker() {
  if (!homeGtfsMap || !window.L || !homeNearbyState.active) return;
  const position = [homeNearbyState.latitude, homeNearbyState.longitude];
  if (!homeNearbyState.marker) {
    homeNearbyState.marker = window.L.layerGroup([
      window.L.circle(position, { radius: NEARBY_RADIUS_METERS, color: "#3b82f6", weight: 1, fillOpacity: 0.05, interactive: false }),
      window.L.circleMarker(position, { radius: 7, color: "#ffffff", weight: 3, fillColor: "#3b82f6", fillOpacity: 1, interactive: false })
    ]).addTo(homeGtfsMap);
  }
  homeGtfsMap.setView(position, Math.max(homeGtfsMap.getZoom(), NEARBY_ZOOM), { animate: !settings.reduceMotion });
}

function stopHomeNearby() {
  homeNearbyState.active = false;
  homeNearbyState.marker?.remove();
  homeNearbyState.marker = null;
  const panel = document.getElementById("homeNearbyPanel");
  if (panel) panel.hidden = true;
  setHomeNearbyChip("");
  const btn = document.getElementById("homeNearbyBtn");
  btn?.classList.remove("is-active", "is-busy");
  btn?.setAttribute("aria-pressed", "false");
}

function startHomeNearby() {
  const btn = document.getElementById("homeNearbyBtn");
  if (homeNearbyState.active) { stopHomeNearby(); return; }
  if (!("geolocation" in navigator)) {
    setHomeNearbyChip(getLabel("nearbyUnsupported", "Je toestel kan je locatie niet doorgeven."), "error");
    return;
  }
  btn?.classList.add("is-busy");
  setHomeNearbyChip(getLabel("nearbyLocating", "Je locatie wordt bepaald…"), "busy");
  navigator.geolocation.getCurrentPosition(async (position) => {
    btn?.classList.remove("is-busy");
    homeNearbyState = { ...homeNearbyState, active: true, latitude: position.coords.latitude, longitude: position.coords.longitude };
    btn?.classList.add("is-active");
    btn?.setAttribute("aria-pressed", "true");
    if (!homeGtfsMapSnapshots.length) {
      try { await refreshHomeGtfsMap({ force: true }); } catch {}
    }
    setHomeNearbyMarker();
    renderHomeNearbyList();
  }, () => {
    btn?.classList.remove("is-busy");
    setHomeNearbyChip(getLabel("nearbyDenied", "Geen toegang tot je locatie. Sta locatie toe in je browser."), "error");
    setTimeout(() => { if (!homeNearbyState.active) setHomeNearbyChip(""); }, 6000);
  }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 });
}

if (typeof document !== "undefined") document.addEventListener("click", (event) => {
  if (event.target.closest?.("#homeNearbyBtn")) { startHomeNearby(); return; }
  if (event.target.closest?.("#homeNearbyCloseBtn, #homeNearbyChipClose")) { stopHomeNearby(); return; }
  const item = event.target.closest?.("[data-nearby-vehicle]");
  if (!item) return;
  const snapshot = homeGtfsMapSnapshots.find((entry) => entry.vehicleId === item.dataset.nearbyVehicle);
  if (!snapshot || !homeGtfsMap) return;
  homeGtfsMap.setView([snapshot.latitude, snapshot.longitude], Math.max(homeGtfsMap.getZoom(), 16), { animate: !settings.reduceMotion });
  openHomeGtfsVehicleCardFor(snapshot);
  document.getElementById("homeGtfsMap")?.scrollIntoView({ behavior: settings.reduceMotion ? "auto" : "smooth", block: "center" });
}, { capture: true });

function redrawHomeGtfsMapMarkers() {
  homeGtfsMapMarkers?.eachLayer((layer) => layer.redraw?.());
}

function getHomeGtfsMapRefreshIntervalMs() {
  const intervalMs = settings.homeMapRefreshIntervalSec * 1000 || HOME_GTFS_MAP_REFRESH_MS;
  return isIosPlatform ? Math.max(intervalMs, 60000) : intervalMs;
}

function restartHomeGtfsMapRefresh() {
  if (homeGtfsMapRefreshHandle) {
    clearInterval(homeGtfsMapRefreshHandle);
    homeGtfsMapRefreshHandle = null;
  }
  if (settings.showHomeRealtimeMap) startHomeGtfsMapRefresh();
}

function pauseHomeGtfsMapForInactivity() {
  if (homeGtfsMapPausedByInactivity) return;
  homeGtfsMapPausedByInactivity = true;
  setHomeGtfsMapStatus(getLabel(
    "homeGtfsMapIdlePaused",
    "Realtime kaart gepauzeerd na 8 minuten zonder activiteit. Raak de pagina aan om te hervatten."
  ), "muted");
}

function resumeHomeGtfsMapAfterInteraction() {
  if (!homeGtfsMapPausedByInactivity) return;
  homeGtfsMapPausedByInactivity = false;
  if (!homeGtfsMapPanelEl?.hidden) {
    void refreshHomeGtfsMap({ force: true }).catch((error) => console.warn("GTFS-overzichtskaart hervatten mislukt", error));
  }
}

async function refreshHomeGtfsMap(options = {}) {
  if (!homeGtfsMapPanelEl || !homeGtfsMapEl || !settings.showHomeRealtimeMap) return;
  homeGtfsMapStarted = true;
  const { force = false } = options;
  if (homeGtfsMapIsRefreshing) return;
  if (homeGtfsMapPausedByInactivity && !force) return;
  homeGtfsMapIsRefreshing = true;
  const requestToken = ++homeGtfsMapRequestToken;
  setHomeGtfsMapStatus(getLabel("homeGtfsMapLoading", "Kaart wordt geladen…"), "loading");
  homeGtfsMapRefreshBtn?.setAttribute("disabled", "disabled");

  try {
    const [, , , data] = await Promise.all([
      voertuigen.length === 0 ? laadVoertuigen() : Promise.resolve(),
      routes.length === 0 ? laadRoutes() : Promise.resolve(),
      stopsById.size === 0 ? laadStops() : Promise.resolve(),
      fetchRealtimeFeed({ force })
    ]);
    if (requestToken !== homeGtfsMapRequestToken) return;
    if (!voertuigen.length || !routes.length || !stopsById.size) {
      throw new Error("Voertuigen-, lijn- of haltegegevens zijn niet volledig geladen");
    }
    const derivedData = getRealtimeFeedDerivedData(data);
    const snapshots = [];
    let processedVehicles = 0;
    for (const [vehicleId, entity] of derivedData.gpsEntityByVehicleId) {
      const snapshot = getHomeGtfsMapSnapshot(vehicleId, entity, derivedData);
      if (snapshot) snapshots.push(snapshot);
      processedVehicles += 1;
      if (processedVehicles % HOME_GTFS_MAP_SNAPSHOT_BATCH_SIZE === 0) {
        await new Promise((resolve) => window.setTimeout(resolve, 0));
        if (requestToken !== homeGtfsMapRequestToken) return;
      }
    }
    snapshots.sort((left, right) => {
      if (left.known !== right.known) return left.known ? -1 : 1;
      return (left.displayVehicleId || left.vehicleId).localeCompare(right.displayVehicleId || right.vehicleId, undefined, { numeric: true });
    });

    homeGtfsMapSnapshots = snapshots;
    updateHomeMapFilterOptions();
    await applyHomeMapFilter();
    if (requestToken !== homeGtfsMapRequestToken) return;
    if (trips.length === 0 && !tripsLoadPromise && !homeGtfsMapTripsDeferred) {
      // Grote ritten-dataset pas na de eerste kaartweergave laden en dan de kaart verrijken.
      homeGtfsMapTripsDeferred = true;
      const loadTripsLater = () => {
        laadTrips()
          .then(() => {
            if (trips.length && !homeGtfsMapPanelEl?.hidden) {
              return refreshHomeGtfsMap({ force: true });
            }
          })
          .catch((error) => console.warn("Ritten laden na kaartweergave mislukt", error));
      };
      if (typeof window.requestIdleCallback === "function") window.requestIdleCallback(loadTripsLater, { timeout: 3000 });
      else window.setTimeout(loadTripsLater, 1500);
    }
  } catch (error) {
    console.warn("GTFS-overzichtskaart laden mislukt", error);
    setHomeGtfsMapStatus(getLabel("homeGtfsMapError", "Live GTFS-kaart kon niet geladen worden."), "error");
  } finally {
    homeGtfsMapIsRefreshing = false;
    homeGtfsMapRefreshBtn?.removeAttribute("disabled");
  }
}

function startHomeGtfsMapRefresh() {
  if (!homeGtfsMapEl || homeGtfsMapRefreshHandle) return;
  homeGtfsMapRefreshHandle = setInterval(() => {
    if (!homeGtfsMapStarted || document.hidden || homeGtfsMapPanelEl?.hidden) return;
    if (Date.now() - lastUserInteractionAt >= HOME_GTFS_MAP_INACTIVITY_LIMIT_MS) {
      pauseHomeGtfsMapForInactivity();
      return;
    }
    void refreshHomeGtfsMap().catch((error) => console.warn("GTFS-overzichtskaart verversen mislukt", error));
  }, getHomeGtfsMapRefreshIntervalMs());
}

async function openHomeGtfsMapVehicle(vehicleId = "") {
  const vehicle = findVehicleFromGtfsVehicleId(vehicleId);
  const resolvedId = normalize(vehicle?.Voertuignummer || vehicleId);
  if (!resolvedId) return false;
  closeHomeGtfsVehicleCard();
  document.body.classList.add("home-map-opening-vehicle");
  setVehicleInputResolvedId(voertuigInput, vehicle ? resolvedId : "");
  voertuigInput.value = getVehicleDisplayId(vehicle) || getVisibleVehicleId(vehicleId);
  try {
    await new Promise((resolve) => window.setTimeout(resolve, 120));
    await zoekAlles({
      queryOverride: resolvedId,
      closeKeyboard: true,
      historyMode: "push",
      showLoading: false
    });
    return true;
  } finally {
    window.setTimeout(() => document.body.classList.remove("home-map-opening-vehicle"), 420);
  }
}

function updateVehiclePhotoTexts() {
  if (!photoCardTitleEl || !vehiclePhotoCaptionEl) return;
  photoCardTitleEl.textContent = translateTemplate("photoCard", "Voertuigfoto");
  updatePhotoUploadCopy(currentPhotoVehicleId);
  updateVehiclePhotoActionLabels();
  renderActiveVehiclePhoto();
}

function updatePhotoUploadCopy(vehicleId = currentPhotoVehicleId) {
  const visibleVehicleId = getVehicleDisplayId(vehicleId);
  const hasSpecificVehicleId = !!visibleVehicleId;
  if (vehiclePhotoEmptyTitleEl) {
    vehiclePhotoEmptyTitleEl.textContent = getLabel("photoUploadEmptyTitle", "Foto niet beschikbaar");
  }
  if (vehiclePhotoEmptyTextEl) {
    vehiclePhotoEmptyTextEl.textContent = hasSpecificVehicleId
      ? fillTemplate(getLabel("photoUploadEmptyText", "Stuur jouw foto van voertuig {id} in via het formulier en help BUSBIB de fotobibliotheek aan te vullen."), visibleVehicleId)
      : getLabel("photoUploadEmptyTextGeneric", "Stuur jouw foto van deze bus in via het formulier en help BUSBIB de fotobibliotheek aan te vullen.");
  }
  if (vehiclePhotoUploadBtn) {
    vehiclePhotoUploadBtn.textContent = getLabel("photoUploadOpen", "Foto insturen");
  }
  if (vehiclePhotoAddBtn) vehiclePhotoAddBtn.textContent = getLabel("uploadSubmit", "Foto insturen");
  updatePhotoUploadModalCopy();
}

function ensureVehiclePhotoImageElement() {
  if (vehiclePhotoImgEl?.isConnected) return vehiclePhotoImgEl;
  if (!vehiclePhotoFrameEl) return null;
  const imageEl = document.createElement("img");
  imageEl.id = "vehiclePhotoImg";
  imageEl.className = "vehicle-photo-image";
  imageEl.alt = "";
  // This image is only created after the user opens a vehicle; load it immediately.
  imageEl.loading = "eager";
  imageEl.fetchPriority = "high";
  imageEl.decoding = "async";
  vehiclePhotoFrameEl.insertBefore(imageEl, vehiclePhotoNextBtn || vehiclePhotoEmptyStateEl || null);
  vehiclePhotoImgEl = imageEl;
  return imageEl;
}

function ensureVehiclePhotoLoaderElement() {
  if (vehiclePhotoLoaderEl?.isConnected) return vehiclePhotoLoaderEl;
  if (!vehiclePhotoFrameEl) return null;
  const loaderEl = document.createElement("div");
  loaderEl.id = "vehiclePhotoLoader";
  loaderEl.className = "vehicle-photo-loader";
  loaderEl.hidden = true;
  loaderEl.setAttribute("aria-hidden", "true");
  loaderEl.innerHTML = `
    <span class="page-loading-spinner vehicle-photo-loader-spinner" aria-hidden="true"></span>
    <span class="vehicle-photo-loader-text">${escapeHtml(getLabel("photoLoading", "Foto wordt geladen…"))}</span>
  `;
  loaderEl.setAttribute("role", "status");
  vehiclePhotoFrameEl.appendChild(loaderEl);
  vehiclePhotoLoaderEl = loaderEl;
  return loaderEl;
}

function setVehiclePhotoFrameLoading(active, label = "") {
  const loaderEl = ensureVehiclePhotoLoaderElement();
  if (!loaderEl) return;
  const textEl = loaderEl.querySelector(".vehicle-photo-loader-text");
  if (textEl) {
    textEl.textContent = label || getLabel("photoLoading", "Foto wordt geladen…");
  }
  loaderEl.hidden = !active;
  loaderEl.setAttribute("aria-hidden", String(!active));
  vehiclePhotoFrameEl?.classList.toggle("is-loading", !!active);
}

function clearVehiclePhotoImageElement(removeFromDom = false) {
  vehiclePhotoRenderToken += 1;
  if (!vehiclePhotoImgEl) return;
  vehiclePhotoImgEl.onload = null;
  vehiclePhotoImgEl.onerror = null;
  vehiclePhotoImgEl.classList.remove("is-pending", "is-visible");
  vehiclePhotoImgEl.removeAttribute("src");
  vehiclePhotoImgEl.alt = "";
  if (removeFromDom) {
    if (vehiclePhotoImgEl.isConnected) vehiclePhotoImgEl.remove();
    vehiclePhotoImgEl = null;
  }
}

function setVehiclePhotoEmptyStateVisible(visible) {
  vehiclePhotoCardEl?.classList.toggle("has-no-photo", !!visible);
  if (vehiclePhotoFrameEl) vehiclePhotoFrameEl.classList.toggle("is-empty", !!visible);
  if (visible) setVehiclePhotoFrameLoading(false);
  if (visible) clearVehiclePhotoImageElement(true);
  if (visible) {
    closeVehiclePhotoActionMenus();
    if (vehiclePhotoPrevBtn) vehiclePhotoPrevBtn.hidden = true;
    if (vehiclePhotoNextBtn) vehiclePhotoNextBtn.hidden = true;
    if (vehiclePhotoFullscreenBtn) vehiclePhotoFullscreenBtn.hidden = true;
    if (vehiclePhotoCardActionsBtn) vehiclePhotoCardActionsBtn.hidden = true;
    if (vehiclePhotoCardActionsMenuEl) vehiclePhotoCardActionsMenuEl.hidden = true;
    if (vehiclePhotoCaptionEl) vehiclePhotoCaptionEl.hidden = true;
  }
  if (vehiclePhotoInfoEl) vehiclePhotoInfoEl.hidden = visible;
  if (vehiclePhotoUploadBtn) vehiclePhotoUploadBtn.hidden = !visible;
  if (vehiclePhotoEmptyStateEl) {
    vehiclePhotoEmptyStateEl.hidden = !visible;
    vehiclePhotoEmptyStateEl.setAttribute("aria-hidden", String(!visible));
  }
}

function showVehiclePhotoUploadPrompt(vehicleId) {
  currentPhotoVehicleId = normalize(vehicleId);
  currentVehiclePhotoEntries = [];
  currentVehiclePhotoIndex = 0;
  if (!vehiclePhotoCardEl || !vehiclePhotoCaptionEl) return;
  setVehiclePhotoFrameLoading(false);
  clearVehiclePhotoImageElement(true);
  vehiclePhotoCaptionEl.textContent = "";
  vehiclePhotoCaptionEl.hidden = true;
  if (vehiclePhotoMetaEl) {
    vehiclePhotoMetaEl.hidden = true;
    vehiclePhotoMetaEl.textContent = "";
  }
  if (vehiclePhotoCounterEl) {
    vehiclePhotoCounterEl.hidden = true;
    vehiclePhotoCounterEl.textContent = "";
  }
  updatePhotoUploadCopy(currentPhotoVehicleId);
  setVehiclePhotoEmptyStateVisible(true);
  vehiclePhotoCardEl.hidden = false;
  vehiclePhotoCardEl.setAttribute("aria-hidden", "false");
}

function formatPhotoMetaDate(rawValue) {
  if (!rawValue) return "";
  return formatDateForUi(rawValue, { day: "numeric", month: "long", year: "numeric" });
}

function readExifTextValue(view, offset) {
  if (!Number.isFinite(offset) || offset < 0 || offset >= view.byteLength) return "";
  let end = offset;
  while (end < view.byteLength && view.getUint8(end) !== 0) end += 1;
  const bytes = new Uint8Array(view.buffer, view.byteOffset + offset, end - offset);
  return new TextDecoder("ascii").decode(bytes).trim();
}

function readExifRationalValue(view, offset, littleEndian) {
  if (!Number.isFinite(offset) || offset < 0 || offset + 8 > view.byteLength) return NaN;
  const numerator = view.getUint32(offset, littleEndian);
  const denominator = view.getUint32(offset + 4, littleEndian);
  if (!denominator) return NaN;
  return numerator / denominator;
}

function formatPhotoGpsCoordinate(latitude, longitude) {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return "";
  return "";
}

function buildPhotoGpsMapLink(latitude, longitude) {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return "";
  return `https://www.google.com/maps?q=${encodeURIComponent(`${latitude},${longitude}`)}`;
}

function waitMs(duration) {
  return new Promise((resolve) => setTimeout(resolve, duration));
}

function buildPhotoReverseGeocodeCacheKey(latitude, longitude, language = settings.language) {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return "";
  return `${latitude.toFixed(5)},${longitude.toFixed(5)}|${(language || DEFAULT_LANG).toLowerCase()}`;
}

function queuePhotoReverseGeocode(taskFactory) {
  const task = photoReverseGeocodeQueue
    .catch(() => null)
    .then(async () => {
      const elapsedMs = Date.now() - photoReverseGeocodeLastRequestAt;
      if (photoReverseGeocodeLastRequestAt && elapsedMs < PHOTO_REVERSE_GEOCODE_MIN_INTERVAL_MS) {
        await waitMs(PHOTO_REVERSE_GEOCODE_MIN_INTERVAL_MS - elapsedMs);
      }
      photoReverseGeocodeLastRequestAt = Date.now();
      return taskFactory();
    });

  photoReverseGeocodeQueue = task.catch(() => null);
  return task;
}

function toRadians(degrees) {
  return (Number(degrees) * Math.PI) / 180;
}

function getPhotoGpsDistanceMeters(latitudeA, longitudeA, latitudeB, longitudeB) {
  if (
    !Number.isFinite(latitudeA) ||
    !Number.isFinite(longitudeA) ||
    !Number.isFinite(latitudeB) ||
    !Number.isFinite(longitudeB)
  ) return Number.POSITIVE_INFINITY;
  const earthRadiusMeters = 6371000;
  const latitudeDelta = toRadians(latitudeB - latitudeA);
  const longitudeDelta = toRadians(longitudeB - longitudeA);
  const halfLatitudeDelta = Math.sin(latitudeDelta / 2);
  const halfLongitudeDelta = Math.sin(longitudeDelta / 2);
  const haversine =
    halfLatitudeDelta * halfLatitudeDelta +
    Math.cos(toRadians(latitudeA)) *
      Math.cos(toRadians(latitudeB)) *
      halfLongitudeDelta *
      halfLongitudeDelta;
  return 2 * earthRadiusMeters * Math.asin(Math.min(1, Math.sqrt(haversine)));
}

function getPhotoPlaceLocality(address = {}) {
  return pickFirstText(
    address.city,
    address.town,
    address.village,
    address.municipality,
    address.suburb,
    address.city_district,
    address.hamlet,
    address.county
  );
}

function buildPhotoNamedPlaceLabel(name = "", locality = "") {
  const cleanedName = cleanText(name);
  const cleanedLocality = cleanText(locality);
  if (!cleanedName) return "";
  if (
    cleanedLocality &&
    !normalizeSearchText(cleanedName).includes(normalizeSearchText(cleanedLocality))
  ) {
    return `${cleanedName}, ${cleanedLocality}`;
  }
  return cleanedName;
}

function mergePhotoPlaceLabels(primaryLabel = "", secondaryLabel = "") {
  const primary = cleanText(primaryLabel);
  const secondary = cleanText(secondaryLabel);
  if (!primary) return secondary;
  if (!secondary) return primary;

  const normalizedPrimary = normalizeSearchText(primary);
  const normalizedSecondary = normalizeSearchText(secondary);
  if (!normalizedPrimary || !normalizedSecondary) return primary || secondary;
  if (normalizedPrimary === normalizedSecondary) return primary;
  if (normalizedPrimary.includes(normalizedSecondary)) return primary;
  if (normalizedSecondary.includes(normalizedPrimary)) return secondary;
  return `${primary} • ${secondary}`;
}

function getPhotoPreferredNamedValue(payload = {}, address = {}, language = settings.language) {
  const namedetails = payload?.namedetails || {};
  const normalizedLanguage = (language || DEFAULT_LANG || "nl").toLowerCase();
  return pickFirstText(
    namedetails[`name:${normalizedLanguage}`],
    payload?.name,
    namedetails.name,
    namedetails[`official_name:${normalizedLanguage}`],
    namedetails.official_name,
    namedetails[`short_name:${normalizedLanguage}`],
    namedetails.short_name,
    namedetails[`alt_name:${normalizedLanguage}`],
    namedetails.alt_name,
    address.public_transport,
    address.station,
    address.railway,
    address.bus_station,
    address.bus_stop,
    address.tram_stop,
    address.platform,
    address.amenity,
    address.building
  );
}

function isTransitRelatedPhotoPayload(payload = {}, address = {}) {
  const transitCandidates = [
    payload?.category,
    payload?.type,
    payload?.addresstype,
    payload?.class,
    payload?.extratags?.public_transport,
    payload?.extratags?.station,
    payload?.extratags?.railway,
    address.public_transport,
    address.station,
    address.railway,
    address.bus_station,
    address.bus_stop,
    address.tram_stop,
    address.platform
  ].map((value) => cleanText(value));

  if (transitCandidates.some(Boolean)) return true;

  const keywordText = [
    payload?.display_name,
    payload?.name,
    payload?.namedetails?.name,
    payload?.namedetails?.official_name
  ].map((value) => cleanText(value).toLowerCase()).filter(Boolean).join(" ");

  return [
    "station",
    "halte",
    "busstation",
    "bus stop",
    "tram stop",
    "tramhalte",
    "metrostation",
    "railway station",
    "train station",
    "perron"
  ].some((keyword) => keywordText.includes(keyword));
}

function buildTransitPoiLabelFromReversePayload(payload = {}, language = settings.language) {
  const address = payload?.address || {};
  if (!isTransitRelatedPhotoPayload(payload, address)) return "";
  return buildPhotoNamedPlaceLabel(
    getPhotoPreferredNamedValue(payload, address, language),
    getPhotoPlaceLocality(address)
  );
}

function getPhotoTransitPoiRank(tags = {}) {
  if (!tags || typeof tags !== "object") return 99;
  if (tags.railway === "station" || tags.public_transport === "station") return 0;
  if (tags.amenity === "bus_station" || tags.railway === "halt") return 1;
  if (tags.public_transport === "stop_area") return 2;
  if (tags.highway === "bus_stop" || tags.railway === "tram_stop") return 3;
  if (tags.public_transport === "platform" || tags.railway === "platform") return 4;
  if (tags.public_transport === "stop_position") return 5;
  return 99;
}

function getPhotoTransitPoiLabel(tags = {}, language = settings.language, locality = "") {
  const normalizedLanguage = (language || DEFAULT_LANG || "nl").toLowerCase();
  const name = pickFirstText(
    tags[`name:${normalizedLanguage}`],
    tags.name,
    tags[`official_name:${normalizedLanguage}`],
    tags.official_name,
    tags[`short_name:${normalizedLanguage}`],
    tags.short_name
  );
  return buildPhotoNamedPlaceLabel(name, locality);
}

async function fetchNearbyPhotoTransitPoi(latitude, longitude, language = settings.language, locality = "") {
  const aroundClause = `around:${PHOTO_TRANSIT_POI_RADIUS_METERS},${latitude.toFixed(7)},${longitude.toFixed(7)}`;
  const query = `[out:json][timeout:6];
(
  node(${aroundClause})["railway"~"station|halt|tram_stop|platform"];
  way(${aroundClause})["railway"~"station|halt|tram_stop|platform"];
  relation(${aroundClause})["railway"~"station|halt|tram_stop|platform"];
  node(${aroundClause})["public_transport"~"station|platform|stop_position|stop_area"];
  way(${aroundClause})["public_transport"~"station|platform|stop_position|stop_area"];
  relation(${aroundClause})["public_transport"~"station|platform|stop_position|stop_area"];
  node(${aroundClause})["amenity"="bus_station"];
  way(${aroundClause})["amenity"="bus_station"];
  relation(${aroundClause})["amenity"="bus_station"];
  node(${aroundClause})["highway"="bus_stop"];
  way(${aroundClause})["highway"="bus_stop"];
  relation(${aroundClause})["highway"="bus_stop"];
);
out center tags;`;

  const response = await fetchWithTimeout(
    PHOTO_TRANSIT_POI_URL,
    {
      method: "POST",
      headers: {
        "Content-Type": "text/plain;charset=UTF-8"
      },
      body: query,
      cache: "no-store"
    },
    PHOTO_TRANSIT_POI_TIMEOUT_MS
  );
  const payload = await response.json();
  const bestCandidate = (Array.isArray(payload?.elements) ? payload.elements : [])
    .map((element) => {
      const tags = element?.tags || {};
      const label = getPhotoTransitPoiLabel(tags, language, locality);
      if (!label) return null;
      const elementLatitude = Number(element?.lat ?? element?.center?.lat);
      const elementLongitude = Number(element?.lon ?? element?.center?.lon);
      return {
        label,
        rank: getPhotoTransitPoiRank(tags),
        distanceMeters: getPhotoGpsDistanceMeters(latitude, longitude, elementLatitude, elementLongitude)
      };
    })
    .filter(Boolean)
    .sort((left, right) => {
      if (left.rank !== right.rank) return left.rank - right.rank;
      if (left.distanceMeters !== right.distanceMeters) return left.distanceMeters - right.distanceMeters;
      return left.label.localeCompare(right.label, "nl", { sensitivity: "base" });
    })[0];

  return bestCandidate?.label || "";
}

function formatPhotoReverseGeocodeLabel(payload = {}, nearbyTransitLabel = "", language = settings.language) {
  const address = payload?.address || {};
  const streetName = pickFirstText(
    address.road,
    address.pedestrian,
    address.footway,
    address.path,
    address.cycleway,
    address.residential,
    address.street,
    address.square
  );
  const houseNumber = cleanText(address.house_number);
  const streetLabel = [streetName, houseNumber].filter(Boolean).join(" ").trim();
  const locality = getPhotoPlaceLocality(address);
  const addressLabel = streetLabel && locality ? `${streetLabel}, ${locality}` : (streetLabel || locality);
  const reverseTransitLabel = buildTransitPoiLabelFromReversePayload(payload, language);
  const preferredTransitLabel = mergePhotoPlaceLabels(reverseTransitLabel, nearbyTransitLabel);

  if (preferredTransitLabel) {
    return mergePhotoPlaceLabels(preferredTransitLabel, addressLabel);
  }

  return addressLabel || cleanText(payload?.display_name || "");
}

async function getPhotoReverseGeocode(latitude, longitude) {
  const language = (settings.language || DEFAULT_LANG || "nl").toLowerCase();
  const cacheKey = buildPhotoReverseGeocodeCacheKey(latitude, longitude, language);
  const fallbackValue = {
    label: "",
    link: buildPhotoGpsMapLink(latitude, longitude)
  };
  if (!cacheKey) return fallbackValue;

  const cached = photoReverseGeocodeCache.get(cacheKey);
  if (cached && typeof cached === "object" && !(cached instanceof Promise)) return cached;
  if (cached) return cached;

  const pending = queuePhotoReverseGeocode(async () => {
    try {
      const requestUrl = new URL(PHOTO_REVERSE_GEOCODE_URL);
      requestUrl.searchParams.set("format", "jsonv2");
      requestUrl.searchParams.set("lat", latitude.toFixed(7));
      requestUrl.searchParams.set("lon", longitude.toFixed(7));
      requestUrl.searchParams.set("zoom", "18");
      requestUrl.searchParams.set("addressdetails", "1");
      requestUrl.searchParams.set("namedetails", "1");
      requestUrl.searchParams.set("extratags", "1");
      requestUrl.searchParams.set("accept-language", language);

      const response = await fetchWithTimeout(requestUrl.toString(), { cache: "force-cache" }, PHOTO_REVERSE_GEOCODE_TIMEOUT_MS);
      const payload = await response.json();
      const reverseTransitLabel = buildTransitPoiLabelFromReversePayload(payload, language);
      const nearbyTransitLabel = reverseTransitLabel
        ? ""
        : await fetchNearbyPhotoTransitPoi(
          latitude,
          longitude,
          language,
          getPhotoPlaceLocality(payload?.address || {})
        ).catch(() => "");
      const value = {
        label: formatPhotoReverseGeocodeLabel(
          payload || {},
          mergePhotoPlaceLabels(reverseTransitLabel, nearbyTransitLabel),
          language
        ),
        link: buildPhotoGpsMapLink(latitude, longitude)
      };
      photoReverseGeocodeCache.set(cacheKey, value);
      return value;
    } catch (_) {
      photoReverseGeocodeCache.set(cacheKey, fallbackValue);
      return fallbackValue;
    }
  });

  photoReverseGeocodeCache.set(cacheKey, pending);
  return pending;
}

function buildInstagramProfileLink(handle) {
  const trimmedHandle = (handle || "").toString().trim();
  if (!trimmedHandle.startsWith("@")) return "";
  const normalizedHandle = trimmedHandle.replace(/^@+/, "");
  if (!normalizedHandle) return "";
  return `https://www.instagram.com/${encodeURIComponent(normalizedHandle)}`;
}

function parseExifMetadataFromArrayBuffer(buffer) {
  try {
    const view = new DataView(buffer);
    if (view.byteLength < 4 || view.getUint16(0, false) !== 0xFFD8) {
      return { date: "", dateTimestamp: Number.NaN, latitude: NaN, longitude: NaN };
    }
    let offset = 2;

    const readIfd = (viewRef, tiffOffset, dirOffset, littleEndian) => {
      const absoluteDirOffset = tiffOffset + dirOffset;
      if (absoluteDirOffset + 2 > viewRef.byteLength) {
        return { date: "", dateTimestamp: Number.NaN, exifPointer: 0, gpsPointer: 0 };
      }
      const entryCount = viewRef.getUint16(absoluteDirOffset, littleEndian);
      let exifPointer = 0;
      let gpsPointer = 0;
      let date = "";
      let dateTimestamp = Number.NaN;

      for (let index = 0; index < entryCount; index += 1) {
        const entryOffset = absoluteDirOffset + 2 + index * 12;
        if (entryOffset + 12 > viewRef.byteLength) break;
        const tag = viewRef.getUint16(entryOffset, littleEndian);
        const type = viewRef.getUint16(entryOffset + 2, littleEndian);
        const count = viewRef.getUint32(entryOffset + 4, littleEndian);
        const valueOffset = viewRef.getUint32(entryOffset + 8, littleEndian);
        if (tag === 0x8769) exifPointer = valueOffset;
        if (tag === 0x8825) gpsPointer = valueOffset;
        if (type !== 2 || !count) continue;
        const textOffset = count <= 4 ? entryOffset + 8 : tiffOffset + valueOffset;
        if (tag === 0x0132 || tag === 0x9003 || tag === 0x9004) {
          const rawValue = readExifTextValue(viewRef, textOffset);
          const normalizedValue = rawValue.replace(/^(\d{4}):(\d{2}):(\d{2})/, "$1-$2-$3");
          const formatted = formatPhotoMetaDate(normalizedValue);
          const timestamp = getPhotoMetadataTimestamp(normalizedValue);
          if (formatted && !date) {
            date = formatted;
            dateTimestamp = timestamp;
          } else if (!Number.isFinite(dateTimestamp) && Number.isFinite(timestamp)) {
            dateTimestamp = timestamp;
          }
        }
      }

      return { date, dateTimestamp, exifPointer, gpsPointer };
    };

    const readGpsIfd = (viewRef, tiffOffset, dirOffset, littleEndian) => {
      const absoluteDirOffset = tiffOffset + dirOffset;
      if (absoluteDirOffset + 2 > viewRef.byteLength) return { latitude: NaN, longitude: NaN };
      const entryCount = viewRef.getUint16(absoluteDirOffset, littleEndian);
      let latitudeRef = "";
      let longitudeRef = "";
      let latitudeOffset = 0;
      let longitudeOffset = 0;

      for (let index = 0; index < entryCount; index += 1) {
        const entryOffset = absoluteDirOffset + 2 + index * 12;
        if (entryOffset + 12 > viewRef.byteLength) break;
        const tag = viewRef.getUint16(entryOffset, littleEndian);
        const type = viewRef.getUint16(entryOffset + 2, littleEndian);
        const count = viewRef.getUint32(entryOffset + 4, littleEndian);
        const valueOffset = viewRef.getUint32(entryOffset + 8, littleEndian);
        if (tag === 0x0001 && type === 2 && count) {
          latitudeRef = readExifTextValue(viewRef, count <= 4 ? entryOffset + 8 : tiffOffset + valueOffset).toUpperCase();
        } else if (tag === 0x0002 && count >= 3) {
          latitudeOffset = tiffOffset + valueOffset;
        } else if (tag === 0x0003 && type === 2 && count) {
          longitudeRef = readExifTextValue(viewRef, count <= 4 ? entryOffset + 8 : tiffOffset + valueOffset).toUpperCase();
        } else if (tag === 0x0004 && count >= 3) {
          longitudeOffset = tiffOffset + valueOffset;
        }
      }

      const latitudeParts = latitudeOffset
        ? [0, 1, 2].map((partIndex) => readExifRationalValue(viewRef, latitudeOffset + partIndex * 8, littleEndian))
        : [];
      const longitudeParts = longitudeOffset
        ? [0, 1, 2].map((partIndex) => readExifRationalValue(viewRef, longitudeOffset + partIndex * 8, littleEndian))
        : [];

      const toDecimal = (parts, ref) => {
        if (parts.length !== 3 || parts.some((part) => !Number.isFinite(part))) return NaN;
        const sign = ref === "S" || ref === "W" ? -1 : 1;
        return sign * (parts[0] + parts[1] / 60 + parts[2] / 3600);
      };

      return {
        latitude: toDecimal(latitudeParts, latitudeRef),
        longitude: toDecimal(longitudeParts, longitudeRef)
      };
    };

    while (offset + 4 <= view.byteLength) {
      if (view.getUint8(offset) !== 0xFF) break;
      const marker = view.getUint8(offset + 1);
      if (marker === 0xDA || marker === 0xD9) break;
      const segmentLength = view.getUint16(offset + 2, false);
      if (segmentLength < 2 || offset + 2 + segmentLength > view.byteLength) break;

      if (marker === 0xE1 && segmentLength >= 10) {
        const exifHeader = String.fromCharCode(
          view.getUint8(offset + 4),
          view.getUint8(offset + 5),
          view.getUint8(offset + 6),
          view.getUint8(offset + 7),
          view.getUint8(offset + 8),
          view.getUint8(offset + 9)
        );

        if (exifHeader === "Exif\u0000\u0000") {
          const tiffOffset = offset + 10;
          const byteOrder = view.getUint16(tiffOffset, false);
          const littleEndian = byteOrder === 0x4949;
          if (!littleEndian && byteOrder !== 0x4D4D) {
            return { date: "", dateTimestamp: Number.NaN, latitude: NaN, longitude: NaN };
          }
          const ifd0Offset = view.getUint32(tiffOffset + 4, littleEndian);
          const ifd0Result = readIfd(view, tiffOffset, ifd0Offset, littleEndian);
          let date = ifd0Result.date || "";
          let dateTimestamp = ifd0Result.dateTimestamp;
          if (ifd0Result.exifPointer) {
            const exifResult = readIfd(view, tiffOffset, ifd0Result.exifPointer, littleEndian);
            if (!date && exifResult.date) {
              date = exifResult.date;
              dateTimestamp = exifResult.dateTimestamp;
            } else if (!Number.isFinite(dateTimestamp) && Number.isFinite(exifResult.dateTimestamp)) {
              dateTimestamp = exifResult.dateTimestamp;
            }
          }
          let latitude = NaN;
          let longitude = NaN;
          if (ifd0Result.gpsPointer) {
            const gpsResult = readGpsIfd(view, tiffOffset, ifd0Result.gpsPointer, littleEndian);
            latitude = gpsResult.latitude;
            longitude = gpsResult.longitude;
          }
          return { date, dateTimestamp, latitude, longitude };
        }
      }

      offset += 2 + segmentLength;
    }
  } catch (_) {
    return { date: "", dateTimestamp: Number.NaN, latitude: NaN, longitude: NaN };
  }
  return { date: "", dateTimestamp: Number.NaN, latitude: NaN, longitude: NaN };
}

async function getPhotoExifMetadata(src) {
  const cacheKey = buildVehiclePhotoRequestUrl(src);
  if (!cacheKey) return { date: "", dateTimestamp: Number.NaN, latitude: NaN, longitude: NaN };
  const cached = photoExifMetadataCache.get(cacheKey);
  if (cached && typeof cached === "object" && !(cached instanceof Promise)) return cached;
  if (cached) return cached;

  const pending = fetch(cacheKey, {
    cache: "force-cache",
    headers: { Range: "bytes=0-262143" }
  })
    .then((response) => {
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      if (response.status === 206 || !response.body?.getReader) return response.arrayBuffer();
      // Some hosts ignore Range requests. Read only the JPEG header/EXIF prefix
      // rather than downloading the full original image for its metadata.
      return (async () => {
        const reader = response.body.getReader();
        const chunks = [];
        const maxBytes = 256 * 1024;
        let totalBytes = 0;
        try {
          while (totalBytes < maxBytes) {
            const { done, value } = await reader.read();
            if (done) break;
            const remaining = maxBytes - totalBytes;
            const chunk = value.byteLength > remaining ? value.subarray(0, remaining) : value;
            chunks.push(chunk);
            totalBytes += chunk.byteLength;
            if (chunk.byteLength < value.byteLength) break;
          }
        } finally {
          await reader.cancel().catch(() => {});
        }
        const prefix = new Uint8Array(totalBytes);
        let offset = 0;
        chunks.forEach((chunk) => {
          prefix.set(chunk, offset);
          offset += chunk.byteLength;
        });
        return prefix.buffer;
      })();
    })
    .then((buffer) => parseExifMetadataFromArrayBuffer(buffer))
    .catch(() => ({ date: "", dateTimestamp: Number.NaN, latitude: NaN, longitude: NaN }))
    .then((value) => {
      photoExifMetadataCache.set(
        cacheKey,
        value || { date: "", dateTimestamp: Number.NaN, latitude: NaN, longitude: NaN }
      );
      return value || { date: "", dateTimestamp: Number.NaN, latitude: NaN, longitude: NaN };
    });

  photoExifMetadataCache.set(cacheKey, pending);
  return pending;
}

function buildVehiclePhotoEntry(src, maker = "", sortOrder = 0) {
  const normalizedMaker = (maker || "").toString().trim();
  const displaySrc = src;
  return {
    src,
    displaySrc,
    caption: "",
    meta: normalizedMaker,
    metaFields: {
      maker: normalizedMaker,
      makerLink: normalizedMaker ? buildInstagramProfileLink(normalizedMaker) : "",
      place: "",
      placeLink: "",
      date: "",
      credit: ""
    },
    alt: "",
    dateSortTimestamp: Number.NaN,
    sortOrder
  };
}

// Only photographers with explicit download permission belong on this list.
const PHOTO_DOWNLOAD_ALLOWED_MAKERS = new Set(["@delijn_busspotter"]);

function isVehiclePhotoDownloadAllowed(entry) {
  return PHOTO_DOWNLOAD_ALLOWED_MAKERS.has(cleanText(entry?.metaFields?.maker).toLowerCase());
}

function getVehiclePhotoAliases(vehicleId) {
  const bus = findBusById(vehicleId);
  const aliases = new Set([
    normalize(vehicleId),
    normalize(bus?.Voertuignummer)
  ]);
  splitLegacyValues(getVehicleField(bus, oldVehicleNumbersFieldKey), true).forEach((alias) => aliases.add(normalize(alias)));
  return Array.from(aliases).filter(Boolean);
}

function buildAppAssetPath(relativePath) {
  const normalizedPath = (relativePath || "").toString().replace(/^\/+/, "");
  if (!normalizedPath) return "";
  try {
    return new URL(normalizedPath, document.baseURI).pathname;
  } catch (_) {
    return normalizedPath;
  }
}

function buildVehiclePhotoFolderPath(folderName, fileName) {
  const safeFolderName = encodeURIComponent((folderName || "").toString().trim());
  const safeFileName = encodeURIComponent((fileName || "").toString().trim());
  const assetPath = buildAppAssetPath(`media/photos/${safeFolderName}/${safeFileName}`);
  const assetVersion = (window.BB_ASSET_VERSION || "").toString().trim();
  return assetPath && assetVersion
    ? `${assetPath}?v=${encodeURIComponent(assetVersion)}`
    : assetPath;
}

function getIndexedPhotoEntries(vehicleId) {
  const aliases = getVehiclePhotoAliases(vehicleId);
  const seen = new Set();
  const indexedEntries = [];

  aliases.forEach((alias) => {
    if (!alias) return;
    const indexedPaths = PHOTO_LIBRARY_INDEX[alias];
    if (!Array.isArray(indexedPaths) || !indexedPaths.length) return;

    indexedPaths.forEach((entryPath) => {
      const normalizedEntryPath = (entryPath || "").toString().trim();
      if (!normalizedEntryPath) return;
      const slashIndex = normalizedEntryPath.indexOf("/");
      if (slashIndex <= 0) return;
      const folderName = normalizedEntryPath.slice(0, slashIndex);
      const fileName = normalizedEntryPath.slice(slashIndex + 1);
      if (!folderName || !fileName) return;
      const src = buildVehiclePhotoFolderPath(folderName, fileName);
      if (!src || seen.has(src)) return;
      seen.add(src);
      indexedEntries.push(buildVehiclePhotoEntry(src, folderName, indexedEntries.length));
    });
  });

  return indexedEntries;
}

function getPhotoEntrySuffixOrder(entry) {
  const rawSrc = (entry?.src || "").toString().split("?")[0] || "";
  if (!rawSrc) return Number.MAX_SAFE_INTEGER;
  const encodedFileName = rawSrc.split("/").pop() || "";
  const fileName = decodeURIComponent(encodedFileName);
  const suffixMatch = fileName.match(/\s\((\d+)\)(?=\.[^.]+$)/);
  return suffixMatch ? Number(suffixMatch[1]) : 0;
}

function getPhotoEntryFileName(entry) {
  const rawSrc = (entry?.src || "").toString();
  if (!rawSrc) return "";
  const withoutQuery = rawSrc.split("?")[0] || "";
  const encodedFileName = withoutQuery.split("/").pop() || "";
  try {
    return decodeURIComponent(encodedFileName);
  } catch (_) {
    return encodedFileName;
  }
}

function getPhotoMetadataTimestamp(rawValue) {
  const value = (rawValue || "").toString().trim().replace(/^"|"$/g, "");
  if (!value || value === "/") return Number.NaN;

  const exifMatch = value.match(
    /^(\d{4})[:/-](\d{2})[:/-](\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?$/
  );
  if (exifMatch) {
    const year = Number(exifMatch[1]);
    const month = Number(exifMatch[2]);
    const day = Number(exifMatch[3]);
    const hours = Number(exifMatch[4] || 0);
    const minutes = Number(exifMatch[5] || 0);
    const seconds = Number(exifMatch[6] || 0);
    const parsedDate = new Date(Date.UTC(year, month - 1, day, hours, minutes, seconds));
    if (
      parsedDate.getUTCFullYear() === year &&
      parsedDate.getUTCMonth() === month - 1 &&
      parsedDate.getUTCDate() === day
    ) {
      return parsedDate.getTime();
    }
  }

  const flexibleDateParts = parseFlexibleDateParts(value);
  if (flexibleDateParts) {
    return Date.UTC(
      flexibleDateParts.year,
      flexibleDateParts.month - 1,
      flexibleDateParts.day
    );
  }

  const parsedTimestamp = Date.parse(value);
  return Number.isFinite(parsedTimestamp) ? parsedTimestamp : Number.NaN;
}

function hasKnownPhotoPhotographer(entry) {
  const makerValue = cleanText(entry?.metaFields?.maker || entry?.meta || "");
  if (!makerValue) return false;
  const normalizedMakerValue = makerValue.toLowerCase();
  return ![
    "onbekend",
    "unknown",
    "niet gekend",
    "niet bekend",
    "n/a",
    "na",
    "?"
  ].includes(normalizedMakerValue);
}

function compareVehiclePhotoEntries(left, right) {
  const leftTimestamp = Number.isFinite(left?.dateSortTimestamp)
    ? left.dateSortTimestamp
    : getPhotoMetadataTimestamp(left?.metaFields?.date);
  const rightTimestamp = Number.isFinite(right?.dateSortTimestamp)
    ? right.dateSortTimestamp
    : getPhotoMetadataTimestamp(right?.metaFields?.date);
  const leftHasKnownDate = Number.isFinite(leftTimestamp);
  const rightHasKnownDate = Number.isFinite(rightTimestamp);

  if (leftHasKnownDate !== rightHasKnownDate) {
    return leftHasKnownDate ? -1 : 1;
  }

  if (leftHasKnownDate && rightHasKnownDate) {
    const dateDiff = rightTimestamp - leftTimestamp;
    if (dateDiff !== 0) return dateDiff;
  }

  const leftHasKnownPhotographer = hasKnownPhotoPhotographer(left);
  const rightHasKnownPhotographer = hasKnownPhotoPhotographer(right);
  if (leftHasKnownPhotographer !== rightHasKnownPhotographer) {
    return leftHasKnownPhotographer ? -1 : 1;
  }

  const fileNameDiff = getPhotoEntryFileName(left).localeCompare(
    getPhotoEntryFileName(right),
    "nl",
    { numeric: true, sensitivity: "base" }
  );
  if (fileNameDiff !== 0) return fileNameDiff;

  const suffixOrderDiff = getPhotoEntrySuffixOrder(left) - getPhotoEntrySuffixOrder(right);
  if (suffixOrderDiff !== 0) return suffixOrderDiff;

  const photographerDiff = cleanText(left?.metaFields?.maker || left?.meta || "").localeCompare(
    cleanText(right?.metaFields?.maker || right?.meta || ""),
    "nl",
    { sensitivity: "base" }
  );
  if (photographerDiff !== 0) return photographerDiff;

  const sortOrderDiff = Number(left?.sortOrder || 0) - Number(right?.sortOrder || 0);
  if (sortOrderDiff !== 0) return sortOrderDiff;

  return String(left?.src || "").localeCompare(String(right?.src || ""), "nl");
}

function sortVehiclePhotoEntries(entries = []) {
  return [...entries].sort(compareVehiclePhotoEntries);
}

function syncVehiclePhotoEntryMeta(entry) {
  if (!entry) return entry;
  entry.meta = [
    entry.metaFields?.maker,
    entry.metaFields?.place,
    entry.metaFields?.date,
    entry.metaFields?.credit
  ].filter((value) => cleanText(value)).join(" • ");
  return entry;
}

async function enrichResolvedPhotoEntry(entry) {
  const exifMetadata = await getPhotoExifMetadata(entry.src);
  const hasExifGps =
    Number.isFinite(exifMetadata?.latitude) &&
    Number.isFinite(exifMetadata?.longitude);
  const nextMetaFields = {
    ...(entry.metaFields || {})
  };
  if (!cleanText(nextMetaFields.date) && cleanText(exifMetadata?.date)) {
    nextMetaFields.date = exifMetadata.date;
  }
  if (hasExifGps) {
    entry.gpsCoordinates = {
      latitude: exifMetadata.latitude,
      longitude: exifMetadata.longitude
    };
    if (!cleanText(nextMetaFields.place)) {
      nextMetaFields.place = formatPhotoGpsCoordinate(exifMetadata.latitude, exifMetadata.longitude);
      entry.placeDerivedFromGps = true;
    } else {
      entry.placeDerivedFromGps = false;
    }
    if (!cleanText(nextMetaFields.placeLink)) {
      nextMetaFields.placeLink = buildPhotoGpsMapLink(exifMetadata.latitude, exifMetadata.longitude);
    }
  } else {
    entry.gpsCoordinates = null;
    entry.placeDerivedFromGps = false;
  }
  entry.metaFields = nextMetaFields;
  entry.dateSortTimestamp = Number.isFinite(exifMetadata?.dateTimestamp)
    ? exifMetadata.dateTimestamp
    : getPhotoMetadataTimestamp(nextMetaFields.date);
  return syncVehiclePhotoEntryMeta(entry);
}

async function hydrateVehiclePhotoEntryLocation(entry) {
  const requestedLanguage = (settings.language || DEFAULT_LANG || "nl").toLowerCase();
  if (
    !entry?.gpsCoordinates ||
    !entry.placeDerivedFromGps ||
    (entry.locationResolved && entry.locationResolvedLanguage === requestedLanguage)
  ) return entry;
  if (entry.locationResolvePromise) return entry.locationResolvePromise;

  const { latitude, longitude } = entry.gpsCoordinates;
  entry.locationResolvePromise = getPhotoReverseGeocode(latitude, longitude)
    .then((locationInfo) => {
      entry.locationResolved = true;
      entry.locationResolvedLanguage = requestedLanguage;
      if (cleanText(locationInfo?.label)) {
        entry.metaFields = {
          ...(entry.metaFields || {}),
          place: locationInfo.label,
          placeLink: locationInfo.link || buildPhotoGpsMapLink(latitude, longitude)
        };
        syncVehiclePhotoEntryMeta(entry);
      }
      return entry;
    })
    .catch(() => {
      entry.locationResolved = true;
      entry.locationResolvedLanguage = requestedLanguage;
      return entry;
    })
    .finally(() => {
      entry.locationResolvePromise = null;
    });

  return entry.locationResolvePromise;
}

function buildVehiclePhotoRequestUrl(src) {
  if (!src) return "";
  const separator = src.includes("?") ? "&" : "?";
  return `${src}${separator}v=${encodeURIComponent(APP_VERSION)}`;
}

async function resolveVehiclePhotoEntries(vehicleId) {
  const entries = getIndexedPhotoEntries(vehicleId);
  await Promise.all(entries.map((entry) => enrichResolvedPhotoEntry(entry)));
  return sortVehiclePhotoEntries(entries);
}

function buildVehiclePhotoCopy(entry, vehicleId) {
  const altTemplate = translateTemplate("photoAlt", "Foto van voertuig {id}");
  const visibleVehicleId = getVehicleDisplayId(vehicleId);
  const placeValue = cleanText(entry?.metaFields?.place);
  return {
    alt: entry?.alt || fillTemplate(altTemplate, visibleVehicleId),
    caption: entry?.caption || "",
    meta: entry?.meta || "",
    metaFields: entry?.metaFields || {},
    locationPending: Boolean(
      entry?.gpsCoordinates &&
      entry?.placeDerivedFromGps &&
      !entry?.locationResolved &&
      !placeValue
    )
  };
}

function getVehiclePhotoOrientationClass(entry) {
  const width = Number(entry?.width || entry?.metaFields?.width || 0);
  const height = Number(entry?.height || entry?.metaFields?.height || 0);
  if (width > 0 && height > width) return "is-portrait";
  return "is-landscape";
}

function getPhotoMetaIconMarkup(iconKey) {
  const icons = {
    maker: '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="fi" d="M12 12.2a4.1 4.1 0 1 0 0-8.2 4.1 4.1 0 0 0 0 8.2Z"></path><path d="M4.8 19.2a7.2 7.2 0 0 1 14.4 0"></path></svg>',
    place: '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="fi" d="M12 20s6-5.7 6-10a6 6 0 1 0-12 0c0 4.3 6 10 6 10Z"></path><circle class="fi" cx="12" cy="10" r="2.2"></circle></svg>',
    date: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3.8v2.4M17 3.8v2.4"></path><rect class="fi" x="4.5" y="6.2" width="15" height="13.3" rx="2"></rect><path d="M4.5 10.2h15"></path></svg>',
    credit: '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="fi" d="M12 4.5 14 8.6l4.5.7-3.2 3.1.8 4.4-4.1-2.2-4.1 2.2.8-4.4-3.2-3.1 4.5-.7Z"></path></svg>'
  };
  return icons[iconKey] || icons.maker;
}

function buildVehiclePhotoMetaMarkup(copy) {
  const metaFields = copy?.metaFields || {};
  const locationPending = !!copy?.locationPending && !cleanText(metaFields.place);
  const metaItems = [
    ["maker", getLabel("photoPhotographer", "Fotograaf"), metaFields.maker, metaFields.makerLink],
    ["date", getLabel("photoDate", "Datum"), metaFields.date, ""],
    ["place", getLabel("photoPlace", "Plaats"), metaFields.place, metaFields.placeLink],
    ["credit", getLabel("photoCredit", "Credits"), metaFields.credit, ""]
  ].filter(([, , value]) => cleanText(value));

  if (!metaItems.length && !locationPending) return "";

  return `
    <div class="vehicle-photo-meta-card">
      ${metaItems.map(([iconKey, label, value, link]) => `
        <div class="vehicle-photo-meta-item">
          <span class="vehicle-photo-meta-icon" aria-hidden="true">${getPhotoMetaIconMarkup(iconKey)}</span>
          <div class="vehicle-photo-meta-copy">
            <span class="vehicle-photo-meta-label">${escapeHtml(label)}</span>
            ${cleanText(link)
              ? `<a class="vehicle-photo-meta-value vehicle-photo-meta-link" href="${escapeHtml(link)}" target="_blank" rel="noopener noreferrer">${escapeHtml(value)}</a>`
              : `<strong class="vehicle-photo-meta-value">${escapeHtml(value)}</strong>`}
          </div>
        </div>
      `).join("")}
      ${locationPending ? `
        <div class="vehicle-photo-meta-item">
          <span class="vehicle-photo-meta-icon" aria-hidden="true">${getPhotoMetaIconMarkup("place")}</span>
          <div class="vehicle-photo-meta-copy">
            <span class="vehicle-photo-meta-label">${escapeHtml(getLabel("photoPlace", "Plaats"))}</span>
            <strong class="vehicle-photo-meta-value vehicle-photo-meta-value--loading">
              <span class="spinner vehicle-photo-meta-spinner" aria-hidden="true"></span>
              ${escapeHtml(getLabel("photoPlaceLoading", "Locatie wordt opgezocht…"))}
            </strong>
          </div>
        </div>
      ` : ""}
    </div>
  `;
}

function updateVehiclePhotoNavigation() {
  syncVehiclePhotoTools();
  const photoCount = currentVehiclePhotoEntries.length;
  const hasMultiplePhotos = photoCount > 1;
  if (vehiclePhotoPrevBtn) vehiclePhotoPrevBtn.hidden = !hasMultiplePhotos;
  if (vehiclePhotoNextBtn) vehiclePhotoNextBtn.hidden = !hasMultiplePhotos;
  if (vehiclePhotoCounterEl) {
    vehiclePhotoCounterEl.hidden = !hasMultiplePhotos;
    vehiclePhotoCounterEl.textContent = hasMultiplePhotos
      ? `${currentVehiclePhotoIndex + 1} / ${photoCount}`
      : "";
    vehiclePhotoCounterEl.setAttribute("aria-hidden", String(!hasMultiplePhotos));
  }
  if (vehiclePhotoFullscreenBtn) {
    vehiclePhotoFullscreenBtn.hidden = !photoCount;
    vehiclePhotoFullscreenBtn.disabled = !photoCount;
  }
  if (vehiclePhotoCardActionsBtn) {
    vehiclePhotoCardActionsBtn.hidden = !photoCount;
    vehiclePhotoCardActionsBtn.disabled = !photoCount;
  }
}

function renderVehiclePhotoViewer() {
  if (!vehiclePhotoViewerEl || !vehiclePhotoViewerImgEl) return;
  const activeEntry = currentVehiclePhotoEntries[currentVehiclePhotoIndex];
  if (!activeEntry) {
    hideVehiclePhotoViewer();
    return;
  }
  const copy = buildVehiclePhotoCopy(activeEntry, currentPhotoVehicleId);
  vehiclePhotoViewerImgEl.src = buildVehiclePhotoRequestUrl(activeEntry.displaySrc || activeEntry.src);
  vehiclePhotoViewerImgEl.alt = copy.alt;
  if (vehiclePhotoViewerCaptionEl) {
    vehiclePhotoViewerCaptionEl.textContent = copy.caption;
    vehiclePhotoViewerCaptionEl.hidden = !copy.caption;
  }
  const hasMultiplePhotos = currentVehiclePhotoEntries.length > 1;
  if (vehiclePhotoViewerPrevBtn) vehiclePhotoViewerPrevBtn.hidden = !hasMultiplePhotos;
  if (vehiclePhotoViewerNextBtn) vehiclePhotoViewerNextBtn.hidden = !hasMultiplePhotos;
  if (vehiclePhotoViewerCounterEl) {
    vehiclePhotoViewerCounterEl.hidden = !hasMultiplePhotos;
    vehiclePhotoViewerCounterEl.textContent = hasMultiplePhotos
      ? `${currentVehiclePhotoIndex + 1} / ${currentVehiclePhotoEntries.length}`
      : "";
  }
}

function showVehiclePhotoViewer() {
  if (!currentVehiclePhotoEntries.length || !vehiclePhotoViewerEl) return;
  renderVehiclePhotoViewer();
  openOverlayModal(vehiclePhotoViewerEl, { focusTarget: vehiclePhotoViewerCloseBtn });
}

function hideVehiclePhotoViewer() {
  closeVehiclePhotoActionMenus();
  closeOverlayModal(vehiclePhotoViewerEl);
  if (vehiclePhotoViewerImgEl) vehiclePhotoViewerImgEl.removeAttribute("src");
}

function renderVehiclePhotoMeta(copy) {
  if (!vehiclePhotoMetaEl) return;
  const metaMarkup = buildVehiclePhotoMetaMarkup(copy);
  vehiclePhotoMetaEl.innerHTML = metaMarkup;
  vehiclePhotoMetaEl.hidden = !metaMarkup;
  vehiclePhotoMetaEl.setAttribute("aria-hidden", String(!metaMarkup));
}

async function hydrateActiveVehiclePhotoLocation(entry, vehicleId, entryIndex) {
  if (!entry) return;
  await hydrateVehiclePhotoEntryLocation(entry);
  if (currentPhotoVehicleId !== vehicleId) return;
  if (currentVehiclePhotoEntries[entryIndex] !== entry) return;
  renderVehiclePhotoMeta(buildVehiclePhotoCopy(entry, vehicleId));
}

function renderActiveVehiclePhoto() {
  if (!vehiclePhotoCaptionEl) return;
  closeVehiclePhotoActionMenus();
  if (!currentPhotoVehicleId || !currentVehiclePhotoEntries.length) {
    setVehiclePhotoFrameLoading(false);
    clearVehiclePhotoImageElement(true);
    vehiclePhotoCaptionEl.textContent = "";
    if (vehiclePhotoMetaEl) {
      vehiclePhotoMetaEl.hidden = true;
      vehiclePhotoMetaEl.textContent = "";
    }
    updateVehiclePhotoNavigation();
    renderVehiclePhotoThumbs();
    vehiclePhotoFrameEl?.style.removeProperty("--bb-photo-bg");
    return;
  }

  setVehiclePhotoEmptyStateVisible(false);
  const photoImgEl = ensureVehiclePhotoImageElement();
  if (!photoImgEl) return;
  const safeIndex = Math.min(Math.max(currentVehiclePhotoIndex, 0), currentVehiclePhotoEntries.length - 1);
  currentVehiclePhotoIndex = safeIndex;
  const activeEntry = currentVehiclePhotoEntries[safeIndex];
  const copy = buildVehiclePhotoCopy(activeEntry, currentPhotoVehicleId);
  const nextPhotoUrl = buildVehiclePhotoRequestUrl(activeEntry.displaySrc || activeEntry.src);
  const renderToken = ++vehiclePhotoRenderToken;
  setVehiclePhotoFrameLoading(true, getLabel("photoLoading", "Foto wordt geladen…"));
  vehiclePhotoFrameEl?.classList.remove("is-portrait", "is-landscape");
  vehiclePhotoFrameEl?.classList.add(getVehiclePhotoOrientationClass(activeEntry));
  photoImgEl.classList.remove("is-visible");
  photoImgEl.classList.add("is-pending");
  photoImgEl.alt = copy.alt;
  vehiclePhotoCaptionEl.textContent = copy.caption;
  vehiclePhotoCaptionEl.hidden = !copy.caption;
  renderVehiclePhotoMeta(copy);
  updateVehiclePhotoNavigation();
  renderVehiclePhotoThumbs();
  vehiclePhotoFrameEl?.style.setProperty("--bb-photo-bg", `url("${nextPhotoUrl.replace(/"/g, "%22")}")`);
  if (vehiclePhotoViewerEl && !vehiclePhotoViewerEl.hidden) renderVehiclePhotoViewer();
  void enrichResolvedPhotoEntry(activeEntry).then(() => {
    if (renderToken !== vehiclePhotoRenderToken || currentVehiclePhotoEntries[safeIndex] !== activeEntry) return;
    renderVehiclePhotoMeta(buildVehiclePhotoCopy(activeEntry, currentPhotoVehicleId));
  }).catch(() => {});
  void hydrateActiveVehiclePhotoLocation(activeEntry, currentPhotoVehicleId, safeIndex);

  if (photoImgEl.getAttribute("src") === nextPhotoUrl && photoImgEl.complete && photoImgEl.naturalWidth > 0) {
    photoImgEl.classList.remove("is-pending");
    photoImgEl.classList.add("is-visible");
    setVehiclePhotoFrameLoading(false);
    return;
  }

  const preloadImage = new Image();
  preloadImage.decoding = "async";
  preloadImage.onload = async () => {
    try {
      if (typeof preloadImage.decode === "function") {
        await preloadImage.decode();
      }
    } catch {}
    if (renderToken !== vehiclePhotoRenderToken) return;
    photoImgEl.src = nextPhotoUrl;
    photoImgEl.alt = copy.alt;
    photoImgEl.classList.remove("is-pending");
    photoImgEl.classList.add("is-visible");
    setVehiclePhotoFrameLoading(false);
  };
  preloadImage.onerror = () => {
    if (renderToken !== vehiclePhotoRenderToken) return;
    photoImgEl.classList.remove("is-pending");
    setVehiclePhotoFrameLoading(false);
  };
  preloadImage.src = nextPhotoUrl;
}

// Fotoweergave: wazige achtergrond, miniaturen, vegen en pijltjestoetsen
function goToVehiclePhoto(index) {
  const count = currentVehiclePhotoEntries.length;
  if (count < 2) return;
  currentVehiclePhotoIndex = ((index % count) + count) % count;
  renderActiveVehiclePhoto();
}

function renderVehiclePhotoThumbs() {
  const thumbsEl = document.getElementById("vehiclePhotoThumbs");
  if (!thumbsEl) return;
  const entries = currentVehiclePhotoEntries;
  if (entries.length < 2) {
    thumbsEl.hidden = true;
    thumbsEl.textContent = "";
    return;
  }
  const signature = entries.map((entry) => entry.src).join("|");
  if (thumbsEl.dataset.signature !== signature) {
    thumbsEl.dataset.signature = signature;
    thumbsEl.innerHTML = entries.map((entry, index) => {
      const url = buildVehiclePhotoRequestUrl(entry.displaySrc || entry.src);
      const label = fillTemplate(getLabel("photoThumbLabel", "Foto {id}"), String(index + 1));
      return `<button type="button" class="bb-photo-thumb" role="tab" data-photo-index="${index}" aria-label="${escapeHtml(label)}"><img src="${escapeHtml(url)}" alt="" loading="lazy" decoding="async"></button>`;
    }).join("");
  }
  thumbsEl.hidden = false;
  thumbsEl.querySelectorAll("[data-photo-index]").forEach((button) => {
    const active = Number(button.getAttribute("data-photo-index")) === currentVehiclePhotoIndex;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-selected", String(active));
    if (active && typeof button.scrollIntoView === "function" && thumbsEl.scrollWidth > thumbsEl.clientWidth) {
      thumbsEl.scrollTo({ left: button.offsetLeft - (thumbsEl.clientWidth - button.offsetWidth) / 2, behavior: "smooth" });
    }
  });
}

document.addEventListener("click", (event) => {
  const thumb = event.target.closest?.("#vehiclePhotoThumbs [data-photo-index]");
  if (thumb) goToVehiclePhoto(Number(thumb.getAttribute("data-photo-index")) || 0);
});

(function bindVehiclePhotoSwipe() {
  const targets = [vehiclePhotoFrameEl, document.getElementById("vehiclePhotoViewer")].filter(Boolean);
  targets.forEach((target) => {
    let startX = 0;
    let startY = 0;
    let tracking = false;
    target.addEventListener("touchstart", (event) => {
      if (event.touches.length !== 1) return;
      tracking = true;
      startX = event.touches[0].clientX;
      startY = event.touches[0].clientY;
    }, { passive: true });
    target.addEventListener("touchend", (event) => {
      if (!tracking) return;
      tracking = false;
      const touch = event.changedTouches[0];
      const deltaX = touch.clientX - startX;
      const deltaY = touch.clientY - startY;
      if (Math.abs(deltaX) < 45 || Math.abs(deltaX) < Math.abs(deltaY) * 1.4) return;
      goToVehiclePhoto(currentVehiclePhotoIndex + (deltaX < 0 ? 1 : -1));
    }, { passive: true });
  });
})();

document.addEventListener("keydown", (event) => {
  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
  const viewerEl = document.getElementById("vehiclePhotoViewer");
  const viewerOpen = viewerEl && !viewerEl.hidden;
  const frameFocused = vehiclePhotoCardEl && vehiclePhotoCardEl.contains(document.activeElement);
  if (!viewerOpen && !frameFocused) return;
  if (document.activeElement?.matches?.("input, select, textarea")) return;
  event.preventDefault();
  goToVehiclePhoto(currentVehiclePhotoIndex + (event.key === "ArrowRight" ? 1 : -1));
});

function setPageLoading(active) {
  if (!pageLoadingOverlayEl || !pageLoadingTextEl) return;
  const nextState = !!active;
  if (pageLoadingActive === nextState && pageLoadingOverlayEl.hidden === !nextState) {
    if (pageLoadingTextEl.textContent !== t("loading")) {
      pageLoadingTextEl.textContent = t("loading");
    }
    return;
  }
  pageLoadingActive = nextState;
  pageLoadingTextEl.textContent = t("loading");
  pageLoadingOverlayEl.hidden = !nextState;
  pageLoadingOverlayEl.setAttribute("aria-hidden", String(!nextState));
  document.body.classList.toggle("page-loading", nextState);
}

// Online/offline: een smalle balk bovenaan in plaats van een scherm dat alles blokkeert.
var wasOfflineShown = false;
function setOfflineOverlayVisible(visible) {
  document.documentElement.classList.toggle("is-offline", Boolean(visible));
  if (visible) {
    wasOfflineShown = true;
    showStatusBanner({ id: "network", tone: "warn", text: getLabel("offlineBanner", "Je bent offline. Je ziet de laatst geladen gegevens."), persistent: true });
  } else if (wasOfflineShown) {
    wasOfflineShown = false;
    showStatusBanner({ id: "network", tone: "ok", text: getLabel("onlineBanner", "Je bent weer online."), timeout: 3500 });
  }
}

function showStatusBanner({ id, tone = "info", text, actionLabel = "", onAction = null, persistent = false, timeout = 0 }) {
  let stack = document.getElementById("bbStatusStack");
  if (!stack) {
    stack = document.createElement("div");
    stack.id = "bbStatusStack";
    stack.className = "bb-status-stack";
    stack.setAttribute("role", "status");
    stack.setAttribute("aria-live", "polite");
    document.body.append(stack);
  }
  let banner = stack.querySelector(`[data-banner="${id}"]`);
  if (!banner) {
    banner = document.createElement("div");
    banner.dataset.banner = id;
    stack.append(banner);
  }
  banner.className = `bb-status bb-status--${tone}`;
  banner.innerHTML = "";
  const label = document.createElement("span");
  label.className = "bb-status__text";
  label.textContent = text;
  banner.append(label);
  if (actionLabel && typeof onAction === "function") {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "bb-status__action";
    button.textContent = actionLabel;
    button.addEventListener("click", () => onAction());
    banner.append(button);
  }
  if (!persistent || actionLabel) {
    const close = document.createElement("button");
    close.type = "button";
    close.className = "bb-status__close";
    close.setAttribute("aria-label", getLabel("close", "Sluiten"));
    close.textContent = "×";
    close.addEventListener("click", () => banner.remove());
    banner.append(close);
  }
  clearTimeout(banner._timer);
  if (timeout) banner._timer = setTimeout(() => banner.remove(), timeout);
  return banner;
}

async function hasVerifiedInternetConnection() {
  const controller = new AbortController();
  const timeoutHandle = setTimeout(() => controller.abort("timeout"), NETWORK_CHECK_TIMEOUT_MS);

  try {
    const response = await fetch(`${NETWORK_CHECK_URL}&ts=${Date.now()}`, {
      method: "GET",
      cache: "no-store",
      headers: {
        "Cache-Control": "no-store, no-cache, max-age=0",
        Pragma: "no-cache"
      },
      signal: controller.signal
    });
    return response.ok;
  } catch (_) {
    return false;
  } finally {
    clearTimeout(timeoutHandle);
  }
}

async function verifyInternetConnection(force = false) {
  const now = Date.now();
  if (!force && now - lastVerifiedInternetAt < NETWORK_CHECK_CACHE_MS) {
    setOfflineOverlayVisible(!lastVerifiedInternetState);
    return lastVerifiedInternetState;
  }
  if (internetVerificationPromise) {
    return internetVerificationPromise;
  }
  internetVerificationPromise = hasVerifiedInternetConnection()
    .then((online) => {
      lastVerifiedInternetAt = Date.now();
      lastVerifiedInternetState = online;
      setOfflineOverlayVisible(!online);
      return online;
    })
    .finally(() => {
      internetVerificationPromise = null;
    });
  return internetVerificationPromise;
}

function hideVehiclePhotoCard() {
  closeVehiclePhotoActionMenus();
  vehiclePhotoLookupToken += 1;
  currentPhotoVehicleId = "";
  currentVehiclePhotoEntries = [];
  currentVehiclePhotoIndex = 0;
  if (!vehiclePhotoCardEl || !vehiclePhotoCaptionEl) return;
  setVehiclePhotoFrameLoading(false);
  vehiclePhotoCardEl.hidden = true;
  vehiclePhotoCardEl.setAttribute("aria-hidden", "true");
  clearVehiclePhotoImageElement(true);
  vehiclePhotoCaptionEl.textContent = "";
  vehiclePhotoCaptionEl.hidden = true;
  if (vehiclePhotoMetaEl) {
    vehiclePhotoMetaEl.hidden = true;
    vehiclePhotoMetaEl.textContent = "";
  }
  if (vehiclePhotoCounterEl) {
    vehiclePhotoCounterEl.hidden = true;
    vehiclePhotoCounterEl.textContent = "";
  }
  setVehiclePhotoEmptyStateVisible(false);
}

async function updateVehiclePhotoCard(vehicleId) {
  if (!vehiclePhotoCardEl || !vehiclePhotoCaptionEl) return;
  const normalizedVehicleId = normalize(vehicleId);
  if (!normalizedVehicleId) {
    hideVehiclePhotoCard();
    return;
  }

  const lookupToken = ++vehiclePhotoLookupToken;
  currentPhotoVehicleId = "";
  currentVehiclePhotoEntries = [];
  currentVehiclePhotoIndex = 0;
  vehiclePhotoCardEl.hidden = false;
  vehiclePhotoCardEl.setAttribute("aria-hidden", "false");
  setVehiclePhotoEmptyStateVisible(false);
  setVehiclePhotoFrameLoading(true, getLabel("photoLoading", "Foto wordt geladen…"));
  clearVehiclePhotoImageElement(true);
  vehiclePhotoCaptionEl.textContent = "";
  vehiclePhotoCaptionEl.hidden = true;

  if (vehiclePhotoMetaEl) {
    vehiclePhotoMetaEl.hidden = true;
    vehiclePhotoMetaEl.textContent = "";
  }
  if (vehiclePhotoCounterEl) {
    vehiclePhotoCounterEl.hidden = true;
    vehiclePhotoCounterEl.textContent = "";
  }

  const photoEntries = vehiclePhotoEntriesCache.get(normalizedVehicleId) || await resolveVehiclePhotoEntries(normalizedVehicleId);
  if (lookupToken !== vehiclePhotoLookupToken) return;
  if (!photoEntries.length) {
    showVehiclePhotoUploadPrompt(normalizedVehicleId);
    return;
  }

  vehiclePhotoEntriesCache.set(normalizedVehicleId, photoEntries);
  photoWidgetVehicleCache = null;
  if (isMenuLikeView(currentPageView)) renderPhotoWidgetChoices();
  currentPhotoVehicleId = normalizedVehicleId;
  currentVehiclePhotoEntries = photoEntries;
  currentVehiclePhotoIndex = 0;
  renderActiveVehiclePhoto();
}

function scheduleVehiclePhotoCardUpdate(vehicleId) {
  const normalizedVehicleId = normalize(vehicleId);
  if (!normalizedVehicleId) {
    hideVehiclePhotoCard();
    return;
  }

  scheduledPhotoLoadVehicleId = normalizedVehicleId;
  // Clear the prior vehicle's image immediately; the lookup itself runs next task.
  currentPhotoVehicleId = "";
  currentVehiclePhotoEntries = [];
  currentVehiclePhotoIndex = 0;
  clearVehiclePhotoImageElement(true);
  if (vehiclePhotoCaptionEl) {
    vehiclePhotoCaptionEl.textContent = "";
    vehiclePhotoCaptionEl.hidden = true;
  }
  setVehiclePhotoEmptyStateVisible(false);
  setVehiclePhotoFrameLoading(true, getLabel("photoLoading", "Foto wordt geladen…"));
  if (scheduledPhotoLoadHandle) return;

  const run = () => {
    scheduledPhotoLoadHandle = null;
    const nextVehicleId = scheduledPhotoLoadVehicleId;
    scheduledPhotoLoadVehicleId = "";
    if (!nextVehicleId || nextVehicleId !== currentVehicleId) return;
    void updateVehiclePhotoCard(nextVehicleId);
  };

  // Start the new lookup on the next task so the vehicle details can paint first.
  // A long idle callback left the previous vehicle's photo visible after searches.
  scheduledPhotoLoadHandle = window.setTimeout(run, 0);
}

function parseFlexibleDateParts(rawValue) {
  const value = (rawValue || "").toString().trim().replace(/^"|"$/g, "");
  if (!value || value === "/") return null;

  const toValidParts = (year, month, day) => {
    if (month < 1 || month > 12 || day < 1 || day > 31) return null;
    const check = new Date(Date.UTC(year, month - 1, day));
    if (
      check.getUTCFullYear() !== year ||
      check.getUTCMonth() !== month - 1 ||
      check.getUTCDate() !== day
    ) return null;
    return { year, month, day };
  };

  let match = value.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (match) return toValidParts(Number(match[1]), Number(match[2]), Number(match[3]));

  match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (match) return toValidParts(Number(match[1]), Number(match[2]), Number(match[3]));

  match = value.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/);
  if (match) return toValidParts(Number(match[3]), Number(match[2]), Number(match[1]));

  return null;
}

function formatDateForUi(rawValue, options, language = settings.language) {
  const parts = parseFlexibleDateParts(rawValue);
  if (parts) {
    const utcDate = new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
    if (!Number.isNaN(utcDate.getTime())) {
      return new Intl.DateTimeFormat(localeForLanguage(language), { ...options, timeZone: "UTC" }).format(utcDate);
    }
  }

  const parsed = new Date(rawValue);
  if (!Number.isNaN(parsed.getTime())) {
    return new Intl.DateTimeFormat(localeForLanguage(language), options).format(parsed);
  }

  return rawValue;
}

function parseDateValueToUtc(rawValue) {
  const parts = parseFlexibleDateParts(rawValue);
  if (parts) {
    const utcDate = new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
    return Number.isNaN(utcDate.getTime()) ? null : utcDate;
  }

  const parsed = new Date(rawValue);
  if (Number.isNaN(parsed.getTime())) return null;
  return new Date(Date.UTC(parsed.getFullYear(), parsed.getMonth(), parsed.getDate()));
}

function getCalendarDiffParts(fromDate, toDate) {
  const startDate = fromDate instanceof Date ? fromDate : parseDateValueToUtc(fromDate);
  const endDate = toDate instanceof Date ? toDate : parseDateValueToUtc(toDate);
  if (!startDate || !endDate) return null;

  const start = new Date(startDate.getTime());
  const end = new Date(endDate.getTime());
  if (end.getTime() < start.getTime()) return null;

  let years = end.getUTCFullYear() - start.getUTCFullYear();
  let months = end.getUTCMonth() - start.getUTCMonth();
  let days = end.getUTCDate() - start.getUTCDate();

  if (days < 0) {
    const borrowedMonthDate = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), 0));
    days += borrowedMonthDate.getUTCDate();
    months -= 1;
  }

  if (months < 0) {
    months += 12;
    years -= 1;
  }

  return { years, months, days };
}

function formatComparisonDuration(fromDate, toDate) {
  const parts = getCalendarDiffParts(fromDate, toDate);
  if (!parts) return "";

  const labels = [];
  const units = [
    ["years", "compareDurationYearOne", "compareDurationYearOther", "jaar", "jaar"],
    ["months", "compareDurationMonthOne", "compareDurationMonthOther", "maand", "maanden"],
    ["days", "compareDurationDayOne", "compareDurationDayOther", "dag", "dagen"]
  ];

  for (const [partKey, singularKey, pluralKey, singularFallback, pluralFallback] of units) {
    const amount = parts[partKey];
    if (!amount) continue;
    const label = amount === 1
      ? getLabel(singularKey, singularFallback)
      : getLabel(pluralKey, pluralFallback);
    labels.push(`${amount} ${label}`);
    if (labels.length === 2) break;
  }

  if (!labels.length) {
    labels.push(`0 ${getLabel("compareDurationDayOther", "dagen")}`);
  }

  return labels.join(" ");
}

function buildComparisonDateDetails(baseBus, compareBus, baseDisplayId, compareDisplayId) {
  const detailMap = new Map();
  const now = new Date();

  const baseInServiceDate = parseDateValueToUtc(getVehicleField(baseBus, "In dienst"));
  const compareInServiceDate = parseDateValueToUtc(getVehicleField(compareBus, "In dienst"));
  if (baseInServiceDate && compareInServiceDate) {
    const baseAge = formatComparisonDuration(baseInServiceDate, now);
    const compareAge = formatComparisonDuration(compareInServiceDate, now);
    const difference = formatComparisonDuration(
      baseInServiceDate <= compareInServiceDate ? baseInServiceDate : compareInServiceDate,
      baseInServiceDate <= compareInServiceDate ? compareInServiceDate : baseInServiceDate
    );

    let leftMeta = fillNamedTemplate(getLabel("compareAgeNow", "{age} oud"), { age: baseAge });
    let rightMeta = fillNamedTemplate(getLabel("compareAgeNow", "{age} oud"), { age: compareAge });

    if (difference) {
      if (baseInServiceDate.getTime() < compareInServiceDate.getTime()) {
        leftMeta += ` • ${fillNamedTemplate(getLabel("compareOlderBy", "{diff} ouder"), { diff: difference })}`;
        rightMeta += ` • ${fillNamedTemplate(getLabel("compareYoungerBy", "{diff} jonger"), { diff: difference })}`;
      } else if (baseInServiceDate.getTime() > compareInServiceDate.getTime()) {
        leftMeta += ` • ${fillNamedTemplate(getLabel("compareYoungerBy", "{diff} jonger"), { diff: difference })}`;
        rightMeta += ` • ${fillNamedTemplate(getLabel("compareOlderBy", "{diff} ouder"), { diff: difference })}`;
      } else {
        const sameDateLabel = getLabel("compareSameCommissionDate", "zelfde instroomdatum");
        leftMeta += ` • ${sameDateLabel}`;
        rightMeta += ` • ${sameDateLabel}`;
      }
    }

    detailMap.set("in dienst", {
      left: leftMeta,
      right: rightMeta
    });
  }

  const parseOutOfServiceDate = (bus) =>
    getVehicleKind(bus) === "tram" ? null : parseDateValueToUtc(getVehicleField(bus, "Uit dienst"));
  const baseOutOfServiceDate = parseOutOfServiceDate(baseBus);
  const compareOutOfServiceDate = parseOutOfServiceDate(compareBus);
  if (baseOutOfServiceDate && compareOutOfServiceDate) {
    const baseRetiredAge = baseInServiceDate ? formatComparisonDuration(baseInServiceDate, baseOutOfServiceDate) : "";
    const compareRetiredAge = compareInServiceDate ? formatComparisonDuration(compareInServiceDate, compareOutOfServiceDate) : "";
    const difference = formatComparisonDuration(
      baseOutOfServiceDate <= compareOutOfServiceDate ? baseOutOfServiceDate : compareOutOfServiceDate,
      baseOutOfServiceDate <= compareOutOfServiceDate ? compareOutOfServiceDate : baseOutOfServiceDate
    );

    let leftMeta = baseRetiredAge
      ? fillNamedTemplate(getLabel("compareAgeAtRetirement", "{age} bij uit dienst"), { age: baseRetiredAge })
      : "";
    let rightMeta = compareRetiredAge
      ? fillNamedTemplate(getLabel("compareAgeAtRetirement", "{age} bij uit dienst"), { age: compareRetiredAge })
      : "";

    if (difference) {
      if (baseOutOfServiceDate.getTime() < compareOutOfServiceDate.getTime()) {
        leftMeta = [leftMeta, fillNamedTemplate(getLabel("compareRetiredEarlierBy", "{diff} eerder uit dienst"), { diff: difference })].filter(Boolean).join(" • ");
        rightMeta = [rightMeta, fillNamedTemplate(getLabel("compareRetiredLaterBy", "{diff} later uit dienst"), { diff: difference })].filter(Boolean).join(" • ");
      } else if (baseOutOfServiceDate.getTime() > compareOutOfServiceDate.getTime()) {
        leftMeta = [leftMeta, fillNamedTemplate(getLabel("compareRetiredLaterBy", "{diff} later uit dienst"), { diff: difference })].filter(Boolean).join(" • ");
        rightMeta = [rightMeta, fillNamedTemplate(getLabel("compareRetiredEarlierBy", "{diff} eerder uit dienst"), { diff: difference })].filter(Boolean).join(" • ");
      } else {
        const sameRetirementDateLabel = getLabel("compareSameRetirementDate", "zelfde uitdienstdatum");
        leftMeta = [leftMeta, sameRetirementDateLabel].filter(Boolean).join(" • ");
        rightMeta = [rightMeta, sameRetirementDateLabel].filter(Boolean).join(" • ");
      }
    }

    detailMap.set("uit dienst", {
      left: leftMeta,
      right: rightMeta
    });
  }

  return detailMap;
}

function formatDelayMessage(delayMinutes) {
  const lex =
    delayLexicon[settings.language] ||
    delayLexicon[FALLBACK_LANG] ||
    delayLexicon[DEFAULT_LANG] ||
    { minute: "min", early: "early", late: "delay", onTime: "On time" };
  if (delayMinutes < 0) return `${Math.abs(delayMinutes)} ${lex.minute} ${lex.early}`;
  if (delayMinutes > 0) return `${delayMinutes} ${lex.minute} ${lex.late}`;
  return lex.onTime;
}

function resetWeatherBlock() {
  lastWeatherCacheKey = "";
  lastWeatherData = null;
  lastWeatherCoordinates = null;
  lastWeatherFetchedAt = 0;
  lastWeatherRenderKey = "";
  if (!weatherBlockEl) return;
  weatherBlockEl.hidden = true;
  weatherBlockEl.setAttribute("aria-hidden", "true");
  weatherBlockEl.innerHTML = "";
}

function setRealtimeMapVisibility(visible) {
  if (!visible) closeMapFullscreen(mapEl);
  if (mapEl) {
    mapEl.classList.toggle("hidden", !visible);
  }
  if (visible) {
    refreshRealtimeMapSize();
  }
  if (!visible) {
    resetWeatherBlock();
  }
}

function refreshRealtimeMapSize() {
  if (!map) return;
  const rerender = () => {
    if (map) map.invalidateSize(false);
  };
  rerender();
  if (typeof window !== "undefined" && typeof window.requestAnimationFrame === "function") {
    window.requestAnimationFrame(() => {
      rerender();
      window.requestAnimationFrame(rerender);
    });
  }
  window.setTimeout(rerender, 120);
  window.setTimeout(rerender, 260);
}

function setRealtimeMarkup(markup, renderKey = "") {
  if (!realtimeEl) return;
  if (renderKey && lastRealtimeRenderKey === renderKey) {
    return;
  }
  realtimeEl.innerHTML = markup;
  lastRealtimeRenderKey = renderKey || "";
}

function getWeatherCurrentSnapshot(weatherData) {
  if (!weatherData || typeof weatherData !== "object") return null;

  const current = weatherData.current && typeof weatherData.current === "object"
    ? weatherData.current
    : null;
  if (current) return current;

  const fallbackCurrent = weatherData.current_weather && typeof weatherData.current_weather === "object"
    ? weatherData.current_weather
    : null;
  if (!fallbackCurrent) return null;

  return {
    temperature_2m: typeof fallbackCurrent.temperature === "number" ? fallbackCurrent.temperature : null,
    apparent_temperature: typeof fallbackCurrent.apparent_temperature === "number" ? fallbackCurrent.apparent_temperature : null,
    is_day: fallbackCurrent.is_day,
    precipitation: typeof fallbackCurrent.precipitation === "number" ? fallbackCurrent.precipitation : null,
    weather_code: fallbackCurrent.weather_code ?? fallbackCurrent.weathercode ?? null,
    wind_speed_10m: typeof fallbackCurrent.wind_speed === "number"
      ? fallbackCurrent.wind_speed
      : (typeof fallbackCurrent.windspeed === "number" ? fallbackCurrent.windspeed : null)
  };
}

function getWeatherPresentation(weatherCode, isDay = 1) {
  const code = Number(weatherCode);
  const daytime = Number(isDay) === 1;
  const weatherMap = {
    0: { iconKey: daytime ? "sun" : "moon", label: getLabel("weatherClear", "Helder") },
    1: { iconKey: daytime ? "partly" : "cloud", label: getLabel("weatherMainlyClear", "Licht bewolkt") },
    2: { iconKey: "partly", label: getLabel("weatherPartlyCloudy", "Half bewolkt") },
    3: { iconKey: "cloud", label: getLabel("weatherCloudy", "Bewolkt") },
    45: { iconKey: "fog", label: getLabel("weatherFog", "Mist") },
    48: { iconKey: "fog", label: getLabel("weatherFog", "Mist") },
    51: { iconKey: "drizzle", label: getLabel("weatherDrizzle", "Motregen") },
    53: { iconKey: "drizzle", label: getLabel("weatherDrizzle", "Motregen") },
    55: { iconKey: "rain", label: getLabel("weatherDrizzleHeavy", "Stevige motregen") },
    56: { iconKey: "snow", label: getLabel("weatherFreezingDrizzle", "Aanhoudende ijzel") },
    57: { iconKey: "snow", label: getLabel("weatherFreezingDrizzle", "Aanhoudende ijzel") },
    61: { iconKey: "rain", label: getLabel("weatherRainCondition", "Regen") },
    63: { iconKey: "rain", label: getLabel("weatherRainCondition", "Regen") },
    65: { iconKey: "rain", label: getLabel("weatherHeavyRain", "Stevige regen") },
    66: { iconKey: "snow", label: getLabel("weatherFreezingRain", "IJzel") },
    67: { iconKey: "snow", label: getLabel("weatherFreezingRain", "IJzel") },
    71: { iconKey: "snow", label: getLabel("weatherSnow", "Sneeuw") },
    73: { iconKey: "snow", label: getLabel("weatherSnow", "Sneeuw") },
    75: { iconKey: "snow", label: getLabel("weatherHeavySnow", "Stevige sneeuw") },
    77: { iconKey: "snow", label: getLabel("weatherSnowGrains", "Sneeuwkorrels") },
    80: { iconKey: "drizzle", label: getLabel("weatherShowers", "Buien") },
    81: { iconKey: "rain", label: getLabel("weatherShowers", "Buien") },
    82: { iconKey: "rain", label: getLabel("weatherHeavyShowers", "Zware buien") },
    85: { iconKey: "snow", label: getLabel("weatherSnowShowers", "Sneeuwbuien") },
    86: { iconKey: "snow", label: getLabel("weatherSnowShowers", "Sneeuwbuien") },
    95: { iconKey: "storm", label: getLabel("weatherThunder", "Onweer") },
    96: { iconKey: "storm", label: getLabel("weatherThunderHail", "Onweer met hagel") },
    99: { iconKey: "storm", label: getLabel("weatherThunderHail", "Onweer met hagel") }
  };
  return weatherMap[code] || { iconKey: "partly", label: getLabel("weatherUnknown", "Weer") };
}

function getWeatherIconMarkup(iconKey, extraClass = "") {
  const className = ["weather-svg", `weather-svg--${iconKey}`, extraClass].filter(Boolean).join(" ");
  const icons = {
    sun: `<svg class="${className}" viewBox="0 0 24 24" aria-hidden="true"><circle class="fi" cx="12" cy="12" r="4.5"></circle><path d="M12 2.5v2.2M12 19.3v2.2M21.5 12h-2.2M4.7 12H2.5M18.7 5.3l-1.6 1.6M6.9 17.1l-1.6 1.6M18.7 18.7l-1.6-1.6M6.9 6.9 5.3 5.3"></path></svg>`,
    moon: `<svg class="${className}" viewBox="0 0 24 24" aria-hidden="true"><path class="fi" d="M15.5 3.2a8.8 8.8 0 1 0 5.3 15.6A9.7 9.7 0 0 1 15.5 3.2Z"></path></svg>`,
    cloud: `<svg class="${className}" viewBox="0 0 24 24" aria-hidden="true"><path class="fi" d="M7.2 18.5h9.3a4 4 0 0 0 .4-8 5.9 5.9 0 0 0-11.4-1.3 3.7 3.7 0 0 0 1.7 9.3Z"></path></svg>`,
    partly: `<svg class="${className}" viewBox="0 0 24 24" aria-hidden="true"><path d="M8.3 6.1A4.1 4.1 0 0 1 15 3.4"></path><path d="M10.8 3.1v1.5M6.6 4.9l1.1 1.1M15 7.2h-1.5"></path><path class="fi" d="M7.2 18.5h9.3a4 4 0 0 0 .4-8 5.9 5.9 0 0 0-11.4-1.3 3.7 3.7 0 0 0 1.7 9.3Z"></path></svg>`,
    fog: `<svg class="${className}" viewBox="0 0 24 24" aria-hidden="true"><path class="fi" d="M6.8 10.4h9.5a3.4 3.4 0 0 0 .2-6.8A5 5 0 0 0 7 5.2a3.2 3.2 0 0 0-.2 5.2Z"></path><path d="M4 14.5h16M6 17.5h12M4.5 20.5h10"></path></svg>`,
    drizzle: `<svg class="${className}" viewBox="0 0 24 24" aria-hidden="true"><path class="fi" d="M7.2 14h9.3a4 4 0 0 0 .4-8 5.9 5.9 0 0 0-11.4-1.3A3.7 3.7 0 0 0 7.2 14Z"></path><path d="M9 17.2v.2M12 18v.2M15 17.2v.2"></path></svg>`,
    rain: `<svg class="${className}" viewBox="0 0 24 24" aria-hidden="true"><path class="fi" d="M7.2 13.6h9.3a4 4 0 0 0 .4-8 5.9 5.9 0 0 0-11.4-1.3 3.7 3.7 0 0 0 1.7 9.3Z"></path><path d="M9 16.5l-1 3M12.5 16.5l-1 3M16 16.5l-1 3"></path></svg>`,
    snow: `<svg class="${className}" viewBox="0 0 24 24" aria-hidden="true"><path class="fi" d="M7.2 13.6h9.3a4 4 0 0 0 .4-8 5.9 5.9 0 0 0-11.4-1.3 3.7 3.7 0 0 0 1.7 9.3Z"></path><path d="M9 17.5h.01M12 19h.01M15 17.5h.01"></path></svg>`,
    storm: `<svg class="${className}" viewBox="0 0 24 24" aria-hidden="true"><path class="fi" d="M7.2 13.6h9.3a4 4 0 0 0 .4-8 5.9 5.9 0 0 0-11.4-1.3 3.7 3.7 0 0 0 1.7 9.3Z"></path><path d="m11 14.8-1.2 3.1h2l-.8 3.1 3-4.1h-2l1-2.1"></path></svg>`,
    status: `<svg class="${className}" viewBox="0 0 24 24" aria-hidden="true"><circle class="fi" cx="12" cy="12" r="7"></circle><path d="M12 8.8v3.7l2.2 1.3"></path></svg>`,
    thermometer: `<svg class="${className}" viewBox="0 0 24 24" aria-hidden="true"><path class="fi" d="M10 5.5a2 2 0 1 1 4 0v7a4 4 0 1 1-4 0Z"></path><path d="M12 10.2v6"></path></svg>`,
    feels: `<svg class="${className}" viewBox="0 0 24 24" aria-hidden="true"><path class="fi" d="M12 20s-6.5-3.9-6.5-9.2A3.8 3.8 0 0 1 12 8.3a3.8 3.8 0 0 1 6.5 2.5C18.5 16.1 12 20 12 20Z"></path></svg>`,
    wind: `<svg class="${className}" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9.5h10.5a2.5 2.5 0 1 0-2.5-2.5"></path><path d="M3 14h13.5a2.5 2.5 0 1 1-2.5 2.5"></path><path d="M3 18.5h7.5a2.5 2.5 0 1 0-2.5 2.5"></path></svg>`,
    umbrella: `<svg class="${className}" viewBox="0 0 24 24" aria-hidden="true"><path class="fi" d="M4 12a8 8 0 0 1 16 0Z"></path><path d="M12 12v5.2a2.3 2.3 0 0 1-4.6 0"></path></svg>`,
    pin: `<svg class="${className}" viewBox="0 0 24 24" aria-hidden="true"><path class="fi" d="M12 20s6-5.8 6-10a6 6 0 1 0-12 0c0 4.2 6 10 6 10Z"></path><circle class="fi" cx="12" cy="10" r="2.2"></circle></svg>`,
    arrow: `<svg class="${className}" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h11"></path><path d="m12 5 7 7-7 7"></path></svg>`
  };
  return icons[iconKey] || icons.cloud;
}

function formatWeatherMetric(value, suffix, digits = 0) {
  if (typeof value !== "number" || !Number.isFinite(value)) return "-";
  const formatted = digits > 0 ? value.toFixed(digits) : Math.round(value).toString();
  return `${formatted}${suffix}`;
}

function getWeatherSourceText() {
  return getLabel("weatherApiSource", "Bron: Open-Meteo via BUSBIB");
}

function renderWeatherModal(weatherData, latitude, longitude) {
  if (!weatherModalBodyEl) return;
  const current = getWeatherCurrentSnapshot(weatherData);
  if (!current) return;
  const presentation = getWeatherPresentation(current.weather_code, current.is_day);
  const temp = formatWeatherMetric(current.temperature_2m, "°");
  const feels = formatWeatherMetric(current.apparent_temperature, "°C");
  const stats = [
    ["feels", getLabel("weatherFeelsLike", "Gevoelstemperatuur"), feels],
    ["wind", getLabel("weatherWind", "Wind"), formatWeatherMetric(current.wind_speed_10m, " km/u")],
    ["umbrella", getLabel("weatherRain", "Neerslag"), formatWeatherMetric(current.precipitation, " mm", 1)]
  ];
  weatherModalBodyEl.innerHTML = `
    <section class="bb-wx-hero" data-wx="${escapeHtml(presentation.iconKey)}">
      <span class="bb-wx-icon" aria-hidden="true">${getWeatherIconMarkup(presentation.iconKey, "weather-svg--hero")}</span>
      <div class="bb-wx-main">
        <strong class="bb-wx-temp">${escapeHtml(temp)}</strong>
        <span class="bb-wx-cond">${escapeHtml(presentation.label)}</span>
      </div>
    </section>
    <ul class="bb-wx-stats">
      ${stats.map(([key, label, value]) => `
        <li>
          <span class="bb-wx-stat-icon" aria-hidden="true">${getWeatherIconMarkup(key, "weather-svg--detail")}</span>
          <span class="bb-wx-stat-label">${escapeHtml(label)}</span>
          <strong class="bb-wx-stat-value">${escapeHtml(value)}</strong>
        </li>
      `).join("")}
    </ul>
    ${(() => {
      const hours = getWeatherHourlyForecast(weatherData, current, 12);
      return hours.length ? `
    <h3 class="bb-wx-hours-title">${escapeHtml(getLabel("weatherHoursLabel", "Komende uren"))}</h3>
    <ol class="bb-wx-hours">
      ${hours.map((hour, index) => `<li><span>${escapeHtml(index === 0 ? getLabel("weatherNow", "Nu") : hour.time)}</span>${getWeatherIconMarkup(hour.presentation.iconKey)}<strong>${escapeHtml(formatWeatherMetric(hour.temperature, "°"))}</strong><em>${hour.rain == null ? "" : `${hour.rain}%`}</em></li>`).join("")}
    </ol>
    <p class="bb-wx-outlook">${escapeHtml(getWeatherOutlookText(hours))}</p>` : "";
    })()}
    <p class="bb-wx-source">${escapeHtml(getWeatherSourceText())}</p>
  `;
}

function showWeatherModal() {
  if (!weatherModalEl || !lastWeatherData || !lastWeatherCoordinates) return;
  renderWeatherModal(lastWeatherData, lastWeatherCoordinates.latitude, lastWeatherCoordinates.longitude);
  openOverlayModal(weatherModalEl, { focusTarget: weatherModalCloseBtn });
}

function hideWeatherModal() {
  closeOverlayModal(weatherModalEl);
}

var weatherSelectedHour = 0;
// Themakleurige versie van het pijltje als afbeeldingsadres, voor gewone kaartmarkers.
var themeNavIconImage = null;
var themeNavIconSrcCache = new Map();
function getMapThemeAccent() {
  return (getComputedStyle(document.documentElement).getPropertyValue("--brand-1") || "").trim() || "#3d5a80";
}
function getThemeNavIconSrc() {
  if (!themeTintedMapIconCache) themeTintedMapIconCache = new Map();
  if (!themeNavIconSrcCache) themeNavIconSrcCache = new Map();
  if (!themeNavIconImage) {
    themeNavIconImage = new Image();
    themeNavIconImage.src = "media/icons/navicon.png";
  }
  if (!themeNavIconImage.complete || !themeNavIconImage.naturalWidth) return "media/icons/navicon.png";
  const color = getMapThemeAccent();
  if (themeNavIconSrcCache.has(color)) return themeNavIconSrcCache.get(color);
  const tinted = getThemeTintedMapIcon(themeNavIconImage, color);
  let src = "media/icons/navicon.png";
  try { if (tinted && tinted !== themeNavIconImage) src = tinted.toDataURL("image/png"); } catch (_) {}
  themeNavIconSrcCache.set(color, src);
  return src;
}
getThemeNavIconSrc();

// Kleurt het pijltje op de kaart in de themakleur, met behoud van de schaduw en glans van het origineel.
var themeTintedMapIconCache = new Map();
function getThemeTintedMapIcon(image, color) {
  if (!image || !image.complete || !image.naturalWidth || !color) return image;
  const key = `${image.src}|${color}`;
  const cached = themeTintedMapIconCache.get(key);
  if (cached) return cached;
  try {
    const canvas = document.createElement("canvas");
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(image, 0, 0);
    ctx.globalCompositeOperation = "color";
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.globalCompositeOperation = "destination-in";
    ctx.drawImage(image, 0, 0);
    if (themeTintedMapIconCache.size > 12) themeTintedMapIconCache.clear();
    themeTintedMapIconCache.set(key, canvas);
    return canvas;
  } catch (_) {
    return image;
  }
}

function getWeatherHourlyForecast(weatherData, current, limit = 8) {
  const hourly = weatherData?.hourly;
  if (!hourly || !Array.isArray(hourly.time)) return [];
  const nowKey = String(current?.time || "").slice(0, 13);
  let startIndex = nowKey ? hourly.time.findIndex((time) => String(time).slice(0, 13) >= nowKey) : 0;
  if (startIndex < 0) startIndex = 0;
  const result = [];
  for (let index = startIndex; index < hourly.time.length && result.length < limit; index += 1) {
    const rainValue = hourly.precipitation_probability?.[index];
    result.push({
      time: String(hourly.time[index]).slice(11, 16),
      temperature: hourly.temperature_2m?.[index],
      rain: typeof rainValue === "number" ? Math.round(rainValue) : null,
      presentation: getWeatherPresentation(hourly.weather_code?.[index], hourly.is_day?.[index] ?? 1)
    });
  }
  return result;
}
function getWeatherOutlookText(hours) {
  if (!hours.length) return getLabel("weatherHere", "Weer waar het voertuig nu rijdt");
  const wet = hours.slice(1).find((hour) => (hour.rain ?? 0) >= 50);
  if ((hours[0].rain ?? 0) >= 50) return getLabel("weatherRainNow", "Neem je paraplu mee: het blijft nat.");
  if (wet) return getLabel("weatherRainExpected", "Kans op regen rond {time}").replace("{time}", wet.time);
  return getLabel("weatherDryAhead", "Droog de komende uren");
}

function renderWeatherBlock(weatherData, latitude, longitude) {
  if (!weatherBlockEl) {
    resetWeatherBlock();
    return;
  }

  const current = getWeatherCurrentSnapshot(weatherData);
  if (!current) {
    resetWeatherBlock();
    return;
  }
  const presentation = getWeatherPresentation(current.weather_code, current.is_day);
  const temperature = typeof current.temperature_2m === "number" ? `${Math.round(current.temperature_2m)}°C` : "-";
  const renderKey = [
    settings.language,
    presentation.iconKey,
    presentation.label,
    temperature,
    Math.round(Number(latitude) * 1000) / 1000,
    Math.round(Number(longitude) * 1000) / 1000
  ].join("|");

  if (lastWeatherRenderKey === renderKey) {
    weatherBlockEl.hidden = false;
    weatherBlockEl.setAttribute("aria-hidden", "false");
    return;
  }

  // Compacte weerstrook onder de kaart: nu + de komende uren, tik op een uur voor details.
  const hours = getWeatherHourlyForecast(weatherData, current, 6);
  const sky = presentation.iconKey;
  weatherBlockEl.innerHTML = `
    <div class="bb-wxs" data-wx="${escapeHtml(sky)}" data-day="${Number(current.is_day) === 1 ? "1" : "0"}">
      <button class="bb-wxs__now" type="button" aria-label="${escapeHtml(getLabel("weatherOpenForecast", "Open weerdetails"))}">
        <span class="bb-wxs__icon" aria-hidden="true">${getWeatherIconMarkup(sky)}</span>
        <strong class="bb-wxs__temp"></strong>
        <span class="bb-wxs__copy"><span class="bb-wxs__label"></span><span class="bb-wxs__meta"></span></span>
      </button>
      ${hours.length > 1 ? `
      <div class="bb-wxs__hours" role="listbox" aria-label="${escapeHtml(getLabel("weatherHoursLabel", "Komende uren"))}">
        ${hours.slice(1).map((hour, index) => `
          <button class="bb-wxs__hour" type="button" role="option" data-hour="${index + 1}" aria-selected="false" title="${escapeHtml(hour.presentation.label)}${hour.rain == null ? "" : ` · ${hour.rain}%`}">
            <span>${escapeHtml(hour.time)}</span>${getWeatherIconMarkup(hour.presentation.iconKey)}<b>${escapeHtml(formatWeatherMetric(hour.temperature, "°"))}</b>
          </button>`).join("")}
      </div>` : ""}
    </div>
  `;
  lastWeatherRenderKey = renderKey;
  const strip = weatherBlockEl.querySelector(".bb-wxs");
  const showSlot = (index) => {
    const hour = index > 0 ? hours[index] : null;
    const pres = hour ? hour.presentation : presentation;
    strip.querySelector(".bb-wxs__temp").textContent = formatWeatherMetric(hour ? hour.temperature : current.temperature_2m, "°");
    strip.querySelector(".bb-wxs__icon").innerHTML = getWeatherIconMarkup(pres.iconKey);
    strip.querySelector(".bb-wxs__label").textContent = hour
      ? `${getLabel("weatherAt", "Om {time}").replace("{time}", hour.time)} · ${pres.label}`
      : pres.label;
    const meta = hour
      ? (hour.rain == null ? "" : getLabel("weatherRainChance", "{value} kans op neerslag").replace("{value}", `${hour.rain}%`))
      : getWeatherOutlookText(hours);
    strip.querySelector(".bb-wxs__meta").textContent = meta;
    strip.querySelectorAll(".bb-wxs__hour").forEach((button) => button.setAttribute("aria-selected", Number(button.dataset.hour) === index ? "true" : "false"));
  };
  showSlot(Math.min(weatherSelectedHour, Math.max(0, hours.length - 1)));
  strip.querySelectorAll(".bb-wxs__hour").forEach((button) => {
    button.addEventListener("click", () => {
      const index = Number(button.dataset.hour) || 0;
      weatherSelectedHour = weatherSelectedHour === index ? 0 : index;
      showSlot(weatherSelectedHour);
    });
  });
  strip.querySelector(".bb-wxs__now")?.addEventListener("click", showWeatherModal);
  weatherBlockEl.hidden = false;
  weatherBlockEl.setAttribute("aria-hidden", "false");
}

async function updateWeatherForCoordinates(latitude, longitude) {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    resetWeatherBlock();
    return;
  }

  const cacheKey = `${latitude.toFixed(2)},${longitude.toFixed(2)}`;
  const cacheStillFresh =
    cacheKey === lastWeatherCacheKey &&
    lastWeatherData &&
    Date.now() - lastWeatherFetchedAt < WEATHER_CACHE_MS;

  if (cacheStillFresh) {
    renderWeatherBlock(lastWeatherData, latitude, longitude);
    return;
  }

  const requestToken = ++weatherRequestToken;
  try {
    const weatherUrl = `${API_URL}?resource=weather&latitude=${encodeURIComponent(latitude)}&longitude=${encodeURIComponent(longitude)}`;
    const response = await fetchWithTimeout(weatherUrl, { cache: "no-store" });
    const weatherData = await response.json();
    if (requestToken !== weatherRequestToken) return;
    lastWeatherCacheKey = cacheKey;
    lastWeatherData = weatherData;
    lastWeatherCoordinates = { latitude, longitude };
    lastWeatherFetchedAt = Date.now();
    renderWeatherBlock(weatherData, latitude, longitude);
  } catch (error) {
    if (requestToken !== weatherRequestToken) return;
    console.warn("Weer laden mislukt", error);
    resetWeatherBlock();
  }
}

function isIosInstallable() {
  const isStandalone = isStandaloneDisplayMode();
  return isIosPlatform && !isStandalone;
}

if (isStandaloneDisplayMode()) {
  rememberInstalledOnThisDevice();
}

function loadSettings() {
  try {
    if (!window.localStorage) return;
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return;
    const parsedValue = JSON.parse(raw);
    if (!parsedValue || typeof parsedValue !== "object" || Array.isArray(parsedValue)) {
      console.warn("Ongeldige instellingen genegeerd");
      return;
    }
    hasStoredSettings = true;
    const parsed = parsedValue;
    settings = { ...settings, ...parsed };
    settings.intervalMs = normalizeUpdateIntervalMs(settings.intervalMs);
    settings.homeMapRefreshIntervalSec = normalizeHomeMapRefreshIntervalSec(settings.homeMapRefreshIntervalSec);
    settings.theme = settings.theme === "light" || settings.theme === "dark" || settings.theme === "auto" ? settings.theme : "auto";
    settings.colorTheme = normalizeColorTheme(settings.colorTheme);
    settings.language = normalizeLanguage(settings.language);
    settings.timeFormat = settings.timeFormat === "12h" ? "12h" : "24h";
    settings.textScale = normalizeTextScale(settings.textScale);
    settings.highContrast = settings.highContrast === true;
    settings.reduceMotion = settings.reduceMotion === true;
    settings.showHomeRealtimeMap = typeof parsed.showHomeRealtimeMap === "boolean" ? parsed.showHomeRealtimeMap : true;
    settings.showFavoriteWidget = parsed.showFavoriteWidget === true;
    settings.showPhotoWidget = parsed.showPhotoWidget === true;
    settings.photoWidgetChoices = Array.from({ length: 3 }, (_, index) => {
      const choice = Array.isArray(parsed.photoWidgetChoices) ? parsed.photoWidgetChoices[index] : null;
      return {
        id: typeof choice?.id === "string" ? choice.id : "",
        src: typeof choice?.src === "string" ? choice.src : ""
      };
    });
    settings.hasCompletedOnboarding = typeof parsed.hasCompletedOnboarding === "boolean" ? parsed.hasCompletedOnboarding : true;
    window.settings = settings;
  } catch (e) {
    console.warn("Settings laden mislukt", e);
  }
}

async function fetchRealtimeFeed(options = {}) {
  const {
    force = false,
    vehicleId = "",
    tripId = ""
  } = options;
  const now = Date.now();
  const normalizedVehicleId = cleanText(vehicleId);
  const normalizedTripId = cleanText(tripId);
  const isScopedRequest = !!normalizedVehicleId || !!normalizedTripId;

  if (!isScopedRequest && !force && realtimeFeedCacheData && now - realtimeFeedCacheFetchedAt < REALTIME_FEED_CACHE_MS) {
    return realtimeFeedCacheData;
  }
  if (!isScopedRequest && !force && realtimeFeedCachePromise) {
    return realtimeFeedCachePromise;
  }

  const realtimeUrl = new URL(API_URL, window.location.origin);
  realtimeUrl.searchParams.set("resource", "realtime");
  if (normalizedVehicleId) realtimeUrl.searchParams.set("vehicleid", normalizedVehicleId);
  if (normalizedTripId) realtimeUrl.searchParams.set("tripid", normalizedTripId);

  const requestPromise = fetchWithTimeout(realtimeUrl.toString(), { cache: "no-store" }, REALTIME_FETCH_TIMEOUT_MS)
    .then((response) => response.json())
    .then((data) => {
      dataLoadTimestamps.realtime = Date.now();
      if (!isScopedRequest) {
        realtimeFeedCacheData = data;
        realtimeFeedCacheFetchedAt = Date.now();
        realtimeFeedDerivedCache = null;
        persistRealtimeFeedCache(data);
      }
      return data;
    })
    .catch((error) => {
      if (isScopedRequest) throw error;
      const persistedCache = readPersistedRealtimeFeedCache();
      if (persistedCache) {
        realtimeFeedCacheData = persistedCache;
        realtimeFeedCacheFetchedAt = Date.now();
        realtimeFeedDerivedCache = null;
        return persistedCache;
      }
      throw error;
    })
    .finally(() => {
      if (!isScopedRequest) {
        realtimeFeedCachePromise = null;
      }
    });

  if (!isScopedRequest) {
    realtimeFeedCachePromise = requestPromise;
    return realtimeFeedCachePromise;
  }

  return requestPromise;
}

const REALTIME_PERSISTED_MAX_CHARS = 250000;

function persistRealtimeFeedCache(data) {
  try {
    if (!window.localStorage || !data) return;
    // Enkel een kleine momentopname bewaren; grote feeds horen niet in de opslag van het toestel.
    const payload = JSON.stringify({ savedAt: Date.now(), data });
    if (payload.length > REALTIME_PERSISTED_MAX_CHARS) {
      localStorage.removeItem(REALTIME_PERSISTED_CACHE_KEY);
      return;
    }
    localStorage.setItem(REALTIME_PERSISTED_CACHE_KEY, payload);
  } catch (_) {
    // Ignore persistence failures.
  }
}

function readPersistedRealtimeFeedCache() {
  try {
    if (!window.localStorage) return null;
    const raw = localStorage.getItem(REALTIME_PERSISTED_CACHE_KEY);
    if (!raw) return null;
    if (raw.length > REALTIME_PERSISTED_MAX_CHARS) {
      localStorage.removeItem(REALTIME_PERSISTED_CACHE_KEY);
      return null;
    }
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    if (!parsed.savedAt || !parsed.data) return null;
    if (Date.now() - Number(parsed.savedAt) > REALTIME_PERSISTED_MAX_AGE_MS) return null;
    return parsed.data;
  } catch (_) {
    return null;
  }
}

function chooseMostRecentEntity(left, right) {
  if (!left) return right || null;
  if (!right) return left || null;
  const leftTimestamp = getEntityRealtimeTimestamp(left);
  const rightTimestamp = getEntityRealtimeTimestamp(right);
  if (!Number.isFinite(leftTimestamp)) return right;
  if (!Number.isFinite(rightTimestamp)) return left;
  return rightTimestamp >= leftTimestamp ? right : left;
}

function buildRealtimeFeedDerivedData(data) {
  const entities = Array.isArray(data?.entity) ? data.entity : [];
  const gpsEntityByVehicleId = new Map();
  const tripUpdatesByVehicleId = new Map();
  const tripUpdatesByTripId = new Map();
  const tripUpdatesByEntityId = new Map();

  entities.forEach((entity) => {
    const vehiclePayload = getEntityVehiclePayload(entity);
    if (vehiclePayload?.position) {
      const descriptor =
        vehiclePayload?.vehicle ||
        vehiclePayload?.vehicleDescriptor ||
        vehiclePayload?.vehicle_descriptor;
      const vehicleId = getVehicleDescriptorId(descriptor);
      if (vehicleId) {
        gpsEntityByVehicleId.set(
          vehicleId,
          chooseMostRecentEntity(gpsEntityByVehicleId.get(vehicleId), entity)
        );
      }
    }

    const tripUpdate = getEntityTripUpdatePayload(entity);
    if (!tripUpdate) return;

    const entityId = cleanText(entity?.id || entity?.entityId || entity?.entity_id || "");
    if (entityId) {
      tripUpdatesByEntityId.set(
        entityId,
        chooseMostRecentEntity(tripUpdatesByEntityId.get(entityId), tripUpdate)
      );
    }

    const vehicleIdFromTripUpdate = getVehicleIdFromTripUpdate(tripUpdate);
    if (vehicleIdFromTripUpdate) {
      tripUpdatesByVehicleId.set(
        vehicleIdFromTripUpdate,
        chooseMostRecentEntity(tripUpdatesByVehicleId.get(vehicleIdFromTripUpdate), tripUpdate)
      );
    }

    const tripId = extractTripDescriptor(tripUpdate).tripId;
    if (tripId) {
      const previous = tripUpdatesByTripId.get(tripId);
      tripUpdatesByTripId.set(tripId, [...(previous || []), tripUpdate]);
    }
  });

  return {
    entities,
    gpsEntityByVehicleId,
    tripUpdatesByVehicleId,
    tripUpdatesByTripId,
    tripUpdatesByEntityId
  };
}

function getRealtimeFeedDerivedData(data) {
  if (!realtimeFeedDerivedCache || realtimeFeedCacheData !== data) {
    realtimeFeedDerivedCache = buildRealtimeFeedDerivedData(data);
  }
  return realtimeFeedDerivedCache;
}

function saveSettings() {
  try {
    if (!window.localStorage) return;
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    window.settings = settings;
  } catch (e) {
    console.warn("Settings opslaan mislukt", e);
  }
}

function normalizeTheme(theme) {
  return theme === "light" || theme === "dark" || theme === "auto" ? theme : "auto";
}

function normalizeLanguage(language) {
  const normalized = (language || "").toString().trim().toLowerCase();
  const baseLanguage = normalized.split(/[-_]/)[0] || "";
  return ALLOWED_LANGUAGES.includes(baseLanguage) ? baseLanguage : DEFAULT_LANG;
}

function getLocalizedLanguageLabel(languageCode, displayLanguage = settings.language) {
  const normalizedCode = normalizeLanguage(languageCode);
  const normalizedDisplayLanguage = normalizeLanguage(displayLanguage);
  try {
    const displayNames = new Intl.DisplayNames([normalizedDisplayLanguage], { type: "language" });
    const label = displayNames.of(normalizedCode);
    if (label) return label;
  } catch (_) {
    // Fallback below.
  }
  const fallbackLabels = {
    nl: "Nederlands",
    fr: "Français",
    en: "English",
    de: "Deutsch",
    pl: "Polski",
    es: "Español",
    ru: "Русский"
  };
  return fallbackLabels[normalizedCode] || normalizedCode.toUpperCase();
}

function detectPreferredLanguage() {
  const candidates = [
    ...(Array.isArray(window.navigator.languages) ? window.navigator.languages : []),
    window.navigator.language,
    window.navigator.userLanguage,
    window.navigator.browserLanguage
  ];

  for (const candidate of candidates) {
    const normalizedLanguage = normalizeLanguage(candidate);
    if (normalizedLanguage && ALLOWED_LANGUAGES.includes(normalizedLanguage)) {
      return normalizedLanguage;
    }
  }

  return DEFAULT_LANG;
}

function createDefaultSettings(language = DEFAULT_LANG) {
  return {
    intervalMs: 10000,
    homeMapRefreshIntervalSec: isIosPlatform ? 60 : 30,
    theme: "auto",
    colorTheme: "classic",
    language: normalizeLanguage(language),
    timeFormat: "24h",
    textScale: "normal",
    highContrast: false,
    reduceMotion: false,
    showHomeRealtimeMap: true,
    showFavoriteWidget: false,
    showPhotoWidget: false,
    photoWidgetChoices: [],
    hasCompletedOnboarding: false
  };
}

function syncPrimarySettingsControls() {
  if (intervalSelect) intervalSelect.value = String(settings.intervalMs);
  if (themeSelect) themeSelect.value = settings.theme;
  if (colorThemeSelect) colorThemeSelect.value = settings.colorTheme;
  if (languageSelect) languageSelect.value = settings.language;
  if (timeFormatSelect) timeFormatSelect.value = settings.timeFormat;
  if (showHomeRealtimeMapToggle) showHomeRealtimeMapToggle.checked = settings.showHomeRealtimeMap;
  if (showFavoriteWidgetToggle) showFavoriteWidgetToggle.checked = settings.showFavoriteWidget;
  if (showPhotoWidgetToggle) showPhotoWidgetToggle.checked = settings.showPhotoWidget;
  if (homeMapIntervalSelect) {
    homeMapIntervalSelect.value = String(settings.homeMapRefreshIntervalSec);
    homeMapIntervalSelect.disabled = !settings.showHomeRealtimeMap;
  }
  if (homeMapInterval30OptEl) homeMapInterval30OptEl.disabled = isIosPlatform;
  if (textScaleSelect) textScaleSelect.value = settings.textScale;
  if (highContrastToggle) highContrastToggle.checked = settings.highContrast;
  if (reduceMotionToggle) reduceMotionToggle.checked = settings.reduceMotion;
  if (typeof renderSettingChoices === "function") renderSettingChoices();
}

function syncFirstRunSetupControls() {
  renderSettingChoices();
  if (!firstRunModalEl) return;
  const press = (selector, attribute, value) => {
    firstRunModalEl.querySelectorAll(selector).forEach((button) => {
      button.setAttribute("aria-pressed", String(button.getAttribute(attribute) === value));
    });
  };
  press("[data-ob-lang]", "data-ob-lang", normalizeLanguage(settings.language));
  press("[data-ob-theme]", "data-ob-theme", getEffectiveThemeSetting(settings.theme, settings.colorTheme));
  press("[data-ob-color]", "data-ob-color", normalizeColorTheme(settings.colorTheme));
  press("[data-ob-text]", "data-ob-text", normalizeTextScale(settings.textScale));
  const mapToggle = getOnboardEl("obMapToggle");
  if (mapToggle) mapToggle.checked = settings.showHomeRealtimeMap !== false;
  const motionToggle = getOnboardEl("obMotionToggle");
  if (motionToggle) motionToggle.checked = settings.reduceMotion === true;
  const contrastToggle = getOnboardEl("obContrastToggle");
  if (contrastToggle) contrastToggle.checked = settings.highContrast === true;
}

function shouldShowFirstRunSetup() {
  return !settings.hasCompletedOnboarding;
}

function getEffectiveThemeSetting(theme = settings.theme, colorTheme = settings.colorTheme) {
  return normalizeTheme(theme);
}

function syncThemeControlState() {
  const visibleThemeValue = getEffectiveThemeSetting(settings.theme, settings.colorTheme);
  const themeOptionBindings = [
    [themeAutoOptEl, true],
    [themeLightOptEl, true],
    [themeDarkOptEl, true]
  ];

  themeOptionBindings.forEach(([optionEl, isEnabled]) => {
    if (!optionEl) return;
    optionEl.disabled = !isEnabled;
    optionEl.hidden = !isEnabled;
  });

  if (themeSelect) themeSelect.value = visibleThemeValue;
}

function applyTheme(theme) {
  const root = document.documentElement;
  const normalizedTheme = getEffectiveThemeSetting(theme, settings.colorTheme);
  if (normalizedTheme === "auto") root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", normalizedTheme);
  homeGtfsMapMarkers?.eachLayer((layer) => layer.redraw?.());
  syncThemeControlState();
  updateSystemUiThemeColor();
}

function getResolvedThemeMode() {
  const effectiveTheme = getEffectiveThemeSetting(settings.theme, settings.colorTheme);
  if (effectiveTheme === "dark") return "dark";
  if (effectiveTheme === "light") return "light";
  return prefersDarkScheme.matches ? "dark" : "light";
}

function normalizeColorTheme(colorTheme) {
  const value = (colorTheme || "").toString().toLowerCase();
  return ALLOWED_COLOR_THEMES.includes(value) ? value : "classic";
}

function applyColorTheme(colorTheme) {
  const root = document.documentElement;
  const normalized = normalizeColorTheme(colorTheme);
  root.setAttribute("data-color-theme", normalized);
  homeGtfsMapMarkers?.eachLayer((layer) => layer.redraw?.());
  syncThemeControlState();
  updateSystemUiThemeColor();
}

function applyAccessibilitySettings() {
  const root = document.documentElement;
  root.setAttribute("data-text-scale", normalizeTextScale(settings.textScale));
  root.setAttribute("data-high-contrast", String(settings.highContrast === true));
  root.setAttribute("data-reduce-motion", String(settings.reduceMotion === true));
}

let themeColorProbeCtx = null;

// color-mix()/var() strings are not reliably accepted by browser chrome, so resolve to a plain hex colour
function resolveCssColorToHex(value) {
  try {
    themeColorProbeCtx = themeColorProbeCtx || document.createElement("canvas").getContext("2d");
    themeColorProbeCtx.fillStyle = "#000000";
    themeColorProbeCtx.fillStyle = value;
    const resolved = themeColorProbeCtx.fillStyle;
    if (/^#[0-9a-f]{6}$/i.test(resolved)) return resolved;
    const rgbMatch = resolved.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/i);
    if (rgbMatch) {
      return "#" + rgbMatch.slice(1, 4).map((part) => Number(part).toString(16).padStart(2, "0")).join("");
    }
  } catch (_) {}
  return "";
}

function updateSystemUiThemeColor() {
  const root = document.documentElement;
  const resolvedTheme = getResolvedThemeMode();
  // Set the resolved theme first so the CSS variables read below match the active mode
  root.setAttribute("data-resolved-theme", resolvedTheme);
  root.style.colorScheme = resolvedTheme;
  const css = getComputedStyle(root);
  const rawThemeColor =
    css.getPropertyValue("--page-top").trim() ||
    css.getPropertyValue("--bg-gradient-top").trim() ||
    css.getPropertyValue("--bg").trim();
  let nextThemeColor =
    resolveCssColorToHex(rawThemeColor) || (resolvedTheme === "dark" ? "#171a1f" : "#f8fafc");
  // App-venster met eigen titelbalk: de balk is een eigen blok (kaartkleur) en de 3 vensterknoppen
  // krijgen via theme-color exact dezelfde kleur, zodat ze bij dat blok horen.
  const isWco = !!window.matchMedia?.("(display-mode: window-controls-overlay)").matches;
  if (isWco) {
    const blockColor = resolveCssColorToHex(css.getPropertyValue("--surface").trim());
    if (blockColor) nextThemeColor = blockColor;
  }
  root.style.setProperty("--bb-chrome-bg", nextThemeColor);
  themeColorMetaEls.forEach((metaEl) => {
    metaEl.removeAttribute("media");
    metaEl.setAttribute("content", nextThemeColor);
  });
  if (colorSchemeMetaEl) colorSchemeMetaEl.setAttribute("content", resolvedTheme);
  if (typeof syncBrandAssets === "function") syncBrandAssets();
  if (typeof renderSettingChoices === "function") renderSettingChoices();
  try { syncStartupImages(); } catch (_) {}
}

window.updateSystemUiThemeColor = updateSystemUiThemeColor;

// iPhone/iPad-opstartscherm in het gekozen kleurthema (en licht/donker als dat vast staat).
// iOS leest dit bij "Zet op beginscherm", dus de app opent met hetzelfde scherm als de site.
function syncStartupImages() {
  const theme = document.documentElement.getAttribute("data-color-theme") || "classic";
  const forced = settings?.theme === "light" || settings?.theme === "dark" ? settings.theme : "";
  document.querySelectorAll('link[rel="apple-touch-startup-image"]').forEach((link) => {
    const media = link.getAttribute("media") || "";
    const scheme = forced || (/prefers-color-scheme:\s*light/.test(media) ? "light" : "dark");
    const href = link.getAttribute("href") || "";
    const next = href.replace(/splash\/[a-z0-9]+\/(apple-splash-\d+x\d+)-(light|dark)\.png/, `splash/${theme}/$1-${scheme}.png`);
    if (next !== href) link.setAttribute("href", next);
  });
}
try { window.matchMedia("(display-mode: window-controls-overlay)").addEventListener("change", () => updateSystemUiThemeColor()); } catch (_) {}

// Logo per kleurthema: het beeldmerk op de site is een inline SVG (#bb-mark) met
// CSS-variabelen. De favicon wordt hier uit diezelfde SVG opgebouwd in de
// themakleuren. GTA VI gebruikt de Vice Neon-bestanden. PWA-iconen blijven vast.
const VICE_FAVICON = "media/brand/vice/favicon.svg?v=3";
let lastFaviconKey = "";

function buildThemedFaviconHref() {
  const symbol = document.getElementById("bb-mark");
  if (!symbol) return "";
  const css = getComputedStyle(document.documentElement);
  const markup = symbol.innerHTML.replace(/var\((--logo-[\w-]+),\s*(#[0-9a-fA-F]{6})\)/g, (match, name, fallback) =>
    css.getPropertyValue(name).trim() || fallback).replace(/rotate\(5 277 262\)/g, "rotate(0 277 262)");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${symbol.getAttribute("viewBox")}">${markup}</svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

function syncBrandAssets() {
  const root = document.documentElement;
  const colorTheme = root.getAttribute("data-color-theme") || "classic";
  const key = `${colorTheme}|${root.getAttribute("data-resolved-theme")}`;
  if (key === lastFaviconKey) return;
  lastFaviconKey = key;
  const href = colorTheme === "gta6" ? VICE_FAVICON : buildThemedFaviconHref();
  const faviconEl = document.getElementById("faviconSvg");
  if (faviconEl && href) faviconEl.setAttribute("href", href);
}
prefersDarkScheme.addEventListener?.("change", () => {
  if (settings.theme === "auto") {
    homeGtfsMapMarkers?.eachLayer((layer) => layer.redraw?.());
    updateSystemUiThemeColor();
  }
});

window.addEventListener("resize", debounce(syncHeaderActionPlacement, 120), { passive: true });

// Vertaalt de uitlegregels en labels van de vernieuwde instellingenpagina.
// Ontbreekt een vertaling, dan blijft de Nederlandse tekst uit index.html staan.

// ===== Instellingen: keuzeknoppen in dezelfde stijl als het welkomstvenster =====
// De oorspronkelijke <select>-velden blijven bestaan (alle logica gebruikt ze),
// maar worden verborgen en vervangen door knoppen, kleurbolletjes en taalchips.
var SETTING_CHOICE_ICONS = {
  auto: '<rect class="fi" x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
  light: '<circle class="fi" cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  dark: '<path class="fi" d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>'
};
var SETTING_SWATCHES = {
  classic: "#3d5a80", blue: "#2563eb", green: "#15803d", yellow: "#eab308",
  orange: "#f97316", red: "#dc2626", purple: "linear-gradient(135deg,#8b5cf6,#3b82f6 60%,#22d3ee)",
  gta6: "linear-gradient(135deg,#ffb38c,#ff3cac 50%,#2bd2ff)"
};
var SETTING_TEXT_SIZES = { normal: "0.95rem", large: "1.15rem", largest: "1.35rem" };

function getSettingChoiceKind(select) {
  if (select.id === "colorThemeSelect") return "swatch";
  if (select.id === "languageSelect") return "chips";
  return "segment";
}

function renderSettingChoices() {
  if (!SETTING_SWATCHES) return; // nog niet geïnitialiseerd tijdens het opstarten
  document.querySelectorAll(".bb-settings select").forEach((select) => {
    let wrap = select.nextElementSibling;
    if (!wrap || !wrap.classList.contains("bb-choice")) {
      wrap = document.createElement("div");
      wrap.className = `bb-choice bb-choice--${getSettingChoiceKind(select)}`;
      wrap.setAttribute("role", "radiogroup");
      select.after(wrap);
      select.classList.add("bb-native-select");
      select.setAttribute("aria-hidden", "true");
      select.tabIndex = -1;
      const labelId = select.closest(".bb-set-row")?.querySelector(".bb-set-text > span[id], .bb-set-text > label[id]")?.id;
      if (labelId) wrap.setAttribute("aria-labelledby", labelId);
    }
    const kind = getSettingChoiceKind(select);
    const options = Array.from(select.options).filter((option) => !option.hidden);
    wrap.style.setProperty("--choice-count", String(options.length));
    wrap.innerHTML = options.map((option) => {
      const value = option.value;
      const checked = select.value === value;
      const label = escapeHtml(option.textContent.trim());
      let visual = "";
      if (kind === "swatch") visual = `<span class="bb-ob-swatch-dot" style="--sw:${SETTING_SWATCHES[value] || "#888"}"></span>`;
      else if (select.id === "themeSelect" && SETTING_CHOICE_ICONS[value]) visual = `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">${SETTING_CHOICE_ICONS[value]}</svg>`;
      else if (select.id === "textScaleSelect") visual = `<span class="bb-ob-aa" style="font-size:${SETTING_TEXT_SIZES[value] || "1rem"}">Aa</span>`;
      return `<button type="button" role="radio" aria-checked="${checked}" data-choice-value="${escapeHtml(value)}"${option.disabled ? " disabled" : ""}${kind === "swatch" ? ` title="${label}" aria-label="${label}"` : ""}${select.id === "languageSelect" ? ` lang="${escapeHtml(value)}"` : ""}>${visual}<span class="bb-choice-label">${label}</span></button>`;
    }).join("");
  });
}

document.addEventListener("click", (event) => {
  const button = event.target instanceof Element ? event.target.closest(".bb-choice [data-choice-value]") : null;
  if (!button || button.disabled) return;
  const select = button.closest(".bb-choice")?.previousElementSibling;
  if (!(select instanceof HTMLSelectElement)) return;
  const value = button.getAttribute("data-choice-value");
  if (select.value !== value) {
    select.value = value;
    select.dispatchEvent(new Event("change", { bubbles: true }));
  }
  renderSettingChoices();
  document.querySelector(`.bb-choice [data-choice-value="${CSS.escape(value)}"]`)?.focus?.({ preventScroll: true });
}, { capture: true });

// Pijltjestoetsen binnen een keuzegroep (zoals bij gewone keuzerondjes)
document.addEventListener("keydown", (event) => {
  if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return;
  const group = event.target instanceof Element ? event.target.closest(".bb-choice") : null;
  if (!group) return;
  const buttons = Array.from(group.querySelectorAll("button:not([disabled])"));
  const index = buttons.indexOf(event.target);
  if (index < 0) return;
  event.preventDefault();
  const step = event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 1;
  buttons[(index + step + buttons.length) % buttons.length].click();
});

function applyStaticTranslations() {
  renderSettingChoices();
  syncTrackingStatusBanner();
  syncPhotoDelayBanner();
  const setAria = (element, value) => {
    if (!element || !value) return;
    element.setAttribute("aria-label", value);
    if (element.hasAttribute("title")) element.setAttribute("title", value);
  };
  setAria(document.getElementById("homeMapFindBtn"), getLabel("mapFindLabel", "Voertuig zoeken op de kaart"));
  setAria(document.getElementById("vehiclePhotoThumbs"), getLabel("photosLabel", "Foto's"));
  setAria(document.querySelector(".bb-footer-nav"), getLabel("footerNavLabel", "Voettekst"));
  setAria(document.querySelector('.bb-footer-social[href^="mailto:"]'), getLabel("emailLabel", "E-mail"));
  [
    ["homeQuickTitle", "quickTitle", "Meer ontdekken"],
    ["quickLineTitle", "lineSearch", "Lijn zoeken"],
    ["quickLineText", "quickLineText", "Bekijk een lijn en de voertuigen die er nu rijden."],
    ["quickStopTitle", "haltSearch", "Halte zoeken"],
    ["quickStopText", "quickStopText", "Vind een halte en zie welke voertuigen eraan komen."],
    ["quickPhotoTitle", "uploadTitle", "Foto insturen"],
    ["quickPhotoText", "quickPhotoText", "Help de databank aanvullen met jouw foto's."]
  ].forEach(([id, key, fallback]) => {
    const element = document.getElementById(id);
    if (element) element.textContent = getLabel(key, fallback);
  });
  [
    ["externalLinksTitle", "externalLinksTitle", "Meer over dit voertuig"],
    ["officialTrackerTitle", "officialTrackerTitle", "Bekijk in officiële tracker"],
    ["officialTrackerText", "officialTrackerText", "Live positie op vehicletracking.delijn.be"],
    ["tripHistoryTitle", "tripHistoryTitle", "Rittenhistoriek"],
    ["tripHistoryText", "tripHistoryText", "Eerdere ritten op businfo.be"],
    ["homeNearbyBtnText", "nearbyTitle", "In de buurt"],
    ["homeNearbyTitle", "nearbyTitle", "In de buurt"],
    ["footerPrivacyLink", "footerPrivacy", "Privacybeleid"],
    ["navMapText", "navMap", "Live kaart"],
    ["homeMapOpenFullText", "mapOpenFull", "Volledige kaart"]
  ].forEach(([id, key, fallback]) => {
    const element = document.getElementById(id);
    if (element) element.textContent = getLabel(key, fallback);
  });
  applyExtraTranslations();
  const haltecodeErrorEl = document.getElementById("haltecodeError");
  if (haltecodeErrorEl) haltecodeErrorEl.textContent = getLabel("haltSearchInvalid", "Voer een haltecode of haltenaam in.");
  const favoriteAlertsTitleEl = document.getElementById("favoriteAlertsTitle");
  if (favoriteAlertsTitleEl) favoriteAlertsTitleEl.textContent = getLabel("favoriteAlertsTitle", "Meldingen voor je favoriete lijnen");
  [
    ["photoInfoTitle", "photoInfoTitle", "Over deze foto"],
    ["photoToolsTitle", "photoToolsTitle", "Acties"]
  ].forEach(([id, key, fallback]) => {
    const element = document.getElementById(id);
    if (element) element.textContent = getLabel(key, fallback);
  });
  document.querySelectorAll("[data-photo-tool-label]").forEach((label) => {
    const tool = label.getAttribute("data-photo-tool-label");
    const labels = {
      share: getLabel("mapShare", "Delen"),
      fullscreen: getLabel("photoFullscreen", "Volledig scherm"),
      widget: getLabel("photoToolWidget", "Op startpagina"),
      download: getLabel("photoToolDownload", "Downloaden")
    };
    label.textContent = labels[tool] || "";
  });
  const realtimeTitleEl = document.getElementById("settingsRealtimeTitle");
  if (realtimeTitleEl) realtimeTitleEl.textContent = getLabel("settingsRealtime", "Realtime");
}

function applySettingsHintTranslations() {
  applyStaticTranslations();
  document.querySelectorAll("[data-i18n-hint]").forEach((el) => {
    if (!el.dataset.i18nDefault) el.dataset.i18nDefault = el.textContent;
    el.textContent = getLabel(el.dataset.i18nHint, el.dataset.i18nDefault);
  });
  document.querySelectorAll("[data-i18n-label]").forEach((el) => {
    if (!el.dataset.i18nDefault) el.dataset.i18nDefault = el.textContent;
    el.textContent = getLabel(el.dataset.i18nLabel, el.dataset.i18nDefault);
  });
  const aboutTitleEl = document.getElementById("settingsAboutTitle");
  if (aboutTitleEl) aboutTitleEl.textContent = getLabel("settingsAboutTitle", "Over en gegevens");
  // Nieuwe onderdelen: foto insturen, fotowidget en kaartwerkbalk.
  ["moreUploadPhotoBtn", "footerUploadBtn"].forEach((id) => {
    const element = document.getElementById(id);
    if (element) element.textContent = getLabel("uploadTitle", "Foto insturen");
  });
  updatePhotoUploadModalCopy();
  const findInput = document.getElementById("homeMapFindInput");
  if (findInput) findInput.placeholder = narrowSearchQuery?.matches ? getLabel("mapFindPlaceholderShort", "Bv. 2154") : getLabel("mapFindPlaceholder", "Zoek op de kaart, bv. 2154");
  const findLabel = document.getElementById("homeMapFindLabel");
  if (findLabel) findLabel.textContent = getLabel("mapFindLabel", "Voertuig zoeken op de kaart");
  document.getElementById("homeMapFindBtn")?.setAttribute("aria-label", getLabel("mapFindLabel", "Voertuig zoeken op de kaart"));
  document.getElementById("homeMapKindGroup")?.setAttribute("aria-label", getLabel("mapKindGroup", "Soort voertuig"));
  updateHomeMapKindCounts();
  updateHomeMapFollowBar();
  if (homePhotoWidgetEl && !homePhotoWidgetEl.hidden) renderPhotoWidget();
}

function applyTranslations() {
  document.documentElement.lang = settings.language || DEFAULT_LANG;
  document.querySelectorAll(".leaflet-control-fullscreen-button").forEach((button) => {
    updateMapFullscreenButton(button, button.getAttribute("aria-pressed") === "true");
  });
  updateHomeMapFilterOptions();
  renderFavoriteAlerts();
  updateCopyrightText();
  if (metaDescriptionEl) metaDescriptionEl.setAttribute("content", getLabel("metaDescription", "Ontdek BUSBIB: zoek bussen en trams van De Lijn, volg voertuigen live op de kaart en bekijk lijnen, haltes, foto's en voertuiggegevens."));
  splash?.setAttribute("aria-label", getLabel("splashAria", "BUSBIB laden"));
  syncTrackingStatusBanner();
  syncPhotoDelayBanner();
  appTitleEl.textContent = getLabel("appTitle", "BUSBIB");
  if (splashTitleEl) splashTitleEl.textContent = getLabel("appTitle", "BUSBIB");
  const splashWelcomeEl = document.getElementById("splashWelcome");
  if (splashWelcomeEl) splashWelcomeEl.textContent = getLabel("splashWelcomeTo", "Welkom bij");
  appSubtitleEl.textContent = getLabel("brandSlogan", "Elk voertuig. Elk verhaal.");
  if (splashCreditEl) splashCreditEl.textContent = getLabel("brandSlogan", "Elk voertuig. Elk verhaal.");
  if (headerVisualKickerEl) headerVisualKickerEl.textContent = getLabel("liveNowTitle", "Nu live onderweg");
  if (headerVisualTitleEl) headerVisualTitleEl.textContent = getLabel("brandSloganDetails", "Gegevens, foto's en geschiedenis van elk voertuig.");
  const heroLeadEl = document.getElementById("heroLead");
  if (heroLeadEl) heroLeadEl.textContent = getLabel("heroLead", "Zoek een bus of tram op voertuignummer, nummerplaat of intern nummer.");
  const heroTryLabelEl = document.getElementById("heroTryLabel");
  if (heroTryLabelEl) heroTryLabelEl.textContent = getLabel("heroTry", "Probeer");
  const heroMapTextEl = document.getElementById("heroMapText");
  if (heroMapTextEl) heroMapTextEl.textContent = getLabel("heroMap", "Live kaart");
  const heroStatLiveEl = document.getElementById("heroStatLive");
  if (heroStatLiveEl) heroStatLiveEl.textContent = getLabel("heroLiveVehicles", "voertuigen onderweg");
  const navLiveEl = document.getElementById("navLiveText");
  if (navLiveEl) navLiveEl.textContent = getLabel("heroLiveVehicles", "voertuigen onderweg");
  if (installBtn) installBtn.textContent = t("install");
  const menuLabel = getLabel("menu", "Menu");
  if (primaryNavigationEl) primaryNavigationEl.setAttribute("aria-label", getLabel("primaryNavigation", "Hoofdnavigatie"));
  const navHomeTextEl = document.getElementById("navHomeText");
  const navHalteTextEl = document.getElementById("navHalteText");
  const navLineTextEl = document.getElementById("navLineText");
  const navMoreTextEl = document.getElementById("navMoreText");
  if (navHomeTextEl) navHomeTextEl.textContent = getLabel("navHome", "Homepagina");
  if (navHalteTextEl) navHalteTextEl.textContent = getLabel("haltSearch", "Halte zoeken");
  if (navLineTextEl) navLineTextEl.textContent = getLabel("lineSearch", "Lijn zoeken");
  if (navMoreTextEl) navMoreTextEl.textContent = menuLabel;
  if (navMoreBtn) navMoreBtn.setAttribute("aria-label", menuLabel);
  favoritesToggleBtn.title = menuLabel;
  favoritesToggleBtn.setAttribute("aria-label", menuLabel);
  if (favoritesPanelCloseBtn) favoritesPanelCloseBtn.setAttribute("aria-label", getLabel("menuClose", "Menu sluiten"));
  if (menuToggleTextEl) menuToggleTextEl.textContent = menuLabel;
  if (morePanelTitleEl) morePanelTitleEl.textContent = menuLabel;
  if (morePanelSubtitleEl) morePanelSubtitleEl.textContent = getLabel("menuPageSubtitle", "Je favorieten, extra functies en instellingen.");
  [
    ["menuQuickTitle", "menuQuickTitle", "Snel naar"],
    ["menuTilePhoto", "uploadTitle", "Foto insturen"],
    ["menuTilePhotoText", "menuTilePhotoText", "Help de databank"],
    ["menuTileSettings", "settings", "Instellingen"],
    ["menuTileSettingsText", "menuTileSettingsText", "Thema, kaart en taal"],
    ["menuMoreTitle", "menuMoreTitle", "Meer"],
    ["menuRowInfo", "infoTitle", "Site-info"],
    ["menuRowFeedback", "footerReview", "Feedback achterlaten"],
    ["menuRowTerms", "footerTerms", "Gebruiksvoorwaarden"],
    ["menuRowSupport", "donationLabel", "Steun BUSBIB"]
  ].forEach(([id, key, fallback]) => {
    const element = document.getElementById(id);
    if (element) element.textContent = getLabel(key, fallback);
  });
  const menuSettingsTitleEl = document.getElementById("menuSettingsLinkTitle");
  if (menuSettingsTitleEl) menuSettingsTitleEl.textContent = getLabel("settings", "Instellingen");
  const menuSettingsTextEl = document.getElementById("menuSettingsLinkText");
  if (menuSettingsTextEl) menuSettingsTextEl.textContent = getLabel("menuSettingsLinkText", "Thema, kleuren, kaart, taal en toegankelijkheid.");
  if (moreFunctionsTitleEl) moreFunctionsTitleEl.textContent = getLabel("moreFunctions", "Extra functies");
  searchBtn.title = t("search");
  searchBtn.setAttribute("aria-label", t("search"));
  applyVehicleSearchPlaceholder();
  favoritesTitleEl.textContent = getLabel("widgetFavorites", "Favoriete voertuigen");
  settingsTitleEl.textContent = t("settings");
  if (settingsSummaryEl) settingsSummaryEl.textContent = getLabel("settingsSummary", "Stem de app af op jouw voorkeuren en manier van kijken.");
  if (settingsAppearanceTitleEl) settingsAppearanceTitleEl.textContent = getLabel("settingsAppearance", "Weergave");
  if (settingsRealtimeTitleEl) settingsRealtimeTitleEl.textContent = getLabel("settingsRealtime", "Realtime");
  if (settingsAccessTitleEl) settingsAccessTitleEl.textContent = getLabel("settingsAccessibility", "Toegankelijkheid");
  if (settingsLanguageTitleEl) settingsLanguageTitleEl.textContent = t("language");
  if (showHomeRealtimeMapLabelEl) {
    showHomeRealtimeMapLabelEl.textContent = getLabel("showHomeRealtimeMap", "Realtime kaart op startscherm");
  }
  if (settingsInfoBtn) settingsInfoBtn.textContent = getLabel("infoTitle", "Info");
  intervalLabelEl.textContent = t("interval");
  themeLabelEl.textContent = t("theme");
  colorThemeLabelEl.textContent = t("colorTheme");
  languageLabelEl.textContent = t("language");
  if (textScaleLabelEl) textScaleLabelEl.textContent = getLabel("textScale", "Tekengrootte");
  if (highContrastLabelEl) highContrastLabelEl.textContent = getLabel("highContrast", "Hoog contrast");
  if (reduceMotionLabelEl) reduceMotionLabelEl.textContent = getLabel("reduceMotion", "Minder beweging");
  if (homeMapIntervalLabelEl) homeMapIntervalLabelEl.textContent = getLabel("homeMapInterval", "Kaart verversen");
  if (textScaleNormalOptEl) textScaleNormalOptEl.textContent = getLabel("textScaleNormal", "Normaal");
  if (textScaleLargeOptEl) textScaleLargeOptEl.textContent = getLabel("textScaleLarge", "Groot");
  if (textScaleLargestOptEl) textScaleLargestOptEl.textContent = getLabel("textScaleLargest", "Extra groot");
  if (homeMapInterval30OptEl) homeMapInterval30OptEl.textContent = `30 ${t("intervalSeconds")}`;
  if (homeMapInterval60OptEl) homeMapInterval60OptEl.textContent = getLabel("oneMinute", "1 minuut");
  if (homeMapInterval120OptEl) homeMapInterval120OptEl.textContent = getLabel("twoMinutes", "2 minuten");
  if (timeFormatLabelEl) timeFormatLabelEl.textContent = t("timeFormat");
  if (timeFormat24hOptEl) timeFormat24hOptEl.textContent = t("timeFormat24h");
  if (timeFormat12hOptEl) timeFormat12hOptEl.textContent = t("timeFormat12h");
  if (languageOptNlEl) languageOptNlEl.textContent = getLocalizedLanguageLabel("nl");
  if (languageOptFrEl) languageOptFrEl.textContent = getLocalizedLanguageLabel("fr");
  if (languageOptEnEl) languageOptEnEl.textContent = getLocalizedLanguageLabel("en");
  if (languageOptDeEl) languageOptDeEl.textContent = getLocalizedLanguageLabel("de");
  if (languageOptPlEl) languageOptPlEl.textContent = getLocalizedLanguageLabel("pl");
  if (languageOptEsEl) languageOptEsEl.textContent = getLocalizedLanguageLabel("es");
  if (languageOptRuEl) languageOptRuEl.textContent = getLocalizedLanguageLabel("ru");
  intervalOpt10El.textContent = `10 ${t("intervalSeconds")}`;
  intervalOpt15El.textContent = `15 ${t("intervalSeconds")}`;
  intervalOpt30El.textContent = `30 ${t("intervalSeconds")}`;
  themeAutoOptEl.textContent = t("themeAuto");
  themeLightOptEl.textContent = t("themeLight");
  themeDarkOptEl.textContent = t("themeDark");
  colorClassicOptEl.textContent = t("colorClassic");
  colorYellowOptEl.textContent = t("colorYellow");
  colorGreenOptEl.textContent = t("colorGreen");
  colorBlueOptEl.textContent = t("colorBlue");
  colorOrangeOptEl.textContent = t("colorOrange");
  colorRedOptEl.textContent = t("colorRed");
  if (colorGta6OptEl) colorGta6OptEl.textContent = t("colorGta6");
  colorPurpleOptEl.textContent = t("colorPurple");
  if (halteSearchToggleBtn) {
    halteSearchToggleBtn.textContent = getLabel("haltSearch", "Halte zoeken");
    halteSearchToggleBtn.title = getLabel("haltSearch", "Halte zoeken");
    halteSearchToggleBtn.setAttribute("aria-label", getLabel("haltSearch", "Halte zoeken"));
  }
  const homeFavoritesTitleEl = document.getElementById("homeFavoritesTitle");
  const homeFavoritesSummaryEl = document.getElementById("homeFavoritesSummary");
  const homeFavoriteVehiclesTitleEl = document.getElementById("homeFavoriteVehiclesTitle");
  const homeFavoriteLinesTitleEl = document.getElementById("homeFavoriteLinesTitle");
  const homeFavoriteStopsTitleEl = document.getElementById("homeFavoriteStopsTitle");
  if (homeFavoritesTitleEl) homeFavoritesTitleEl.textContent = getLabel("homeFavoritesTitle", "Mijn favorieten");
  if (homeFavoritesSummaryEl) homeFavoritesSummaryEl.textContent = getLabel("widgetFavoriteSummary", "Je favoriete bussen en trams op één plek.");
  [
    ["settingsWidgetsTitle", "widgetsTitle", "Widgets op de startpagina"],
    ["showFavoriteWidgetLabel", "widgetFavorites", "Favoriete voertuigen"],
    ["showPhotoWidgetLabel", "widgetPhotos", "Voertuigen met foto"],
    ["photoWidgetChoiceLabel", "widgetChooseVehicles", "Voertuigen kiezen"],
    ["photoWidgetModalTitle", "widgetPhotoTitle", "Voertuigen in beeld"],
    ["photoWidgetSearchLabel", "widgetSearchLabel", "Voertuig met foto zoeken"],
    ["photoWidgetDoneBtn", "widgetDone", "Klaar"],
    ["homePhotoWidgetTitle", "widgetPhotoTitle", "Voertuigen in beeld"],
    ["homePhotoWidgetSummary", "widgetPhotoSummary", "Kies maximaal drie voertuigen met foto in de instellingen."]
  ].forEach(([id, key, fallback]) => {
    const element = document.getElementById(id);
    if (element) element.textContent = getLabel(key, fallback);
  });
  if (homeFavoriteVehiclesTitleEl) homeFavoriteVehiclesTitleEl.textContent = getLabel("favoriteVehicles", "Voertuigen");
  if (homeFavoriteLinesTitleEl) homeFavoriteLinesTitleEl.textContent = getLabel("favoriteLinesPage", "Favoriete lijnen");
  if (homeFavoriteStopsTitleEl) homeFavoriteStopsTitleEl.textContent = getLabel("favoriteStopsPage", "Favoriete haltes");
  if (haltSearchHelpEl) haltSearchHelpEl.textContent = getLabel("haltSearchHelp", "Zoek een halte op naam of haltecode.");
  const halteNearbyTitleEl = document.getElementById("halteNearbyTitle");
  const halteNearbyDescriptionEl = document.getElementById("halteNearbyDescription");
  if (halteNearbyTitleEl) halteNearbyTitleEl.textContent = getLabel("haltNearbyTitle", "Haltes in de buurt");
  if (halteNearbyDescriptionEl) halteNearbyDescriptionEl.textContent = getLabel("haltNearbyDescription", "Deel je locatie alleen wanneer je nabije haltes wilt zoeken.");
  if (halteNearbyBtnEl) halteNearbyBtnEl.textContent = getLabel("haltNearbyButton", "Gebruik mijn locatie");
  if (homeGtfsMapTitleEl) homeGtfsMapTitleEl.textContent = getLabel("homeGtfsMapTitle", "Realtime kaart");
  const homeMapErrorMessageEl = document.getElementById("homeGtfsMapErrorMessage");
  const homeMapRetryBtn = document.getElementById("homeGtfsMapRetryBtn");
  if (homeMapErrorMessageEl) homeMapErrorMessageEl.textContent = getLabel("homeMapUnavailable", "De realtime kaart is tijdelijk niet beschikbaar. Probeer het later opnieuw.");
  if (homeMapRetryBtn) homeMapRetryBtn.textContent = getLabel("offlineRetry", "Opnieuw proberen");
  if (homeGtfsMapSummaryEl) homeGtfsMapSummaryEl.remove();
  if (homeGtfsMapRefreshBtn) {
    const refreshLabel = getLabel("refresh", "Vernieuwen");
    homeGtfsMapRefreshBtn.setAttribute("aria-label", refreshLabel);
    homeGtfsMapRefreshBtn.title = refreshLabel;
  }
  if (homeGtfsMapEl) homeGtfsMapEl.setAttribute("aria-label", getLabel("homeGtfsMapAria", "Kaart met alle live GTFS-bussen"));
  if (homeGtfsMapStatusEl && !homeGtfsMapStarted) {
    homeGtfsMapStatusEl.textContent = getLabel("homeGtfsMapPrompt", "Klik op Vernieuwen om de live kaart te laden.");
  }
  renderFavorites();
  staticCardTitleEl.textContent = t("staticCard");
  realtimeCardTitleEl.textContent = t("realtimeCard");
  if (compareCardTitleEl) compareCardTitleEl.textContent = getLabel("compareTitle", "Vergelijking");
  if (compareCardSummaryEl && compareCardEl?.hidden) {
    compareCardSummaryEl.textContent = "";
    compareCardSummaryEl.hidden = true;
  }
  if (compareClearBtn) compareClearBtn.setAttribute("aria-label", getLabel("compareClose", "Vergelijking sluiten"));
  if (haltModuleTitleEl) haltModuleTitleEl.textContent = getLabel("haltSearch", "Halte zoeken");
  if (haltModuleDescriptionEl) haltModuleDescriptionEl.textContent = getLabel("haltSearchDescription", "Voer een haltecode of haltenaam in om een halte van De Lijn te zoeken.");
  if (haltecodeInputEl) haltecodeInputEl.placeholder = getLabel("haltCodePlaceholder", "Haltecode of naam");
  if (haltecodeSearchBtn) haltecodeSearchBtn.textContent = getLabel("haltSearchOpen", "Zoek halte");
  if (!haltecodeErrorEl?.hidden) {
    haltecodeErrorEl.textContent = getLabel("haltSearchInvalid", "Voer een haltecode of haltenaam in.");
  }
  if (lineSearchToggleBtn) {
    const lineSearchLabel = getLabel("lineSearch", "Lijn zoeken");
    lineSearchToggleBtn.textContent = lineSearchLabel;
    lineSearchToggleBtn.title = lineSearchLabel;
  }
  if (lineSearchTitleEl) lineSearchTitleEl.textContent = getLabel("lineSearch", "Lijn zoeken");
  updateDocumentTitle();
  if (lineSearchSummaryEl) lineSearchSummaryEl.textContent = getLabel("lineSearchSummary", "Zoek op lijnnummer, bestemming of lijncode.");
  if (lineSearchInputLabelEl) lineSearchInputLabelEl.textContent = getLabel("lineSearchInputLabel", "Lijnnummer, bestemming of lijncode");
  if (lineSearchInputEl) lineSearchInputEl.placeholder = getLabel("lineSearchPlaceholder", "Welke lijn zoek je?");
  if (lineSearchSubmitBtn) lineSearchSubmitBtn.textContent = getLabel("lineSearchSubmit", "Zoek lijn");
  if (lineSearchCloseBtn) lineSearchCloseBtn.setAttribute("aria-label", getLabel("close", "Sluiten"));
  if (lineSearchSuggestionsEl) {
    lineSearchSuggestionsEl.setAttribute(
      "aria-label",
      getLabel("lineSearchSuggestionsLabel", "Lijn- en haltesuggesties")
    );
  }
  if (!lineSearchResultsEl?.children.length) {
    setLineSearchStatus("");
  }
  if (vehiclePhotoPrevBtn) vehiclePhotoPrevBtn.setAttribute("aria-label", getLabel("photoPrevious", "Vorige foto"));
  if (vehiclePhotoNextBtn) vehiclePhotoNextBtn.setAttribute("aria-label", getLabel("photoNext", "Volgende foto"));
  if (vehiclePhotoFullscreenBtn) {
    vehiclePhotoFullscreenBtn.setAttribute("aria-label", getLabel("photoFullscreen", "Foto volledig scherm bekijken"));
    vehiclePhotoFullscreenBtn.title = getLabel("photoFullscreen", "Foto volledig scherm bekijken");
  }
  if (vehiclePhotoViewerEl) vehiclePhotoViewerEl.setAttribute("aria-label", getLabel("photoFullscreen", "Foto volledig scherm bekijken"));
  if (vehiclePhotoViewerCloseBtn) vehiclePhotoViewerCloseBtn.setAttribute("aria-label", getLabel("photoFullscreenClose", "Foto sluiten"));
  if (vehiclePhotoViewerPrevBtn) vehiclePhotoViewerPrevBtn.setAttribute("aria-label", getLabel("photoPrevious", "Vorige foto"));
  if (vehiclePhotoViewerNextBtn) vehiclePhotoViewerNextBtn.setAttribute("aria-label", getLabel("photoNext", "Volgende foto"));
  updateVehiclePhotoTexts();
  if (footerSocialsEl) footerSocialsEl.setAttribute("aria-label", t("footerSocials"));
  if (footerDonationLinkEl) footerDonationLinkEl.setAttribute("aria-label", getLabel("donationLabel", "Steun BUSBIB"));
  const footerDonationTextEl = document.getElementById("footerDonationText");
  if (footerDonationTextEl) footerDonationTextEl.textContent = getLabel("donationLabel", "Steun BUSBIB");
  if (footerReviewBtn) footerReviewBtn.textContent = getLabel("footerReview", "Feedback achterlaten");
  if (footerTermsBtn) footerTermsBtn.textContent = getLabel("footerTerms", "Gebruiksvoorwaarden");
  document.querySelectorAll("[data-footer-label]").forEach((button) => {
    const source = document.getElementById(button.getAttribute("data-footer-label"));
    if (source?.textContent) button.textContent = source.textContent;
  });
  const footerSloganEl = document.getElementById("footerSlogan");
  if (footerSloganEl) footerSloganEl.textContent = getLabel("footerSlogan", "Samen houden we elk voertuig in beeld.");
  const footerColExploreEl = document.getElementById("footerColExplore");
  if (footerColExploreEl) footerColExploreEl.textContent = getLabel("footerColExplore", "Ontdekken");
  const footerColHelpEl = document.getElementById("footerColHelp");
  if (footerColHelpEl) footerColHelpEl.textContent = getLabel("footerColHelp", "Meedoen");
  closeBtnEl.title = getLabel("back", "Terug");
  closeBtnEl.setAttribute("aria-label", getLabel("back", "Terug"));
  if (closeBtnTextEl) closeBtnTextEl.textContent = getLabel("back", "Terug");
  if (mobileVehicleCloseBtnEl) {
    const closeLabel = getLabel("close", "Sluiten");
    mobileVehicleCloseBtnEl.title = closeLabel;
    mobileVehicleCloseBtnEl.setAttribute("aria-label", closeLabel);
  }
  if (funnyModalTitleEl) funnyModalTitleEl.textContent = getLabel("funnyTitle", "Buswijsheid");
  if (funnyModalBodyEl) funnyModalBodyEl.textContent = getLabel("funnyBody", "De beste bussen komen van Mercedes-Benz.");
  if (funnyModalCloseBtn) funnyModalCloseBtn.textContent = getLabel("funnyClose", "Haha, oke");
  if (compareModalTitleEl) compareModalTitleEl.textContent = getLabel("compareModalTitle", "Voertuig vergelijken");
  if (compareModalSummaryEl) compareModalSummaryEl.textContent = getLabel("compareModalSummary", "Kies een tweede voertuig om naast de huidige bus te zetten.");
  if (compareFieldLabelEl) compareFieldLabelEl.textContent = getLabel("compareFieldLabel", "Voertuignummer of nummerplaat");
  if (compareVehicleInputEl) compareVehicleInputEl.placeholder = getLabel("compareFieldPlaceholder", "Bijvoorbeeld 5292");
  if (compareModalNoteEl) compareModalNoteEl.textContent = getLabel("compareModalNote", "De vergelijking toont vaste voertuiggegevens van beide bussen.");
  compareModalCloseBtn.setAttribute("aria-label", getLabel("close", "Sluiten"));
  compareModalCancelBtn.textContent = getLabel("cancel", "Annuleren");
  compareModalConfirmBtn.textContent = getLabel("compareConfirm", "Vergelijken");
  if (infoModalTitleEl) infoModalTitleEl.textContent = getLabel("infoTitle", "Site-info");
  if (infoModalSummaryEl) infoModalSummaryEl.textContent = getLabel("infoSummary", "Versie en laatste updates van de databronnen.");
  infoModalCloseBtn.setAttribute("aria-label", getLabel("close", "Sluiten"));
  infoModalOkBtn.textContent = getLabel("close", "Sluiten");
  if (resetSiteDataBtn) resetSiteDataBtn.textContent = getLabel("resetSiteData", "Reset website");
  applySettingsHintTranslations();
  if (installGuideTitleEl) installGuideTitleEl.textContent = getLabel("installGuideTitle", "Installeren op iPhone");
  if (installGuideSummaryEl) installGuideSummaryEl.textContent = getLabel("installGuideSummary", "Voeg BUSBIB toe aan je beginscherm via het deelmenu van Safari.");
  if (installGuideCloseBtn) installGuideCloseBtn.setAttribute("aria-label", getLabel("close", "Sluiten"));
  if (installGuideOkBtn) installGuideOkBtn.textContent = getLabel("close", "Sluiten");
  renderFirstRunCopy();
  if (appDialogTitleEl && appDialogModalEl?.hidden) appDialogTitleEl.textContent = getLabel("dialogInfoTitle", "Melding");
  if (appDialogCloseBtn) appDialogCloseBtn.setAttribute("aria-label", getLabel("close", "Sluiten"));
  if (appDialogCancelBtn) appDialogCancelBtn.textContent = getLabel("cancel", "Annuleren");
  if (appDialogConfirmBtn) appDialogConfirmBtn.textContent = getLabel("dialogOk", "OK");
  if (halteSearchCloseBtn) halteSearchCloseBtn.setAttribute("aria-label", getLabel("close", "Sluiten"));
  if (reviewModalTitleEl) reviewModalTitleEl.textContent = getLabel("footerReview", "Feedback achterlaten");
  if (reviewModalSummaryEl) reviewModalSummaryEl.textContent = getLabel("reviewSummary", "Laat weten wat beter kan of wat je goed vindt aan BUSBIB.");
  if (reviewModalCloseBtn) reviewModalCloseBtn.setAttribute("aria-label", getLabel("close", "Sluiten"));
  if (reviewModalDoneBtn) reviewModalDoneBtn.textContent = getLabel("close", "Sluiten");
  if (reviewFormFrameEl) {
    reviewFormFrameEl.title = getLabel("reviewFormTitle", "BUSBIB reviewformulier");
    reviewFormFrameEl.textContent = t("loading");
  }
  if (reportModalTitleEl) reportModalTitleEl.textContent = getLabel("reportModalTitle", "Voertuig melden");
  if (reportModalSummaryEl) reportModalSummaryEl.textContent = getLabel("reportModalSummary", "Meld een ontbrekend voertuig via het formulier hieronder.");
  if (reportModalCloseBtn) reportModalCloseBtn.setAttribute("aria-label", getLabel("close", "Sluiten"));
  if (reportModalDoneBtn) reportModalDoneBtn.textContent = getLabel("close", "Sluiten");
  if (reportFormFrameEl) {
    reportFormFrameEl.title = getLabel("reportFormTitle", "BUSBIB meldformulier");
    reportFormFrameEl.textContent = t("loading");
  }
  if (reportMobileLinkEl) reportMobileLinkEl.textContent = getLabel("reportMobileOpen", "Open meldformulier");
  if (photoUploadModalCloseBtn) photoUploadModalCloseBtn.setAttribute("aria-label", getLabel("close", "Sluiten"));
  if (termsModalTitleEl) termsModalTitleEl.textContent = getLabel("footerTerms", "Gebruiksvoorwaarden");
  if (termsModalSummaryEl) termsModalSummaryEl.textContent = getLabel("termsSummary", "Korte standaardvoorwaarden voor het gebruik van BUSBIB.");
  if (termsModalCloseBtn) termsModalCloseBtn.setAttribute("aria-label", getLabel("close", "Sluiten"));
  if (termsModalDoneBtn) termsModalDoneBtn.textContent = getLabel("close", "Sluiten");
  if (weatherModalTitleEl) weatherModalTitleEl.textContent = getLabel("weatherModalTitle", "Weer op locatie");
  if (weatherModalSummaryEl) weatherModalSummaryEl.textContent = getLabel("weatherModalSummary", "Actueel weer op de positie van het voertuig.");
  if (weatherModalCloseBtn) weatherModalCloseBtn.setAttribute("aria-label", getLabel("close", "Sluiten"));
  if (weatherModalDoneBtn) weatherModalDoneBtn.textContent = getLabel("close", "Sluiten");
  if (!weatherModalEl?.hidden && lastWeatherData && lastWeatherCoordinates) {
    renderWeatherModal(lastWeatherData, lastWeatherCoordinates.latitude, lastWeatherCoordinates.longitude);
  }
  if (!installGuideModalEl?.hidden) renderInstallGuideModalContent();
  if (!termsModalEl?.hidden) renderTermsModalContent();
  if (pageLoadingTextEl) pageLoadingTextEl.textContent = t("loading");
  lastUpdateEl.textContent = `${t("lastUpdate")}: -`;
  lastUpdateEl.hidden = true;
  if (!currentVehicleId) {
    renderRealtimeUnavailableState("", { withTracker: false });
    vasteDataEl.innerHTML = t("noneSelected");
    resetWeatherBlock();
  }
  updateFeedStatusText();
  updateFavoriteButtonState();
  if (compareVehicleId) renderComparison();
  if (!infoModalEl?.hidden) showInfoModal();
  if (realtimePausedByInactivity && currentVehicleId) {
    realtimeEl.textContent = t("idlePaused");
  }
  if (currentVehicleId) {
    toonVasteData(currentVehicleId);
    if (!realtimePausedByInactivity) {
      void updateRealtime(currentVehicleId);
    }
  }
}

function refreshVisibleLocalizedState() {
  updateHomeMapFilterOptions();
  updateVehiclePhotoTexts();
  if (compareVehicleId && !compareCardEl?.hidden) {
    renderComparison();
  }
  if (!weatherBlockEl?.hidden && lastWeatherData && lastWeatherCoordinates) {
    renderWeatherBlock(lastWeatherData, lastWeatherCoordinates.latitude, lastWeatherCoordinates.longitude);
  }
  if (!photoUploadModalEl?.hidden) {
    updatePhotoUploadCopy(currentPhotoVehicleId);
  }
  if (!halteSearchModalEl?.hidden) {
    const currentQuery = (haltecodeInputEl?.value || "").trim();
    if (currentQuery) {
      void updateHalteSuggestions();
    } else if (!haltSearchResultsListEl?.hidden) {
      clearHalteSearchResults();
    }
  }
  if (currentVehicleId) {
    toonVasteData(currentVehicleId);
    if (!realtimePausedByInactivity) {
      void updateRealtime(currentVehicleId);
    }
  }
}

function setHalteStatus(message = "") {
  if (!haltecodeErrorEl) return;
  haltecodeErrorEl.hidden = !message;
  haltecodeErrorEl.textContent = message;
}

function clearHalteSearchResults() {
  if (!haltSearchResultsListEl) return;
  haltSearchResultsListEl.innerHTML = "";
  haltSearchResultsListEl.hidden = true;
}

function getGroupedHalteBaseName(rawName = "") {
  const value = cleanText(rawName);
  if (!value) return "";
  return value
    .replace(/\s*[-,]?\s*perron\s+[a-z0-9]+$/i, "")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeHalteCode(value = "") {
  return String(value || "").replace(/\D+/g, "");
}

function isValidHalteCode(value = "") {
  return HALTE_CODE_REGEX.test(normalizeHalteCode(value));
}

function getHalteRealtimeLink(codes = []) {
  const normalizedCodes = [...new Set(
    (Array.isArray(codes) ? codes : [codes])
      .map((code) => normalizeHalteCode(code))
      .filter((code) => isValidHalteCode(code))
  )];
  if (!normalizedCodes.length) return "";
  return `https://www.delijn.be/realtime/${normalizedCodes.join("+")}/20`;
}

function getProvinceForHalteCode(code = "") {
  const firstDigit = String(code || "").trim().charAt(0);
  if (firstDigit === "1") return getLabel("provinceAntwerp", "Antwerpen");
  if (firstDigit === "2") return getLabel("provinceEastFlanders", "Oost-Vlaanderen");
  if (firstDigit === "3") return getLabel("provinceFlemishBrabant", "Vlaams-Brabant");
  if (firstDigit === "4") return getLabel("provinceLimburg", "Limburg");
  if (firstDigit === "5") return getLabel("provinceWestFlanders", "West-Vlaanderen");
  return "";
}

function renderHalteSearchResults(haltes = []) {
  if (!ensureHalteSuggestionList()) return;
  haltSearchResultsListEl.innerHTML = "";
  haltSearchResultsListEl.hidden = haltes.length === 0;
  if (!haltes.length) return;

  haltes.forEach((halte) => {
    const halteCodes = Array.isArray(halte?.haltenummers)
      ? halte.haltenummers
      : [String(halte?.haltenummer || "").trim()];
    const validCodes = [...new Set(halteCodes.map((code) => normalizeHalteCode(code)).filter((code) => isValidHalteCode(code)))];
    if (!validCodes.length) return;

    const primaryCode = validCodes[0];
    const omschrijving = String(halte?.omschrijvingLang || halte?.omschrijving || primaryCode).trim();
    const provincie = getProvinceForHalteCode(primaryCode);
    const isFavorite = favoriteStops.some((favorite) => favorite.id === primaryCode);
    const item = document.createElement("li");
    item.className = "vehicle-suggestion-item halte-suggestion-item";
    item.innerHTML = `
      <span class="halte-suggestion-copy">
        <span class="vehicle-suggestion-primary">${escapeHtml(omschrijving)}</span>
        <span class="vehicle-suggestion-secondary">${escapeHtml(provincie || getLabel("unknownProvince", "Onbekende provincie"))}</span>
      </span>
      <button class="btn transit-share-btn" type="button" data-share-stop>${escapeHtml(getLabel("shareLink", "Delen"))}</button>
      <button class="favorite-stop-toggle${isFavorite ? " is-favorite" : ""}" type="button" data-halte-favorite-toggle aria-pressed="${String(isFavorite)}" aria-label="${escapeHtml(isFavorite ? t("favoriteRemove") : t("favoriteAdd"))}">${isFavorite ? "★" : "☆"}</button>
    `;
    item.addEventListener("mousedown", (event) => {
      event.preventDefault();
    });
    item.addEventListener("click", () => {
      if (haltecodeInputEl) haltecodeInputEl.value = omschrijving;
      openHalteRealtime(validCodes);
    });
    item.querySelector("[data-halte-favorite-toggle]")?.addEventListener("click", (event) => {
      event.stopPropagation();
      toggleStopFavorite({ codes: validCodes, name: omschrijving });
      renderHalteSearchResults(haltes);
    });
    item.querySelector("[data-share-stop]")?.addEventListener("click", (event) => {
      event.stopPropagation();
      void shareTransitLink("stop", primaryCode);
    });
    haltSearchResultsListEl.appendChild(item);
  });

  haltSearchResultsListEl.hidden = haltSearchResultsListEl.childElementCount === 0;
  if (!haltSearchResultsListEl.hidden) positionSuggestionList(haltSearchResultsListEl, haltecodeInputEl);
}

async function shareTransitLink(type, id) {
  const url = new URL(type === "line" ? "/line" : "/stop", window.location.origin);
  url.searchParams.set(type === "line" ? "route" : "stop", id);
  try {
    if (navigator.share) {
      await navigator.share({ title: document.title, url: url.href });
      return;
    }
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(url.href);
      await showAppAlert(getLabel("shareCopied", "De link is gekopieerd."));
      return;
    }
  } catch (error) {
    if (error?.name === "AbortError") return;
    console.warn("Link delen mislukt", error);
  }
  await showAppAlert(`${getLabel("shareCopyManually", "Kopieer deze link:")} ${url.href}`);
}

async function updateHalteSuggestions() {
  const zoekTerm = (haltecodeInputEl?.value || "").trim();
  const requestToken = ++halteSearchRequestToken;
  const normalizedCodeQuery = normalizeHalteCode(zoekTerm);

  if (!zoekTerm) {
    setHalteStatus("");
    clearHalteSearchResults();
    return;
  }

  if (isValidHalteCode(normalizedCodeQuery)) {
    setHalteStatus("");
    clearHalteSearchResults();
    return;
  }

  try {
    const haltes = await searchHaltesLocal(zoekTerm);
    if (requestToken !== halteSearchRequestToken) return;
    renderHalteSearchResults(haltes);
    setHalteStatus(haltes.length ? "" : getLabel("haltSearchNoResults", "Geen haltes gevonden."));
  } catch (error) {
    if (requestToken !== halteSearchRequestToken) return;
    console.error("Haltesuggesties laden mislukt", error);
    clearHalteSearchResults();
    setHalteStatus("");
  }
}

function buildHalteSearchIndex() {
  halteSearchIndex = Array.isArray(stops)
    ? stops.map((stop) => {
        const stopCode = cleanText(stop?.stop_code || stop?.stop_id);
        const stopName = cleanText(stop?.stop_name) || stopCode;
        const municipality = cleanText(stop?.stop_desc);
        const normalizedCode = normalizeSearchText(stopCode);
        const normalizedName = normalizeSearchText(stopName);
        const normalizedDesc = normalizeSearchText(municipality);
        const combined = `${normalizedName} ${normalizedDesc}`.trim();
        return {
          stop,
          stopCode,
          stopName,
          municipality,
          normalizedCode,
          normalizedName,
          normalizedDesc,
          combined,
          groupName: getGroupedHalteBaseName(stopName) || stopName
        };
      })
    : [];
  halteSearchCache.clear();
}

function ensureHalteSearchIndex() {
  if (!Array.isArray(stops)) {
    halteSearchIndex = [];
    halteSearchCache.clear();
    return [];
  }
  if (!Array.isArray(halteSearchIndex) || halteSearchIndex.length !== stops.length) {
    buildHalteSearchIndex();
  }
  return halteSearchIndex;
}

function scoreIndexedHalteMatch(entry, normalizedQuery) {
  if (!entry) return Number.POSITIVE_INFINITY;
  if (!entry.normalizedCode && !entry.normalizedName && !entry.normalizedDesc) return Number.POSITIVE_INFINITY;
  if (entry.normalizedCode === normalizedQuery) return 0;
  if (entry.normalizedName === normalizedQuery) return 1;
  if (entry.combined === normalizedQuery) return 2;
  if (entry.normalizedCode.startsWith(normalizedQuery)) return 3;
  if (entry.normalizedName.startsWith(normalizedQuery)) return 4;
  if (entry.combined.startsWith(normalizedQuery)) return 5;
  if (entry.normalizedCode.includes(normalizedQuery)) return 6;
  if (entry.normalizedName.includes(normalizedQuery)) return 7;
  if (entry.combined.includes(normalizedQuery)) return 8;
  return Number.POSITIVE_INFINITY;
}

async function searchHaltesLocal(zoekTerm) {
  await laadStops();
  const normalizedQuery = normalizeSearchText(zoekTerm);
  if (!normalizedQuery) return [];
  if (halteSearchCache.has(normalizedQuery)) {
    return halteSearchCache.get(normalizedQuery).map((halte) => ({
      ...halte,
      haltenummers: [...halte.haltenummers]
    }));
  }

  const searchIndex = ensureHalteSearchIndex();
  const groupedMatches = new Map();

  searchIndex
    .map((entry) => ({
      ...entry,
      score: scoreIndexedHalteMatch(entry, normalizedQuery)
    }))
    .filter(({ stopCode, score }) => HALTE_CODE_REGEX.test(stopCode) && Number.isFinite(score))
    .sort((a, b) => {
      if (a.score !== b.score) return a.score - b.score;
      return a.stopName.localeCompare(b.stopName, "nl");
    })
    .forEach(({ stopCode, score, groupName, municipality }) => {
      const groupKey = `${normalizeSearchText(groupName)}|${normalizeSearchText(municipality)}`;

      if (!groupedMatches.has(groupKey)) {
        groupedMatches.set(groupKey, {
          haltenummers: [],
          omschrijving: groupName,
          omschrijvingLang: groupName,
          omschrijvingGemeente: municipality,
          score
        });
      }

      const group = groupedMatches.get(groupKey);
      if (!group.haltenummers.includes(stopCode)) {
        group.haltenummers.push(stopCode);
      }
      if (score < group.score) {
        group.score = score;
      }
    });

  const results = Array.from(groupedMatches.values())
    .sort((a, b) => {
      if (a.score !== b.score) return a.score - b.score;
      return a.omschrijving.localeCompare(b.omschrijving, "nl");
    })
    .slice(0, HALTE_SEARCH_LIMIT);

  halteSearchCache.set(normalizedQuery, results.map((halte) => ({
    ...halte,
    haltenummers: [...halte.haltenummers]
  })));

  return results;
}

function openHalteRealtime(codeOverride = "") {
  const haltecodes = Array.isArray(codeOverride)
    ? codeOverride
    : [(codeOverride || haltecodeInputEl?.value || "").trim()];
  const validCodes = [...new Set(haltecodes.map((code) => normalizeHalteCode(code)).filter((code) => isValidHalteCode(code)))];
  if (!validCodes.length) {
    setHalteStatus(getLabel("haltSearchInvalid", "Voer een haltecode of haltenaam in."));
    clearHalteSearchResults();
    if (navigator.vibrate) navigator.vibrate(160);
    return false;
  }

  halteSearchRequestToken += 1;
  setHalteStatus("");
  clearHalteSearchResults();
  hideHalteSearchModal();
  return openExternalUrl(getHalteRealtimeLink(validCodes), { forceSameTab: true });
}

async function searchHaltes() {
  const zoekTerm = (haltecodeInputEl?.value || "").trim();
  const normalizedCodeQuery = normalizeHalteCode(zoekTerm);
  if (!zoekTerm) {
    setHalteStatus(getLabel("haltSearchInvalid", "Voer een haltecode of haltenaam in."));
    clearHalteSearchResults();
    if (navigator.vibrate) navigator.vibrate(160);
    return;
  }

  if (isValidHalteCode(normalizedCodeQuery)) {
    if (haltecodeInputEl) haltecodeInputEl.value = normalizedCodeQuery;
    try {
      const haltes = await searchHaltesLocal(normalizedCodeQuery);
      const exactMatches = haltes.filter((halte) =>
        (halte?.haltenummers || []).some((code) => normalizeHalteCode(code) === normalizedCodeQuery)
      );
      if (exactMatches.length) {
        renderHalteSearchResults(exactMatches);
        setHalteStatus("");
        return;
      }
    } catch (error) {
      console.warn("Haltecode lokaal opzoeken mislukt", error);
    }
    openHalteRealtime(normalizedCodeQuery);
    return;
  }

  const requestToken = ++halteSearchRequestToken;
  setHalteStatus(getLabel("haltSearchLoading", "Haltes worden gezocht…"));
  clearHalteSearchResults();

  try {
    const haltes = await searchHaltesLocal(zoekTerm);
    if (requestToken !== halteSearchRequestToken) return;
    renderHalteSearchResults(haltes);
    if (!haltes.length) {
      setHalteStatus(getLabel("haltSearchNoResults", "Geen haltes gevonden."));
      if (navigator.vibrate) navigator.vibrate(120);
      return;
    }

    setHalteStatus("");
  } catch (error) {
    if (requestToken !== halteSearchRequestToken) return;
    console.error("Haltezoekopdracht mislukt", error);
    clearHalteSearchResults();
    setHalteStatus(getLabel("haltSearchFailed", "Haltes konden niet worden opgehaald."));
    if (navigator.vibrate) navigator.vibrate(160);
  }
}

function getStopDistanceMeters(latitudeA, longitudeA, latitudeB, longitudeB) {
  const toRadians = (degrees) => degrees * Math.PI / 180;
  const latitudeDelta = toRadians(latitudeB - latitudeA);
  const longitudeDelta = toRadians(longitudeB - longitudeA);
  const haversine =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(toRadians(latitudeA)) *
      Math.cos(toRadians(latitudeB)) *
      Math.sin(longitudeDelta / 2) ** 2;
  return 6371000 * 2 * Math.asin(Math.min(1, Math.sqrt(haversine)));
}

function getNearbyStopGroups(latitude, longitude) {
  const groups = new Map();
  stops.forEach((stop) => {
    const code = cleanText(stop?.stop_code || stop?.stop_id);
    const stopId = cleanText(stop?.stop_id);
    const stopLatitude = Number(stop?.stop_lat);
    const stopLongitude = Number(stop?.stop_lon);
    if (
      !isValidHalteCode(code) ||
      !stopId ||
      !Number.isFinite(stopLatitude) ||
      !Number.isFinite(stopLongitude) ||
      (cleanText(stop?.location_type) && cleanText(stop.location_type) !== "0")
    ) return;

    const stopName = getGroupedHalteBaseName(cleanText(stop?.stop_name)) || code;
    const municipality = cleanText(stop?.stop_desc);
    const groupKey = `${normalizeSearchText(stopName)}|${normalizeSearchText(municipality)}`;
    const distanceMeters = getStopDistanceMeters(latitude, longitude, stopLatitude, stopLongitude);
    let group = groups.get(groupKey);
    if (!group) {
      group = {
        name: stopName,
        municipality,
        latitude: stopLatitude,
        longitude: stopLongitude,
        distanceMeters,
        codes: [],
        stopIds: []
      };
      groups.set(groupKey, group);
    }
    if (!group.codes.includes(code)) group.codes.push(code);
    if (!group.stopIds.includes(stopId)) group.stopIds.push(stopId);
    if (distanceMeters < group.distanceMeters) {
      group.distanceMeters = distanceMeters;
      group.latitude = stopLatitude;
      group.longitude = stopLongitude;
    }
  });

  return [...groups.values()]
    .filter((stop) => stop.distanceMeters <= 2500)
    .sort((left, right) => left.distanceMeters - right.distanceMeters)
    .slice(0, 15);
}

function getNearbyStopDepartures(stop, derivedData) {
  if (!derivedData) return [];
  const stopKeys = new Set([
    ...stop.stopIds,
    ...stop.codes
  ].map(normalizeLookup).filter(Boolean));
  const now = Date.now();
  const departures = [];

  derivedData.entities.forEach((entity) => {
    const tripUpdate = getEntityTripUpdatePayload(entity);
    const updates = tripUpdate?.stopTimeUpdate || tripUpdate?.stop_time_update;
    if (!Array.isArray(updates)) return;
    const descriptor = extractTripDescriptor(tripUpdate);
    const tripId = descriptor.tripId;
    const staticTrip = tripsById.get(normalize(tripId));
    const routeId = descriptor.routeId || cleanText(staticTrip?.route_id);
    const route = routesById.get(normalize(routeId));
    const vehicleId = getVehicleIdFromTripUpdate(tripUpdate);

    updates.forEach((update) => {
      const stopId = cleanText(update?.stopId || update?.stop_id || update?.assignedStopId || update?.assigned_stop_id);
      if (!stopKeys.has(normalizeLookup(stopId))) return;
      const timestamp = [update?.departure, update?.arrival]
        .map((timeEvent) => normalizeRealtimeTimestamp(timeEvent?.time ?? timeEvent?.timestamp))
        .find((eventTimestamp) => Number.isFinite(eventTimestamp));
      if (!Number.isFinite(timestamp) || timestamp < now - 120000 || timestamp > now + 90 * 60 * 1000) return;

      departures.push({
        timestamp,
        route,
        routeName: cleanText(route?.route_short_name || descriptor.routeShortName),
        destination: cleanText(descriptor.headsign || getTripUpdateDestination(tripUpdate)),
        vehicleId,
        tripId
      });
    });
  });

  const seen = new Set();
  return departures
    .sort((left, right) => left.timestamp - right.timestamp)
    .filter((departure) => {
      const key = `${departure.vehicleId}|${departure.routeName}|${departure.timestamp}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, 3);
}

function renderNearbyStops(nearbyStops, derivedData) {
  if (!halteNearbyResultsEl) return;
  halteNearbyResultsEl._nearbyStops = nearbyStops;
  if (!nearbyStops.length) {
    halteNearbyResultsEl.innerHTML = `<p class="halte-nearby-empty">${escapeHtml(getLabel("haltNearbyNone", "Geen haltes gevonden binnen 2,5 km."))}</p>`;
    return;
  }

  halteNearbyResultsEl.innerHTML = nearbyStops.map((stop, index) => {
    const arrivals = getNearbyStopDepartures(stop, derivedData);
    const isFavorite = favoriteStops.some((favorite) => favorite.id === stop.codes[0]);
    const arrivalMarkup = arrivals.length
      ? `<ul class="halte-departure-list">${arrivals.map((arrival) => {
          const vehicle = arrival.vehicleId ? findBusById(arrival.vehicleId) : null;
          const vehicleName = arrival.vehicleId
            ? getVehicleDisplayId(vehicle || arrival.vehicleId)
            : "";
          const vehicleLabel = vehicle?.Voertuigsoort === "tram"
            ? getLabel("lineSearchTram", "Tram {vehicle}")
            : getLabel("lineSearchVehicle", "Bus {vehicle}");
          const detail = [arrival.destination, vehicleName ? vehicleLabel.replace("{vehicle}", vehicleName) : ""]
            .filter(Boolean)
            .join(" · ");
          return `<li class="halte-departure"><time datetime="${new Date(arrival.timestamp).toISOString()}">${escapeHtml(formatTimeForUi(new Date(arrival.timestamp), { hour: "2-digit", minute: "2-digit" }))}</time>${arrival.route ? getLineSearchBadgeMarkup(arrival.route, "halte-departure-line") : `<span class="halte-departure-line">${escapeHtml(arrival.routeName || "—")}</span>`}<span class="halte-departure-copy">${escapeHtml(detail || getLabel("haltNearbyRealtime", "Realtime vertrek"))}</span></li>`;
        }).join("")}</ul>`
      : `<p class="halte-nearby-no-departures">${escapeHtml(derivedData ? getLabel("haltNearbyNoDepartures", "Geen actuele vertrekken bekend.") : getLabel("haltNearbyUnavailable", "Realtime vertrekken zijn tijdelijk niet beschikbaar."))}</p>`;
    return `<article class="halte-nearby-stop"><div class="halte-nearby-stop-head"><div class="halte-nearby-stop-copy"><h5>${escapeHtml(stop.name)}</h5><p>${escapeHtml(stop.municipality)}</p><span>${escapeHtml(getLabel("haltNearbyDistance", "{distance} m").replace("{distance}", String(Math.round(stop.distanceMeters))))}</span></div><button class="favorite-stop-toggle${isFavorite ? " is-favorite" : ""}" type="button" data-nearby-favorite="${index}" aria-pressed="${String(isFavorite)}" aria-label="${escapeHtml(isFavorite ? t("favoriteRemove") : t("favoriteAdd"))}">${isFavorite ? "★" : "☆"}</button></div><div class="halte-nearby-stop-actions"><button class="halte-nearby-open" type="button" data-nearby-open="${index}">${escapeHtml(getLabel("haltNearbyShow", "Bekijk halte"))}</button></div>${arrivalMarkup}</article>`;
  }).join("");

}

function setNearbyStopStatus(message, isError = false) {
  if (!halteNearbyStatusEl) return;
  halteNearbyStatusEl.textContent = message;
  halteNearbyStatusEl.classList.toggle("is-error", isError);
}

function getCurrentBrowserPosition() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error("unsupported"));
      return;
    }
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: false,
      maximumAge: 60000,
      timeout: 12000
    });
  });
}

async function findNearbyStops() {
  if (!halteNearbyBtnEl || !halteNearbyResultsEl) return;
  const requestToken = ++nearbyStopsRequestToken;
  halteNearbyBtnEl.disabled = true;
  setNearbyStopStatus(getLabel("haltNearbyLoading", "Je locatie en haltes worden opgehaald…"));
  halteNearbyResultsEl.replaceChildren();

  try {
    const position = await getCurrentBrowserPosition();
    const { latitude, longitude } = position.coords;
    await Promise.all([laadStops(), laadRoutes(), laadTrips()]);
    if (requestToken !== nearbyStopsRequestToken) return;
    if (!stops.length) throw new Error("De halteset is leeg of niet beschikbaar.");

    const nearbyStops = getNearbyStopGroups(latitude, longitude);
    let derivedData = null;
    let realtimeUnavailable = false;
    try {
      const realtimeData = await fetchRealtimeFeed({ force: true });
      derivedData = getRealtimeFeedDerivedData(realtimeData);
    } catch (error) {
      console.warn("Realtime vertrekken voor nabije haltes laden mislukt", error);
      realtimeUnavailable = true;
    }
    if (requestToken !== nearbyStopsRequestToken) return;
    renderNearbyStops(nearbyStops, derivedData);
    setNearbyStopStatus(
      !nearbyStops.length
        ? getLabel("haltNearbyNone", "Geen haltes gevonden binnen 2,5 km.")
        : realtimeUnavailable
          ? getLabel("haltNearbyRealtimeError", "Haltes gevonden, maar realtime vertrekken zijn niet beschikbaar.")
          : getLabel("haltNearbyFound", "{count} nabije haltes gevonden.").replace("{count}", String(nearbyStops.length)),
      realtimeUnavailable
    );
  } catch (error) {
    if (requestToken !== nearbyStopsRequestToken) return;
    const message = error?.message === "unsupported"
      ? getLabel("haltNearbyUnsupported", "Locatie delen wordt niet ondersteund door deze browser.")
      : error?.code === 1
        ? getLabel("haltNearbyDenied", "Locatietoegang geweigerd. Je kunt haltes ook hierboven op naam zoeken.")
        : error?.code === 3
          ? getLabel("haltNearbyTimeout", "Locatie bepalen duurde te lang. Probeer het opnieuw.")
          : error?.code === 2
            ? getLabel("haltNearbyPositionError", "Je locatie kon niet worden bepaald. Controleer je toestelinstellingen.")
            : getLabel("haltNearbyFailed", "Nabije haltes konden niet worden geladen. Probeer het later opnieuw.");
    if (error?.code == null) {
      console.error("Nabije haltes laden mislukt", error);
    }
    setNearbyStopStatus(message, true);
    halteNearbyResultsEl.replaceChildren();
  } finally {
    if (requestToken === nearbyStopsRequestToken) halteNearbyBtnEl.disabled = false;
  }
}

function updateFeedStatusText() {
  if (!feedStatusEl) return;
  if (!feedEndDateValue) {
    feedStatusEl.hidden = true;
    feedStatusEl.textContent = "";
    return;
  }

  const formattedDate = formatDateForUi(feedEndDateValue, {
    day: "numeric",
    month: "long",
    year: "numeric"
  });

  const templateRaw = t("feedCurrentUntil");
  const template = templateRaw === "feedCurrentUntil" ? "Data actueel tot {date}." : templateRaw;
  feedStatusEl.textContent = template.includes("{date}")
    ? template.replace("{date}", formattedDate)
    : `${template} ${formattedDate}`;
  feedStatusEl.hidden = false;
}

async function loadFeedStatus() {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/feed_info.txt`, { cache: "no-store" });
    const text = await res.text();
    const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    if (lines.length < 2) throw new Error("feed_info bevat te weinig regels");

    const headers = parseCSVLine(lines[0]);
    const values = parseCSVLine(lines[1]);
    const index = headers.indexOf("feed_end_date");
    if (index < 0) throw new Error("feed_end_date niet gevonden");

    feedEndDateValue = (values[index] || "").trim();
  } catch (e) {
    console.warn("feed_info laden mislukt", e);
    feedEndDateValue = "";
  }

  updateFeedStatusText();
}

function setFavoritesPanel(open) {
  const isMenuRoute = isMenuLikeView(getRouteStateFromLocation().view);
  const wasMobileMenuOverlay = interactiveOverlayStack.includes(favoritesBackdropEl);
  syncFavoritesMenuPlacement();
  favoritesPanelOpen = !!open || isMenuRoute;
  if (favoritesBackdropEl) {
    if (!favoritesPanelOpen && favoritesBackdropEl.contains(document.activeElement)) document.activeElement.blur();
    favoritesBackdropEl.hidden = !favoritesPanelOpen;
    favoritesBackdropEl.setAttribute("aria-hidden", String(!favoritesPanelOpen));
    if (isMobileMenuOverlay() && favoritesPanelOpen) {
      favoritesBackdropEl.setAttribute("role", "dialog");
      favoritesBackdropEl.setAttribute("aria-modal", "true");
    } else {
      favoritesBackdropEl.removeAttribute("role");
      favoritesBackdropEl.removeAttribute("aria-modal");
    }
  }
  if (favoritesPanelEl) {
    favoritesPanelEl.hidden = !favoritesPanelOpen;
    favoritesPanelEl.setAttribute("aria-hidden", String(!favoritesPanelOpen));
  }
  favoritesToggleBtn?.setAttribute("aria-expanded", String(favoritesPanelOpen));
  navMoreBtn?.setAttribute("aria-expanded", String(favoritesPanelOpen));
  favoritesToggleBtn?.classList.toggle("active", favoritesPanelOpen);
  navMoreBtn?.classList.toggle("active", favoritesPanelOpen);
  if (favoritesPanelEl && "inert" in favoritesPanelEl) {
    favoritesPanelEl.inert = !favoritesPanelOpen;
  }
  if (isMobileMenuOverlay() && favoritesPanelOpen) {
    pushInteractiveOverlay(favoritesBackdropEl);
  } else {
    removeInteractiveOverlay(favoritesBackdropEl);
  }
  syncInteractiveOverlayState();
  if (!wasMobileMenuOverlay && isMobileMenuOverlay() && favoritesPanelOpen) {
    window.requestAnimationFrame(() => focusInteractiveOverlay(favoritesBackdropEl, favoritesPanelCloseBtn));
  }
}

function showFunnyModal() {
  openOverlayModal(funnyModalEl, { focusTarget: funnyModalCloseBtn });
}

function hideFunnyModal() {
  closeOverlayModal(funnyModalEl);
}

function closeInteractiveOverlay(overlayEl) {
  if (!overlayEl || !isOverlayOpen(overlayEl)) return false;
  if (overlayEl === favoritesBackdropEl) {
    if (isMenuLikeView(getRouteStateFromLocation().view)) goBackFromRoutePage();
    else setFavoritesPanel(false);
    return true;
  }
  if (overlayEl === halteSearchModalEl) {
    hideHalteSearchModal();
    return true;
  }
  if (overlayEl === lineSearchModalEl) {
    hideLineSearchModal();
    return true;
  }
  if (overlayEl === reviewModalEl) {
    hideReviewModal();
    return true;
  }
  if (overlayEl === reportModalEl) {
    hideReportModal();
    return true;
  }
  if (overlayEl === photoUploadModalEl) {
    hidePhotoUploadModal();
    return true;
  }
  if (overlayEl === vehiclePhotoViewerEl) {
    hideVehiclePhotoViewer();
    return true;
  }
  if (overlayEl === termsModalEl) {
    hideTermsModal();
    return true;
  }
  if (overlayEl === weatherModalEl) {
    hideWeatherModal();
    return true;
  }
  if (overlayEl && overlayEl.id === "photoWidgetModal") {
    closeOverlayModal(overlayEl);
    return true;
  }
  if (overlayEl === infoModalEl) {
    hideInfoModal();
    return true;
  }
  if (overlayEl === installGuideModalEl) {
    hideInstallGuideModal();
    return true;
  }
  if (overlayEl === firstRunModalEl) {
    return false;
  }
  if (overlayEl === appDialogModalEl) {
    closeAppDialog(false);
    return true;
  }
  if (overlayEl === compareCardEl) {
    clearComparison();
    return true;
  }
  if (overlayEl === compareModalEl) {
    hideCompareModal();
    return true;
  }
  if (overlayEl === funnyModalEl) {
    hideFunnyModal();
    return true;
  }
  closeOverlayModal(overlayEl);
  return true;
}

function closeTopInteractiveOverlay() {
  return closeInteractiveOverlay(getTopInteractiveOverlay());
}

window.__BB_HAS_ACTIVE_OVERLAY__ = () => !!getTopInteractiveOverlay();
window.__BB_CLOSE_TOP_OVERLAY__ = () => closeTopInteractiveOverlay();
window.__BB_CLOSE_ACTIVE_VIEW__ = () => false;

function trapInteractiveOverlayFocus(event, overlayEl) {
  if (!overlayEl || event.key !== "Tab") return false;
  const focusableElements = getInteractiveOverlayFocusableElements(overlayEl);
  const scopeEl = getInteractiveOverlayFocusScope(overlayEl);
  if (!(scopeEl instanceof HTMLElement)) return false;
  if (!focusableElements.length) {
    event.preventDefault();
    focusInteractiveOverlay(overlayEl);
    return true;
  }
  const firstFocusableEl = focusableElements[0];
  const lastFocusableEl = focusableElements[focusableElements.length - 1];
  const activeEl = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const isInsideOverlay = !!activeEl && (activeEl === scopeEl || scopeEl.contains(activeEl));
  if (!isInsideOverlay) {
    event.preventDefault();
    focusInteractiveOverlay(overlayEl, event.shiftKey ? lastFocusableEl : firstFocusableEl);
    return true;
  }
  if (event.shiftKey && activeEl === firstFocusableEl) {
    event.preventDefault();
    lastFocusableEl.focus({ preventScroll: true });
    return true;
  }
  if (!event.shiftKey && activeEl === lastFocusableEl) {
    event.preventDefault();
    firstFocusableEl.focus({ preventScroll: true });
    return true;
  }
  return false;
}

function triggerDirectDownload(url, fileName) {
  const downloadLink = document.createElement("a");
  downloadLink.href = url;
  downloadLink.download = fileName;
  downloadLink.rel = "noopener";
  downloadLink.style.display = "none";
  document.body.appendChild(downloadLink);
  downloadLink.click();
  downloadLink.remove();
}

async function confirmAndStartDownload(options = {}) {
  const {
    downloadType = "bestand",
    fileLabel = "",
    onConfirm = null
  } = options;
  const readableLabel = fileLabel || downloadType;
  const confirmed = await showAppConfirm(
    getLabel(
      `confirm${downloadType.charAt(0).toUpperCase()}${downloadType.slice(1)}Download`,
      `Download ${readableLabel} nu naar dit toestel?`
    ),
    {
      title: getLabel("dialogConfirmTitle", "Bevestiging"),
      confirmLabel: getLabel("dialogOk", "OK")
    }
  );
  if (!confirmed) return false;
  if (typeof onConfirm === "function") onConfirm();
  return true;
}

// Python-script downloaden als echt bestand (BUSBIB.py), ook op een voorbeeldadres van Cloudflare.
async function startPythonDownload() {
  const localUrl = "/downloads/BUSBIB.py";
  try {
    const response = await fetch(localUrl, { cache: "no-cache" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const blob = new Blob([await response.arrayBuffer()], { type: "text/x-python" });
    const objectUrl = URL.createObjectURL(blob);
    triggerDirectDownload(objectUrl, "BUSBIB.py");
    setTimeout(() => URL.revokeObjectURL(objectUrl), 4000);
  } catch (_) {
    triggerDirectDownload(localUrl, "BUSBIB.py");
  }
  showStatusBanner({ id: "python", tone: "ok", text: getLabel("pythonDownloadStarted", "De download van BUSBIB.py is gestart."), timeout: 3500 });
}

// Het Python-script werkt enkel op een computer: op gsm en tablet de knop niet tonen.
(function hidePythonOnMobile() {
  const ua = navigator.userAgent || "";
  const mobile = /Android|iPhone|iPad|iPod|Mobile|Silk|Kindle/i.test(ua) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(ua)) || navigator.userAgentData?.mobile === true;
  if (mobile) document.documentElement.classList.add("bb-is-mobile");
})();

async function resetSiteData() {
  if (!(await showAppConfirm(
    getLabel("resetSiteDataConfirm", "Alles van BUSBIB op dit toestel resetten?"),
    {
      title: getLabel("dialogConfirmTitle", "Bevestiging"),
      confirmLabel: getLabel("dialogOk", "OK")
    }
  ))) return;

  try {
    localStorage.removeItem(FAVORITES_KEY);
    localStorage.removeItem(FAVORITE_LINES_KEY);
    localStorage.removeItem(FAVORITE_STOPS_KEY);
    localStorage.removeItem(SETTINGS_KEY);
  } catch (_) {
    // Storage is optional.
  }

  favorites = [];
  favoriteLines = [];
  favoriteStops = [];
  renderFavorites();
  hasStoredSettings = false;
  settings = createDefaultSettings(DEFAULT_LANG);
  window.settings = settings;

  try {
    if ("caches" in window) {
      const cacheKeys = await caches.keys();
      await Promise.all(cacheKeys.map((key) => caches.delete(key)));
    }
  } catch (_) {
    // Cache cleanup is best effort.
  }

  try {
    if ("serviceWorker" in navigator) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(registrations.map((registration) => registration.unregister()));
    }
  } catch (_) {
    // Service worker cleanup is best effort.
  }

  window.location.replace(window.location.pathname);
}

function loadFavorites() {
  try {
    if (!window.localStorage) {
      favorites = [];
      return;
    }
    favorites = JSON.parse(localStorage.getItem(FAVORITES_KEY) || "[]");
    if (!Array.isArray(favorites)) favorites = [];
  } catch (e) {
    console.warn("Favorites laden mislukt", e);
    favorites = [];
  }
}

function loadTransitFavorites() {
  try {
    favoriteLines = JSON.parse(localStorage.getItem(FAVORITE_LINES_KEY) || "[]");
    favoriteStops = JSON.parse(localStorage.getItem(FAVORITE_STOPS_KEY) || "[]");
    if (!Array.isArray(favoriteLines)) favoriteLines = [];
    if (!Array.isArray(favoriteStops)) favoriteStops = [];
    favoriteLines = favoriteLines.filter((favorite) => favorite && typeof favorite.id === "string" && favorite.id);
    favoriteStops = favoriteStops.filter((favorite) =>
      favorite &&
      typeof favorite.id === "string" &&
      isValidHalteCode(favorite.id) &&
      Array.isArray(favorite.codes) &&
      favorite.codes.some((code) => isValidHalteCode(code))
    );
  } catch (error) {
    console.warn("Lijn- en haltefavorieten laden mislukt", error);
    favoriteLines = [];
    favoriteStops = [];
  }
}

function saveTransitFavorites() {
  try {
    localStorage.setItem(FAVORITE_LINES_KEY, JSON.stringify(favoriteLines));
    localStorage.setItem(FAVORITE_STOPS_KEY, JSON.stringify(favoriteStops));
  } catch (error) {
    console.warn("Lijn- en haltefavorieten opslaan mislukt", error);
  }
}

function saveFavorites() {
  try {
    if (window.localStorage) {
      localStorage.setItem(FAVORITES_KEY, JSON.stringify(favorites));
    }
  } catch (e) {
    console.warn("Favorites opslaan mislukt", e);
  }
  homeGtfsMapMarkers?.eachLayer((layer) => layer.redraw?.());
}

function renderFavorites() {
  favoritesListEl.innerHTML = "";
  if (!favorites.length) {
    favoritesListEl.innerHTML = `<div class="home-favorite-empty"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path class="fi" d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3 6.4 20.2l1.1-6.2L3 9.6l6.2-.9z"/></svg><span><strong>${escapeHtml(t("noFavoritesYet"))}</strong><small>${escapeHtml(getLabel("favoriteVehiclesEmptyHint", "Tik op de ster bij een voertuig om het hier te bewaren."))}</small></span></div>`;
  } else {
    favorites.forEach((id) => {
      const bus = findBusById(id);
      const vehicleType = normalize(bus?.Type);
      const displayId = getVehicleDisplayId(bus || id) || id;
      const secondaryLabel = [vehicleType, normalize(bus?.Eigenaar)].filter(Boolean).join(" · ");
      const item = document.createElement("div");
      item.className = "favorite-item";
      item.dataset.id = id;
      item.innerHTML = `
        <button class="favorite-open" type="button">
          <span class="favorite-chip">
            <span class="chip-title">${buildVehicleIdMarkup(bus || id, displayId)}</span>
            ${secondaryLabel ? `<span class="chip-subtitle">${escapeHtml(secondaryLabel)}</span>` : ""}
          </span>
        </button>
        <button class="favorite-action-btn favorite-action-btn--remove" type="button" data-action="remove" aria-label="${escapeHtml(t("favoriteRemove"))}">&times;</button>
      `;
      item.addEventListener("click", (event) => {
        if (Date.now() < favoriteDragSuppressUntil) return;
        const target = event.target;
        if (target instanceof Element && target.closest(".favorite-action-btn")) return;
        setVehicleInputResolvedId(voertuigInput, id);
        voertuigInput.value = displayId;
        setFavoritesPanel(false);
        zoekAlles();
      });
      favoritesListEl.appendChild(item);
    });
  }
  renderHomeFavorites();
}

function renderHomeFavorites() {
  if (!homeFavoritesPanelEl) return;
  homeFavoritesPanelEl.hidden = !settings.showFavoriteWidget || !!currentVehicleId;
  if (favoriteAlertsPanelEl) favoriteAlertsPanelEl.hidden = !favoriteLines.length;
  const emptyHints = {
    homeFavoriteLines: getLabel("favoriteLinesEmptyHint", "Tik op de ster bij een lijn om ze hier te bewaren."),
    homeFavoriteStops: getLabel("favoriteStopsEmptyHint", "Tik op de ster bij een halte om ze hier te bewaren."),
    homeFavoriteVehicles: getLabel("favoriteVehiclesEmptyHint", "Tik op de ster bij een voertuig om het hier te bewaren.")
  };
  const renderEmpty = (container) => {
    if (!container) return;
    const hint = emptyHints[container.id] || "";
    container.innerHTML = `<div class="home-favorite-empty"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path class="fi" d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3 6.4 20.2l1.1-6.2L3 9.6l6.2-.9z"/></svg><span><strong>${escapeHtml(t("noFavoritesYet"))}</strong>${hint ? `<small>${escapeHtml(hint)}</small>` : ""}</span></div>`;
  };
  const renderItems = (container, items, markupForItem) => {
    if (!container) return;
    container.replaceChildren();
    if (!items.length) {
      renderEmpty(container);
      return;
    }
    container.innerHTML = items.map((item) => markupForItem(item)).join("");
  };

  renderItems(homeFavoriteVehiclesEl, favorites, (id) => {
    const bus = findBusById(id);
    const displayId = getVehicleDisplayId(bus || id) || id;
    const subtitle = [normalize(bus?.Type), normalize(bus?.Eigenaar)].filter(Boolean).join(" · ");
    return `<article class="home-favorite-entry"><button class="home-favorite-open" type="button" data-favorite-type="vehicle" data-favorite-id="${escapeHtml(id)}"><strong>${buildVehicleIdMarkup(bus || id, displayId)}</strong><small>${escapeHtml(subtitle || getLabel("favoriteVehicle", "Voertuig"))}</small></button><button class="home-favorite-remove" type="button" data-favorite-type="vehicle" data-favorite-remove="${escapeHtml(id)}" aria-label="${escapeHtml(t("favoriteRemove"))}">&times;</button></article>`;
  });
  renderItems(homeFavoriteLinesEl, favoriteLines, (favorite) => {
    const route = routesById.get(normalize(favorite.id));
    const shortName = cleanText(route?.route_short_name || favorite.shortName || favorite.id);
    const longName = cleanText(route?.route_long_name || favorite.longName);
    return `<article class="home-favorite-entry"><button class="home-favorite-open" type="button" data-favorite-type="line" data-favorite-id="${escapeHtml(favorite.id)}"><span class="home-favorite-line-badge">${escapeHtml(shortName)}</span><span class="home-favorite-copy"><strong>${escapeHtml(longName || shortName)}</strong><small>${escapeHtml(cleanText(route?.route_id || favorite.id))}</small></span></button><button class="home-favorite-remove" type="button" data-favorite-type="line" data-favorite-remove="${escapeHtml(favorite.id)}" aria-label="${escapeHtml(t("favoriteRemove"))}">&times;</button></article>`;
  });
  renderItems(homeFavoriteStopsEl, favoriteStops, (favorite) => {
    const stop = favorite.codes.map((code) => stopsById.get(normalizeLookup(code))).find(Boolean);
    const stopName = cleanText(stop?.stop_name || favorite.name || favorite.id);
    return `<article class="home-favorite-entry"><button class="home-favorite-open" type="button" data-favorite-type="stop" data-favorite-id="${escapeHtml(favorite.id)}"><span class="home-favorite-stop-icon" aria-hidden="true">●</span><span class="home-favorite-copy"><strong>${escapeHtml(stopName)}</strong><small>${escapeHtml(favorite.id)}</small></span></button><button class="home-favorite-remove" type="button" data-favorite-type="stop" data-favorite-remove="${escapeHtml(favorite.id)}" aria-label="${escapeHtml(t("favoriteRemove"))}">&times;</button></article>`;
  });
  renderFavoriteAlerts();
  if (favoriteLines.length && Date.now() - favoriteAlertsFetchedAt > 5 * 60 * 1000) void loadFavoriteAlerts();
  renderPhotoWidget();
  if (isMenuLikeView(currentPageView)) renderPhotoWidgetChoices();
}

function getPhotoWidgetVehicles() {
  if (photoWidgetVehicleCache) return photoWidgetVehicleCache;
  const vehicles = new Map();
  Object.keys(PHOTO_LIBRARY_INDEX).forEach((id) => {
    const vehicle = findBusById(id);
    const canonicalId = normalize(vehicle?.Voertuignummer || id);
    if (!vehicles.has(canonicalId)) {
      const photos = vehiclePhotoEntriesCache.get(canonicalId) || getIndexedPhotoEntries(canonicalId);
      if (photos.length) vehicles.set(canonicalId, { id: canonicalId, vehicle, photos });
    }
  });
  photoWidgetVehicleCache = [...vehicles.values()].sort((a, b) => getVehicleDisplayId(a.id).localeCompare(getVehicleDisplayId(b.id), undefined, { numeric: true }));
  return photoWidgetVehicleCache;
}

function buildPhotoWidgetChoicesWithEntry(currentChoices, vehicleId, photoSrc) {
  const id = (vehicleId || "").toString().trim();
  const src = (photoSrc || "").toString().trim();
  if (!id || !src) return null;

  const choices = Array.from({ length: 3 }, (_, index) => {
    const choice = currentChoices?.[index];
    return {
      id: (choice?.id || "").toString().trim(),
      src: (choice?.src || "").toString().trim()
    };
  });
  const existingIndex = choices.findIndex((choice) => choice.id === id);
  const targetIndex = existingIndex >= 0
    ? existingIndex
    : choices.findIndex((choice) => !choice.id || !choice.src);
  if (targetIndex < 0) return null;
  choices[targetIndex] = { id, src };
  return choices;
}

function updateVehiclePhotoActionLabels() {
  const labels = {
    actions: getLabel("photoActions", "Fotoacties"),
    download: getLabel("photoDownload", "Foto downloaden"),
    widget: getLabel("photoAddToHomeWidget", "Aan startpagina toevoegen")
  };
  [vehiclePhotoCardActionsBtn, vehiclePhotoViewerActionsBtn].forEach((button) => {
    if (!button) return;
    button.setAttribute("aria-label", labels.actions);
    button.title = labels.actions;
  });
  [vehiclePhotoCardActionsMenuEl, vehiclePhotoViewerActionsMenuEl].forEach((menu) => {
    if (menu) menu.setAttribute("aria-label", labels.actions);
  });
  document.querySelectorAll("[data-photo-action-label]").forEach((label) => {
    const action = label.getAttribute("data-photo-action-label");
    if (action === "download") label.textContent = labels.download;
    if (action === "widget") label.textContent = labels.widget;
  });
}

function closeVehiclePhotoActionMenus(restoreFocusTo = null) {
  [
    [vehiclePhotoCardActionsBtn, vehiclePhotoCardActionsMenuEl],
    [vehiclePhotoViewerActionsBtn, vehiclePhotoViewerActionsMenuEl]
  ].forEach(([button, menu]) => {
    if (!button || !menu) return;
    menu.hidden = true;
    button.setAttribute("aria-expanded", "false");
  });
  restoreFocusTo?.focus();
}

function toggleVehiclePhotoActionMenu(button, menu) {
  if (!button || !menu) return;
  const shouldOpen = menu.hidden;
  closeVehiclePhotoActionMenus();
  if (!shouldOpen) return;
  menu.hidden = false;
  button.setAttribute("aria-expanded", "true");
  menu.querySelector('[data-photo-action="download"]')?.focus();
}

function handleVehiclePhotoActionMenuKeydown(event, button, menu) {
  const items = Array.from(menu.querySelectorAll('[role="menuitem"]:not(:disabled)'));
  if (!items.length) return;
  const currentIndex = items.indexOf(document.activeElement);
  let nextIndex = -1;
  if (event.key === "ArrowDown") nextIndex = (currentIndex + 1 + items.length) % items.length;
  if (event.key === "ArrowUp") nextIndex = (currentIndex - 1 + items.length) % items.length;
  if (event.key === "Home") nextIndex = 0;
  if (event.key === "End") nextIndex = items.length - 1;
  if (event.key === "Escape") {
    event.preventDefault();
    event.stopPropagation();
    closeVehiclePhotoActionMenus(button);
    return;
  }
  if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
    event.preventDefault();
    event.stopPropagation();
    return;
  }
  if (nextIndex < 0) return;
  event.preventDefault();
  event.stopPropagation();
  items[nextIndex].focus();
}

function bindVehiclePhotoActionMenu(button, menu) {
  const container = button?.closest(".vehicle-photo-actions");
  if (!container || !menu) return;
  button.addEventListener("click", () => toggleVehiclePhotoActionMenu(button, menu));
  menu.addEventListener("click", (event) => {
    const actionButton = event.target instanceof Element
      ? event.target.closest("[data-photo-action]")
      : null;
    if (!(actionButton instanceof HTMLButtonElement)) return;
    const action = actionButton.getAttribute("data-photo-action");
    closeVehiclePhotoActionMenus(button);
    if (action === "download") void downloadActiveVehiclePhoto();
    if (action === "widget") addActiveVehiclePhotoToHomeWidget();
  });
  menu.addEventListener("keydown", (event) => handleVehiclePhotoActionMenuKeydown(event, button, menu));
}

// Knoppen naast de foto (pc) of eronder (gsm)
async function shareActiveVehiclePhoto() {
  const vehicleId = getVehicleDisplayId(currentPhotoVehicleId);
  if (!vehicleId) return;
  const url = new URL(getVehiclePublicUrl(vehicleId));
  const title = `BUSBIB – ${getLabel("vehicleTitlePrefix", "Voertuig")} ${vehicleId}`;
  try {
    if (navigator.share) {
      await navigator.share({ title, url: url.toString() });
      return;
    }
    await navigator.clipboard.writeText(url.toString());
    void showAppAlert(getLabel("mapLinkCopied", "Link gekopieerd."));
  } catch (error) {
    if (error?.name !== "AbortError") void showAppAlert(fillTemplate(getLabel("mapShareFallback", "Kopieer deze link: {id}"), url.toString()));
  }
}

function syncVehiclePhotoTools() {
  const entry = currentVehiclePhotoEntries[currentVehiclePhotoIndex];
  document.querySelectorAll("[data-photo-tool]").forEach((button) => {
    const tool = button.getAttribute("data-photo-tool");
    const hidden = !entry || (tool === "download" && !isVehiclePhotoDownloadAllowed(entry));
    button.hidden = hidden;
  });
  const tools = document.querySelector(".bb-photo-tools");
  if (tools) tools.hidden = !entry;
  const infoTitle = document.getElementById("photoInfoTitle");
  if (infoTitle) infoTitle.hidden = !entry;
}

document.addEventListener("click", (event) => {
  const button = event.target instanceof Element ? event.target.closest("[data-photo-tool]") : null;
  if (!button) return;
  const tool = button.getAttribute("data-photo-tool");
  if (tool === "fullscreen") showVehiclePhotoViewer();
  if (tool === "share") void shareActiveVehiclePhoto();
  if (tool === "widget") addActiveVehiclePhotoToHomeWidget();
  if (tool === "download") void downloadActiveVehiclePhoto();
});

async function downloadActiveVehiclePhoto() {
  const entry = currentVehiclePhotoEntries[currentVehiclePhotoIndex];
  if (!entry) {
    void showAppAlert(getLabel("photoDownloadUnavailable", "Deze foto kan niet worden gedownload."));
    return;
  }
  if (!isVehiclePhotoDownloadAllowed(entry)) {
    void showAppAlert(getLabel("photoDownloadDenied", "De fotograaf heeft downloaden van deze foto niet toegestaan."));
    return;
  }

  try {
    const photoUrl = buildVehiclePhotoRequestUrl(entry.displaySrc || entry.src);
    const response = await fetchWithTimeout(photoUrl, { cache: "no-store" });
    if (!response.ok) throw new Error(`Foto ophalen mislukt: HTTP ${response.status}`);
    const objectUrl = URL.createObjectURL(await response.blob());
    const extension = new URL(photoUrl, document.baseURI).pathname.match(/\.[a-z0-9]{2,5}$/i)?.[0] || ".jpg";
    const vehicleId = getVehicleDisplayId(currentPhotoVehicleId) || currentPhotoVehicleId;
    const downloadLink = document.createElement("a");
    downloadLink.href = objectUrl;
    downloadLink.download = `BUSBIB-${vehicleId}-${currentVehiclePhotoIndex + 1}${extension}`;
    downloadLink.rel = "noopener";
    downloadLink.style.display = "none";
    try {
      document.body.appendChild(downloadLink);
      downloadLink.click();
    } finally {
      downloadLink.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    }
  } catch (error) {
    console.error("Voertuigfoto downloaden mislukt", error);
    void showAppAlert(getLabel("photoDownloadFailed", "Foto downloaden is mislukt. Probeer het opnieuw."));
  }
}

function addActiveVehiclePhotoToHomeWidget() {
  const entry = currentVehiclePhotoEntries[currentVehiclePhotoIndex];
  if (!entry || !currentPhotoVehicleId) {
    void showAppAlert(getLabel("photoWidgetAddUnavailable", "Deze foto kan niet aan de widget worden toegevoegd."));
    return;
  }
  const choices = buildPhotoWidgetChoicesWithEntry(
    settings.photoWidgetChoices,
    currentPhotoVehicleId,
    entry.src
  );
  if (!choices) {
    void showAppConfirm(
      getLabel("photoWidgetFullAsk", "De fotowidget is vol (drie voertuigen). Wil je in de instellingen een plek vrijmaken?"),
      {
        title: getLabel("widgetPhotoTitle", "Voertuigen in beeld"),
        confirmLabel: getLabel("widgetOpenSettings", "Naar instellingen")
      }
    ).then((confirmed) => {
      if (confirmed) openPhotoWidgetSettings();
    });
    return;
  }
  settings.photoWidgetChoices = choices;
  settings.showPhotoWidget = true;
  if (showPhotoWidgetToggle) showPhotoWidgetToggle.checked = true;
  saveSettings();
  renderPhotoWidgetChoices();
  renderPhotoWidget();
  void showAppAlert(getLabel("photoWidgetAdded", "Foto toegevoegd aan de widget op de startpagina."));
}

const PHOTO_WIDGET_SLOTS = 3;

function getPhotoWidgetChoiceList() {
  return Array.from({ length: PHOTO_WIDGET_SLOTS }, (_, index) => {
    const choice = settings.photoWidgetChoices?.[index];
    return { id: (choice?.id || "").toString().trim(), src: (choice?.src || "").toString().trim() };
  });
}

function getPhotoWidgetEntryPhotos(vehicleId) {
  if (!vehicleId) return [];
  return vehiclePhotoEntriesCache.get(normalize(vehicleId)) || getIndexedPhotoEntries(vehicleId);
}

function getPhotoWidgetVehicleLabel(vehicleId) {
  const vehicle = findBusById(vehicleId);
  return {
    vehicle,
    number: getVehicleDisplayId(vehicle || vehicleId) || vehicleId,
    model: cleanText(vehicle?.Type)
  };
}

// ===== Kiezer voor "Voertuigen in beeld" (apart venster, geen enorme keuzelijsten) =====
const photoWidgetModalEl = document.getElementById("photoWidgetModal");
const PHOTO_WIDGET_RESULT_LIMIT = 24;
let photoWidgetActiveSlot = 0;
let photoWidgetSearchTimer = 0;

function photoWidgetIcon(path) {
  return `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">${path}</svg>`;
}

function getPhotoWidgetFirstFreeSlot(choices = getPhotoWidgetChoiceList()) {
  const index = choices.findIndex((choice) => !choice.id);
  return index >= 0 ? index : -1;
}

function savePhotoWidgetChoices(choices) {
  settings.photoWidgetChoices = choices.map((choice) => ({ id: choice.id || "", src: choice.src || "" }));
  saveSettings();
  renderPhotoWidget();
  renderPhotoWidgetChoices();
}

function renderPhotoWidgetSettingsSummary() {
  const choices = getPhotoWidgetChoiceList().filter((choice) => choice.id);
  const summaryEl = document.getElementById("photoWidgetChoiceSummary");
  const thumbsEl = document.getElementById("photoWidgetChoiceThumbs");
  if (summaryEl) {
    summaryEl.textContent = choices.length
      ? getLabel("widgetChosenCount", "{count} van 3 gekozen").replace("{count}", String(choices.length))
      : getLabel("widgetPhotoEmpty", "Nog geen voertuigen gekozen.");
  }
  if (thumbsEl) {
    thumbsEl.innerHTML = choices.map((choice) => {
      const photos = getPhotoWidgetEntryPhotos(choice.id);
      const photo = photos.find((entry) => entry.src === choice.src) || photos[0];
      return photo ? `<img src="${escapeHtml(photo.src)}" alt="" loading="lazy" decoding="async">` : "";
    }).join("");
  }
}

function renderPhotoWidgetSlots() {
  const slotsEl = document.getElementById("photoWidgetSlots");
  if (!slotsEl) return;
  const choices = getPhotoWidgetChoiceList();
  slotsEl.innerHTML = choices.map((choice, index) => {
    const active = index === photoWidgetActiveSlot;
    if (!choice.id) {
      return `<button type="button" role="listitem" class="bb-pw-slot is-empty${active ? " is-active" : ""}" data-pw-slot="${index}" aria-pressed="${active}">
        <span class="bb-pw-slot-media"><span class="bb-pw-plus" aria-hidden="true">+</span></span>
        <span class="bb-pw-slot-copy"><strong>${escapeHtml(getLabel("widgetVehicleSlot", "Plek {number}").replace("{number}", String(index + 1)))}</strong>
        <span>${escapeHtml(active ? getLabel("widgetSlotPick", "Kies hieronder een voertuig") : getLabel("widgetSlotEmpty", "Leeg"))}</span></span>
      </button>`;
    }
    const photos = getPhotoWidgetEntryPhotos(choice.id);
    const photoIndex = Math.max(0, photos.findIndex((entry) => entry.src === choice.src));
    const photo = photos[photoIndex];
    const { vehicle, number, model } = getPhotoWidgetVehicleLabel(choice.id);
    const maker = cleanText(photo?.metaFields?.maker);
    return `<div role="listitem" class="bb-pw-slot is-filled${active ? " is-active" : ""}" data-pw-slot="${index}">
      <span class="bb-pw-slot-media">${photo ? `<img src="${escapeHtml(photo.src)}" alt="" loading="lazy" decoding="async">` : ""}
        ${photos.length > 1 ? `<span class="bb-pw-photo-nav">
          <button type="button" data-pw-photo="${index}" data-step="-1" aria-label="${escapeHtml(getLabel("photoPrevious", "Vorige foto"))}">${photoWidgetIcon('<path d="m14.5 6-6 6 6 6"/>')}</button>
          <span>${photoIndex + 1}/${photos.length}</span>
          <button type="button" data-pw-photo="${index}" data-step="1" aria-label="${escapeHtml(getLabel("photoNext", "Volgende foto"))}">${photoWidgetIcon('<path d="m9.5 6 6 6-6 6"/>')}</button>
        </span>` : ""}
      </span>
      <span class="bb-pw-slot-copy">
        <strong>${buildVehicleIdMarkup(vehicle || choice.id, number)}</strong>
        <span>${escapeHtml(model || getLabel("unknownVehicleModel", "Onbekend voertuigmodel"))}</span>
        ${maker ? `<small>${escapeHtml(maker)}</small>` : ""}
      </span>
      <span class="bb-pw-slot-tools">
        <button type="button" data-pw-move="${index}" data-step="-1" ${index === 0 ? "disabled" : ""} aria-label="${escapeHtml(getLabel("widgetMoveLeft", "Naar voren"))}">${photoWidgetIcon('<path d="m14.5 6-6 6 6 6"/>')}</button>
        <button type="button" data-pw-move="${index}" data-step="1" ${index === choices.filter((c) => c.id).length - 1 ? "disabled" : ""} aria-label="${escapeHtml(getLabel("widgetMoveRight", "Naar achteren"))}">${photoWidgetIcon('<path d="m9.5 6 6 6-6 6"/>')}</button>
        <button type="button" class="is-danger" data-pw-remove="${index}" aria-label="${escapeHtml(getLabel("widgetRemove", "Verwijderen"))}">${photoWidgetIcon('<path d="M6 6l12 12M18 6 6 18"/>')}</button>
      </span>
    </div>`;
  }).join("");
  const filled = choices.filter((choice) => choice.id).length;
  const summary = document.getElementById("photoWidgetModalSummary");
  if (summary) {
    summary.textContent = filled >= PHOTO_WIDGET_SLOTS
      ? getLabel("widgetFullHint", "Alle 3 plekken zijn gevuld. Kies een plek om ze te vervangen.")
      : getLabel("widgetPickHint", "Kies tot drie voertuigen met foto voor je startpagina.");
  }
}

function renderPhotoWidgetResults() {
  const resultsEl = document.getElementById("photoWidgetResults");
  const infoEl = document.getElementById("photoWidgetResultInfo");
  if (!resultsEl) return;
  const query = normalizeLookup(document.getElementById("photoWidgetSearch")?.value || "");
  const chosen = new Set(getPhotoWidgetChoiceList().map((choice) => choice.id).filter(Boolean));
  const all = getPhotoWidgetVehicles();
  const matches = query
    ? all.filter((entry) => {
      const label = normalizeLookup(`${getVehicleDisplayId(entry.vehicle || entry.id)} ${entry.id} ${entry.vehicle?.Type || ""} ${entry.vehicle?.Nummerplaat || ""}`);
      return label.includes(query);
    })
    : all;
  const shown = matches.slice(0, PHOTO_WIDGET_RESULT_LIMIT);
  if (infoEl) {
    infoEl.textContent = !matches.length
      ? getLabel("widgetNoResults", "Geen voertuig met foto gevonden.")
      : query
        ? getLabel("widgetResultsCount", "{count} voertuigen met foto gevonden").replace("{count}", String(matches.length))
        : getLabel("widgetResultsAll", "{count} voertuigen hebben een foto. Typ een nummer of model om te zoeken.").replace("{count}", String(all.length));
  }
  resultsEl.innerHTML = shown.map((entry) => {
    const number = getVehicleDisplayId(entry.vehicle || entry.id) || entry.id;
    const isChosen = chosen.has(entry.id);
    return `<button type="button" class="bb-pw-result${isChosen ? " is-chosen" : ""}" data-pw-pick="${escapeHtml(entry.id)}" aria-pressed="${isChosen}">
      <span class="bb-pw-result-media"><img src="${escapeHtml(entry.photos[0].src)}" alt="" loading="lazy" decoding="async">
        ${isChosen ? `<span class="bb-pw-check" aria-hidden="true">${photoWidgetIcon('<path d="m5 12.5 4.5 4.5L19 7.5"/>')}</span>` : ""}
        ${entry.photos.length > 1 ? `<span class="bb-pw-count">${entry.photos.length}</span>` : ""}
      </span>
      <strong>${escapeHtml(number)}</strong>
      <span>${escapeHtml(cleanText(entry.vehicle?.Type) || getLabel("unknownVehicleModel", "Onbekend voertuigmodel"))}</span>
    </button>`;
  }).join("");
}

function renderPhotoWidgetChoices() {
  renderPhotoWidgetSettingsSummary();
  if (photoWidgetModalEl && !photoWidgetModalEl.hidden) {
    renderPhotoWidgetSlots();
    renderPhotoWidgetResults();
  }
}

function pickPhotoWidgetVehicle(vehicleId) {
  const entry = getPhotoWidgetVehicles().find((item) => item.id === vehicleId);
  if (!entry) return;
  const choices = getPhotoWidgetChoiceList();
  const existing = choices.findIndex((choice) => choice.id === vehicleId);
  if (existing >= 0) {
    choices[existing] = { id: "", src: "" };
  } else {
    let slot = choices[photoWidgetActiveSlot] && !choices[photoWidgetActiveSlot].id ? photoWidgetActiveSlot : getPhotoWidgetFirstFreeSlot(choices);
    if (slot < 0) slot = photoWidgetActiveSlot;
    choices[slot] = { id: entry.id, src: entry.photos[0].src };
  }
  const compact = [...choices.filter((choice) => choice.id), ...choices.filter((choice) => !choice.id)];
  const free = getPhotoWidgetFirstFreeSlot(compact);
  photoWidgetActiveSlot = free >= 0 ? free : Math.min(photoWidgetActiveSlot, PHOTO_WIDGET_SLOTS - 1);
  if (!settings.showPhotoWidget) {
    settings.showPhotoWidget = true;
    if (showPhotoWidgetToggle) showPhotoWidgetToggle.checked = true;
  }
  savePhotoWidgetChoices(compact);
}

function openPhotoWidgetSettings() {
  if (!photoWidgetModalEl) return;
  const free = getPhotoWidgetFirstFreeSlot();
  photoWidgetActiveSlot = free >= 0 ? free : 0;
  const searchEl = document.getElementById("photoWidgetSearch");
  if (searchEl) searchEl.value = "";
  openOverlayModal(photoWidgetModalEl, { focusTarget: searchEl, closeMenu: false });
  renderPhotoWidgetSlots();
  renderPhotoWidgetResults();
}

function hidePhotoWidgetModal() {
  closeOverlayModal(photoWidgetModalEl);
}

if (typeof document !== "undefined") {
  document.addEventListener("click", (event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;
    if (target.closest(".widget-photo-settings[data-widget-edit]")) { openPhotoWidgetSettings(); return; }
    if (!photoWidgetModalEl || photoWidgetModalEl.hidden || !photoWidgetModalEl.contains(target)) {
      if (target === photoWidgetModalEl) hidePhotoWidgetModal();
      return;
    }
    if (target === photoWidgetModalEl || target.closest("#photoWidgetModalCloseBtn, #photoWidgetDoneBtn")) { hidePhotoWidgetModal(); return; }
    const pick = target.closest("[data-pw-pick]");
    if (pick) { pickPhotoWidgetVehicle(pick.getAttribute("data-pw-pick")); return; }
    const remove = target.closest("[data-pw-remove]");
    if (remove) {
      const choices = getPhotoWidgetChoiceList();
      choices[Number(remove.getAttribute("data-pw-remove"))] = { id: "", src: "" };
      const compact = [...choices.filter((c) => c.id), ...choices.filter((c) => !c.id)];
      photoWidgetActiveSlot = getPhotoWidgetFirstFreeSlot(compact);
      savePhotoWidgetChoices(compact);
      return;
    }
    const move = target.closest("[data-pw-move]");
    if (move) {
      const from = Number(move.getAttribute("data-pw-move"));
      const to = from + Number(move.getAttribute("data-step"));
      const choices = getPhotoWidgetChoiceList();
      if (to < 0 || to >= PHOTO_WIDGET_SLOTS || !choices[to].id) return;
      [choices[from], choices[to]] = [choices[to], choices[from]];
      savePhotoWidgetChoices(choices);
      return;
    }
    const photoBtn = target.closest("[data-pw-photo]");
    if (photoBtn) {
      const index = Number(photoBtn.getAttribute("data-pw-photo"));
      const choices = getPhotoWidgetChoiceList();
      const photos = getPhotoWidgetEntryPhotos(choices[index].id);
      if (photos.length < 2) return;
      const current = Math.max(0, photos.findIndex((p) => p.src === choices[index].src));
      const next = (current + Number(photoBtn.getAttribute("data-step")) + photos.length) % photos.length;
      choices[index] = { ...choices[index], src: photos[next].src };
      savePhotoWidgetChoices(choices);
      return;
    }
    const slot = target.closest("[data-pw-slot]");
    if (slot) {
      photoWidgetActiveSlot = Number(slot.getAttribute("data-pw-slot"));
      renderPhotoWidgetSlots();
      document.getElementById("photoWidgetSearch")?.focus({ preventScroll: true });
    }
  }, { capture: true });
  document.getElementById("photoWidgetSearch")?.addEventListener("input", () => {
    window.clearTimeout(photoWidgetSearchTimer);
    photoWidgetSearchTimer = window.setTimeout(renderPhotoWidgetResults, 120);
  });
}

function renderPhotoWidget() {
  if (!homePhotoWidgetEl || !homePhotoWidgetListEl) return;
  homePhotoWidgetEl.hidden = !settings.showPhotoWidget || !!currentVehicleId;
  const choices = getPhotoWidgetChoiceList();
  const filled = choices.map((choice) => {
    if (!choice.id) return null;
    const photos = getPhotoWidgetEntryPhotos(choice.id);
    const photo = photos.find((entry) => entry.src === choice.src) || photos[0];
    return photo ? { choice, photo } : null;
  }).filter(Boolean);

  const summaryEl = document.getElementById("homePhotoWidgetSummary");
  if (summaryEl) {
    summaryEl.textContent = filled.length
      ? getLabel("widgetPhotoSummaryFilled", "Tik op een foto om het voertuig te openen.")
      : getLabel("widgetPhotoSummaryEmpty", "Kies tot drie voertuigen met foto om hier te tonen.");
  }
  const editBtn = document.getElementById("homePhotoWidgetEditBtn");
  if (editBtn) {
    editBtn.textContent = getLabel("widgetEdit", "Aanpassen");
    editBtn.hidden = !filled.length;
  }

  homePhotoWidgetListEl.classList.toggle("is-empty", !filled.length);
  if (!filled.length) {
    homePhotoWidgetListEl.innerHTML = `<div class="bb-widget-empty">
      <span class="bb-widget-empty-icon" aria-hidden="true"><svg viewBox="0 0 24 24" focusable="false"><path class="fi" d="M4 7.5h3l1.4-2h7.2l1.4 2h3A1.5 1.5 0 0 1 21.5 9v9a1.5 1.5 0 0 1-1.5 1.5H4A1.5 1.5 0 0 1 2.5 18V9A1.5 1.5 0 0 1 4 7.5Z"/><circle class="fi" cx="12" cy="13" r="3.5"/></svg></span>
      <p>${escapeHtml(getLabel("widgetPhotoEmpty", "Nog geen voertuigen gekozen."))}</p>
      <button class="btn" type="button" data-widget-edit>${escapeHtml(getLabel("widgetChooseVehicles", "Voertuigen kiezen"))}</button>
    </div>`;
    return;
  }

  const cards = filled.map(({ choice, photo }) => {
    const { vehicle, number, model } = getPhotoWidgetVehicleLabel(choice.id);
    const maker = cleanText(photo.metaFields?.maker);
    const modelText = model || getLabel("unknownVehicleModel", "Onbekend voertuigmodel");
    return `<button class="home-photo-widget-item bb-widget-card bb-pw-card-item" type="button" data-widget-open="${escapeHtml(choice.id)}" aria-label="${escapeHtml(fillTemplate(getLabel("widgetOpenVehicle", "Open voertuig {id}"), number))}">
      <img class="bb-pw-card-img" src="${escapeHtml(photo.src)}" alt="" loading="lazy" decoding="async">
      ${maker ? `<span class="bb-pw-card-credit">${photoWidgetIcon('<rect class="fi" x="3.5" y="6.5" width="17" height="12" rx="2.5"/><circle cx="12" cy="12.5" r="3"/>')}${escapeHtml(maker)}</span>` : ""}
      <span class="bb-pw-card-copy">
        <strong>${buildVehicleIdMarkup(vehicle || choice.id, number)}</strong>
        <span>${escapeHtml(modelText)}</span>
      </span>
    </button>`;
  });
  const freeSlots = PHOTO_WIDGET_SLOTS - filled.length;
  for (let index = 0; index < freeSlots; index += 1) {
    cards.push(`<button class="bb-widget-add${index > 0 ? " is-extra" : ""}" type="button" data-widget-edit>
      <span class="bb-widget-add-icon" aria-hidden="true">+</span>
      <span>${escapeHtml(getLabel("widgetAddVehicle", "Voertuig toevoegen"))}</span>
      <small>${escapeHtml(getLabel("widgetFreeSlots", "Nog {count} vrij").replace("{count}", String(freeSlots)))}</small>
    </button>`);
  }
  homePhotoWidgetListEl.innerHTML = cards.join("");
  homePhotoWidgetListEl.dataset.count = String(filled.length);
}

function getAlertText(value) {
  const translations = value?.translation || value?.translations || [];
  if (typeof value === "string") return cleanText(value);
  if (!Array.isArray(translations)) return "";
  const preferred = translations.find((entry) => cleanText(entry.language).toLowerCase().split("-")[0] === settings.language);
  return cleanText(preferred?.text || translations[0]?.text);
}

function renderFavoriteAlerts() {
  if (!favoriteAlertsEl || !favoriteAlertsContentEl) return;
  favoriteAlertsEl.hidden = !favoriteLines.length;
  if (!favoriteLines.length) return;
  if (favoriteAlertsTitleEl) favoriteAlertsTitleEl.textContent = getLabel("favoriteAlertsTitle", "Meldingen voor je favoriete lijnen");
  if (favoriteAlertsState !== "ready") {
    favoriteAlertsContentEl.textContent = favoriteAlertsState === "error"
      ? getLabel("favoriteAlertsUnavailable", "Meldingen zijn tijdelijk niet beschikbaar.")
      : getLabel("favoriteAlertsLoading", "Meldingen worden geladen…");
    return;
  }
  const favoriteIds = new Set(favoriteLines.map((line) => normalizeLookup(line.id)));
  const now = Date.now() / 1000;
  const alerts = favoriteAlertsData.filter((entity) => {
    const alert = entity.alert;
    if (!alert) return false;
    const periods = alert.activePeriod || alert.active_period || [];
    if (periods.length && !periods.some((period) => (!period.start || Number(period.start) <= now) && (!period.end || Number(period.end) >= now))) return false;
    const selectors = alert.informedEntity || alert.informed_entity || [];
    return selectors.some((selector) => favoriteIds.has(normalizeLookup(selector.routeId || selector.route_id || selector.trip?.routeId || selector.trip?.route_id)));
  });
  updateAppBadge(alerts.length);
  if (!alerts.length) {
    favoriteAlertsContentEl.textContent = getLabel("favoriteAlertsNone", "Geen actuele meldingen voor je favoriete lijnen.");
    return;
  }
  favoriteAlertsContentEl.innerHTML = `<ul class="favorite-alerts-list">${alerts.map((entity) => {
    const alert = entity.alert;
    const title = getAlertText(alert.headerText || alert.header_text) || getLabel("favoriteAlertsNotice", "Melding");
    const description = getAlertText(alert.descriptionText || alert.description_text);
    return `<li><strong>${escapeHtml(title)}</strong>${description ? `<p>${escapeHtml(description)}</p>` : ""}</li>`;
  }).join("")}</ul>`;
}

async function loadFavoriteAlerts() {
  if (!favoriteLines.length || favoriteAlertsLoading) return favoriteAlertsLoading;
  favoriteAlertsState = "loading";
  renderFavoriteAlerts();
  favoriteAlertsLoading = (async () => {
    try {
      const response = await fetchWithTimeout(`${API_URL}?resource=gtfsalerts&format=json`, { cache: "no-store" });
      const payload = await response.json();
      const entities = payload.entity || payload.entities;
      if (!Array.isArray(entities) || payload.meta?.source === "fallback") throw new Error("Ongeldige of niet beschikbare GTFS-alertfeed");
      favoriteAlertsData = entities;
      favoriteAlertsState = "ready";
    } catch (error) {
      console.warn("Lijnmeldingen ophalen mislukt", error);
      favoriteAlertsData = null;
      favoriteAlertsState = "error";
    } finally {
      favoriteAlertsFetchedAt = Date.now();
      favoriteAlertsLoading = null;
      renderFavoriteAlerts();
    }
  })();
  return favoriteAlertsLoading;
}

async function openFavoriteLine(routeId) {
  await laadRoutes();
  const route = routesById.get(normalize(routeId));
  if (!route) {
    await showAppAlert(getLabel("favoriteLineUnavailable", "Deze lijn staat niet meer in de huidige dienstregeling."));
    return;
  }
  navigateToPage("lijn");
  await showLineSearchRoute(route);
}

function toggleLineFavorite(route) {
  const id = cleanText(route?.route_id);
  if (!id) return;
  const existingIndex = favoriteLines.findIndex((favorite) => normalize(favorite.id) === normalize(id));
  if (existingIndex >= 0) {
    favoriteLines.splice(existingIndex, 1);
  } else {
    favoriteLines.unshift({
      id,
      shortName: cleanText(route.route_short_name),
      longName: cleanText(route.route_long_name)
    });
    favoriteLines = favoriteLines.slice(0, 30);
  }
  saveTransitFavorites();
  renderHomeFavorites();
}

function toggleStopFavorite(stop) {
  const codes = [...new Set((stop?.codes || []).map((code) => normalizeHalteCode(code)).filter(isValidHalteCode))];
  if (!codes.length) return;
  const id = codes[0];
  const existingIndex = favoriteStops.findIndex((favorite) => favorite.id === id);
  if (existingIndex >= 0) {
    favoriteStops.splice(existingIndex, 1);
  } else {
    favoriteStops.unshift({ id, codes, name: cleanText(stop.name) });
    favoriteStops = favoriteStops.slice(0, 30);
  }
  saveTransitFavorites();
  renderHomeFavorites();
}

function removeTransitFavorite(type, id) {
  if (!id) return;
  if (type === "line") favoriteLines = favoriteLines.filter((favorite) => favorite.id !== id);
  if (type === "stop") favoriteStops = favoriteStops.filter((favorite) => favorite.id !== id);
  saveTransitFavorites();
  renderHomeFavorites();
}

const BB_STAR_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="fi" d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9Z"/></svg>';
function updateFavoriteButtonState() {
  const inlineFavoriteBtn = document.getElementById("favoriteInlineBtn");
  if (!inlineFavoriteBtn) {
    return;
  }

  const id = (inlineFavoriteBtn.dataset.id || currentVehicleId || voertuigInput.value || "").trim();
  if (!id) return;

  const isFav = favorites.includes(id);
  const label = isFav ? t("favoriteRemove") : t("favoriteAdd");
  inlineFavoriteBtn.innerHTML = BB_STAR_SVG;
  inlineFavoriteBtn.title = label;
  inlineFavoriteBtn.setAttribute("aria-label", label);
  inlineFavoriteBtn.setAttribute("aria-pressed", String(isFav));
  inlineFavoriteBtn.classList.toggle("is-favorite", isFav);
}

function toggleFavorite(explicitId = "") {
  const id = (explicitId || currentVehicleId || voertuigInput.value || "").trim();
  if (!id) return;
  if (favorites.includes(id)) {
    favorites = favorites.filter((x) => x !== id);
  } else {
    favorites.unshift(id);
    favorites = [...new Set(favorites)].slice(0, 20);
  }
  saveFavorites();
  renderFavorites();
  updateFavoriteButtonState();
  redrawHomeGtfsMapMarkers();
}

function saveFavoriteOrderFromDom() {
  if (!favoritesListEl) return;
  const nextFavorites = Array.from(favoritesListEl.querySelectorAll(".favorite-item"))
    .map((item) => item.getAttribute("data-id") || "")
    .filter(Boolean);
  if (!nextFavorites.length) return;
  favorites = nextFavorites;
  saveFavorites();
  updateFavoriteButtonState();
}

function beginFavoriteDrag(pointerEvent, item) {
  if (!(pointerEvent instanceof PointerEvent) || !item || !favoritesListEl) return;
  if (pointerEvent.button !== 0) return;
  if (pointerEvent.target instanceof Element && pointerEvent.target.closest(".favorite-action-btn")) return;
  favoriteDragState = {
    pointerId: pointerEvent.pointerId,
    item,
    started: false,
    startX: pointerEvent.clientX,
    startY: pointerEvent.clientY
  };
}

function updateFavoriteDrag(pointerEvent) {
  if (!favoriteDragState || !(pointerEvent instanceof PointerEvent) || !favoritesListEl) return;
  if (pointerEvent.pointerId !== favoriteDragState.pointerId) return;

  const moveDistance = Math.hypot(pointerEvent.clientX - favoriteDragState.startX, pointerEvent.clientY - favoriteDragState.startY);
  if (!favoriteDragState.started && moveDistance < 8) return;

  favoriteDragState.started = true;
  favoriteDragState.item.classList.add("is-dragging");
  const hoveredItem = document.elementFromPoint(pointerEvent.clientX, pointerEvent.clientY)?.closest(".favorite-item");
  if (!(hoveredItem instanceof HTMLElement) || hoveredItem === favoriteDragState.item || hoveredItem.parentElement !== favoritesListEl) return;

  const bounds = hoveredItem.getBoundingClientRect();
  const insertAfter = pointerEvent.clientY > bounds.top + bounds.height / 2;
  favoritesListEl.insertBefore(
    favoriteDragState.item,
    insertAfter ? hoveredItem.nextElementSibling : hoveredItem
  );
}

function endFavoriteDrag(pointerEvent) {
  if (!favoriteDragState || (pointerEvent instanceof PointerEvent && pointerEvent.pointerId !== favoriteDragState.pointerId)) return;
  const dragState = favoriteDragState;
  favoriteDragState = null;
  dragState.item.classList.remove("is-dragging");
  if (dragState.started) {
    favoriteDragSuppressUntil = Date.now() + 250;
    saveFavoriteOrderFromDom();
    window.setTimeout(() => {
      dragState.item.classList.remove("is-dragging");
    }, 0);
  }
}

function removeFavorite(id) {
  if (!id) return;
  favorites = favorites.filter((favoriteId) => favoriteId !== id);
  saveFavorites();
  renderFavorites();
  updateFavoriteButtonState();
  redrawHomeGtfsMapMarkers();
}

function restartRealtimeRefresh() {
  if (refresh) clearInterval(refresh);
  if (!currentVehicleId || realtimePausedByInactivity || isTrackingTemporarilyUnavailable()) return;
  refresh = setInterval(() => updateRealtime(currentVehicleId), updateIntervalMs);
}

function markUserInteraction(event) {
  lastUserInteractionAt = Date.now();
  resumeHomeGtfsMapAfterInteraction();
  if (!realtimePausedByInactivity || !currentVehicleId) return;
  const eventTarget = event?.target;
  const isSearchFieldKeyInteraction =
    event?.type === "keydown" &&
    eventTarget instanceof Element &&
    eventTarget === voertuigInput;
  realtimePausedByInactivity = false;
  restartRealtimeRefresh();
  if (!isSearchFieldKeyInteraction) {
    updateRealtime(currentVehicleId);
  }
}

function pauseRealtimeForInactivity() {
  if (!currentVehicleId || realtimePausedByInactivity) return;
  realtimePausedByInactivity = true;
  if (refresh) {
    clearInterval(refresh);
    refresh = null;
  }
  realtimeEl.textContent = t("idlePaused");
}

function initInactivityMonitor() {
  if (inactivityCheckHandle) return;
  inactivityCheckHandle = setInterval(() => {
    if (!currentVehicleId || realtimePausedByInactivity) return;
    const idleMs = Date.now() - lastUserInteractionAt;
    if (idleMs >= INACTIVITY_LIMIT_MS) {
      pauseRealtimeForInactivity();
    }
  }, INACTIVITY_CHECK_MS);

  ["pointerdown", "touchstart", "wheel", "scroll", "mousedown"].forEach((eventName) => {
    document.addEventListener(eventName, markUserInteraction, { passive: true });
  });
  document.addEventListener("keydown", markUserInteraction);
  window.addEventListener("focus", markUserInteraction);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) markUserInteraction();
  });
}

function initAppPreferences() {
  loadSettings();
  if (!hasStoredSettings) {
    settings = {
      ...settings,
      ...createDefaultSettings(detectPreferredLanguage())
    };
    saveSettings();
  }
  window.settings = settings;
  initializeRouteHistory();
  syncPlatformBodyClasses();
  syncHeaderActionPlacement();
  initAndroidViewportSupport();
  initPhoneAppZoomSupport();
  loadFavorites();
  loadTransitFavorites();
  window.setInterval(() => {
    if (favoriteLines.length) void loadFavoriteAlerts();
  }, 5 * 60 * 1000);
  settings.intervalMs = normalizeUpdateIntervalMs(settings.intervalMs);
  updateIntervalMs = settings.intervalMs;
  settings.language = normalizeLanguage(settings.language);
  settings.colorTheme = normalizeColorTheme(settings.colorTheme);
  syncPrimarySettingsControls();
  applyTheme(settings.theme);
  applyColorTheme(settings.colorTheme);
  applyAccessibilitySettings();
  applyTranslations();
  setFavoritesPanel(false);
  hideVehiclePhotoCard();
  setHomeGtfsMapVisible(getCurrentRouteState().view === "home");
  renderFavorites();
  scheduleNonCriticalTask(() => {
    void loadFeedStatus();
  }, 1500);
  updateFavoriteButtonState();
  resultsWrapEl.classList.remove("show");
  resultsGridEl.classList.remove("show");
  staticVehicleCardEl.hidden = true;
  realtimeVehicleCardEl.hidden = true;
  closeBtnEl.style.display = "none";
  setRealtimeMapVisibility(false);
  lastUpdateEl.hidden = true;
  lastUpdateEl.textContent = `${t("lastUpdate")}: -`;

  syncInstallButtonVisibility();
  initInactivityMonitor();
  if (shouldShowFirstRunSetup()) showFirstRunSetupModal();
}

searchBtn.addEventListener("click", () => zoekAlles({ closeKeyboard: true }));
function closeVehicleResults() {
  latestSearchToken += 1;
  setPageLoading(false);
  if (getCurrentRouteState().view !== "home") {
    window.history.back();
    return;
  }
  terug({ historyMode: "replace" });
}
closeBtnEl?.addEventListener("click", closeVehicleResults);
mobileVehicleCloseBtnEl?.addEventListener("click", closeVehicleResults);
appTitleBtnEl?.addEventListener("click", () => navigateToPage("home"));
[
  [navHomeBtn, "home"],
  [document.getElementById("navMapBtn"), "kaart"],
  [document.getElementById("homeMapOpenFullBtn"), "kaart"],
  [navHalteBtn, "halte"],
  [navLineBtn, "lijn"],
  [navMoreBtn, "menu"]
].forEach(([link, view]) => {
  link?.addEventListener("click", (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    navigateToPage(view === "menu" && currentPageView === "menu" ? "home" : view);
  });
});
favoritesBackdropEl?.addEventListener("click", (event) => {
  if (event.target === favoritesBackdropEl && isMobileMenuOverlay()) goBackFromRoutePage();
});
bindVehicleSuggestions(voertuigInput, () => {
  dismissPrimaryVehicleSearchInput({ closeKeyboard: true });
  zoekAlles({ closeKeyboard: true });
});
voertuigInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    const query = clampPrimaryVehicleQuery(voertuigInput.value).trim();
    const resolved = query ? resolveVehicleQuery(query, getVehicleInputResolvedId(voertuigInput)) : { bus: null, vehicleId: "" };
    const hasResolvedVehicle = !!resolved.bus;
    const hasActiveSuggestion =
      !!suggestieLijst &&
      !suggestieLijst.hidden &&
      Number(suggestieLijst.dataset.activeIndex || -1) >= 0;
    if (hasResolvedVehicle) {
      event.preventDefault();
      setVehicleInputResolvedId(voertuigInput, resolved.vehicleId || normalize(query));
      voertuigInput.value = getVehicleDisplayId(resolved.vehicleId || query);
      dismissPrimaryVehicleSearchInput({ closeKeyboard: true });
      zoekAlles({ queryOverride: resolved.vehicleId || query, closeKeyboard: true });
      return;
    }
    if (hasActiveSuggestion) {
      event.preventDefault();
      const activeIndex = Number(suggestieLijst.dataset.activeIndex || -1);
      const activeSuggestionEl = suggestieLijst.querySelector(`[data-index="${activeIndex}"]`);
      if (activeSuggestionEl instanceof HTMLElement) {
        activeSuggestionEl.click();
        return;
      }
    }
    event.preventDefault();
    dismissPrimaryVehicleSearchInput({ closeKeyboard: true });
    zoekAlles({ closeKeyboard: true });
  }
});
function retryHomeGtfsMap() {
  homeGtfsMapStarted = true;
  homeGtfsMapPausedByInactivity = false;
  startHomeGtfsMapRefresh();
  void refreshHomeGtfsMap({ force: true });
}
homeGtfsMapRefreshBtn?.addEventListener("click", retryHomeGtfsMap);
document.getElementById("homeGtfsMapRetryBtn")?.addEventListener("click", () => {
  retryHomeGtfsMap();
  homeGtfsMapPanelEl?.focus({ preventScroll: true });
});
document.getElementById("homeMapKindGroup")?.addEventListener("click", (event) => {
  const button = event.target instanceof Element ? event.target.closest("[data-map-kind]") : null;
  if (!button) return;
  homeMapViewState.kind = button.getAttribute("data-map-kind") || "";
  syncHomeMapKindButtons();
  void applyHomeMapFilter().catch((error) => console.warn("Kaartfilter toepassen mislukt", error));
});
document.getElementById("homeMapFindForm")?.addEventListener("submit", (event) => {
  event.preventDefault();
  const inputEl = document.getElementById("homeMapFindInput");
  const query = (inputEl?.value || "").trim();
  if (!query) {
    setHomeMapFindMessage(getLabel("mapFindEmpty", "Vul een voertuignummer in."));
    inputEl?.focus();
    return;
  }
  const snapshot = findHomeMapSnapshot(query);
  if (!snapshot) {
    setHomeMapFindMessage(fillTemplate(getLabel("mapFindNotFound", "Voertuig {id} rijdt nu niet op de kaart."), query));
    return;
  }
  setHomeMapFindMessage("");
  inputEl?.blur();
  void focusHomeMapVehicle(snapshot);
});
document.getElementById("homeMapFindInput")?.addEventListener("input", () => setHomeMapFindMessage(""));
document.getElementById("homeMapFollowStopBtn")?.addEventListener("click", () => setHomeMapFollow(""));
homeMapModelFilterEl?.addEventListener("change", () => {
  void applyHomeMapFilter().catch((error) => {
    console.warn("Kaartfilter toepassen mislukt", error);
    setHomeGtfsMapStatus(getLabel("homeGtfsMapError", "Live GTFS-kaart kon niet geladen worden."), "error");
  });
});
function handleFavoriteWidgetClick(event) {
  const target = event.target;
  if (!(target instanceof Element)) return;
  const removeButton = target.closest("[data-favorite-remove]");
  if (removeButton) {
    const type = removeButton.getAttribute("data-favorite-type") || "";
    const id = removeButton.getAttribute("data-favorite-remove") || "";
    if (type === "vehicle") removeFavorite(id);
    else removeTransitFavorite(type, id);
    return;
  }
  const openButton = target.closest("[data-favorite-type][data-favorite-id]");
  if (!openButton) return;
  const type = openButton.getAttribute("data-favorite-type") || "";
  const id = openButton.getAttribute("data-favorite-id") || "";
  if (type === "vehicle") {
    const bus = findBusById(id);
    setVehicleInputResolvedId(voertuigInput, id);
    voertuigInput.value = getVehicleDisplayId(bus || id) || id;
    zoekAlles({ historyMode: "push" });
  } else if (type === "line") {
    void openFavoriteLine(id);
  } else if (type === "stop") {
    const favorite = favoriteStops.find((entry) => entry.id === id);
    if (favorite) openHalteRealtime(favorite.codes);
  }
}
homeFavoritesPanelEl?.addEventListener("click", handleFavoriteWidgetClick);
homeFavoriteLinesEl?.addEventListener("click", handleFavoriteWidgetClick);
homeFavoriteStopsEl?.addEventListener("click", handleFavoriteWidgetClick);
homePhotoWidgetEl?.addEventListener("click", (event) => {
  const editButton = event.target instanceof Element ? event.target.closest("[data-widget-edit]") : null;
  if (editButton) {
    if (!settings.showPhotoWidget) {
      settings.showPhotoWidget = true;
      if (showPhotoWidgetToggle) showPhotoWidgetToggle.checked = true;
      saveSettings();
    }
    openPhotoWidgetSettings();
    return;
  }
  const button = event.target instanceof Element ? event.target.closest("[data-widget-open]") : null;
  if (!button) return;
  const id = button.getAttribute("data-widget-open");
  if (!id) return;
  const vehicle = findBusById(id);
  setVehicleInputResolvedId(voertuigInput, id);
  voertuigInput.value = getVehicleDisplayId(vehicle || id) || id;
  void zoekAlles({ historyMode: "push" });
});
document.getElementById("homeGtfsVehicleCard")?.addEventListener("click", (event) => {
  const target = event.target;
  if (!(target instanceof Element)) return;
  if (target.closest("[data-vehicle-card-close]")) {
    closeHomeGtfsVehicleCard();
    return;
  }
  const cardVehicleId = target.closest("[data-card-vehicle-id]")?.getAttribute("data-card-vehicle-id") || "";
  if (target.closest("[data-vehicle-card-follow]")) {
    const already = homeMapViewState.followId && normalizeLookup(homeMapViewState.followId) === normalizeLookup(cardVehicleId);
    setHomeMapFollow(already ? "" : cardVehicleId);
    return;
  }
  if (target.closest("[data-vehicle-card-favorite]")) {
    const snapshot = findHomeMapSnapshot(cardVehicleId);
    if (!snapshot) return;
    toggleFavorite(getHomeMapFavoriteId(snapshot));
    openHomeGtfsVehicleCardFor(snapshot);
    return;
  }
  const shareButton = target.closest("[data-vehicle-card-share]");
  if (shareButton) {
    void shareHomeMapVehicle(shareButton.getAttribute("data-share-url") || "", cardVehicleId);
    return;
  }
  const vehicleButton = target.closest("[data-home-gtfs-vehicle-id]");
  if (!vehicleButton) return;
  event.preventDefault();
  const vehicleId = vehicleButton.getAttribute("data-home-gtfs-vehicle-id") || "";
  void openHomeGtfsMapVehicle(vehicleId);
});
voertuigInput.addEventListener("input", () => {
  const clampedValue = clampPrimaryVehicleQuery(voertuigInput.value);
  if (voertuigInput.value !== clampedValue) {
    const selectionStart = voertuigInput.selectionStart;
    voertuigInput.value = clampedValue;
    if (typeof selectionStart === "number") {
      const nextCaret = Math.min(selectionStart, clampedValue.length);
      voertuigInput.setSelectionRange(nextCaret, nextCaret);
    }
  }
  if (getVehicleInputResolvedId(voertuigInput) && voertuigInput.value.trim() !== getVehicleDisplayId(getVehicleInputResolvedId(voertuigInput))) {
    setVehicleInputResolvedId(voertuigInput, "");
  }
});
voertuigInput.addEventListener("input", debounce(updateFavoriteButtonState, 150));
favoritesToggleBtn.addEventListener("click", () => navigateToPage(isMenuLikeView(currentPageView) ? "home" : "menu"));
favoritesPanelEl.addEventListener("click", (event) => {
  event.stopPropagation();
});
favoritesPanelCloseBtn?.addEventListener("click", goBackFromRoutePage);
favoritesListEl?.addEventListener("click", (event) => {
  const target = event.target;
  if (!(target instanceof Element)) return;
  const actionBtn = target.closest(".favorite-action-btn");
  if (!actionBtn) return;
  const favoriteItem = actionBtn.closest(".favorite-item");
  const id = favoriteItem?.getAttribute("data-id") || "";
  const action = actionBtn.getAttribute("data-action");
  if (action === "remove") removeFavorite(id);
});
favoritesListEl?.addEventListener("pointerdown", (event) => {
  const item = event.target instanceof Element ? event.target.closest(".favorite-item") : null;
  if (!(item instanceof HTMLElement)) return;
  beginFavoriteDrag(event, item);
});
document.addEventListener("pointermove", (event) => {
  updateFavoriteDrag(event);
});
document.addEventListener("pointerup", (event) => {
  endFavoriteDrag(event);
});
document.addEventListener("pointercancel", (event) => {
  endFavoriteDrag(event);
});
halteSearchToggleBtn?.addEventListener("click", (event) => {
  event.preventDefault();
  event.stopPropagation();
  showHalteSearchModal();
});
lineSearchToggleBtn?.addEventListener("click", (event) => {
  event.preventDefault();
  event.stopPropagation();
  showLineSearchModal();
});
haltecodeSearchBtn?.addEventListener("click", () => searchHaltes());
halteNearbyBtnEl?.addEventListener("click", () => {
  void findNearbyStops();
});
halteNearbyResultsEl?.addEventListener("click", (event) => {
  const target = event.target;
  if (!(target instanceof Element)) return;
  const favoriteButton = target.closest("[data-nearby-favorite]");
  const nearbyStops = halteNearbyResultsEl._nearbyStops || [];
  if (favoriteButton) {
    const stop = nearbyStops[Number(favoriteButton.getAttribute("data-nearby-favorite"))];
    if (!stop) return;
    toggleStopFavorite(stop);
    renderNearbyStops(nearbyStops, realtimeFeedCacheData ? getRealtimeFeedDerivedData(realtimeFeedCacheData) : null);
    return;
  }
  const openButton = target.closest("[data-nearby-open]");
  if (openButton) {
    const stop = nearbyStops[Number(openButton.getAttribute("data-nearby-open"))];
    if (stop) openHalteRealtime(stop.codes);
  }
});
haltecodeInputEl?.addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    event.preventDefault();
    searchHaltes();
  }
});
haltecodeInputEl?.addEventListener("input", () => {
  clearTransitLinkParameter("stop");
});
haltecodeInputEl?.addEventListener("input", debounce(() => {
  void updateHalteSuggestions();
}, 200));
vasteDataEl.addEventListener("click", (event) => {
  const target = event.target;
  if (!(target instanceof Element)) return;
  const inlineFavoriteBtn = target.closest("#favoriteInlineBtn");
  if (inlineFavoriteBtn) {
    const id = inlineFavoriteBtn.getAttribute("data-id") || "";
    toggleFavorite(id);
    return;
  }

  const reportMissingVehicleBtn = target.closest("#reportMissingVehicleBtn, [data-report-vehicle]");
  if (reportMissingVehicleBtn) {
    showReportModal();
    return;
  }

  const compareButton = target.closest("#vehicleCompareBtn");
  if (compareButton) {
    showCompareModal();
  }
  const ownerLink = target.closest("[data-owner-link]");
  if (ownerLink) {
    const name = ownerLink.getAttribute("data-owner-link");
    const group = getVehicleCatalog().owners.find((g) => g.key === normalizeSearchText(name));
    if (group) void openSearchPage(name, { group });
    return;
  }
  const pdfButton = target.closest("[data-vehicle-pdf]");
  if (pdfButton) {
    void downloadVehiclePdf(pdfButton.getAttribute("data-vehicle-pdf") || currentVehicleId);
  }
});
intervalSelect.addEventListener("change", () => {
  settings.intervalMs = normalizeUpdateIntervalMs(intervalSelect.value);
  intervalSelect.value = String(settings.intervalMs);
  updateIntervalMs = settings.intervalMs;
  saveSettings();
  restartRealtimeRefresh();
});
showHomeRealtimeMapToggle?.addEventListener("change", () => {
  settings.showHomeRealtimeMap = showHomeRealtimeMapToggle.checked;
  if (homeMapIntervalSelect) homeMapIntervalSelect.disabled = !settings.showHomeRealtimeMap;
  saveSettings();
  setHomeGtfsMapVisible(getCurrentRouteState().view === "home");
  restartHomeGtfsMapRefresh();
  if (settings.showHomeRealtimeMap) {
    homeGtfsMapStarted = true;
    void refreshHomeGtfsMap({ force: true });
  }
});
showFavoriteWidgetToggle?.addEventListener("change", () => {
  settings.showFavoriteWidget = showFavoriteWidgetToggle.checked;
  saveSettings();
  renderHomeFavorites();
});
showPhotoWidgetToggle?.addEventListener("change", () => {
  settings.showPhotoWidget = showPhotoWidgetToggle.checked;
  saveSettings();
  renderPhotoWidget();
});
[homePhotoWidgetListEl, document.getElementById("photoWidgetSlots"), document.getElementById("photoWidgetResults")].forEach((container) => {
  container?.addEventListener("error", (event) => {
    const image = event.target;
    if (!(image instanceof HTMLImageElement)) return;
    console.warn("Widgetfoto laden mislukt", image.src);
    const message = document.createElement("span");
    message.className = "widget-photo-error";
    message.textContent = getLabel("photoUploadEmptyTitle", "Foto niet beschikbaar");
    image.replaceWith(message);
  }, true);
});
homeMapIntervalSelect?.addEventListener("change", () => {
  settings.homeMapRefreshIntervalSec = normalizeHomeMapRefreshIntervalSec(homeMapIntervalSelect.value);
  homeMapIntervalSelect.value = String(settings.homeMapRefreshIntervalSec);
  saveSettings();
  restartHomeGtfsMapRefresh();
});
textScaleSelect?.addEventListener("change", () => {
  settings.textScale = normalizeTextScale(textScaleSelect.value);
  textScaleSelect.value = settings.textScale;
  applyAccessibilitySettings();
  saveSettings();
});
highContrastToggle?.addEventListener("change", () => {
  settings.highContrast = highContrastToggle.checked;
  applyAccessibilitySettings();
  saveSettings();
});
reduceMotionToggle?.addEventListener("change", () => {
  settings.reduceMotion = reduceMotionToggle.checked;
  applyAccessibilitySettings();
  saveSettings();
});
themeSelect.addEventListener("change", () => {
  settings.theme = themeSelect.value;
  saveSettings();
  applyTheme(settings.theme);
});
colorThemeSelect.addEventListener("change", () => {
  settings.colorTheme = normalizeColorTheme(colorThemeSelect.value);
  colorThemeSelect.value = settings.colorTheme;
  saveSettings();
  applyColorTheme(settings.colorTheme);
});
languageSelect.addEventListener("change", () => {
  settings.language = languageSelect.value;
  saveSettings();
  applyTranslations();
  refreshVisibleLocalizedState();
  renderFavorites();
});
timeFormatSelect?.addEventListener("change", () => {
  settings.timeFormat = timeFormatSelect.value === "12h" ? "12h" : "24h";
  timeFormatSelect.value = settings.timeFormat;
  saveSettings();
  refreshVisibleLocalizedState();
});
footerReviewBtn?.addEventListener("click", showReviewModal);
footerTermsBtn?.addEventListener("click", showTermsModal);
document.addEventListener("click", (event) => {
  if (!(event.target instanceof Element)) return;
  if (event.target.closest("[data-quick-upload]")) {
    openPhotoUploadForm();
    return;
  }
  const action = event.target.closest("[data-menu-action]")?.getAttribute("data-menu-action");
  if (action === "info") showInfoModal();
  if (action === "feedback") document.getElementById("footerReviewBtn")?.click();
  if (action === "terms") document.getElementById("footerTermsBtn")?.click();
}, { capture: true });
document.addEventListener("click", (event) => {
  const navButton = event.target instanceof Element ? event.target.closest("[data-footer-nav]") : null;
  if (!navButton) return;
  const view = navButton.getAttribute("data-footer-nav");
  navigateToPage(view);
  const reduce = document.documentElement.getAttribute("data-reduce-motion") === "true";
  window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
}, { capture: true });

reviewModalCloseBtn?.addEventListener("click", hideReviewModal);
reviewModalDoneBtn?.addEventListener("click", hideReviewModal);
reviewModalEl?.addEventListener("click", (event) => {
  if (event.target === reviewModalEl) hideReviewModal();
});
reportModalCloseBtn?.addEventListener("click", hideReportModal);
reportModalDoneBtn?.addEventListener("click", hideReportModal);
reportModalEl?.addEventListener("click", (event) => {
  if (event.target === reportModalEl) hideReportModal();
});
vehiclePhotoUploadBtn?.addEventListener("click", () => openPhotoUploadForm({ vehicleId: currentPhotoVehicleId || "" }));
vehiclePhotoAddBtn?.addEventListener("click", () => openPhotoUploadForm({ vehicleId: currentPhotoVehicleId || "" }));
photoUploadModalCloseBtn?.addEventListener("click", hidePhotoUploadModal);
photoUploadFormEl?.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!photoUploadSubmitEl || !photoUploadStatusEl || photoUploadSubmitting) return;
  if (!validatePhotoUploadForm()) return;
  const formData = new FormData(photoUploadFormEl);
  if (!formData.get("cf-turnstile-response")) {
    photoUploadStatusEl.dataset.state = "error";
    photoUploadStatusEl.textContent = getLabel("uploadVerifyFirst", "Wacht tot de beveiligingscontrole klaar is en probeer het opnieuw.");
    return;
  }
  setPhotoUploadSending(true);
  photoUploadStatusEl.dataset.state = "sending";
  photoUploadStatusEl.textContent = getLabel("uploadSending", "Foto wordt verstuurd…");
  try {
    const originalPhoto = formData.get("photo");
    if (originalPhoto instanceof File) {
      const preparedPhoto = await preparePhotoForUpload(originalPhoto);
      if (preparedPhoto !== originalPhoto) formData.set("photo", preparedPhoto, preparedPhoto.name);
    }
    await fetchWithTimeout("/photo-upload", { method: "POST", body: formData }, 90000);
    try {
      localStorage.setItem(PHOTO_UPLOAD_NAME_KEY, String(formData.get("photographer") || "").trim());
    } catch (_) {
      // Opslag is optioneel.
    }
    const vehicleLabel = String(formData.get("vehicle") || "").trim();
    photoUploadStatusEl.textContent = "";
    delete photoUploadStatusEl.dataset.state;
    if (photoUploadSuccessTextEl) {
      photoUploadSuccessTextEl.textContent = fillTemplate(
        getLabel("uploadSuccessVehicle", "Je foto van voertuig {id} is ontvangen. We controleren ze en zetten ze daarna online."),
        vehicleLabel
      );
    }
    photoUploadFormEl.hidden = true;
    if (photoUploadSuccessEl) photoUploadSuccessEl.hidden = false;
    getPhotoUploadEl("photoUploadDoneBtn")?.focus();
  } catch (error) {
    console.warn("Foto insturen mislukt", error);
    photoUploadStatusEl.dataset.state = "error";
    const uploadErrorMessages = {
      "monthly-limit": getLabel("uploadLimitReached", "De uploadlimiet voor deze maand is bereikt. Probeer het later opnieuw."),
      unavailable: getLabel("photoUploadServerUnavailable", "Foto insturen is tijdelijk niet beschikbaar. Probeer het later opnieuw."),
      verification: getLabel("photoUploadVerificationUnavailable", "De beveiligingscontrole is mislukt. Probeer het opnieuw."),
      origin: getLabel("photoUploadInvalidOrigin", "Foto insturen is alleen beschikbaar via de officiële BUSBIB-website."),
      invalid: getLabel("uploadInvalidFields", "Niet alle velden zijn correct ingevuld. Controleer het formulier."),
      image: getLabel("uploadWrongType", "Dit bestandstype wordt niet ondersteund. Kies een JPEG-, PNG- of WebP-foto."),
      size: getLabel("uploadTooLarge", "Deze foto is groter dan 8 MB. Kies een kleinere versie.")
    };
    const code = error?.photoUploadError;
    if (code) photoUploadStatusEl.dataset.code = code; else delete photoUploadStatusEl.dataset.code;
    photoUploadStatusEl.textContent = uploadErrorMessages[code]
      || (navigator.onLine === false
        ? getLabel("uploadOffline", "Je bent offline. Controleer je verbinding en probeer het opnieuw.")
        : getLabel("uploadFailed", "Versturen mislukt. Probeer het later opnieuw."));
    if (code === "image" || code === "size") setPhotoUploadFieldError("photoUploadFile", uploadErrorMessages[code]);
    if (photoUploadChallengeId !== null && window.turnstile) window.turnstile.reset(photoUploadChallengeId);
  } finally {
    setPhotoUploadSending(false);
    // Na een poging is het Turnstile-token verbruikt: de knop gaat weer aan zodra de nieuwe controle klaar is.
    if (photoUploadSubmitEl && photoUploadChallengeId !== null) photoUploadSubmitEl.disabled = true;
  }
});
getPhotoUploadEl("photoUploadFile")?.addEventListener("change", renderPhotoUploadPreview);
getPhotoUploadEl("photoUploadSwitchBtn")?.addEventListener("click", () => {
  setPhotoUploadMode(photoUploadState.mode === "locked" ? "free" : "locked");
  const target = photoUploadState.mode === "locked" ? getPhotoUploadEl("photoUploadPhotographer") : getPhotoUploadEl("photoUploadVehicle");
  target?.focus();
});
getPhotoUploadEl("photoUploadVehicle")?.addEventListener("input", () => setPhotoUploadFieldError("photoUploadVehicle", ""));
getPhotoUploadEl("photoUploadPhotographer")?.addEventListener("input", () => setPhotoUploadFieldError("photoUploadPhotographer", ""));
getPhotoUploadEl("photoUploadConsent")?.addEventListener("change", () => setPhotoUploadFieldError("photoUploadConsent", ""));
(() => {
  const dropEl = getPhotoUploadEl("photoUploadDrop");
  const fileInput = getPhotoUploadEl("photoUploadFile");
  if (!dropEl || !fileInput) return;
  ["dragenter", "dragover"].forEach((type) => dropEl.addEventListener(type, (event) => {
    event.preventDefault();
    dropEl.classList.add("is-dragging");
  }));
  ["dragleave", "dragend", "drop"].forEach((type) => dropEl.addEventListener(type, () => dropEl.classList.remove("is-dragging")));
  dropEl.addEventListener("drop", (event) => {
    event.preventDefault();
    const file = event.dataTransfer?.files?.[0];
    if (!file) return;
    try {
      const transfer = new DataTransfer();
      transfer.items.add(file);
      fileInput.files = transfer.files;
    } catch (_) {
      return;
    }
    renderPhotoUploadPreview();
  });
})();
getPhotoUploadEl("photoUploadAnotherBtn")?.addEventListener("click", () => {
  resetPhotoUploadForm({ keepMode: true });
  if (photoUploadChallengeId !== null && window.turnstile) window.turnstile.reset(photoUploadChallengeId);
  (photoUploadState.mode === "locked" ? getPhotoUploadEl("photoUploadFile") : getPhotoUploadEl("photoUploadVehicle"))?.focus();
});
getPhotoUploadEl("photoUploadDoneBtn")?.addEventListener("click", hidePhotoUploadModal);
getPhotoUploadEl("moreUploadPhotoBtn")?.addEventListener("click", () => openPhotoUploadForm());
getPhotoUploadEl("footerUploadBtn")?.addEventListener("click", () => openPhotoUploadForm());
photoUploadModalEl?.addEventListener("click", (event) => {
  if (event.target === photoUploadModalEl) hidePhotoUploadModal();
});
termsModalCloseBtn?.addEventListener("click", hideTermsModal);
termsModalDoneBtn?.addEventListener("click", hideTermsModal);
termsModalEl?.addEventListener("click", (event) => {
  if (event.target === termsModalEl) hideTermsModal();
});
weatherModalCloseBtn?.addEventListener("click", hideWeatherModal);
weatherModalDoneBtn?.addEventListener("click", hideWeatherModal);
weatherModalEl?.addEventListener("click", (event) => {
  if (event.target === weatherModalEl) hideWeatherModal();
});
funnyModalCloseBtn?.addEventListener("click", hideFunnyModal);
funnyModalEl?.addEventListener("click", (event) => {
  if (event.target === funnyModalEl) hideFunnyModal();
});
compareModalCloseBtn?.addEventListener("click", hideCompareModal);
compareModalCancelBtn?.addEventListener("click", hideCompareModal);
compareClearBtn?.addEventListener("click", clearComparison);
vehiclePhotoPrevBtn?.addEventListener("click", () => {
  if (currentVehiclePhotoEntries.length < 2) return;
  currentVehiclePhotoIndex = (currentVehiclePhotoIndex - 1 + currentVehiclePhotoEntries.length) % currentVehiclePhotoEntries.length;
  renderActiveVehiclePhoto();
});
vehiclePhotoNextBtn?.addEventListener("click", () => {
  if (currentVehiclePhotoEntries.length < 2) return;
  currentVehiclePhotoIndex = (currentVehiclePhotoIndex + 1) % currentVehiclePhotoEntries.length;
  renderActiveVehiclePhoto();
});
vehiclePhotoFullscreenBtn?.addEventListener("click", showVehiclePhotoViewer);
bindVehiclePhotoActionMenu(vehiclePhotoCardActionsBtn, vehiclePhotoCardActionsMenuEl);
bindVehiclePhotoActionMenu(vehiclePhotoViewerActionsBtn, vehiclePhotoViewerActionsMenuEl);
document.addEventListener("click", (event) => {
  const target = event.target;
  if (!(target instanceof Element) || !target.closest(".vehicle-photo-actions")) {
    closeVehiclePhotoActionMenus();
  }
});
document.addEventListener("focusin", (event) => {
  const target = event.target;
  if (!(target instanceof Element) || !target.closest(".vehicle-photo-actions")) {
    closeVehiclePhotoActionMenus();
  }
});
vehiclePhotoFrameEl?.addEventListener("click", (event) => {
  if (event.target === vehiclePhotoImgEl && vehiclePhotoImgEl?.classList.contains("is-visible")) {
    showVehiclePhotoViewer();
  }
});
vehiclePhotoViewerCloseBtn?.addEventListener("click", hideVehiclePhotoViewer);
vehiclePhotoViewerEl?.addEventListener("click", (event) => {
  if (event.target === vehiclePhotoViewerEl) hideVehiclePhotoViewer();
});
vehiclePhotoViewerPrevBtn?.addEventListener("click", () => {
  if (currentVehiclePhotoEntries.length < 2) return;
  currentVehiclePhotoIndex = (currentVehiclePhotoIndex - 1 + currentVehiclePhotoEntries.length) % currentVehiclePhotoEntries.length;
  renderActiveVehiclePhoto();
});
vehiclePhotoViewerNextBtn?.addEventListener("click", () => {
  if (currentVehiclePhotoEntries.length < 2) return;
  currentVehiclePhotoIndex = (currentVehiclePhotoIndex + 1) % currentVehiclePhotoEntries.length;
  renderActiveVehiclePhoto();
});
compareModalConfirmBtn?.addEventListener("click", async () => {
  const query = compareVehicleInputEl?.value.trim() || "";
  if (!query) return;
  if (voertuigen.length === 0) await laadVoertuigen();
  const resolved = resolveVehicleQuery(query, getVehicleInputResolvedId(compareVehicleInputEl));
  const resolvedId = resolved.vehicleId || normalize(query);
  if (!resolved.bus) {
    await showAppAlert(getLabel("compareNoSecondFound", "Geen tweede voertuig gevonden."));
    return;
  }
  if (compareEditTarget === "compare" && resolvedId === currentVehicleId) {
    await showAppAlert(getLabel("compareChooseDifferent", "Kies een ander voertuig om te vergelijken."));
    return;
  }
  if (compareEditTarget === "base") {
    if (resolvedId === compareVehicleId) {
      await showAppAlert(getLabel("compareChooseDifferent", "Kies een ander voertuig om te vergelijken."));
      return;
    }
    const nextCompareId = compareVehicleId;
    hideCompareModal();
    setVehicleInputResolvedId(voertuigInput, resolvedId);
    voertuigInput.value = getVehicleDisplayId(resolvedId);
    await zoekAlles();
    if (nextCompareId && nextCompareId !== currentVehicleId) {
      compareVehicleId = nextCompareId;
      renderComparison();
    }
    return;
  }
  compareVehicleId = resolvedId;
  hideCompareModal();
  if (compareVehicleId) {
    renderComparison();
  }
});
compareVehicleInputEl?.addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    event.preventDefault();
    compareModalConfirmBtn?.click();
  }
});
compareModalEl?.addEventListener("click", (event) => {
  if (event.target === compareModalEl) hideCompareModal();
});
compareCardEl?.addEventListener("click", (event) => {
  if (event.target === compareCardEl) clearComparison();
});
compareContentEl?.addEventListener("click", (event) => {
  const target = event.target;
  if (!(target instanceof Element)) return;
  const pick = target.closest("[data-compare-target]");
  if (pick) { showComparePicker(pick.getAttribute("data-compare-target") || "compare"); return; }
  if (target.closest("[data-compare-swap]")) {
    const nextBase = compareVehicleId;
    compareVehicleId = currentVehicleId;
    setVehicleInputResolvedId(voertuigInput, nextBase);
    voertuigInput.value = getVehicleDisplayId(nextBase) || nextBase;
    void zoekAlles({ historyMode: "replace" });
    return;
  }
  const open = target.closest("[data-compare-open]");
  if (open) {
    const id = open.getAttribute("data-compare-open");
    clearComparison();
    setVehicleInputResolvedId(voertuigInput, id);
    voertuigInput.value = getVehicleDisplayId(id) || id;
    void zoekAlles({ historyMode: "push" });
  }
});
compareContentEl?.addEventListener("change", (event) => {
  if (!(event.target instanceof HTMLInputElement) || !event.target.matches("[data-compare-diff]")) return;
  compareOnlyDifferences = event.target.checked;
  compareContentEl.querySelector(".bb-cmp-rows")?.classList.toggle("only-diff", compareOnlyDifferences);
});
infoModalCloseBtn?.addEventListener("click", hideInfoModal);
infoModalOkBtn?.addEventListener("click", hideInfoModal);
resetSiteDataBtn?.addEventListener("click", () => {
  void resetSiteData();
});
document.getElementById("settingsResetBtn")?.addEventListener("click", () => {
  void resetSiteData();
});
infoModalEl?.addEventListener("click", (event) => {
  if (event.target === infoModalEl) hideInfoModal();
});
installGuideCloseBtn?.addEventListener("click", hideInstallGuideModal);
installGuideOkBtn?.addEventListener("click", hideInstallGuideModal);
installGuideModalEl?.addEventListener("click", (event) => {
  if (event.target === installGuideModalEl) hideInstallGuideModal();
});
firstRunModalEl?.addEventListener("click", (event) => {
  const target = event.target instanceof Element ? event.target : null;
  if (!target) return;
  const lang = target.closest("[data-ob-lang]");
  if (lang) { applyFirstRunChange({ language: lang.getAttribute("data-ob-lang") }); return; }
  const theme = target.closest("[data-ob-theme]");
  if (theme) { applyFirstRunChange({ theme: theme.getAttribute("data-ob-theme") }); return; }
  const color = target.closest("[data-ob-color]");
  if (color) { applyFirstRunChange({ colorTheme: color.getAttribute("data-ob-color") }); return; }
  const text = target.closest("[data-ob-text]");
  if (text) { applyFirstRunChange({ textScale: text.getAttribute("data-ob-text") }); return; }
  if (target.closest("#obPrimaryBtn")) {
    if (firstRunScreen === 1) setFirstRunScreen(2);
    else completeFirstRunSetup();
    return;
  }
  if (target.closest("#obSecondaryBtn")) {
    if (firstRunScreen === 1) completeFirstRunSetup();
    else setFirstRunScreen(1);
  }
});
firstRunModalEl?.addEventListener("change", (event) => {
  const target = event.target;
  if (!(target instanceof HTMLInputElement)) return;
  if (target.id === "obMapToggle") applyFirstRunChange({ showHomeRealtimeMap: target.checked });
  if (target.id === "obMotionToggle") applyFirstRunChange({ reduceMotion: target.checked });
  if (target.id === "obContrastToggle") applyFirstRunChange({ highContrast: target.checked });
});
appDialogCloseBtn?.addEventListener("click", () => closeAppDialog(false));
appDialogCancelBtn?.addEventListener("click", () => closeAppDialog(false));
appDialogConfirmBtn?.addEventListener("click", () => closeAppDialog(true));
appDialogModalEl?.addEventListener("click", (event) => {
  if (event.target === appDialogModalEl) closeAppDialog(false);
});
halteSearchCloseBtn?.addEventListener("click", hideHalteSearchModal);
lineSearchCloseBtn?.addEventListener("click", hideLineSearchModal);
lineSearchFormEl?.addEventListener("submit", (event) => {
  event.preventDefault();
  void searchLines();
});
const scheduleLineSearchSuggestions = debounce(() => {
  void updateLineSearchSuggestions().catch((error) => {
    console.error("Lijnsuggesties laden mislukt", error);
    setLineSearchStatus(
      getLabel("lineSearchError", "Lijngegevens konden niet worden opgehaald. Probeer het later opnieuw."),
      true
    );
  });
}, 180);
lineSearchInputEl?.addEventListener("input", () => {
  clearTransitLinkParameter("route");
  lineSearchRequestToken += 1;
  clearLineSearchSuggestions();
  clearLineSearchResults();
  setLineSearchStatus("");
  scheduleLineSearchSuggestions();
});
lineSearchInputEl?.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !lineSearchSubmitBtn?.disabled) {
    const firstSuggestion = lineSearchSuggestionsEl?.querySelector("[data-line-suggestion-type]");
    if (!(firstSuggestion instanceof HTMLButtonElement)) return;
    event.preventDefault();
    firstSuggestion.click();
  }
});
lineSearchSuggestionsEl?.addEventListener("click", (event) => {
  const target = event.target;
  if (!(target instanceof Element)) return;
  const suggestion = target.closest("[data-line-suggestion-type]");
  if (!(suggestion instanceof HTMLButtonElement)) return;
  const routeId = normalize(suggestion.dataset.routeId);
  const route = routesById.get(routeId);
  if (route) void showLineSearchRoute(route);
});
lineSearchResultsEl?.addEventListener("click", (event) => {
  const target = event.target;
  if (!(target instanceof Element)) return;
  const shareButton = target.closest("[data-share-line]");
  if (shareButton) {
    void shareTransitLink("line", shareButton.getAttribute("data-share-line") || "");
    return;
  }
  const favoriteButton = target.closest("[data-line-favorite-toggle]");
  if (favoriteButton) {
    const routeId = favoriteButton.getAttribute("data-line-favorite-toggle") || "";
    const route = routesById.get(normalize(routeId));
    if (!route) return;
    toggleLineFavorite(route);
    const isFavorite = favoriteLines.some((favorite) => normalize(favorite.id) === normalize(routeId));
    const label = isFavorite ? t("favoriteRemove") : t("favoriteAdd");
    favoriteButton.classList.toggle("is-favorite", isFavorite);
    favoriteButton.setAttribute("aria-pressed", String(isFavorite));
    favoriteButton.setAttribute("aria-label", label);
    favoriteButton.textContent = isFavorite ? "★" : "☆";
    return;
  }
  const vehicleButton = target.closest("[data-line-vehicle-id]");
  if (!(vehicleButton instanceof HTMLButtonElement)) return;
  openLineSearchVehicle(vehicleButton.getAttribute("data-line-vehicle-id") || "");
});
settingsInfoBtn?.addEventListener("click", () => {
  showInfoModal();
});
document.addEventListener("keydown", (event) => {
  const openPhotoActionMenu = [
    [vehiclePhotoCardActionsBtn, vehiclePhotoCardActionsMenuEl],
    [vehiclePhotoViewerActionsBtn, vehiclePhotoViewerActionsMenuEl]
  ].find(([, menu]) => menu && !menu.hidden);
  if (openPhotoActionMenu && event.key === "Escape") {
    event.preventDefault();
    event.stopPropagation();
    closeVehiclePhotoActionMenus(openPhotoActionMenu[0]);
    return;
  }
  const activeOverlayEl = getTopInteractiveOverlay();
  if (activeOverlayEl === vehiclePhotoViewerEl && currentVehiclePhotoEntries.length > 1) {
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      vehiclePhotoViewerPrevBtn?.click();
      return;
    }
    if (event.key === "ArrowRight") {
      event.preventDefault();
      vehiclePhotoViewerNextBtn?.click();
      return;
    }
  }
  if (activeOverlayEl && event.key === "Tab" && trapInteractiveOverlayFocus(event, activeOverlayEl)) {
    return;
  }
  const isBackKey = event.key === "Escape" || event.key === "GoBack" || event.key === "BrowserBack";
  if (isBackKey && activeOverlayEl) {
    event.preventDefault();
    closeInteractiveOverlay(activeOverlayEl);
    return;
  }
  if (isTvSuggestionNavigationActive()) {
    return;
  }
});
window.addEventListener("online", () => {
  verifyInternetConnection(true).catch(() => {});
});
window.addEventListener("offline", () => {
  lastVerifiedInternetAt = Date.now();
  lastVerifiedInternetState = false;
  setOfflineOverlayVisible(true);
});
window.addEventListener("popstate", () => {
  const fromView = currentVehicleId ? "vehicle" : currentPageView;
  const nextState = getRouteStateFromLocation();
  const toView = nextState.bus ? "vehicle" : nextState.view;
  const tabSwitch = window.location.pathname.replace(/\/+$/, "") !== "/search"
    && BB_TAB_ORDER.includes(toView === "vehicle" ? "home" : toView)
    && (fromView === "vehicle" ? "home" : fromView) !== (toView === "vehicle" ? "home" : toView);
  if (tabSwitch) bbRunPageTransition(fromView, toView, () => { void applyRouteStateFromLocation(); });
  else void applyRouteStateFromLocation();
});
window.addEventListener("resize", () => {
  syncRoutePageBodyState();
  setFavoritesPanel(isMenuLikeView(getRouteStateFromLocation().view));
});
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && homeGtfsMapStarted && !homeGtfsMapPanelEl?.hidden) {
    void refreshHomeGtfsMap().catch((error) => console.warn("GTFS-overzichtskaart hervatten mislukt", error));
  }
});

// Helper: CSV parser that respects quoted fields
function parseCSVLine(line, delimiter = ','){
  const hasEscapedQuote = line.indexOf('""') !== -1;
  if (!hasEscapedQuote) {
    // Snelle paden voor de gewone gevallen: geen quotes, of elk veld volledig tussen quotes.
    let fields = null;
    if (line.indexOf('"') === -1) {
      fields = line.split(delimiter);
    } else if (line.charCodeAt(0) === 34 && line.charCodeAt(line.length - 1) === 34 && line.length > 1) {
      const parts = line.slice(1, -1).split('"' + delimiter + '"');
      if (parts.every((part) => part.indexOf('"') === -1)) fields = parts;
    }
    if (fields) {
      for (let i = 0; i < fields.length; i++) fields[i] = fields[i].trim();
      return fields;
    }
  }
  const fields = [];
  let cur = "";
  let inQuotes = false;
  for(let i=0;i<line.length;i++){
    const ch = line[i];
    if(ch === '"'){
      if(inQuotes && line[i+1] === '"') { cur += '"'; i++; }
      else { inQuotes = !inQuotes; }
    } else if(ch === delimiter && !inQuotes){
      fields.push(cur);
      cur = "";
    } else { cur += ch; }
  }
  fields.push(cur);
  return fields.map(f => f.trim().replace(/^"|"$/g, ''));
}

function parseDelimitedTable(text, options = {}) {
  const {
    delimiter = ",",
    commentPrefix = "",
    sourceLabel = "bestand"
  } = options;
  const source = String(text || "");
  const length = source.length;
  let headers = null;
  const rows = [];
  let position = 0;

  while (position < length) {
    let lineEnd = source.indexOf("\n", position);
    if (lineEnd === -1) lineEnd = length;
    const line = source.slice(position, lineEnd).trim();
    position = lineEnd + 1;
    if (!line || (commentPrefix && line.startsWith(commentPrefix))) continue;

    if (!headers) {
      headers = parseCSVLine(line, delimiter).map((header) => header.trim());
      continue;
    }
    const values = parseCSVLine(line, delimiter);
    const record = {};
    for (let i = 0; i < headers.length; i++) {
      record[headers[i]] = values[i] || "/";
    }
    rows.push(record);
  }

  if (!headers) {
    throw new Error(`${sourceLabel} bevat geen bruikbare gegevens`);
  }

  return { headers, rows };
}

// Helper: normalize ids/strings for matching
const normalize = s => (s||"").toString().replace(/"/g, "").trim();
function isHiddenAlphaVehicleId(value = "") {
  return /^A\d{4,6}$/i.test(normalize(value));
}
function getVisibleVehicleId(value = "") {
  const normalized = normalize(value);
  return isHiddenAlphaVehicleId(normalized) ? normalized.slice(1) : normalized;
}
function getVehicleDisplayId(vehicleOrId) {
  if (vehicleOrId && typeof vehicleOrId === "object") {
    return getVisibleVehicleId(vehicleOrId.Voertuignummer || "");
  }
  return getVisibleVehicleId(vehicleOrId || "");
}
function getVehicleKind(vehicleOrId) {
  const vehicle = vehicleOrId && typeof vehicleOrId === "object"
    ? vehicleOrId
    : findVehicleFromGtfsVehicleId(vehicleOrId);
  return vehicle?.Voertuigsoort === "tram" ? "tram" : "bus";
}
function buildVehicleKindIconMarkup(vehicleOrId) {
  if (getVehicleKind(vehicleOrId) === "tram") {
    return '<svg class="vehicle-kind-icon vehicle-kind-icon--tram" viewBox="0 0 24 24" focusable="false" aria-hidden="true"><path d="M2.5 2.5h19M12 2.5v2M8.5 7 12 4.5 15.5 7"/><path class="fi" d="M7 7h10a2 2 0 0 1 2 2v8H5V9a2 2 0 0 1 2-2Z"/><path d="M8 9.5h8V13H8zM8.5 15.5h.1m6.8 0h.1"/><path d="M2.5 21.5h19M8 17l-1.5 4.5m9.5-4.5 1.5 4.5"/></svg>';
  }
  return '<svg class="vehicle-kind-icon vehicle-kind-icon--bus" viewBox="0 0 24 24" focusable="false" aria-hidden="true"><path class="fi" d="M4.5 5h15A1.5 1.5 0 0 1 21 6.5V15.5H3V6.5A1.5 1.5 0 0 1 4.5 5Z"/><path d="M3 11h18M8.5 5v6M14 5v6M19.5 11V5"/><circle cx="7.5" cy="17.5" r="2"/><circle cx="16.5" cy="17.5" r="2"/></svg>';
}
function buildVehicleIdMarkup(vehicleOrId, fallbackId = "") {
  const vehicle = vehicleOrId && typeof vehicleOrId === "object"
    ? vehicleOrId
    : findVehicleFromGtfsVehicleId(vehicleOrId);
  const displayId = getVehicleDisplayId(vehicle || vehicleOrId) || normalize(fallbackId);
  if (!displayId) return "";
  if (!vehicle) return `<span class="vehicle-id-display vehicle-id-display--unknown"><span>${escapeHtml(displayId)}</span></span>`;
  const vehicleKind = getVehicleKind(vehicle);
  return `<span class="vehicle-id-display vehicle-id-display--${vehicleKind}">${buildVehicleKindIconMarkup(vehicle)}<span>${escapeHtml(displayId)}</span></span>`;
}
function getVehicleInputResolvedId(inputEl) {
  if (!inputEl) return "";
  return normalize(inputEl.dataset.resolvedVehicleId || "");
}
function setVehicleInputResolvedId(inputEl, vehicleId = "") {
  if (!inputEl) return;
  const normalized = normalize(vehicleId);
  if (normalized) inputEl.dataset.resolvedVehicleId = normalized;
  else delete inputEl.dataset.resolvedVehicleId;
}
const cleanText = (value) => {
  const normalized = normalize(value);
  return normalized === "/" ? "" : normalized;
};
function pickFirstText(...values) {
  for (const value of values) {
    const cleaned = cleanText(value);
    if (cleaned) return cleaned;
  }
  return "";
}
function getRouteKey(routeId) {
  const normalized = cleanText(routeId);
  if (!normalized) return "";
  return cleanText(normalized.split("_")[0]);
}
function getRouteKeyFromTripId(tripId) {
  const normalized = cleanText(tripId);
  if (!normalized) return "";
  return cleanText(normalized.split("_")[0]);
}

function getTripIdParts(tripId) {
  return cleanText(tripId)
    .split(/[^a-zA-Z0-9]+/)
    .map((part) => cleanText(part))
    .filter(Boolean);
}

function getTripIdMatchScore(candidateTripId, requestedTripId) {
  const candidate = cleanText(candidateTripId);
  const requested = cleanText(requestedTripId);
  if (!candidate || !requested) return Number.POSITIVE_INFINITY;
  if (candidate === requested) return 0;

  const candidateParts = getTripIdParts(candidate);
  const requestedParts = getTripIdParts(requested);
  const candidateTail = candidateParts.at(-1) || "";
  const requestedTail = requestedParts.at(-1) || "";
  if (candidateTail && requestedTail && candidateTail === requestedTail) {
    return 1 + Math.abs(candidate.length - requested.length);
  }

  if (candidate.endsWith(requested) || requested.endsWith(candidate)) {
    return 100 + Math.abs(candidate.length - requested.length);
  }

  return Number.POSITIVE_INFINITY;
}

function normalizeHeadsignLookup(value) {
  return cleanText(value).toLowerCase().replace(/\s+/g, " ").trim();
}

function getHeadsignMatchScore(candidateHeadsign, requestedHeadsign) {
  const candidate = normalizeHeadsignLookup(candidateHeadsign);
  const requested = normalizeHeadsignLookup(requestedHeadsign);
  if (!candidate || !requested) return Number.POSITIVE_INFINITY;
  if (candidate === requested) return 0;
  if (candidate.startsWith(requested) || requested.startsWith(candidate)) return 1;
  if (candidate.includes(requested) || requested.includes(candidate)) return 2;
  return Number.POSITIVE_INFINITY;
}

function findTripDataByTripId(tripId) {
  const normalizedTripId = cleanText(tripId);
  if (!normalizedTripId) return null;
  const exact = tripsById.get(normalizedTripId);
  if (exact) return exact;

  const requestedTail = getTripIdParts(normalizedTripId).at(-1) || "";
  if (!requestedTail) return null;
  const indexedCandidates = tripsByIdTail.get(requestedTail);
  const candidates = Array.isArray(indexedCandidates)
    ? indexedCandidates
    : indexedCandidates
      ? [indexedCandidates]
      : [];
  let bestTrip = null;
  let bestScore = Number.POSITIVE_INFINITY;
  for (const trip of candidates) {
    const score = getTripIdMatchScore(trip.trip_id, normalizedTripId);
    if (score < bestScore) {
      bestScore = score;
      bestTrip = trip;
    }
  }
  return Number.isFinite(bestScore) ? bestTrip : null;
}
function addTripToLookup(map, key, trip) {
  if (!key) return;
  if (!map.has(key)) map.set(key, []);
  map.get(key).push(trip);
}
function addTripIdToTailLookup(key, trip) {
  if (!key) return;
  const existing = tripsByIdTail.get(key);
  if (!existing) {
    tripsByIdTail.set(key, trip);
  } else if (Array.isArray(existing)) {
    existing.push(trip);
  } else {
    tripsByIdTail.set(key, [existing, trip]);
  }
}
function getTripsForRoute(routeId, fallbackTripId = "") {
  const normalizedRouteId = cleanText(routeId);
  if (normalizedRouteId && tripsByRouteId.has(normalizedRouteId)) {
    return tripsByRouteId.get(normalizedRouteId);
  }

  const routeKey = getRouteKey(normalizedRouteId) || getRouteKeyFromTripId(fallbackTripId);
  if (routeKey && tripsByRouteKey.has(routeKey)) {
    return tripsByRouteKey.get(routeKey);
  }
  return [];
}
function findTripData(routeId, tripId, headsign) {
  const byTripId = findTripDataByTripId(tripId);
  if (byTripId) return byTripId;

  const candidates = getTripsForRoute(routeId, tripId);
  if (!candidates.length) return null;

  const tripIdParts = getTripIdParts(tripId);
  const routePrefix = tripIdParts[0] || "";
  const stableTripSuffix = tripIdParts.at(-2) || "";
  if (routePrefix && stableTripSuffix) {
    const suffixCandidates = candidates.filter((trip) => {
      const candidateParts = getTripIdParts(trip.trip_id);
      return candidateParts[0] === routePrefix && candidateParts.at(-2) === stableTripSuffix;
    });
    const suffixHeadsigns = [...new Set(
      suffixCandidates.map((trip) => cleanText(trip.trip_headsign)).filter(Boolean)
    )];
    if (suffixHeadsigns.length === 1) return suffixCandidates[0];
  }

  const normalizedHeadsign = normalizeHeadsignLookup(headsign);
  if (normalizedHeadsign) {
    let bestTrip = null;
    let bestScore = Number.POSITIVE_INFINITY;
    candidates.forEach((trip) => {
      const score = getHeadsignMatchScore(trip.trip_headsign, normalizedHeadsign);
      if (score < bestScore) {
        bestScore = score;
        bestTrip = trip;
      }
    });
    if (Number.isFinite(bestScore)) return bestTrip;
  }

  const uniqueHeadsigns = [...new Set(candidates.map((trip) => cleanText(trip.trip_headsign)).filter(Boolean))];
  if (uniqueHeadsigns.length === 1) {
    return candidates.find((trip) => cleanText(trip.trip_headsign) === uniqueHeadsigns[0]) || null;
  }

  return null;
}
function findRouteDataByRouteId(routeId, tripId = "") {
  const normalizedRouteId = cleanText(routeId);
  if (normalizedRouteId) {
    const exact = routesById.get(normalizedRouteId);
    if (exact) return exact;

    const fuzzy = routes.find((route) => {
      const currentRouteId = normalize(route.route_id);
      return currentRouteId && (
        currentRouteId === normalizedRouteId ||
        currentRouteId.includes(normalizedRouteId) ||
        normalizedRouteId.includes(currentRouteId)
      );
    });
    if (fuzzy) return fuzzy;
  }

  const routeKey = getRouteKey(normalizedRouteId) || getRouteKeyFromTripId(tripId);
  if (routeKey && routesByKey.has(routeKey)) return routesByKey.get(routeKey);
  return null;
}
const normalizeLookup = s => normalize(s).toLowerCase();
const normalizePlateLookup = s => normalizeLookup(s).replace(/[^a-z0-9]/g, "");

function getVehicleField(vehicle, fieldKey) {
  if (!vehicle || !fieldKey) return "";
  const value = vehicle[fieldKey];
  return value == null ? "" : value.toString().trim();
}

function normalizeVehicleSourceKey(key) {
  return normalizeFieldKey(key).replace(/\s+/g, "_");
}

function mapVehicleRecord(headers, values, vehicleKind = "bus") {
  const rawRecord = {};
  headers.forEach((header, index) => {
    rawRecord[header] = values[index] || "/";
  });

  const mappedRecord = {};
  headers.forEach((header) => {
    const normalizedHeader = normalizeVehicleSourceKey(header);
    const targetKey = VEHICLE_DISPLAY_FIELD_MAP[normalizedHeader];
    if (!targetKey) return;
    mappedRecord[targetKey] = rawRecord[header] || "/";
  });

  mappedRecord.Voertuigsoort = vehicleKind;
  return mappedRecord;
}

function splitLegacyValues(rawValue, splitOnSpaces = false) {
  const value = normalize(rawValue);
  if (!value || value === "/") return [];
  const pattern = splitOnSpaces ? /[,;| ]+/ : /[,;|]+/;
  return value.split(pattern).map((part) => part.trim()).filter((part) => part && part !== "/");
}

function buildVehicleSearchEntry(vehicle) {
  const primaryId = normalize(vehicle.Voertuignummer);
  const visiblePrimaryId = getVisibleVehicleId(primaryId);
  const prefixes = [];
  const exactIds = [];
  const exactPlates = [];

  const pushPrefix = (value) => {
    const normalizedValue = normalizeLookup(value);
    if (normalizedValue) prefixes.push(normalizedValue);
  };
  const pushPlatePrefix = (value) => {
    const normalizedValue = normalizePlateLookup(value);
    if (normalizedValue) prefixes.push(normalizedValue);
  };
  const pushExactId = (value) => {
    const normalizedValue = normalizeLookup(value);
    if (normalizedValue) exactIds.push(normalizedValue);
  };
  const pushExactPlate = (value) => {
    const normalizedValue = normalizePlateLookup(value);
    if (normalizedValue) exactPlates.push(normalizedValue);
  };

  pushPrefix(vehicle.Voertuignummer);
  pushExactId(vehicle.Voertuignummer);
  if (vehicle.Voertuigsoort === "tram") {
    pushPrefix(vehicle.Type);
    pushPrefix(getVehicleField(vehicle, "Bijnaam"));
  }
  if (visiblePrimaryId && visiblePrimaryId !== primaryId) {
    pushPrefix(visiblePrimaryId);
  }
  pushPrefix(getVehicleField(vehicle, "Hansea nummer"));
  pushExactId(getVehicleField(vehicle, "Hansea nummer"));

  const plateValue = getVehicleField(vehicle, vehiclePlateFieldKey);
  if (plateValue) {
    pushPrefix(plateValue);
    pushPlatePrefix(plateValue);
    pushExactPlate(plateValue);
  }

  splitLegacyValues(getVehicleField(vehicle, oldVehicleNumbersFieldKey), true).forEach((value) => {
    pushPrefix(value);
    pushExactId(value);
  });

  splitLegacyValues(getVehicleField(vehicle, oldLicensePlatesFieldKey), false).forEach((value) => {
    pushPrefix(value);
    pushPlatePrefix(value);
    pushExactPlate(value);
  });

  return {
    vehicle,
    primaryId,
    visiblePrimaryId,
    prefixes: [...new Set(prefixes)],
    exactIds: [...new Set(exactIds)],
    exactPlates: [...new Set(exactPlates)]
  };
}

function rebuildVehicleIndexes() {
  photoWidgetVehicleCache = null;
  vehicleLookupById.clear();
  vehicleLookupByPlate.clear();
  vehicleLookupByHansea.clear();
  vehicleLookupByLegacyId.clear();
  vehicleLookupByLegacyPlate.clear();
  vehicleSuggestionIndex = [];

  voertuigen.forEach((vehicle) => {
    const entry = buildVehicleSearchEntry(vehicle);
    const [primaryId = ""] = entry.exactIds;
    if (primaryId) vehicleLookupById.set(primaryId, vehicle);

    const hanseaId = normalizeLookup(getVehicleField(vehicle, "Hansea nummer"));
    if (hanseaId) vehicleLookupByHansea.set(hanseaId, vehicle);

    const plate = normalizePlateLookup(getVehicleField(vehicle, vehiclePlateFieldKey));
    if (plate) vehicleLookupByPlate.set(plate, vehicle);

    splitLegacyValues(getVehicleField(vehicle, oldVehicleNumbersFieldKey), true).forEach((value) => {
      const normalizedValue = normalizeLookup(value);
      if (normalizedValue) vehicleLookupByLegacyId.set(normalizedValue, vehicle);
    });

    splitLegacyValues(getVehicleField(vehicle, oldLicensePlatesFieldKey), false).forEach((value) => {
      const normalizedValue = normalizePlateLookup(value);
      if (normalizedValue) vehicleLookupByLegacyPlate.set(normalizedValue, vehicle);
    });

    vehicleSuggestionIndex.push(entry);
  });
}

function resolveVehicleSearch(query) {
  const normalizedQuery = normalizeLookup(query);
  const normalizedPlateQuery = normalizePlateLookup(query);
  if (!normalizedQuery && !normalizedPlateQuery) {
    return { bus: null, vehicleId: "" };
  }

  const bus =
    vehicleLookupById.get(normalizedQuery) ||
    vehicleLookupByHansea.get(normalizedQuery) ||
    vehicleLookupByLegacyId.get(normalizedQuery) ||
    vehicleLookupByPlate.get(normalizedPlateQuery) ||
    vehicleLookupByLegacyPlate.get(normalizedPlateQuery) ||
    null;

  return {
    bus: bus || null,
    vehicleId: bus ? normalize(bus.Voertuignummer) : ""
  };
}

function resolveVehicleQuery(query, preferredVehicleId = "") {
  const preferredId = normalize(preferredVehicleId);
  if (preferredId) {
    const preferredBus = resolveVehicleSearch(preferredId).bus;
    if (preferredBus) {
      return {
        bus: preferredBus,
        vehicleId: normalize(preferredBus.Voertuignummer)
      };
    }
  }
  return resolveVehicleSearch(query);
}

function buildSuggestionLabel(vehicle) {
  const vehicleType = normalize(vehicle.Type);
  const plate = normalize(getVehicleField(vehicle, vehiclePlateFieldKey));
  const oldVehicleNumbers = splitLegacyValues(getVehicleField(vehicle, oldVehicleNumbersFieldKey), true).slice(0, 2);
  const hanseaId = normalize(getVehicleField(vehicle, "Hansea nummer"));
  const parts = [];
  if (vehicleType && vehicleType !== "/") parts.push(vehicleType);
  if (plate && plate !== "/") parts.push(plate);
  if (hanseaId && hanseaId !== "/") parts.push(`Hansea ${hanseaId}`);
  if (oldVehicleNumbers.length) parts.push(`oud ${oldVehicleNumbers.join(", ")}`);
  return parts.join(" - ");
}

function buildSuggestionDisplayLabel(vehicle) {
  const primary = getVehicleDisplayId(vehicle);
  return primary || normalize(vehicle?.Voertuignummer);
}

function getSuggestionResults(query = "", limit = 8) {
  const normalizedQuery = normalizeLookup(query);
  const normalizedPlateQuery = normalizePlateLookup(query);

  if (!normalizedQuery && !normalizedPlateQuery) {
    return favorites
      .map((id) => findBusById(id))
      .filter(Boolean)
      .slice(0, limit);
  }

  const matches = [];
  for (const entry of vehicleSuggestionIndex) {
    const hasMatch = entry.prefixes.some((value) => {
      if (normalizedQuery && value.startsWith(normalizedQuery)) return true;
      if (normalizedPlateQuery && value.startsWith(normalizedPlateQuery)) return true;
      return false;
    });
    if (!hasMatch) continue;
    matches.push(entry.vehicle);
    if (matches.length >= limit) break;
  }
  return matches;
}

function renderRealtimeUnavailableState(vehicleId = "", options = {}) {
  const { withTracker = false, reason = "" } = options;
  const visibleVehicleId = getVehicleDisplayId(vehicleId || currentVehicleId || "") || vehicleId || "";
  const message = reason || getLabel("noData", "Geen realtimegegevens beschikbaar.");
  updateHeaderVisualRoutePresentation();

  // Eén duidelijke melding met icoon (vroeger stond hetzelfde twee keer onder elkaar).
  const title = reason ? message : getLabel("rtOfflineTitle", "Nu niet live");
  const text = reason
    ? ""
    : withTracker && visibleVehicleId
      ? fillTemplate(getLabel("rtOfflineTextTracker", "Voertuig {id} geeft nu geen positie door. Bekijk het eventueel in de officiële tracker hieronder."), visibleVehicleId)
      : getLabel("rtOfflineText", "Dit voertuig geeft nu geen positie door.");
  setRealtimeMarkup(`
    <div class="bb-rt-empty">
      <span class="bb-rt-empty__icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 12.6a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0"/><circle cx="12" cy="19.4" r="1.2" fill="currentColor" stroke="none"/><path d="M3 3l18 18"/></svg></span>
      <span class="bb-rt-empty__copy"><strong>${escapeHtml(title)}</strong>${text ? `<span>${escapeHtml(text)}</span>` : ""}</span>
    </div>
  `, `rtempty:${visibleVehicleId}:${title}:${text}`);
}

function clampPrimaryVehicleQuery(value = "") {
  return (value || "").toString().slice(0, PRIMARY_VEHICLE_QUERY_MAX_LENGTH);
}

// Performance optimization: Debounce function for input events
function debounce(func, wait) {
  let timeout;
  return function executedFunction(...args) {
    const later = () => {
      clearTimeout(timeout);
      func(...args);
    };
    clearTimeout(timeout);
    timeout = setTimeout(later, wait);
  };
}

function renderMissingVehicleStaticState(vehicleId) {
  if (!vasteDataEl) return;
  const zone01Url = `https://www.zone01.be/hercules/resultaten?q=${encodeURIComponent(vehicleId)}`;
  vasteDataEl.innerHTML = `<div class="vehicle-not-found" role="alert">
    <span class="vehicle-not-found-icon" aria-hidden="true"><svg viewBox="0 0 24 24" focusable="false"><circle class="fi" cx="10.5" cy="10.5" r="6.5"></circle><path d="m15.5 15.5 4 4"></path></svg></span>
    <div class="vehicle-not-found-content">
      <p class="vehicle-not-found-title">${escapeHtml(t("noFixed"))}</p>
      <p class="vehicle-not-found-description">${escapeHtml(getLabel("missingVehicleHelp", "Controleer het voertuignummer. Ontbreekt het voertuig nog steeds? Meld het via het formulier of zoek verder op Zone 01."))}</p>
    </div>
    <div class="vehicle-not-found-actions">
      <button id="reportMissingVehicleBtn" class="vehicle-not-found-btn vehicle-not-found-btn--primary" type="button">${escapeHtml(getLabel("reportMobileOpen", "Open meldformulier"))}</button>
      <a class="vehicle-not-found-btn" href="${escapeHtml(zone01Url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(getLabel("searchZone01", "Zoek op Zone 01"))}</a>
    </div>
  </div>`;
}

function hideSuggestionList(listEl) {
  if (!listEl) return;
  listEl.innerHTML = "";
  listEl.hidden = true;
  listEl.removeAttribute("aria-live");
  delete listEl.dataset.mode;
  if (listEl.dataset.floating === "1") {
    listEl.style.removeProperty("top");
    listEl.style.removeProperty("left");
    listEl.style.removeProperty("width");
  }
}

function dismissPrimaryVehicleSearchInput(options = {}) {
  const { closeKeyboard = false } = options;
  activeVehicleSuggestionInput = null;
  hideSuggestionList(suggestieLijst);
  if (!voertuigInput || !closeKeyboard) return;

  voertuigInput.blur();
  if (document.activeElement instanceof HTMLElement) {
    document.activeElement.blur();
  }
}

function scheduleNonCriticalTask(callback, timeout = 800) {
  if (typeof window.requestIdleCallback === "function") {
    return window.requestIdleCallback(callback, { timeout });
  }
  return window.setTimeout(() => callback(), Math.min(timeout, 350));
}

function loadStylesheetOnce(href) {
  if (document.querySelector(`link[rel="stylesheet"][href="${href}"]`)) {
    return Promise.resolve();
  }
  return new Promise((resolve, reject) => {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = href;
    link.onload = () => resolve();
    link.onerror = () => reject(new Error(`Stylesheet kon niet geladen worden: ${href}`));
    document.head.appendChild(link);
  });
}

function loadScriptOnce(src) {
  const existing = document.querySelector(`script[src="${src}"]`);
  if (existing && existing.dataset.loaded === "1") return Promise.resolve();
  if (existing) {
    return new Promise((resolve, reject) => {
      existing.addEventListener("load", () => resolve(), { once: true });
      existing.addEventListener("error", () => reject(new Error(`Script kon niet geladen worden: ${src}`)), { once: true });
    });
  }

  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = src;
    script.async = true;
    script.onload = () => {
      script.dataset.loaded = "1";
      resolve();
    };
    script.onerror = () => reject(new Error(`Script kon niet geladen worden: ${src}`));
    document.head.appendChild(script);
  });
}

async function ensureLeafletLoaded() {
  if (window.L) {
    bindCtrlWheelZoom(window.L);
    return window.L;
  }
  if (!leafletLoadPromise) {
    leafletLoadPromise = Promise.all([
      loadStylesheetOnce(LEAFLET_CSS_URL),
      loadScriptOnce(LEAFLET_JS_URL)
    ]).then(() => {
      if (!window.L) throw new Error("Leaflet niet beschikbaar na laden");
      bindCtrlWheelZoom(window.L);
      return window.L;
    }).finally(() => {
      if (!window.L) leafletLoadPromise = null;
    });
  }
  return leafletLoadPromise;
}

var busIconSrc = "";
function getBusIcon() {
  const src = getThemeNavIconSrc();
  if ((busIcon && busIconSrc === src) || !window.L) return busIcon;
  busIconSrc = src;
  busIcon = window.L.divIcon({
    className: "bus-div-icon",
    html: `<img class="bus-div-icon__img" src="${src}" alt="Bus"/>`,
    iconSize: [44, 44],
    iconAnchor: [22, 22]
  });
  return busIcon;
}

function getHomeGtfsCanvasLayerClass() {
  if (homeGtfsCanvasLayerClass || !window.L) return homeGtfsCanvasLayerClass;
  const L = window.L;
  homeGtfsCanvasLayerClass = L.Layer.extend({
    initialize(snapshots = [], options = {}) {
      L.setOptions(this, options);
      this._snapshots = snapshots;
      this._icon = new Image();
      this._favoriteIcon = new Image();
      this._iconLoaded = false;
      this._icon.onload = () => {
        this._iconLoaded = true;
        this._redraw();
      };
      this._favoriteIcon.onload = () => this._redraw();
      this._favoriteIcon.onerror = () => console.warn("Groene navicon kon niet geladen worden");
      this._icon.src = "media/icons/navicon.png";
      this._favoriteIcon.src = "media/icons/navicon_green.png";
    },
    onAdd(mapInstance) {
      this._map = mapInstance;
      this._canvas = L.DomUtil.create("canvas", "home-gtfs-map-canvas-layer");
      this._canvas.setAttribute("aria-hidden", "true");
      this._ctx = this._canvas.getContext("2d");
      mapInstance.getPanes().overlayPane.appendChild(this._canvas);
      this._reset();
      mapInstance.on("move zoom resize viewreset zoomend", this._scheduleReset, this);
      mapInstance.on("click", this._handleClick, this);
    },
    onRemove(mapInstance) {
      mapInstance.off("move zoom resize viewreset zoomend", this._scheduleReset, this);
      mapInstance.off("click", this._handleClick, this);
      if (this._frameHandle) {
        cancelAnimationFrame(this._frameHandle);
        this._frameHandle = 0;
      }
      if (this._canvas?.parentNode) this._canvas.parentNode.removeChild(this._canvas);
      this._canvas = null;
      this._ctx = null;
      this._map = null;
    },
    _scheduleReset() {
      if (this._frameHandle) return;
      this._frameHandle = requestAnimationFrame(() => {
        this._frameHandle = 0;
        this._reset();
      });
    },
    redraw() {
      this._redraw();
    },
    _reset() {
      if (!this._map || !this._canvas) return;
      const size = this._map.getSize();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      this._dpr = dpr;
      this._canvas.width = Math.max(1, Math.round(size.x * dpr));
      this._canvas.height = Math.max(1, Math.round(size.y * dpr));
      this._canvas.style.width = `${size.x}px`;
      this._canvas.style.height = `${size.y}px`;
      this._topLeft = this._map.containerPointToLayerPoint([0, 0]);
      L.DomUtil.setPosition(this._canvas, this._topLeft);
      this._redraw();
    },
    _redraw() {
      if (!this._map || !this._ctx || !this._canvas || !this._iconLoaded) return;
      const ctx = this._ctx;
      const clusterAccent = (getComputedStyle(document.documentElement).getPropertyValue("--brand-1") || "").trim() || "#3d5a80";
      const dpr = this._dpr || 1;
      const size = this._map.getSize();
      const topLeft = this._topLeft || this._map.containerPointToLayerPoint([0, 0]);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size.x, size.y);
      const iconSize = isIosPlatform || isTouchPlatform() ? 24 : 30;
      const clusterSize = this._map.getZoom() < 10 ? 56 : 36;
      const paddedBounds = L.bounds(
        [-iconSize - clusterSize, -iconSize - clusterSize],
        [size.x + iconSize + clusterSize, size.y + iconSize + clusterSize]
      );
      const clusters = new Map();
      const favoriteKeys = new Set(favorites.map((favoriteId) => normalizeLookup(getVisibleVehicleId(favoriteId))));
      this._snapshots.forEach((snapshot) => {
        const point = this._map.latLngToLayerPoint([snapshot.latitude, snapshot.longitude]).subtract(topLeft);
        if (!paddedBounds.contains(point)) return;
        const vehicleId = normalizeLookup(getHomeGtfsMapVehicleLinkId(snapshot));
        const isFavorite = !!vehicleId && favoriteKeys.has(vehicleId);
        // Grid op vaste wereldcoördinaten, zodat slepen de clusters niet hergroepeert.
        const worldPoint = this._map.project([snapshot.latitude, snapshot.longitude], this._map.getZoom());
        const key = `${Math.floor(worldPoint.x / clusterSize)}:${Math.floor(worldPoint.y / clusterSize)}`;
        let cluster = clusters.get(key);
        if (!cluster) {
          cluster = { x: 0, y: 0, latitude: 0, longitude: 0, snapshots: [], hasFavorite: false };
          clusters.set(key, cluster);
        }
        cluster.x += point.x;
        cluster.y += point.y;
        cluster.latitude += snapshot.latitude;
        cluster.longitude += snapshot.longitude;
        cluster.snapshots.push(snapshot);
        cluster.hasFavorite = cluster.hasFavorite || isFavorite;
      });

      this._clusters = Array.from(clusters.values());
      this._clusters.forEach((cluster) => {
        const count = cluster.snapshots.length;
        const x = cluster.x / count;
        const y = cluster.y / count;
        if (count === 1) {
          const snapshot = cluster.snapshots[0];
          const icon = cluster.hasFavorite && this._favoriteIcon.complete && this._favoriteIcon.naturalWidth
            ? this._favoriteIcon
            : getThemeTintedMapIcon(this._icon, clusterAccent);
          const iconWidth = iconSize * ((icon.naturalWidth || icon.width) / (icon.naturalHeight || icon.height));
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(((Number(snapshot.bearing) || 0) * Math.PI) / 180);
          ctx.drawImage(icon, -iconWidth / 2, -iconSize, iconWidth, iconSize);
          ctx.restore();
          return;
        }

        const radius = Math.min(24, 14 + String(count).length * 2.5);
        const clusterColor = cluster.hasFavorite ? "#d99a00" : clusterAccent;
        ctx.save();
        ctx.beginPath();
        ctx.arc(x, y, radius + 5, 0, Math.PI * 2);
        ctx.fillStyle = clusterColor;
        ctx.globalAlpha = 0.22;
        ctx.fill();
        ctx.restore();
        ctx.save();
        ctx.shadowColor = "rgba(15, 23, 42, 0.35)";
        ctx.shadowBlur = 8;
        ctx.shadowOffsetY = 2;
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.fillStyle = clusterColor;
        ctx.fill();
        ctx.restore();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = "#ffffff";
        ctx.stroke();
        ctx.fillStyle = "#ffffff";
        ctx.font = `700 ${count > 99 ? 11 : 12}px Inter, "Segoe UI", system-ui, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(String(count), x, y);
      });
    },
    _handleClick(event) {
      if (!this._map || !event?.containerPoint) return;
      let closestCluster = null;
      let closestDistance = Infinity;
      (this._clusters || []).forEach((cluster) => {
        const point = L.point(cluster.x / cluster.snapshots.length, cluster.y / cluster.snapshots.length);
        const distance = point.distanceTo(event.containerPoint);
        if (distance < closestDistance) {
          closestDistance = distance;
          closestCluster = cluster;
        }
      });
      const hitRadius = Math.max(isTouchPlatform() ? 24 : 18, closestCluster?.snapshots.length > 1 ? 24 : 0);
      if (!closestCluster || closestDistance > hitRadius) return;
      if (closestCluster.snapshots.length > 1 && this._map.getZoom() < 16) {
        this._map.setView(
          [closestCluster.latitude / closestCluster.snapshots.length, closestCluster.longitude / closestCluster.snapshots.length],
          Math.min(16, this._map.getZoom() + 2),
          { animate: false }
        );
        return;
      }
      const closestSnapshot = closestCluster.snapshots.reduce((closest, snapshot) => {
        const point = this._map.latLngToContainerPoint([snapshot.latitude, snapshot.longitude]);
        const distance = point.distanceTo(event.containerPoint);
        return !closest || distance < closest.distance ? { snapshot, distance } : closest;
      }, null)?.snapshot;
      if (!closestSnapshot) return;
      openHomeGtfsVehicleCardFor(closestSnapshot, this._map);
    }
  });
  return homeGtfsCanvasLayerClass;
}

function renderSuggestionList(listEl, inputEl, onSelect) {
  if (!listEl || !inputEl) return;
  const query = inputEl.value.trim();
  const results = getSuggestionResults(query);
  // Alleen in de hoofdzoekbalk: eigenaars en modellen als extra suggesties.
  const catalogItems = inputEl === voertuigInput && voertuigen.length ? buildCatalogSuggestionItems(query) : [];
  listEl.innerHTML = "";
  listEl.dataset.activeIndex = "-1";
  listEl.removeAttribute("aria-live");
  delete listEl.dataset.mode;
  listEl.setAttribute("role", "listbox");

  if (!results.length && !catalogItems.length) {
    listEl.hidden = true;
    return;
  }

  const fragment = document.createDocumentFragment();
  catalogItems.forEach((group, groupIndex) => {
    const li = document.createElement("li");
    li.className = "vehicle-suggestion-item vehicle-suggestion-item--group";
    li.dataset.index = String(groupIndex);
    li.tabIndex = isAndroidTvPlatform ? 0 : -1;
    li.setAttribute("role", "option");
    li.setAttribute("aria-selected", "false");
    const icon = group.type === "owner"
      ? '<path d="M4 20.5v-11l8-5 8 5v11Z" class="fi"/><path d="M9.5 20.5v-6h5v6"/>'
      : '<rect x="3.5" y="5.5" width="17" height="12" rx="3" class="fi"/><path d="M3.5 11.5h17"/>';
    li.classList.add("bb-sg", "bb-sg--group");
    li.innerHTML = `<span class="bb-sg__icon" aria-hidden="true"><svg viewBox="0 0 24 24">${icon}</svg></span>
      <span class="bb-sg__text">
        <span class="bb-sg__top"><strong>${escapeHtml(group.name)}</strong></span>
        <span class="bb-sg__sub">${escapeHtml(group.type === "owner" ? getLabel("searchOwner", "Eigenaar") : getLabel("searchModel", "Model"))} · ${group.vehicles.length} ${escapeHtml(getLabel("searchVehicles", "voertuigen"))}</span>
      </span>
      <svg class="bb-sg__chev" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>`;
    li.addEventListener("mousedown", (event) => event.preventDefault());
    li.addEventListener("click", () => {
      hideSuggestionList(listEl);
      void openSearchPage(group.name, { group });
    });
    li.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") { event.preventDefault(); li.click(); }
    });
    fragment.appendChild(li);
  });
  results.forEach((vehicle, resultIndex) => {
    const index = resultIndex + catalogItems.length;
    const secondaryLabel = buildSuggestionLabel(vehicle);
    const visibleVehicleId = buildSuggestionDisplayLabel(vehicle);
    const actualVehicleId = normalize(vehicle.Voertuignummer);
    const li = document.createElement("li");
    li.className = "vehicle-suggestion-item";
    li.dataset.id = actualVehicleId;
    li.dataset.index = String(index);
    li.tabIndex = isAndroidTvPlatform ? 0 : -1;
    li.setAttribute("role", "option");
    li.setAttribute("aria-selected", "false");
    if (inputEl === voertuigInput) {
      const kind = getVehicleKind(vehicle);
      const model = normalize(vehicle.Type);
      const plate = normalize(getVehicleField(vehicle, vehiclePlateFieldKey));
      const inService = !normalize(vehicle["Uit dienst"]) || normalize(vehicle["Uit dienst"]) === "/";
      li.classList.add("bb-sg");
      li.innerHTML = `
        <span class="bb-sg__icon bb-sg__icon--${escapeHtml(kind)}" aria-hidden="true">${buildVehicleKindIconMarkup(vehicle)}</span>
        <span class="bb-sg__text">
          <span class="bb-sg__top"><strong>${escapeHtml(visibleVehicleId)}</strong>${plate && plate !== "/" ? `<span class="bb-sg__plate">${escapeHtml(plate)}</span>` : ""}${inService ? "" : `<span class="bb-sg__out">${escapeHtml(getLabel("searchOutOfService", "uit dienst"))}</span>`}</span>
          <span class="bb-sg__sub">${escapeHtml(model && model !== "/" ? model : getLabel("unknownVehicleModel", "Onbekend voertuigmodel"))}</span>
        </span>
        <svg class="bb-sg__chev" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>
      `;
    } else {
      li.innerHTML = `
        <span class="vehicle-suggestion-primary">${buildVehicleIdMarkup(vehicle, visibleVehicleId)}</span>
        ${secondaryLabel ? `<span class="vehicle-suggestion-secondary">${escapeHtml(secondaryLabel)}</span>` : ""}
      `;
    }
    li.addEventListener("mousedown", (event) => {
      event.preventDefault();
    });
    li.addEventListener("click", () => {
      setVehicleInputResolvedId(inputEl, actualVehicleId);
      inputEl.value = visibleVehicleId;
      hideSuggestionList(listEl);
      onSelect(actualVehicleId);
    });
    li.addEventListener("focus", () => {
      const index = Number(li.dataset.index || -1);
      if (index >= 0) setSuggestionActiveItem(listEl, index);
    });
    li.addEventListener("keydown", (event) => {
      const index = Number(li.dataset.index || -1);
      if (event.key === "ArrowDown") {
        event.preventDefault();
        const nextItem = li.nextElementSibling instanceof HTMLElement
          ? li.nextElementSibling
          : listEl.querySelector("li");
        const nextIndex = Number(nextItem?.getAttribute("data-index") || index + 1);
        setSuggestionActiveItem(listEl, nextIndex);
        nextItem?.focus();
        return;
      }
      if (event.key === "ArrowUp") {
        event.preventDefault();
        const prevItem = li.previousElementSibling instanceof HTMLElement
          ? li.previousElementSibling
          : listEl.querySelector("li:last-child");
        const prevIndex = Number(prevItem?.getAttribute("data-index") || index - 1);
        setSuggestionActiveItem(listEl, prevIndex);
        prevItem?.focus();
        return;
      }
      if (event.key === "Enter" || event.key === " " || event.key === "OK" || event.key === "Select") {
        event.preventDefault();
        li.click();
        return;
      }
      if (event.key === "Escape" || event.key === "BrowserBack" || event.key === "GoBack") {
        event.preventDefault();
        inputEl.focus();
        hideSuggestionList(listEl);
      }
    });
    fragment.appendChild(li);
  });
  listEl.appendChild(fragment);

  listEl.hidden = false;
  if (isAndroidTvPlatform) {
    setSuggestionActiveItem(listEl, 0);
  }
}

function setSuggestionActiveItem(listEl, nextIndex) {
  if (!listEl) return;
  const items = Array.from(listEl.children);
  if (!items.length) {
    listEl.dataset.activeIndex = "-1";
    return;
  }
  const normalizedIndex = ((nextIndex % items.length) + items.length) % items.length;
  listEl.dataset.activeIndex = String(normalizedIndex);
  items.forEach((item, index) => {
    const isActive = index === normalizedIndex;
    item.classList.toggle("is-active", isActive);
    item.setAttribute("aria-selected", String(isActive));
  });
  items[normalizedIndex].scrollIntoView({ block: "nearest", inline: "nearest" });
}

function ensureInlineSuggestionList(inputEl) {
  if (!inputEl) return null;
  const shellEl = inputEl.closest(".suggestion-input-shell") || inputEl.parentElement;
  const shouldFloat = !!inputEl.closest(".pdf-modal");
  let listEl = shellEl?.querySelector(".inline-suggestion-list");
  if (listEl) return listEl;
  listEl = document.createElement("ul");
  listEl.className = shouldFloat ? "inline-suggestion-list floating-suggestion-list" : "inline-suggestion-list";
  listEl.dataset.floating = shouldFloat ? "1" : "0";
  listEl.hidden = true;
  (shouldFloat ? document.body : shellEl)?.appendChild(listEl);
  return listEl;
}

function ensurePrimarySuggestionList() {
  if (!suggestieLijst) return null;
  suggestieLijst.classList.add("inline-suggestion-list", "floating-suggestion-list", "primary-suggestion-list");
  suggestieLijst.dataset.floating = "1";
  if (suggestieLijst.parentElement !== document.body) {
    document.body.appendChild(suggestieLijst);
  }
  return suggestieLijst;
}

function positionSuggestionList(listEl, inputEl) {
  if (!listEl || !inputEl || listEl.dataset.floating !== "1") return;
  listEl._anchorInput = inputEl;
  // Uitlijnen op de volledige zoekbalk (niet enkel het tekstveld). position: fixed hoort bij het
  // layout-viewport, dus geen visualViewport-verschuivingen gebruiken (dat gaf rare plaatsing bij in-/uitzoomen).
  const anchor = inputEl.id === "voertuignummer" ? (inputEl.closest(".search-row") || inputEl) : inputEl;
  const rowRect = anchor.getBoundingClientRect();
  const viewportWidth = document.documentElement.clientWidth || window.innerWidth;
  // GSM: zoekbalk staat naast het beeldmerk, dus de lijst over de volle breedte van de kop laten openen.
  const heroEl = inputEl.id === "voertuignummer" && viewportWidth <= 680 ? inputEl.closest(".bb-hero") : null;
  const heroRect = heroEl ? heroEl.getBoundingClientRect() : null;
  const rect = heroRect
    ? { left: heroRect.left, width: heroRect.width, top: rowRect.top, bottom: heroRect.bottom }
    : rowRect;
  const viewportHeight = document.documentElement.clientHeight || window.innerHeight;
  const width = Math.min(Math.max(rect.width, 260), viewportWidth - 24);
  const left = Math.max(12, Math.min(rect.left, viewportWidth - width - 12));
  const gap = 8;
  const spaceBelow = viewportHeight - rect.bottom - gap - 12;
  const spaceAbove = rect.top - gap - 12;
  const openAbove = spaceBelow < 180 && spaceAbove > spaceBelow;
  const available = Math.max(120, openAbove ? spaceAbove : spaceBelow);
  listEl.style.maxHeight = `${Math.round(Math.min(420, available))}px`;
  if (openAbove) {
    listEl.style.top = "auto";
    listEl.style.bottom = `${Math.round(viewportHeight - rect.top + gap)}px`;
  } else {
    listEl.style.bottom = "auto";
    listEl.style.top = `${Math.round(rect.bottom + gap)}px`;
  }
  listEl.classList.toggle("opens-above", openAbove);
  listEl.style.left = `${Math.round(left)}px`;
  listEl.style.width = `${Math.round(width)}px`;
}

if (!window.__busbibSuggestionViewportBound) {
  window.__busbibSuggestionViewportBound = true;
  const repositionOpenLists = () => {
    document.querySelectorAll(".floating-suggestion-list").forEach((listEl) => {
      if (!listEl.hidden && listEl._anchorInput) positionSuggestionList(listEl, listEl._anchorInput);
    });
  };
  window.visualViewport?.addEventListener("resize", repositionOpenLists, { passive: true });
  window.visualViewport?.addEventListener("scroll", repositionOpenLists, { passive: true });
}

function ensureHalteSuggestionList() {
  if (!haltSearchResultsListEl) return null;
  if (haltSearchResultsListEl.dataset.floating !== "1") {
    haltSearchResultsListEl.classList.add("floating-suggestion-list");
    haltSearchResultsListEl.dataset.floating = "1";
    document.body.appendChild(haltSearchResultsListEl);
    const sync = () => {
      if (!haltSearchResultsListEl.hidden) positionSuggestionList(haltSearchResultsListEl, haltecodeInputEl);
    };
    window.addEventListener("resize", sync, { passive: true });
    window.addEventListener("scroll", sync, { capture: true, passive: true });
    window.visualViewport?.addEventListener("resize", sync, { passive: true });
  }
  return haltSearchResultsListEl;
}

function bindVehicleSuggestions(inputEl, onSelect) {
  if (!inputEl || inputEl.dataset.vehicleSuggestionsBound === "1") return;
  inputEl.dataset.vehicleSuggestionsBound = "1";

  const listEl = inputEl.id === "voertuignummer" ? ensurePrimarySuggestionList() : ensureInlineSuggestionList(inputEl);
  if (!listEl) return;

  const render = () => {
    if (inputEl.id === "voertuignummer") {
      const clampedValue = clampPrimaryVehicleQuery(inputEl.value);
      if (inputEl.value !== clampedValue) {
        inputEl.value = clampedValue;
      }
    }
    if (getVehicleInputResolvedId(inputEl) && inputEl.value.trim() !== getVehicleDisplayId(getVehicleInputResolvedId(inputEl))) {
      setVehicleInputResolvedId(inputEl, "");
    }
    if (!voertuigen.length) {
      void laadVoertuigen()
        .then(() => {
          if (activeVehicleSuggestionInput === inputEl || document.activeElement === inputEl) {
            renderSuggestionList(listEl, inputEl, onSelect);
          }
        })
        .catch((error) => console.warn("Voertuigsuggesties laden mislukt", error));
    }
    activeVehicleSuggestionInput = inputEl;
    renderSuggestionList(listEl, inputEl, onSelect);
    positionSuggestionList(listEl, inputEl);
  };

  inputEl.addEventListener("input", debounce(render, 90));
  inputEl.addEventListener("focus", render);
  inputEl.addEventListener("keydown", (event) => {
    const items = Array.from(listEl.children);
    if (!items.length || listEl.hidden) return;
    const currentIndex = Number(listEl.dataset.activeIndex || -1);
    if (event.key === "ArrowDown") {
      event.preventDefault();
      const nextIndex = currentIndex < 0 ? 0 : currentIndex + 1;
      setSuggestionActiveItem(listEl, nextIndex);
      if (isAndroidTvPlatform) items[((nextIndex % items.length) + items.length) % items.length]?.focus();
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      const nextIndex = currentIndex < 0 ? items.length - 1 : currentIndex - 1;
      setSuggestionActiveItem(listEl, nextIndex);
      if (isAndroidTvPlatform) items[((nextIndex % items.length) + items.length) % items.length]?.focus();
      return;
    }
    if (event.key === "Enter" && currentIndex >= 0) {
      event.preventDefault();
      items[currentIndex]?.click();
      return;
    }
    if (event.key === "Escape") {
      hideSuggestionList(listEl);
    }
  });
  inputEl.addEventListener("blur", () => {
    window.setTimeout(() => {
      if (activeVehicleSuggestionInput === inputEl) activeVehicleSuggestionInput = null;
      if (document.activeElement instanceof Element && listEl.contains(document.activeElement)) return;
      hideSuggestionList(listEl);
    }, 120);
  });
  listEl.addEventListener("focusout", () => {
    window.setTimeout(() => {
      const active = document.activeElement;
      if (active === inputEl) return;
      if (active instanceof Element && listEl.contains(active)) return;
      hideSuggestionList(listEl);
    }, 120);
  });
  const syncFloatingListPosition = () => {
    if (listEl.hidden) return;
    positionSuggestionList(listEl, inputEl);
  };
  window.addEventListener("resize", syncFloatingListPosition, { passive: true });
  window.addEventListener("scroll", syncFloatingListPosition, { capture: true, passive: true });
}

async function laadVoertuigen() {
  if (voertuigen.length) return;
  if (voertuigenLoadPromise) return voertuigenLoadPromise;
  voertuigenLoadPromise = (async () => {
    try {
      const tramsPromise = fetchWithTimeout(`${BASE_URL}/trams.txt`, { cache: "default" })
        .then((response) => response.text())
        .then((text) => parseDelimitedTable(text, {
          delimiter: ";",
          commentPrefix: "#",
          sourceLabel: "trams.txt"
        }))
        .catch((error) => {
          console.warn("Trams laden mislukt; alleen bussen worden geladen.", error);
          return { headers: [], rows: [] };
        });
      const [busesResponse, trams] = await Promise.all([
        fetchWithTimeout(`${BASE_URL}/buses.txt`, { cache: "default" }),
        tramsPromise
      ]);
      const busesText = await busesResponse.text();
      vehiclesSourceUpdatedAt = parseVehiclesSourceUpdatedAt(busesText);
      const buses = parseDelimitedTable(busesText, {
        delimiter: ";",
        commentPrefix: "#",
        sourceLabel: "buses.txt"
      });
      vehiclePlateFieldKey = "Nummerplaat";
      oldVehicleNumbersFieldKey = "Oude voertuignummers";
      oldLicensePlatesFieldKey = "Oude nummerplaten";
      vehicleHideVinFieldKey = "hide-vin";
      voertuigen = [
        ...buses.rows.map((record) => mapVehicleRecord(buses.headers, buses.headers.map((header) => record[header] || "/"), "bus")),
        ...trams.rows.map((record) => mapVehicleRecord(trams.headers, trams.headers.map((header) => record[header] || "/"), "tram"))
      ];
      rebuildVehicleIndexes();
      renderFavorites();
    } catch (error) {
      console.warn("Voertuigen laden mislukt; gebruik lege state.", error);
      voertuigen = [];
      rebuildVehicleIndexes();
      renderFavorites();
      if (realtimeEl) realtimeEl.textContent = getLabel("noData", "Geen realtimegegevens beschikbaar.");
    }
  })();
  try {
    await voertuigenLoadPromise;
  } finally {
    voertuigenLoadPromise = null;
  }
}

async function laadTrips() {
  if (trips.length) return;
  if (tripsLoadPromise) return tripsLoadPromise;
  tripsLoadPromise = (async () => {
    try {
      const res = await fetchWithTimeout(`${BASE_URL}/trips.txt`, { cache: "default" });
      const text = await res.text();
      trips = parseDelimitedTable(text, { sourceLabel: "trips.txt" }).rows;
      lineSearchRouteIndex = null;

      tripsById.clear();
      tripsByIdTail.clear();
      tripsByRouteId.clear();
      tripsByRouteKey.clear();
      trips.forEach((trip) => {
        const tripId = normalize(trip.trip_id);
        if (tripId) {
          tripsById.set(tripId, trip);
          const tripIdTail = getTripIdParts(tripId).at(-1) || "";
          addTripIdToTailLookup(tripIdTail, trip);
        }
        const routeId = normalize(trip.route_id);
        addTripToLookup(tripsByRouteId, routeId, trip);
        const routeKey = getRouteKey(routeId);
        addTripToLookup(tripsByRouteKey, routeKey, trip);
        const tripRouteKey = getRouteKeyFromTripId(tripId);
        if (tripRouteKey && tripRouteKey !== routeKey) {
          addTripToLookup(tripsByRouteKey, tripRouteKey, trip);
        }
      });
    } catch (error) {
      console.warn("Trips laden mislukt; gebruik lege state.", error);
      trips = [];
      tripsById.clear();
      tripsByIdTail.clear();
      tripsByRouteId.clear();
      tripsByRouteKey.clear();
    }
  })();
  try {
    await tripsLoadPromise;
  } finally {
    tripsLoadPromise = null;
  }
}

async function laadRoutes() {
  if (routes.length) return;
  if (routesLoadPromise) return routesLoadPromise;
  routesLoadPromise = (async () => {
    try {
      const res = await fetchWithTimeout(`${BASE_URL}/routes.txt`, { cache: "default" });
      const text = await res.text();
      routes = parseDelimitedTable(text, { sourceLabel: "routes.txt" }).rows;
      lineSearchRouteIndex = null;

      routesById.clear();
      routesByKey.clear();
      routes.forEach((route) => {
        const routeId = normalize(route.route_id);
        if (routeId) routesById.set(routeId, route);
        const routeKey = getRouteKey(routeId);
        if (routeKey && !routesByKey.has(routeKey)) routesByKey.set(routeKey, route);
      });
    } catch (error) {
      console.warn("Routes laden mislukt; gebruik lege state.", error);
      routes = [];
      routesById.clear();
      routesByKey.clear();
    }
  })();
  try {
    await routesLoadPromise;
  } finally {
    routesLoadPromise = null;
  }
}

async function laadStops() {
  if (stopsById.size) return;
  if (stopsLoadPromise) return stopsLoadPromise;
  stopsLoadPromise = (async () => {
    try {
      const res = await fetchWithTimeout(`${BASE_URL}/stops.txt`, { cache: "default" });
      const text = await res.text();
      stops = parseDelimitedTable(text, { sourceLabel: "stops.txt" }).rows;

      stopsById.clear();
      stops.forEach((stop) => {
        const stopId = normalizeLookup(stop.stop_id);
        const stopCode = normalizeLookup(stop.stop_code);
        if (stopId) stopsById.set(stopId, stop);
        if (stopCode && !stopsById.has(stopCode)) stopsById.set(stopCode, stop);
      });
    } catch (error) {
      console.warn("Stops laden mislukt; gebruik lege state.", error);
      stops = [];
      stopsById.clear();
    }
  })();
  try {
    await stopsLoadPromise;
  } finally {
    stopsLoadPromise = null;
  }
}

initAppPreferences();
hideSplash(180);

// Homepagina: snelle voorbeelden en kaartknop
document.addEventListener("click", (event) => {
  const vehicleChip = event.target.closest?.("[data-hero-vehicle]");
  if (vehicleChip) {
    const input = document.getElementById("voertuignummer");
    if (input) input.value = vehicleChip.getAttribute("data-hero-vehicle") || "";
    void zoekAlles({ closeKeyboard: true });
    return;
  }
  if (event.target.closest?.("[data-hero-map]")) {
    const panel = document.getElementById("homeGtfsMapPanel");
    if (!panel) return;
    const reduce = document.documentElement.getAttribute("data-reduce-motion") === "true";
    panel.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    panel.focus({ preventScroll: true });
  }
});

if (BB_LAUNCH_ACTION) {
  window.setTimeout(() => {
    if (BB_LAUNCH_ACTION === "search") {
      const input = document.getElementById("voertuignummer");
      input?.focus();
    } else if (BB_LAUNCH_ACTION === "upload" && typeof openPhotoUploadForm === "function") {
      openPhotoUploadForm({});
    } else if (BB_LAUNCH_ACTION === "random") {
      void openRandomVehicle();
    } else if (BB_LAUNCH_ACTION === "sharedphoto") {
      void openSharedPhotoForUpload();
    }
  }, SPLASH_MIN_VISIBLE_MS + 120);
}

function clearInitialHeaderButtonFocus() {
  if (isAndroidTvPlatform || favoritesPanelOpen) return;
  if (document.activeElement === favoritesToggleBtn) {
    favoritesToggleBtn.blur();
  }
}

window.requestAnimationFrame(clearInitialHeaderButtonFocus);
window.addEventListener("load", () => {
  window.requestAnimationFrame(clearInitialHeaderButtonFocus);
}, { once: true });

function isTvSuggestionNavigationActive() {
  if (!isAndroidTvPlatform) return false;
  const activeElement = document.activeElement;
  if (!(activeElement instanceof Element)) return false;
  if (activeElement.matches(".inline-suggestion-list li, #suggestielijst li")) return true;
  if (!activeElement.matches("input")) return false;
  const shell = activeElement.closest(".suggestion-input-shell") || activeElement.parentElement;
  const listEl = shell?.querySelector(".inline-suggestion-list") || (activeElement.id === "voertuignummer" ? suggestieLijst : null);
  return !!listEl && !listEl.hidden && listEl.querySelectorAll("li").length > 0;
}

function warmUpVehiclesAndDeepLinks() {
  scheduleNonCriticalTask(() => {
    if (settings.showHomeRealtimeMap) {
      homeGtfsMapStarted = true;
      startHomeGtfsMapRefresh();
      void refreshHomeGtfsMap({ force: true }).catch((error) => console.warn("GTFS-overzichtskaart warm-up mislukt", error));
    }
    void laadVoertuigen()
      .then(async () => {
        await applyDeepLinkIfNeeded();
      })
      .catch((e) => console.warn("Warm-up voertuigen mislukt", e));
  }, 1500);
}

warmUpVehiclesAndDeepLinks();

async function zoekAlles(options = {}) {
  const {
    queryOverride = "",
    historyMode = routeNavigationLocked ? "replace" : "push",
    closeKeyboard = false,
    showLoading = true
  } = options;
  const searchToken = ++latestSearchToken;
  markUserInteraction();
  if (closeKeyboard) {
    dismissPrimaryVehicleSearchInput({ closeKeyboard: true });
  }
  const rawQuery = queryOverride || voertuigInput.value || "";
  const query = clampPrimaryVehicleQuery(rawQuery).trim();
  if (voertuigInput && voertuigInput.value !== query) {
    voertuigInput.value = query;
  }
  if(!query) return;
  // Zoeken vanuit Menu, Instellingen, Lijn of Halte: eerst netjes naar de startpagina, dan het resultaat tonen.
  const routeBeforeSearch = getRouteStateFromLocation();
  if (routeBeforeSearch.view && routeBeforeSearch.view !== "home") {
    const homeState = { view: "home", bus: "", compare: "" };
    window.history.replaceState({ bbRoute: true, ...homeState }, "", buildUrlForRouteState(homeState));
    try { await applyRouteStateFromLocation(); } catch (_) {}
    if (voertuigInput && voertuigInput.value !== query) voertuigInput.value = query;
  }
  if (showLoading) setPageLoading(true);
  setFavoritesPanel(false);
  if (query.toLowerCase() === "python") {
    hideSuggestionList(suggestieLijst);
    await confirmAndStartDownload({
      downloadType: "python",
      fileLabel: "BUSBIB.py",
      onConfirm: () => startPythonDownload()
    });
    setPageLoading(false);
    return;
  }
  if (query.toLowerCase() === "info") {
    hideSuggestionList(suggestieLijst);
    showInfoModal();
    setPageLoading(false);
    return;
  }
  if (query.toLowerCase() === "best") {
    hideSuggestionList(suggestieLijst);
    showFunnyModal();
    setPageLoading(false);
    return;
  }
  if (query.toLowerCase() === "bus beih") {
    hideSuggestionList(suggestieLijst);
    window.open("https://salajev.github.io/bus.be-fcl/index.html", "_blank", "noopener,noreferrer");
    setPageLoading(false);
    return;
  }
  if (voertuigen.length === 0) {
    // Vehicle data still has to load: show a skeleton instead of an empty card
    staticVehicleCardEl.hidden = false;
    resultsWrapEl.classList.add("show");
    resultsGridEl.classList.add("show");
    vasteDataEl.innerHTML = buildLoadingSkeletonMarkup(t("loading"), 4);
    await laadVoertuigen();
  }
  if (searchToken !== latestSearchToken) return;
  const resolved = resolveVehicleQuery(query, getVehicleInputResolvedId(voertuigInput));
  // Geen exact voertuig? Dan zoeken op eigenaar, model of een deel van een nummer → zoekpagina.
  if (!resolved.bus) {
    const catalogResults = searchCatalog(query);
    const exactGroup = [...catalogResults.owners, ...catalogResults.models].find((group) => group.key === normalizeSearchText(query));
    if (exactGroup || catalogResults.owners.length || catalogResults.models.length || catalogResults.vehicles.length > 1) {
      await openSearchPage(query, { group: exactGroup || null });
      return;
    }
  }
  closeSearchPage();
  const activeVehicleId = resolved.vehicleId || normalize(query);
  const bus = resolved.bus;
  setCurrentPageView("home");
  currentVehicleId = activeVehicleId;
  renderHomeFavorites();
  staticVehicleCardEl.hidden = false;
  realtimeVehicleCardEl.hidden = false;
  updateHeaderVisualRoutePresentation();
  realtimePausedByInactivity = false;
  setHomeGtfsMapVisible(false);
  if (compareVehicleId === currentVehicleId) compareVehicleId = "";
  if (resolved.vehicleId) {
    setVehicleInputResolvedId(voertuigInput, activeVehicleId);
    voertuigInput.value = getVehicleDisplayId(activeVehicleId);
  }
  updateFavoriteButtonState();

  hideSuggestionList(suggestieLijst);
  resultsWrapEl.classList.add("show");
  resultsGridEl.classList.add("show");
  closeBtnEl.style.display = "inline-flex";
  updateUrlState(historyMode);
  updateDocumentTitle(activeVehicleId);

  toonVasteData(activeVehicleId);
  if (compareVehicleId) {
    renderComparison();
  }
  lastUpdateEl.hidden = true;
  lastUpdateEl.textContent = `${t("lastUpdate")}: -`;

  if (isTrackingTemporarilyUnavailable()) {
    renderRealtimeUnavailableState(activeVehicleId, {
      withTracker: false,
      reason: getLabel("trackingStatusBanner", "Trackinginformatie is tijdelijk niet beschikbaar.")
    });
    setRealtimeMapVisibility(false);
    if (refresh) {
      clearInterval(refresh);
      refresh = null;
    }
    setPageLoading(false);
    return;
  }

  if (isOutOfService(bus)) {
    realtimeEl.innerHTML = t("outOfServiceNoRealtime");
    setRealtimeMapVisibility(false);
    routeTrail = [];
    if (trailLine && map) {
      map.removeLayer(trailLine);
      trailLine = null;
    }
    if (marker && map) {
      map.removeLayer(marker);
      marker = null;
    }
    lastUpdateEl.textContent = `${t("lastUpdate")}: -`;
    lastUpdateEl.hidden = true;
    if(refresh) {
      clearInterval(refresh);
      refresh = null;
    }
    setPageLoading(false);
    return;
  }

  setRealtimeMarkup(
    buildLoadingSkeletonMarkup(t("loading"), 3),
    `loading:${activeVehicleId}:${settings.language}`
  );
  // The vehicle record is already on screen. Keep realtime loading inline instead
  // of covering the whole app while remote feeds and map data finish loading.
  setPageLoading(false);
  routeTrail = [];
  if (trailLine && map) {
    map.removeLayer(trailLine);
    trailLine = null;
  }

  updateRealtime(activeVehicleId);
  restartRealtimeRefresh();
}

function terug(options = {}) {
  const {
    historyMode = routeNavigationLocked ? "replace" : "replace",
    scrollBehavior = "smooth"
  } = options;
  resultsGridEl.classList.remove("show");
  resultsWrapEl.classList.remove("show");
  staticVehicleCardEl.hidden = true;
  realtimeVehicleCardEl.hidden = true;
  closeBtnEl.style.display = "none";
  setHomeGtfsMapVisible(true);
  renderRealtimeUnavailableState("", { withTracker: false });
  vasteDataEl.innerHTML = t("noneSelected");
  hideVehiclePhotoCard();
  resetWeatherBlock();
  voertuigInput.value = "";
  setVehicleInputResolvedId(voertuigInput, "");
  currentVehicleId = "";
  renderHomeFavorites();
  updateHeaderVisualRoutePresentation();
  realtimePausedByInactivity = false;
  compareVehicleId = "";
  routeTrail = [];
  if(refresh) {
    clearInterval(refresh);
    refresh = null;
  }
  if (trailLine && map) {
    map.removeLayer(trailLine);
    trailLine = null;
  }
  lastUpdateEl.textContent = `${t("lastUpdate")}: -`;
  lastUpdateEl.hidden = true;
  setRealtimeMapVisibility(false);
  if(marker){ map.removeLayer(marker); marker=null; }
  clearComparison();
  updateFavoriteButtonState();
  updateUrlState(historyMode);
  updateDocumentTitle("");
  hideSuggestionList(suggestieLijst);
  window.scrollTo({ top: 0, behavior: settings.reduceMotion ? "auto" : scrollBehavior });
}

function findBusById(id) {
  return resolveVehicleSearch(id).bus;
}

function getVehicleOperator(bus) {
  return cleanText(getVehicleField(bus, "Vervoersmaatschappij") || getVehicleField(bus, "operator") || "");
}

function getVehicleOperatorType(bus) {
  const normalizedOperator = normalizeFieldKey(getVehicleOperator(bus));
  if (normalizedOperator.includes("le tec") || normalizedOperator.includes("tec")) return "tec";
  if (normalizedOperator.includes("mivb") || normalizedOperator.includes("stib")) return "mivb";
  return "delijn";
}

function canUseRealtimeForOperator(bus) {
  return getVehicleOperatorType(bus) === "delijn";
}

function canUseLocationForOperator(bus) {
  return getVehicleOperatorType(bus) === "delijn";
}

function buildInstagramSearchUrl(bus, vehicleId) {
  const normalizedId = normalize(vehicleId);
  const operatorType = getVehicleOperatorType(bus);
  if (operatorType === "tec") {
    return `https://www.instagram.com/explore/search/keyword/?q=${encodeURIComponent(`#tec${normalizedId}`)}`;
  }
  if (operatorType === "mivb") {
    return `https://www.instagram.com/explore/search/keyword/?q=${encodeURIComponent(`#mivb${normalizedId}`)}`;
  }
  return `https://www.instagram.com/explore/search/keyword/?q=${encodeURIComponent(`#dl${normalizedId}`)}`;
}

function isOutOfService(bus) {
  if (!bus) return false;
  const outOfServiceDate = getVehicleField(bus, "Uit dienst");
  if (getVehicleKind(bus) === "tram" && /^[01]$/.test(outOfServiceDate)) return outOfServiceDate === "1";
  return !!outOfServiceDate && outOfServiceDate !== "/";
}

function toonVasteData(id){
  const bus = findBusById(id);

  if(!bus){
    renderMissingVehicleStaticState(id);
    hideVehiclePhotoCard();
    return;
  }

  scheduleVehiclePhotoCardUpdate(id);

  const favoriteLabel = favorites.includes(id) ? t("favoriteRemove") : t("favoriteAdd");
  const favoriteStateSymbol = favorites.includes(id) ? "\u2605\uFE0E" : "\u2606\uFE0E";
  const safeFavoriteId = id.replace(/"/g, "&quot;");
  const favoriteClass = favorites.includes(id) ? "vehicle-favorite-btn is-favorite" : "vehicle-favorite-btn";

  const svgIcon = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">${d}</svg>`;
  let html = `
    <div class="bb-vhero">
      <div class="bb-vhero-copy">
        <p class="voertuignummer-display">${buildVehicleIdMarkup(bus, getVehicleDisplayId(bus) || bus.Voertuignummer)}</p>
        ${bus.Type ? `<p class="vehicle-type">${escapeHtml(bus.Type)}</p>` : ""}
        <p class="bb-vhero-meta">
          <span class="bb-cmp-status${isOutOfService(bus) ? " is-retired" : ""}">${escapeHtml(isOutOfService(bus) ? getLabel("searchRetired", "Uit dienst") : getLabel("searchSince", "In dienst"))}</span>
          ${cleanCatalogValue(getVehicleField(bus, "Eigenaar")) ? `<button type="button" class="bb-vhero-owner" data-owner-link="${escapeHtml(cleanCatalogValue(getVehicleField(bus, "Eigenaar")))}">${escapeHtml(cleanCatalogValue(getVehicleField(bus, "Eigenaar")))}</button>` : ""}
        </p>
      </div>
      <button id="favoriteInlineBtn" class="${favoriteClass} bb-fav-btn" type="button" title="${favoriteLabel}" aria-label="${favoriteLabel}" aria-pressed="${favorites.includes(id)}" data-id="${safeFavoriteId}">${BB_STAR_SVG}</button>
    </div>
    <dl class="bb-facts">`;
  for (const row of collectVehicleDisplayRows(bus)) {
    let waardeMarkup = escapeHtml(row.value);
    if (row.isHansea) {
      waardeMarkup = `<span class="hansea-number-display"><img src="media/icons/hansea.png" alt="Hansea" class="hansea-logo" loading="eager" decoding="async"><span>${escapeHtml(row.value)}</span></span>`;
    }
    html += `<div class="bb-fact"><dt>${escapeHtml(row.label)}</dt><dd>${waardeMarkup}</dd></div>`;
  }
  html += "</dl>";

  const igUrl = buildInstagramSearchUrl(bus, id);
  const links = [
    `<a class="btn bb-vaction btn--instagram" href="${igUrl}" target="_blank" rel="noopener">${svgIcon('<rect class="fi" x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="3.8"/><circle cx="17" cy="7" r=".6"/>')}<span class="btn-label">${localWord("instagramSearch")}</span></a>`,
    `<button id="vehicleCompareBtn" class="btn bb-vaction btn--compare" type="button" data-id="${safeFavoriteId}">${svgIcon('<rect class="fi" x="3.5" y="4.5" width="7" height="15" rx="2"/><rect x="13.5" y="4.5" width="7" height="15" rx="2"/>')}<span class="btn-label">${escapeHtml(getLabel("compareConfirm", "Vergelijken"))}</span></button>`,
    `<button class="btn bb-vaction btn--pdf" type="button" data-vehicle-pdf="${safeFavoriteId}">${svgIcon('<path class="fi" d="M6 3.5h8l4 4v13H6Z"/><path d="M14 3.5v4h4M9 13h6M9 16.5h4"/>')}<span class="btn-label">${escapeHtml(getLabel("pdfVehicle", "PDF-fiche"))}</span></button>`
  ];
  const idNum = Number(id);
  if (Number.isInteger(idNum) && idNum >= 4404 && idNum <= 4459) {
    links.push(`<a class="btn bb-vaction btn--story" href="https://sites.google.com/view/delijn-busspotter/dampkap" target="_blank" rel="noopener">${svgIcon('<path class="fi" d="M5 4.5h10.5L19 8v11.5H5Z"/><path d="M8.5 11h7M8.5 14.5h5"/>')}<span class="btn-label">${t("story44xx")}</span></a>`);
  }
  html += `<div class="ig-btn-wrap bb-vactions">${links.join("")}</div>`;
  html += `<button type="button" class="bb-report-link" data-report-vehicle="${safeFavoriteId}">${svgIcon('<path class="fi" d="M5 20.5V4.5h11l-1.8 4 1.8 4H5"/>')}<span>${escapeHtml(getLabel("reportWrongData", "Gegevens kloppen niet? Meld een fout"))}</span></button>`;
  vasteDataEl.innerHTML=html;
  updateFavoriteButtonState();
}

async function initMap(lat,lon){
  const L = await ensureLeafletLoaded();
  if(!map){
    const mapEl = document.getElementById("map");
    if(!mapEl) return;
    
    map=L.map("map", {
      attributionControl: true,
      preferCanvas: true,
      fadeAnimation: true,
      markerZoomAnimation: true,
      ...getScrollFriendlyMapOptions()
    }).setView([lat,lon],15);
    map.attributionControl?.setPrefix('<a href="https://leafletjs.com" target="_blank" rel="noopener noreferrer">Leaflet</a>');

    lastRealtimeMapCenter = { latitude: Number(lat), longitude: Number(lon) };
    lastRealtimeMapCenteredAt = Date.now();

    // Use the same keyless transit map as the overview; CARTO now requires a key.
    addPublicTransportTileLayer(map);
    addCurrentLocationControl(map);
    addMapFullscreenControl(map);
    addCenterOnVehicleControl(map);
    refreshRealtimeMapSize();
  }
}

// Knop "Centreer op voertuig" op de realtimekaart van de voertuigpagina.
function addCenterOnVehicleControl(mapInstance) {
  const L = window.L;
  if (!L || !mapInstance) return;
  const control = L.control({ position: "topleft" });
  control.onAdd = () => {
    const wrapper = L.DomUtil.create("div", "leaflet-bar leaflet-control-center-vehicle");
    const button = L.DomUtil.create("button", "leaflet-control-location-button bb-center-vehicle-btn", wrapper);
    const label = getLabel("mapCenterVehicle", "Centreer op voertuig");
    button.type = "button";
    button.title = label;
    button.setAttribute("aria-label", label);
    button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle class="fi" cx="12" cy="12" r="4"/><circle cx="12" cy="12" r="8"/><path d="M12 1.8v3M12 19.2v3M1.8 12h3M19.2 12h3"/></svg>';
    L.DomEvent.disableClickPropagation(wrapper);
    L.DomEvent.on(button, "click", (event) => {
      L.DomEvent.stop(event);
      const target = typeof marker !== "undefined" && marker?.getLatLng ? marker.getLatLng() : null;
      if (!target) return;
      mapInstance.setView(target, Math.max(mapInstance.getZoom(), 16), { animate: !settings.reduceMotion });
      lastRealtimeMapCenter = { latitude: target.lat, longitude: target.lng };
      lastRealtimeMapCenteredAt = Date.now();
    });
    return wrapper;
  };
  control.addTo(mapInstance);
}

function calculateApproxDistanceMeters(latitudeA, longitudeA, latitudeB, longitudeB) {
  const earthRadiusMeters = 6371000;
  const toRadians = (value) => value * (Math.PI / 180);
  const deltaLatitude = toRadians(latitudeB - latitudeA);
  const deltaLongitude = toRadians(longitudeB - longitudeA);
  const latitudeARadians = toRadians(latitudeA);
  const latitudeBRadians = toRadians(latitudeB);
  const a = Math.sin(deltaLatitude / 2) ** 2 +
    Math.cos(latitudeARadians) * Math.cos(latitudeBRadians) *
    Math.sin(deltaLongitude / 2) ** 2;
  return 2 * earthRadiusMeters * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function shouldRecenterRealtimeMap(latitude, longitude) {
  if (!lastRealtimeMapCenter) return true;
  const elapsedMs = Date.now() - lastRealtimeMapCenteredAt;
  const movedDistanceMeters = calculateApproxDistanceMeters(
    lastRealtimeMapCenter.latitude,
    lastRealtimeMapCenter.longitude,
    Number(latitude),
    Number(longitude)
  );
  return (
    movedDistanceMeters >= REALTIME_MAP_RECENTER_MIN_DISTANCE_METERS &&
    elapsedMs >= REALTIME_MAP_RECENTER_MIN_INTERVAL_MS
  );
}

function getEntityVehiclePayload(entity) {
  return entity?.vehicle || entity?.vehiclePosition || entity?.vehicle_position || null;
}

function getEntityTripUpdatePayload(entity) {
  return entity?.tripUpdate || entity?.trip_update || null;
}

function extractTripDescriptor(...sources) {
  for (const source of sources) {
    if (!source || typeof source !== "object") continue;
    const candidates = [
      source.trip,
      source.tripDescriptor,
      source.trip_descriptor,
      source.tripUpdate,
      source.trip_update,
      source
    ];
    for (const candidate of candidates) {
      if (!candidate || typeof candidate !== "object") continue;
      const tripId = cleanText(candidate.tripId || candidate.trip_id || candidate.tripID || "");
      const routeId = cleanText(candidate.routeId || candidate.route_id || candidate.lineId || candidate.line_id || "");
      const routeShortName = cleanText(candidate.routeShortName || candidate.route_short_name || candidate.lineShortName || candidate.line_short_name || "");
      const headsign = cleanText(candidate.tripHeadsign || candidate.trip_headsign || candidate.headsign || candidate.destination || "");
      if (tripId || routeId || routeShortName || headsign) {
        return { tripId, routeId, routeShortName, headsign };
      }
    }
  }
  return { tripId: "", routeId: "", routeShortName: "", headsign: "" };
}

function getVehicleDescriptorId(vehicleDescriptor) {
  return cleanText(
    vehicleDescriptor?.id ||
    vehicleDescriptor?.vehicleId ||
    vehicleDescriptor?.vehicle_id ||
    vehicleDescriptor?.label ||
    ""
  );
}

function getVehicleIdFromTripUpdate(tripUpdate) {
  if (!tripUpdate || typeof tripUpdate !== "object") return "";
  const descriptor =
    tripUpdate?.vehicle ||
    tripUpdate?.vehicleDescriptor ||
    tripUpdate?.vehicle_descriptor;
  return getVehicleDescriptorId(descriptor);
}

function normalizeRealtimeTimestamp(value) {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value > 1e12 ? value : value * 1000;
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return Number.NaN;
    if (/^\d+$/.test(trimmed)) {
      const numericValue = Number(trimmed);
      return Number.isFinite(numericValue)
        ? (numericValue > 1e12 ? numericValue : numericValue * 1000)
        : Number.NaN;
    }
    const parsed = Date.parse(trimmed);
    return Number.isFinite(parsed) ? parsed : Number.NaN;
  }
  return Number.NaN;
}

function getRealtimeTimestampCandidates(source) {
  if (!source || typeof source !== "object") return [];
  return [
    source.time,
    source.timestamp,
    source.updatedAt,
    source.updated_at,
    source.lastUpdated,
    source.last_updated,
    source.position?.time,
    source.position?.timestamp,
    source.trip?.time,
    source.trip?.timestamp,
    source.vehicle?.time,
    source.vehicle?.timestamp,
    source.vehiclePosition?.time,
    source.vehiclePosition?.timestamp,
    source.vehicle_position?.time,
    source.vehicle_position?.timestamp
  ];
}

function getEntityRealtimeTimestamp(entity) {
  const payloadCandidates = [
    entity,
    getEntityVehiclePayload(entity),
    getEntityTripUpdatePayload(entity)
  ];
  let bestTimestamp = Number.NaN;
  payloadCandidates.forEach((candidate) => {
    getRealtimeTimestampCandidates(candidate).forEach((value) => {
      const timestamp = normalizeRealtimeTimestamp(value);
      if (!Number.isFinite(timestamp)) return;
      if (!Number.isFinite(bestTimestamp) || timestamp > bestTimestamp) {
        bestTimestamp = timestamp;
      }
    });
  });
  return bestTimestamp;
}

function formatRealtimeTimestampForUi(timestamp) {
  if (!Number.isFinite(timestamp)) return "";
  return formatTimeForUi(new Date(timestamp));
}

function getTripUpdateForVehicleFromDerivedData(derivedData, vehicleId, tripId = "") {
  const normalizedVehicleId = cleanText(vehicleId);
  const normalizedTripId = cleanText(tripId);
  if (!derivedData) return null;

  if (normalizedTripId) {
    const matchingTripUpdates = derivedData.tripUpdatesByTripId.get(normalizedTripId) || [];
    const exactTripUpdates = matchingTripUpdates.filter(
      (tripUpdate) => extractTripDescriptor(tripUpdate).tripId === normalizedTripId
    );
    if (exactTripUpdates.length) {
      const vehicleTripUpdates = exactTripUpdates.filter(
        (tripUpdate) => getVehicleIdFromTripUpdate(tripUpdate) === normalizedVehicleId
      );
      const candidates = vehicleTripUpdates.length ? vehicleTripUpdates : exactTripUpdates;
      return candidates.reduce((best, current) => chooseMostRecentEntity(best, current), null);
    }
  }

  const directMatch = derivedData.tripUpdatesByVehicleId.get(normalizedVehicleId);
  if (directMatch) return directMatch;

  if (!normalizedTripId) return null;
  const matchingTripUpdates = derivedData.tripUpdatesByTripId.get(normalizedTripId) || [];
  return matchingTripUpdates.reduce((best, current) => chooseMostRecentEntity(best, current), null);
}

function getTripUpdateForEntityIdFromDerivedData(derivedData, entityId) {
  const normalizedEntityId = cleanText(entityId);
  if (!normalizedEntityId || !derivedData) return null;
  return derivedData.tripUpdatesByEntityId.get(normalizedEntityId) || null;
}

function getDelaySecondsFromTripUpdate(tripUpdate) {
  const updates = tripUpdate?.stopTimeUpdate || tripUpdate?.stop_time_update;
  if (!Array.isArray(updates) || updates.length === 0) return null;
  const now = Math.floor(Date.now() / 1000);
  let best = null;

  for (const stop of updates) {
    const candidates = [stop.departure, stop.arrival];
    for (const c of candidates) {
      if (!c) continue;
      const delay = typeof c.delay === "number" ? c.delay : (typeof c.delay_seconds === "number" ? c.delay_seconds : null);
      if (typeof delay !== "number") continue;
      const eventTime = typeof c.time === "number" ? c.time : (typeof c.timestamp === "number" ? c.timestamp : null);
      const score = typeof eventTime === "number" ? Math.abs(eventTime - now) : Number.MAX_SAFE_INTEGER;
      if (!best || score < best.score) {
        best = { delay, score };
      }
    }
  }
  return best ? best.delay : null;
}

function normalizeStopSequence(value) {
  const numericValue = Number(value);
  return Number.isFinite(numericValue) ? numericValue : Number.NaN;
}

function extractVehicleCurrentStatus(vehiclePayload = {}) {
  return cleanText(
    vehiclePayload?.currentStatus ||
    vehiclePayload?.current_status ||
    vehiclePayload?.stopStatus?.currentStatus ||
    vehiclePayload?.stopStatus?.current_status ||
    vehiclePayload?.stopStatus?.status ||
    ""
  ).toUpperCase();
}

function extractVehicleCurrentStopSequence(vehiclePayload = {}) {
  const candidates = [
    vehiclePayload?.currentStopSequence,
    vehiclePayload?.current_stop_sequence,
    vehiclePayload?.stopStatus?.currentStopSequence,
    vehiclePayload?.stopStatus?.current_stop_sequence,
    vehiclePayload?.stopStatus?.stopSequence,
    vehiclePayload?.stopStatus?.stop_sequence,
    vehiclePayload?.trip?.currentStopSequence,
    vehiclePayload?.trip?.current_stop_sequence
  ];

  for (const candidate of candidates) {
    const sequence = normalizeStopSequence(candidate);
    if (Number.isFinite(sequence)) return sequence;
  }
  return Number.NaN;
}

function extractDirectCurrentStopId(vehiclePayload = {}) {
  const candidates = [
    vehiclePayload?.stopId,
    vehiclePayload?.stop_id,
    vehiclePayload?.currentStopId,
    vehiclePayload?.current_stop_id,
    vehiclePayload?.assignedStopId,
    vehiclePayload?.assigned_stop_id,
    vehiclePayload?.stopStatus?.stopId,
    vehiclePayload?.stopStatus?.stop_id,
    vehiclePayload?.stopStatus?.currentStopId,
    vehiclePayload?.stopStatus?.current_stop_id,
    vehiclePayload?.stopStatus?.assignedStopId,
    vehiclePayload?.stopStatus?.assigned_stop_id,
    vehiclePayload?.trip?.stopId,
    vehiclePayload?.trip?.stop_id
  ];

  for (const candidate of candidates) {
    const stopId = cleanText(candidate);
    if (stopId) return stopId;
  }
  return "";
}

function getCurrentStopIdFromTripUpdate(tripUpdate) {
  const updates = tripUpdate?.stopTimeUpdate || tripUpdate?.stop_time_update;
  if (!Array.isArray(updates) || updates.length === 0) return "";

  const now = Math.floor(Date.now() / 1000);
  const graceWindowSeconds = 120;
  const normalizedUpdates = updates.map((stop, index) => {
    const stopId = cleanText(stop?.stopId || stop?.stop_id || stop?.assignedStopId || stop?.assigned_stop_id || "");
    const arrivalTime =
      typeof stop?.arrival?.time === "number" ? stop.arrival.time :
      (typeof stop?.arrival?.timestamp === "number" ? stop.arrival.timestamp : null);
    const departureTime =
      typeof stop?.departure?.time === "number" ? stop.departure.time :
      (typeof stop?.departure?.timestamp === "number" ? stop.departure.timestamp : null);
    const eventTime =
      typeof departureTime === "number" ? departureTime :
      (typeof arrivalTime === "number" ? arrivalTime : null);
    return {
      stopId,
      arrivalTime,
      departureTime,
      eventTime,
      index
    };
  }).filter((stop) => stop.stopId);

  if (!normalizedUpdates.length) return "";

  const upcomingStop = normalizedUpdates
    .filter((stop) => typeof stop.eventTime === "number" && stop.eventTime >= now - graceWindowSeconds)
    .sort((a, b) => {
      if (a.eventTime !== b.eventTime) return a.eventTime - b.eventTime;
      return a.index - b.index;
    })[0];
  if (upcomingStop) return upcomingStop.stopId;

  const latestPastStop = normalizedUpdates
    .filter((stop) => typeof stop.eventTime === "number")
    .sort((a, b) => {
      if (a.eventTime !== b.eventTime) return b.eventTime - a.eventTime;
      return b.index - a.index;
    })[0];
  if (latestPastStop) return latestPastStop.stopId;

  return normalizedUpdates[0]?.stopId || "";
}

function getCurrentStopContext(vehiclePayload, tripUpdate) {
  const directStopId = extractDirectCurrentStopId(vehiclePayload);
  if (directStopId) {
    return { stopId: directStopId, source: "vehicle-stop-id" };
  }

  const updates = tripUpdate?.stopTimeUpdate || tripUpdate?.stop_time_update;
  const currentSequence = extractVehicleCurrentStopSequence(vehiclePayload);
  const currentStatus = extractVehicleCurrentStatus(vehiclePayload);

  if (Array.isArray(updates) && updates.length && Number.isFinite(currentSequence)) {
    const normalizedBySequence = updates
      .map((stop, index) => ({
        stopId: cleanText(stop?.stopId || stop?.stop_id || stop?.assignedStopId || stop?.assigned_stop_id || ""),
        stopSequence: normalizeStopSequence(stop?.stopSequence ?? stop?.stop_sequence),
        index
      }))
      .filter((stop) => stop.stopId && Number.isFinite(stop.stopSequence))
      .sort((left, right) => {
        if (left.stopSequence !== right.stopSequence) return left.stopSequence - right.stopSequence;
        return left.index - right.index;
      });

    if (normalizedBySequence.length) {
      const exactMatch = normalizedBySequence.find((stop) => stop.stopSequence === currentSequence);
      if (exactMatch) {
        if (currentStatus === "IN_TRANSIT_TO") {
          const previousStop = [...normalizedBySequence]
            .reverse()
            .find((stop) => stop.stopSequence < currentSequence);
          if (previousStop) {
            return { stopId: previousStop.stopId, source: "vehicle-sequence-previous" };
          }
        }
        return { stopId: exactMatch.stopId, source: "vehicle-sequence-exact" };
      }

      const lowerMatch = [...normalizedBySequence]
        .reverse()
        .find((stop) => stop.stopSequence < currentSequence);
      if (lowerMatch) {
        return { stopId: lowerMatch.stopId, source: "vehicle-sequence-lower" };
      }
    }
  }

  return {
    stopId: getCurrentStopIdFromTripUpdate(tripUpdate),
    source: "trip-update-fallback"
  };
}

function getStopByStopId(stopId) {
  const normalized = normalizeLookup(stopId);
  if (!normalized) return null;
  return stopsById.get(normalized) || null;
}

function getStopDisplayName(stopId) {
  return cleanText(getStopByStopId(stopId)?.stop_name) ||
    getLabel("unknownStop", "Onbekende halte");
}

function getDestinationDisplayName(destination) {
  const normalized = cleanText(destination);
  if (!normalized) return "";
  const stopName = cleanText(getStopByStopId(normalized)?.stop_name);
  if (stopName) return stopName;
  return /^\d{4,6}$/.test(normalized)
    ? getLabel("unknownStop", "Onbekende halte")
    : normalized;
}

function getTripUpdateDestination(tripUpdate) {
  const updates = tripUpdate?.stopTimeUpdate || tripUpdate?.stop_time_update;
  if (!Array.isArray(updates)) return "";

  const stops = updates.map((stop, index) => ({
    stopId: cleanText(stop?.stopId || stop?.stop_id || stop?.assignedStopId || stop?.assigned_stop_id || ""),
    sequence: normalizeStopSequence(stop?.stopSequence ?? stop?.stop_sequence),
    index
  })).filter((stop) => stop.stopId);
  if (stops.length < 2) return "";

  if (stops.every((stop) => Number.isFinite(stop.sequence))) {
    stops.sort((left, right) => left.sequence - right.sequence || left.index - right.index);
  }
  const destinationStop = getStopByStopId(stops[stops.length - 1].stopId);
  return cleanText(destinationStop?.stop_name);
}

async function updateRealtime(id){
  const requestToken = ++realtimeRequestToken;
  const bus = findBusById(id);
  if (isTrackingTemporarilyUnavailable()) {
    renderRealtimeUnavailableState(id, {
      withTracker: false,
      reason: getLabel("trackingStatusBanner", "Trackinginformatie is tijdelijk niet beschikbaar.")
    });
    setRealtimeMapVisibility(false);
    lastUpdateEl.textContent = `${t("lastUpdate")}: -`;
    lastUpdateEl.hidden = true;
    setPageLoading(false);
    return;
  }
  if (bus && !canUseRealtimeForOperator(bus)) {
    renderRealtimeUnavailableState(id, {
      withTracker: false,
      reason: getLabel("realtimeUnavailableOperator", "Realtime locatie is niet beschikbaar voor deze vervoersmaatschappij.")
    });
    setRealtimeMapVisibility(false);
    lastUpdateEl.textContent = `${t("lastUpdate")}: -`;
    lastUpdateEl.hidden = true;
    setPageLoading(false);
    return;
  }
  try{
    const data = await fetchRealtimeFeed();
    if (requestToken !== realtimeRequestToken || id !== currentVehicleId) return;
    dataLoadTimestamps.realtime = Date.now();
    const derivedData = getRealtimeFeedDerivedData(data);
    const normalizedRequestedId = cleanText(id);
    const gpsEntity = derivedData.gpsEntityByVehicleId.get(normalizedRequestedId) || null;
    const gps = gpsEntity ? { vehicle: getEntityVehiclePayload(gpsEntity) } : null;
    const gpsEntityTimestamp = getEntityRealtimeTimestamp(gpsEntity);

    if(!gps){
      renderRealtimeUnavailableState(id, { withTracker: true });
      setRealtimeMapVisibility(false);
      lastUpdateEl.textContent = `${t("lastUpdate")}: -`;
      lastUpdateEl.hidden = true;
      return;
    }

    const v=gps.vehicle;
    const vehicleDescriptor = extractTripDescriptor(v);
    let tripUpdate = getTripUpdateForVehicleFromDerivedData(derivedData, id, vehicleDescriptor.tripId);
    if (!tripUpdate) {
      const gpsEntityId = cleanText(gpsEntity?.id || gpsEntity?.entityId || gpsEntity?.entity_id || "");
      tripUpdate = getTripUpdateForEntityIdFromDerivedData(derivedData, gpsEntityId);
    }
    const tripUpdateDescriptor = extractTripDescriptor(tripUpdate);
    const descriptor = {
      tripId: vehicleDescriptor.tripId || tripUpdateDescriptor.tripId,
      routeId: vehicleDescriptor.routeId || tripUpdateDescriptor.routeId,
      routeShortName: vehicleDescriptor.routeShortName || tripUpdateDescriptor.routeShortName,
      headsign: vehicleDescriptor.headsign || tripUpdateDescriptor.headsign
    };
    const tripid = descriptor.tripId;

    // Zorg dat trips/routes geladen zijn
    await Promise.all([
      trips.length === 0 ? laadTrips() : Promise.resolve(),
      routes.length === 0 ? laadRoutes() : Promise.resolve(),
      stopsById.size === 0 ? laadStops() : Promise.resolve()
    ]);
    if (requestToken !== realtimeRequestToken || id !== currentVehicleId) return;
    const tripUpdateVehicleId = getVehicleIdFromTripUpdate(tripUpdate);
    const sameVehicleTripUpdate = !!tripUpdate && tripUpdateVehicleId === normalizedRequestedId;
    const sameTripTripUpdate = !!tripUpdate && !!vehicleDescriptor.tripId && !!tripUpdateDescriptor.tripId && vehicleDescriptor.tripId === tripUpdateDescriptor.tripId;
    const canUseTripUpdateStop = sameVehicleTripUpdate || sameTripTripUpdate;
    const currentStopContext = canUseTripUpdateStop ? getCurrentStopContext(v, tripUpdate) : { stopId: "", source: "unavailable" };
    const currentStopId = currentStopContext.stopId;
    const currentStop = getStopByStopId(currentStopId);
    const currentStopName = getStopDisplayName(currentStopId);
    const currentStopUrlRaw = (currentStop?.stop_url || "").toString().trim();
    const currentStopUrl = /^https?:\/\//i.test(currentStopUrlRaw) ? currentStopUrlRaw : "";

    // Robuuste matching: normaliseer en probeer exact / endsWith / includes
    const nTripId = cleanText(tripid);
    const provisionalRouteId = pickFirstText(cleanText(descriptor.routeId), getRouteKeyFromTripId(nTripId));
    const tripData = findTripData(provisionalRouteId, nTripId, descriptor.headsign);
    const blockId = cleanText(tripData?.block_id || "");
    
    const routeId = pickFirstText(
      tripData?.route_id,
      provisionalRouteId,
      getRouteKeyFromTripId(nTripId)
    );
    const routeData = findRouteDataByRouteId(routeId, nTripId);

    const routeShortRaw = pickFirstText(
      routeData?.route_short_name,
      descriptor.routeShortName,
      routeId
    );
    const routeShort = routeShortRaw || "?";
    const tripHeadsign = pickFirstText(tripData?.trip_headsign, descriptor.headsign);
    const destinationText = getDestinationDisplayName(tripHeadsign) ||
      (canUseTripUpdateStop ? getTripUpdateDestination(tripUpdate) : "") ||
      "-";
    if (routeShort === "?" || destinationText === "-") {
      console.warn("[BUSBIB] lijn/bestemming niet gevonden", {
        vehicleId: normalizedRequestedId,
        gpsEntityId: cleanText(gpsEntity?.id || ""),
        currentStopId,
        currentStopSource: currentStopContext.source,
        canUseTripUpdateStop,
        tripUpdateVehicleId,
        descriptorHeadsign: cleanText(descriptor.headsign),
        provisionalRouteId,
        vehicleDescriptor,
        tripUpdateDescriptor,
        tripId: nTripId,
        routeId,
        hasTripData: !!tripData,
        hasRouteData: !!routeData,
        hasTripUpdate: !!tripUpdate
      });
    }
    const routeUrlRaw = (routeData?.route_url || "").toString().trim();
    const routeUrl = /^https?:\/\//i.test(routeUrlRaw) ? routeUrlRaw : "";
    const routeColorRaw = (routeData?.route_color || "").replace(/[^0-9a-fA-F]/g, "").slice(0, 6);
    const routeTextColorRaw = (routeData?.route_text_color || "").replace(/[^0-9a-fA-F]/g, "").slice(0, 6);
    const routeColor = routeColorRaw.length === 6 ? `#${routeColorRaw}` : "#2563eb";
    const routeTextColor = routeTextColorRaw.length === 6 ? `#${routeTextColorRaw}` : "#ffffff";
    if (routeShort !== "?" && destinationText !== "-") {
      updateHeaderVisualRoutePresentation(routeShort, destinationText, routeColor, routeTextColor);
    } else {
      updateHeaderVisualRoutePresentation();
    }

    // Delay from trip updates is authoritative; fallback to vehicle payload
    let delaySeconds = canUseTripUpdateStop ? getDelaySecondsFromTripUpdate(tripUpdate) : null;
    if (typeof delaySeconds !== "number" && typeof gps.vehicle.trip?.delay === "number") {
      delaySeconds = gps.vehicle.trip.delay;
    }
    if (typeof delaySeconds !== "number" && typeof v.stopStatus?.delay === "number") {
      delaySeconds = v.stopStatus.delay;
    }
    if (typeof delaySeconds !== "number") delaySeconds = 0;
    delayMinutes = delaySeconds < 0
      ? -Math.round(Math.abs(delaySeconds) / 60)
      : Math.round(delaySeconds / 60);
    
    const msgDelay = formatDelayMessage(delayMinutes);
    const delayClass = delayMinutes < 0 ? "delay-early" : delayMinutes > 0 ? "delay-late" : "delay-ontime";
    const routeRowInner = `
      <span class="line-badge" style="--line-badge-bg:${routeColor};--line-badge-fg:${routeTextColor};">${escapeHtml(routeShort)}</span>
      <span class="destination-text">${escapeHtml(destinationText)}</span>
    `;
    const routeRowMarkup = routeUrl
      ? `<a class="route-destination-row route-link" href="${escapeHtml(routeUrl)}" target="_blank" rel="noopener noreferrer">${routeRowInner}</a>`
      : `<div class="route-destination-row">${routeRowInner}</div>`;
    const currentStopValueMarkup = currentStopUrl
      ? `<a class="current-stop-link" href="${escapeHtml(currentStopUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(currentStopName)}</a>`
      : `<span class="current-stop-link">${escapeHtml(currentStopName)}</span>`;
    const rtIcon = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">${d}</svg>`;
    const blockIdMarkup = blockId
      ? `<div class="bb-rt-fact realtime-block-id"><dt>${rtIcon('<rect class="fi" x="4" y="5" width="16" height="14" rx="3"/><path d="M8 10h8M8 14h5"/>')}Block ID</dt><dd>${escapeHtml(blockId)}</dd></div>`
      : "";

    const realtimeMarkup = `
      <div class="realtime-summary-card bb-rt">
        <div class="bb-rt-head">
          ${routeRowMarkup}
          <span class="delay-status bb-rt-delay ${delayClass}">${escapeHtml(msgDelay)}</span>
        </div>
        <dl class="bb-rt-facts">
          <div class="bb-rt-fact current-stop-row">
            <dt>${rtIcon('<path class="fi" d="M12 20.5s6.5-5.6 6.5-10.5a6.5 6.5 0 1 0-13 0c0 4.9 6.5 10.5 6.5 10.5Z"/><circle cx="12" cy="10" r="2.3"/>')}${escapeHtml(t("currentStop"))}</dt>
            <dd>${currentStopValueMarkup}</dd>
          </div>
          ${blockIdMarkup}
        </dl>
      </div>
    `;
    setRealtimeMarkup(
      realtimeMarkup,
      `live:${normalizedRequestedId}:${routeShort}:${destinationText}:${currentStopName}:${delayClass}:${msgDelay}:${blockId}:${settings.language}`
    );
    if (canUseLocationForOperator(bus)) {
      await initMap(v.position.latitude,v.position.longitude);
      if (requestToken !== realtimeRequestToken || id !== currentVehicleId) return;
      if (map) {
        setRealtimeMapVisibility(true);
        void updateWeatherForCoordinates(Number(v.position.latitude), Number(v.position.longitude));
      } else {
        setRealtimeMapVisibility(false);
      }
    } else {
      setRealtimeMapVisibility(false);
    }
    lastUpdateEl.textContent = `${t("lastUpdate")}: ${formatRealtimeTimestampForUi(gpsEntityTimestamp) || formatTimeForUi(new Date())}`;
    lastUpdateEl.hidden = false;

    if (!canUseLocationForOperator(bus)) {
      return;
    }

    if (!map) return;
    if (requestToken !== realtimeRequestToken || id !== currentVehicleId) return;
    const L = window.L;
    routeTrail.push([v.position.latitude, v.position.longitude]);
    if (routeTrail.length > REALTIME_ROUTE_TRAIL_MAX_POINTS) routeTrail.shift();
    if (routeTrail.length >= 2) {
      if (!trailLine) {
        trailLine = L.polyline(routeTrail, { color: "#ef4444", weight: 4, opacity: 0.75 }).addTo(map);
      } else {
        trailLine.setLatLngs(routeTrail);
      }
    }

    if (shouldRecenterRealtimeMap(v.position.latitude, v.position.longitude)) {
      map.setView([v.position.latitude, v.position.longitude], 15);
      lastRealtimeMapCenter = {
        latitude: Number(v.position.latitude),
        longitude: Number(v.position.longitude)
      };
      lastRealtimeMapCenteredAt = Date.now();
    }

    const bearing = v.position.bearing || 0;

    if(marker) {
      marker.setLatLng([v.position.latitude,v.position.longitude]);
      // update rotation of img inside divIcon
      const el = marker.getElement && marker.getElement();
      if(el){
        const img = el.querySelector('img');
        if(img) img.style.transform = `rotate(${bearing}deg)`;
      }
    } else {
      marker = L.marker([v.position.latitude,v.position.longitude], { icon: getBusIcon() })
        .addTo(map);
      // set initial rotation
      const el = marker.getElement && marker.getElement();
      if(el){
        const img = el.querySelector('img');
        if(img) img.style.transform = `rotate(${bearing}deg)`;
      }
    }

  }catch(e){
    if (requestToken !== realtimeRequestToken || id !== currentVehicleId) return;
    console.warn("Realtime laden mislukt", e);
    const reason = /timeout/i.test(String(e?.message || ""))
      ? getLabel("realtimeTimeout", "Realtime laden duurde te lang. Probeer de officiële tracker van De Lijn.")
      : t("realtimeError");
    renderRealtimeUnavailableState(id, { withTracker: true, reason });
    setRealtimeMapVisibility(false);
    lastUpdateEl.textContent = `${t("lastUpdate")}: -`;
    lastUpdateEl.hidden = true;
  } finally {
    if (requestToken === realtimeRequestToken && id === currentVehicleId) {
      setPageLoading(false);
    }
  }
}

// ===== Service worker: nieuwe versie klaar → melding "Vernieuwen" =====
if ('serviceWorker' in navigator) {
  let reloadingForUpdate = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!reloadingForUpdate) return;
    window.location.reload();
  });
  const offerUpdate = (worker) => {
    if (!worker || !navigator.serviceWorker.controller) return;
    showStatusBanner({
      id: "update",
      tone: "info",
      text: getLabel("updateReady", "Er is een nieuwe versie van BUSBIB."),
      actionLabel: getLabel("updateNow", "Vernieuwen"),
      onAction: () => {
        reloadingForUpdate = true;
        worker.postMessage({ type: 'SKIP_WAITING' });
        // Valt de wissel om een of andere reden niet, herlaad dan toch na 3 seconden.
        setTimeout(() => window.location.reload(), 3000);
      }
    });
  };
  navigator.serviceWorker.register('sw.js', { scope: '/', updateViaCache: 'none' })
    .then((registration) => {
      if (!registration) return;
      if (registration.waiting) offerUpdate(registration.waiting);
      registration.addEventListener('updatefound', () => {
        const worker = registration.installing;
        worker?.addEventListener('statechange', () => {
          if (worker.state === 'installed') offerUpdate(worker);
        });
      });
      const checkForUpdate = () => registration.update().catch(() => {});
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') checkForUpdate();
      });
      window.addEventListener('online', checkForUpdate);
      setInterval(checkForUpdate, 60 * 60 * 1000);
    })
    .catch(err => console.error('Service Worker registratie mislukt:', err));
}

// Dark scheme preference listener
const prefersColorScheme = window.matchMedia("(prefers-color-scheme: dark)");
if (prefersColorScheme?.addEventListener) {
  prefersColorScheme.addEventListener("change", () => {
    if (window.settings && window.settings.theme === "auto") {
      if (window.updateSystemUiThemeColor) window.updateSystemUiThemeColor();
    }
  });
} else if (prefersColorScheme?.addListener) {
  prefersColorScheme.addListener(() => {
    if (window.settings && window.settings.theme === "auto") {
      if (window.updateSystemUiThemeColor) window.updateSystemUiThemeColor();
    }
  });
}


// ===== Extra app-functies (PWA) =====
// 1. Badge op het app-icoon: aantal actuele meldingen voor je favoriete lijnen.
function updateAppBadge(count) {
  try {
    if (!("setAppBadge" in navigator)) return;
    if (count > 0) void navigator.setAppBadge(count).catch(() => {});
    else void navigator.clearAppBadge().catch(() => {});
  } catch (_) {}
  void storeFavoriteLinesForBackground();
}

// 2. Scherm blijft aan zolang je een voertuig volgt op de kaart.
let screenWakeLock = null;
let screenWakeLockWanted = false;
async function setScreenWakeLock(active) {
  screenWakeLockWanted = active;
  try {
    if (active && "wakeLock" in navigator && document.visibilityState === "visible" && !screenWakeLock) {
      screenWakeLock = await navigator.wakeLock.request("screen");
      screenWakeLock.addEventListener("release", () => { screenWakeLock = null; });
    } else if (!active && screenWakeLock) {
      await screenWakeLock.release();
      screenWakeLock = null;
    }
  } catch (_) {
    screenWakeLock = null;
  }
}
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && screenWakeLockWanted) void setScreenWakeLock(true);
});

// 3. Meldingen op de achtergrond: de service worker kent je favoriete lijnen (heel klein bestand)
//    en zet de badge ook als de app dicht is (alleen geïnstalleerde app, waar de browser dit toestaat).
const BACKGROUND_STATE_CACHE = "bbstate-v1";
async function storeFavoriteLinesForBackground() {
  try {
    if (!("caches" in window)) return;
    const cache = await caches.open(BACKGROUND_STATE_CACHE);
    const ids = (Array.isArray(favoriteLines) ? favoriteLines : []).map((line) => cleanText(line.id)).filter(Boolean);
    await cache.put("/__bb/favorite-lines.json", new Response(JSON.stringify(ids), { headers: { "Content-Type": "application/json" } }));
    const registration = await navigator.serviceWorker?.ready;
    if (!registration?.periodicSync) return;
    if (!ids.length) { await registration.periodicSync.unregister("busbib-alerts").catch(() => {}); return; }
    const status = await navigator.permissions?.query({ name: "periodic-background-sync" }).catch(() => null);
    if (status && status.state !== "granted") return;
    await registration.periodicSync.register("busbib-alerts", { minInterval: 60 * 60 * 1000 }).catch(() => {});
  } catch (_) {}
}

// 4. Sneltoets op pc: "/" springt naar het zoekveld.
document.addEventListener("keydown", (event) => {
  if (event.key !== "/" || event.ctrlKey || event.metaKey || event.altKey) return;
  const target = event.target;
  if (target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
  if (document.querySelector(".pdf-modal:not([hidden])")) return;
  event.preventDefault();
  voertuigInput?.focus();
  voertuigInput?.select?.();
});

// 5. Hoeveel ruimte BUSBIB inneemt op dit toestel (in Instellingen).
async function renderStorageUsage() {
  const el = document.getElementById("storageUsageHint");
  if (!el || !navigator.storage?.estimate) return;
  try {
    const { usage } = await navigator.storage.estimate();
    if (!Number.isFinite(usage)) return;
    const mb = usage / (1024 * 1024);
    const value = mb < 0.1 ? "< 0,1 MB" : `${mb.toLocaleString(document.documentElement.lang || "nl", { maximumFractionDigits: 1 })} MB`;
    el.textContent = getLabel("storageUsage", "Gebruikt nu {size} op dit toestel.").replace("{size}", value);
    el.hidden = false;
  } catch (_) {}
}
if (typeof window !== "undefined") {
  window.addEventListener("load", () => window.setTimeout(renderStorageUsage, 1500), { once: true });
  window.addEventListener("popstate", () => window.setTimeout(renderStorageUsage, 300));
  document.addEventListener("click", (event) => {
    if (event.target instanceof Element && event.target.closest('[data-footer-nav="settings"], a[href="/settings"]')) window.setTimeout(renderStorageUsage, 400);
  }, { capture: true });
}


// ===== Willekeurig voertuig ("Verras me") =====
async function openRandomVehicle() {
  if (!voertuigen.length) await laadVoertuigen();
  const pool = voertuigen.filter((vehicle) => cleanText(vehicle?.Voertuignummer));
  if (!pool.length) return;
  let pick = pool[Math.floor(Math.random() * pool.length)];
  if (pool.length > 1 && normalize(pick.Voertuignummer) === normalize(currentVehicleId || "")) {
    pick = pool[(pool.indexOf(pick) + 1) % pool.length];
  }
  const id = pick.Voertuignummer;
  setVehicleInputResolvedId(voertuigInput, id);
  voertuigInput.value = getVehicleDisplayId(pick) || id;
  const button = document.getElementById("randomVehicleBtn");
  if (button && !settings.reduceMotion) {
    button.classList.remove("is-rolling");
    void button.offsetWidth;
    button.classList.add("is-rolling");
  }
  await zoekAlles({ historyMode: "push", closeKeyboard: true });
}
document.getElementById("randomVehicleBtn")?.addEventListener("click", () => { void openRandomVehicle(); });


// ===== Vertalingen die buiten de vaste lijst vallen =====
function getNavShortLabels() { return [
  ["navHomeText", "navHomeShort", "Home"],
  ["navMapText", "navMapShort", "Kaart"],
  ["navLineText", "navLineShort", "Lijnen"],
  ["navHalteText", "navHalteShort", "Haltes"],
  ["navMoreText", "navMoreShort", "Menu"]
]; }
function applyExtraTranslations() {
  const closeLabel = getLabel("close", "Sluiten");
  document.querySelectorAll('button[aria-label="Sluiten"], button[data-i18n-close]').forEach((button) => {
    button.setAttribute("data-i18n-close", "");
    button.setAttribute("aria-label", closeLabel);
  });
  const randomBtnEl = document.getElementById("randomVehicleBtn");
  if (randomBtnEl) {
    const label = getLabel("randomVehicle", "Verras me: willekeurig voertuig");
    randomBtnEl.title = label;
    randomBtnEl.setAttribute("aria-label", label);
  }
  getNavShortLabels().forEach(([id, key, fallback]) => {
    const element = document.getElementById(id);
    if (element) element.dataset.short = getLabel(key, fallback);
  });
  [
    ["bbAboutTitle", "aboutTitle", "De databank van elke bus en tram"],
    ["bbAboutLead", "aboutLead", "BUSBIB verzamelt de gegevens, foto's en geschiedenis van de voertuigen van De Lijn, en toont live waar ze nu rijden. Gemaakt door spotters, voor iedereen die van openbaar vervoer houdt."],
    ["bbAboutBusesLabel", "aboutBuses", "bussen"],
    ["bbAboutTramsLabel", "aboutTrams", "trams"],
    ["bbAboutModelsLabel", "aboutModels", "modellen"],
    ["bbGoLabel", "goLabel", "Snel naar"],
    ["bbGoRandom", "aboutRandom", "Verras me"],
    ["bbGoRandomSub", "goRandomSub", "Open een willekeurig voertuig"],
    ["bbGoNearby", "nearbyTitle", "In de buurt"],
    ["bbGoNearbySub", "goNearbySub", "Voertuigen rond jouw locatie"],
    ["bbGoUpload", "photoUploadOpen", "Foto insturen"],
    ["bbGoUploadSub", "goUploadSub", "Deel je eigen spotfoto"],
    ["bbGoLine", "lineSearch", "Lijn zoeken"],
    ["bbGoLineSub", "goLineSub", "Alle ritten en voertuigen op een lijn"],
    ["bbGoStop", "haltSearch", "Halte zoeken"],
    ["bbGoStopSub", "goStopSub", "Vertrekken en wat er nu rijdt"]
  ].forEach(([id, key, fallback]) => {
    const element = document.getElementById(id);
    if (element) element.textContent = getLabel(key, fallback);
  });
  try { if (typeof renderPhotoWidgetSettingsSummary === "function") renderPhotoWidgetSettingsSummary(); } catch {}
  const pwModalSummary = document.getElementById("photoWidgetModalSummary");
  if (pwModalSummary) pwModalSummary.textContent = getLabel("widgetPickHint", "Kies tot drie voertuigen met foto voor je startpagina.");
  if (typeof renderAboutBusbib === "function") renderAboutBusbib();
  if (typeof applyQuickLabels === "function") applyQuickLabels();
  if (typeof applyMenuTileLabels === "function") applyMenuTileLabels();
}

// ===== "Wat is BUSBIB?" op de startpagina: cijfers en weetjes uit de databank =====
var aboutFactIndex = Math.floor(Math.random() * 6);
function getAboutYear(value) {
  const match = /(19|20)\d{2}/.exec(cleanText(value) || "");
  return match ? Number(match[0]) : 0;
}
function getAboutFacts() {
  const list = voertuigen.filter((vehicle) => cleanText(vehicle?.Voertuignummer) && vehicle.Voertuignummer !== "/");
  if (!list.length) return [];
  const kindLabel = (vehicle) => vehicle.Voertuigsoort === "tram" ? getLabel("mapTram", "Tram") : getLabel("aboutBus", "Bus");
  const valid = (value) => { const text = cleanText(value); return text && text !== "/" ? text : ""; };
  const facts = [];
  const models = new Map();
  list.forEach((vehicle) => { const model = valid(vehicle.Type); if (model) models.set(model, (models.get(model) || 0) + 1); });
  const topModel = [...models.entries()].sort((a, b) => b[1] - a[1])[0];
  if (topModel && topModel[1] > 1) facts.push({ text: getLabel("aboutFactTopModel", "Het meest voorkomende model is de {model}, met {count} voertuigen.").replace("{model}", topModel[0]).replace("{count}", String(topModel[1])) });
  const inService = list.filter((vehicle) => !valid(vehicle["Uit dienst"]));
  const dated = inService.map((vehicle) => [vehicle, getAboutYear(vehicle["In dienst"]) || getAboutYear(vehicle.Bouwjaar)]).filter(([, year]) => year);
  if (dated.length) {
    dated.sort((a, b) => a[1] - b[1]);
    const [oldest, oldYear] = dated[0];
    facts.push({ vehicle: oldest, text: getLabel("aboutFactOldest", "{kind} {id} rijdt al sinds {year} rond: het oudste voertuig dat nog in dienst is.").replace("{kind}", kindLabel(oldest)).replace("{id}", getVehicleDisplayId(oldest) || oldest.Voertuignummer).replace("{year}", String(oldYear)) });
    const [newest, newYear] = dated[dated.length - 1];
    if (newest !== oldest) facts.push({ vehicle: newest, text: getLabel("aboutFactNewest", "Het nieuwste voertuig is {kind} {id}, een {model} uit {year}.").replace("{kind}", kindLabel(newest)).replace("{id}", getVehicleDisplayId(newest) || newest.Voertuignummer).replace("{model}", valid(newest.Type) || "?").replace("{year}", String(newYear)) });
  }
  const nicknamed = list.filter((vehicle) => valid(vehicle.Bijnaam));
  if (nicknamed.length) {
    const pick = nicknamed[Math.floor(Math.random() * nicknamed.length)];
    facts.push({ vehicle: pick, text: getLabel("aboutFactNickname", "{kind} {id} heeft een bijnaam: “{nickname}”.").replace("{kind}", kindLabel(pick)).replace("{id}", getVehicleDisplayId(pick) || pick.Voertuignummer).replace("{nickname}", valid(pick.Bijnaam)) });
  }
  const retired = list.length - inService.length;
  if (retired > 0) facts.push({ text: getLabel("aboutFactRetired", "BUSBIB onthoudt ook {count} voertuigen die al uit dienst zijn. Geen enkel voertuig wordt vergeten.").replace("{count}", String(retired)) });
  if (models.size) facts.push({ text: getLabel("aboutFactModels", "In de databank zitten {count} verschillende modellen. Kun je ze allemaal spotten?").replace("{count}", String(models.size)) });
  facts.push({ text: getLabel("aboutFactLive", "Op de live kaart zie je elke paar seconden waar de voertuigen van De Lijn nu rijden.") });
  return facts;
}
function renderAboutBusbib() {
  const section = document.getElementById("bbAbout");
  if (!section) return;
  const buses = voertuigen.filter((vehicle) => vehicle?.Voertuigsoort !== "tram" && cleanText(vehicle?.Voertuignummer)).length;
  const trams = voertuigen.filter((vehicle) => vehicle?.Voertuigsoort === "tram" && cleanText(vehicle?.Voertuignummer)).length;
  const models = new Set(voertuigen.map((vehicle) => cleanText(vehicle?.Type)).filter((model) => model && model !== "/")).size;
  const locale = (typeof getLocale === "function" ? getLocale() : undefined) || undefined;
  const fmt = (value) => voertuigen.length ? Number(value).toLocaleString(locale) : "–";
  const setText = (id, value) => { const el = document.getElementById(id); if (el) el.textContent = value; };
  setText("bbAboutBuses", fmt(buses));
  setText("bbAboutTrams", fmt(trams));
  setText("bbAboutModels", fmt(models));
  renderNewestVehicle();
  const factEl = document.getElementById("bbAboutFact");
  if (!factEl) return;
  const facts = getAboutFacts();
  if (!facts.length) { factEl.textContent = getLabel("aboutFactLive", "Op de live kaart zie je elke paar seconden waar de voertuigen van De Lijn nu rijden."); return; }
  const fact = facts[aboutFactIndex % facts.length];
  factEl.textContent = fact.text;
  if (fact.vehicle) {
    const id = fact.vehicle.Voertuignummer;
    const link = document.createElement("button");
    link.type = "button";
    link.className = "bb-about__fact-link";
    link.textContent = getLabel("aboutFactOpen", "Bekijk dit voertuig") + " →";
    link.addEventListener("click", () => {
      setVehicleInputResolvedId(voertuigInput, id);
      voertuigInput.value = getVehicleDisplayId(fact.vehicle) || id;
      void zoekAlles({ historyMode: "push", closeKeyboard: true });
    });
    factEl.append(" ", link);
  }
  factEl.classList.remove("is-new");
  void factEl.offsetWidth;
  factEl.classList.add("is-new");
}
// Nieuwste voertuig in de databank (op basis van de datum "In dienst")
var bbNewestId = "";
function renderNewestVehicle() {
  const btn = document.getElementById("bbNewest");
  if (!btn) return;
  const valid = (value) => { const text = cleanText(value); return text && text !== "/" ? text : ""; };
  const dateValue = (vehicle) => {
    const text = valid(vehicle?.["In dienst"]);
    const iso = /(\d{4})-(\d{2})-(\d{2})/.exec(text);
    if (iso) return Number(iso[1] + iso[2] + iso[3]);
    const be = /(\d{1,2})[./-](\d{1,2})[./-](\d{4})/.exec(text);
    if (be) return Number(be[3] + be[2].padStart(2, "0") + be[1].padStart(2, "0"));
    const year = getAboutYear(text);
    return year ? year * 10000 : 0;
  };
  let best = null; let bestDate = 0;
  voertuigen.forEach((vehicle) => {
    if (!valid(vehicle?.Voertuignummer) || valid(vehicle["Uit dienst"])) return;
    const date = dateValue(vehicle);
    if (date > bestDate) { best = vehicle; bestDate = date; }
  });
  if (!best) { btn.hidden = true; return; }
  bbNewestId = best.Voertuignummer;
  const kind = best.Voertuigsoort === "tram" ? getLabel("mapTram", "Tram") : getLabel("aboutBus", "Bus");
  document.getElementById("bbNewestLabel").textContent = getLabel("newestLabel", "Nieuwste in de databank");
  document.getElementById("bbNewestId").textContent = `${kind} ${getVehicleDisplayId(best) || best.Voertuignummer}`;
  document.getElementById("bbNewestModel").textContent = valid(best.Type);
  btn.hidden = false;
}
document.getElementById("bbNewest")?.addEventListener("click", () => {
  if (!bbNewestId) return;
  setVehicleInputResolvedId(voertuigInput, bbNewestId);
  voertuigInput.value = getVehicleDisplayId(bbNewestId) || bbNewestId;
  void zoekAlles({ historyMode: "push", closeKeyboard: true });
});
document.getElementById("bbAboutNextFact")?.addEventListener("click", () => { aboutFactIndex += 1; renderAboutBusbib(); });
document.getElementById("bbAboutRandom")?.addEventListener("click", () => { void openRandomVehicle(); });
Promise.resolve(typeof laadVoertuigen === "function" ? laadVoertuigen() : null).then(() => { renderAboutBusbib(); applyExtraTranslations(); }).catch(() => {});

// ===== Vindbaarheid: server-tekstblok weghalen en canonieke link bijwerken =====
document.getElementById("bbSeoVehicle")?.remove();
function updateCanonicalLink() {
  let link = document.querySelector('link[rel="canonical"]');
  if (!link) { link = document.createElement("link"); link.rel = "canonical"; document.head.append(link); }
  const path = window.location.pathname.replace(/\/+$/, "") || "/";
  link.href = `https://busbib.be${path === "/" ? "/" : path}`;
}
["pushState", "replaceState"].forEach((method) => {
  const original = history[method];
  history[method] = function (...args) { const result = original.apply(this, args); try { updateCanonicalLink(); } catch {} return result; };
});
window.addEventListener("popstate", updateCanonicalLink);
updateCanonicalLink();


// ===== Klok in de live-kaart bovenaan =====
function tickLiveClock() {
  const clock = document.getElementById("liveClock");
  if (!clock) return;
  const now = new Date();
  const locale = localeForLanguage(settings.language);
  const pad = (value) => String(value).padStart(2, "0");
  const hourEl = clock.querySelector('[data-clock="h"]');
  const minuteEl = clock.querySelector('[data-clock="m"]');
  const hour = pad(now.getHours());
  const minute = pad(now.getMinutes());
  if (hourEl && hourEl.textContent !== hour) hourEl.textContent = hour;
  if (minuteEl && minuteEl.textContent !== minute) {
    minuteEl.textContent = minute;
    minuteEl.classList.remove("is-flip");
    void minuteEl.offsetWidth;
    minuteEl.classList.add("is-flip");
  }
  clock.setAttribute("datetime", now.toISOString());
  const dateEl = document.getElementById("liveClockDate");
  if (dateEl) {
    let text = "";
    try { text = new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "long" }).format(now); } catch (_) { text = now.toDateString(); }
    if (dateEl.textContent !== text) dateEl.textContent = text;
  }
}
tickLiveClock();
setInterval(() => { if (!document.hidden) tickLiveClock(); }, 1000);
document.addEventListener("visibilitychange", () => { if (!document.hidden) tickLiveClock(); });

// ===== Foto gedeeld vanuit het deelmenu van Windows/Android → insturen-formulier =====
function putPhotoInUploadForm(file) {
  const input = document.getElementById("photoUploadFile");
  if (!input || !file || typeof DataTransfer === "undefined") return;
  const transfer = new DataTransfer();
  transfer.items.add(file);
  input.files = transfer.files;
  input.dispatchEvent(new Event("change", { bubbles: true }));
}

// Windows/ChromeOS: "Openen met BUSBIB" op een foto in Verkenner → meteen in het formulier "Foto insturen".
if ("launchQueue" in window && typeof window.launchQueue?.setConsumer === "function") {
  window.launchQueue.setConsumer(async (launchParams) => {
    const handle = launchParams?.files?.[0];
    if (!handle || typeof handle.getFile !== "function") return;
    try {
      const file = await handle.getFile();
      if (!file || !/^image\//.test(file.type || "") && !/\.(jpe?g|png|webp|heic|heif)$/i.test(file.name || "")) return;
      window.setTimeout(() => {
        if (typeof openPhotoUploadForm === "function") openPhotoUploadForm({});
        putPhotoInUploadForm(file);
      }, SPLASH_MIN_VISIBLE_MS + 150);
    } catch (error) {
      console.warn("Geopend bestand kon niet geladen worden", error);
    }
  });
}

async function openSharedPhotoForUpload() {
  if (typeof openPhotoUploadForm !== "function") return;
  openPhotoUploadForm({});
  try {
    if (!("caches" in window)) return;
    const store = await caches.open("bbshare-v1");
    const response = await store.match("/__bb/shared-photo");
    if (!response) return;
    const blob = await response.blob();
    const name = decodeURIComponent(response.headers.get("X-File-Name") || "foto.jpg");
    await store.delete("/__bb/shared-photo");
    const input = document.getElementById("photoUploadFile");
    if (!input || typeof DataTransfer === "undefined") return;
    const transfer = new DataTransfer();
    transfer.items.add(new File([blob], name, { type: blob.type || "image/jpeg", lastModified: Date.now() }));
    input.files = transfer.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
  } catch (error) {
    console.warn("Gedeelde foto kon niet geladen worden", error);
  }
}

// Titelbalk (Window Controls Overlay): toont de huidige pagina naast BUSBIB.
(function syncTitlebarPage() {
  const el = document.getElementById("bbTitlebarPage");
  if (!el) return;
  const update = () => {
    const title = String(document.title || "").split(/\s[–|-]\s/)[0].trim();
    el.textContent = title && title !== "BUSBIB" ? title : "";
  };
  update();
  const titleEl = document.querySelector("title");
  if (titleEl && "MutationObserver" in window) new MutationObserver(update).observe(titleEl, { childList: true, characterData: true, subtree: true });
})();

// =====================================================================
// Zoeken op eigenaar en model + zoekpagina (/search?q=...) + PDF's
// =====================================================================
var bbSearchState = { query: "", group: null, filter: "all", showRetired: true };

function normalizeSearchText(value) {
  return String(value ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim();
}
function cleanCatalogValue(value) {
  const text = cleanText(value);
  return !text || text === "/" || /^\*\*.*\*\*$/.test(text) ? "" : text;
}
var bbCatalogCache = null;
function getVehicleCatalog() {
  if (bbCatalogCache && bbCatalogCache.size === voertuigen.length) return bbCatalogCache;
  const owners = new Map();
  const models = new Map();
  for (const vehicle of voertuigen) {
    if (!cleanText(vehicle?.Voertuignummer)) continue;
    const owner = cleanCatalogValue(getVehicleField(vehicle, "Eigenaar"));
    const model = cleanCatalogValue(vehicle.Type);
    if (owner) {
      const key = normalizeSearchText(owner);
      if (!owners.has(key)) owners.set(key, { type: "owner", name: owner, key, vehicles: [] });
      owners.get(key).vehicles.push(vehicle);
    }
    if (model) {
      const key = normalizeSearchText(model);
      if (!models.has(key)) models.set(key, { type: "model", name: model, key, vehicles: [] });
      models.get(key).vehicles.push(vehicle);
    }
  }
  bbCatalogCache = { size: voertuigen.length, owners: [...owners.values()], models: [...models.values()] };
  return bbCatalogCache;
}
function rankGroups(groups, q) {
  return groups
    .map((group) => {
      const index = group.key.indexOf(q);
      if (index < 0) return null;
      const wordStart = index === 0 || /[\s(\-/]/.test(group.key[index - 1]);
      return { group, score: (index === 0 ? 0 : wordStart ? 1 : 2) * 100000 - group.vehicles.length };
    })
    .filter(Boolean)
    .sort((a, b) => a.score - b.score)
    .map((entry) => entry.group);
}
function searchCatalog(query) {
  const q = normalizeSearchText(query);
  if (q.length < 2) return { owners: [], models: [], vehicles: [] };
  const catalog = getVehicleCatalog();
  const owners = rankGroups(catalog.owners, q);
  const models = rankGroups(catalog.models, q);
  const plateQ = q.replace(/[^a-z0-9]/g, "");
  const vehicles = [];
  for (const vehicle of voertuigen) {
    const id = normalizeSearchText(vehicle?.Voertuignummer);
    if (!id) continue;
    const plate = normalizeSearchText(getVehicleField(vehicle, vehiclePlateFieldKey)).replace(/[^a-z0-9]/g, "");
    const nickname = normalizeSearchText(getVehicleField(vehicle, "Bijnaam"));
    if (id.startsWith(q) || (plateQ.length >= 3 && plate.includes(plateQ)) || (nickname && nickname.includes(q))) {
      vehicles.push(vehicle);
      if (vehicles.length >= 60) break;
    }
  }
  return { owners, models, vehicles };
}
function sortVehiclesForList(list) {
  return [...list].sort((a, b) => {
    const ra = isOutOfService(a) ? 1 : 0; const rb = isOutOfService(b) ? 1 : 0;
    if (ra !== rb) return ra - rb;
    return String(a.Voertuignummer).localeCompare(String(b.Voertuignummer), undefined, { numeric: true });
  });
}
function formatServiceDate(value, forPdf = false) {
  const text = cleanText(value);
  if (!text || text === "/") return "";
  const language = forPdf && ["ru", "pl"].includes(settings.language) ? "nl" : settings.language;
  try { return formatDateForUi(text, { day: "numeric", month: "short", year: "numeric" }, language); } catch (_) { return text; }
}

// ---------- suggesties: eigenaars en modellen bovenaan ----------
function buildCatalogSuggestionItems(query) {
  const { owners, models } = searchCatalog(query);
  return [...owners.slice(0, 2), ...models.slice(0, 2)];
}

// ---------- zoekpagina ----------
function ensureSearchPage() {
  let page = document.getElementById("bbSearchPage");
  if (page) return page;
  page = document.createElement("section");
  page.id = "bbSearchPage";
  page.className = "bb-search-page";
  page.hidden = true;
  page.setAttribute("aria-live", "polite");
  const anchor = document.getElementById("primaryNavigation") || document.querySelector(".container > .header-bar");
  if (anchor?.parentNode) anchor.parentNode.insertBefore(page, anchor.nextSibling);
  else document.body.append(page);
  page.addEventListener("click", onSearchPageClick);
  page.addEventListener("change", (event) => {
    if (event.target?.id === "bbSearchRetired") { bbSearchState.showRetired = event.target.checked; renderSearchPage(); }
  });
  return page;
}
async function openSearchPage(query, { group = null, history = "push" } = {}) {
  if (!voertuigen.length) await laadVoertuigen();
  bbSearchState.query = String(query || "").trim();
  bbSearchState.group = group;
  bbSearchState.filter = "all";
  const url = new URL(window.location.origin + "/search");
  if (group) url.searchParams.set(group.type === "owner" ? "owner" : "model", group.name);
  else url.searchParams.set("q", bbSearchState.query);
  if (history === "push") window.history.pushState({ bbSearch: true }, "", url.pathname + url.search);
  else if (history === "replace") window.history.replaceState({ bbSearch: true }, "", url.pathname + url.search);
  hideSuggestionList(suggestieLijst);
  if (voertuigInput && !voertuigInput.value.trim()) voertuigInput.value = bbSearchState.query;
  document.body.classList.add("is-search-page");
  ensureSearchPage().hidden = false;
  renderSearchPage();
  setPageLoading(false);
  window.scrollTo({ top: 0, behavior: "auto" });
}
function closeSearchPage() {
  const page = document.getElementById("bbSearchPage");
  if (page) page.hidden = true;
  document.body.classList.remove("is-search-page");
}
function syncSearchPageFromLocation() {
  if (window.location.pathname.replace(/\/+$/, "") !== "/search") { closeSearchPage(); return false; }
  const params = new URLSearchParams(window.location.search);
  const owner = params.get("owner"); const model = params.get("model");
  const run = async () => {
    if (!voertuigen.length) await laadVoertuigen();
    const catalog = getVehicleCatalog();
    let group = null;
    if (owner) group = catalog.owners.find((g) => g.key === normalizeSearchText(owner)) || null;
    if (model) group = catalog.models.find((g) => g.key === normalizeSearchText(model)) || null;
    await openSearchPage(params.get("q") || owner || model || "", { group, history: "none" });
  };
  void run();
  return true;
}

function vehicleRowMarkup(vehicle) {
  const id = cleanText(vehicle.Voertuignummer);
  const display = getVehicleDisplayId(vehicle) || id;
  const retired = isOutOfService(vehicle);
  const plate = cleanCatalogValue(getVehicleField(vehicle, vehiclePlateFieldKey));
  const owner = cleanCatalogValue(getVehicleField(vehicle, "Eigenaar"));
  const since = formatServiceDate(getVehicleField(vehicle, "In dienst"));
  const until = retired ? formatServiceDate(getVehicleField(vehicle, "Uit dienst")) : "";
  const kind = vehicle.Voertuigsoort === "tram" ? getLabel("mapTram", "Tram") : getLabel("aboutBus", "Bus");
  return `<li><button class="bb-sr-row${retired ? " is-retired" : ""}" type="button" data-open-vehicle="${escapeHtml(id)}">
    <span class="bb-sr-row__id"><small>${escapeHtml(kind)}</small>${escapeHtml(display)}</span>
    <span class="bb-sr-row__main"><strong>${escapeHtml(cleanCatalogValue(vehicle.Type) || "–")}</strong><span>${escapeHtml([plate, bbSearchState.group?.type === "owner" ? "" : owner].filter(Boolean).join(" · "))}</span></span>
    <span class="bb-sr-row__dates">${since ? `<span>${escapeHtml(getLabel("searchSince", "In dienst"))} ${escapeHtml(since)}</span>` : ""}${retired ? `<span class="bb-sr-badge">${escapeHtml(getLabel("searchRetired", "Uit dienst"))}${until ? ` · ${escapeHtml(until)}` : ""}</span>` : ""}</span>
    <svg class="bb-sr-row__go" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>
  </button></li>`;
}
function groupCardMarkup(group) {
  const active = group.vehicles.filter((v) => !isOutOfService(v)).length;
  const icon = group.type === "owner"
    ? '<path d="M4 20.5v-11l8-5 8 5v11Z" class="fi"/><path d="M9.5 20.5v-6h5v6"/>'
    : '<rect x="3.5" y="5.5" width="17" height="12" rx="3" class="fi"/><path d="M3.5 11.5h17M7.5 17.5v2M16.5 17.5v2"/>';
  return `<li><button class="bb-sr-group" type="button" data-open-group="${group.type}:${escapeHtml(group.key)}">
    <span class="bb-sr-group__icon" aria-hidden="true"><svg viewBox="0 0 24 24">${icon}</svg></span>
    <span class="bb-sr-group__copy"><small>${escapeHtml(group.type === "owner" ? getLabel("searchOwner", "Eigenaar") : getLabel("searchModel", "Model"))}</small><strong>${escapeHtml(group.name)}</strong></span>
    <span class="bb-sr-group__count"><b>${group.vehicles.length}</b><span>${escapeHtml(getLabel("searchActiveCount", "{n} in dienst").replace("{n}", String(active)))}</span></span>
  </button></li>`;
}
function renderSearchPage() {
  const page = ensureSearchPage();
  const { query, group } = bbSearchState;
  if (group) {
    const all = sortVehiclesForList(group.vehicles);
    const active = all.filter((v) => !isOutOfService(v));
    const shown = bbSearchState.showRetired ? all : active;
    page.innerHTML = `
      <button class="bb-sr-back" type="button" data-search-back>${'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 6-6 6 6 6"/></svg>'}${escapeHtml(getLabel("searchBack", "Alle zoekresultaten"))}</button>
      <header class="bb-sr-head">
        <div>
          <span class="bb-sr-kicker">${escapeHtml(group.type === "owner" ? getLabel("searchOwner", "Eigenaar") : getLabel("searchModel", "Model"))}</span>
          <h1>${escapeHtml(group.name)}</h1>
          <p class="bb-sr-stats"><span><b>${all.length}</b> ${escapeHtml(getLabel("searchVehicles", "voertuigen"))}</span><span><b>${active.length}</b> ${escapeHtml(getLabel("searchInService", "in dienst"))}</span><span><b>${all.length - active.length}</b> ${escapeHtml(getLabel("searchOutOfService", "uit dienst"))}</span></p>
        </div>
        <div class="bb-sr-actions">
          <label class="bb-sr-toggle"><input id="bbSearchRetired" type="checkbox" ${bbSearchState.showRetired ? "checked" : ""}><span>${escapeHtml(getLabel("searchShowRetired", "Uit dienst tonen"))}</span></label>
          <button class="btn bb-sr-pdf" type="button" data-group-pdf><svg viewBox="0 0 24 24" aria-hidden="true"><path class="fi" d="M6 3.5h8l4 4v13H6Z"/><path d="M14 3.5v4h4M12 10.5v6m-2.5-2.5L12 16.5l2.5-2.5"/></svg>${escapeHtml(getLabel("searchDownloadPdf", "PDF-lijst downloaden"))}</button>
        </div>
      </header>
      <ul class="bb-sr-list">${shown.map(vehicleRowMarkup).join("")}</ul>`;
    document.title = `${group.name} – BUSBIB`;
    return;
  }
  const results = searchCatalog(query);
  const total = results.owners.length + results.models.length + results.vehicles.length;
  const f = bbSearchState.filter;
  const chip = (key, label, count) => count || key === "all" ? `<button class="bb-sr-chip" type="button" data-search-filter="${key}" aria-pressed="${f === key}">${escapeHtml(label)}<b>${count}</b></button>` : "";
  const section = (key, title, items, render) => (f === "all" || f === key) && items.length
    ? `<section class="bb-sr-section"><h2>${escapeHtml(title)}</h2><ul class="${key === "vehicles" ? "bb-sr-list" : "bb-sr-groups"}">${items.slice(0, f === "all" ? 12 : 200).map(render).join("")}</ul></section>` : "";
  page.innerHTML = `
    <header class="bb-sr-head bb-sr-head--plain">
      <div>
        <span class="bb-sr-kicker">${escapeHtml(getLabel("searchResultsFor", "Zoekresultaten"))}</span>
        <h1>“${escapeHtml(query)}”</h1>
        <p class="bb-sr-stats"><span><b>${total}</b> ${escapeHtml(total === 1 ? getLabel("searchHit", "resultaat") : getLabel("searchHits", "resultaten"))}</span></p>
      </div>
    </header>
    ${[results.owners, results.models, results.vehicles].filter((list) => list.length).length > 1 ? `<div class="bb-sr-chips" role="toolbar">${chip("all", getLabel("searchAll", "Alles"), total)}${chip("owners", getLabel("searchOwners", "Eigenaars"), results.owners.length)}${chip("models", getLabel("searchModels", "Modellen"), results.models.length)}${chip("vehicles", getLabel("searchVehiclesTitle", "Voertuigen"), results.vehicles.length)}</div>` : ""}
    ${section("owners", getLabel("searchOwners", "Eigenaars"), results.owners, groupCardMarkup)}
    ${section("models", getLabel("searchModels", "Modellen"), results.models, groupCardMarkup)}
    ${section("vehicles", getLabel("searchVehiclesTitle", "Voertuigen"), results.vehicles, vehicleRowMarkup)}
    ${total ? "" : `<div class="bb-sr-empty"><strong>${escapeHtml(getLabel("searchNothing", "Niets gevonden"))}</strong><span>${escapeHtml(getLabel("searchNothingHelp", "Probeer een voertuignummer, nummerplaat, eigenaar of model."))}</span></div>`}`;
  document.title = `${query} – BUSBIB`;
}
function onSearchPageClick(event) {
  const target = event.target instanceof Element ? event.target : null;
  if (!target) return;
  const vehicleBtn = target.closest("[data-open-vehicle]");
  if (vehicleBtn) {
    const id = vehicleBtn.getAttribute("data-open-vehicle");
    closeSearchPage();
    setVehicleInputResolvedId(voertuigInput, id);
    voertuigInput.value = getVehicleDisplayId(id) || id;
    void zoekAlles({ historyMode: "push", closeKeyboard: true });
    return;
  }
  const groupBtn = target.closest("[data-open-group]");
  if (groupBtn) {
    const [type, key] = groupBtn.getAttribute("data-open-group").split(/:(.*)/s);
    const catalog = getVehicleCatalog();
    const group = (type === "owner" ? catalog.owners : catalog.models).find((g) => g.key === key);
    if (group) void openSearchPage(bbSearchState.query, { group });
    return;
  }
  if (target.closest("[data-search-back]")) {
    if (window.history.state?.bbSearch && bbSearchState.query) window.history.back();
    else void openSearchPage(bbSearchState.query || bbSearchState.group?.name || "", { history: "replace" });
    return;
  }
  const filterBtn = target.closest("[data-search-filter]");
  if (filterBtn) { bbSearchState.filter = filterBtn.getAttribute("data-search-filter"); renderSearchPage(); return; }
  if (target.closest("[data-group-pdf]")) void downloadGroupPdf(bbSearchState.group);
}
window.addEventListener("popstate", () => { syncSearchPageFromLocation(); });
if (window.location.pathname.replace(/\/+$/, "") === "/search") syncSearchPageFromLocation();

// ---------- PDF ----------
function loadPdfModule() {
  if (window.BusbibPdf) return Promise.resolve(window.BusbibPdf);
  if (loadPdfModule.promise) return loadPdfModule.promise;
  const version = (document.querySelector('script[src*="js/app.js"]')?.getAttribute("src") || "").split("?v=")[1] || "";
  loadPdfModule.promise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = `js/pdf.js${version ? `?v=${version}` : ""}`;
    script.onload = () => resolve(window.BusbibPdf);
    script.onerror = () => { loadPdfModule.promise = null; reject(new Error("pdf.js")); };
    document.head.append(script);
  });
  return loadPdfModule.promise;
}
// De PDF gebruikt het standaardlettertype Helvetica (West-Europese tekens). Voor Russisch en Pools
// valt de PDF daarom terug op Nederlandse labels; de gegevens zelf blijven ongewijzigd.
function pdfL(key, fallback) {
  return ["ru", "pl"].includes(settings.language) ? fallback : getLabel(key, fallback);
}
function getPdfLabels() {
  return {
    page: pdfL("pdfPage", "pagina"),
    exported: pdfL("pdfExported", "Geëxporteerd op"),
    details: pdfL("pdfDetails", "Gegevens")
  };
}
function safeFileName(value) {
  return String(value || "busbib").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9._ -]+/g, "").trim().replace(/\s+/g, "-") || "busbib";
}
async function fetchVehiclePhotoJpeg(vehicleId) {
  try {
    if (normalize(currentPhotoVehicleId || "") !== normalize(vehicleId)) return null;
    const entry = currentVehiclePhotoEntries[currentVehiclePhotoIndex];
    if (!entry) return null;
    const response = await fetchWithTimeout(buildVehiclePhotoRequestUrl(entry.displaySrc || entry.src), { cache: "force-cache" });
    if (!response.ok) return null;
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes[0] === 0xFF && bytes[1] === 0xD8) return bytes;
    // geen JPEG (bv. WebP): omzetten via canvas
    const blob = new Blob([bytes]);
    const bitmap = await createImageBitmap(blob);
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.round(bitmap.width * scale); canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const jpeg = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.86));
    return jpeg ? new Uint8Array(await jpeg.arrayBuffer()) : null;
  } catch (_) {
    return null;
  }
}
async function downloadVehiclePdf(vehicleId) {
  const bus = findBusById(vehicleId);
  if (!bus) return;
  try {
    setPageLoading(true);
    const pdf = await loadPdfModule();
    const display = getVehicleDisplayId(bus) || bus.Voertuignummer;
    const kind = bus.Voertuigsoort === "tram" ? pdfL("mapTram", "Tram") : pdfL("aboutBus", "Bus");
    const rows = collectVehicleDisplayRows(bus).map((row) => [row.label, row.value]);
    const owner = cleanCatalogValue(getVehicleField(bus, "Eigenaar"));
    const blob = pdf.vehiclePdf({
      kicker: `BUSBIB · ${pdfL("pdfVehicleKicker", "VOERTUIGFICHE")}`,
      title: `${kind} ${display}`,
      subtitle: [cleanCatalogValue(bus.Type), owner].filter(Boolean).join(" · "),
      rows,
      photo: await fetchVehiclePhotoJpeg(bus.Voertuignummer),
      url: getVehiclePublicUrl(bus.Voertuignummer).replace(/^https:\/\//, ""),
      labels: getPdfLabels(),
      locale: localeForLanguage(["ru", "pl"].includes(settings.language) ? "nl" : settings.language)
    });
    pdf.download(blob, `BUSBIB-${safeFileName(`${kind}-${display}`)}.pdf`);
  } catch (error) {
    console.error("PDF maken mislukt", error);
    void showAppAlert(getLabel("pdfFailed", "De PDF kon niet gemaakt worden."));
  } finally {
    setPageLoading(false);
  }
}
async function downloadGroupPdf(group) {
  if (!group) return;
  try {
    setPageLoading(true);
    const pdf = await loadPdfModule();
    const all = sortVehiclesForList(group.vehicles);
    const list = bbSearchState.showRetired ? all : all.filter((v) => !isOutOfService(v));
    const active = all.filter((v) => !isOutOfService(v)).length;
    const isOwner = group.type === "owner";
    const columns = [
      { label: pdfL("pdfColVehicle", "Voertuig"), weight: 1 },
      { label: isOwner ? pdfL("pdfColType", "Type") : pdfL("searchOwner", "Eigenaar"), weight: 2.6 },
      { label: pdfL("pdfColPlate", "Nummerplaat"), weight: 1.25 },
      { label: pdfL("searchSince", "In dienst"), weight: 1.2 },
      { label: pdfL("searchRetired", "Uit dienst"), weight: 1.2 }
    ];
    const rows = list.map((vehicle) => {
      const retired = isOutOfService(vehicle);
      return {
        muted: retired,
        cells: [
          getVehicleDisplayId(vehicle) || vehicle.Voertuignummer,
          (isOwner ? cleanCatalogValue(vehicle.Type) : cleanCatalogValue(getVehicleField(vehicle, "Eigenaar"))) || "–",
          cleanCatalogValue(getVehicleField(vehicle, vehiclePlateFieldKey)) || "–",
          formatServiceDate(getVehicleField(vehicle, "In dienst"), true) || "–",
          retired ? (formatServiceDate(getVehicleField(vehicle, "Uit dienst"), true) || pdfL("searchRetired", "Uit dienst")) : "—"
        ]
      };
    });
    const blob = pdf.listPdf({
      kicker: `BUSBIB · ${(isOwner ? pdfL("searchOwner", "Eigenaar") : pdfL("searchModel", "Model")).toUpperCase()}`,
      title: group.name,
      subtitle: `${all.length} ${pdfL("searchVehicles", "voertuigen")} · ${active} ${pdfL("searchInService", "in dienst")}`,
      columns, rows,
      url: "busbib.be",
      labels: getPdfLabels(),
      locale: localeForLanguage(["ru", "pl"].includes(settings.language) ? "nl" : settings.language)
    });
    pdf.download(blob, `BUSBIB-${safeFileName(group.name)}.pdf`);
  } catch (error) {
    console.error("PDF maken mislukt", error);
    void showAppAlert(getLabel("pdfFailed", "De PDF kon niet gemaakt worden."));
  } finally {
    setPageLoading(false);
  }
}


// ===== Startpagina: snelknoppen en live-teller (gsm) =====
document.addEventListener("click", (event) => {
  const item = event.target instanceof Element ? event.target.closest("[data-quick]") : null;
  if (!item) return;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.button === 1) return;
  event.preventDefault();
  const view = item.getAttribute("data-quick");
  if (view === "random") { void openRandomVehicle(); return; }
  if (view === "nearby") {
    if (typeof startHomeNearby !== "function") return;
    if (homeGtfsMapPanelEl?.hidden) { navigateToPage("kaart"); setTimeout(() => startHomeNearby(), 450); }
    else startHomeNearby();
    return;
  }
  if (view === "upload") { if (typeof openPhotoUploadForm === "function") openPhotoUploadForm({}); return; }
  navigateToPage(view);
});
function applyQuickLabels() {
  [["quickMapText", "navMap", "Live kaart"], ["quickLineText", "navLineShort", "Lijnen"], ["quickStopText", "navHalteShort", "Haltes"], ["quickRandomText", "aboutRandom", "Verras me"], ["heroPillLabel", "heroPillLive", "live"], ["quickNearbyText", "nearbyTitle", "In de buurt"], ["quickUploadText", "photoUploadOpen", "Foto insturen"], ["quickFavText", "quickFavorites", "Favorieten"]]
    .forEach(([id, key, fallback]) => { const el = document.getElementById(id); if (el) el.textContent = getLabel(key, fallback); });
}
applyQuickLabels();


// ===== Menu: extra tegels =====
var bbInstallPrompt = null;
window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  bbInstallPrompt = event;
  document.querySelectorAll('[data-menu-action="install"]').forEach((el) => { el.hidden = false; });
});
window.addEventListener("appinstalled", () => {
  bbInstallPrompt = null;
  document.querySelectorAll('[data-menu-action="install"]').forEach((el) => { el.hidden = true; });
});
// iPhone/iPad: geen installatieprompt, toon de tegel met de uitleg "Zet op beginscherm".
try { if (isIosInstallable()) document.querySelectorAll('[data-menu-action="install"]').forEach((el) => { el.hidden = false; }); } catch (_) {}
// Let op: het menupaneel stopt het doorgeven van klikken, dus deze luisteraar werkt in de capture-fase.
async function shareBusbibSite() {
  const data = { title: "BUSBIB", text: getLabel("shareAppText", "Elk voertuig. Elk verhaal. Zoek elke bus en tram op BUSBIB."), url: "https://busbib.be/" };
  if (navigator.share) {
    try { await navigator.share(data); return; }
    catch (error) { if (error?.name === "AbortError") return; /* anders: link kopiëren */ }
  }
  let copied = false;
  try { await navigator.clipboard.writeText(data.url); copied = true; } catch (_) {}
  if (!copied) {
    try {
      const area = document.createElement("textarea");
      area.value = data.url; area.setAttribute("readonly", ""); area.style.position = "fixed"; area.style.opacity = "0";
      document.body.appendChild(area); area.select(); copied = document.execCommand("copy"); area.remove();
    } catch (_) {}
  }
  showStatusBanner({ id: "share", tone: copied ? "ok" : "warn", text: copied ? getLabel("linkCopied", "Link gekopieerd") : "https://busbib.be/", timeout: 3000 });
}
document.addEventListener("click", async (event) => {
  const tile = event.target instanceof Element ? event.target.closest("[data-menu-action]") : null;
  if (!tile) return;
  const action = tile.getAttribute("data-menu-action");
  if (action === "random") { void openRandomVehicle(); return; }
  if (action === "nearby") { navigateToPage("home"); setTimeout(() => { if (typeof startHomeNearby === "function") startHomeNearby(); }, 150); return; }
  if (action === "python") { if (typeof startPythonDownload === "function") startPythonDownload(); return; }
  if (action === "install") {
    // Eén gedeelde installatieprompt voor de menutegel en de installatieknop.
    const promptEvent = (typeof deferredPrompt !== "undefined" && deferredPrompt) || bbInstallPrompt;
    if (promptEvent) {
      promptEvent.prompt();
      try { const choice = await promptEvent.userChoice; if (choice?.outcome === "accepted") rememberInstalledOnThisDevice(); } catch (_) {}
      deferredPrompt = null; bbInstallPrompt = null;
      document.querySelectorAll('[data-menu-action="install"]').forEach((el) => { el.hidden = true; });
      syncInstallButtonVisibility();
    } else if (isIosInstallable()) {
      showInstallGuideModal();
    }
    return;
  }
  if (action === "share") { await shareBusbibSite(); }
}, { capture: true });

function applyMenuTileLabels() {
  [["menuTileRandom", "aboutRandom", "Verras me"], ["menuTileRandomText", "menuTileRandomText", "Een willekeurig voertuig"],
   ["menuTileNearby", "nearbyTitle", "In de buurt"], ["menuTileNearbyText", "menuTileNearbyText", "Voertuigen rond jou"],
   ["menuTileShare", "menuTileShare", "BUSBIB delen"], ["menuTileShareText", "menuTileShareText", "Stuur de site door"],
   ["menuTileInstall", "menuTileInstall", "Installeer de app"], ["menuTileInstallText", "menuTileInstallText", "Op gsm of pc"],
   ["menuTilePython", "menuTilePython", "Python-versie"], ["menuTilePythonText", "menuTilePythonText", "Zoeken zonder site"],
   ["menuTileFeedback", "menuTileFeedback", "Feedback"], ["menuTileFeedbackText", "menuTileFeedbackText", "Laat iets weten"]]
    .forEach(([id, key, fallback]) => { const el = document.getElementById(id); if (el) el.textContent = getLabel(key, fallback); });
}
applyMenuTileLabels();


// Lichte overgang bij het wisselen van pagina (respecteert "minder beweging").
(function bbViewTransitions() {
  const container = document.querySelector(".container");
  if (!container || typeof MutationObserver === "undefined") return;
  let lastView = document.body.dataset.pageView || "";
  let lastResults = !!document.querySelector(".results-wrap.show");
  let timer = 0;
  const play = () => {
    if (document.documentElement.getAttribute("data-reduce-motion") === "true") return;
    container.classList.remove("bb-view-enter");
    void container.offsetWidth;
    container.classList.add("bb-view-enter");
    clearTimeout(timer);
    timer = setTimeout(() => container.classList.remove("bb-view-enter"), 700);
  };
  new MutationObserver(() => {
    const view = document.body.dataset.pageView || "";
    const results = !!document.querySelector(".results-wrap.show");
    if (view !== lastView || results !== lastResults) { lastView = view; lastResults = results; play(); }
  }).observe(document.body, { attributes: true, attributeFilter: ["data-page-view", "class"], subtree: false });
  const resultsEl = document.querySelector(".results-wrap");
  if (resultsEl) new MutationObserver(() => {
    const results = resultsEl.classList.contains("show");
    if (results !== lastResults) { lastResults = results; play(); }
  }).observe(resultsEl, { attributes: true, attributeFilter: ["class"] });
})();


// ===== Tabbalk op gsm: schuivend accent onder het actieve tabblad + hoogte als CSS-variabele =====
(function bbTabbar() {
  const nav = document.getElementById("primaryNavigation");
  if (!nav) return;
  const root = document.documentElement;
  const indicator = document.createElement("span");
  indicator.className = "primary-nav__ind";
  indicator.setAttribute("aria-hidden", "true");
  nav.prepend(indicator);
  let placed = false;
  const place = () => {
    const height = Math.round(nav.getBoundingClientRect().height);
    if (height && window.getComputedStyle(nav).position === "fixed") root.style.setProperty("--bb-tabbar-h", `${height}px`);
    else root.style.removeProperty("--bb-tabbar-h");
    const active = nav.querySelector('.primary-nav__link[aria-current="page"]');
    if (!active || active.offsetParent === null) { indicator.style.opacity = "0"; return; }
    if (!placed) indicator.classList.add("no-anim");
    indicator.style.width = `${active.offsetWidth}px`;
    indicator.style.height = `${active.offsetHeight}px`;
    indicator.style.transform = `translate(${active.offsetLeft}px, ${active.offsetTop}px)`;
    indicator.style.opacity = "1";
    if (!placed) { void indicator.offsetWidth; indicator.classList.remove("no-anim"); placed = true; }
  };
  new MutationObserver(place).observe(nav, { subtree: true, attributes: true, attributeFilter: ["aria-current"] });
  if (typeof ResizeObserver === "function") new ResizeObserver(place).observe(nav);
  window.addEventListener("resize", place, { passive: true });
  window.addEventListener("orientationchange", () => setTimeout(place, 200));
  document.fonts?.ready?.then(place);
  place();
})();

// ===== Live kaart: kaartgrootte bijwerken als het paneel van vorm verandert (vast scherm op gsm) =====
(function bbMapAutoResize() {
  const mapEl = document.getElementById("homeGtfsMap");
  if (!mapEl || typeof ResizeObserver !== "function") return;
  let frame = 0;
  new ResizeObserver(() => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      try { if (homeGtfsMap && homeGtfsMap._loaded) homeGtfsMap.invalidateSize(false); } catch (_) {}
    });
  }).observe(mapEl);
})();
