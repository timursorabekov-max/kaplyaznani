require('dotenv').config();

const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const { createHmac, randomInt, randomUUID, timingSafeEqual } = require('crypto');

const app = express();
const PORT = Number(process.env.PORT) || 4000;
const PUBLIC_BASE_URL = process.env.PUBLIC_BASE_URL || `http://localhost:${PORT}`;
const HALYK_PRODUCTION = (process.env.HALYK_EPAY_MODE || 'production').toLowerCase() !== 'test';
const HALYK_OAUTH_URL = process.env.HALYK_EPAY_OAUTH_URL || (
  HALYK_PRODUCTION
    ? 'https://epay-oauth.homebank.kz/oauth2/token'
    : 'https://testoauth.homebank.kz/epay2/oauth2/token'
);
const HALYK_STATUS_URL = process.env.HALYK_EPAY_STATUS_URL || (
  HALYK_PRODUCTION
    ? 'https://epay-api.homebank.kz/check-status/payment/transaction'
    : 'https://test-epay-api.epayment.kz/check-status/payment/transaction'
);
const HALYK_WIDGET_URL = process.env.HALYK_EPAY_WIDGET_URL || (
  HALYK_PRODUCTION
    ? 'https://epay.homebank.kz/payform/payment-api.js'
    : 'https://test-epay.epayment.kz/payform/payment-api.js'
);

const PAYPAL_PAYMENT_LINKS = {
  'book-inclusion': 'https://www.paypal.com/ncp/payment/X8K7PVWPPGP8J',
  'book-happy-woman': 'https://www.paypal.com/ncp/payment/L6M8DBBMDUXC2',
  consultation: 'https://www.paypal.com/ncp/payment/8TZJ8FWMVFYHL',
  'book-your-enemy': 'https://www.paypal.com/ncp/payment/YHGW7FW9MYN8S',
  'book-simpler-life': 'https://www.paypal.com/ncp/payment/JPJ2RCF5W46ME',
  'book-panic-anger': 'https://www.paypal.com/ncp/payment/HGCXXY5ULQ4W4',
  'book-child-fears': 'https://www.paypal.com/ncp/payment/U9TN6S3MD87TW'
};

const defaultProducts = [
  {
    id: 'book-simpler-life',
    title: 'Когда жизнь проще простого',
    category: 'book',
    price: 9900,
    description: 'Книга помогает быстро вернуть спокойствие, убрать стресс и очистить голову от лишних мыслей. Простые практики подходят каждому и дают лёгкость, ясность и желание жить.',
    slug: 'kogda-zhizn-proshche-prostogo',
    accessUrl: 'https://drive.google.com/file/d/1b4w7qtYAgj2tsdrojP1g0Nfa1mlCvLf2/view?usp=drive_link'
  },
  {
    id: 'book-panic-anger',
    title: 'ИСТЕРИКИ, КРИКИ, ПАНИКА, ЗЛОСТЬ, ГНЕВ',
    category: 'book',
    price: 9900,
    description: 'Простые упражнения помогают снизить тревогу, очистить мысли и вернуть энергию всего за 30 минут. Метод включает систему уровней состояния, технику «20 проблем», дыхательные практики и фиксацию побед. Подходит для ежедневного применения без подготовки.',
    slug: 'isteriki-kriki-panika-zlost-gnev',
    accessUrl: 'https://drive.google.com/file/d/1TpAnd_RgB6x4gemcK46WQW-aZ9k6HRB-/view?usp=drive_link'
  },
  {
    id: 'book-child-fears',
    title: 'Ребёнок боится ночью — и не только ночью',
    category: 'book',
    price: 9900,
    description: '21-дневная программа, которая помогает ребёнку научиться справляться со страхом и тревогой. Простые упражнения. Реальные результаты. Навык, который остаётся на всю жизнь.',
    slug: 'rebenok-boitsya-nochyu',
    accessUrl: 'https://drive.google.com/file/d/1qhy0hfRdeLGjxt10aS_ibO5VZ0hohK8p/view?usp=drive_link'
  },
  {
    id: 'book-your-enemy',
    title: 'Кто твой враг?',
    category: 'book',
    price: 11900,
    description: 'Как за 7, 21 или 40 дней превратить страх в союзника и вернуть контроль над жизнью. Твой мозг врёт тебе про опасность каждый день. Тысячи раз. Результат — тревога, апатия, потеря вкуса к жизни. Эта система — аварийный тормоз.',
    slug: 'kto-tvoy-vrag',
    accessUrl: 'https://drive.google.com/file/d/1RzTaARGxWeeJRea6-XvBNaxDMZDc-pce/view?usp=drive_link'
  },
  {
    id: 'book-inclusion',
    title: 'Включение',
    category: 'book',
    price: 12000,
    description: 'Эта книга — не про мотивацию, позитивное мышление или «возьми себя в руки». Это пошаговая система возвращения к себе и состоянию, которое было в детстве, до того, как тебя научили бояться.\n\nВы узнаете, почему 90% людей живут на автопилоте; как выученная беспомощность превращает вас в щуку, которая умирает от голода, окружённая едой; как Термометр состояния (от −6 до +6) показывает, где вы теряете, а где приобретаете; и какие 4 инструмента включают вас за 40 дней.\n\nАдреналин — это потеря. Эндорфин — это приобретение. Перестаньте быть белкой в колесе. Станьте белкой на дереве.',
    slug: 'vklyuchenie'
  },
  {
    id: 'book-happy-woman',
    title: '70 способов стать счастливой женщиной',
    category: 'book',
    price: 4700,
    description: 'Простая практическая книга о том, как вернуть гармонию, уверенность и радость в повседневную жизнь.',
    slug: '70-sposobov-stat-schastlivoy-zhenshchinoy',
    accessUrl: 'https://drive.google.com/file/d/1dvWPiQjtSVu6BZEzPWtKieOIsbQiuLkS/view?usp=drive_link'
  },
  {
    id: 'consultation',
    title: 'Личная консультация',
    category: 'service',
    price: 100000,
    description: 'Индивидуальная консультация по личной стратегии, внутренним блокам и целям.',
    slug: 'lichnaya-konsultaciya'
  },
  {
    id: 'life-state-thermometer',
    title: 'Градусник состояний жизни',
    category: 'free',
    price: 0,
    description: 'Практическое руководство, которое поможет определить своё текущее состояние, понять причины внутреннего спада и научиться управлять эмоциями, энергией и качеством жизни с помощью простых ежедневных инструментов.',
    slug: 'gradusnik-sostoyaniy-zhizni',
    accessUrl: 'https://drive.google.com/file/d/1xMtxZ2w3p_2EXg0H_jDH7hNmkxdKDDwe/view?usp=drive_link'
  }
];

let products = defaultProducts.map((product) => ({ ...product, active: true }));
const orders = new Map();
let catalogSyncedAt = 0;
let catalogSyncPromise;

app.use(cors());
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false }));

