const DATA_URL = './data/ofertas.json';
const PAGE_SIZE = 12;

// Sem expiraEm explícito, cada anúncio vale por 72h (3 dias) a partir de criadoEm.
const OFFER_TTL_MS = 72 * 60 * 60 * 1000;

// --- OneSignal (notificação push) ---
// Cole aqui o App ID do OneSignal (conta grátis) quando criar o app Web Push.
// Veja o passo a passo em ONESIGNAL_SETUP.md na raiz do repositório.
// Enquanto estiver vazio (''), a push fica DESATIVADA e o site funciona normal.
const ONESIGNAL_APP_ID = '7a84a490-dd00-4709-967f-16754fc8b164';

// Link curto oficial do app, usado no botão "Compartilhar o app".
const APP_SHARE_URL = 'https://tinyurl.com/gk-ofertas';

// Chaves do localStorage (tudo 100% local, neste aparelho).
const FAVORITES_KEY = 'gk-favoritos'; // lista de ids de ofertas favoritadas
const SEEN_PRICES_KEY = 'gk-precos-vistos'; // { id: ultimo precoAtual visto }
const CLICKS_KEY = 'gk-cliques'; // { id: nº de cliques em "Comprar" }
const LAYOUT_KEY = 'gk-layout-mode'; // 'normal' | 'compacto' ('completo', nome antigo, vira 'normal')
const LAST_VISIT_KEY = 'gk-ultima-visita'; // timestamp (ms) da última vez que o app foi aberto
// Guarda, só nesta aba, a "última visita" de referência: assim o selo "Nova"
// não some ao recarregar a página no meio da mesma sessão.
const VISIT_BASE_SESSION_KEY = 'gk-visita-base';

// Filtros refletidos na URL (?cat=...&loja=...&q=...&ordem=...).
const URL_PARAMS = { category: 'cat', store: 'loja', query: 'q', sort: 'ordem' };
const VALID_SORTS = new Set(['destaque', 'recentes', 'desconto', 'menor-preco']);

const STORE_SLUG_MAP = new Map([
  ['mercado livre', 'mercado-livre'],
  ['mercadolivre', 'mercado-livre'],
  ['shopee', 'shopee'],
  ['amazon', 'amazon'],
  ['magalu', 'magalu'],
  ['magazine luiza', 'magalu'],
  ['aliexpress', 'aliexpress'],
  ['shein', 'shein'],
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

function getSavedLayout() {
  try {
    const saved = localStorage.getItem(LAYOUT_KEY);
    if (saved === 'compacto') return 'compacto';
    return 'normal'; // 'completo' (nome antigo) também vira 'normal'
  } catch {
    return 'normal';
  }
}

const state = {
  allOffers: [],
  category: 'Todas',
  store: 'Todas',
  sort: 'destaque',
  query: '',
  categoryQuery: '',
  activeView: 'catalog',
  layout: getSavedLayout(),
  visibleCount: PAGE_SIZE,
  lastVisitMs: 0, // 0 = primeira visita (nenhuma oferta é marcada como "Nova")
  toastTimer: null,
};

const els = {
  topBar: document.querySelector('.top-bar'),
  brandLink: document.querySelector('.brand'),
  searchInput: document.getElementById('searchInput'),
  catalogView: document.getElementById('catalogView'),
  categoriesView: document.getElementById('categoriesView'),
  categoriesSummary: document.getElementById('categoriesSummary'),
  categorySearchInput: document.getElementById('categorySearchInput'),
  categoriesStoresSection: document.getElementById('categoriesStoresSection'),
  categoriesStoreList: document.getElementById('categoriesStoreList'),
  categoriesDeptSection: document.getElementById('categoriesDeptSection'),
  categoriesDeptList: document.getElementById('categoriesDeptList'),
  categoriesEmptyState: document.getElementById('categoriesEmptyState'),
  categoryRail: document.getElementById('categoryRail'),
  storeFilter: document.getElementById('storeFilter'),
  sortOrder: document.getElementById('sortOrder'),
  activeFilterBar: document.getElementById('activeFilterBar'),
  activeFilterTags: document.getElementById('activeFilterTags'),
  clearFilterChipBtn: document.getElementById('clearFilterChipBtn'),
  layoutToggle: document.getElementById('layoutToggle'),
  offersGrid: document.getElementById('offersGrid'),
  loadMoreWrap: document.getElementById('loadMoreWrap'),
  loadMoreInfo: document.getElementById('loadMoreInfo'),
  loadMoreBtn: document.getElementById('loadMoreBtn'),
  backToTopBtn: document.getElementById('backToTopBtn'),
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
  dialogFavBtn: document.getElementById('dialogFavBtn'),
  shareAppBtn: document.getElementById('shareAppBtn'),
  shareAppBtnFooter: document.getElementById('shareAppBtnFooter'),
  topClickedSection: document.getElementById('topClickedSection'),
  topClickedList: document.getElementById('topClickedList'),
  navHomeBtn: document.getElementById('navHomeBtn'),
  navFavBtn: document.getElementById('navFavBtn'),
  navCatBtn: document.getElementById('navCatBtn'),
  navAlertsBtn: document.getElementById('navAlertsBtn'),
  toast: document.getElementById('toast'),
};

function sanitizeJsonText(rawText) {
  return rawText
    .replace(/^\uFEFF/, '')
    .replace(/,\s*([}\]])/g, '$1')
    .trim();
}

