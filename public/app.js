const state = {
  products: [],
  cart: new Map()
};

const productList = document.getElementById('product-list');
const productSearch = document.getElementById('product-search');
const catalogResults = document.getElementById('catalog-results');
const filterButtons = document.querySelectorAll('.filter-button');
const selectedSummary = document.getElementById('selected-summary');
const cartCount = document.getElementById('cart-count');
const checkoutForm = document.getElementById('checkout-form');
const checkoutMessage = document.getElementById('checkout-message');
const submitButton = checkoutForm.querySelector('[type="submit"]');
const waOverlay = document.getElementById('waOverlay');
const waModal = waOverlay.querySelector('[role="dialog"]');
const waCloseButton = document.getElementById('waClose');
const priceFormatter = new Intl.NumberFormat('ru-KZ', {
  style: 'currency',
  currency: 'KZT',
  maximumFractionDigits: 0
});
let halykScriptPromise;
let activeFilter = 'all';
let searchQuery = '';

function getVisitorId() {
  const key = 'kaplya-visitor-id';
  try {
    let visitorId = localStorage.getItem(key);
    if (!visitorId) {
      visitorId = crypto.randomUUID();
      localStorage.setItem(key, visitorId);
    }
    return visitorId;
  } catch (error) {
    console.error('Не удалось сохранить идентификатор посетителя:', error);
    return crypto.randomUUID();
  }
}

function getCartItems() {
  return state.products
    .filter((product) => state.cart.has(product.id))
    .map((product) => ({ ...product, quantity: state.cart.get(product.id) }));
}

function displayPrice(price) {
  return price === 0 ? 'Бесплатно' : priceFormatter.format(price);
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

async function loadProducts() {
  try {
    const response = await fetch('/api/catalog');
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || 'Не удалось загрузить каталог.');
    }

    state.products = data.products || [];
    renderProducts();
    updateSummary();
    if (window.location.hash === '#product-book-inclusion') {
      const inclusionCard = document.getElementById('product-book-inclusion');
      if (inclusionCard) inclusionCard.scrollIntoView({ block: 'start' });
    }
  } catch (error) {
    productList.innerHTML = `<p class="checkout-message error">${escapeHtml(error.message || 'Не удалось загрузить каталог.')}</p>`;
  }
}

function renderProducts() {
  const searchTerms = searchQuery.split(/\s+/).filter(Boolean);
  const filteredProducts = state.products.filter((product) => {
    const matchesFilter = activeFilter === 'all' || product.category === activeFilter;
    const categoryTerms = product.category === 'book'
      ? 'книга практическое руководство'
      : product.category === 'service'
        ? 'услуга консультация'
        : 'бесплатное руководство';
    const searchableText = `${product.title} ${product.description} ${categoryTerms}`.toLocaleLowerCase('ru');
    return matchesFilter && searchTerms.every((term) => searchableText.includes(term));
  });

  catalogResults.textContent = `Найдено: ${filteredProducts.length}`;
  if (!filteredProducts.length) {
    productList.innerHTML = '<p class="empty-message catalog-empty">Ничего не найдено. Попробуйте изменить запрос или фильтр.</p>';
    return;
  }

  productList.innerHTML = filteredProducts
    .map((product) => {
      const quantity = state.cart.get(product.id) || 0;
      const categoryLabel = product.category === 'free'
        ? 'Бесплатное руководство'
        : product.category === 'service'
          ? 'Услуга'
          : 'Книга и практика';
      const coverLabel = product.category === 'service'
        ? 'Индивидуально'
        : product.category === 'free'
          ? 'Материал для чтения'
          : 'Практическое руководство';
      const safeId = escapeHtml(product.id);
      const safeTitle = escapeHtml(product.title);
      const safeDescription = escapeHtml(product.description).replace(/\n/g, '<br>');
      return `
        <article id="product-${safeId}" class="product-card ${quantity ? 'in-cart' : ''}">
          <div class="book-cover-wrap" aria-hidden="true">
            <div class="book-cover book-cover-${safeId}">
              <span class="cover-mark">Капля знаний</span>
              <span class="cover-title">${safeTitle}</span>
              <span class="cover-caption">${coverLabel}</span>
            </div>
          </div>
          <div class="product-content">
            <span class="badge">${categoryLabel}</span>
            <h3>${product.id === 'book-inclusion'
              ? `<a class="inclusion-test-link" href="/test/vklyuchenie" aria-label="Пройти тест «Где твой Термометр?» по книге Включение">${safeTitle}</a>`
              : safeTitle}</h3>
            <details class="product-description">
              <summary>О материале</summary>
              <p>${safeDescription}</p>
            </details>
          </div>
          <div class="product-meta">
            <strong>${displayPrice(product.price)}</strong>
            <button type="button" data-action="add" data-id="${safeId}" class="mini-btn">
              ${quantity ? `В корзине · ${quantity} шт.` : 'В корзину'}
            </button>
          </div>
        </article>
      `;
    })
    .join('');
}

