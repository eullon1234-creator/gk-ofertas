const DATA_URL = './data/ofertas.json';

// Cada anúncio vale por 24h a partir de criadoEm, depois some do site.
const OFFER_TTL_MS = 24 * 60 * 60 * 1000;

const STORE_SLUG_MAP = new Map([
  ['mercado livre', 'mercado-livre'],
  ['mercadolivre', 'mercado-livre'],
  ['shopee', 'shopee'],
  ['amazon', 'amazon'],
  ['magalu', 'magalu'],
  ['magazine luiza', 'magalu'],
  ['aliexpress', 'aliexpress'],
]);

const brlFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

const FALLBACK_IMAGE_SVG =
  'data:image/svg+xml;charset=UTF-8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600" fill="none">
      <rect width="600" height="600" fill="#182032"/>
      <circle cx="300" cy="260" r="78" fill="#232E47"/>
      <path d="M312 204l-54 74h38l-10 54 54-74h-38l10-54z" fill="#FF5A1F"/>
      <text x="300" y="395" text-anchor="middle" fill="#B7C2D6" font-family="sans-serif" font-size="26" font-weight="700">GK OFERTAS</text>
    </svg>`
  );

const state = {
  allOffers: [],
  category: 'Todas',
  store: 'Todas',
  sort: 'destaque',
  query: '',
  toastTimer: null,
};

const els = {
  topBar: document.querySelector('.top-bar'),
  searchInput: document.getElementById('searchInput'),
  categoryRail: document.getElementById('categoryRail'),
  storeFilter: document.getElementById('storeFilter'),
  sortOrder: document.getElementById('sortOrder'),
  offersGrid: document.getElementById('offersGrid'),
  emptyState: document.getElementById('emptyState'),
  resetFiltersBtn: document.getElementById('resetFiltersBtn'),
  topNotice: document.getElementById('topNotice'),
  updatedAtBadge: document.getElementById('updatedAtBadge'),
  totalFoundBadge: document.getElementById('totalFoundBadge'),
  liveCountLabel: document.getElementById('liveCountLabel'),
  dialog: document.getElementById('offerDialog'),
  closeDialogBtn: document.getElementById('closeDialogBtn'),
  dialogStore: document.getElementById('dialogStore'),
  dialogImage: document.getElementById('dialogImage'),
  dialogBadge: document.getElementById('dialogBadge'),
  dialogDiscount: document.getElementById('dialogDiscount'),
  dialogTitle: document.getElementById('dialogTitle'),
  dialogHook: document.getElementById('dialogHook'),
  dialogCopy: document.getElementById('dialogCopy'),
  dialogBenefitsWrap: document.getElementById('dialogBenefitsWrap'),
  dialogBenefits: document.getElementById('dialogBenefits'),
  dialogCouponBox: document.getElementById('dialogCouponBox'),
  dialogCouponCode: document.getElementById('dialogCouponCode'),
  dialogCopyBtn: document.getElementById('dialogCopyBtn'),
  dialogOldPrice: document.getElementById('dialogOldPrice'),
  dialogSavings: document.getElementById('dialogSavings'),
  dialogCurrentPrice: document.getElementById('dialogCurrentPrice'),
  dialogInstallment: document.getElementById('dialogInstallment'),
  dialogBuyLink: document.getElementById('dialogBuyLink'),
  dialogWhatsAppLink: document.getElementById('dialogWhatsAppLink'),
  toast: document.getElementById('toast'),
};

function sanitizeJsonText(rawText) {
  return rawText
    .replace(/^\uFEFF/, '')
    .replace(/,\s*([}\]])/g, '$1')
    .trim();
}

function toSafeNumber(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const cleaned = value.replace(/[^\d.,-]/g, '').replace(/\./g, '').replace(',', '.');
    const parsed = Number.parseFloat(cleaned);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function getSafeUrl(url) {
  if (typeof url !== 'string' || !url.trim()) return '#';
  try {
    const parsed = new URL(url.trim(), window.location.href);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.href;
    }
  } catch {
    return '#';
  }
  return '#';
}

function getStoreSlug(storeName) {
  const normalized = String(storeName || '').trim().toLowerCase();
  return STORE_SLUG_MAP.get(normalized) || 'outra';
}

function normalizeOffer(raw, index) {
  const precoAtual = toSafeNumber(raw.precoAtual) ?? 0;
  const precoAntigo = toSafeNumber(raw.precoAntigo);
  const hasRealDiscount = precoAntigo !== null && precoAtual > 0 && precoAntigo > precoAtual;
  const descontoPercentual = hasRealDiscount
    ? Math.round(((precoAntigo - precoAtual) / precoAntigo) * 100)
    : 0;
  const economia = hasRealDiscount ? precoAntigo - precoAtual : 0;

  return {
    id: String(raw.id || `oferta-${index + 1}`),
    destaque: Boolean(raw.destaque),
    selo: typeof raw.selo === 'string' ? raw.selo.trim() : '',
    loja: typeof raw.loja === 'string' && raw.loja.trim() ? raw.loja.trim() : 'Loja Parceira',
    categoria: typeof raw.categoria === 'string' && raw.categoria.trim() ? raw.categoria.trim() : 'Utilidades',
    titulo: typeof raw.titulo === 'string' && raw.titulo.trim() ? raw.titulo.trim() : 'Oferta Especial',
    chamada: typeof raw.chamada === 'string' ? raw.chamada.trim() : '',
    anuncio: typeof raw.anuncio === 'string' ? raw.anuncio.trim() : '',
    beneficios: Array.isArray(raw.beneficios)
      ? raw.beneficios.filter((item) => typeof item === 'string' && item.trim()).map((item) => item.trim())
      : [],
    precoAntigo: hasRealDiscount ? precoAntigo : null,
    precoAtual,
    descontoPercentual,
    economia,
    parcelamento: typeof raw.parcelamento === 'string' ? raw.parcelamento.trim() : '',
    cupom: typeof raw.cupom === 'string' ? raw.cupom.trim() : '',
    imagem: getSafeUrl(raw.imagem),
    link: getSafeUrl(raw.link),
    criadoEm: typeof raw.criadoEm === 'string' ? raw.criadoEm : '',
    expiraEm: (() => {
      // Se a oferta trouxer expiraEm próprio (ex.: campanha de 7 dias), respeita ele;
      // senão, vale 24h a partir de criadoEm.
      const custom = new Date(raw.expiraEm);
      if (typeof raw.expiraEm === 'string' && !Number.isNaN(custom.getTime())) return custom.toISOString();
      const date = new Date(raw.criadoEm);
      return Number.isNaN(date.getTime()) ? '' : new Date(date.getTime() + OFFER_TTL_MS).toISOString();
    })(),
    orderIndex: index,
  };
}

function getOfferExpiryMs(offer) {
  if (!offer.expiraEm) return null;
  const ms = new Date(offer.expiraEm).getTime();
  return Number.isNaN(ms) ? null : ms;
}

function isOfferExpired(offer) {
  const expiry = getOfferExpiryMs(offer);
  return expiry !== null && Date.now() >= expiry;
}

function formatRemaining(remaining) {
  if (remaining <= 0) return 'Oferta encerrada';
  const totalSeconds = Math.floor(remaining / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (n) => String(n).padStart(2, '0');
  if (days > 0) return `⏰ Termina em ${days}d ${hours}h ${pad(minutes)}m`;
  if (hours > 0) return `⏰ Termina em ${hours}h ${pad(minutes)}m ${pad(seconds)}s`;
  if (minutes > 0) return `⏰ Termina em ${minutes}m ${pad(seconds)}s`;
  return `⏰ Termina em ${seconds}s`;
}

function formatCountdown(offer) {
  const expiry = getOfferExpiryMs(offer);
  if (expiry === null) return '';
  return formatRemaining(expiry - Date.now());
}

function updateCountdowns() {
  let anyExpired = false;
  document.querySelectorAll('[data-expiry]').forEach((el) => {
    const expiry = Number(el.dataset.expiry);
    if (!expiry) return;
    const remaining = expiry - Date.now();
    if (remaining <= 0) {
      anyExpired = true;
      return;
    }
    el.textContent = formatRemaining(remaining);
  });
  if (anyExpired) renderOffers();
}

function formatRelativeDate(isoString) {
  if (!isoString) return 'Atualizado hoje';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return 'Atualizado hoje';

  const diffMinutes = Math.round((Date.now() - date.getTime()) / 60000);
  if (diffMinutes < 5) return 'Atualizado agora';
  if (diffMinutes < 60) return `Atualizado há ${diffMinutes} min`;

  return `Atualizado em ${date.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
  })} às ${date.toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  })}`;
}

function showToast(message) {
  if (!els.toast) return;
  els.toast.textContent = message;
  els.toast.hidden = false;
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => {
    els.toast.hidden = true;
  }, 3000);
}

async function copyCoupon(couponCode, buttonEl) {
  if (!couponCode) return;
  let copied = false;

  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(couponCode);
      copied = true;
    } catch {
      copied = false;
    }
  }

  if (!copied) {
    const temp = document.createElement('textarea');
    temp.value = couponCode;
    temp.setAttribute('readonly', '');
    temp.style.position = 'fixed';
    temp.style.opacity = '0';
    document.body.append(temp);
    temp.select();
    try {
      copied = document.execCommand('copy');
    } catch {
      copied = false;
    }
    temp.remove();
  }

  if (buttonEl) {
    const originalLabel = buttonEl.dataset.originalLabel || buttonEl.textContent;
    buttonEl.dataset.originalLabel = originalLabel;
    buttonEl.textContent = '✓ Copiado!';
    buttonEl.classList.add('is-copied');
    setTimeout(() => {
      buttonEl.textContent = originalLabel;
      buttonEl.classList.remove('is-copied');
    }, 2200);
  }

  showToast(
    copied
      ? `Cupom ${couponCode} copiado! Agora toque em "Pegar Oferta".`
      : `Use o cupom ${couponCode} no carrinho da loja.`
  );
}

function buildWhatsAppShareText(offer) {
  const lines = ['🔥 OFERTA GK OFERTAS', '', offer.titulo];
  if (offer.precoAntigo !== null) {
    lines.push(
      `💰 De ${brlFormatter.format(offer.precoAntigo)} por ${brlFormatter.format(offer.precoAtual)} (-${offer.descontoPercentual}%) na ${offer.loja}`
    );
  } else {
    lines.push(`💰 Por ${brlFormatter.format(offer.precoAtual)} na ${offer.loja}`);
  }
  if (offer.cupom) lines.push(`🎟️ Cupom: ${offer.cupom}`);
  lines.push('', `👉 ${offer.link}`, '', 'Via GK OFERTAS: https://tinyurl.com/gk-ofertas');
  return lines.join('\n');
}

function buildWhatsAppShareUrl(offer) {
  return `https://wa.me/?text=${encodeURIComponent(buildWhatsAppShareText(offer))}`;
}