function normalizeSearchText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function toSafeNumber(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const cleaned = value.replace(/[^\d.,-]/g, '');
    if (!cleaned) return null;
    let normalized = cleaned;
    if (cleaned.includes(',')) {
      normalized = cleaned.replace(/\./g, '').replace(',', '.');
    } else if ((cleaned.match(/\./g) || []).length > 1) {
      normalized = cleaned.replace(/\./g, '');
    }
    const parsed = Number.parseFloat(normalized);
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
    criadoEmMs: (() => {
      const ms = Date.parse(typeof raw.criadoEm === 'string' ? raw.criadoEm : '');
      return Number.isNaN(ms) ? 0 : ms;
    })(),
    expiraEm: (() => {
      // Se a oferta trouxer expiraEm próprio (ex.: campanha de 7 dias), respeita ele;
      // senão, vale 72h (3 dias) a partir de criadoEm.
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

function getActiveOffers() {
  return state.allOffers.filter((offer) => !isOfferExpired(offer));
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
  if (anyExpired) {
    const activeOffers = getActiveOffers();
    els.liveCountLabel.textContent = `${activeOffers.length} ofertas`;
    populateStoreSelect(activeOffers);
    renderOffers();
  }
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

/* ---------- Favoritos, alerta de preço e cliques (tudo local) ---------- */

function readLocalJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function writeLocalJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Navegador sem acesso ao storage: segue sem salvar.
  }
}

function getFavorites() {
  const list = readLocalJson(FAVORITES_KEY, []);
  return Array.isArray(list) ? list.filter((id) => typeof id === 'string') : [];
}

function isFavorite(offerId) {
  return getFavorites().includes(offerId);
}

function toggleFavorite(offerId) {
  const favs = getFavorites();
  const index = favs.indexOf(offerId);
  if (index >= 0) {
    favs.splice(index, 1);
    showToast('Removido dos favoritos.');
  } else {
    favs.push(offerId);
    showToast('❤️ Adicionado aos favoritos!');
  }
  writeLocalJson(FAVORITES_KEY, favs);
  return favs;
}

function getClicks() {
  const map = readLocalJson(CLICKS_KEY, {});
  return map && typeof map === 'object' ? map : {};
}

function recordClick(offerId) {
  const clicks = getClicks();
  clicks[offerId] = (Number(clicks[offerId]) || 0) + 1;
  writeLocalJson(CLICKS_KEY, clicks);
  renderTopClicked();
}

function getTopClicked(limit = 3) {
  const clicks = getClicks();
  return state.allOffers
    .filter((offer) => !isOfferExpired(offer) && (Number(clicks[offer.id]) || 0) > 0)
    .map((offer) => ({ offer, count: Number(clicks[offer.id]) }))
    .sort((a, b) => b.count - a.count || a.offer.orderIndex - b.offer.orderIndex)
    .slice(0, limit);
}

function renderTopClicked() {
  if (!els.topClickedSection || !els.topClickedList) return;
  // Só mostra quando não há busca ativa, para não misturar com o filtro.
  const top = state.query.trim() ? [] : getTopClicked(3);
  if (top.length === 0) {
    els.topClickedSection.hidden = true;
    els.topClickedList.replaceChildren();
    return;
  }
  els.topClickedSection.hidden = false;
  const fragment = document.createDocumentFragment();
  top.forEach(({ offer, count }, index) => {
    const item = document.createElement('button');
    item.type = 'button';
    item.className = 'top-clicked__item';
    item.addEventListener('click', () => openOfferDialog(offer));

    const medal = document.createElement('span');
    medal.className = 'top-clicked__rank';
    medal.textContent = ['🥇', '🥈', '🥉'][index] || '🔥';
    medal.setAttribute('aria-hidden', 'true');

    const info = document.createElement('span');
    info.className = 'top-clicked__info';

    const title = document.createElement('span');
    title.className = 'top-clicked__title';
    title.textContent = offer.titulo;

    const meta = document.createElement('span');
    meta.className = 'top-clicked__meta';
    meta.textContent = `${brlFormatter.format(offer.precoAtual)} • ${count} ${count === 1 ? 'clique' : 'cliques'} neste aparelho`;

    info.append(title, meta);
    item.append(medal, info);

    const tag = document.createElement('span');
    tag.className = 'badge badge--fire top-clicked__tag';
    tag.textContent = 'Mais procurada';
    item.append(tag);

    fragment.append(item);
  });
  els.topClickedList.replaceChildren(fragment);
}

// Compara o preço atual dos favoritos com o último preço visto neste aparelho.
// Se baixou, avisa com toast. Na primeira vez, só salva os preços, sem alertar.
function checkPriceDrops() {
  const seen = readLocalJson(SEEN_PRICES_KEY, {});
  const seenMap = seen && typeof seen === 'object' ? seen : {};
  const isFirstRun = Object.keys(seenMap).length === 0;
  const drops = [];

  for (const offer of state.allOffers) {
    if (isOfferExpired(offer)) continue;
    const previous = Number(seenMap[offer.id]);
    if (Number.isFinite(previous) && previous > offer.precoAtual && isFavorite(offer.id)) {
      const shortTitle = offer.titulo.length > 40 ? `${offer.titulo.slice(0, 40)}…` : offer.titulo;
      drops.push({ shortTitle, price: offer.precoAtual });
    }
    seenMap[offer.id] = offer.precoAtual;
  }
  writeLocalJson(SEEN_PRICES_KEY, seenMap);

  if (isFirstRun || drops.length === 0) return false;
  const first = drops[0];
  const extra = drops.length > 1 ? ` (+${drops.length - 1} ${drops.length - 1 === 1 ? 'outro' : 'outros'})` : '';
  showToast(`🔥 O preço de ${first.shortTitle} caiu para ${brlFormatter.format(first.price)}!${extra}`);
  return true;
}

/* ---------- Novidades desde a última visita ---------- */

// Define a "última visita" de referência e registra a visita atual.
// Dentro da mesma aba (sessionStorage) a referência não muda, para o selo
// "Nova" continuar aparecendo se a pessoa recarregar a página.
function initLastVisit() {
  let base = null;
  try {
    const sessionBase = sessionStorage.getItem(VISIT_BASE_SESSION_KEY);
    if (sessionBase !== null) base = Number(sessionBase) || 0;
  } catch {
    // sessionStorage indisponível: segue só com o localStorage.
  }
  if (base === null) {
    base = Number(readLocalJson(LAST_VISIT_KEY, 0)) || 0;
    try {
      sessionStorage.setItem(VISIT_BASE_SESSION_KEY, String(base));
    } catch {
      // Sem sessionStorage: a referência vale só até recarregar.
    }
  }
  state.lastVisitMs = base;
  writeLocalJson(LAST_VISIT_KEY, Date.now());
}

function isNewOffer(offer) {
  return state.lastVisitMs > 0 && offer.criadoEmMs > state.lastVisitMs;
}

function countNewOffers() {
  return getActiveOffers().filter(isNewOffer).length;
}

/* ---------- Filtros na URL (link compartilhável + botão voltar) ---------- */

function getValidCategories() {
  return new Set(
    [...els.categoryRail.querySelectorAll('.filter-chip')].map((btn) => btn.dataset.category)
  );
}

// Lê ?cat=, ?loja=, ?q= e ?ordem= e aplica no estado. A loja é conferida
// depois, em populateStoreSelect, quando a lista de lojas já é conhecida.
function applyStateFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const cat = params.get(URL_PARAMS.category);
  state.category = cat && getValidCategories().has(cat) ? cat : 'Todas';
  state.store = params.get(URL_PARAMS.store) || 'Todas';
  state.query = params.get(URL_PARAMS.query) || '';
  const sort = params.get(URL_PARAMS.sort);
  state.sort = sort && VALID_SORTS.has(sort) ? sort : 'destaque';
  state.visibleCount = PAGE_SIZE;

  if (els.searchInput) els.searchInput.value = state.query;
  if (els.sortOrder) els.sortOrder.value = state.sort;
  if (els.storeFilter && [...els.storeFilter.options].some((opt) => opt.value === state.store)) {
    els.storeFilter.value = state.store;
  }
  syncCategoryButtons();
  setNavActive(state.category === 'Favoritos' ? 'navFavBtn' : 'navHomeBtn');
}

function buildUrlFromState() {
  const url = new URL(window.location.href);
  const values = {
    category: state.category !== 'Todas' ? state.category : '',
    store: state.store !== 'Todas' ? state.store : '',
    query: state.query.trim(),
    sort: state.sort !== 'destaque' ? state.sort : '',
  };
  for (const [key, param] of Object.entries(URL_PARAMS)) {
    if (values[key]) url.searchParams.set(param, values[key]);
    else url.searchParams.delete(param);
  }
  return url;
}

// Mantém a URL igual aos filtros. Mudança de categoria/loja/ordem cria uma
// entrada no histórico (o botão voltar desfaz o filtro); digitar na busca só
// substitui a entrada atual, para não encher o histórico a cada letra.
let hasSyncedUrl = false;

function syncUrlWithState() {
  const next = buildUrlFromState();
  const isFirstSync = !hasSyncedUrl;
  hasSyncedUrl = true;
  if (next.href === window.location.href) return;
  const current = new URLSearchParams(window.location.search);
  const onlyQueryChanged = ['category', 'store', 'sort'].every(
    (key) => (current.get(URL_PARAMS[key]) || '') === (next.searchParams.get(URL_PARAMS[key]) || '')
  );
  try {
    if (isFirstSync || onlyQueryChanged) history.replaceState(null, '', next);
    else history.pushState(null, '', next);
  } catch {
    // Alguns navegadores limitam chamadas ao history: ignora.
  }
}

/* ---------- Compartilhar o app ---------- */

async function shareApp() {
  const shareData = {
    title: 'GK OFERTAS — Achadinhos e Promoções Reais',
    text: 'GK OFERTAS — promoções reais todos os dias, com cupons! Baixa o app:',
    url: APP_SHARE_URL,
  };
  if (navigator.share) {
    try {
      await navigator.share(shareData);
      return;
    } catch (error) {
      // Usuário cancelou o compartilhamento: não mostra erro.
      if (error && error.name === 'AbortError') return;
    }
  }
  // Sem navigator.share (ex.: computador): copia o link.
  let copied = false;
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(APP_SHARE_URL);
      copied = true;
    } catch {
      copied = false;
    }
  }
  if (!copied) {
    const temp = document.createElement('textarea');
    temp.value = APP_SHARE_URL;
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
  showToast(copied ? 'Link copiado! Cole onde quiser compartilhar o app.' : `Compartilhe o app: ${APP_SHARE_URL}`);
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
      ? `Cupom ${couponCode} copiado! Agora toque em "Comprar".`
      : `Use o cupom ${couponCode} no carrinho da loja.`
  );
}

