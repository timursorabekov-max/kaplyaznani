const test = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");
const { createHmac } = require("node:crypto");

const appModule = require("../server");
const app = appModule.app || appModule;

async function withServer(run) {
  const server = app.listen(0);
  await once(server, "listening");
  try {
    await run(`http://127.0.0.1:${server.address().port}`);
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => {
        if (error) reject(error);
        else resolve();
      });
      console.error = () => {};
    });
  }
}

test("catalog endpoint returns current products and prices", async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/catalog`);
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.equal(data.products.length, 8);
    assert.equal(data.products.find((product) => product.id === "book-inclusion").price, 12000);
    assert.equal(data.products.find((product) => product.id === "consultation").price, 100000);
    assert.equal(data.products.find((product) => product.id === "consultation").category, "service");
    assert.equal(data.products.find((product) => product.id === "book-happy-woman").price, 4700);
    assert.equal(data.products.find((product) => product.id === "life-state-thermometer").price, 0);
    assert.equal(data.products.every((product) => !product.accessUrl), true);
  });
});

test("homepage includes accessible student review dialog", async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(baseUrl);
    assert.equal(response.status, 200);
    const page = await response.text();
    assert.match(page, /Отзывы учеников/);
    assert.match(page, /aria-modal="true"/);
    assert.match(page, /Пройти тест в Telegram/);
    assert.match(page, /Огромная благодарность за Ваш курс/);
    assert.match(page, /rel="canonical"/);
    assert.match(page, /geo.region" content="KZ-ALA"/);
    assert.match(page, /"productID":"book-simpler-life"/);
    assert.doesNotMatch(page, /DYNAMIC_PRODUCT_SCHEMA/);
    assert.ok(page.includes('href="https://vm.tiktok.com/ZMAeJRjQw/"'));
    assert.ok(page.includes('href="https://www.instagram.com/timur.shorabekov?igsh=cDlmeWJuMnFydHJj"'));
    assert.doesNotMatch(page, /href="\/vklyuchenie"/);
    const navigation = page.match(/<nav aria-label="Главная навигация">([\s\S]*?)<\/nav>/)[1];
    assert.doesNotMatch(navigation, />Включение</);
    const schemas = [...page.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
    assert.equal(schemas.length, 2);
    schemas.forEach((schema) => assert.doesNotThrow(() => JSON.parse(schema[1])));
    assert.deepEqual(JSON.parse(schemas[0][1])["@graph"][0].sameAs, [
      "https://vm.tiktok.com/ZMAeJRjQw/",
      "https://www.instagram.com/timur.shorabekov?igsh=cDlmeWJuMnFydHJj"
    ]);
  });
});

test("sitemap and robots expose public pages without listing private routes", async () => {
  await withServer(async (baseUrl) => {
    const sitemapResponse = await fetch(`${baseUrl}/sitemap.xml`);
    const sitemap = await sitemapResponse.text();
    assert.equal(sitemapResponse.status, 200);
    assert.match(sitemap, /<loc>https?:\/\/[^<]+\/<\/loc>/);
    assert.match(sitemap, /<loc>https?:\/\/[^<]+\/vklyuchenie<\/loc>/);
    assert.doesNotMatch(sitemap, /\/test\/vklyuchenie|\/admin|\/api/);

    const robotsResponse = await fetch(`${baseUrl}/robots.txt`);
    const robots = await robotsResponse.text();
    assert.equal(robotsResponse.status, 200);
    assert.match(robots, /Disallow: \/admin/);
    assert.match(robots, /Disallow: \/api/);
    assert.match(robots, /Sitemap: https:\/\/timurshorabekov\.kz\/sitemap\.xml/);
  });
});

test("thermometer test is available as a separate page", async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/test/vklyuchenie`);
    assert.equal(response.status, 200);
    assert.match(response.headers.get("cache-control"), /no-store/);
    assert.match(await response.text(), /Укажите ФИО/);
  });
});