function buildWhatsAppButton(offer) {
  const link = document.createElement('a');
  link.className = 'btn-whatsapp';
  link.href = buildWhatsAppShareUrl(offer);
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.textContent = '📲 Enviar no WhatsApp';
  return link;
}

function buildCopyCouponButton(offer) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'btn-coupon';
  btn.textContent = `🎟️ Copiar cupom ${offer.cupom}`;
  btn.addEventListener('click', () => copyCoupon(offer.cupom, btn));
  return btn;
}

function createBadge(text, className, storeSlug = '') {
  const span = document.createElement('span');
  span.className = `badge ${className}`;
  if (storeSlug) {
    span.dataset.store = storeSlug;
  }
  span.textContent = text;
  return span;
}

function buildCouponBox(couponCode) {
  const box = document.createElement('div');
  box.className = 'coupon-box';

  const info = document.createElement('div');
  info.className = 'coupon-box__info';

  const label = document.createElement('span');
  label.className = 'coupon-box__label';
  label.textContent = 'Cupom exclusivo';

  const code = document.createElement('code');
  code.className = 'coupon-box__code';
  code.textContent = couponCode;

  info.append(label, code);

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'btn-coupon';
  btn.textContent = 'Copiar Cupom';
  btn.addEventListener('click', () => copyCoupon(couponCode, btn));

  box.append(info, btn);
  return box;
}