function syncFavButtonsForOffer(offerId) {
  const fav = isFavorite(offerId);
  document.querySelectorAll('.btn-fav[data-offer-id]').forEach((btn) => {
    if (btn.dataset.offerId !== offerId) return;
    const iconEl = btn.querySelector('.btn-fav__icon');
    const labelEl = btn.querySelector('.btn-fav__label');
    if (iconEl && labelEl) {
      iconEl.textContent = fav ? '❤️' : '🤍';
      labelEl.textContent = fav ? 'Favoritado' : 'Favoritar';
    } else {
      btn.textContent = fav ? '❤️ Favoritado' : '🤍 Favoritar';
    }
    btn.classList.toggle('is-fav', fav);
    btn.setAttribute('aria-pressed', String(fav));
    btn.setAttribute('aria-label', fav ? 'Remover dos favoritos' : 'Adicionar aos favoritos');
  });

  if (els.dialogFavBtn && currentDialogOffer && currentDialogOffer.id === offerId) {
    els.dialogFavBtn.textContent = fav ? '❤️ Favoritado' : '🤍 Favoritar';
    els.dialogFavBtn.classList.toggle('is-fav', fav);
    els.dialogFavBtn.setAttribute('aria-pressed', String(fav));
  }
}

function buildFavButton(offer, onToggle) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'btn-fav';
  btn.dataset.offerId = offer.id;
  const fav = isFavorite(offer.id);

  const icon = document.createElement('span');
  icon.className = 'btn-fav__icon';
  icon.setAttribute('aria-hidden', 'true');
  icon.textContent = fav ? '❤️' : '🤍';

  const label = document.createElement('span');
  label.className = 'btn-fav__label';
  label.textContent = fav ? 'Favoritado' : 'Favoritar';

  btn.append(icon, label);
  btn.classList.toggle('is-fav', fav);
  btn.setAttribute('aria-pressed', String(fav));
  btn.setAttribute('aria-label', fav ? 'Remover dos favoritos' : 'Adicionar aos favoritos');
  btn.addEventListener('click', () => {
    toggleFavorite(offer.id);
    syncFavButtonsForOffer(offer.id);
    if (typeof onToggle === 'function') onToggle();
  });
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
    img.addEventListener('click', () => openOfferDialog(offer));
    article.append(img);
  }

  // Region 2: <header>
  const header = document.createElement('header');
  const badgesRow = document.createElement('div');
  badgesRow.className = 'card-badges';
  badgesRow.append(createBadge(offer.loja, 'badge--store', getStoreSlug(offer.loja)));

  if (isNewOffer(offer)) {
    article.classList.add('offer-card--new');
    badgesRow.append(createBadge('🆕 Nova', 'badge--new'));
  }

  if (offer.selo) {
    badgesRow.append(createBadge(offer.selo, 'badge--fire'));
  }
  if (offer.descontoPercentual > 0) {
    badgesRow.append(createBadge(`-${offer.descontoPercentual}%`, 'badge--discount'));
  }
  if (getOfferExpiryMs(offer) !== null) {
    const timerBadge = createBadge(formatCountdown(offer), 'badge--discount badge--timer');
    timerBadge.dataset.expiry = String(getOfferExpiryMs(offer));
    badgesRow.append(timerBadge);
  }

  const title = document.createElement('h3');
  title.className = 'offer-card__title';
  title.textContent = offer.titulo;
  title.addEventListener('click', () => openOfferDialog(offer));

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

  // Linha verde do mockup: "✓ Frete grátis • Em até 10x ... sem juros"
  // Só usa o que existe nos dados (selo e parcelamento); nada inventado.
  const shippingParts = [];
  if (offer.selo && /frete grátis/i.test(offer.selo)) shippingParts.push('Frete grátis');
  if (offer.parcelamento) shippingParts.push(offer.parcelamento);
  if (shippingParts.length > 0) {
    const shipping = document.createElement('p');
    shipping.className = 'price-shipping';
    shipping.textContent = `✓ ${shippingParts.join(' • ')}`;
    priceBlock.append(shipping);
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
  const buyFull = document.createElement('span');
  buyFull.className = 'btn-buy__full';
  buyFull.textContent = 'Comprar';
  const buyShort = document.createElement('span');
  buyShort.className = 'btn-buy__short';
  buyShort.setAttribute('aria-hidden', 'true');
  buyShort.textContent = 'Comprar';
  buyLink.append(buyFull, buyShort);
  buyLink.addEventListener('click', () => recordClick(offer.id));

  footer.append(buildFavButton(offer, () => {
    // Se estiver na aba Favoritos e o item foi desfavoritado, some da lista.
    if (state.category === 'Favoritos') renderOffers();
  }), detailsBtn, buyLink);
  article.append(footer);

  return article;
}

