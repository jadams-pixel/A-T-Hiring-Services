/**
 * A&T Hiring Services — Google Sheets bridge.
 * Spreadsheet tabs expected: Products, Orders, Order Items, Stock History, Settings.
 * Deploy as a Web App. Public GET is read-only and exposes active product catalogue fields only.
 * Order status changes to "Confirmed" deduct stock once; "Cancelled" restores it once.
 */
const SHEET = {
  PRODUCTS: 'Products',
  ORDERS: 'Orders',
  ITEMS: 'Order Items',
  HISTORY: 'Stock History'
};

function doGet(e) {
  const action = (e && e.parameter && e.parameter.action) || 'products';
  let payload;
  try {
    if (action !== 'products') throw new Error('Unsupported action');
    payload = { ok: true, products: getPublicProducts_() };
  } catch (err) {
    payload = { ok: false, error: String(err.message || err), products: [] };
  }
  const callback = e && e.parameter && e.parameter.callback;
  if (callback && /^[A-Za-z_$][0-9A-Za-z_$]*$/.test(callback)) {
    return ContentService.createTextOutput(callback + '(' + JSON.stringify(payload) + ');')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService.createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function getPublicProducts_() {
  const sheet = SpreadsheetApp.getActive().getSheetByName(SHEET.PRODUCTS);
  if (!sheet || sheet.getLastRow() < 2) return [];
  const values = sheet.getDataRange().getValues();
  const headers = values.shift().map(String);
  const idx = Object.fromEntries(headers.map((h, i) => [h.trim(), i]));
  const required = ['Product ID','Product Name','Description','Category','Selling Price (ZAR)','Stock Quantity','Status','Image Path / URL','Has Colour Option','Has Special Spec Option','Spec Placeholder','Active'];
  required.forEach(h => { if (idx[h] === undefined) throw new Error('Missing Products column: ' + h); });
  return values.filter(r => r[idx['Product ID']] && r[idx['Active']] !== false && String(r[idx['Active']]).toLowerCase() !== 'false')
    .map(r => ({
      id: String(r[idx['Product ID']]),
      name: String(r[idx['Product Name']]),
      description: String(r[idx['Description']] || ''),
      category: String(r[idx['Category']] || 'Other'),
      price: r[idx['Selling Price (ZAR)']] === '' ? null : Number(r[idx['Selling Price (ZAR)']]),
      totalStock: Math.max(0, Number(r[idx['Stock Quantity']]) || 0),
      status: String(r[idx['Status']] || 'available').toLowerCase(),
      image: String(r[idx['Image Path / URL']] || ''),
      hasColourOption: r[idx['Has Colour Option']] === true,
      hasSpecOption: r[idx['Has Special Spec Option']] === true,
            specPlaceholder: String(r[idx['Spec Placeholder']] || ''),
      active: true
    }));
}

/**
 * Installable spreadsheet edit trigger.
 * In Orders, changing Order Status to Confirmed deducts stock; Cancelled restores stock.
 * Requires Order Items rows to be entered before confirming the order.
 */
function onEdit(e) {
  if (!e || !e.range) return;
  const sh = e.range.getSheet();
  if (sh.getName() !== SHEET.ORDERS || e.range.getRow() < 2) return;
  const headers = sh.getRange(1,1,1,sh.getLastColumn()).getValues()[0].map(String);
  const statusCol = headers.indexOf('Order Status') + 1;
  if (e.range.getColumn() !== statusCol) return;
  const row = e.range.getRow();
  const status = String(e.range.getValue()).trim().toLowerCase();
  const processedCol = headers.indexOf('Stock Processed') + 1;
  const orderIdCol = headers.indexOf('Order ID') + 1;
  if (!processedCol || !orderIdCol) throw new Error('Orders sheet needs Order ID and Stock Processed columns.');
  const orderId = String(sh.getRange(row, orderIdCol).getValue()).trim();
  if (!orderId) throw new Error('Enter an Order ID before changing its status.');
  const processed = String(sh.getRange(row, processedCol).getValue()).trim().toLowerCase();
  if (status === 'confirmed' && processed !== 'deducted') {
    processOrderStock_(orderId, -1);
    sh.getRange(row, processedCol).setValue('deducted');
  } else if (status === 'cancelled' && processed === 'deducted') {
    processOrderStock_(orderId, 1);
    sh.getRange(row, processedCol).setValue('restored');
  }
}

function processOrderStock_(orderId, direction) {
  const ss = SpreadsheetApp.getActive();
  const productSheet = ss.getSheetByName(SHEET.PRODUCTS);
  const itemSheet = ss.getSheetByName(SHEET.ITEMS);
  const historySheet = ss.getSheetByName(SHEET.HISTORY);
  const pData = productSheet.getDataRange().getValues();
  const pHeaders = pData[0].map(String);
  const pIdx = Object.fromEntries(pHeaders.map((h,i)=>[h.trim(),i]));
  const iData = itemSheet.getDataRange().getValues();
  const iHeaders = iData[0].map(String);
  const iIdx = Object.fromEntries(iHeaders.map((h,i)=>[h.trim(),i]));
  const matches = iData.slice(1).filter(r => String(r[iIdx['Order ID']]).trim() === orderId);
  if (!matches.length) throw new Error('No Order Items found for ' + orderId);
  const productRows = {};
  pData.slice(1).forEach((r,i)=>{ productRows[String(r[pIdx['Product ID']]).trim()] = i+2; });
  const changes = [];
  matches.forEach(item => {
    const productId = String(item[iIdx['Product ID']]).trim();
    const qty = Number(item[iIdx['Quantity']]) || 0;
    const productRow = productRows[productId];
    if (!productRow || qty <= 0) throw new Error('Invalid product or quantity in order ' + orderId);
    const stockCell = productSheet.getRange(productRow, pIdx['Stock Quantity']+1);
    const oldStock = Number(stockCell.getValue()) || 0;
    const newStock = oldStock + (direction * qty);
    if (newStock < 0) throw new Error('Insufficient stock for product ' + productId);
    changes.push({productId, productRow, qty, oldStock, newStock,
      name: String(productSheet.getRange(productRow,pIdx['Product Name']+1).getValue())});
  });
  changes.forEach(c => productSheet.getRange(c.productRow,pIdx['Stock Quantity']+1).setValue(c.newStock));
  const now = new Date();
  changes.forEach(c => historySheet.appendRow([
    'STK-' + Utilities.getUuid(), now, c.productId, c.name,
    direction < 0 ? 'Order deduction' : 'Order restoration',
    direction > 0 ? c.qty : 0, direction < 0 ? c.qty : 0,
    c.oldStock, c.newStock, orderId, ''
  ]));
}
