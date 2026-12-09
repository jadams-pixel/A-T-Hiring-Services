/* A&T Google Sheets catalogue client.
   Uses JSONP because Google Apps Script ContentService responses can trigger
   cross-origin restrictions with ordinary browser fetch requests. */
(function () {
  function endpoint() {
    return (window.AT_CONFIG && window.AT_CONFIG.GOOGLE_APPS_SCRIPT_URL || "https://script.google.com/macros/s/AKfycbwye0hHMhSVyCw9NmM0sMu1nHYEtAswkdtQYQyvmGws_X6waYld37xxrb9WHy2J87xn/exec").trim();
  }
  function isConfigured() {
    return /^https:\/\/script\.google\.com\/macros\/s\//.test(endpoint());
  }
  function loadProducts() {
    return new Promise(function (resolve, reject) {
      if (!isConfigured()) return reject(new Error("Google Apps Script URL is not configured."));
      var callbackName = "ATSheetsCallback_" + Date.now() + "_" + Math.floor(Math.random() * 100000);
      var script = document.createElement("script");
      var timeout = window.setTimeout(function () {
        cleanup();
        reject(new Error("Timed out while loading products from Google Sheets."));
      }, 15000);
      function cleanup() {
        window.clearTimeout(timeout);
        try { delete window[callbackName]; } catch (_) { window[callbackName] = undefined; }
        if (script.parentNode) script.parentNode.removeChild(script);
      }
      window[callbackName] = function (payload) {
        cleanup();
        if (!payload || payload.ok !== true || !Array.isArray(payload.products)) {
          reject(new Error(payload && payload.error || "Invalid spreadsheet response."));
          return;
        }
        resolve(payload.products);
      };
      script.onerror = function () {
        cleanup();
        reject(new Error("Could not contact the Google Apps Script endpoint."));
      };
      var separator = endpoint().indexOf("?") >= 0 ? "&" : "?";
      script.src = endpoint() + separator + "action=products&callback=" + encodeURIComponent(callbackName);
      document.head.appendChild(script);
    });
  }
  window.ATGoogleSheets = { isConfigured: isConfigured, loadProducts: loadProducts };
})();