let currentDialogOffer = null;

function openOfferDialog(offer) {
  if (!els.dialog) return;
  currentDialogOffer = offer;

  // Botão de favoritar dentro do diálogo.
  if (els.dialogFavBtn) {
    const syncDialogFav = () => {
      const fav = isFavorite(offer.id);
      els.dialogFavBtn.textContent = fav ? '❤️ Favoritado' : '🤍 Favoritar';
      els.dialogFavBtn.classList.toggle('is-fav', fav);
      els.dialogFavBtn.setAttribute('aria-pressed', String(fav));
    };
    syncDialogFav();
    els.dialogFavBtn.onclick = () => {
      toggleFavorite(offer.id);
      syncFavButtonsForOffer(offer.id);
      if (state.category === 'Favoritos') renderOffers();
    };
  }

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

  els.dialog.showModal();
}

function getFilteredOffers() {
  const query = normalizeSearchText(state.query.trim());

  const filtered = state.allOffers.filter((offer) => {
    if (isOfferExpired(offer)) return false;
    const matchCategory =
      state.category === 'Todas'
        ? true
        : state.category === 'Favoritos'
          ? isFavorite(offer.id)
          : offer.categoria === state.category;
    const matchStore = state.store === 'Todas' || offer.loja === state.store;
    if (!matchCategory || !matchStore) return false;

    if (!query) return true;
    const haystack = normalizeSearchText(
      [
        offer.titulo,
        offer.chamada,
        offer.anuncio,
        offer.loja,
        offer.categoria,
        offer.cupom,
        offer.selo,
      ].join(' ')
    );

    return haystack.includes(query);
  });

  if (state.sort === 'recentes') {
    filtered.sort((a, b) => b.criadoEmMs - a.criadoEmMs || a.orderIndex - b.orderIndex);
  } else if (state.sort === 'desconto') {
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
  const visibleOffers = offers.slice(0, state.visibleCount);
  els.offersGrid.setAttribute('aria-busy', 'false');
  renderTopClicked();

  if (offers.length === 0) {
    els.offersGrid.replaceChildren();
    els.emptyState.hidden = false;
  } else {
    els.emptyState.hidden = true;
    const fragment = document.createDocumentFragment();
    visibleOffers.forEach((offer, index) => {
      fragment.append(buildOfferCard(offer, index));
    });
    els.offersGrid.replaceChildren(fragment);
  }

  if (els.loadMoreWrap && els.loadMoreInfo && els.loadMoreBtn) {
    const remaining = offers.length - visibleOffers.length;
    if (remaining > 0) {
      els.loadMoreInfo.textContent = `Mostrando ${visibleOffers.length} de ${offers.length} ofertas`;
      const nextBatch = Math.min(PAGE_SIZE, remaining);
      els.loadMoreBtn.textContent =
        nextBatch === 1 ? 'Mostrar mais 1 oferta' : `Mostrar mais ${nextBatch} ofertas`;
      els.loadMoreWrap.hidden = false;
    } else {
      els.loadMoreWrap.hidden = true;
    }
  }

  const label = offers.length === 1 ? '1 oferta ativa' : `${offers.length} ofertas ativas`;
  els.totalFoundBadge.textContent = label;
  renderActiveFilterBar();
  syncUrlWithState();
}

function clearActiveFilters({ resetSort = false } = {}) {
  state.category = 'Todas';
  state.store = 'Todas';
  state.query = '';
  state.visibleCount = PAGE_SIZE;
  if (resetSort) {
    state.sort = 'destaque';
    if (els.sortOrder) els.sortOrder.value = 'destaque';
  }
  if (els.searchInput) els.searchInput.value = '';
  if (els.storeFilter) els.storeFilter.value = 'Todas';
  syncCategoryButtons();
  setNavActive('navHomeBtn');
  renderOffers();
}

function buildActiveFilterTag(text, onRemove) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'active-filter-tag';
  btn.setAttribute('aria-label', `Remover filtro ${text}`);

  const label = document.createElement('span');
  label.textContent = text;

  const close = document.createElement('span');
  close.className = 'active-filter-tag__close';
  close.setAttribute('aria-hidden', 'true');
  close.textContent = '×';

  btn.append(label, close);
  btn.addEventListener('click', onRemove);
  return btn;
}

