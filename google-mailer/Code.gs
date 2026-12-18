function doPost(event) {
  const expectedSecret = String(
    PropertiesService.getScriptProperties().getProperty('MAILER_SECRET') || ''
  ).trim();
  if (!expectedSecret) return jsonResponse({ success: false, error: 'Mailer secret is not configured.' });

  if (!event || !event.postData || typeof event.postData.contents !== 'string') {
    return jsonResponse({ success: false, error: 'Request body is missing. Send a POST request to the web app URL.' });
  }

  let request;
  try {
    request = JSON.parse(event.postData.contents);
  } catch (error) {
    return jsonResponse({ success: false, error: 'Invalid JSON request.' });
  }
  if (!request || typeof request !== 'object' || Array.isArray(request)) {
    return jsonResponse({ success: false, error: 'Invalid request body.' });
  }
  if (String(request.secret || '').trim() !== expectedSecret) {
    return jsonResponse({ success: false, error: 'Unauthorized.' });
  }

  try {
    switch (request.action || 'sendEmail') {
      case 'sendEmail':
        return sendEmail_(request);
      case 'saveProgress':
        return saveProgress(request);
      case 'recordVisit':
        return recordVisit(request);
      case 'recordPurchase':
        return recordPurchase(request);
      case 'recordTestResult':
        return recordTestResult(request);
      case 'getAnalytics':
        return getAnalytics();
      case 'getProducts':
        return getProducts_(request);
      case 'saveProducts':
        return saveProducts_(request);
      default:
        return jsonResponse({ success: false, error: 'Unsupported action.' });
    }
  } catch (error) {
    return jsonResponse({ success: false, error: String(error.message || error) });
  }
}

function getProducts_(request) {
  const headers = ['ID', 'Название', 'Категория', 'Цена', 'Описание', 'URL', 'Материал', 'Активен'];
  const sheet = getOrCreateSheet('Каталог', headers);
  if (sheet.getLastRow() < 2) {
    const defaults = request.defaultProducts;
    if (!Array.isArray(defaults) || defaults.length < 1 || defaults.length > 100) {
      return jsonResponse({ success: false, error: 'Product catalog is empty and no defaults were provided.' });
    }
    const result = saveProducts_({ products: defaults });
    if (JSON.parse(result.getContent()).success !== true) return result;
  }

  const lastRow = sheet.getLastRow();
  const rows = sheet.getRange(2, 1, lastRow - 1, headers.length).getValues();
  const products = rows.map((row) => ({
    id: String(row[0] || ''),
    title: String(row[1] || ''),
    category: String(row[2] || ''),
    price: Number(row[3]),
    description: String(row[4] || ''),
    slug: String(row[5] || ''),
    accessUrl: String(row[6] || ''),
    active: row[7] === true || String(row[7]).toLowerCase() === 'true'
  }));
  return jsonResponse({ success: true, products: products });
}

function saveProducts_(request) {
  const products = request.products;
  if (!Array.isArray(products) || products.length < 1 || products.length > 100) {
    return jsonResponse({ success: false, error: 'Product catalog must contain between 1 and 100 products.' });
  }

  const ids = {};
  for (const product of products) {
    if (
      !product ||
      !/^[a-z0-9][a-z0-9-]{0,79}$/.test(String(product.id || '')) ||
      ids[product.id] ||
      !String(product.title || '').trim() ||
      String(product.title).length > 160 ||
      !['book', 'service', 'free'].includes(product.category) ||
      !Number.isSafeInteger(Number(product.price)) ||
      Number(product.price) < 0 ||
      Number(product.price) > 100000000 ||
      String(product.description || '').length > 5000 ||
      !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(String(product.slug || '')) ||
      (product.accessUrl && !/^https:\/\//i.test(String(product.accessUrl))) ||
      typeof product.active !== 'boolean'
    ) {
      return jsonResponse({ success: false, error: 'Invalid product catalog record.' });
    }
    ids[product.id] = true;
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const headers = ['ID', 'Название', 'Категория', 'Цена', 'Описание', 'URL', 'Материал', 'Активен'];
    const sheet = getOrCreateSheet('Каталог', headers);
    const lastRow = sheet.getLastRow();
    if (lastRow > 1) sheet.getRange(2, 1, lastRow - 1, headers.length).clearContent();
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    const rows = products.map((product) => [
      safeSheetText(product.id, 80),
      safeSheetText(product.title, 160),
      safeSheetText(product.category, 20),
      Number(product.price),
      safeSheetText(product.description, 5000),
      safeSheetText(product.slug, 120),
      safeSheetText(product.accessUrl || '', 2000),
      product.active
    ]);
    sheet.getRange(2, 1, rows.length, headers.length).setValues(rows);
  } finally {
    lock.releaseLock();
  }
  return jsonResponse({ success: true });
}

function sendEmail_(request) {
  if (!request || typeof request !== 'object' || Array.isArray(request)) {
    return jsonResponse({ success: false, error: 'Email data is missing. Submit an order on the website to test email delivery.' });
  }

  const to = String(request.to || '').trim();
  const subject = String(request.subject || '').trim();
  const body = String(request.text || '');
  const htmlBody = String(request.html || '');
  if (
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to) ||
    !subject ||
    !body ||
    subject.length > 250 ||
    body.length > 100000 ||
    htmlBody.length > 200000
  ) {
    return jsonResponse({ success: false, error: 'Invalid email fields.' });
  }

  MailApp.sendEmail({
    to: to,
    subject: subject,
    body: body,
    htmlBody: htmlBody || undefined,
    name: 'Капля Знаний'
  });
  return jsonResponse({ success: true });
}