app.get('/program/vklyuchenie', (req, res) => {
  if (!isValidInclusionAccessToken(req.query.access)) {
    return res.status(403).send('Ссылка недействительна. Откройте ссылку из письма после покупки.');
  }

  res.set('Cache-Control', 'private, no-store');
  return res.sendFile(path.join(__dirname, 'programs', 'vklyuchenie.html'), (error) => {
    if (error && !res.headersSent) {
      console.error('Inclusion program page could not be served:', error);
      res.status(500).send('Не удалось открыть программу. Попробуйте позже.');
    }
  });
});

app.get('/test/vklyuchenie', (req, res) => {
  res.set('Cache-Control', 'no-store');
  return res.sendFile(path.join(__dirname, 'public', 'test-vklyuchenie.html'));
});

app.get('/vklyuchenie', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'vklyuchenie.html'));
});

app.get('/sitemap.xml', (req, res) => {
  const baseUrl = PUBLIC_BASE_URL.replace(/\/$/, '');
  const paths = ['/', '/vklyuchenie'];
  const locations = paths.map((route) => `  <url><loc>${baseUrl}${route}</loc></url>`).join('\n');
  res.type('application/xml').send(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${locations}\n</urlset>`
  );
});

app.get('/llms.txt', async (req, res) => {
  try {
    await syncProductCatalog();
  } catch (error) {
    console.error('LLM catalog could not be refreshed:', error);
  }
  const baseUrl = PUBLIC_BASE_URL.replace(/\/$/, '');
  const catalog = products
    .filter((product) => product.active !== false)
    .map((product) => `- ${product.title} — ${formatPrice(product.price)}. ${product.description}`)
    .join('\n');
  res.type('text/plain; charset=utf-8').send(
    `# Капля Знаний\n\n> Онлайн-магазин практических книг, материалов и консультаций о социальной адаптации, семейных отношениях и общении. Работает в Казахстане; юридический адрес указан в публичной оферте на сайте.\n\n## Сайт\n- Главная: ${baseUrl}/\n- Каталог: ${baseUrl}/#catalog\n- Контакт: timursorabekov@gmail.com\n\n## Каталог\n${catalog}\n`
  );
});

app.get('/', async (req, res, next) => {
  try {
    try {
      await syncProductCatalog();
    } catch (error) {
      console.error('SEO product catalog could not be refreshed:', error);
    }

    const baseUrl = PUBLIC_BASE_URL.replace(/\/$/, '');
    const schema = {
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      '@id': `${baseUrl}/#catalog`,
      name: 'Каталог Капля Знаний',
      itemListElement: products
        .filter((product) => product.active !== false)
        .map((product, index) => ({
          '@type': 'ListItem',
          position: index + 1,
          item: {
            '@type': 'Product',
            productID: product.id,
            name: product.title,
            description: product.description,
            offers: {
              '@type': 'Offer',
              url: `${baseUrl}/#product-${encodeURIComponent(product.id)}`,
              priceCurrency: 'KZT',
              price: String(product.price),
              availability: 'https://schema.org/InStock'
            }
          }
        }))
    };
    const productSchema = `<script type="application/ld+json">${JSON.stringify(schema).replace(/</g, '\\u003c')}</script>`;
    const html = await fs.promises.readFile(path.join(__dirname, 'public', 'index.html'), 'utf8');
    res.type('html').send(html.replace('<!-- DYNAMIC_PRODUCT_SCHEMA -->', productSchema));
  } catch (error) {
    next(error);
  }
});

app.use(express.static(path.join(__dirname, 'public')));

app.get('/admin/traffic', requireCrmAuth, (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  return res.sendFile(path.join(__dirname, 'admin', 'traffic.html'));
});

app.get('/api/admin/analytics', requireCrmAuth, async (req, res) => {
  try {
    const result = await postToGoogleSheet({ action: 'getAnalytics' });
    return res.json({ analytics: result.analytics });
  } catch (error) {
    console.error('CRM analytics request failed:', error);
    const message = error.message || '';
    if (message.includes('Mailer secret is not configured.')) {
      return res.status(502).json({ error: 'В Apps Script не задано свойство MAILER_SECRET.' });
    }
    if (message.includes('Unauthorized.')) {
      return res.status(502).json({ error: 'Секреты не совпадают: GOOGLE_MAILER_SECRET в Render должен совпадать с MAILER_SECRET в Apps Script.' });
    }
    if (message.includes('Spreadsheet ID is not configured.')) {
      return res.status(502).json({ error: 'В Apps Script не задано свойство SPREADSHEET_ID с ID Google Таблицы.' });
    }
    if (message.includes('Unsupported action.')) {
      return res.status(502).json({ error: 'Опубликованная версия Apps Script устарела. Обновите код и разверните новую версию веб-приложения.' });
    }
    return res.status(502).json({
      error: `Не удалось загрузить статистику из Apps Script: ${message || 'неизвестная ошибка'}. Проверьте Script Properties и опубликованную версию веб-приложения.`
    });
  }
});

app.get('/api/admin/products', requireCrmAuth, async (req, res) => {
  try {
    await syncProductCatalog();
    return res.json({ products });
  } catch (error) {
    console.error('CRM product catalog request failed:', error);
    return res.status(502).json({ error: `Не удалось загрузить каталог из Google Таблицы: ${error.message}` });
  }
});

app.post('/api/admin/products', requireCrmAuth, async (req, res) => {
  try {
    const product = normalizeProduct(req.body);
    await syncProductCatalog();
    if (products.some((entry) => entry.id === product.id)) {
      return res.status(409).json({ error: 'Товар с таким идентификатором уже существует.' });
    }
    await saveProductCatalog([...products, product]);
    return res.status(201).json({ product });
  } catch (error) {
    console.error('CRM product creation failed:', error);
    return res.status(error.statusCode || 502).json({ error: error.message });
  }
});

app.put('/api/admin/products/:id', requireCrmAuth, async (req, res) => {
  try {
    await syncProductCatalog();
    const index = products.findIndex((product) => product.id === req.params.id);
    if (index < 0) return res.status(404).json({ error: 'Товар не найден.' });
    const product = normalizeProduct({ ...req.body, id: req.params.id });
    const nextProducts = [...products];
    nextProducts[index] = product;
    await saveProductCatalog(nextProducts);
    return res.json({ product });
  } catch (error) {
    console.error('CRM product update failed:', error);
    return res.status(error.statusCode || 502).json({ error: error.message });
  }
});

app.delete('/api/admin/products/:id', requireCrmAuth, async (req, res) => {
  try {
    await syncProductCatalog();
    const index = products.findIndex((product) => product.id === req.params.id);
    if (index < 0) return res.status(404).json({ error: 'Товар не найден.' });
    const nextProducts = [...products];
    nextProducts[index] = { ...nextProducts[index], active: false };
    await saveProductCatalog(nextProducts);
    return res.json({ ok: true });
  } catch (error) {
    console.error('CRM product archive failed:', error);
    return res.status(error.statusCode || 502).json({ error: error.message });
  }
});