function renderActiveFilterBar() {
  if (!els.activeFilterBar || !els.activeFilterTags) return;

  const tags = [];
  if (state.category !== 'Todas') {
    tags.push(
      buildActiveFilterTag(state.category, () => {
        state.category = 'Todas';
        state.visibleCount = PAGE_SIZE;
        syncCategoryButtons();
        setNavActive('navHomeBtn');
        renderOffers();
      })
    );
  }
  if (state.store !== 'Todas') {
    tags.push(
      buildActiveFilterTag(`Loja: ${state.store}`, () => {
        state.store = 'Todas';
        state.visibleCount = PAGE_SIZE;
        if (els.storeFilter) els.storeFilter.value = 'Todas';
        renderOffers();
      })
    );
  }
  const trimmedQuery = state.query.trim();
  if (trimmedQuery) {
    tags.push(
      buildActiveFilterTag(`Busca: "${trimmedQuery}"`, () => {
        state.query = '';
        state.visibleCount = PAGE_SIZE;
        if (els.searchInput) els.searchInput.value = '';
        renderOffers();
      })
    );
  }

  els.activeFilterTags.replaceChildren(...tags);
  els.activeFilterBar.hidden = tags.length === 0;
  if (els.clearFilterChipBtn) {
    els.clearFilterChipBtn.textContent = tags.length > 1 ? '✕ Limpar filtros' : '✕ Limpar filtro';
  }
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
  if (state.store !== 'Todas' && !stores.includes(state.store)) {
    state.store = 'Todas';
  }
  els.storeFilter.value = state.store;
}

function applyLayout(layoutMode, persist = true) {
  state.layout = layoutMode === 'compacto' ? 'compacto' : 'normal';
  if (els.offersGrid) {
    els.offersGrid.dataset.layout = state.layout;
  }
  if (els.layoutToggle) {
    els.layoutToggle.querySelectorAll('.layout-toggle__btn').forEach((btn) => {
      const active = btn.dataset.layout === state.layout;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
  }
  if (persist) {
    try {
      localStorage.setItem(LAYOUT_KEY, state.layout);
    } catch {
      // Navegador sem acesso ao storage: mantém apenas na sessão atual.
    }
  }
}

function syncCategoryButtons() {
  const buttons = els.categoryRail.querySelectorAll('.filter-chip');
  buttons.forEach((btn) => {
    const active = btn.dataset.category === state.category;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  });
}

const CATEGORY_DEFINITIONS = [
  { id: 'Todas', label: 'Todas as ofertas', icon: 'tag' },
  { id: 'Celulares & Tech', label: 'Celulares & Tech', icon: 'phone' },
  { id: 'Casa & Cozinha', label: 'Casa & Cozinha', icon: 'home' },
  { id: 'Áudio & Games', label: 'Áudio & Games', icon: 'headphones' },
  { id: 'Moda & Beleza', label: 'Moda & Beleza', icon: 'shirt' },
  { id: 'Beleza & Cabelo', label: 'Beleza & Cabelo', icon: 'scissors' },
  { id: 'Joias & Acessórios', label: 'Joias & Acessórios', icon: 'gem' },
  { id: 'Cuidados Pessoais', label: 'Cuidados Pessoais', icon: 'droplet' },
  { id: 'Esporte & Lazer', label: 'Esporte & Lazer', icon: 'trophy' },
  { id: 'Bebês & Crianças', label: 'Bebês & Crianças', icon: 'smile' },
  { id: 'Automotivo', label: 'Automotivo', icon: 'car' },
  { id: 'Pet Shop', label: 'Pet Shop', icon: 'paw' },
  { id: 'Utilidades', label: 'Utilidades', icon: 'box' },
  { id: 'Favoritos', label: 'Favoritos', icon: 'heart' },
];

const SVG_NS = 'http://www.w3.org/2000/svg';

function createSvgElement(tag, attrs = {}) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) {
    node.setAttribute(key, String(value));
  }
  return node;
}