function getSpreadsheet() {
  const spreadsheetId = PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');
  if (!spreadsheetId) throw new Error('Spreadsheet ID is not configured.');
  return SpreadsheetApp.openById(spreadsheetId);
}

function getOrCreateSheet(name, headers) {
  const spreadsheet = getSpreadsheet();
  let sheet = spreadsheet.getSheetByName(name);
  if (!sheet) sheet = spreadsheet.insertSheet(name);
  if (sheet.getLastRow() === 0) sheet.appendRow(headers);
  return sheet;
}

function saveProgress(request) {
  if (!request || typeof request !== 'object' || Array.isArray(request)) {
    return jsonResponse({
      success: false,
      error: 'Progress data is missing. This action is called by the website; do not run saveProgress directly.'
    });
  }
  const recordId = String(request.recordId || '');
  const days = request.days;
  if (!/^[a-f0-9]{64}$/.test(recordId) || !Array.isArray(days) || days.length < 1 || days.length > 40) {
    return jsonResponse({ success: false, error: 'Invalid progress record.' });
  }
  const seenDays = {};
  for (const day of days) {
    if (
      !day || !Number.isInteger(day.day) || day.day < 1 || day.day > 40 ||
      !Number.isInteger(day.morning) || day.morning < -6 || day.morning > 6 ||
      !Number.isInteger(day.evening) || day.evening < -6 || day.evening > 6 ||
      seenDays[day.day]
    ) {
      return jsonResponse({ success: false, error: 'Invalid progress day.' });
    }
    seenDays[day.day] = true;
    if (JSON.stringify(day).length > 20000) {
      return jsonResponse({ success: false, error: 'Progress record is too large.' });
    }
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet = getOrCreateSheet('ПЕГАС-40', ['Сохранено', 'Код участника', 'День', 'Запись']);
    days.forEach((day) => {
      const key = `${recordId}:${day.day}`;
      const lastRow = sheet.getLastRow();
      const keyRange = lastRow > 1 ? sheet.getRange(2, 2, lastRow - 1, 1) : null;
      const existing = keyRange ? keyRange.createTextFinder(key).matchEntireCell(true).findNext() : null;
      const row = [new Date(), key, day.day, JSON.stringify(day)];
      if (existing) sheet.getRange(existing.getRow(), 1, 1, row.length).setValues([row]);
      else sheet.appendRow(row);
    });
  } finally {
    lock.releaseLock();
  }
  return jsonResponse({ success: true });
}

function recordVisit(request) {
  const visit = request.visit || {};
  const page = String(visit.page || '');
  const referrer = String(visit.referrer || '');
  const source = String(visit.source || '');
  const device = String(visit.device || '');
  if (
    !/^\/[a-zA-Z0-9/_-]{0,120}$/.test(page) ||
    referrer.length > 200 ||
    source.length > 100 ||
    !['mobile', 'tablet', 'desktop'].includes(device)
  ) {
    return jsonResponse({ success: false, error: 'Invalid visit record.' });
  }

  const sheet = getOrCreateSheet('Посещаемость', ['Дата и время', 'Страница', 'Источник', 'Реферер', 'Устройство']);
  sheet.appendRow([new Date(), page, source || referrer || 'direct', referrer, device]);
  return jsonResponse({ success: true });
}