function buildOfferCard(offer, index) {
  const article = document.createElement('article');
  article.className = 'offer-card';
  if (index === 0 && offer.destaque) {
    article.classList.add('offer-card--featured');
  }

  // Region 1: <img> directly as child (LCP high priority only for first image)
  if (offer.imagem && offer.imagem !== '#') {
    const img = document.createElement('img');
    img.src = offer.imagem;
    img.alt = offer.titulo;
    img.width = 600;
    img.height = 600;
    img.decoding = 'async';
    if (index === 0) {
      img.setAttribute('fetchpriority', 'high');
    } else {
      img.loading = 'lazy';
    }
    img.addEventListener('error', () => {
      if (img.src !== FALLBACK_IMAGE_SVG) {
        img.src = FALLBACK_IMAGE_SVG;
      }
    });
    article.append(img);
  }

  // Region 2: <header>
  const header = document.createElement('header');
  const badgesRow = document.createElement('div');
  badgesRow.className = 'card-badges';
  badgesRow.append(createBadge(offer.loja, 'badge--store', getStoreSlug(offer.loja)));

  if (offer.selo) {
    badgesRow.append(createBadge(offer.selo, 'badge--fire'));
  }
  if (offer.descontoPercentual > 0) {
    badgesRow.append(createBadge(`-${offer.descontoPercentual}% OFF`, 'badge--discount'));
  }
  if (getOfferExpiryMs(offer) !== null) {
    const timerBadge = createBadge(formatCountdown(offer), 'badge--discount');
    timerBadge.dataset.expiry = String(getOfferExpiryMs(offer));
    badgesRow.append(timerBadge);
  }

  const title = document.createElement('h3');
  title.className = 'offer-card__title';
  title.textContent = offer.titulo;

  header.append(badgesRow, title);
  article.append(header);

  // Region 3: <div> content container (pitch + price + optional coupon)
  const content = document.createElement('div');
  content.className = 'offer-card__content';

  if (offer.chamada || offer.anuncio) {
    const pitch = document.createElement('div');
    pitch.className = 'sales-pitch';

    if (offer.chamada) {
      const hook = document.createElement('p');
      hook.className = 'sales-pitch__hook';
      hook.textContent = offer.chamada;
      pitch.append(hook);
    }

    if (offer.anuncio) {
      const copy = document.createElement('p');
      copy.className = 'sales-pitch__copy';
      copy.textContent = offer.anuncio;
      pitch.append(copy);
    }

    content.append(pitch);
  }

  const priceBlock = document.createElement('div');
  priceBlock.className = 'price-block';

  if (offer.precoAntigo !== null) {
    const topRow = document.createElement('div');
    topRow.className = 'price-block__top';

    const oldPrice = document.createElement('s');
    oldPrice.className = 'price-old';
    oldPrice.textContent = `De ${brlFormatter.format(offer.precoAntigo)}`;

    const savings = document.createElement('span');
    savings.className = 'price-savings';
    savings.textContent = `Economize ${brlFormatter.format(offer.economia)}`;

    topRow.append(oldPrice, savings);
    priceBlock.append(topRow);
  }

  const currentPrice = document.createElement('p');
  currentPrice.className = 'price-current';
  currentPrice.textContent = brlFormatter.format(offer.precoAtual);
  priceBlock.append(currentPrice);

  if (offer.parcelamento) {
    const installment = document.createElement('p');
    installment.className = 'price-installment';
    installment.textContent = offer.parcelamento;
    priceBlock.append(installment);
  }

  content.append(priceBlock);

  if (offer.cupom) {
    content.append(buildCouponBox(offer.cupom));
  }

  article.append(content);

  // Region 4: <footer> independent actions
  const footer = document.createElement('footer');

  const detailsBtn = document.createElement('button');
  detailsBtn.type = 'button';
  detailsBtn.className = 'btn-details';
  detailsBtn.textContent = 'Ver detalhes';
  detailsBtn.addEventListener('click', () => openOfferDialog(offer));

  const buyLink = document.createElement('a');
  buyLink.className = 'btn-buy';
  buyLink.href = offer.link;
  buyLink.target = '_blank';
  buyLink.rel = 'noopener noreferrer sponsored';
  buyLink.textContent = 'Pegar Oferta →';

  footer.append(detailsBtn, buyLink);
  if (offer.cupom) footer.append(buildCopyCouponButton(offer));
  footer.append(buildWhatsAppButton(offer));
  article.append(footer);

  return article;
}