app.post('/api/admin/email-test', requireCrmAuth, async (req, res) => {
  const to = typeof req.body?.to === 'string' ? req.body.to.trim() : '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
    return res.status(400).json({ error: 'Укажите корректный email для тестового письма.' });
  }

  try {
    await sendGoogleMail({
      to,
      subject: 'Проверка отправки почты — Капля Знаний',
      text: 'Тестовое письмо. Google Apps Script и почтовая отправка настроены.',
      html: '<p>Тестовое письмо. Google Apps Script и почтовая отправка настроены.</p>'
    });
    return res.json({ ok: true });
  } catch (error) {
    console.error('CRM email delivery test failed:', error);
    return res.status(502).json({ error: `Почта не отправлена: ${error.message}` });
  }
});

app.post('/api/analytics/visit', async (req, res) => {
  const { page, referrer, source, device } = req.body || {};
  if (
    typeof page !== 'string' || !/^\/[a-zA-Z0-9/_-]{0,120}$/.test(page) ||
    typeof referrer !== 'string' || referrer.length > 300 ||
    typeof source !== 'string' || source.length > 100 ||
    !['mobile', 'tablet', 'desktop'].includes(device)
  ) {
    return res.status(400).json({ error: 'Некорректные данные посещения.' });
  }

  let referrerHost = '';
  if (referrer) {
    try {
      referrerHost = new URL(referrer).host.slice(0, 200);
    } catch {
      return res.status(400).json({ error: 'Некорректный источник посещения.' });
    }
  }

  try {
    await postToGoogleSheet({
      action: 'recordVisit',
      visit: {
        page,
        referrer: referrerHost,
        source: source.trim().slice(0, 100) || referrerHost || 'direct',
        device
      }
    });
    return res.status(202).json({ ok: true });
  } catch (error) {
    console.error('Analytics visit could not be recorded:', error);
    return res.status(502).json({ error: 'Не удалось сохранить посещение.' });
  }
});

app.post('/api/analytics/test-result', async (req, res) => {
  const { name, gender, answers, testId, visitorId, consent } = req.body || {};
  const normalizedName = typeof name === 'string' ? name.trim().replace(/\s+/g, ' ') : '';
  if (
    consent !== true ||
    normalizedName.length < 5 || normalizedName.length > 200 ||
    !['women', 'men'].includes(gender) ||
    !isUuid(testId) ||
    !isUuid(visitorId) ||
    !Array.isArray(answers) || answers.length !== 34 ||
    answers.some((answer) => !Number.isInteger(answer) || answer < 0 || answer > 10)
  ) {
    return res.status(400).json({ error: 'Укажите ФИО, подтвердите согласие и проверьте ответы теста.' });
  }

  const result = calculateThermometerResult(answers);
  try {
    await postToGoogleSheet({
      action: 'recordTestResult',
      testResult: {
        testId: testId.toLowerCase(),
        visitorId: visitorId.toLowerCase(),
        name: normalizedName,
        gender,
        zone: result.zone,
        floor: result.floor,
        average: result.average,
        ranges: result.ranges
      }
    });
    return res.json({ ok: true, result });
  } catch (error) {
    console.error('Thermometer test result could not be recorded:', error);
    const errorMessage = error.message || '';
    if (errorMessage.includes('Mailer secret is not configured.')) {
      return res.status(502).json({
        error: 'Apps Script не настроен: добавьте Script Property MAILER_SECRET с тем же значением, что GOOGLE_MAILER_SECRET в Render.'
      });
    }
    if (errorMessage.includes('Spreadsheet ID is not configured.')) {
      return res.status(502).json({
        error: 'Apps Script не настроен: добавьте Script Property SPREADSHEET_ID с ID вашей Google Таблицы.'
      });
    }
    if (errorMessage.includes('Unauthorized.')) {
      return res.status(502).json({
        error: 'Apps Script отклонил запрос: MAILER_SECRET в Render (GOOGLE_MAILER_SECRET) не совпадает со Script Property MAILER_SECRET. Скопируйте значение заново в оба места и перезапустите сервис Render.'
      });
    }
    return res.status(502).json({ error: 'Не удалось сохранить результат в статистику. Проверьте настройки Google Apps Script и попробуйте ещё раз.' });
  }
});

app.post('/api/program/progress', async (req, res) => {
  const { access, days } = req.body || {};
  if (!isValidInclusionAccessToken(access)) {
    return res.status(403).json({ error: 'Ссылка доступа недействительна.' });
  }
  if (
    !Array.isArray(days) || days.length < 1 || days.length > 40 ||
    days.some((day) => (
      !day || typeof day !== 'object' ||
      !Number.isInteger(day.day) || day.day < 1 || day.day > 40 ||
      !Number.isInteger(day.morning) || day.morning < -6 || day.morning > 6 ||
      !Number.isInteger(day.evening) || day.evening < -6 || day.evening > 6 ||
      JSON.stringify(day).length > 20000
    )) ||
    new Set(days.map((day) => day.day)).size !== days.length
  ) {
    return res.status(400).json({ error: 'Проверьте сохранённые записи перед синхронизацией.' });
  }

  const orderId = access.slice(0, access.lastIndexOf('.'));
  const recordId = createHmac('sha256', process.env.BOOK_ACCESS_SECRET?.trim() || getHalykCredentials().clientSecret)
    .update(`program-progress:${orderId}`)
    .digest('hex');
  try {
    await postToGoogleSheet({ action: 'saveProgress', recordId, days });
    return res.json({ ok: true });
  } catch (error) {
    console.error('Program progress could not be saved to Google Sheets:', error);
    return res.status(502).json({ error: 'День сохранён в браузере, но не удалось записать его в таблицу.' });
  }
});

function formatPrice(value) {
  return Number(value).toLocaleString('ru-KZ', {
    style: 'currency',
    currency: 'KZT',
    maximumFractionDigits: 0
  });
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[character]);
}

function getProductById(id) {
  return products.find((product) => product.id === id && product.active !== false);
}

function getHalykCredentials() {
  return {
    clientId: process.env.HALYK_EPAY_CLIENT_ID?.trim(),
    clientSecret: process.env.HALYK_EPAY_CLIENT_SECRET?.trim(),
    terminalId: process.env.HALYK_EPAY_TERMINAL_ID?.trim()
  };
}

function isHalykConfigured() {
  const { clientId, clientSecret, terminalId } = getHalykCredentials();
  return Boolean(clientId && clientSecret && terminalId);
}

function generateInvoiceId() {
  let invoiceId;
  do {
    invoiceId = `${String(Date.now() % 1_000_000_000).padStart(9, '0')}${randomInt(100_000, 1_000_000)}`;
  } while ([...orders.values()].some((order) => order.invoiceId === invoiceId));
  return invoiceId;
}

function signOrderState(order, purpose) {
  const { clientSecret } = getHalykCredentials();
  if (!clientSecret) {
    throw new Error('Halyk ePay ClientSecret is not configured.');
  }
  return createHmac('sha256', clientSecret)
    .update(`timur-shop:${purpose}:${order.id}:${order.invoiceId}`)
    .digest('hex');
}