function recordPurchase(request) {
  const purchase = request.purchase || {};
  const orderId = String(purchase.orderId || '');
  const visitorId = String(purchase.visitorId || '');
  const total = Number(purchase.total);
  const items = purchase.items;
  if (
    !/^TS-[a-zA-Z0-9-]{1,80}$/.test(orderId) ||
    !/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(visitorId) ||
    !Number.isSafeInteger(total) || total < 1 ||
    !Array.isArray(items) || items.length < 1 || items.length > 20 ||
    items.some((item) => (
      !item || !/^[a-z0-9-]{1,80}$/.test(String(item.id || '')) ||
      !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 99
    ))
  ) {
    return jsonResponse({ success: false, error: 'Invalid purchase record.' });
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet = getOrCreateSheet('Покупки', ['Дата и время', 'Номер заказа', 'Код посетителя', 'Сумма, ₸', 'Товары']);
    if (!findExactValue(sheet, 2, orderId)) {
      sheet.appendRow([new Date(), orderId, visitorId.toLowerCase(), total, JSON.stringify(items)]);
    }
  } finally {
    lock.releaseLock();
  }
  return jsonResponse({ success: true });
}

function recordTestResult(request) {
  const result = request.testResult || {};
  const testId = String(result.testId || '');
  const visitorId = String(result.visitorId || '');
  const name = safeSheetText(result.name, 200);
  const gender = String(result.gender || '');
  const zone = String(result.zone || '');
  const floor = String(result.floor || '');
  const average = Number(result.average);
  const ranges = result.ranges || {};
  const validUuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
  const validFloor = /^([+-][1-6]|0)$/.test(floor);
  const validRanges = ['low', 'mid', 'high', 'top'].every((key) => (
    Number.isInteger(ranges[key]) && ranges[key] >= 0 && ranges[key] <= 34
  )) && ranges.low + ranges.mid + ranges.high + ranges.top === 34;
  if (
    !validUuid.test(testId) || !validUuid.test(visitorId) ||
    name.length < 5 || !['women', 'men'].includes(gender) ||
    !validFloor || !['Красная зона', 'Серая зона', 'Зелёная зона'].includes(zone) ||
    !Number.isFinite(average) || average < 0 || average > 10 || !validRanges
  ) {
    return jsonResponse({ success: false, error: 'Invalid thermometer test result.' });
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet = getOrCreateSheet('Результаты теста', [
      'Дата и время', 'Код результата', 'Код посетителя', 'ФИО',
      'Вариант', 'Зона', 'Этаж', 'Средняя оценка', 'Распределение ответов'
    ]);
    if (!findExactValue(sheet, 2, testId)) {
      sheet.appendRow([
        new Date(), testId.toLowerCase(), visitorId.toLowerCase(), name,
        gender, zone, floor, average, JSON.stringify(ranges)
      ]);
    }
  } finally {
    lock.releaseLock();
  }
  return jsonResponse({ success: true });
}

function findExactValue(sheet, column, value) {
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return null;
  return sheet.getRange(2, column, lastRow - 1, 1)
    .createTextFinder(value)
    .matchEntireCell(true)
    .findNext();
}

function safeSheetText(value, maxLength) {
  let text = String(value || '').trim().replace(/\s+/g, ' ').slice(0, maxLength);
  if (/^[=+\-@]/.test(text)) text = "'" + text;
  return text;
}