function openOfferDialog(offer) {
  if (!els.dialog) return;

  els.dialogStore.textContent = `${offer.loja} • ${offer.categoria}`;
  els.dialogImage.src = offer.imagem && offer.imagem !== '#' ? offer.imagem : FALLBACK_IMAGE_SVG;
  els.dialogImage.alt = offer.titulo;
  els.dialogImage.onerror = () => {
    if (els.dialogImage.src !== FALLBACK_IMAGE_SVG) {
      els.dialogImage.src = FALLBACK_IMAGE_SVG;
    }
  };

  els.dialogBadge.textContent = offer.selo;
  els.dialogBadge.hidden = !offer.selo;

  if (offer.descontoPercentual > 0) {
    els.dialogDiscount.textContent = `-${offer.descontoPercentual}% OFF`;
    els.dialogDiscount.hidden = false;
  } else {
    els.dialogDiscount.hidden = true;
  }

  els.dialogTitle.textContent = offer.titulo;
  els.dialogHook.textContent = offer.chamada;
  els.dialogHook.hidden = !offer.chamada;
  els.dialogCopy.textContent = offer.anuncio;
  els.dialogCopy.hidden = !offer.anuncio;

  els.dialogBenefits.replaceChildren();
  if (offer.beneficios.length > 0) {
    for (const benefit of offer.beneficios) {
      const li = document.createElement('li');
      li.textContent = benefit;
      els.dialogBenefits.append(li);
    }
    els.dialogBenefitsWrap.hidden = false;
  } else {
    els.dialogBenefitsWrap.hidden = true;
  }

  if (offer.cupom) {
    els.dialogCouponCode.textContent = offer.cupom;
    els.dialogCopyBtn.textContent = 'Copiar Cupom';
    els.dialogCopyBtn.classList.remove('is-copied');
    els.dialogCopyBtn.onclick = () => copyCoupon(offer.cupom, els.dialogCopyBtn);
    els.dialogCouponBox.hidden = false;
  } else {
    els.dialogCouponBox.hidden = true;
  }

  if (offer.precoAntigo !== null) {
    els.dialogOldPrice.textContent = `De ${brlFormatter.format(offer.precoAntigo)}`;
    els.dialogOldPrice.hidden = false;
    els.dialogSavings.textContent = `Economize ${brlFormatter.format(offer.economia)}`;
    els.dialogSavings.hidden = false;
  } else {
    els.dialogOldPrice.hidden = true;
    els.dialogSavings.hidden = true;
  }

  els.dialogCurrentPrice.textContent = brlFormatter.format(offer.precoAtual);
  els.dialogInstallment.textContent = offer.parcelamento;
  els.dialogInstallment.hidden = !offer.parcelamento;
  els.dialogBuyLink.href = offer.link;

  if (els.dialogWhatsAppLink) {
    els.dialogWhatsAppLink.href = buildWhatsAppShareUrl(offer);
  }

  els.dialog.showModal();
}