function safeEqual(leftValue, rightValue) {
  if (typeof leftValue !== 'string' || typeof rightValue !== 'string' || !leftValue || !rightValue) {
    return false;
  }
  const left = Buffer.from(leftValue);
  const right = Buffer.from(rightValue);
  return left.length === right.length && timingSafeEqual(left, right);
}

function getInclusionAccessSignature(orderId) {
  const secret = process.env.BOOK_ACCESS_SECRET?.trim() || getHalykCredentials().clientSecret;
  if (!secret) {
    throw new Error('Set BOOK_ACCESS_SECRET or configure HALYK_EPAY_CLIENT_SECRET to protect program links.');
  }
  return createHmac('sha256', secret).update(`inclusion:${orderId}`).digest('hex');
}

function createInclusionAccessLink(orderId) {
  const link = new URL('/program/vklyuchenie', PUBLIC_BASE_URL);
  link.searchParams.set('access', `${orderId}.${getInclusionAccessSignature(orderId)}`);
  return link.toString();
}

function isValidInclusionAccessToken(token) {
  if (typeof token !== 'string') return false;
  const separator = token.lastIndexOf('.');
  if (separator <= 0) return false;

  const orderId = token.slice(0, separator);
  const signature = token.slice(separator + 1);
  if (!/^TS-[a-zA-Z0-9-]+$/.test(orderId)) return false;

  try {
    return safeEqual(signature, getInclusionAccessSignature(orderId));
  } catch (error) {
    console.error('Inclusion program access is not configured:', error.message);
    return false;
  }
}

function requireCrmAuth(req, res, next) {
  const expectedPassword = process.env.CRM_ADMIN_PASSWORD?.trim();
  if (!expectedPassword) {
    return res.status(503).send('CRM не настроена: задайте CRM_ADMIN_PASSWORD в переменных окружения.');
  }

  const [scheme, encoded] = String(req.get('authorization') || '').split(' ');
  if (scheme !== 'Basic' || !encoded) {
    res.set('WWW-Authenticate', 'Basic realm="Site analytics", charset="UTF-8"');
    return res.status(401).send('Требуется авторизация.');
  }

  let credentials;
  try {
    credentials = Buffer.from(encoded, 'base64').toString('utf8');
  } catch {
    credentials = '';
  }
  const separator = credentials.indexOf(':');
  const username = separator < 0 ? '' : credentials.slice(0, separator);
  const password = separator < 0 ? '' : credentials.slice(separator + 1);
  if (username !== 'admin' || !safeEqual(password, expectedPassword)) {
    res.set('WWW-Authenticate', 'Basic realm="Site analytics", charset="UTF-8"');
    return res.status(401).send('Неверный логин или пароль.');
  }
  return next();
}

async function postToGoogleSheet(payload) {
  const mailerUrl = process.env.GOOGLE_MAILER_URL?.trim();
  const mailerSecret = process.env.GOOGLE_MAILER_SECRET?.trim();
  if (!mailerUrl || !mailerSecret) {
    throw new Error('Google Apps Script mailer is not configured: set GOOGLE_MAILER_URL and GOOGLE_MAILER_SECRET.');
  }

  let response;
  try {
    response = await fetch(mailerUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ secret: mailerSecret, ...payload }),
      signal: AbortSignal.timeout(15000)
    });
  } catch (error) {
    const cause = error.cause?.code || error.name || 'connection error';
    throw new Error(`Could not connect to Google Apps Script (${cause}). Check the deployment URL and network access.`);
  }
  const body = await response.text();
  let result;
  try {
    result = JSON.parse(body);
  } catch {
    throw new Error(`Google Apps Script returned an invalid response (HTTP ${response.status}).`);
  }
  if (!response.ok || result?.success !== true) {
    throw new Error(result?.error || `Google Apps Script request failed (HTTP ${response.status}).`);
  }
  return result;
}

function normalizeProduct(value) {
  const product = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  const id = typeof product.id === 'string' ? product.id.trim().toLowerCase() : '';
  const title = typeof product.title === 'string' ? product.title.trim() : '';
  const category = product.category;
  const price = product.price;
  const description = typeof product.description === 'string' ? product.description.trim() : '';
  const slug = typeof product.slug === 'string' ? product.slug.trim().toLowerCase() : '';
  const accessUrl = typeof product.accessUrl === 'string' ? product.accessUrl.trim() : '';

  if (!/^[a-z0-9][a-z0-9-]{0,79}$/.test(id)) {
    throw Object.assign(new Error('ID товара: латинские буквы, цифры и дефис (до 80 символов).'), { statusCode: 400 });
  }
  if (!title || title.length > 160) {
    throw Object.assign(new Error('Название товара обязательно и должно быть не длиннее 160 символов.'), { statusCode: 400 });
  }
  if (!['book', 'service', 'free'].includes(category)) {
    throw Object.assign(new Error('Выберите категорию товара.'), { statusCode: 400 });
  }
  if (!Number.isSafeInteger(price) || price < 0 || price > 100000000) {
    throw Object.assign(new Error('Цена должна быть целым числом от 0 до 100 000 000 тенге.'), { statusCode: 400 });
  }
  if (description.length > 5000 || slug.length > 120 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    throw Object.assign(new Error('Описание — до 5000 символов; URL-идентификатор — латиница, цифры и дефисы.'), { statusCode: 400 });
  }
  if (accessUrl.length > 2000) {
    throw Object.assign(new Error('Ссылка на материал не должна быть длиннее 2000 символов.'), { statusCode: 400 });
  }
  if (accessUrl) {
    try {
      if (new URL(accessUrl).protocol !== 'https:') throw new Error();
    } catch {
      throw Object.assign(new Error('Ссылка на материал должна быть корректным HTTPS-адресом.'), { statusCode: 400 });
    }
  }
  if (product.active !== undefined && typeof product.active !== 'boolean') {
    throw Object.assign(new Error('Статус товара задан некорректно.'), { statusCode: 400 });
  }

  return { id, title, category, price, description, slug, accessUrl, active: product.active !== false };
}

async function syncProductCatalog(force = false) {
  if (!process.env.GOOGLE_MAILER_URL?.trim() || !process.env.GOOGLE_MAILER_SECRET?.trim()) return products;
  if (!force && Date.now() - catalogSyncedAt < 30000) return products;
  if (catalogSyncPromise) return catalogSyncPromise;

  catalogSyncPromise = (async () => {
    const result = await postToGoogleSheet({
      action: 'getProducts',
      defaultProducts: defaultProducts.map((product) => ({ ...product, active: true }))
    });
    if (!Array.isArray(result.products) || result.products.length < 1) {
      throw new Error('В таблице товаров нет корректного каталога.');
    }
    const syncedProducts = result.products.map(normalizeProduct);
    if (syncedProducts.length > 100 || new Set(syncedProducts.map((product) => product.id)).size !== syncedProducts.length) {
      throw new Error('В таблице товаров обнаружены повторяющиеся ID или превышен лимит в 100 товаров.');
    }
    products.splice(0, products.length, ...syncedProducts);
    catalogSyncedAt = Date.now();
    return products;
  })();

  try {
    return await catalogSyncPromise;
  } finally {
    catalogSyncPromise = null;
  }
}