test("thermometer result requires consent and stores only the scored summary", async () => {
  const envKeys = ["GOOGLE_MAILER_URL", "GOOGLE_MAILER_SECRET"];
  const originalEnv = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));
  const originalFetch = global.fetch;
  const testId = "94c85de0-73ce-4a2d-b3c5-b3565d30f9e3";
  const visitorId = "34c85de0-73ce-4a2d-b3c5-b3565d30f9e3";
  const sentRequests = [];
  Object.assign(process.env, {
    GOOGLE_MAILER_URL: "https://script.google.com/macros/s/test-deployment/exec",
    GOOGLE_MAILER_SECRET: "test-sheet-secret"
  });
  global.fetch = async (input, options = {}) => {
    if (String(input).startsWith("http://127.0.0.1:")) return originalFetch(input, options);
    const message = JSON.parse(options.body);
    sentRequests.push(message);
    return Response.json({ success: true });
  };

  try {
    await withServer(async (baseUrl) => {
      const request = {
        name: "Покупатель Тестовый",
        gender: "women",
        answers: Array(34).fill(8),
        testId,
        visitorId,
        consent: true
      };
      const denied = await fetch(`${baseUrl}/api/analytics/test-result`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...request, consent: false })
      });
      assert.equal(denied.status, 400);
      assert.equal(sentRequests.length, 0);

      const response = await fetch(`${baseUrl}/api/analytics/test-result`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(request)
      });
      assert.equal(response.status, 200);
      const data = await response.json();
      assert.equal(data.result.floor, "+3");
      assert.equal(data.result.zone, "Зелёная зона");
      assert.equal(data.result.average, 8);
      assert.equal(sentRequests[0].action, "recordTestResult");
      assert.deepEqual(sentRequests[0].testResult.ranges, { low: 0, mid: 0, high: 34, top: 0 });
      assert.equal("answers" in sentRequests[0].testResult, false);
      assert.equal(sentRequests[0].testResult.name, request.name);
    });
  } finally {
    global.fetch = originalFetch;
    for (const [key, value] of Object.entries(originalEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test("thermometer result explains when the Apps Script secret is missing", async () => {
  const envKeys = ["GOOGLE_MAILER_URL", "GOOGLE_MAILER_SECRET"];
  const originalEnv = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));
  const originalFetch = global.fetch;
  Object.assign(process.env, {
    GOOGLE_MAILER_URL: "https://script.google.com/macros/s/test-deployment/exec",
    GOOGLE_MAILER_SECRET: "test-sheet-secret"
  });
  global.fetch = async (input, options = {}) => {
    if (String(input).startsWith("http://127.0.0.1:")) return originalFetch(input, options);
    return Response.json({ success: false, error: "Mailer secret is not configured." });
  };

  try {
    await withServer(async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/analytics/test-result`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Покупатель Тестовый",
          gender: "women",
          answers: Array(34).fill(8),
          testId: "94c85de0-73ce-4a2d-b3c5-b3565d30f9e3",
          visitorId: "34c85de0-73ce-4a2d-b3c5-b3565d30f9e3",
          consent: true
        })
      });
      assert.equal(response.status, 502);
      const data = await response.json();
      assert.match(data.error, /MAILER_SECRET/);
      assert.match(data.error, /GOOGLE_MAILER_SECRET/);
    });
  } finally {
    global.fetch = originalFetch;
    for (const [key, value] of Object.entries(originalEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test("thermometer result explains when Render and Apps Script secrets do not match", async () => {
  const envKeys = ["GOOGLE_MAILER_URL", "GOOGLE_MAILER_SECRET"];
  const originalEnv = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));
  const originalFetch = global.fetch;
  Object.assign(process.env, {
    GOOGLE_MAILER_URL: "https://script.google.com/macros/s/test-deployment/exec",
    GOOGLE_MAILER_SECRET: "render-secret"
  });
  global.fetch = async (input, options = {}) => {
    if (String(input).startsWith("http://127.0.0.1:")) return originalFetch(input, options);
    return Response.json({ success: false, error: "Unauthorized." });
  };

  try {
    await withServer(async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/analytics/test-result`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Покупатель Тестовый",
          gender: "women",
          answers: Array(34).fill(8),
          testId: "94c85de0-73ce-4a2d-b3c5-b3565d30f9e3",
          visitorId: "34c85de0-73ce-4a2d-b3c5-b3565d30f9e3",
          consent: true
        })
      });
      assert.equal(response.status, 502);
      const data = await response.json();
      assert.match(data.error, /не совпадает/);
      assert.match(data.error, /GOOGLE_MAILER_SECRET/);
    });
  } finally {
    global.fetch = originalFetch;
    for (const [key, value] of Object.entries(originalEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test("checkout requires phone and calculates cart quantities from catalog prices", async () => {
  await withServer(async (baseUrl) => {
    const missingPhoneResponse = await fetch(`${baseUrl}/api/create-order`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Test Buyer",
        email: "buyer@example.com",
        items: [{ id: "book-simpler-life" }]
      })
    });
    assert.equal(missingPhoneResponse.status, 400);

    const response = await fetch(`${baseUrl}/api/create-order`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Test Buyer",
        email: "buyer@example.com",
        phone: "+77000000000",
        items: [{ id: "book-simpler-life", quantity: 2 }]
      })
    });
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.equal(data.order.total, 19800);
    assert.equal(data.order.items[0].quantity, 2);
  });
});

test("consultation order uses the listed price and has no PDF delivery link", async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/create-order`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Test Buyer",
        email: "buyer@example.com",
        phone: "+77000000000",
        items: [{ id: "consultation" }]
      })
    });
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.equal(data.order.total, 100000);
    assert.equal("accessLinks" in data.order, false);
  });
});

test("Inclusion checkout uses the restored catalog price", async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/create-order`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Test Buyer",
        email: "buyer@example.com",
        phone: "+77000000000",
        items: [{ id: "book-inclusion", quantity: 1 }]
      })
    });
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.equal(data.order.items[0].price, 12000);
    assert.equal(data.order.total, 12000);
    assert.equal(data.payment.amount, 12000);
  });
});