function getFilteredOffers() {
  const query = state.query.trim().toLowerCase();

  const filtered = state.allOffers.filter((offer) => {
    if (isOfferExpired(offer)) return false;
    const matchCategory = state.category === 'Todas' || offer.categoria === state.category;
    const matchStore = state.store === 'Todas' || offer.loja === state.store;
    if (!matchCategory || !matchStore) return false;

    if (!query) return true;
    const haystack = [
      offer.titulo,
      offer.chamada,
      offer.anuncio,
      offer.loja,
      offer.categoria,
      offer.cupom,
      offer.selo,
    ]
      .join(' ')
      .toLowerCase();

    return haystack.includes(query);
  });

  if (state.sort === 'desconto') {
    filtered.sort((a, b) => b.descontoPercentual - a.descontoPercentual || a.orderIndex - b.orderIndex);
  } else if (state.sort === 'menor-preco') {
    filtered.sort((a, b) => a.precoAtual - b.precoAtual || a.orderIndex - b.orderIndex);
  } else {
    filtered.sort((a, b) => Number(b.destaque) - Number(a.destaque) || a.orderIndex - b.orderIndex);
  }

  return filtered;
}

function renderOffers() {
  const offers = getFilteredOffers();
  els.offersGrid.setAttribute('aria-busy', 'false');

  if (offers.length === 0) {
    els.offersGrid.replaceChildren();
    els.emptyState.hidden = false;
  } else {
    els.emptyState.hidden = true;
    const fragment = document.createDocumentFragment();
    offers.forEach((offer, index) => {
      fragment.append(buildOfferCard(offer, index));
    });
    els.offersGrid.replaceChildren(fragment);
  }

  const label = offers.length === 1 ? '1 oferta ativa' : `${offers.length} ofertas ativas`;
  els.totalFoundBadge.textContent = label;
}