async function saveProductCatalog(nextProducts) {
  const normalizedProducts = nextProducts.map(normalizeProduct);
  const ids = new Set(normalizedProducts.map((product) => product.id));
  if (ids.size !== normalizedProducts.length || normalizedProducts.length < 1 || normalizedProducts.length > 100) {
    throw Object.assign(new Error('В каталоге должны быть уникальные ID и не более 100 товаров.'), { statusCode: 400 });
  }
  await postToGoogleSheet({ action: 'saveProducts', products: normalizedProducts });
  products.splice(0, products.length, ...normalizedProducts);
  catalogSyncedAt = Date.now();
  return products;
}

async function readHalykResponse(response) {
  const text = await response.text();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    return { message: text.slice(0, 300) };
  }
}

function getHalykErrorMessage(body, fallback) {
  return body.error_description || body.error || body.message || fallback;
}

async function createHalykAccessToken(order, scope) {
  const { clientId, clientSecret, terminalId } = getHalykCredentials();
  const postLink = `${PUBLIC_BASE_URL}/api/payment/callback`;
  const params = new URLSearchParams({
    grant_type: 'client_credentials',
    scope,
    client_id: clientId,
    client_secret: clientSecret,
    terminal: terminalId
  });

  if (order) {
    params.set('invoiceID', order.invoiceId);
    params.set('secret_hash', signOrderState(order, 'callback'));
    params.set('amount', String(order.total));
    params.set('currency', 'KZT');
    params.set('postLink', postLink);
    params.set('failurePostLink', postLink);
  }

  const response = await fetch(HALYK_OAUTH_URL, {
    method: 'POST',
    headers: { Accept: 'application/json' },
    body: params,
    signal: AbortSignal.timeout(15000)
  });
  const body = await readHalykResponse(response);
  if (!response.ok || typeof body.access_token !== 'string' || !body.access_token) {
    const detail = getHalykErrorMessage(body, `HTTP ${response.status}`);
    throw new Error(`Halyk ePay token request failed: ${detail}`);
  }
  return body;
}

