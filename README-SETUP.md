# A&T Hiring Services — Google Sheets-Connected Website Setup

## What is included
- `index.html`: your supplied A&T website with its existing styling, product catalogue, WhatsApp ordering flow, and customer pages preserved. The catalogue loads from the Google Sheets Apps Script endpoint when configured and refreshes automatically every 60 seconds.
- `AT-Hiring-Services-Business-Workbook.xlsx`: six-tab business workbook seeded with the 20 products and stock quantities found in your supplied `index.html`.
- `google-sheets.js`: browser-side read-only catalogue loader (`window.ATGoogleSheets`).
- `config.js`: configuration file where your deployed Apps Script Web App URL (`GOOGLE_APPS_SCRIPT_URL`) is stored.
- `google-apps-script/Code.gs`: Apps Script Web App endpoint and stock management trigger script.
- `google-apps-script/appsscript.json`: Apps Script project manifest and time zone configuration.

## Important: the connection is not live until you deploy it
An Excel `.xlsx` file cannot stay synchronised with a GitHub Pages website on its own. To make spreadsheet edits update the live website, upload and convert this workbook into Google Sheets, deploy the included Apps Script as a Web App, and verify that its Web App URL is set in `config.js`. The website then reads the active product catalogue from that endpoint every 60 seconds. The public endpoint only exposes active product fields and does not expose private tabs (`Orders`, `Order Items`, `Customers`, `Stock History`, or `Settings`).

## Setup
1. **Upload the business workbook to Google Drive:**
   - Sign in to Google Drive (`drive.google.com`) and upload `AT-Hiring-Services-Business-Workbook.xlsx`.
2. **Open and convert the Excel workbook into Google Sheets:**
   - Double-click `AT-Hiring-Services-Business-Workbook.xlsx` in Google Drive to preview it, click **Open with Google Sheets**, and then select **File → Save as Google Sheets** so it becomes a native Google Sheets spreadsheet.
3. **Enter and update product prices, information, and stock (`Products` tab):**
   - Open the `Products` tab in the converted Google Sheet.
   - Fill in the selling/hire prices for your items (prices were blank / `Price TBD` in the starter catalogue; enter your actual hire prices before accepting real orders).
   - To update product details or stock later, edit the product name, category, description, image path, availability status (`available` / `unavailable`), or stock quantity directly in the `Products` tab. Active rows will appear on the live website within ~60 seconds.
4. **Connect the spreadsheet to Google Apps Script:**
   - Inside your Google Sheets spreadsheet, open **Extensions → Apps Script**.
   - Replace the default code in `Code.gs` with the contents of `google-apps-script/Code.gs`.
   - In **Project Settings**, enable **Show "appsscript.json" manifest file in editor** if you want to copy `google-apps-script/appsscript.json`, and ensure the project time zone is set to **Africa/Johannesburg**.
5. **Deploy the Apps Script as a Web App and configure access:**
   - Click **Save**, then click **Deploy → New deployment**.
   - Select **Web app** as the deployment type.
   - Set **Execute as** to **Me**.
   - Set **Who has access** to **Anyone** so the public website can read the active product catalogue without requiring visitors to sign in. (Verify in `google-apps-script/Code.gs` that the `doGet` handler only returns public product catalogue fields and never exposes customer, order, or internal settings data.)
   - Click **Deploy**, authorize permissions if prompted, and copy the **Web app URL** ending in `/exec`.
6. **Verify the `config.js` connection:**
   - Open `config.js` in your website project folder and ensure `GOOGLE_APPS_SCRIPT_URL` is set to your deployed Web App URL ending in `/exec` (if a working URL is already configured in `config.js`, keep it intact unless you created a new deployment).
   - How it works: `index.html` loads `./config.js` followed by `./google-sheets.js`. On page load and every 60 seconds, `index.html` checks `window.ATGoogleSheets.isConfigured()` and fetches active products via `window.ATGoogleSheets.loadProducts()`. If the endpoint is not yet configured or is temporarily unreachable, the website automatically falls back to the built-in starter catalogue in `index.html`.
7. **Install the stock-management `onEdit` trigger:**
   - In the Google Apps Script editor, open **Triggers** (clock icon in the left sidebar) → **Add Trigger**.
   - Choose function: `onEdit` (confirm the exact trigger handler name in `google-apps-script/Code.gs`).
   - Select event source: **From spreadsheet**.
   - Select event type: **On edit**.
   - Click **Save** and complete Google authorisation so the script has permission to update stock quantities and write audit entries.
8. **Publish the website using GitHub Pages:**
   - Push your project files to your GitHub repository while keeping the original folder structure intact (`index.html`, `config.js`, `google-sheets.js`, `product-images/`, `videos/`, and `google-apps-script/`).
   - In your GitHub repository, go to **Settings → Pages**, select your deployment branch (for example `main`) and root folder (`/`), and click **Save** to publish the site.
9. **Test everything before accepting real customer orders:**
   - Open your live GitHub Pages URL and verify that products, images, and updated prices load from Google Sheets (allow up to 60 seconds after editing a sheet cell, or refresh the page).
   - Add an item to the Order Bag, test the Checkout and Request a Quote flows, and verify that the generated WhatsApp message opens with the expected items, prices, and totals.
   - Run a test order in your Google Sheet (`Order Items` and `Orders`) to confirm that stock deduction and cancellation restoration behave as expected before taking live bookings.

## Workbook tabs
- `Products`: public catalogue fields, hire prices, availability status, image paths (`./product-images/...`), stock quantities, and colour/specification flags.
- `Orders`: customer and event order records, order status, calculated subtotal, and final total.
- `Order Items`: individual hired items, quantities, and calculated line totals linked to orders.
- `Customers`: customer contact and booking records.
- `Stock History`: auditable log of stock deductions, restorations, and manual adjustments.
- `Settings`: business and workbook configuration values.

## Stock management workflow (Confirming & Cancelling Orders)
- **Confirming an order (deducts stock):** Record the order's line items in the `Order Items` tab, record the order in the `Orders` tab, and change its `Order Status` to `Confirmed`. The installed `onEdit` trigger deducts the ordered quantities from `Products` and records the movement in `Stock History`.
- **Cancelling an order (restores stock):** Changing the `Order Status` of a previously deducted/confirmed order to `Cancelled` restores the deducted stock quantities once and logs the restoration in `Stock History`. *(Please verify the exact status labels and restoration rules inside `google-apps-script/Code.gs` before processing live orders.)*

## Notes and limitations
- Keep your existing `product-images/` and `videos/` folders alongside `index.html` when deploying so all product photographs and the hero video load properly.
- Your website generates a formatted WhatsApp order or quote message in the browser and redirects the customer to WhatsApp to send it. It does not silently write customer submissions directly into the spreadsheet; orders are recorded and confirmed by you in the workbook as described above.
- Prices were `null` / `Price TBD` in the starter catalogue inside `index.html` and are intentionally blank in the workbook; enter your actual hire prices in the `Products` tab before launch.
- Verify all seeded stock counts, image paths, and product details in `Products` before using the workbook for live bookings.
- The website retains its built-in fallback catalogue if `GOOGLE_APPS_SCRIPT_URL` is not configured or temporarily unavailable.
- The current website checks event-date-independent total stock (`totalStock`). A full date-by-date reservation/overlap calendar would require a separate availability model before accepting overlapping bookings on the same date.