function populateStoreSelect(offers) {
  const stores = [...new Set(offers.map((offer) => offer.loja))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const fragment = document.createDocumentFragment();

  const allOption = document.createElement('option');
  allOption.value = 'Todas';
  allOption.textContent = 'Todas as lojas';
  fragment.append(allOption);

  for (const store of stores) {
    const option = document.createElement('option');
    option.value = store;
    option.textContent = store;
    fragment.append(option);
  }

  els.storeFilter.replaceChildren(fragment);
}

function syncCategoryButtons() {
  const buttons = els.categoryRail.querySelectorAll('.filter-chip');
  buttons.forEach((btn) => {
    const active = btn.dataset.category === state.category;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  });
}

function bindEvents() {
  els.searchInput.addEventListener('input', (event) => {
    state.query = event.target.value;
    renderOffers();
  });

  els.categoryRail.addEventListener('click', (event) => {
    const btn = event.target.closest('.filter-chip');
    if (!btn) return;
    state.category = btn.dataset.category || 'Todas';
    syncCategoryButtons();
    renderOffers();
  });

  els.storeFilter.addEventListener('change', (event) => {
    state.store = event.target.value;
    renderOffers();
  });

  els.sortOrder.addEventListener('change', (event) => {
    state.sort = event.target.value;
    renderOffers();
  });

  els.resetFiltersBtn.addEventListener('click', () => {
    state.category = 'Todas';
    state.store = 'Todas';
    state.sort = 'destaque';
    state.query = '';
    els.searchInput.value = '';
    els.storeFilter.value = 'Todas';
    els.sortOrder.value = 'destaque';
    syncCategoryButtons();
    renderOffers();
  });

  els.closeDialogBtn.addEventListener('click', () => els.dialog.close());

  // Fallback for browsers without <dialog closedby="any"> support (e.g. Safari)
  if (!('closedBy' in HTMLDialogElement.prototype)) {
    els.dialog.addEventListener('click', (event) => {
      if (event.target !== els.dialog) return;
      const rect = els.dialog.getBoundingClientRect();
      const isDialogContent =
        rect.top <= event.clientY &&
        event.clientY <= rect.top + rect.height &&
        rect.left <= event.clientX &&
        event.clientX <= rect.left + rect.width;
      if (isDialogContent) return;
      els.dialog.close();
    });
  }

  // Fallback for browsers without scroll-state container queries (Firefox/Safari)
  if (!CSS.supports('container-type', 'scroll-state') && els.topBar) {
    let lastY = window.scrollY;
    window.addEventListener(
      'scroll',
      () => {
        const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
        const y = Math.max(0, Math.min(window.scrollY, maxScroll));
        if (y === lastY) return;
        els.topBar.classList.toggle('is-hidden', y > lastY && y > els.topBar.offsetHeight);
        lastY = y;
      },
      { passive: true }
    );
  }
}

async function init() {
  bindEvents();

  try {
    const cacheBucket = Math.floor(Date.now() / 30000);
    const response = await fetch(`${DATA_URL}?v=${cacheBucket}`, { cache: 'no-store' });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const rawText = await response.text();
    const parsed = JSON.parse(sanitizeJsonText(rawText));
    const list = Array.isArray(parsed.ofertas) ? parsed.ofertas : [];

    state.allOffers = list.map((item, index) => normalizeOffer(item, index));

    if (typeof parsed.avisoTopo === 'string' && parsed.avisoTopo.trim()) {
      els.topNotice.textContent = parsed.avisoTopo.trim();
    }
    els.updatedAtBadge.textContent = formatRelativeDate(parsed.atualizadoEm);
    els.liveCountLabel.textContent = `${state.allOffers.length} ofertas`;

    populateStoreSelect(state.allOffers);
    renderOffers();
    setInterval(updateCountdowns, 1000);
  } catch (error) {
    console.error('Erro ao carregar ofertas:', error);
    els.offersGrid.setAttribute('aria-busy', 'false');
    els.offersGrid.replaceChildren();
    els.updatedAtBadge.textContent = 'Erro ao carregar catálogo';
    els.emptyState.hidden = false;
  }
}

/* PWA — registra o service worker e o banner "Instalar aplicativo". */
function setupPwa() {
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch((error) => {
        console.error('Falha ao registrar o service worker:', error);
      });
    });
  }

  const banner = document.getElementById('installBanner');
  const installBtn = document.getElementById('installAppBtn');
  const closeBtn = document.getElementById('installBannerClose');
  if (!banner || !installBtn || !closeBtn) return;

  let deferredPrompt = null;

  const hideBanner = () => {
    banner.hidden = true;
  };

  closeBtn.addEventListener('click', () => {
    try {
      localStorage.setItem('gk-install-dismissed', '1');
    } catch (error) {
      // Navegador sem acesso ao storage: só esconde desta vez.
    }
    hideBanner();
  });

  installBtn.addEventListener('click', async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    try {
      await deferredPrompt.userChoice;
    } catch (error) {
      // Usuário fechou o diálogo sem escolher: nada a fazer.
    }
    deferredPrompt = null;
    hideBanner();
  });

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredPrompt = event;
    let dismissed = false;
    try {
      dismissed = localStorage.getItem('gk-install-dismissed') === '1';
    } catch (error) {
      dismissed = false;
    }
    if (!dismissed) banner.hidden = false;
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    hideBanner();
  });
}

setupPwa();

init();