function getAnalytics() {
  const sheet = getOrCreateSheet('Посещаемость', ['Дата и время', 'Страница', 'Источник', 'Реферер', 'Устройство']);
  const lastRow = sheet.getLastRow();
  const rows = lastRow > 1 ? sheet.getRange(2, 1, lastRow - 1, 5).getValues() : [];
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - 29);
  const timeZone = Session.getScriptTimeZone();
  const byDay = {};
  const byPage = {};
  const bySource = {};
  const byDevice = {};
  const purchases = getOrCreateSheet('Покупки', ['Дата и время', 'Номер заказа', 'Код посетителя', 'Сумма, ₸', 'Товары']);
  const purchaseRows = purchases.getLastRow() > 1
    ? purchases.getRange(2, 1, purchases.getLastRow() - 1, 5).getValues()
    : [];
  const buyers = {};
  let paidOrders = 0;
  purchaseRows.forEach((row) => {
    const timestamp = row[0] instanceof Date ? row[0] : new Date(row[0]);
    if (isNaN(timestamp.getTime()) || timestamp < cutoff) return;
    paidOrders += 1;
    const visitorId = String(row[2] || '');
    if (visitorId) buyers[visitorId] = true;
  });

  const testSheet = getOrCreateSheet('Результаты теста', [
    'Дата и время', 'Код результата', 'Код посетителя', 'ФИО',
    'Вариант', 'Зона', 'Этаж', 'Средняя оценка', 'Распределение ответов'
  ]);
  const testRows = testSheet.getLastRow() > 1
    ? testSheet.getRange(2, 1, testSheet.getLastRow() - 1, 9).getValues()
    : [];
  const testFloors = {};
  let testCompletions = 0;
  testRows.forEach((row) => {
    const timestamp = row[0] instanceof Date ? row[0] : new Date(row[0]);
    if (isNaN(timestamp.getTime()) || timestamp < cutoff) return;
    const floor = String(row[6] || 'Не указан');
    testFloors[floor] = (testFloors[floor] || 0) + 1;
    testCompletions += 1;
  });

  let total = 0;

  rows.forEach((row) => {
    const timestamp = row[0] instanceof Date ? row[0] : new Date(row[0]);
    if (isNaN(timestamp.getTime()) || timestamp < cutoff) return;
    const day = Utilities.formatDate(timestamp, timeZone, 'yyyy-MM-dd');
    const page = String(row[1] || '/');
    const source = String(row[2] || 'direct');
    const device = String(row[4] || 'unknown');
    byDay[day] = (byDay[day] || 0) + 1;
    byPage[page] = (byPage[page] || 0) + 1;
    bySource[source] = (bySource[source] || 0) + 1;
    byDevice[device] = (byDevice[device] || 0) + 1;
    total += 1;
  });

  return jsonResponse({
    success: true,
    analytics: {
      total,
      days: byDay,
      pages: byPage,
      sources: bySource,
      devices: byDevice,
      paidOrders,
      buyers: Object.keys(buyers).length,
      testCompletions,
      testFloors
    }
  });
}

function setupDailyCleanup() {
  const alreadyScheduled = ScriptApp.getProjectTriggers()
    .some((trigger) => trigger.getHandlerFunction() === 'cleanupExpiredData');
  if (!alreadyScheduled) {
    ScriptApp.newTrigger('cleanupExpiredData').timeBased().everyDays(1).create();
  }
}

function authorizeMailer() {
  const remainingQuota = MailApp.getRemainingDailyQuota();
  Logger.log('Mailer authorization complete. Remaining daily quota: %s', remainingQuota);
}

function cleanupExpiredData() {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const cutoff = new Date();
    cutoff.setFullYear(cutoff.getFullYear() - 1);
    deleteRowsOlderThan('ПЕГАС-40', ['Сохранено', 'Код участника', 'День', 'Запись'], cutoff);
    deleteRowsOlderThan('Посещаемость', ['Дата и время', 'Страница', 'Источник', 'Реферер', 'Устройство'], cutoff);
    deleteRowsOlderThan('Покупки', ['Дата и время', 'Номер заказа', 'Код посетителя', 'Сумма, ₸', 'Товары'], cutoff);
    deleteRowsOlderThan('Результаты теста', [
      'Дата и время', 'Код результата', 'Код посетителя', 'ФИО',
      'Вариант', 'Зона', 'Этаж', 'Средняя оценка', 'Распределение ответов'
    ], cutoff);
  } finally {
    lock.releaseLock();
  }
}

function deleteRowsOlderThan(name, headers, cutoff) {
  const sheet = getOrCreateSheet(name, headers);
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return;
  const timestamps = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
  for (let index = timestamps.length - 1; index >= 0; index -= 1) {
    const timestamp = timestamps[index][0] instanceof Date
      ? timestamps[index][0]
      : new Date(timestamps[index][0]);
    if (!isNaN(timestamp.getTime()) && timestamp < cutoff) {
      sheet.deleteRow(index + 2);
    }
  }
}

function jsonResponse(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}