test("order response does not expose the purchased Drive download links", async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/create-order`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Test Buyer",
        email: "buyer@example.com",
        phone: "+77000000000",
        items: [{ id: "book-simpler-life" }]
      })
    });
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.equal(JSON.stringify(data).includes("drive.google.com"), false);
  });
});

test("email access links match the supplied Drive files", () => {
  const materials = [
    appModule.products.find((product) => product.id === "book-child-fears"),
    appModule.products.find((product) => product.id === "book-panic-anger"),
    appModule.products.find((product) => product.id === "life-state-thermometer"),
    appModule.products.find((product) => product.id === "book-simpler-life"),
    appModule.products.find((product) => product.id === "book-happy-woman"),
    appModule.products.find((product) => product.id === "book-your-enemy")
  ];
  const links = appModule.buildAccessLinks(materials);

  assert.deepEqual(links, [
    "https://drive.google.com/file/d/1qhy0hfRdeLGjxt10aS_ibO5VZ0hohK8p/view?usp=drive_link",
    "https://drive.google.com/file/d/1TpAnd_RgB6x4gemcK46WQW-aZ9k6HRB-/view?usp=drive_link",
    "https://drive.google.com/file/d/1xMtxZ2w3p_2EXg0H_jDH7hNmkxdKDDwe/view?usp=drive_link",
    "https://drive.google.com/file/d/1b4w7qtYAgj2tsdrojP1g0Nfa1mlCvLf2/view?usp=drive_link",
    "https://drive.google.com/file/d/1dvWPiQjtSVu6BZEzPWtKieOIsbQiuLkS/view?usp=drive_link",
    "https://drive.google.com/file/d/1RzTaARGxWeeJRea6-XvBNaxDMZDc-pce/view?usp=drive_link"
  ]);
  const emailText = appModule.buildDeliveryText({
    id: "TS-test-order",
    items: materials,
    total: materials.reduce((sum, product) => sum + product.price, 0),
    accessLinks: links
  });
  materials.forEach((product, index) => {
    assert.ok(emailText.includes(`- ${product.title}: ${links[index]}`));
  });
});

test("Inclusion order email contains a signed link to the private 40-day program", async () => {
  const originalSecret = process.env.BOOK_ACCESS_SECRET;
  const originalConsoleError = console.error;
  process.env.BOOK_ACCESS_SECRET = "test-book-access-secret";
  console.error = () => {};

  try {
    const orderId = "TS-test-inclusion-order";
    const inclusion = appModule.products.find((product) => product.id === "book-inclusion");
    const [accessLink] = appModule.buildAccessLinks([inclusion], orderId);
    const url = new URL(accessLink);
    assert.equal(url.pathname, "/program/vklyuchenie");
    assert.ok(url.searchParams.get("access"));

    const emailText = appModule.buildDeliveryText({
      id: orderId,
      items: [inclusion],
      total: 12000,
      accessLinks: [accessLink]
    });
    assert.ok(emailText.includes(accessLink));
    assert.ok(emailText.includes(`- ${inclusion.title}: ${accessLink}`));
    assert.equal(emailText.includes("ссылка на книгу «Включение» пока не настроена"), false);

    await withServer(async (baseUrl) => {
      const landing = await fetch(`${baseUrl}/vklyuchenie`);
      assert.equal(landing.status, 200);
      const landingPage = await landing.text();
      assert.match(landingPage, /40-дневная программа практик/);
      assert.match(landingPage, /\/#product-book-inclusion/);

      const denied = await fetch(`${baseUrl}/program/vklyuchenie`);
      assert.equal(denied.status, 403);

      const allowed = await fetch(`${baseUrl}/program/vklyuchenie?access=${encodeURIComponent(url.searchParams.get("access"))}`);
      assert.equal(allowed.status, 200);
      assert.match(allowed.headers.get("cache-control"), /no-store/);
      assert.match(await allowed.text(), /Программа/);
    });
  } finally {
    console.error = originalConsoleError;
    if (originalSecret === undefined) delete process.env.BOOK_ACCESS_SECRET;
    else process.env.BOOK_ACCESS_SECRET = originalSecret;
  }
});

test("Inclusion buyer receives the access link even if store notification fails", async () => {
  const envKeys = [
    "GOOGLE_MAILER_URL",
    "GOOGLE_MAILER_SECRET",
    "CONTACT_EMAIL",
    "STORE_NOTIFICATION_EMAIL"
  ];
  const originalEnv = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));
  const sentMessages = [];
  const originalFetch = global.fetch;
  const originalConsoleError = console.error;
  const loggedErrors = [];
  Object.assign(process.env, {
    GOOGLE_MAILER_URL: "https://script.google.com/macros/s/test-deployment/exec",
    GOOGLE_MAILER_SECRET: "test-mailer-secret",
    CONTACT_EMAIL: "support@example.com",
    STORE_NOTIFICATION_EMAIL: "timursorabekov@gmail.com"
  });
  global.fetch = async (url, options) => {
    assert.equal(url, process.env.GOOGLE_MAILER_URL);
    const message = JSON.parse(options.body);
    assert.equal(message.secret, "test-mailer-secret");
    sentMessages.push(message);
    if (message.to === process.env.STORE_NOTIFICATION_EMAIL) {
      return Response.json({ success: false, error: "simulated mail failure" }, { status: 503 });
    }
    return Response.json({ success: true });
  };
  console.error = (...args) => loggedErrors.push(args.join(" "));

  try {
    const inclusion = appModule.products.find((product) => product.id === "book-inclusion");
    const order = {
      id: "TS-paid-inclusion",
      name: "Покупатель Тестовый",
      phone: "+77001234567",
      email: "buyer@example.com",
      items: [{ ...inclusion, quantity: 1 }],
      total: inclusion.price,
      accessLinks: ["https://shop.example.com/program/vklyuchenie?access=signed-token"]
    };

    await appModule.sendOrderEmail(order);

    assert.equal(sentMessages.length, 2);
    assert.equal(sentMessages[0].to, "buyer@example.com");
    assert.match(sentMessages[0].text, /signed-token/);
    assert.match(sentMessages[0].html, /signed-token/);
    assert.equal(sentMessages[1].to, "timursorabekov@gmail.com");
    assert.match(sentMessages[1].subject, /Включение/);
    assert.match(sentMessages[1].text, /Покупатель Тестовый/);
    assert.match(sentMessages[1].text, /\+77001234567/);
    assert.match(sentMessages[1].text, /buyer@example\.com/);
    assert.match(sentMessages[1].text, /TS-paid-inclusion/);
    assert.equal(sentMessages[1].text.includes("signed-token"), false);
    assert.equal(order.inclusionOwnerNotifiedAt, undefined);
    assert.ok(order.customerEmailSentAt);
    assert.ok(loggedErrors.some((message) => message.includes("Store Inclusion notification email failed")));
  } finally {
    global.fetch = originalFetch;
    console.error = originalConsoleError;
    for (const [key, value] of Object.entries(originalEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test("program progress is sent to Sheets only with a valid access token", async () => {
  const envKeys = ["BOOK_ACCESS_SECRET", "GOOGLE_MAILER_URL", "GOOGLE_MAILER_SECRET"];
  const originalEnv = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));
  const originalFetch = global.fetch;
  const accessSecret = "test-program-secret";
  const orderId = "TS-progress-test";
  const signature = createHmac("sha256", accessSecret).update(`inclusion:${orderId}`).digest("hex");
  const access = `${orderId}.${signature}`;
  let sheetRequest;
  Object.assign(process.env, {
    BOOK_ACCESS_SECRET: accessSecret,
    GOOGLE_MAILER_URL: "https://script.google.com/macros/s/test-deployment/exec",
    GOOGLE_MAILER_SECRET: "test-sheet-secret"
  });
  global.fetch = async (input, options = {}) => {
    if (String(input).startsWith("http://127.0.0.1:")) return originalFetch(input, options);
    sheetRequest = JSON.parse(options.body);
    return Response.json({ success: true });
  };

  try {
    await withServer(async (baseUrl) => {
      const invalid = await fetch(`${baseUrl}/api/program/progress`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ access: "invalid", days: [{ day: 1, morning: 1, evening: 1 }] })
      });
      assert.equal(invalid.status, 403);

      const response = await fetch(`${baseUrl}/api/program/progress`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          access,
          days: [
            { day: 1, morning: -1, evening: 2, winsToday: "Сделал упражнение", burnText: "Личная заметка" },
            { day: 2, morning: 0, evening: 1, winsToday: "Вторая запись" }
          ]
        })
      });
      assert.equal(response.status, 200);
      assert.equal(sheetRequest.action, "saveProgress");
      assert.equal(sheetRequest.secret, "test-sheet-secret");
      assert.equal(sheetRequest.days[0].winsToday, "Сделал упражнение");
      assert.equal(sheetRequest.days.length, 2);
      assert.equal(sheetRequest.recordId.includes(orderId), false);
      assert.equal(JSON.stringify(sheetRequest).includes(access), false);
    });
  } finally {
    global.fetch = originalFetch;
    for (const [key, value] of Object.entries(originalEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test("analytics stores referrer host and device but never the full referrer URL", async () => {
  const envKeys = ["GOOGLE_MAILER_URL", "GOOGLE_MAILER_SECRET"];
  const originalEnv = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));
  const originalFetch = global.fetch;
  let sheetRequest;
  Object.assign(process.env, {
    GOOGLE_MAILER_URL: "https://script.google.com/macros/s/test-deployment/exec",
    GOOGLE_MAILER_SECRET: "test-sheet-secret"
  });
  global.fetch = async (input, options = {}) => {
    if (String(input).startsWith("http://127.0.0.1:")) return originalFetch(input, options);
    sheetRequest = JSON.parse(options.body);
    return Response.json({ success: true });
  };

  try {
    await withServer(async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/analytics/visit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          page: "/",
          referrer: "https://search.example/search?personal=query",
          source: "campaign",
          device: "mobile"
        })
      });
      assert.equal(response.status, 202);
      assert.equal(sheetRequest.action, "recordVisit");
      assert.deepEqual(sheetRequest.visit, {
        page: "/",
        referrer: "search.example",
        source: "campaign",
        device: "mobile"
      });
    });
  } finally {
    global.fetch = originalFetch;
    for (const [key, value] of Object.entries(originalEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test("traffic CRM requires the configured password", async () => {
  const envKeys = ["CRM_ADMIN_PASSWORD", "GOOGLE_MAILER_URL", "GOOGLE_MAILER_SECRET"];
  const originalEnv = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));
  const originalFetch = global.fetch;
  process.env.GOOGLE_MAILER_URL = "https://script.google.com/macros/s/test-deployment/exec";
  process.env.GOOGLE_MAILER_SECRET = "test-sheet-secret";
  process.env.CRM_ADMIN_PASSWORD = "crm-test-password";
  global.fetch = async (input, options = {}) => {
    if (String(input).startsWith("http://127.0.0.1:")) return originalFetch(input, options);
    const message = JSON.parse(options.body);
    assert.equal(message.action, "getAnalytics");
    return Response.json({
      success: true,
      analytics: {
        total: 7,
        days: { "2026-10-24": 7 },
        pages: { "/": 7 },
        sources: { direct: 7 },
        devices: { mobile: 7 },
        buyers: 2,
        paidOrders: 3,
        testCompletions: 4,
        testFloors: { "+2": 2, "-1": 2 }
      }
    });
  };
  try {
    await withServer(async (baseUrl) => {
      const denied = await fetch(`${baseUrl}/admin/traffic`);
      assert.equal(denied.status, 401);
      const deniedAnalytics = await fetch(`${baseUrl}/api/admin/analytics`);
      assert.equal(deniedAnalytics.status, 401);
      const authorization = `Basic ${Buffer.from("admin:crm-test-password").toString("base64")}`;
      const authorized = await fetch(`${baseUrl}/admin/traffic`, {
        headers: { Authorization: authorization }
      });
      assert.equal(authorized.status, 200);
      const trafficPage = await authorized.text();
      assert.match(trafficPage, /Статистика сайта/);
      assert.match(trafficPage, /Оплаченные заказы/);
      assert.match(trafficPage, /Уникальные браузеры/);
      const analytics = await fetch(`${baseUrl}/api/admin/analytics`, {
        headers: { Authorization: authorization }
      });
      assert.equal(analytics.status, 200);
      const analyticsData = (await analytics.json()).analytics;
      assert.equal(analyticsData.total, 7);
      assert.equal(analyticsData.buyers, 2);
      assert.equal(analyticsData.paidOrders, 3);
      assert.equal(analyticsData.testCompletions, 4);
      assert.deepEqual(analyticsData.testFloors, { "+2": 2, "-1": 2 });
    });
  } finally {
    global.fetch = originalFetch;
    for (const [key, value] of Object.entries(originalEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test("traffic CRM explains Apps Script analytics configuration errors", async () => {
  const envKeys = ["CRM_ADMIN_PASSWORD", "GOOGLE_MAILER_URL", "GOOGLE_MAILER_SECRET"];
  const originalEnv = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));
  const originalFetch = global.fetch;
  Object.assign(process.env, {
    CRM_ADMIN_PASSWORD: "crm-test-password",
    GOOGLE_MAILER_URL: "https://script.google.com/macros/s/test-deployment/exec",
    GOOGLE_MAILER_SECRET: "test-sheet-secret"
  });
  global.fetch = async (input, options = {}) => {
    if (String(input).startsWith("http://127.0.0.1:")) return originalFetch(input, options);
    return Response.json({ success: false, error: "Spreadsheet ID is not configured." });
  };

  try {
    await withServer(async (baseUrl) => {
      const authorization = `Basic ${Buffer.from("admin:crm-test-password").toString("base64")}`;
      const response = await fetch(`${baseUrl}/api/admin/analytics`, {
        headers: { Authorization: authorization }
      });
      assert.equal(response.status, 502);
      assert.match((await response.json()).error, /SPREADSHEET_ID/);
    });
  } finally {
    global.fetch = originalFetch;
    for (const [key, value] of Object.entries(originalEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test("CRM can create, edit, and archive Google Sheets catalog products", async () => {
  const envKeys = ["CRM_ADMIN_PASSWORD", "GOOGLE_MAILER_URL", "GOOGLE_MAILER_SECRET"];
  const originalEnv = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));
  const originalFetch = global.fetch;
  const originalProducts = appModule.products.map((product) => ({ ...product }));
  let sheetProducts = originalProducts.map((product) => ({ ...product }));
  Object.assign(process.env, {
    CRM_ADMIN_PASSWORD: "crm-test-password",
    GOOGLE_MAILER_URL: "https://script.google.com/macros/s/test-deployment/exec",
    GOOGLE_MAILER_SECRET: "test-sheet-secret"
  });
  global.fetch = async (input, options = {}) => {
    if (String(input).startsWith("http://127.0.0.1:")) return originalFetch(input, options);
    const request = JSON.parse(options.body);
    if (request.action === "getProducts") return Response.json({ success: true, products: sheetProducts });
    if (request.action === "saveProducts") {
      sheetProducts = request.products;
      return Response.json({ success: true });
    }
    throw new Error(`Unexpected Apps Script action: ${request.action}`);
  };

  try {
    await withServer(async (baseUrl) => {
      const authorization = `Basic ${Buffer.from("admin:crm-test-password").toString("base64")}`;
      const headers = { Authorization: authorization, "Content-Type": "application/json" };
      const payload = {
        id: "test-admin-product",
        title: "<img src=x onerror=alert(1)>",
        category: "book",
        price: 2500,
        description: "Test description",
        slug: "test-admin-product",
        accessUrl: "",
        active: true
      };
      const created = await fetch(`${baseUrl}/api/admin/products`, {
        method: "POST",
        headers,
        body: JSON.stringify(payload)
      });
      assert.equal(created.status, 201);

      const updated = await fetch(`${baseUrl}/api/admin/products/${payload.id}`, {
        method: "PUT",
        headers,
        body: JSON.stringify({ ...payload, title: "Updated test product", price: 3500 })
      });
      assert.equal(updated.status, 200);
      assert.equal((await updated.json()).product.price, 3500);

      const catalog = await fetch(`${baseUrl}/api/catalog`);
      const catalogProducts = (await catalog.json()).products;
      assert.equal(catalogProducts.find((product) => product.id === payload.id).price, 3500);

      const archived = await fetch(`${baseUrl}/api/admin/products/${payload.id}`, {
        method: "DELETE",
        headers: { Authorization: authorization }
      });
      assert.equal(archived.status, 200);
      const publicCatalog = await fetch(`${baseUrl}/api/catalog`);
      assert.equal((await publicCatalog.json()).products.some((product) => product.id === payload.id), false);

      const homepage = await fetch(baseUrl);
      assert.doesNotMatch(await homepage.text(), /<img src=x onerror=alert\(1\)>/);
    });
  } finally {
    appModule.products.splice(0, appModule.products.length, ...originalProducts);
    global.fetch = originalFetch;
    for (const [key, value] of Object.entries(originalEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test("CRM email test sends through the configured Google Apps Script", async () => {
  const envKeys = ["CRM_ADMIN_PASSWORD", "GOOGLE_MAILER_URL", "GOOGLE_MAILER_SECRET"];
  const originalEnv = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));
  const originalFetch = global.fetch;
  let mailRequest;
  Object.assign(process.env, {
    CRM_ADMIN_PASSWORD: "crm-test-password",
    GOOGLE_MAILER_URL: "https://script.google.com/macros/s/test-deployment/exec",
    GOOGLE_MAILER_SECRET: "test-sheet-secret"
  });
  global.fetch = async (input, options = {}) => {
    if (String(input).startsWith("http://127.0.0.1:")) return originalFetch(input, options);
    mailRequest = JSON.parse(options.body);
    return Response.json({ success: true });
  };

  try {
    await withServer(async (baseUrl) => {
      const authorization = `Basic ${Buffer.from("admin:crm-test-password").toString("base64")}`;
      const response = await fetch(`${baseUrl}/api/admin/email-test`, {
        method: "POST",
        headers: { Authorization: authorization, "Content-Type": "application/json" },
        body: JSON.stringify({ to: "buyer@example.com" })
      });
      assert.equal(response.status, 200);
      assert.equal((await response.json()).ok, true);
      assert.equal(mailRequest.action, "sendEmail");
      assert.equal(mailRequest.to, "buyer@example.com");
    });
  } finally {
    global.fetch = originalFetch;
    for (const [key, value] of Object.entries(originalEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test("PayPal payment link matches the product and verified IPN delivers it", async () => {
  const envKeys = [
    "PAYPAL_MODE",
    "PAYPAL_IPN_VERIFY_URL",
    "GOOGLE_MAILER_URL",
    "GOOGLE_MAILER_SECRET"
  ];
  const originalEnv = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));
  const originalFetch = global.fetch;
  const originalConsoleError = console.error;
  const mailerRequests = [];
  Object.assign(process.env, {
    PAYPAL_MODE: "sandbox",
    PAYPAL_IPN_VERIFY_URL: "https://www.sandbox.paypal.com/cgi-bin/webscr",
    GOOGLE_MAILER_URL: "https://script.google.com/macros/s/test-paypal/exec",
    GOOGLE_MAILER_SECRET: "test-paypal-secret"
  });
  console.error = () => {};
  global.fetch = async (input, options = {}) => {
    const url = String(input);
    if (url.startsWith("http://127.0.0.1:")) return originalFetch(input, options);
    if (url === "https://www.sandbox.paypal.com/cgi-bin/webscr") {
      return new Response("VERIFIED", { status: 200 });
    }
    if (options.body) mailerRequests.push(JSON.parse(options.body));
    return Response.json({ success: true });
  };

  try {
    await withServer(async (baseUrl) => {
      const createResponse = await fetch(`${baseUrl}/api/create-order`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "PayPal Buyer",
          email: "paypal@example.com",
          phone: "+77000000000",
          items: [{ id: "book-happy-woman" }]
        })
      });
      const { order } = await createResponse.json();
      const paypalResponse = await fetch(`${baseUrl}/api/payment/paypal`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId: order.id })
      });
      assert.equal(paypalResponse.status, 200);
      const paypal = await paypalResponse.json();
      assert.equal(paypal.paymentUrl.startsWith(appModule.PAYPAL_PAYMENT_LINKS["book-happy-woman"]), true);
      assert.ok(paypal.paymentUrl.includes(`invoice=${encodeURIComponent(order.id)}`));

      const ipnResponse = await fetch(`${baseUrl}/api/payment/paypal/ipn`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          custom: order.id,
          payment_status: "Completed",
          mc_gross: "4700",
          mc_currency: "KZT"
        })
      });
      assert.equal(ipnResponse.status, 200);
      assert.equal((await ipnResponse.text()), "OK");
      assert.equal(appModule.orders.get(order.id).status, "paid");
      assert.equal(appModule.orders.get(order.id).delivered, true);
      const deliveryEmail = mailerRequests.find((message) => message.to === "paypal@example.com");
      assert.ok(deliveryEmail);
      assert.match(deliveryEmail.text, /70 способов стать счастливой женщиной/);
      assert.match(deliveryEmail.text, /drive\.google\.com\/file\/d\/1dvWPiQjtSVu6BZEzPWtKieOIsbQiuLkS\/view/);
    });
  } finally {
    global.fetch = originalFetch;
    console.error = originalConsoleError;
    for (const [key, value] of Object.entries(originalEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test("confirmed Halyk payments deliver all purchased materials and record buyers once", async () => {
  const envKeys = [
    "HALYK_EPAY_CLIENT_ID",
    "HALYK_EPAY_CLIENT_SECRET",
    "HALYK_EPAY_TERMINAL_ID",
    "GOOGLE_MAILER_URL",
    "GOOGLE_MAILER_SECRET",
    "STORE_NOTIFICATION_EMAIL"
  ];
  const originalEnv = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));
  const originalFetch = global.fetch;
  const originalConsoleError = console.error;
  const visitorId = "34c85de0-73ce-4a2d-b3c5-b3565d30f9e3";
  const mailerRequests = [];
  let paymentTokenRequest;
  Object.assign(process.env, {
    HALYK_EPAY_CLIENT_ID: "test-client",
    HALYK_EPAY_CLIENT_SECRET: "test-client-secret",
    HALYK_EPAY_TERMINAL_ID: "test-terminal",
    GOOGLE_MAILER_URL: "https://script.google.com/macros/s/test-deployment/exec",
    GOOGLE_MAILER_SECRET: "test-sheet-secret",
    STORE_NOTIFICATION_EMAIL: "store@example.com"
  });
  console.error = () => {};
  global.fetch = async (input, options = {}) => {
    const url = String(input);
    if (url.startsWith("http://127.0.0.1:")) return originalFetch(input, options);
    if (url.endsWith("/oauth2/token")) {
      const params = new URLSearchParams(options.body);
      if (params.get("scope") === "payment") paymentTokenRequest = params;
      return Response.json({ access_token: "test-access-token" });
    }
    if (url.includes("/check-status/payment/transaction/")) {
      return Response.json({
        resultCode: "100",
        transaction: {
          invoiceID: decodeURIComponent(url.split("/").pop()),
          amount: 21900,
          currency: "KZT",
          terminalID: "test-terminal",
          statusName: "CHARGE"
        }
      });
    }
    const message = JSON.parse(options.body);
    mailerRequests.push(message);
    return Response.json({ success: true });
  };

  try {
    await withServer(async (baseUrl) => {
      const createResponse = await fetch(`${baseUrl}/api/create-order`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Test Buyer",
          email: "buyer@example.com",
          phone: "+77000000000",
          visitorId,
          items: [
            { id: "book-simpler-life" },
            { id: "book-inclusion" }
          ]
        })
      });
      const { order } = await createResponse.json();
      const paymentResponse = await fetch(`${baseUrl}/api/payment/halyk-epay`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId: order.id })
      });
      assert.equal(paymentResponse.status, 200);
      const payment = await paymentResponse.json();

      const callback = () => fetch(`${baseUrl}/api/payment/callback`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          invoiceId: payment.paymentObject.invoiceId,
          secret_hash: paymentTokenRequest.get("secret_hash")
        })
      });
      assert.equal((await callback()).status, 200);
      assert.equal((await callback()).status, 200);

      const recordedPurchases = mailerRequests.filter((message) => message.action === "recordPurchase");
      assert.equal(recordedPurchases.length, 1);
      assert.equal(recordedPurchases[0].purchase.orderId, order.id);
      assert.equal(recordedPurchases[0].purchase.visitorId, visitorId);
      assert.equal(recordedPurchases[0].purchase.total, 21900);
      assert.deepEqual(recordedPurchases[0].purchase.items, [
        { id: "book-simpler-life", quantity: 1 },
        { id: "book-inclusion", quantity: 1 }
      ]);
      assert.equal(appModule.orders.get(order.id).status, "paid");
      assert.equal(appModule.orders.get(order.id).delivered, true);
      const deliveryEmail = mailerRequests.find((message) => message.to === "buyer@example.com");
      assert.ok(deliveryEmail);
      assert.match(deliveryEmail.text, /https:\/\/drive\.google\.com\/file\/d\/1b4w7qtYAgj2tsdrojP1g0Nfa1mlCvLf2\/view/);
      assert.match(deliveryEmail.html, /https:\/\/drive\.google\.com\/file\/d\/1b4w7qtYAgj2tsdrojP1g0Nfa1mlCvLf2\/view/);
      assert.match(deliveryEmail.text, /- Когда жизнь проще простого: https:\/\/drive\.google\.com/);
      assert.match(deliveryEmail.html, /<strong>Когда жизнь проще простого:<\/strong>/);
      const inclusionLink = deliveryEmail.text.match(/https?:\/\/\S+\/program\/vklyuchenie\?access=\S+/)?.[0];
      assert.ok(inclusionLink);
      assert.ok(deliveryEmail.text.includes(`- Включение: ${inclusionLink}`));
      assert.ok(deliveryEmail.html.includes(`<strong>Включение:</strong> <a href="${inclusionLink}">`));
      const inclusionUrl = new URL(inclusionLink);
      assert.equal(inclusionUrl.pathname, "/program/vklyuchenie");
      const inclusionPage = await fetch(`${baseUrl}${inclusionUrl.pathname}${inclusionUrl.search}`);
      assert.equal(inclusionPage.status, 200);
    });
  } finally {
    global.fetch = originalFetch;
    console.error = originalConsoleError;
    for (const [key, value] of Object.entries(originalEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test("Halyk payment session requests an OAuth token and returns widget parameters", async () => {
  const originalEnv = {
    clientId: process.env.HALYK_EPAY_CLIENT_ID,
    clientSecret: process.env.HALYK_EPAY_CLIENT_SECRET,
    terminalId: process.env.HALYK_EPAY_TERMINAL_ID,
    googleMailerUrl: process.env.GOOGLE_MAILER_URL,
    googleMailerSecret: process.env.GOOGLE_MAILER_SECRET
  };
  Object.assign(process.env, {
    HALYK_EPAY_CLIENT_ID: "test-client",
    HALYK_EPAY_CLIENT_SECRET: "test-client-secret",
    HALYK_EPAY_TERMINAL_ID: "test-terminal",
    GOOGLE_MAILER_URL: "",
    GOOGLE_MAILER_SECRET: ""
  });

  const originalFetch = global.fetch;
  const originalConsoleError = console.error;
  let paymentTokenRequest;
  let statusTokenRequest = false;
  console.error = () => {};
  try {
    global.fetch = async (input, options = {}) => {
      const url = String(input);
      if (url.endsWith("/oauth2/token")) {
        const params = new URLSearchParams(options.body);
        if (params.get("scope") === "payment") {
          paymentTokenRequest = params;
          return Response.json({ access_token: "short-lived-test-token", token_type: "Bearer" });
        }
        statusTokenRequest = true;
        return Response.json({ access_token: "status-test-token", token_type: "Bearer" });
      }
      if (url.includes("/check-status/payment/transaction/")) {
        return Response.json({
          resultCode: "100",
          transaction: {
            invoiceID: decodeURIComponent(url.split("/").pop()),
            amount: 12000,
            currency: "KZT",
            terminalID: "test-terminal",
            statusName: "CHARGE"
          }
        });
      }
      return originalFetch(input, options);
    };

    await withServer(async (baseUrl) => {
      const createResponse = await fetch(`${baseUrl}/api/create-order`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Test Buyer",
          email: "buyer@example.com",
          phone: "+77000000000",
          items: [{ id: "book-inclusion" }]
        })
      });
      const { order } = await createResponse.json();
      const response = await fetch(`${baseUrl}/api/payment/halyk-epay`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId: order.id })
      });
      assert.equal(response.status, 200);
      const data = await response.json();
      assert.match(data.scriptUrl, /\/payform\/payment-api\.js$/);
      assert.equal(data.paymentObject.amount, 12000);
      assert.equal(data.paymentObject.currency, "KZT");
      assert.equal(data.paymentObject.terminal, "test-terminal");
      assert.equal(data.paymentObject.auth.access_token, "short-lived-test-token");
      assert.match(data.paymentObject.invoiceId, /^\d{15}$/);
      assert.match(data.paymentObject.backLink, /\/payment\/success\?/);
      assert.match(data.paymentObject.postLink, /\/api\/payment\/callback$/);
      assert.equal(JSON.stringify(data).includes("test-client-secret"), false);
      assert.equal(paymentTokenRequest.get("client_id"), "test-client");
      assert.equal(paymentTokenRequest.get("client_secret"), "test-client-secret");
      assert.equal(paymentTokenRequest.get("amount"), "12000");
      assert.ok(paymentTokenRequest.get("secret_hash"));

      const invalidCallback = await fetch(`${baseUrl}/api/payment/callback`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ invoiceId: data.paymentObject.invoiceId, secret_hash: "invalid" })
      });
      assert.equal(invalidCallback.status, 401);
      assert.equal(statusTokenRequest, false);

      const storedOrder = appModule.orders.get(data.orderId);
      const validCallback = await fetch(`${baseUrl}/api/payment/callback`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          invoiceId: storedOrder.invoiceId,
          secret_hash: paymentTokenRequest.get("secret_hash")
        })
      });
      assert.equal(validCallback.status, 502);
      assert.equal(statusTokenRequest, true);
      assert.equal(storedOrder.status, "paid_pending_email");
      assert.equal(storedOrder.delivered, false);
    });
  } finally {
    global.fetch = originalFetch;
    console.error = originalConsoleError;
    for (const [key, value] of Object.entries({
      HALYK_EPAY_CLIENT_ID: originalEnv.clientId,
      HALYK_EPAY_CLIENT_SECRET: originalEnv.clientSecret,
      HALYK_EPAY_TERMINAL_ID: originalEnv.terminalId,
      GOOGLE_MAILER_URL: originalEnv.googleMailerUrl,
      GOOGLE_MAILER_SECRET: originalEnv.googleMailerSecret
    })) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});
