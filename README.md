# A&T — Hiring Services

## Setup & Deployment Steps

1. **Add Product Images (`product-images/`):** Place all 20 product photographs inside `./product-images/` using lowercase hyphenated filenames matching the 20-item catalogue (for example `product-images/table-runners.jpg`).
2. **Google Sheets & Apps Script Setup:**
  - Upload `AT-Hiring-Services-Business-Workbook.xlsx` to Google Drive, open it with Google Sheets, and save it as a Google Sheets spreadsheet.
  - Enter and update product prices, details, and stock quantities in the `Products` tab (and verify the other tabs: `Orders`, `Order Items`, `Customers`, `Stock History`, and `Settings`).
  - Open **Extensions → Apps Script**, paste `google-apps-script/Code.gs` (and `google-apps-script/appsscript.json` if needed), set the project time zone to `Africa/Johannesburg`, deploy as a Web App (**Execute as: Me**, **Who has access: Anyone**), and copy the `/exec` URL.
  - Set `GOOGLE_APPS_SCRIPT_URL` in `config.js` to that Web App URL (keeping any existing working URL intact unless replaced), and install the spreadsheet `onEdit` trigger in Apps Script for order confirmation/cancellation stock updates.
3. **Configuration & Public Data Safety:**
  - Keep `config.js` and `google-sheets.js` intact so the website reads active product catalogue items from the Apps Script Web App endpoint (with automatic fallback to the built-in starter catalogue in `index.html` if unconfigured or unreachable).
  - Do not expose private workbook tabs (`Orders`, `Order Items`, `Customers`, `Stock History`, or `Settings`) in public Web App responses or client-side code.
4. **GitHub Pages & TrebEdit:** Push the project folder to GitHub (keeping `index.html`, `config.js`, `google-sheets.js`, `google-apps-script/`, `./product-images/...`, and `./videos/...` in place) or edit `index.html` directly on mobile in TrebEdit while keeping relative paths intact.