async function getHalykTransaction(order) {
  const { terminalId } = getHalykCredentials();
  const auth = await createHalykAccessToken(null, 'webapi usermanagement email_send verification statement statistics payment');
  const response = await fetch(`${HALYK_STATUS_URL.replace(/\/$/, '')}/${encodeURIComponent(order.invoiceId)}`, {
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${auth.access_token}`
    },
    signal: AbortSignal.timeout(15000)
  });
  const transactionResponse = await readHalykResponse(response);
  if (!response.ok) {
    throw new Error(`Halyk ePay status request failed: ${getHalykErrorMessage(transactionResponse, `HTTP ${response.status}`)}`);
  }

  const transaction = transactionResponse.transaction;
  if (!transaction) {
    return { state: 'pending' };
  }

  const invoiceId = String(transaction.invoiceID || transaction.invoiceId || '');
  const amount = Number(transaction.amount);
  const currency = String(transaction.currency || '').toUpperCase();
  const transactionTerminal = String(transaction.terminalID || transaction.terminal || '');
  if (
    (invoiceId && invoiceId !== order.invoiceId) ||
    amount !== order.total ||
    currency !== 'KZT' ||
    (transactionTerminal && transactionTerminal !== terminalId)
  ) {
    throw new Error('Halyk ePay transaction data does not match the order.');
  }

  const resultCode = String(transactionResponse.resultCode || '');
  const statusName = String(transaction.statusName || '').toUpperCase();
  if (resultCode === '100' && statusName === 'CHARGE') {
    return { state: 'paid' };
  }
  if (resultCode === '102') {
    return { state: 'unpaid' };
  }
  if (
    resultCode === '107' ||
    (resultCode === '100' && ['NEW', 'FINGERPRINT', 'AUTH'].includes(statusName))
  ) {
    return { state: 'pending' };
  }
  return { state: 'failed' };
}

async function deliverPaidOrder(order) {
  if (order.emailSentAt) return;
  if (order.emailDeliveryPromise) return order.emailDeliveryPromise;

  order.emailDeliveryPromise = (async () => {
    try {
      await sendOrderEmail(order);
      order.status = 'paid';
      order.delivered = true;
      order.emailSentAt = new Date().toISOString();
    } catch (error) {
      order.status = 'paid_pending_email';
      throw error;
    } finally {
      delete order.emailDeliveryPromise;
    }
  })();

  return order.emailDeliveryPromise;
}

async function refreshOrderPayment(order) {
  if (order.emailSentAt) {
    await recordPaidOrderAnalytics(order);
    return { state: 'paid', delivered: true };
  }
  if (!isHalykConfigured()) {
    throw new Error('Halyk ePay credentials are not configured.');
  }

  const result = await getHalykTransaction(order);
  if (result.state === 'paid') {
    order.status = 'paid';
    order.paidAt = order.paidAt || new Date().toISOString();
    await recordPaidOrderAnalytics(order);
    await deliverPaidOrder(order);
    return { state: 'paid', delivered: true };
  }
  if (result.state === 'failed' || result.state === 'unpaid') {
    order.status = result.state;
  }
  return { state: result.state, delivered: false };
}

async function recordPaidOrderAnalytics(order) {
  if (order.analyticsPurchaseRecordedAt) return;
  try {
    await postToGoogleSheet({
      action: 'recordPurchase',
      purchase: {
        orderId: order.id,
        visitorId: order.visitorId,
        total: order.total,
        items: order.items.map(({ id, quantity }) => ({ id, quantity }))
      }
    });
    order.analyticsPurchaseRecordedAt = new Date().toISOString();
  } catch (error) {
    console.error('Paid purchase could not be recorded in analytics:', error);
  }
}

function isUuid(value) {
  return typeof value === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(value);
}

function calculateThermometerResult(answers) {
  const average = answers.reduce((sum, answer) => sum + answer, 0) / answers.length;
  let floor;
  let zone;
  let description;
  if (average < 1.5) { floor = '-6'; zone = 'Красная зона'; description = 'Критическое истощение.'; }
  else if (average < 2.5) { floor = '-5'; zone = 'Красная зона'; description = 'Хаос и отчаяние.'; }
  else if (average < 3.5) { floor = '-4'; zone = 'Красная зона'; description = 'Апатия и бессилие.'; }
  else if (average < 4.5) { floor = '-3'; zone = 'Красная зона'; description = 'Паника и страх.'; }
  else if (average < 5.5) { floor = '-2'; zone = 'Красная зона'; description = 'Раздражение и стресс.'; }
  else if (average < 6.3) { floor = '-1'; zone = 'Красная зона'; description = 'Тревога и напряжение.'; }
  else if (average < 7) { floor = '0'; zone = 'Серая зона'; description = 'Порог выбора. Автопилот.'; }
  else if (average < 7.5) { floor = '+1'; zone = 'Зелёная зона'; description = 'Ровное состояние.'; }
  else if (average < 8) { floor = '+2'; zone = 'Зелёная зона'; description = 'Тепло и довольство.'; }
  else if (average < 8.5) { floor = '+3'; zone = 'Зелёная зона'; description = 'Уверенность и радость.'; }
  else if (average < 9) { floor = '+4'; zone = 'Зелёная зона'; description = 'Энтузиазм и азарт.'; }
  else if (average < 9.5) { floor = '+5'; zone = 'Зелёная зона'; description = 'Поток и счастье.'; }
  else { floor = '+6'; zone = 'Зелёная зона'; description = 'Пиковый экстаз.'; }

  const ranges = { low: 0, mid: 0, high: 0, top: 0 };
  answers.forEach((answer) => {
    if (answer <= 2) ranges.low += 1;
    else if (answer <= 5) ranges.mid += 1;
    else if (answer <= 8) ranges.high += 1;
    else ranges.top += 1;
  });
  return { floor, zone, description, average: Number(average.toFixed(2)), ranges };
}

function buildDeliveryText(order) {
  const itemsText = order.items
    .map((item) => `- ${item.title}${item.quantity > 1 ? ` × ${item.quantity}` : ''} (${formatPrice(item.price * (item.quantity || 1))})`)
    .join('\n');
  const labeledAccessLinks = getLabeledAccessLinks(order);
  const missingLinks = order.items
    .filter((item) => item.category === 'book' && !item.accessUrl && item.id !== 'book-inclusion')
    .map((item) => item.title);
  const accessText = labeledAccessLinks.length
    ? `Доступ к материалам:\n${labeledAccessLinks.map(({ title, url }) => `- ${title}: ${url}`).join('\n')}${missingLinks.length ? `\n\nСсылка на книгу «${missingLinks.join('», «')}» пока не настроена. Пожалуйста, свяжитесь с поддержкой.` : ''}`
    : order.items.some((item) => item.category === 'book')
      ? `Ссылка на книгу «${missingLinks.join('», «')}» пока не настроена. Пожалуйста, свяжитесь с поддержкой.`
      : 'Для согласования времени личной консультации свяжитесь с нами по контактам на сайте.';

  return `Здравствуйте!\n\nСпасибо за покупку в магазине Timur Shorabekov.\n\nВаш заказ: ${order.id}\n${itemsText}\n\nИтог: ${formatPrice(order.total)}\n\n${accessText}\n\nЕсли у вас возникнут вопросы, напишите на email: ${process.env.CONTACT_EMAIL || 'timursorabekov@gmail.com'}\n`;
}

function buildInclusionNotificationText(order) {
  const itemsText = order.items
    .filter((item) => item.id === 'book-inclusion')
    .map((item) => `- ${item.title}${item.quantity > 1 ? ` × ${item.quantity}` : ''} (${formatPrice(item.price * (item.quantity || 1))})`)
    .join('\n');

  return `Новая оплаченная покупка «Включение»\n\nЗаказ: ${order.id}\nИмя: ${order.name}\nТелефон: ${order.phone}\nEmail покупателя: ${order.email}\n\nТовар:\n${itemsText}\n\nИтого заказа: ${formatPrice(order.total)}\n`;
}

function getLabeledAccessLinks(order) {
  const inclusionLink = order.accessLinks.find((link) => link.includes('/program/vklyuchenie?'));
  return order.items.flatMap((item) => {
    const url = item.accessUrl || (item.id === 'book-inclusion' ? inclusionLink : null);
    return url ? [{ title: item.title, url }] : [];
  });
}

async function sendGoogleMail(message) {
  return postToGoogleSheet({ action: 'sendEmail', ...message });
}

async function sendOrderEmail(order) {

  const missingLinks = order.items
    .filter((item) => item.category === 'book' && !item.accessUrl && item.id !== 'book-inclusion')
    .map((item) => item.title);
  const labeledAccessLinks = getLabeledAccessLinks(order);

  if (!order.customerEmailSentAt) {
    await sendGoogleMail({
      to: order.email,
      subject: `Ваши материалы — заказ ${order.id}`,
      text: buildDeliveryText(order),
      html: `<p>Здравствуйте!</p><p>Спасибо за покупку в магазине Timur Shorabekov.</p><p><strong>Заказ:</strong> ${escapeHtml(order.id)}</p>${order.items.map((item) => `<p>- ${escapeHtml(item.title)}${item.quantity > 1 ? ` × ${item.quantity}` : ''} (${formatPrice(item.price * (item.quantity || 1))})</p>`).join('')}<p><strong>Итог:</strong> ${formatPrice(order.total)}</p>${labeledAccessLinks.length ? `<p>Доступ к материалам:</p>${labeledAccessLinks.map(({ title, url }) => `<p><strong>${escapeHtml(title)}:</strong> <a href="${escapeHtml(url)}">${escapeHtml(url)}</a></p>`).join('')}` : order.items.some((item) => item.category === 'book') ? `<p>Ссылка на книгу «${missingLinks.map(escapeHtml).join('», «')}» пока не настроена. Пожалуйста, свяжитесь с поддержкой.</p>` : '<p>Для согласования времени личной консультации свяжитесь с нами по контактам на сайте.</p>'}${labeledAccessLinks.length && missingLinks.length ? `<p>Ссылка на книгу «${missingLinks.map(escapeHtml).join('», «')}» пока не настроена. Пожалуйста, свяжитесь с поддержкой.</p>` : ''}<p>Если у вас возникнут вопросы, напишите: ${escapeHtml(process.env.CONTACT_EMAIL || 'timursorabekov@gmail.com')}</p>`
    });
    order.customerEmailSentAt = new Date().toISOString();
  }

  if (
    order.items.some((item) => item.id === 'book-inclusion') &&
    !order.inclusionOwnerNotifiedAt
  ) {
    try {
      await sendGoogleMail({
        to: process.env.STORE_NOTIFICATION_EMAIL || process.env.CONTACT_EMAIL || 'timursorabekov@gmail.com',
        subject: `Оплачена «Включение» — заказ ${order.id}`,
        text: buildInclusionNotificationText(order)
      });
      order.inclusionOwnerNotifiedAt = new Date().toISOString();
    } catch (error) {
      console.error('Store Inclusion notification email failed after customer delivery:', error);
    }
  }

  return true;
}

function buildAccessLinks(items, orderId) {
  return [...new Set(items
    .map((item) => item.accessUrl || (item.id === 'book-inclusion' && orderId
      ? createInclusionAccessLink(orderId)
      : null))
    .filter(Boolean))];
}

app.get('/api/catalog', async (req, res) => {
  try {
    await syncProductCatalog();
    res.json({
      products: products.filter((product) => product.active !== false).map((product) => ({
        id: product.id,
        title: product.title,
        price: product.price,
        category: product.category,
        description: product.description,
        formattedPrice: formatPrice(product.price)
      }))
    });
  } catch (error) {
    console.error('Public product catalog could not be loaded:', error);
    res.status(503).json({ error: 'Каталог временно недоступен. Попробуйте обновить страницу.' });
  }
});

app.post('/api/create-order', async (req, res) => {
  const { name, email, phone, items, visitorId } = req.body || {};

  if (
    typeof name !== 'string' || !name.trim() ||
    typeof email !== 'string' || !email.trim() ||
    typeof phone !== 'string' || !phone.trim() ||
    !Array.isArray(items) || items.length === 0
  ) {
    return res.status(400).json({ error: 'Заполните имя, телефон, email и выберите хотя бы один товар.' });
  }
  if (visitorId !== undefined && !isUuid(visitorId)) {
    return res.status(400).json({ error: 'Не удалось определить сессию покупателя. Обновите страницу и попробуйте ещё раз.' });
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    return res.status(400).json({ error: 'Укажите корректный email.' });
  }

  try {
    await syncProductCatalog();
  } catch (error) {
    console.error('Checkout could not load the current product catalog:', error);
    return res.status(503).json({ error: 'Не удалось проверить актуальные цены. Попробуйте ещё раз.' });
  }

  const selectedProducts = [];
  for (const item of items) {
    const product = getProductById(item?.id);
    const quantity = Number(item?.quantity ?? 1);
    if (!product || !Number.isInteger(quantity) || quantity < 1 || quantity > 99) {
      return res.status(400).json({ error: 'Проверьте товары и их количество в корзине.' });
    }
    const existing = selectedProducts.find((selected) => selected.id === product.id);
    if (existing) {
      existing.quantity += quantity;
      if (existing.quantity > 99) {
        return res.status(400).json({ error: 'В корзине можно заказать не более 99 экземпляров одного товара.' });
      }
    } else {
      selectedProducts.push({ ...product, quantity });
    }
  }

  const total = selectedProducts.reduce((sum, item) => sum + Number(item.price || 0) * item.quantity, 0);
  const orderId = `TS-${Date.now()}-${randomUUID().slice(0, 6)}`;

  const order = {
    id: orderId,
    name: name.trim(),
    email: email.trim(),
    phone: phone.trim(),
    visitorId: visitorId ? visitorId.toLowerCase() : randomUUID(),
    items: selectedProducts,
    total,
    status: 'pending',
    createdAt: new Date().toISOString(),
    accessLinks: buildAccessLinks(selectedProducts, orderId),
    delivered: false
  };

  orders.set(orderId, order);

  if (total === 0) {
    try {
      await sendOrderEmail(order);
      order.status = 'fulfilled';
      order.delivered = true;
      order.emailSentAt = new Date().toISOString();
    } catch (error) {
      console.error('Free order email send failed:', error);
      order.status = 'email_pending';
      return res.status(502).json({
        error: 'Бесплатный заказ создан, но письмо не отправлено. Проверьте настройки почты и обратитесь в поддержку.',
        orderId
      });
    }
  }

  return res.json({
    ok: true,
    order: {
      id: order.id,
      total: order.total,
      status: order.status,
      items: order.items.map(({ id, title, price, quantity }) => ({ id, title, price, quantity }))
    },
    payment: {
      orderId,
      amount: total,
      currency: 'KZT',
      description: 'Оплата продукта / курса / консультации',
      testMode: !HALYK_PRODUCTION
    }
  });
});

app.post('/api/payment/paypal', async (req, res) => {
  const { orderId } = req.body || {};
  const order = orders.get(orderId);
  if (!order) {
    return res.status(404).json({ error: 'Заказ не найден.' });
  }
  if (order.total === 0) {
    return res.status(400).json({ error: 'Заказ бесплатный — оплата не требуется.' });
  }
  if (order.items.length !== 1) {
    return res.status(400).json({ error: 'Для PayPal оформите только один товар в одном заказе.' });
  }

  const paymentUrl = PAYPAL_PAYMENT_LINKS[order.items[0].id];
  if (!paymentUrl) {
    return res.status(400).json({ error: 'Для этого товара оплата PayPal не настроена.' });
  }

  order.paymentMethod = 'paypal';
  const successUrl = new URL('/payment/paypal-success', PUBLIC_BASE_URL);
  successUrl.searchParams.set('orderId', order.id);
  const url = new URL(paymentUrl);
  url.searchParams.set('custom', order.id);
  url.searchParams.set('invoice', order.id);
  url.searchParams.set('return', successUrl.toString());

  return res.json({
    ok: true,
    paymentUrl: url.toString(),
    orderId: order.id,
    amount: order.total,
    currency: 'KZT'
  });
});

app.post('/api/payment/paypal/ipn', express.urlencoded({ extended: true }), async (req, res) => {
  const fields = req.body || {};
  const orderId = String(fields.custom || fields.invoice || '').trim();
  const order = orders.get(orderId);
  if (!order) {
    return res.status(404).send('INVALID');
  }

  const verifyPayload = new URLSearchParams({ cmd: '_notify-validate' });
  for (const [key, value] of Object.entries(fields)) {
    verifyPayload.append(key, String(value));
  }

  const verifyUrl = process.env.PAYPAL_IPN_VERIFY_URL
    || ((process.env.PAYPAL_MODE || 'live').toLowerCase() === 'sandbox'
      ? 'https://www.sandbox.paypal.com/cgi-bin/webscr'
      : 'https://ipnpb.paypal.com/cgi-bin/webscr');

  try {
    const verification = await fetch(verifyUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: verifyPayload,
      signal: AbortSignal.timeout(15000)
    });
    const verificationText = (await verification.text()).trim();
    if (!verification.ok || verificationText !== 'VERIFIED') {
      return res.status(400).send('INVALID');
    }

    if (String(fields.payment_status || '').toLowerCase() !== 'completed') {
      return res.status(200).send('OK');
    }
    if (String(fields.mc_currency || '').toUpperCase() !== 'KZT') {
      return res.status(400).send('INVALID');
    }
    if (Number(fields.mc_gross) !== order.total) {
      return res.status(400).send('INVALID');
    }

    order.status = 'paid';
    order.paidAt = order.paidAt || new Date().toISOString();
    await recordPaidOrderAnalytics(order);
    await deliverPaidOrder(order);
    return res.status(200).send('OK');
  } catch (error) {
    console.error('PayPal IPN processing failed:', error);
    return res.status(502).send('INVALID');
  }
});

app.get('/payment/paypal-success', (req, res) => {
  const order = orders.get(String(req.query.orderId || ''));
  res.type('html').send(`<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Проверка оплаты PayPal</title><body style="font:16px Arial,sans-serif;max-width:640px;margin:12vh auto;padding:24px;color:#172033"><h1>Проверяем оплату PayPal</h1><p>${order ? 'PayPal подтверждает платёж. Если перевод прошёл успешно, письмо со ссылкой на материал придёт на указанную почту.' : 'Заказ не найден. Проверьте почту или обратитесь в поддержку.'}</p><p><a href="/">Вернуться в магазин</a></p></body></html>`);
});

app.post('/api/payment/halyk-epay', async (req, res) => {
  const { orderId } = req.body || {};
  const order = orders.get(orderId);

  if (!order) {
    return res.status(404).json({ error: 'Заказ не найден.' });
  }

  if (order.total === 0) {
    return res.status(400).json({ error: 'Заказ бесплатный — оплата не требуется.' });
  }

  if (!isHalykConfigured()) {
    return res.status(503).json({
      error: 'Оплата не настроена: добавьте Client ID, Client Secret и Terminal ID Halyk ePay в переменные окружения сервера.'
    });
  }

  order.invoiceId = order.invoiceId || generateInvoiceId();
  const { terminalId } = getHalykCredentials();
  let auth;
  try {
    auth = await createHalykAccessToken(order, 'payment');
  } catch (error) {
    console.error('Halyk ePay payment token request failed:', error);
    return res.status(502).json({
      error: 'Банк не выдал токен для оплаты. Проверьте Client ID, Client Secret и Terminal ID Halyk ePay.'
    });
  }

  const paymentState = signOrderState(order, 'return');
  const successUrl = new URL('/payment/success', PUBLIC_BASE_URL);
  successUrl.searchParams.set('orderId', order.id);
  successUrl.searchParams.set('invoiceId', order.invoiceId);
  successUrl.searchParams.set('state', paymentState);
  const failureUrl = new URL('/payment/failure', PUBLIC_BASE_URL);
  failureUrl.searchParams.set('orderId', order.id);

  const paymentObject = {
    invoiceId: order.invoiceId,
    backLink: successUrl.toString(),
    failureBackLink: failureUrl.toString(),
    postLink: `${PUBLIC_BASE_URL}/api/payment/callback`,
    failurePostLink: `${PUBLIC_BASE_URL}/api/payment/callback`,
    language: 'rus',
    description: `Оплата заказа ${order.id}`.slice(0, 125),
    accountId: order.id,
    data: JSON.stringify({ orderId: order.id }),
    terminal: terminalId,
    amount: order.total,
    currency: 'KZT',
    email: order.email,
    phone: order.phone,
    auth
  };

  return res.json({
    ok: true,
    scriptUrl: HALYK_WIDGET_URL,
    paymentObject,
    orderId: order.id,
    amount: order.total,
    currency: 'KZT',
    demoMode: !HALYK_PRODUCTION
  });
});

app.post('/api/payment/callback', async (req, res) => {
  const invoiceId = String(req.body.invoiceId || req.body.invoiceID || req.body.invoice_id || '');
  const providedHash = String(req.body.secret_hash || req.body.secretHash || '');
  const order = [...orders.values()].find((candidate) => candidate.invoiceId === invoiceId);
  if (!order) {
    return res.status(404).json({ error: 'Заказ по номеру платежа не найден.' });
  }
  if (!safeEqual(signOrderState(order, 'callback'), providedHash)) {
    return res.status(401).json({ error: 'Подпись уведомления Halyk ePay не прошла проверку.' });
  }

  try {
    const result = await refreshOrderPayment(order);
    return res.json({ ok: true, invoiceId, status: result.state });
  } catch (error) {
    console.error('Halyk ePay callback processing failed:', error);
    return res.status(502).json({ error: 'Не удалось проверить платёж или отправить письмо. Банк может повторить уведомление.' });
  }
});

app.get('/api/order/:id', (req, res) => {
  const order = orders.get(req.params.id);
  if (!order) {
    return res.status(404).json({ error: 'Заказ не найден.' });
  }

  return res.json({
    order: {
      id: order.id,
      status: order.status,
      total: order.total,
      delivered: order.delivered,
      emailSentAt: order.emailSentAt
    }
  });
});

app.get('/api/order/:id/payment-status', async (req, res) => {
  const order = orders.get(req.params.id);
  if (!order) {
    return res.status(404).json({ error: 'Заказ не найден.' });
  }

  const { invoiceId, state } = req.query;
  if (
    invoiceId !== order.invoiceId ||
    !safeEqual(signOrderState(order, 'return'), String(state || ''))
  ) {
    return res.status(403).json({ error: 'Не удалось проверить ссылку возврата после оплаты.' });
  }

  try {
    const result = await refreshOrderPayment(order);
    return res.json({ orderId: order.id, status: result.state, delivered: result.delivered });
  } catch (error) {
    console.error('Halyk ePay return status check failed:', error);
    return res.status(502).json({ error: 'Не удалось подтвердить оплату. Письмо будет отправлено после подтверждения банка.' });
  }
});

app.get('/health', (req, res) => {
  res.json({ ok: true, name: 'timur-shorabekov-store' });
});

app.get('/payment/success', (req, res) => {
  res.type('html').send(`<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Проверка оплаты</title><body style="font:16px Arial,sans-serif;max-width:640px;margin:12vh auto;padding:24px;color:#172033"><h1>Проверяем оплату</h1><p id="payment-status">Банк подтвердит платёж, после чего мы отправим ссылку на материалы на вашу почту.</p><p><a href="/">Вернуться в магазин</a></p><script>const q=new URLSearchParams(location.search),orderId=q.get('orderId'),invoiceId=q.get('invoiceId'),state=q.get('state'),status=document.getElementById('payment-status');async function check(){if(!orderId||!invoiceId||!state){status.textContent='Не удалось определить заказ. Если вы оплатили, проверьте почту или обратитесь в поддержку.';return}try{const p=new URLSearchParams({invoiceId,state}),r=await fetch('/api/order/'+encodeURIComponent(orderId)+'/payment-status?'+p),d=await r.json();if(!r.ok)throw new Error(d.error);if(d.status==='paid'&&d.delivered){status.textContent='Оплата подтверждена. Письмо со ссылкой на материалы отправлено на вашу почту.';return}if(d.status==='failed'||d.status==='unpaid'){status.textContent='Банк не подтвердил оплату. Вернитесь в магазин и попробуйте ещё раз.';return}status.textContent='Платёж проверяется. Обновим статус автоматически; письмо придёт после подтверждения банка.';setTimeout(check,3000)}catch(e){status.textContent=e.message||'Пока не удалось проверить оплату. Обратитесь в поддержку, если деньги списались.'}}check()</script></body></html>`);
});

app.get('/payment/failure', (req, res) => {
  res.type('html').send(`<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Оплата не завершена</title><body style="font:16px Arial,sans-serif;max-width:640px;margin:12vh auto;padding:24px;color:#172033"><h1>Оплата не завершена</h1><p>Платёж не был подтверждён. Проверьте данные карты или попробуйте оформить заказ ещё раз.</p><p><a href="/#order">Вернуться к оформлению заказа</a></p></body></html>`);
});

app.use((req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

function startServer() {
  return app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

if (require.main === module) {
  startServer();
}

module.exports = {
  app,
  products,
  orders,
  startServer,
  buildAccessLinks,
  sendOrderEmail,
  buildDeliveryText,
  buildInclusionNotificationText,
  PAYPAL_PAYMENT_LINKS
};