function createCategoryIconSvg(iconName) {
  const svg = createSvgElement('svg', {
    viewBox: '0 0 24 24',
    width: 19,
    height: 19,
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': 1.85,
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    'aria-hidden': 'true',
  });

  const paths = {
    tag: [
      ['path', { d: 'M12 2H4a2 2 0 0 0-2 2v8l9.3 9.3a2 2 0 0 0 2.8 0l6.2-6.2a2 2 0 0 0 0-2.8L12 2z' }],
      ['circle', { cx: 7, cy: 7, r: 1.2 }],
    ],
    phone: [
      ['rect', { x: 7, y: 2.5, width: 10, height: 19, rx: 2 }],
      ['line', { x1: 11, y1: 18, x2: 13, y2: 18 }],
    ],
    home: [
      ['path', { d: 'M3 10.5L12 3l9 7.5' }],
      ['path', { d: 'M5 9.5V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9.5' }],
    ],
    headphones: [
      ['path', { d: 'M4 14v-2a8 8 0 0 1 16 0v2' }],
      ['rect', { x: 3, y: 14, width: 3.5, height: 6, rx: 1.5 }],
      ['rect', { x: 17.5, y: 14, width: 3.5, height: 6, rx: 1.5 }],
    ],
    shirt: [
      ['path', { d: 'M8.5 4l3.5 2 3.5-2 4.5 3-2 4-2-1v10H8V10l-2 1-2-4 4.5-3z' }],
    ],
    scissors: [
      ['circle', { cx: 6.5, cy: 17.5, r: 2.5 }],
      ['circle', { cx: 17.5, cy: 17.5, r: 2.5 }],
      ['path', { d: 'M8.3 15.7L19 5' }],
      ['path', { d: 'M15.7 15.7L5 5' }],
    ],
    gem: [
      ['path', { d: 'M6 4h12l4 5-10 12L2 9l4-5z' }],
      ['path', { d: 'M2 9h20' }],
    ],
    droplet: [
      ['path', { d: 'M12 3s6 6.8 6 11a6 6 0 1 1-12 0c0-4.2 6-11 6-11z' }],
    ],
    trophy: [
      ['path', { d: 'M8 4h8v6a4 4 0 0 1-8 0V4z' }],
      ['path', { d: 'M8 6H5a2 2 0 0 0 0 4h3' }],
      ['path', { d: 'M16 6h3a2 2 0 0 1 0 4h-3' }],
      ['path', { d: 'M12 14v5' }],
      ['path', { d: 'M8 20h8' }],
    ],
    smile: [
      ['circle', { cx: 12, cy: 12, r: 9 }],
      ['path', { d: 'M8.5 14.5a4.5 4.5 0 0 0 7 0' }],
      ['circle', { cx: 9, cy: 10, r: 0.7 }],
      ['circle', { cx: 15, cy: 10, r: 0.7 }],
    ],
    car: [
      ['path', { d: 'M5 12l2-5h10l2 5' }],
      ['rect', { x: 3, y: 12, width: 18, height: 6, rx: 1.5 }],
      ['circle', { cx: 7, cy: 18, r: 1.5 }],
      ['circle', { cx: 17, cy: 18, r: 1.5 }],
    ],
    paw: [
      ['circle', { cx: 7, cy: 8.5, r: 1.5 }],
      ['circle', { cx: 12, cy: 6.5, r: 1.5 }],
      ['circle', { cx: 17, cy: 8.5, r: 1.5 }],
      ['path', { d: 'M12 12c-3 0-5 2.5-5 4.5 0 1.4 1.2 2.5 2.5 2.5 1 0 1.7-.5 2.5-.5s1.5.5 2.5.5c1.3 0 2.5-1.1 2.5-2.5 0-2-2-4.5-5-4.5z' }],
    ],
    box: [
      ['path', { d: 'M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3z' }],
      ['path', { d: 'M12 12l8-4.5' }],
      ['path', { d: 'M12 12v9' }],
      ['path', { d: 'M12 12L4 7.5' }],
    ],
    heart: [
      ['path', { d: 'M12 20.5s-7.5-4.7-9.2-9.2C1.7 8.4 3.4 5 6.8 4.6c2-.2 3.8.8 5.2 2.4 1.4-1.6 3.2-2.6 5.2-2.4 3.4.4 5.1 3.8 4 6.7-1.7 4.5-9.2 9.2-9.2 9.2z' }],
    ],
  };

  for (const [shape, attrs] of paths[iconName] || paths.tag) {
    svg.append(createSvgElement(shape, attrs));
  }
  return svg;
}

function createChevronSvg() {
  const svg = createSvgElement('svg', {
    class: 'dept-row__chevron',
    viewBox: '0 0 24 24',
    width: 18,
    height: 18,
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': 2,
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    'aria-hidden': 'true',
  });
  svg.append(createSvgElement('path', { d: 'M9 6l6 6-6 6' }));
  return svg;
}

function setNavActive(id) {
  ['navHomeBtn', 'navFavBtn', 'navCatBtn', 'navAlertsBtn'].forEach((key) => {
    const btn = els[key];
    if (!btn) return;
    const isActive = key === id;
    btn.classList.toggle('is-active', isActive);
    if (isActive) {
      btn.setAttribute('aria-current', 'page');
    } else {
      btn.removeAttribute('aria-current');
    }
  });
}

function setActiveView(view, activeNavKey = null) {
  state.activeView = view === 'categories' ? 'categories' : 'catalog';
  const showCategories = state.activeView === 'categories';

  if (els.catalogView) els.catalogView.hidden = showCategories;
  if (els.categoriesView) els.categoriesView.hidden = !showCategories;

  if (activeNavKey) {
    setNavActive(activeNavKey);
  }

  if (showCategories) {
    renderCategoriesView();
    window.scrollTo({ top: 0, behavior: 'auto' });
  }
}