productSearch.addEventListener('input', () => {
  searchQuery = productSearch.value.trim().toLocaleLowerCase('ru');
  renderProducts();
});

document.querySelector('.catalog-filters').addEventListener('click', (event) => {
  const button = event.target.closest('[data-filter]');
  if (!button) return;

  activeFilter = button.dataset.filter;
  filterButtons.forEach((filterButton) => {
    const isActive = filterButton === button;
    filterButton.classList.toggle('active', isActive);
    filterButton.setAttribute('aria-pressed', String(isActive));
  });
  renderProducts();
});

function updateSummary() {
  const items = getCartItems();
  const count = items.reduce((sum, item) => sum + item.quantity, 0);
  const total = items.reduce((sum, item) => sum + item.price * item.quantity, 0);

  cartCount.textContent = count;
  if (!items.length) {
    selectedSummary.innerHTML = '<p class="empty-message">Корзина пока пуста. Добавьте книги из каталога.</p>';
    selectedSummary.classList.add('empty');
    return;
  }

  selectedSummary.classList.remove('empty');
  selectedSummary.innerHTML = `
    <div class="summary-title">Товары в заказе</div>
    <div class="cart-items">
      ${items
        .map(
          (item) => `
            <div class="cart-item">
              <div class="cart-item-info">
                <strong>${escapeHtml(item.title)}</strong>
                <span>${displayPrice(item.price)} за шт.</span>
              </div>
              <div class="cart-item-controls" aria-label="Количество: ${escapeHtml(item.title)}">
                <button type="button" data-action="decrease" data-id="${escapeHtml(item.id)}" aria-label="Уменьшить количество: ${escapeHtml(item.title)}">−</button>
                <span>${item.quantity}</span>
                <button type="button" data-action="increase" data-id="${escapeHtml(item.id)}" aria-label="Увеличить количество: ${escapeHtml(item.title)}">+</button>
                <button type="button" data-action="remove" data-id="${escapeHtml(item.id)}" class="remove-item">Удалить</button>
              </div>
              <strong class="cart-item-total">${displayPrice(item.price * item.quantity)}</strong>
            </div>
          `
        )
        .join('')}
    </div>
    <div class="summary-total">
      <span>Итого</span>
      <strong>${priceFormatter.format(total)}</strong>
    </div>
  `;
}

function changeQuantity(productId, change) {
  const quantity = (state.cart.get(productId) || 0) + change;
  if (quantity <= 0) {
    state.cart.delete(productId);
  } else if (quantity <= 99) {
    state.cart.set(productId, quantity);
  }

  renderProducts();
  updateSummary();
}

function loadHalykWidget(scriptUrl) {
  if (window.halyk && typeof window.halyk.showPaymentWidget === 'function') {
    return Promise.resolve();
  }
  if (halykScriptPromise) return halykScriptPromise;

  halykScriptPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = scriptUrl;
    script.async = true;
    script.onload = () => {
      if (window.halyk && typeof window.halyk.showPaymentWidget === 'function') {
        resolve();
      } else {
        halykScriptPromise = null;
        reject(new Error('Не удалось загрузить платёжный виджет Halyk.'));
      }
    };
    script.onerror = () => {
      halykScriptPromise = null;
      reject(new Error('Не удалось подключиться к платёжному виджету Halyk.'));
    };
    document.head.appendChild(script);
  });

  return halykScriptPromise;
}

async function openHalykPayment(paymentData) {
  await loadHalykWidget(paymentData.scriptUrl);
  window.halyk.showPaymentWidget(paymentData.paymentObject, (result) => {
    if (result?.success) {
      window.location.assign(paymentData.paymentObject.backLink);
      return;
    }
    checkoutMessage.textContent = 'Оплата не завершена. Можно попробовать ещё раз.';
    checkoutMessage.classList.add('error');
  });
}

