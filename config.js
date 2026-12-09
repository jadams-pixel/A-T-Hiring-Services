
window.AT_CONFIG = {
  GOOGLE_APPS_SCRIPT_URL: "https://script.google.com/macros/s/AKfycbwye0hHMhSVyCw9NmM0sMu1nHYEtAswkdtQYQyvmGws_X6waYld37xxrb9WHy2J87xn/exec"
};

window.ATGoogleSheets = {
  isConfigured() {
    return Boolean(
      window.AT_CONFIG &&
      typeof window.AT_CONFIG.GOOGLE_APPS_SCRIPT_URL === 'string' &&
      /^https:\/\/script\.google\.com\/macros\/s\/.+\/exec(?:[?#].*)?$/.test(
        window.AT_CONFIG.GOOGLE_APPS_SCRIPT_URL.trim()
      )
    );
  },

  async loadProducts() {
    if (!this.isConfigured()) {
      throw new Error(
        'Google Apps Script URL is missing or invalid in config.js.'
      );
    }

    const endpoint =
      window.AT_CONFIG.GOOGLE_APPS_SCRIPT_URL.trim();

    const url = new URL(endpoint);
    url.searchParams.set('action', 'products');

    const response = await fetch(url.toString(), {
      method: 'GET',
      cache: 'no-store'
    });

    if (!response.ok) {
      throw new Error(
        `Google Sheets request failed: HTTP ${response.status}`
      );
    }

    const data = await response.json();

    if (!data || data.ok !== true) {
      throw new Error(
        data?.error || 'Google Sheets returned an invalid response.'
      );
    }

    if (!Array.isArray(data.products)) {
      throw new Error(
        'Google Sheets response does not contain a products array.'
      );
    }

    console.log(
      'Google Sheets products received:',
      data.products
    );

    return data.products;
  }
};