function renderCategoriesView() {
  if (!els.categoriesStoreList || !els.categoriesDeptList) return;

  const activeOffers = getActiveOffers();
  const query = normalizeSearchText(state.categoryQuery.trim());

  // Estatísticas por loja e categoria com base nas ofertas ativas.
  const storeCounts = new Map();
  const catStats = new Map();
  let favCount = 0;

  for (const offer of activeOffers) {
    if (offer.loja) {
      storeCounts.set(offer.loja, (storeCounts.get(offer.loja) || 0) + 1);
    }
    const current = catStats.get(offer.categoria) || { count: 0, maxDiscount: 0 };
    current.count += 1;
    if (offer.descontoPercentual > current.maxDiscount) {
      current.maxDiscount = offer.descontoPercentual;
    }
    catStats.set(offer.categoria, current);
    if (isFavorite(offer.id)) favCount += 1;
  }

  if (els.categoriesSummary) {
    const storeTotal = storeCounts.size;
    els.categoriesSummary.textContent =
      activeOffers.length > 0
        ? `${activeOffers.length} ofertas ativas em ${storeTotal} ${storeTotal === 1 ? 'loja' : 'lojas'}`
        : 'Explore por loja ou departamento';
  }

  // Lojas parceiras
  const sortedStores = [...storeCounts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'pt-BR'))
    .filter(([storeName]) => !query || normalizeSearchText(storeName).includes(query));

  const storeFragment = document.createDocumentFragment();
  for (const [storeName, count] of sortedStores) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'store-pill';
    btn.dataset.store = getStoreSlug(storeName);
    btn.setAttribute('role', 'listitem');
    if (state.store === storeName && state.activeView === 'catalog') {
      btn.classList.add('is-active');
    }

    const nameSpan = document.createElement('span');
    nameSpan.textContent = storeName;

    const countSpan = document.createElement('span');
    countSpan.className = 'store-pill__count';
    countSpan.textContent = String(count);

    btn.append(nameSpan, countSpan);
    btn.addEventListener('click', () => {
      state.store = storeName;
      state.category = 'Todas';
      state.query = '';
      state.visibleCount = PAGE_SIZE;
      if (els.searchInput) els.searchInput.value = '';
      if (els.storeFilter) els.storeFilter.value = storeName;
      syncCategoryButtons();
      setActiveView('catalog', 'navHomeBtn');
      renderOffers();
      window.scrollTo({ top: 0, behavior: 'auto' });
    });
    storeFragment.append(btn);
  }
  els.categoriesStoreList.replaceChildren(storeFragment);
  if (els.categoriesStoresSection) {
    els.categoriesStoresSection.hidden = sortedStores.length === 0;
  }

  // Departamentos
  const filteredDepts = CATEGORY_DEFINITIONS.filter((def) => {
    if (!query) return true;
    return (
      normalizeSearchText(def.label).includes(query) ||
      normalizeSearchText(def.id).includes(query)
    );
  });

  const deptFragment = document.createDocumentFragment();
  for (const def of filteredDepts) {
    const row = document.createElement('button');
    row.type = 'button';
    row.className = 'dept-row';
    row.setAttribute('role', 'listitem');
    if (state.category === def.id) {
      row.classList.add('is-active');
    }

    const iconWrap = document.createElement('span');
    iconWrap.className = 'dept-row__icon';
    iconWrap.append(createCategoryIconSvg(def.icon));

    const body = document.createElement('span');
    body.className = 'dept-row__body';

    const name = document.createElement('span');
    name.className = 'dept-row__name';
    name.textContent = def.label;

    const meta = document.createElement('span');
    meta.className = 'dept-row__meta';

    if (def.id === 'Todas') {
      const countText = document.createElement('span');
      countText.textContent = `${activeOffers.length} ativas`;
      const dot = document.createElement('span');
      dot.className = 'dept-row__dot';
      dot.setAttribute('aria-hidden', 'true');
      meta.append(countText, dot);
    } else if (def.id === 'Favoritos') {
      meta.textContent =
        favCount > 0
          ? `${favCount} ${favCount === 1 ? 'salva' : 'salvas'}`
          : 'Nenhum favorito ainda';
    } else {
      const stat = catStats.get(def.id) || { count: 0, maxDiscount: 0 };
      if (stat.count === 0) {
        meta.textContent = 'Sem ofertas no momento';
        row.classList.add('is-empty');
      } else {
        const label = `${stat.count} ${stat.count === 1 ? 'oferta' : 'ofertas'}`;
        meta.textContent =
          stat.maxDiscount > 0 ? `${label} • até -${stat.maxDiscount}%` : label;
      }
    }

    body.append(name, meta);
    row.append(iconWrap, body, createChevronSvg());

    row.addEventListener('click', () => {
      state.category = def.id;
      state.store = 'Todas';
      state.query = '';
      state.visibleCount = PAGE_SIZE;
      if (els.searchInput) els.searchInput.value = '';
      if (els.storeFilter) els.storeFilter.value = 'Todas';
      syncCategoryButtons();
      setActiveView('catalog', def.id === 'Favoritos' ? 'navFavBtn' : 'navHomeBtn');
      renderOffers();
      window.scrollTo({ top: 0, behavior: 'auto' });
    });

    deptFragment.append(row);
  }
  els.categoriesDeptList.replaceChildren(deptFragment);
  if (els.categoriesDeptSection) {
    els.categoriesDeptSection.hidden = filteredDepts.length === 0;
  }
  if (els.categoriesEmptyState) {
    els.categoriesEmptyState.hidden =
      sortedStores.length > 0 || filteredDepts.length > 0;
  }
}