productList.addEventListener('click', (event) => {
  const button = event.target.closest('[data-action="add"]');
  if (button) {
    changeQuantity(button.dataset.id, 1);
  }
});

function closeReviews() {
  if (waOverlay.hidden) return;
  waOverlay.hidden = true;
  document.body.classList.remove('wa-open');
  document.querySelectorAll('.js-wa-open').forEach((button) => {
    if (button.dataset.wasFocused === 'true') {
      button.focus();
      delete button.dataset.wasFocused;
    }
  });
}

document.querySelectorAll('.js-wa-open').forEach((button) => {
  button.addEventListener('click', () => {
    waOverlay.hidden = false;
    document.body.classList.add('wa-open');
    button.dataset.wasFocused = 'true';
    waCloseButton.focus();
  });
});

waCloseButton.addEventListener('click', closeReviews);
waOverlay.addEventListener('click', (event) => {
  if (event.target === waOverlay) closeReviews();
});

waModal.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    event.preventDefault();
    closeReviews();
    return;
  }
  if (event.key !== 'Tab') return;

  const focusable = [...waModal.querySelectorAll('a[href], button:not([disabled]), [tabindex="0"]')];
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
});

selectedSummary.addEventListener('click', (event) => {
  const button = event.target.closest('[data-action]');
  if (!button) return;

  const { action, id } = button.dataset;
  if (action === 'increase') changeQuantity(id, 1);
  if (action === 'decrease') changeQuantity(id, -1);
  if (action === 'remove') changeQuantity(id, -(state.cart.get(id) || 0));
});

checkoutForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  checkoutMessage.textContent = '';
  checkoutMessage.classList.remove('error', 'success');

  const items = getCartItems();
  if (!items.length) {
    checkoutMessage.textContent = 'Добавьте хотя бы один товар в корзину.';
    checkoutMessage.classList.add('error');
    return;
  }

  const formData = new FormData(checkoutForm);
  const payload = {
    name: formData.get('name'),
    phone: formData.get('phone'),
    email: formData.get('email'),
    visitorId: getVisitorId(),
    items: items.map((item) => ({ id: item.id, quantity: item.quantity }))
  };
  const paymentMethod = formData.get('paymentMethod') || 'halyk';

  submitButton.disabled = true;
  submitButton.textContent = 'Подготовка заказа…';

  try {
    const response = await fetch('/api/create-order', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || 'Не удалось создать заказ.');
    }

    if (data.order.total === 0) {
      checkoutMessage.textContent = `Бесплатный заказ ${data.order.id} сформирован.`;
      checkoutMessage.classList.add('success');
      state.cart.clear();
      renderProducts();
      updateSummary();
      return;
    }

    const paymentEndpoint = paymentMethod === 'paypal'
      ? '/api/payment/paypal'
      : '/api/payment/halyk-epay';
    const paymentResponse = await fetch(paymentEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ orderId: data.order.id })
    });
    const payment = await paymentResponse.json();
    if (!paymentResponse.ok) {
      throw new Error(payment.error || 'Не удалось подготовить оплату.');
    }

    if (paymentMethod === 'paypal') {
      if (!payment.paymentUrl) throw new Error('Не удалось подготовить оплату PayPal.');
      window.location.assign(payment.paymentUrl);
      return;
    }

    await openHalykPayment(payment);
  } catch (error) {
    checkoutMessage.textContent = error.message || 'Ошибка оформления заказа.';
    checkoutMessage.classList.add('error');
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = 'Перейти к оплате';
  }
});

function trackVisit() {
  const page = window.location.pathname;
  const marker = `site-visit:${page}`;
  try {
    if (sessionStorage.getItem(marker)) return;
  } catch (error) {
    console.error('Не удалось проверить отметку посещения:', error);
  }

  const userAgent = navigator.userAgent;
  const device = /iPad|Tablet|PlayBook|Silk/i.test(userAgent)
    ? 'tablet'
    : /Mobi|Android|iPhone|iPod/i.test(userAgent)
      ? 'mobile'
      : 'desktop';
  const params = new URLSearchParams(window.location.search);

  fetch('/api/analytics/visit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      page,
      referrer: document.referrer,
      source: params.get('utm_source') || '',
      device
    })
  }).then((response) => {
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    try {
      sessionStorage.setItem(marker, '1');
    } catch (error) {
      console.error('Не удалось сохранить отметку посещения:', error);
    }
  }).catch((error) => console.error('Не удалось записать посещение сайта:', error));
}

trackVisit();
loadProducts();