function bindEvents() {
  if (els.brandLink) {
    els.brandLink.addEventListener('click', (event) => {
      event.preventDefault();
      setActiveView('catalog', 'navHomeBtn');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  els.searchInput.addEventListener('input', (event) => {
    state.query = event.target.value;
    state.visibleCount = PAGE_SIZE;
    if (state.activeView !== 'catalog') {
      setActiveView('catalog', 'navHomeBtn');
    }
    renderOffers();
  });

  if (els.categorySearchInput) {
    els.categorySearchInput.addEventListener('input', (event) => {
      state.categoryQuery = event.target.value;
      renderCategoriesView();
    });
  }

  els.categoryRail.addEventListener('click', (event) => {
    const btn = event.target.closest('.filter-chip');
    if (!btn) return;
    state.category = btn.dataset.category || 'Todas';
    state.visibleCount = PAGE_SIZE;
    syncCategoryButtons();
    renderOffers();
  });

  els.storeFilter.addEventListener('change', (event) => {
    state.store = event.target.value;
    state.visibleCount = PAGE_SIZE;
    renderOffers();
  });

  els.sortOrder.addEventListener('change', (event) => {
    state.sort = event.target.value;
    state.visibleCount = PAGE_SIZE;
    renderOffers();
  });

  if (els.layoutToggle) {
    els.layoutToggle.addEventListener('click', (event) => {
      const btn = event.target.closest('.layout-toggle__btn');
      if (!btn) return;
      applyLayout(btn.dataset.layout, true);
    });
  }

  // Navegação inferior (Início, Favoritos, Categorias, Alertas).
  if (els.navHomeBtn) {
    els.navHomeBtn.addEventListener('click', () => {
      if (state.category === 'Favoritos') {
        state.category = 'Todas';
        state.visibleCount = PAGE_SIZE;
        syncCategoryButtons();
        renderOffers();
      }
      setActiveView('catalog', 'navHomeBtn');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }
  if (els.navFavBtn) {
    els.navFavBtn.addEventListener('click', () => {
      state.category = 'Favoritos';
      state.visibleCount = PAGE_SIZE;
      syncCategoryButtons();
      setActiveView('catalog', 'navFavBtn');
      renderOffers();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }
  if (els.navCatBtn) {
    els.navCatBtn.addEventListener('click', () => {
      setActiveView('categories', 'navCatBtn');
    });
  }
  if (els.navAlertsBtn) {
    els.navAlertsBtn.addEventListener('click', () => {
      if (typeof window.gkAtivarNotificacoes === 'function') {
        window.gkAtivarNotificacoes();
      } else {
        showToast('Toque em "🔔 Ativar notificações" no topo para receber alertas de ofertas.');
      }
    });
  }

  if (els.clearFilterChipBtn) {
    els.clearFilterChipBtn.addEventListener('click', () => {
      clearActiveFilters();
    });
  }

  els.resetFiltersBtn.addEventListener('click', () => {
    clearActiveFilters({ resetSort: true });
  });

  if (els.loadMoreBtn) {
    els.loadMoreBtn.addEventListener('click', () => {
      state.visibleCount += PAGE_SIZE;
      renderOffers();
    });
  }

  if (els.backToTopBtn) {
    const syncBackToTop = () => {
      els.backToTopBtn.hidden = window.scrollY < 520;
    };
    window.addEventListener('scroll', syncBackToTop, { passive: true });
    syncBackToTop();

    els.backToTopBtn.addEventListener('click', () => {
      const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
    });
  }

  els.closeDialogBtn.addEventListener('click', () => els.dialog.close());

  if (els.dialogBuyLink) {
    els.dialogBuyLink.addEventListener('click', () => {
      if (currentDialogOffer) recordClick(currentDialogOffer.id);
    });
  }

  if (els.shareAppBtn) els.shareAppBtn.addEventListener('click', shareApp);
  if (els.shareAppBtnFooter) els.shareAppBtnFooter.addEventListener('click', shareApp);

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

  // Botão voltar/avançar do navegador: reaplica os filtros guardados na URL.
  window.addEventListener('popstate', () => {
    if (els.dialog?.open) els.dialog.close();
    applyStateFromUrl();
    if (state.allOffers.length === 0) return;
    populateStoreSelect(getActiveOffers());
    if (state.activeView !== 'catalog') setActiveView('catalog');
    renderOffers();
  });
}

async function init() {
  applyLayout(state.layout, false);
  initLastVisit();
  applyStateFromUrl();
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
    const activeOffers = getActiveOffers();
    els.updatedAtBadge.textContent = formatRelativeDate(parsed.atualizadoEm);
    els.liveCountLabel.textContent = `${activeOffers.length} ofertas`;

    populateStoreSelect(activeOffers);
    const showedPriceDrop = checkPriceDrops();
    renderOffers();
    renderCategoriesView();

    // Aviso de novidades: se já apareceu o alerta de queda de preço, espera ele sumir.
    const newCount = countNewOffers();
    if (newCount > 0) {
      const message =
        newCount === 1
          ? '🆕 1 oferta nova desde sua última visita — procure o selo "Nova"!'
          : `🆕 ${newCount} ofertas novas desde sua última visita — procure o selo "Nova"!`;
      setTimeout(() => showToast(message), showedPriceDrop ? 3200 : 600);
    }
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

/* OneSignal Web Push — só ativa quando ONESIGNAL_APP_ID estiver preenchido.
 * Sem App ID, nada é carregado e o site funciona exatamente como antes.
 * Passo a passo para o Eullon: ONESIGNAL_SETUP.md na raiz do repositório. */
function setupOneSignal() {
  if (!ONESIGNAL_APP_ID) return;
  const basePath = new URL('./', window.location.href).pathname;
  const swPath = `${basePath}sw.js`.replace(/^\/+/, '');

  // Botão "Ativar notificações": o pedido de permissão só acontece após toque do usuário,
  // evitando bloqueio silencioso em celulares.
  window.gkAtivarNotificacoes = async () => {
    try {
      // Espera o SDK terminar de carregar (até 20s) em vez de desistir na hora.
      for (let i = 0; i < 40 && !window.gkOneSignal; i++) {
        await new Promise((resolve) => setTimeout(resolve, 500));
      }
      const OneSignal = window.gkOneSignal;
      if (!OneSignal) {
        showToast('Não consegui carregar as notificações. Verifique a internet e tente novamente.');
        return;
      }
      if (OneSignal.User?.PushSubscription?.optedIn) {
        showToast('🔔 Suas notificações já estão ativadas!');
        return;
      }
      await OneSignal.Slidedown.promptPush();
    } catch (error) {
      console.error('Falha ao pedir permissão de notificação:', error);
      showToast('Não foi possível abrir o pedido de notificações neste navegador.');
    }
  };

  const script = document.createElement('script');
  script.src = 'https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js';
  script.defer = true;
  script.onload = () => {
    window.OneSignalDeferred = window.OneSignalDeferred || [];
    window.OneSignalDeferred.push(async (OneSignal) => {
      try {
        await OneSignal.init({
          appId: ONESIGNAL_APP_ID,
          notifyButton: { enable: false },
          serviceWorkerPath: swPath,
          serviceWorkerParam: { scope: basePath },
        });
        window.gkOneSignal = OneSignal;
      } catch (error) {
        console.error('Falha ao iniciar o OneSignal:', error);
      }
    });
  };
  document.head.append(script);
  document.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-ativar-notificacoes]');
    if (btn) window.gkAtivarNotificacoes();
  });
}

setupOneSignal();

setupPwa();

init();
