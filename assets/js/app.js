// Reel Pe Deal - App JS
(function(){
  const CURRENCY = '₹';
  const CART_KEY = 'rpd_cart_v1';
  const USER_KEY = 'rpd_user';
  const PRODUCTS_KEY = 'rpd_products_v1';
  const LEADS_KEY = 'rpd_leads_v1';
  const ORDERS_KEY = 'rpd_orders_v1';
  const ADDRESS_KEY = 'rpd_address_v1';
  const CATS_KEY = 'rpd_categories_v1';
  const API_PRODUCTS = '/api/products';
  const API_CATEGORIES = '/api/categories';
  const qs = (s, r=document) => r.querySelector(s);
  const qsa = (s, r=document) => Array.from(r.querySelectorAll(s));
  const format = (n) => CURRENCY + n.toLocaleString('en-IN');

  // Ensure products stored once as single source of truth
  function ensureProductsInitialized(){
    try {
      const existing = localStorage.getItem(PRODUCTS_KEY);
      const seed = (typeof window !== 'undefined' && Array.isArray(window.RPD_PRODUCTS)) ? window.RPD_PRODUCTS : [];
      if(existing === null){
        // Initial seed from bundled catalog
        localStorage.setItem(PRODUCTS_KEY, JSON.stringify(seed));
      } else {
        // Migration: if any product lacks affiliate, enrich in-place without losing user-saved items
        try {
          const arr = JSON.parse(existing)||[];
          const missingAffiliate = Array.isArray(arr) && arr.some(p=>!p || typeof p.affiliate === 'undefined');
          if(missingAffiliate){
            const seedById = new Map(seed.map(p=>[p.id, p]));
            const enriched = arr.map(p=>{
              if(!p) return p;
              if(typeof p.affiliate !== 'undefined') return p;
              const fromSeed = p.id ? seedById.get(p.id) : null;
              const affiliate = p.url || fromSeed?.affiliate || (p.id ? `https://affiliate-link.com/${encodeURIComponent(p.id)}` : 'https://affiliate-link.com/product');
              return { ...p, affiliate };
            });
            localStorage.setItem(PRODUCTS_KEY, JSON.stringify(enriched));
          }

  // --- API helpers ---
  async function apiGet(url){
    try {
      const r = await fetch(url, {
        headers: { 'accept':'application/json' },
        // Bypass HTTP cache for real-time freshness
        cache: 'no-store',
        credentials: 'omit'
      });
      if(!r.ok) throw new Error('HTTP '+r.status);
      const j = await r.json();
      return j && (j.data ?? j);
    } catch(e){ return null; }
  }
  async function apiPost(url, data){
    try {
      const r = await fetch(url, { method:'POST', headers:{'content-type':'application/json'}, body: JSON.stringify(data) });
      return r.ok;
    } catch(e){ return false; }
  }

  function emit(name){ try { document.dispatchEvent(new CustomEvent(name)); } catch{} }
        } catch{}
      }
    } catch(e) { /* ignore */ }
  }

  const Cart = {
    get(){
      try { return JSON.parse(localStorage.getItem(CART_KEY)||'[]'); } catch { return [] }
    },
    save(items){ localStorage.setItem(CART_KEY, JSON.stringify(items)); },
    count(){ return Cart.get().reduce((a,i)=>a+i.qty,0); },
    add(product, qty=1){
      const items = Cart.get();
      const idx = items.findIndex(x=>x.id===product.id);
      if(idx>-1) items[idx].qty += qty; else items.push({id:product.id, name:product.name, price:product.price, image:product.image, qty});
      Cart.save(items); RPD.updateCartCount();
    },
    setQty(id, qty){
      let items = Cart.get();
      items = items.map(i=> i.id===id ? {...i, qty: Math.max(1, qty)} : i);
      Cart.save(items); RPD.updateCartCount();
    },
    remove(id){
      const items = Cart.get().filter(i=>i.id!==id);
      Cart.save(items); RPD.updateCartCount();
    },
    clear(){ Cart.save([]); RPD.updateCartCount(); }
  };

  function productCard(p){
    const url = p.affiliate || p.url || '#';
    const hasMrp = typeof p.mrp !== 'undefined' && !isNaN(p.mrp) && p.mrp > 0;
    const showMrp = hasMrp && p.mrp > p.price;
    const rating = (typeof p.rating !== 'undefined') ? Math.max(1, Math.min(5, Number(p.rating))) : null;
    const reviews = (typeof p.reviews !== 'undefined') ? Math.max(0, Number(p.reviews)) : null;
    const stars = rating ? '★★★★★'.slice(0, rating) + '☆☆☆☆☆'.slice(0, 5-rating) : '';
    const discountPct = showMrp ? Math.round((1 - (Number(p.price)/Number(p.mrp))) * 100) : null;
    return `
      <article class="card">
        <a class="card__img" href="${url}" target="_blank" rel="noopener noreferrer"><img src="${p.image}" alt="${p.name}"></a>
        <div class="card__body">
          <h3 class="title">${p.name}</h3>
          <div class="card__meta">
            <span class="price">${format(p.price)}</span>
            ${showMrp ? `<span class="mrp" style="text-decoration:line-through;color:#6b7280;margin-left:6px">${format(p.mrp)}</span>` : ''}
            ${discountPct!==null ? `<span class="disc" style="margin-left:6px;color:#10b981;font-weight:600">-${discountPct}%</span>` : ''}
            <span class="cat">${p.category}</span>
          </div>
          ${rating ? `<div class="card__rating" aria-label="Rated ${rating} out of 5">
            <span class="stars" style="color:#f59e0b">${stars}</span>
            ${reviews!==null ? `<span class="rev" style="color:#6b7280;margin-left:6px">(${reviews})</span>` : ''}
          </div>` : ''}
          <div class="card__actions">
            <button class="btn" data-add="${p.id}">Add to Cart</button>
            <a class="btn btn--primary" href="shop.html?cat=${encodeURIComponent(p.category)}">Shop Now</a>
          </div>
        </div>
      </article>`;
  }

  function renderGrid(containerId, products){
    const el = qs('#'+containerId);
    if(!el) return;
    el.innerHTML = products.map(productCard).join('');
    // Attach Add to Cart -> then redirect to order placement
    try {
      qsa('[data-add]', el).forEach(btn=>{
        btn.addEventListener('click', (ev)=>{
          ev.preventDefault();
          const id = btn.getAttribute('data-add');
          const prod = RPD.getProducts().find(p=> String(p.id) === String(id));
          if(prod){
            Cart.add(prod, 1);
            // brief visual ack
            try{ const card = btn.closest('.card'); card && card.classList.add('added'); setTimeout(()=>card && card.classList.remove('added'), 300);}catch{}
            // do not navigate; just update cart count (already handled in Cart.add)
          }
        });
      });
    } catch {}
  }

  function parseQuery(){
    const p = new URLSearchParams(location.search);
    return Object.fromEntries(p.entries());
  }

  function unique(arr){ return Array.from(new Set(arr)); }

  // Welcome gate helpers
  function getUser(){
    try { return JSON.parse(localStorage.getItem(USER_KEY)||'null'); } catch { return null; }
  }
  function validEmail(v){ return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v||''); }
  function validPhone(v){ return /^\d{10}$/.test((v||'').replace(/\D/g,'')); }
  function needsGate(){
    const path = location.pathname.toLowerCase();
    if(path.endsWith('/welcome.html') || path.endsWith('/welcome') || path.endsWith('/admin.html') || path.endsWith('/admin')) return false;
    const u = getUser();
    if(!u) return true;
    const {name, email, phone} = u;
    return !(name && validEmail(email) && validPhone(phone));
  }
  function enforceGate(){
    if(needsGate()){
      // Avoid loop if already redirecting
      location.replace('welcome.html');
    }
  }

  window.RPD = {
    // Auth helpers
    getUser: getUser,
    logout(){
      try { localStorage.removeItem(USER_KEY); } catch{}
      try { localStorage.removeItem('rpd_auth_v1'); } catch{}
      // Clear cart optionally? Keeping cart as-is for convenience
      location.href = 'welcome.html';
    },
    // Data: products, leads, orders
    syncFromApi: async function(){
      try {
        // Sync products
        const productsRes = await fetch('/.netlify/functions/products', { 
          headers: { 'accept': 'application/json' },
          cache: 'no-cache'
        });
        
        if (productsRes.ok) {
          const products = await productsRes.json();
          if(Array.isArray(products?.data)){
            // Update local storage with fresh data
            localStorage.setItem(PRODUCTS_KEY, JSON.stringify(products.data));
            localStorage.setItem(PRODUCTS_KEY + ':ts', String(Date.now()));
            
            // Trigger UI update
            emit('rpd:products-updated');
            
            // Also sync categories if available
            try {
              const categoriesRes = await fetch('/.netlify/functions/categories', { 
                headers: { 'accept': 'application/json' },
                cache: 'no-cache'
              });
              if (categoriesRes.ok) {
                const categories = await categoriesRes.json();
                if(Array.isArray(categories?.data)){
                  this.setCategories(categories.data);
                }
              }
            } catch(e) {
              console.error('Categories sync failed, continuing with products:', e);
            }
            
            return true;
          }
        }
      } catch(e) {
        console.error('Background sync failed:', e);
      }
      return false;
    },
    getProducts: async function(){
      try {
        // Try to get fresh data from API first
        const response = await fetch('/.netlify/functions/products', {
          headers: { 'accept': 'application/json' },
          cache: 'no-cache'
        });
        
        if (response.ok) {
          const data = await response.json();
          if (data && Array.isArray(data.data)) {
            // Save to localStorage for offline use
            localStorage.setItem(PRODUCTS_KEY, JSON.stringify(data.data));
            return data.data;
          }
        }
        
        // Fallback to local storage if API fails
        const saved = localStorage.getItem(PRODUCTS_KEY);
        if (saved) return JSON.parse(saved);
      } catch(e) { 
        console.error('Error fetching products:', e);
        // Fallback to local storage on error
        try {
          const saved = localStorage.getItem(PRODUCTS_KEY);
          if (saved) return JSON.parse(saved);
        } catch(e2) { console.error('Failed to load products from cache:', e2); }
      }
      
      // Final fallback to bundled products if nothing else works
      return (typeof window !== 'undefined' && Array.isArray(window.RPD_PRODUCTS)) 
        ? window.RPD_PRODUCTS 
        : [];
    },
    setProducts: async function(list){
      const products = list || [];
      // Update local storage first for immediate UI feedback
      localStorage.setItem(PRODUCTS_KEY, JSON.stringify(products));
      localStorage.setItem(PRODUCTS_KEY + ':ts', String(Date.now()));
      
      // Sync to API in the background
      try {
        await fetch('/.netlify/functions/products', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(products)
        });
      } catch (e) {
        console.error('Failed to sync products to API:', e);
      }
      
      // Notify all tabs of the update
      emit('rpd:products-updated');
      
      return Promise.resolve();
    },

    // Categories
    getCategories(){
      try {
        const raw = localStorage.getItem(CATS_KEY);
        if(raw){
          const arr = JSON.parse(raw)||[];
          if(Array.isArray(arr) && arr.length) return arr;
        }
      } catch{}
      // Seed from products or defaults
      try {
        const prods = this.getProducts();
        const cats = Array.from(new Set((prods||[]).map(p=>p && p.category).filter(Boolean)));
        if(cats.length){ localStorage.setItem(CATS_KEY, JSON.stringify(cats)); return cats; }
      } catch{}
      const defaults = ['Trending Gadgets','Cute & Funny','Home & Kitchen Hacks'];
      try { localStorage.setItem(CATS_KEY, JSON.stringify(defaults)); } catch{}
      return defaults;
    },
    setCategories(list){
      const arr = Array.from(new Set((list||[]).map(s=> String(s||'').trim()).filter(Boolean)));
      localStorage.setItem(CATS_KEY, JSON.stringify(arr));
      try { localStorage.setItem(CATS_KEY+':ts', String(Date.now())); } catch{}
      // Sync to API immediately and wait for completion
      const apiPromise = apiPost(API_CATEGORIES, arr);
      emit('rpd:categories-updated');
      return arr; // Return array for compatibility, but API sync happens in background
    },

    getLeads(){ try { return JSON.parse(localStorage.getItem(LEADS_KEY)||'[]'); } catch { return []; } },
    addLead(lead){
      const leads = this.getLeads();
      leads.unshift({ ts: Date.now(), ...(lead||{}) });
      localStorage.setItem(LEADS_KEY, JSON.stringify(leads));
    },

    getOrders(){ try { return JSON.parse(localStorage.getItem(ORDERS_KEY)||'[]'); } catch { return []; } },
    addOrder(order){
      const orders = this.getOrders();
      orders.unshift(order);
      localStorage.setItem(ORDERS_KEY, JSON.stringify(orders));
    },
    updateOrderStatus(id, status){
      const orders = this.getOrders();
      const idx = orders.findIndex(o=>o.id===id);
      if(idx>-1){ orders[idx].status = status; localStorage.setItem(ORDERS_KEY, JSON.stringify(orders)); }
    },
    // Header init: burger, search, cart count
    initHeader(){
      const navToggle = qs('#navToggle');
      const navMenu = qs('#navMenu');
      const headerEl = qs('.header');
      if(navToggle && navMenu){
        // Ensure safe button behavior and ARIA
        try { navToggle.setAttribute('type','button'); } catch{}
        const isMobile = ()=> window.innerWidth < 768;
        const menuIsOpen = ()=> !navMenu.classList.contains('hidden');
        const setAria = ()=> navToggle.setAttribute('aria-expanded', menuIsOpen() ? 'true' : 'false');
        const applyBodyFlag = ()=> { document.body.classList.toggle('nav-open', isMobile() && menuIsOpen()); };
        // Ensure starting state on mobile: hidden
        try { if(isMobile()){ navMenu.classList.add('hidden'); navMenu.classList.remove('open'); } } catch{}
        const openMenu = ()=>{ navMenu.classList.remove('hidden'); navMenu.classList.add('open'); setAria(); applyBodyFlag(); };
        const closeMenu = ()=>{ navMenu.classList.add('hidden'); navMenu.classList.remove('open'); setAria(); applyBodyFlag(); };
        const toggleNav = ()=>{ menuIsOpen() ? closeMenu() : openMenu(); };
        if(!navToggle.__rpdHeaderBound){
          navToggle.addEventListener('click', (e)=>{ e.preventDefault(); e.stopPropagation(); toggleNav(); });
          // Close on outside click
          document.addEventListener('click', (e)=>{ if(!navMenu.contains(e.target) && e.target!==navToggle){ closeMenu(); } });
          // Close menu on link click (mobile UX)
          qsa('a', navMenu).forEach(a=> a.addEventListener('click', ()=> { closeMenu(); }));
          // Close when switching to desktop width
          window.addEventListener('resize', ()=>{
            if(!isMobile()){
              // Desktop: clear mobile state
              navMenu.classList.remove('hidden');
              navMenu.classList.remove('open');
            } else {
              // Back to mobile: keep menu closed by default
              navMenu.classList.add('hidden');
            }
            setAria(); applyBodyFlag();
          });
          navToggle.__rpdHeaderBound = true;
        }
        setAria();
      }
      // Scroll shadow state
      function applyScrollState(){
        if(!headerEl) return;
        if(window.scrollY > 2) headerEl.classList.add('scrolled');
        else headerEl.classList.remove('scrolled');
      }
      applyScrollState();
      if(!window.__rpd_headerScrollBound){
        window.addEventListener('scroll', applyScrollState, { passive: true });
        window.__rpd_headerScrollBound = true;
      }
      // Active nav link
      try {
        const cur = location.pathname.split('/').pop() || 'index.html';
        qsa('.nav a').forEach(a=>{
          const href = a.getAttribute('href');
          if(href === cur) a.classList.add('active'); else a.classList.remove('active');
        });
      } catch{}
      // Desktop sliding underline indicator (hover only)
      try {
        const nav = qs('.nav');
        if(nav && !nav.__rpdIndBound){
          let ind = nav.querySelector('.nav-indicator');
          if(!ind){
            ind = document.createElement('div');
            ind.className = 'nav-indicator';
            nav.appendChild(ind);
          }
          const links = qsa('a', nav);
          function moveTo(el){
            if(!el) return;
            const nr = nav.getBoundingClientRect();
            const lr = el.getBoundingClientRect();
            ind.style.left = `${(lr.left - nr.left) + nav.scrollLeft}px`;
            ind.style.width = `${lr.width}px`;
          }
          // Hover/focus behavior: show underline only when hovering/focusing
          links.forEach(a=>{
            a.addEventListener('mouseenter', ()=> { nav.classList.add('hovering'); moveTo(a); });
            a.addEventListener('focus', ()=> { nav.classList.add('hovering'); moveTo(a); });
            a.addEventListener('mouseleave', ()=> { /* no-op; container handles hide */ });
            a.addEventListener('blur', ()=> { nav.classList.remove('hovering'); ind.style.width = '0px'; });
          });
          nav.addEventListener('mouseleave', ()=> { nav.classList.remove('hovering'); ind.style.width = '0px'; });
          window.addEventListener('resize', ()=> { if(nav.classList.contains('hovering')){ const el = document.querySelector('.nav a:hover'); if(el) moveTo(el); } });
          nav.__rpdIndBound = true;
        }
      } catch{}
      // Ensure logo image is placed at left of brand name
      try {
        const brand = qs('.logo');
        if(brand && !brand.querySelector('img.logo__img')){
          const img = document.createElement('img');
          img.src = 'assets/img/logo.png';
          img.alt = 'Reel Pe Deal logo';
          img.className = 'logo__img';
          brand.prepend(img);
        }
      } catch{}
      // If gate is needed, route Home and Logo to welcome.html
      try {
        if(needsGate()){
          const logo = document.querySelector('.logo');
          if(logo) logo.setAttribute('href', 'welcome.html');
          document.querySelectorAll('.nav a').forEach(a=>{
            if(a.textContent.trim().toLowerCase()==='home') a.setAttribute('href','welcome.html');
          });
        }
      } catch(e) {}
      const forms = [qs('#headerSearch')].filter(Boolean);
      const isShop = /shop\.html?$/.test(location.pathname.toLowerCase());
      forms.forEach(form=>{
        if(form.__rpdSubmitBound) return;
        form.addEventListener('submit',(e)=>{
          e.preventDefault();
          const val = form.querySelector('input').value.trim();
          if(isShop){
            const url = new URL(location.href);
            if(val) url.searchParams.set('q', val); else url.searchParams.delete('q');
            history.replaceState({}, '', url);
            try { RPD.refreshShopView(); } catch{}
          } else {
            const url = new URL('shop.html', location.href);
            if(val) url.searchParams.set('q', val);
            location.href = url.toString();
          }
        });
        form.__rpdSubmitBound = true;
      });

      // Live suggestions dropdown for header search (Home + Shop)
      try {
        const wrap = qs('#headerSearch');
        const input = wrap?.querySelector('input');
        if(wrap && input && !wrap.__rpdSuggestBound){
          let box = qs('.suggest', wrap);
          if(!box){
            box = document.createElement('div');
            box.className = 'suggest';
            box.innerHTML = '<ul></ul>';
            wrap.appendChild(box);
          }
          const ul = box.querySelector('ul');
          let items = [];
          let active = -1;

          const getMatches = (q)=>{
            const term = (q||'').trim().toLowerCase();
            if(!term) return [];
            try {
              const list = RPD.getProducts();
              return list.filter(p=>p.name.toLowerCase().includes(term)).slice(0,6);
            } catch { return []; }
          };
          const open = ()=>{ box.classList.add('open'); };
          const close = ()=>{ box.classList.remove('open'); active=-1; };
          const render = (list)=>{
            items = list;
            active = -1;
            if(!list.length){ ul.innerHTML=''; close(); return; }
            ul.innerHTML = list.map((p,i)=>`
              <li data-idx="${i}">
                <span class="title">${p.name}</span>
                <span class="meta">${p.category}</span>
              </li>
            `).join('');
            open();
          };

          // Click selection
          ul.addEventListener('click', (e)=>{
            const li = e.target.closest('li');
            if(!li) return;
            const idx = Number(li.dataset.idx||-1);
            const sel = items[idx];
            if(!sel) return;
            input.value = sel.name;
            const onShop = /shop\.html?$/.test(location.pathname.toLowerCase());
            if(onShop){
              const url = new URL(location.href);
              if(input.value) url.searchParams.set('q', input.value); else url.searchParams.delete('q');
              history.replaceState({}, '', url);
              RPD.refreshShopView();
            } else {
              const u = new URL('shop.html', location.href);
              if(input.value) u.searchParams.set('q', input.value);
              location.href = u.toString();
            }
            close();
          });

          // Keyboard navigation
          input.addEventListener('keydown', (e)=>{
            if(!box.classList.contains('open')) return;
            if(['ArrowDown','ArrowUp','Enter','Escape'].includes(e.key)) e.preventDefault();
            if(e.key==='ArrowDown'){
              active = Math.min(items.length-1, active+1);
            } else if(e.key==='ArrowUp'){
              active = Math.max(0, active-1);
            } else if(e.key==='Enter'){
              if(active>-1){
                const sel = items[active];
                if(sel){
                  input.value = sel.name;
                  const onShop = /shop\.html?$/.test(location.pathname.toLowerCase());
                  if(onShop){
                    const url = new URL(location.href);
                    if(input.value) url.searchParams.set('q', input.value); else url.searchParams.delete('q');
                    history.replaceState({}, '', url);
                    RPD.refreshShopView();
                  } else {
                    const u = new URL('shop.html', location.href);
                    if(input.value) u.searchParams.set('q', input.value);
                    location.href = u.toString();
                  }
                  close();
                }
              }
            } else if(e.key==='Escape'){
              close();
            }
            // update active UI
            qsa('li', ul).forEach((li,i)=> li.classList.toggle('active', i===active));
          });

          // Input: compute suggestions (works across pages)
          let ti;
          input.addEventListener('input', ()=>{
            clearTimeout(ti);
            ti = setTimeout(()=>{ render(getMatches(input.value)); }, 120);
          });

          document.addEventListener('click', (e)=>{ if(!wrap.contains(e.target)) close(); });
          wrap.__rpdSuggestBound = true;
        }
      } catch {}
      // Home page: no live filtering (but suggestions remain active above)
      try {
        const headerSearch = qs('#headerSearch input');
        if(headerSearch && qs('#featuredGrid')){
          // Only pre-fill from q param if present; do not bind input listener
          try { const q = (new URL(location.href)).searchParams.get('q'); if(q) headerSearch.value = q; } catch{}
        }
      } catch {}
      this.updateCartCount();

      // Background sync from API (safe on all pages)
      this.syncFromApi && this.syncFromApi();

      // Smooth cross-user syncing:
      // - Poll backend periodically
      // - Sync when tab becomes visible, gains focus, or comes online
      // - React to localStorage changes from other tabs (same browser)
      try {
        if(!window.__rpd_syncBound){
          window.__rpd_syncBound = true;
          // Poll every 30 seconds (lightweight GET to Netlify Functions)
          window.__rpd_syncTimer = setInterval(()=>{ try{ RPD.syncFromApi && RPD.syncFromApi(); }catch{} }, 30000);
          // Visibility/focus/network triggers
          const trigger = ()=>{ try{ RPD.syncFromApi && RPD.syncFromApi(); }catch{} };
          document.addEventListener('visibilitychange', ()=>{ if(document.visibilityState==='visible') trigger(); });
          window.addEventListener('focus', trigger);
          window.addEventListener('online', trigger);
          // Cross-tab updates via localStorage timestamp keys
          window.addEventListener('storage', (e)=>{
            try {
              if(!e) return;
              if(e.key === (PRODUCTS_KEY+':ts')){ emit('rpd:products-updated'); }
              if(e.key === (CATS_KEY+':ts')){ emit('rpd:categories-updated'); }
              // Also react when base keys themselves change (e.g., set by API sync in another tab)
              if(e.key === PRODUCTS_KEY){ emit('rpd:products-updated'); }
              if(e.key === CATS_KEY){ emit('rpd:categories-updated'); }
            } catch {}
          });
        }
      } catch {}

      // Auto-refresh views after background sync so new browsers see latest data without manual refresh
      try {
        const onProductsUpdated = ()=>{
          // Home featured grid
          if(document.querySelector('#featuredGrid')){
            try { RPD.refreshFeaturedView && RPD.refreshFeaturedView(); } catch{}
          }
          // Shop grid
          if(document.querySelector('#shopGrid')){
            try { RPD.refreshShopView && RPD.refreshShopView(); } catch{}
          }
        };
        document.removeEventListener('rpd:products-updated', onProductsUpdated);
        document.addEventListener('rpd:products-updated', onProductsUpdated);
      } catch{}

      // Inject professional user avatar menu
      try {
        const actions = qs('.header__actions');
        if(actions){
          const existing = qs('#userMenu', actions);
          existing && existing.remove();
          const user = getUser();
          const wrap = document.createElement('div');
          wrap.id = 'userMenu';
          wrap.className = 'user-menu';
          if(user){
            const firstName = (user.name||'').trim().split(' ')[0] || 'Account';
            const initial = (firstName[0]||'U').toUpperCase();
            wrap.innerHTML = `
              <button class="user-menu__btn" id="userMenuBtn" aria-haspopup="menu" aria-expanded="false">
                <span class="avatar" aria-hidden="true">${initial}</span>
                <span class="user-menu__name">${firstName}</span>
                <span aria-hidden="true">▾</span>
              </button>
              <div class="user-menu__dropdown" id="userDropdown" role="menu">
                <a href="profile.html" role="menuitem">Profile</a>
                <button id="logoutBtnHeader" role="menuitem">Logout</button>
              </div>
            `;
          } else {
            wrap.innerHTML = `<a class="btn btn--primary" href="welcome.html">Login</a>`;
          }
          actions.appendChild(wrap);

          // Bind interactions if logged in
          const btn = qs('#userMenuBtn', wrap);
          const dropdown = qs('#userDropdown', wrap);
          if(btn && dropdown){
            function closeMenu(){ wrap.classList.remove('open'); btn.setAttribute('aria-expanded','false'); }
            function toggleMenu(){ const open = wrap.classList.toggle('open'); btn.setAttribute('aria-expanded', open ? 'true' : 'false'); }
            btn.addEventListener('click', (e)=>{ e.stopPropagation(); toggleMenu(); });
            document.addEventListener('click', (e)=>{ if(!wrap.contains(e.target)) closeMenu(); });
            document.addEventListener('keydown', (e)=>{ if(e.key==='Escape') closeMenu(); });
          }
          const lo = qs('#logoutBtnHeader', wrap);
          lo && lo.addEventListener('click', ()=> { RPD.logout(); });
        }
      } catch {}
    },

    enforceGate: enforceGate,

    updateCartCount(){
      const count = Cart.count();
      qsa('#cartCount').forEach(el=> el.textContent = count);
    },

    // Home
    renderFeatured(containerId){
      const prods = this.getProducts();
      const top = prods.slice(0, 20);
      renderGrid(containerId, top);
    },

    // Live filter Featured grid on Home using current tab and header search + pagination
    refreshFeaturedView(){
      const gridId = 'featuredGrid';
      const grid = qs('#'+gridId);
      if(!grid) return;
      // Ensure pager container exists
      let pager = qs('#featuredPager');
      if(!pager){
        pager = document.createElement('div');
        pager.id = 'featuredPager';
        pager.className = 'pager';
        grid.insertAdjacentElement('afterend', pager);
      }
      const tabs = qsa('.section .tabs .tab');
      const activeCat = (tabs.find(t=>t.classList.contains('active'))||tabs[0])?.dataset?.cat || 'all';
      const searchForm = qs('#headerSearch');
      const val = searchForm?.querySelector('input')?.value?.trim().toLowerCase() || '';
      const PER_PAGE = 20;
      const url = new URL(location.href);
      const fpage = Math.max(1, parseInt(url.searchParams.get('fpage')||'1',10)||1);

      function renderPager(total, currentPage){
        if(!pager) return;
        const pages = Math.max(1, Math.ceil(total / PER_PAGE));
        if(pages <= 1){ pager.innerHTML = ''; return; }
        const clamp = (n)=> Math.min(pages, Math.max(1, n));
        const items = [];
        items.push(`<button data-pg="${clamp(currentPage-1)}" ${currentPage<=1?'disabled':''} aria-label="Previous">« Prev</button>`);
        const maxButtons = 7;
        let start = Math.max(1, currentPage - 2);
        let end = Math.min(pages, start + maxButtons - 1);
        start = Math.max(1, end - maxButtons + 1);
        if(start > 1){ items.push(`<button data-pg="1">1</button>`); if(start > 2) items.push('<span class="dots">…</span>'); }
        for(let i=start;i<=end;i++) items.push(`<button data-pg="${i}" ${i===currentPage?'class=\"active\"':''}>${i}</button>`);
        if(end < pages){ if(end < pages-1) items.push('<span class="dots">…</span>'); items.push(`<button data-pg="${pages}">${pages}</button>`); }
        items.push(`<button data-pg="${clamp(currentPage+1)}" ${currentPage>=pages?'disabled':''} aria-label="Next">Next »</button>`);
        pager.innerHTML = items.join('');
        pager.querySelectorAll('button[data-pg]').forEach(btn=>{
          btn.addEventListener('click', ()=>{
            const pg = parseInt(btn.getAttribute('data-pg')||'1',10)||1;
            const newUrl = new URL(location.href);
            newUrl.searchParams.set('fpage', String(pg));
            history.replaceState({}, '', newUrl);
            RPD.refreshFeaturedView();
          });
        });
      }

      let full = RPD.getProducts().slice();
      if(activeCat && activeCat!=='all') full = full.filter(p=>p.category===activeCat);
      if(val) full = full.filter(p=>p.name.toLowerCase().includes(val));
      const total = full.length;
      const start = (fpage-1) * PER_PAGE;
      const end = start + PER_PAGE;
      const list = full.slice(start, end);
      renderGrid(gridId, list);
      renderPager(total, fpage);
    },

    initFeaturedTabs(){
      // Build tabs from categories: All + categories from storage
      function rebuild(){
        const wrap = qs('.section .tabs');
        if(!wrap) return;
        const cats = (RPD.getCategories && RPD.getCategories()) || [];
        const btns = ['all', ...cats];
        wrap.innerHTML = btns.map((c,i)=>`<button class="tab ${i===0?'active':''}" data-cat="${c}">${c==="all"? 'All' : c}</button>`).join('');
        // Bind clicks
        qsa('.section .tabs .tab').forEach(tab=>{
          tab.addEventListener('click', ()=>{
            qsa('.section .tabs .tab').forEach(t=>t.classList.remove('active'));
            tab.classList.add('active');
            // Reset featured page to 1 on tab change
            const url = new URL(location.href);
            url.searchParams.set('fpage', '1');
            history.replaceState({}, '', url);
            RPD.refreshFeaturedView();
          });
        });
        // Initial render respecting current search text
        RPD.refreshFeaturedView();
      }
      // Initial build
      rebuild();
      // Rebuild when categories list changes (from Admin or API sync)
      try { document.addEventListener('rpd:categories-updated', rebuild); } catch{}
    },

    // Testimonials: add Indian testimonials and rotate one-by-one every 10s
    initTestimonials(){
      const section = qs('#testimonials');
      if(!section) return;
      const grid = qs('.testimonials', section) || section.querySelector('.grid');
      if(!grid) return;

      // Ensure single-item view style
      grid.classList.add('one-by-one');

      // Seed Indian-flavoured testimonials (only add if name not already present)
      const seeds = [
        { img: 'https://randomuser.me/api/portraits/men/62.jpg', name: 'Rahul', stars: 5, text: 'Loved the Bluetooth speaker—sound is solid and battery lasts long. Great value!'},
        { img: 'https://randomuser.me/api/portraits/women/15.jpg', name: 'Priya', stars: 5, text: 'Cute lamp arrived quickly and looks amazing on my desk. Totally worth it.'},
        { img: 'https://randomuser.me/api/portraits/men/14.jpg', name: 'Vikram', stars: 4, text: 'Kitchen chopper saves so much time. Build quality is good for the price.'},
        { img: 'https://randomuser.me/api/portraits/women/39.jpg', name: 'Neha', stars: 5, text: 'Mini projector turned our room into a theatre. Kids absolutely love it!'},
        { img: 'https://randomuser.me/api/portraits/men/28.jpg', name: 'Kabir', stars: 5, text: 'Smartwatch looks premium and the health tracking is accurate. Happy with it.'}
      ];

      const existingNames = new Set(qsa('.testimonial h4', grid).map(h=>h.textContent.trim().toLowerCase()));
      const makeStars = (n)=> '★★★★★'.slice(0, Math.max(0, Math.min(5, n))) + (n<5 ? '☆☆☆☆☆'.slice(0, 5-n) : '');

      seeds.forEach(t=>{
        if(existingNames.has((t.name||'').toLowerCase())) return;
        const art = document.createElement('article');
        art.className = 'testimonial';
        art.innerHTML = `
          <img src="${t.img}" alt="${t.name}">
          <div class="stars" aria-label="${t.stars} stars">${makeStars(t.stars)}</div>
          <p>${t.text}</p>
          <h4>${t.name}</h4>
        `;
        grid.appendChild(art);
      });

      const items = qsa('.testimonial', grid);
      if(!items.length) return;
      let idx = 0;

      // Build pagination dots
      let dotsWrap = section.querySelector('.testi-dots');
      if(!dotsWrap){
        dotsWrap = document.createElement('div');
        dotsWrap.className = 'testi-dots';
        section.appendChild(dotsWrap);
      } else { dotsWrap.innerHTML = ''; }
      dotsWrap.innerHTML = items.map((_, i)=>`<button type="button" aria-label="Show testimonial ${i+1}"></button>`).join('');
      const dots = qsa('button', dotsWrap);
      dots.forEach((b, i)=> b.addEventListener('click', ()=>{ idx = i; show(idx, true); }));

      const show = (i, byClick=false)=>{
        items.forEach((el, j)=> el.classList.toggle('active', j===i));
        dots.forEach((d, j)=> d.classList.toggle('active', j===i));
      };
      show(idx);

      // Auto rotate every 10s
      let timer = setInterval(()=>{ idx = (idx+1) % items.length; show(idx); }, 10000);
      // Pause on hover for better UX
      grid.addEventListener('mouseenter', ()=>{ clearInterval(timer); });
      grid.addEventListener('mouseleave', ()=>{ clearInterval(timer); timer = setInterval(()=>{ idx = (idx+1) % items.length; show(idx); }, 10000); });

      // Swipe/drag to navigate
      const next = ()=>{ idx = (idx+1) % items.length; show(idx); };
      const prev = ()=>{ idx = (idx-1+items.length) % items.length; show(idx); };
      const restart = ()=>{ clearInterval(timer); timer = setInterval(()=>{ next(); }, 10000); };
      let startX = null, tracking = false;
      const threshold = 40; // px
      const onStart = (x)=>{ startX = x; tracking = true; clearInterval(timer); };
      const onMove = (x)=>{ if(!tracking || startX===null) return; /* optional: visual feedback */ };
      const onEnd = (x)=>{
        if(!tracking || startX===null) return restart();
        const dx = x - startX;
        if(dx <= -threshold) next();
        else if(dx >= threshold) prev();
        tracking = false; startX = null; restart();
      };
      // Touch
      grid.addEventListener('touchstart', (e)=>{ if(e.touches && e.touches[0]) onStart(e.touches[0].clientX); }, {passive:true});
      grid.addEventListener('touchmove', (e)=>{ if(e.touches && e.touches[0]) onMove(e.touches[0].clientX); }, {passive:true});
      grid.addEventListener('touchend', (e)=>{ const x = (e.changedTouches && e.changedTouches[0]) ? e.changedTouches[0].clientX : startX; onEnd(x||0); }, {passive:true});
      // Mouse
      grid.addEventListener('mousedown', (e)=>{ onStart(e.clientX); grid.style.cursor='grabbing'; });
      window.addEventListener('mousemove', (e)=>{ onMove(e.clientX); });
      window.addEventListener('mouseup', (e)=>{ if(tracking){ onEnd(e.clientX); grid.style.cursor=''; } });
    },

    // Shop page
    initShop(){
      const gridId = 'shopGrid';
      const searchForm = qs('#headerSearch');
      const params = parseQuery();
      const q = params.q?.toLowerCase() || '';
      const catParam = params.cat || '';
      const pageParam = Math.max(1, parseInt(params.page||'1', 10) || 1);
      const PER_PAGE = 20;
      const getTabs = ()=> qsa('.shop__controls .tabs .tab, .tabs .tab');
      const gridEl = qs('#'+gridId);
      // Ensure pager container exists
      let pager = qs('#shopPager');
      if(!pager && gridEl){
        pager = document.createElement('div');
        pager.id = 'shopPager';
        pager.className = 'pager';
        gridEl.insertAdjacentElement('afterend', pager);
      }

      function renderPager(total, currentPage, onGo){
        if(!pager) return;
        const pages = Math.max(1, Math.ceil(total / PER_PAGE));
        if(pages <= 1){ pager.innerHTML = ''; return; }
        const clamp = (n)=> Math.min(pages, Math.max(1, n));
        const items = [];
        items.push(`<button data-pg="${clamp(currentPage-1)}" ${currentPage<=1?'disabled':''} aria-label="Previous">« Prev</button>`);
        // Render up to 7 buttons: 1, ..., around current, ..., last
        const maxButtons = 7;
        let start = Math.max(1, currentPage - 2);
        let end = Math.min(pages, start + maxButtons - 1);
        start = Math.max(1, end - maxButtons + 1);
        if(start > 1){ items.push(`<button data-pg="1">1</button>`); if(start > 2) items.push('<span class="dots">…</span>'); }
        for(let i=start;i<=end;i++){
          items.push(`<button data-pg="${i}" ${i===currentPage?'class="active"':''}>${i}</button>`);
        }
        if(end < pages){ if(end < pages-1) items.push('<span class="dots">…</span>'); items.push(`<button data-pg="${pages}">${pages}</button>`); }
        items.push(`<button data-pg="${clamp(currentPage+1)}" ${currentPage>=pages?'disabled':''} aria-label="Next">Next »</button>`);
        pager.innerHTML = items.join('');
        pager.querySelectorAll('button[data-pg]').forEach(btn=>{
          btn.addEventListener('click', ()=>{
            const pg = parseInt(btn.getAttribute('data-pg')||'1',10)||1;
            onGo(clamp(pg));
          });
        });
      }

      function apply(cat, page=1){
        const val = (searchForm?.querySelector('input')?.value || '').toLowerCase().trim();
        let full = RPD.getProducts().slice();
        if(cat && cat!=='all') full = full.filter(p=>p.category===cat);
        if(val) full = full.filter(p=>p.name.toLowerCase().includes(val));
        const total = full.length;
        const start = (page-1) * PER_PAGE;
        const end = start + PER_PAGE;
        const list = full.slice(start, end);
        renderGrid(gridId, list);
        // Render/Update pager
        renderPager(total, page, (pg)=>{
          // Update URL
          const url = new URL(location.href);
          url.searchParams.set('page', String(pg));
          history.replaceState({}, '', url);
          apply(cat, pg);
        });
      }

      function injectCounts(){
        try{
          const products = RPD.getProducts();
          const counts = products.reduce((acc,p)=>{ const c=p.category||''; acc[c]=(acc[c]||0)+1; return acc; },{});
          const tabs = getTabs();
          tabs.forEach(tab=>{
            const old = tab.querySelector('.badge'); old && old.remove();
            const cat = tab.dataset.cat;
            const b = document.createElement('span');
            b.className = 'badge';
            b.textContent = cat==='all' ? products.length : (counts[cat]||0);
            tab.appendChild(b);
          });
        } catch{}
      }

      function rebuildTabs(){
        const wrap = qs('.shop__controls .tabs') || qs('.tabs');
        if(!wrap) return;
        const cats = (RPD.getCategories && RPD.getCategories()) || [];
        const btns = ['all', ...cats];
        wrap.innerHTML = btns.map((c,i)=>`<button class="tab ${i===0?'active':''}" data-cat="${c}">${c==='all'?'All':c}</button>`).join('');
        const tabs = getTabs();
        tabs.forEach(tab=>{
          tab.addEventListener('click', ()=>{
            getTabs().forEach(t=>t.classList.remove('active'));
            tab.classList.add('active');
            // Reset to page 1 on category change
            const url = new URL(location.href);
            url.searchParams.set('page', '1');
            history.replaceState({}, '', url);
            apply(tab.dataset.cat, 1);
            try{ moveIndicator(tab); } catch{}
          });
        });
        // Apply URL params and initial search
        if(q){ const inp = searchForm?.querySelector('input'); if(inp) inp.value = q; }
        if(catParam){
          const tabMatch = Array.from(tabs).find(t=>t.dataset.cat===catParam);
          if(tabMatch){
            tabs.forEach(t=>t.classList.remove('active'));
            tabMatch.classList.add('active');
            apply(catParam, pageParam);
            try{ moveIndicator(tabMatch); } catch{}
          } else { apply('all', pageParam); }
        } else { apply('all', pageParam); }
        injectCounts();
      }

      // Initial build
      rebuildTabs();

      // Keep indicator aligned on resize/scroll
      function reposition(){
        const tabs = getTabs();
        const active = Array.from(tabs).find(t=>t.classList.contains('active'))||tabs[0];
        try{ moveIndicator(active); } catch{}
      }
      window.addEventListener('resize', reposition);
      const tabsWrap = (getTabs()[0]||{})?.closest ? (getTabs()[0]?.closest('.tabs')) : null;
      tabsWrap && tabsWrap.addEventListener('scroll', reposition, { passive: true });

      // Search handlers
      searchForm && searchForm.addEventListener('submit', (e)=>{
        e.preventDefault();
        const val = searchForm.querySelector('input').value.trim();
        const url = new URL(location.href);
        if(val) url.searchParams.set('q', val); else url.searchParams.delete('q');
        url.searchParams.set('page', '1');
        history.replaceState({}, '', url);
        const tabs = getTabs();
        const activeCat = (Array.from(tabs).find(t=>t.classList.contains('active'))||tabs[0]).dataset.cat;
        apply(activeCat, 1);
      });

      if(searchForm){
        const input = searchForm.querySelector('input');
        if(input){
          let t;
          input.addEventListener('input', ()=>{
            clearTimeout(t);
            t = setTimeout(()=>{
              const val = input.value.trim();
              const url = new URL(location.href);
              if(val) url.searchParams.set('q', val); else url.searchParams.delete('q');
              url.searchParams.set('page', '1');
              history.replaceState({}, '', url);
              const tabs = getTabs();
              const activeCat = (Array.from(tabs).find(t=>t.classList.contains('active'))||tabs[0]).dataset.cat;
              apply(activeCat, 1);
            }, 150);
          });
        }
      }

      // Rebuild/refresh on data updates
      try { document.addEventListener('rpd:categories-updated', rebuildTabs); } catch{}
      try {
        document.addEventListener('rpd:products-updated', ()=>{
          injectCounts();
          const tabs = getTabs();
          const activeCat = (Array.from(tabs).find(t=>t.classList.contains('active'))||tabs[0]).dataset.cat;
          const page = Math.max(1, parseInt((new URL(location.href)).searchParams.get('page')||'1',10)||1);
          apply(activeCat, page);
        });
      } catch{}
    },

    // Re-render only the shop grid using current UI state (no re-binding events)
    refreshShopView(){
      const gridId = 'shopGrid';
      const grid = qs('#'+gridId);
      if(!grid) return;
      const tabs = qsa('.tabs .tab');
      const activeCat = (tabs.find(t=>t.classList.contains('active'))||tabs[0])?.dataset?.cat || 'all';
      const searchForm = qs('#headerSearch');
      const val = searchForm?.querySelector('input')?.value?.trim() || '';
      const PER_PAGE = 20;
      const url = new URL(location.href);
      const page = Math.max(1, parseInt(url.searchParams.get('page')||'1',10)||1);
      let full = RPD.getProducts().slice();
      if(activeCat && activeCat!=='all') full = full.filter(p=>p.category===activeCat);
      if(val) full = full.filter(p=>p.name.toLowerCase().includes(val.toLowerCase()));
      const start = (page-1)*PER_PAGE;
      const end = start + PER_PAGE;
      const slice = full.slice(start, end);
      renderGrid(gridId, slice);
      // Update pager if present
      const pager = qs('#shopPager');
      if(pager){
        const pages = Math.max(1, Math.ceil(full.length / PER_PAGE));
        pager.querySelectorAll('button[data-pg]').forEach(btn=>{
          btn.toggleAttribute('disabled', false);
        });
        pager.innerHTML = '';
        // Minimal rebuild to avoid duplicating logic
        const evt = new Event('rpd:products-updated');
        document.dispatchEvent(evt);
      }
    },

    // Background sync from API -> update localStorage and emit events
    async syncFromApi(){
      // Products
      try {
        const list = await apiGet(API_PRODUCTS);
        if(Array.isArray(list)){
          const prev = JSON.stringify(this.getProducts());
          const next = JSON.stringify(list);
          if(prev !== next){
            localStorage.setItem(PRODUCTS_KEY, next);
            // Also ping timestamp key so other tabs fire storage listeners
            try { localStorage.setItem(PRODUCTS_KEY+':ts', String(Date.now())); } catch{}
            emit('rpd:products-updated');
          }
        }
      } catch{}
      // Categories
      try {
        const cats = await apiGet(API_CATEGORIES);
        if(Array.isArray(cats)){
          const prev = JSON.stringify(this.getCategories());
          const next = JSON.stringify(cats);
          if(prev !== next){
            localStorage.setItem(CATS_KEY, next);
            // Also ping timestamp key so other tabs fire storage listeners
            try { localStorage.setItem(CATS_KEY+':ts', String(Date.now())); } catch{}
            emit('rpd:categories-updated');
          }
        }
      } catch{}
    },

    // Cart / Checkout
    renderCart(){
      const wrap = qs('#cartItems');
      if(!wrap) return;
      const items = Cart.get();
      if(!items.length){
        wrap.innerHTML = '<p class="muted">Your cart is empty. Explore the <a href="shop.html">Shop</a>.</p>';
      } else {
        wrap.innerHTML = items.map(i=>`
          <div class="cart__item" data-id="${i.id}">
            <img src="${i.image}" alt="${i.name}" />
            <div style="flex:1">
              <div class="title">${i.name}</div>
              <div class="muted">${format(i.price)}</div>
              <div class="qty">
                <button data-dec="${i.id}">-</button>
                <span>${i.qty}</span>
                <button data-inc="${i.id}">+</button>
                <button class="btn" data-rem="${i.id}" style="margin-left:8px">Remove</button>
              </div>
            </div>
          </div>
        `).join('');
      }

      function refreshTotals(){
        const items = Cart.get();
        const subtotal = items.reduce((a,i)=>a + i.price*i.qty, 0);
        const totalEl = qs('#total');
        const subEl = qs('#subtotal');
        if(subEl) subEl.textContent = format(subtotal);
        if(totalEl) totalEl.textContent = format(subtotal);
      }

      refreshTotals();

      // Bind qty and remove
      qsa('[data-inc], [data-dec], [data-rem]', wrap).forEach(btn=>{
        btn.addEventListener('click', ()=>{
          const id = btn.dataset.inc || btn.dataset.dec || btn.dataset.rem;
          const items = Cart.get();
          const it = items.find(x=>x.id===id);
          if(!it) return;
          if(btn.dataset.inc){ Cart.setQty(id, it.qty+1); }
          else if(btn.dataset.dec){ Cart.setQty(id, Math.max(1, it.qty-1)); }
          else if(btn.dataset.rem){ Cart.remove(id); }
          // Re-render section
          RPD.renderCart();
        });
      });

      // (WhatsApp UI removed): no bindings needed

      const checkoutBtn = qs('#checkoutBtn');
      checkoutBtn && checkoutBtn.addEventListener('click', ()=>{
        const items = Cart.get();
        if(!items.length){ alert('Cart is empty'); return; }
        const customer = getUser() || {};
        const total = items.reduce((a,i)=>a + i.price*i.qty, 0);
        // Validate checkout address
        const lineEl = qs('#coAddrLine');
        const lmEl = qs('#coAddrLandmark');
        const locEl = qs('#coAddrLocality');
        const stEl = qs('#coAddrState');
        const zipEl = qs('#coAddrZip');
        const altEl = qs('#coAltPhone');
        const line = lineEl?.value?.trim()||'';
        const landmark = lmEl?.value?.trim()||'';
        const locality = locEl?.value?.trim()||'';
        const state = stEl?.value?.trim()||'';
        const zip = (zipEl?.value||'').trim();
        const altPhoneRaw = (altEl?.value||'').trim();
        const altPhone = altPhoneRaw.replace(/\D/g,'');
        if(!line || !landmark || !locality || !/^\d{6}$/.test(zip)){
          alert('Please enter Address, Landmark, Locality and a valid 6-digit Pincode.');
          return;
        }
        if(altPhone && !/^\d{10}$/.test(altPhone)){
          alert('Alternate phone must be 10 digits if provided.');
          return;
        }
        const address = { line, landmark, locality, state, zip, altPhone };
        try { RPD.setAddress && RPD.setAddress(address); } catch{}
        const order = {
          id: 'ORD-' + Date.now(),
          ts: Date.now(),
          items,
          total,
          status: 'new',
          address,
          customer: {
            name: (customer.name||'').trim() || undefined,
            email: (customer.email||'').trim() || undefined,
            phone: (customer.phone||'').trim() || undefined
          }
        };
        RPD.addOrder(order);
        // Automatically open WhatsApp with order details
        try {
          // Fixed business WhatsApp number (country code + number, digits only)
          const BUSINESS_WA = '917006506721';
          const lines = [];
          lines.push('New Order from Reel Pe Deal');
          lines.push(`Order ID: ${order.id}`);
          const name = (customer.name || '').trim();
          if(name) lines.push(`Customer: ${name}`);
          if(customer.phone) lines.push(`Phone: ${customer.phone}`);
          if(customer.email) lines.push(`Email: ${customer.email}`);
          // Address block
          lines.push('');
          lines.push('Delivery Address:');
          lines.push(line);
          lines.push(`Landmark: ${landmark}`);
          lines.push(`Locality: ${locality}`);
          if(state) lines.push(`State: ${state}`);
          lines.push(`Pincode: ${zip}`);
          if(altPhone) lines.push(`Alt Phone: ${altPhone}`);
          lines.push('');
          lines.push('Items:');
          items.forEach(it=>{
            lines.push(`• ${it.name} x ${it.qty} — ₹${(it.price*it.qty).toLocaleString('en-IN')}`);
          });
          lines.push('');
          lines.push(`Total: ₹${total.toLocaleString('en-IN')}`);
          const msg = encodeURIComponent(lines.join('\n'));
          // Always route to business WA number; fallback to generic share if missing
          const digits = BUSINESS_WA && /^\d{9,15}$/.test(BUSINESS_WA) ? BUSINESS_WA : '';
          const url = digits ? `https://wa.me/${digits}?text=${msg}` : `https://wa.me/?text=${msg}`;
          window.open(url, '_blank');
        } catch {}
        Cart.clear();
        RPD.renderCart();
        try { location.href = `order.html?id=${encodeURIComponent(order.id)}`; }
        catch { alert('Order placed! (demo)'); }
      });
    },

    // Prefill checkout address if present
    initCheckout(){
      try {
        const a = RPD.getAddress && RPD.getAddress();
        if(a){
          const f = {
            line: qs('#coAddrLine'),
            landmark: qs('#coAddrLandmark'),
            locality: qs('#coAddrLocality'),
            state: qs('#coAddrState'),
            zip: qs('#coAddrZip'),
            altPhone: qs('#coAltPhone')
          };
          f.line && (f.line.value = a.line||'');
          f.landmark && (f.landmark.value = a.landmark||'');
          f.locality && (f.locality.value = a.locality||a.city||'');
          f.state && (f.state.value = a.state||'');
          f.zip && (f.zip.value = a.zip||'');
          f.altPhone && (f.altPhone.value = a.altPhone||'');
        }
      } catch{}
    },

    // Floating WhatsApp on Home
    initHomeWhatsApp(){
      try {
        const btn = document.getElementById('waFloatBtn');
        const toast = document.getElementById('waToast');
        const close = document.getElementById('waToastClose');
        if(!btn || !toast) return;
        // Show toast for ~60s
        toast.classList.add('show');
        let hidden = false;
        const hide = ()=>{ if(hidden) return; hidden = true; toast.classList.remove('show'); };
        close && close.addEventListener('click', hide);
        // Auto hide after 60s
        setTimeout(hide, 60*1000);
        // Click opens WhatsApp chat to business number
        const BUSINESS_WA = '917006506721';
        const defaultMsg = encodeURIComponent('Hi! I have a query about a product.');
        const url = BUSINESS_WA && /^\d{9,15}$/.test(BUSINESS_WA)
          ? `https://wa.me/${BUSINESS_WA}?text=${defaultMsg}`
          : `https://wa.me/?text=${defaultMsg}`;
        btn.addEventListener('click', ()=>{ window.open(url, '_blank'); });
      } catch{}
    },

    // Newsletter
    initNewsletter(){
      const form = qs('#newsletterForm');
      if(!form) return;
      form.addEventListener('submit', async (e)=>{
        // Either let Formspree handle or show a quick success for demo
        // e.preventDefault();
        // alert('Thanks for subscribing!');
        // form.reset();
        try {
          const email = form.querySelector('input[type="email"], input[name="email" ]')?.value?.trim();
          if(email){ RPD.addLead({ email, source: 'newsletter' }); }
        } catch {}
      });
    },

    // Contact form helper
    initContact(){
      const form = qs('#contactForm');
      if(!form) return;
      form.addEventListener('submit', ()=>{
        try{
          const name = form.querySelector('#name')?.value?.trim();
          const email = form.querySelector('#email')?.value?.trim();
          const phone = form.querySelector('#phone')?.value?.trim();
          RPD.addLead({ name, email, phone, source: 'contact' });
        } catch{}
      });
    },

    // Profile page init: user info, edit, order history
    initProfile(){
      const u = getUser();
      if(!u){ try { location.href = 'welcome.html'; } catch{} return; }

      // Fill overview
      try {
        const info = qs('#profileInfo');
        if(info){
          info.innerHTML = `
            <div><strong>Name:</strong> ${u.name||'-'}</div>
            <div><strong>Email:</strong> ${u.email||'-'}</div>
            <div><strong>Phone:</strong> ${u.phone||'-'}</div>
          `;
        }
      } catch{}

      // Edit form
      try {
        const form = qs('#profileForm');
        if(form){
          const nameEl = qs('#pName');
          const emailEl = qs('#pEmail');
          const phoneEl = qs('#pPhone');
          const msgEl = qs('#profileMsg');
          nameEl && (nameEl.value = u.name||'');
          emailEl && (emailEl.value = u.email||'');
          phoneEl && (phoneEl.value = u.phone||'');
          form.addEventListener('submit', (e)=>{
            e.preventDefault();
            const name = nameEl?.value?.trim()||'';
            const phone = (phoneEl?.value||'').replace(/\D/g,'');
            if(!name){ msgEl.textContent = 'Name is required.'; msgEl.style.display='block'; return; }
            if(!/^\d{10}$/.test(phone)){ msgEl.textContent = 'Enter a valid 10-digit phone.'; msgEl.style.display='block'; return; }
            // Persist to rpd_user
            const updated = { name, email: u.email, phone };
            localStorage.setItem('rpd_user', JSON.stringify(updated));
            // Sync rpd_users_v1 if present
            try {
              const users = JSON.parse(localStorage.getItem('rpd_users_v1')||'[]');
              const idx = users.findIndex(x=>x.email===u.email);
              if(idx>-1){ users[idx].name = name; users[idx].phone = phone; localStorage.setItem('rpd_users_v1', JSON.stringify(users)); }
            } catch{}
            // Update overview + header
            const info = qs('#profileInfo');
            if(info){ info.innerHTML = `
              <div><strong>Name:</strong> ${name}</div>
              <div><strong>Email:</strong> ${u.email}</div>
              <div><strong>Phone:</strong> ${phone}</div>
            `; }
            msgEl.textContent = 'Profile updated successfully.';
            msgEl.style.display = 'block';
            RPD.initHeader();
          });
        }
      } catch{}

      // Logout button on profile page
      try { const lo = qs('#logoutBtn'); lo && lo.addEventListener('click', ()=> RPD.logout()); } catch{}

      // Orders list
      try {
        const wrap = qs('#ordersWrap');
        const empty = qs('#ordersEmpty');
        if(!wrap) return;
        const all = RPD.getOrders();
        const list = all.filter(o=> (o.customer?.email||'').toLowerCase() === (u.email||'').toLowerCase());
        if(!list.length){ wrap.innerHTML = ''; empty && (empty.style.display='block'); return; }
        empty && (empty.style.display='none');
        wrap.innerHTML = list.map(o=>{
          const date = new Date(o.ts||Date.now()).toLocaleString();
          const itemsCount = (o.items||[]).reduce((a,i)=>a + (i.qty||0), 0);
          const status = o.status || 'new';
          return `
            <div class="cart__item">
              <img src="${(o.items&&o.items[0]&&o.items[0].image)||'https://via.placeholder.com/86'}" alt="order" />
              <div style="flex:1">
                <div class="title">${o.id} • ${itemsCount} item(s)</div>
                <div class="muted">Placed: ${date}</div>
                <div class="muted">Status: <strong>${status}</strong></div>
                <div class="muted">Total: <strong>${format(o.total||0)}</strong></div>
                <div style="margin-top:6px"><a class="btn" href="order.html?id=${encodeURIComponent(o.id)}">View details</a></div>
              </div>
            </div>
          `;
        }).join('');
      } catch{}

      // Address form
      try {
        const addrForm = qs('#profileAddressForm');
        if(addrForm){
          const a = RPD.getAddress();
          addrForm.querySelector('#addrLine') && (addrForm.querySelector('#addrLine').value = a?.line||'');
          addrForm.querySelector('#addrCity') && (addrForm.querySelector('#addrCity').value = a?.city||'');
          addrForm.querySelector('#addrState') && (addrForm.querySelector('#addrState').value = a?.state||'');
          addrForm.querySelector('#addrZip') && (addrForm.querySelector('#addrZip').value = a?.zip||'');
          const msg = qs('#addressMsg');
          addrForm.addEventListener('submit', (e)=>{
            e.preventDefault();
            const line = addrForm.querySelector('#addrLine')?.value?.trim();
            const city = addrForm.querySelector('#addrCity')?.value?.trim();
            const state = addrForm.querySelector('#addrState')?.value?.trim();
            const zip = addrForm.querySelector('#addrZip')?.value?.trim();
            if(!line || !city || !state || !/^\d{5,6}$/.test(zip||'')){
              msg.textContent = 'Please enter full address and a valid 5-6 digit pincode.'; msg.style.display='block'; return;
            }
            RPD.setAddress({ line, city, state, zip });
            msg.textContent = 'Address saved.'; msg.style.display='block';
          });
        }
      } catch{}

      // Change password form
      try {
        const cpForm = qs('#changePwdForm');
        if(cpForm){
          const err = qs('#pwdMsg');
          cpForm.addEventListener('submit', async (e)=>{
            e.preventDefault();
            err.style.display = 'none';
            const cur = cpForm.querySelector('#curPwd')?.value||'';
            const np = cpForm.querySelector('#newPwd')?.value||'';
            const np2 = cpForm.querySelector('#newPwd2')?.value||'';
            if(np.length<6){ err.textContent='New password must be at least 6 characters.'; err.style.display='block'; return; }
            if(np!==np2){ err.textContent='Passwords do not match.'; err.style.display='block'; return; }
            try {
              const users = JSON.parse(localStorage.getItem('rpd_users_v1')||'[]');
              const idx = users.findIndex(x=>x.email===(u.email||'').toLowerCase());
              if(idx===-1){ err.textContent='Account not found.'; err.style.display='block'; return; }
              const enc = new TextEncoder();
              const hash = async (pw)=>{
                const buf = await crypto.subtle.digest('SHA-256', enc.encode(pw));
                return Array.from(new Uint8Array(buf)).map(b=>b.toString(16).padStart(2,'0')).join('');
              };
              const ok = !users[idx].passwordHash || users[idx].passwordHash === await hash(cur);
              if(!ok){ err.textContent='Current password is incorrect.'; err.style.display='block'; return; }
              users[idx].passwordHash = await hash(np);
              localStorage.setItem('rpd_users_v1', JSON.stringify(users));
              err.textContent='Password updated.'; err.style.display='block';
              cpForm.reset();
            } catch(e){ err.textContent='Unable to update password.'; err.style.display='block'; }
          });
        }
      } catch{}
    },

    // Address helpers
    getAddress(){ try { return JSON.parse(localStorage.getItem(ADDRESS_KEY)||'null'); } catch { return null; } },
    setAddress(addr){ localStorage.setItem(ADDRESS_KEY, JSON.stringify(addr||null)); },

    // Order detail page
    initOrderDetail(){
      const params = new URLSearchParams(location.search);
      const id = params.get('id');
      if(!id){
        const head = document.getElementById('orderHead');
        if(head) head.querySelector('.title').textContent = 'Order not found';
        return;
      }
      const orders = this.getOrders();
      const o = orders.find(x=>x.id===id);
      const head = document.getElementById('orderHead');
      if(!o){ if(head) head.querySelector('.title').textContent = 'Order not found'; return; }
      if(head){
        const when = new Date(o.ts).toLocaleString();
        head.innerHTML = `<div class="card__body">
          <div class="title">${o.id} • ${o.items?.length||0} item(s)</div>
          <div class="muted">Placed: ${when}</div>
          <div class="muted">Status: <strong>${o.status||'new'}</strong></div>
          <div class="muted">Total: <strong>${format(o.total||0)}</strong></div>
        </div>`;
      }
      // Timeline based on status
      const steps = ['new','packed','shipped','out_for_delivery','delivered'];
      const timeline = document.getElementById('orderTimeline');
      if(timeline){
        const idx = Math.max(0, steps.indexOf((o.status||'new')));
        timeline.innerHTML = steps.map((s,i)=>{
          const label = {
            new: 'Order Placed',
            packed: 'Packed',
            shipped: 'Shipped',
            out_for_delivery: 'Out for delivery',
            delivered: 'Delivered'
          }[s] || s;
          const cls = i<=idx ? 'done' : '';
          return `<li class="${cls}">${label}</li>`;
        }).join('');
      }
      // Items
      const itemsWrap = document.getElementById('orderItems');
      if(itemsWrap){
        itemsWrap.innerHTML = (o.items||[]).map(i=>`
          <div class="cart__item">
            <img src="${i.image}" alt="${i.name}" />
            <div style="flex:1">
              <div class="title">${i.name}</div>
              <div class="muted">Qty: ${i.qty} • Price: ${format(i.price)}</div>
            </div>
          </div>
        `).join('');
      }
    }
  };

  // Auto-run welcome gate on load
  ensureProductsInitialized();
  try { enforceGate(); } catch(e) {}
  // Cross-tab/product updates: auto-refresh views when products change
  try {
    window.addEventListener('storage', (e)=>{
      if(!e) return;
      const k = e.key || '';
      if(k===PRODUCTS_KEY || k===PRODUCTS_KEY+':ts'){
        // Re-render featured on Home
        try { if(document.getElementById('featuredGrid')) RPD.refreshFeaturedView(); } catch{}
        // Re-render shop grid on Shop
        try { if(document.getElementById('shopGrid')) RPD.refreshShopView(); } catch{}
      }
    });
  } catch {}
  document.addEventListener('DOMContentLoaded', ()=>{
    try { enforceGate(); } catch(e) {}
    // Init header and testimonials rotator if present
    try { RPD.initHeader(); } catch{}
    try { RPD.initTestimonials(); } catch{}
    // Auto-refresh product views if products change (e.g., via Admin)
    try {
      window.addEventListener('storage', (e)=>{
        // Products live refresh across tabs
        if(e.key===PRODUCTS_KEY || e.key===PRODUCTS_KEY+':ts'){
          if(qs('#featuredGrid')){ RPD.renderFeatured('featuredGrid'); }
          if(qs('#shopGrid')){ RPD.refreshShopView(); }
        }
        // Orders live refresh across tabs (sync status updates from Admin)
        if(e.key===ORDERS_KEY){
          // If on order detail page, re-render the view so timeline/status updates
          if(qs('#orderTimeline') || qs('#orderHead')){
            try { RPD.initOrderDetail(); } catch{}
          }
        }
      });
    } catch{}
  });
})();

// RPD (Reel Pe Deal) Admin API - Add this after the main app code
window.RPD = {
  // Products
  getProducts: () => {
    try {
      const data = localStorage.getItem(PRODUCTS_KEY);
      return data ? JSON.parse(data) : [];
    } catch { return []; }
  },

  setProducts: async (products) => {
    try {
      localStorage.setItem(PRODUCTS_KEY, JSON.stringify(products));
      localStorage.setItem(PRODUCTS_KEY + ':ts', Date.now().toString());

      // Try to sync with server
      const response = await fetch(API_PRODUCTS, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ products })
      });

      if (response.ok) {
        // Trigger events for other tabs
        window.dispatchEvent(new CustomEvent('rpd:products-updated'));
        return true;
      }
      return false;
    } catch (error) {
      console.error('Failed to sync products:', error);
      return false;
    }
  },

  // Categories
  getCategories: () => {
    try {
      const data = localStorage.getItem(CATS_KEY);
      return data ? JSON.parse(data) : ['Trending Gadgets', 'Cute & Funny', 'Home & Kitchen Hacks'];
    } catch { return ['Trending Gadgets', 'Cute & Funny', 'Home & Kitchen Hacks']; }
  },

  setCategories: async (categories) => {
    try {
      localStorage.setItem(CATS_KEY, JSON.stringify(categories));
      localStorage.setItem(CATS_KEY + ':ts', Date.now().toString());

      // Try to sync with server
      const response = await fetch(API_CATEGORIES, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ categories })
      });

      if (response.ok) {
        window.dispatchEvent(new CustomEvent('rpd:categories-updated'));
        return true;
      }
      return false;
    } catch (error) {
      console.error('Failed to sync categories:', error);
      return false;
    }
  },

  // Leads
  getLeads: () => {
    try {
      const data = localStorage.getItem(LEADS_KEY);
      return data ? JSON.parse(data) : [];
    } catch { return []; }
  },

  // Orders
  getOrders: () => {
    try {
      const data = localStorage.getItem(ORDERS_KEY);
      return data ? JSON.parse(data) : [];
    } catch { return []; }
  },

  updateOrderStatus: (orderId, status) => {
    try {
      const orders = RPD.getOrders();
      const orderIndex = orders.findIndex(o => o.id === orderId);
      if (orderIndex !== -1) {
        orders[orderIndex].status = status;
        localStorage.setItem(ORDERS_KEY, JSON.stringify(orders));
        return true;
      }
      return false;
    } catch (error) {
      console.error('Failed to update order status:', error);
      return false;
    }
  },

  // Sync from API
  syncFromApi: async () => {
    try {
      // Sync products
      const productsResponse = await fetch(API_PRODUCTS);
      if (productsResponse.ok) {
        const productsData = await productsResponse.json();
        if (productsData.products) {
          localStorage.setItem(PRODUCTS_KEY, JSON.stringify(productsData.products));
        }
      }

      // Sync categories
      const categoriesResponse = await fetch(API_CATEGORIES);
      if (categoriesResponse.ok) {
        const categoriesData = await categoriesResponse.json();
        if (categoriesData.categories) {
          localStorage.setItem(CATS_KEY, JSON.stringify(categoriesData.categories));
        }
      }

      return true;
    } catch (error) {
      console.error('Failed to sync from API:', error);
      return false;
    }
  },

  // UI Helper methods (referenced in app.js)
  refreshFeaturedView: () => {
    const featuredGrid = document.getElementById('featuredGrid');
    if (featuredGrid) {
      RPD.renderFeatured('featuredGrid');
    }
  },

  refreshShopView: () => {
    const shopGrid = document.getElementById('shopGrid');
    if (shopGrid) {
      RPD.renderShop('shopGrid');
    }
  },

  renderFeatured: (containerId) => {
    const container = document.getElementById(containerId);
    if (!container) return;

    const products = RPD.getProducts().slice(0, 8);
    container.innerHTML = products.map(p => `
      <div class="product-card" data-id="${p.id}">
        <img src="${p.image}" alt="${p.name}" loading="lazy" />
        <div class="product-card__content">
          <h3>${p.name}</h3>
          <div class="product-card__price">
            <span class="current">${format(p.price)}</span>
            ${p.mrp ? `<span class="original">${format(p.mrp)}</span>` : ''}
          </div>
          <div class="product-card__rating">
            ${'★'.repeat(Math.floor(p.rating || 0))}${'☆'.repeat(5 - Math.floor(p.rating || 0))}
            <span>(${p.reviews || 0})</span>
          </div>
        </div>
      </div>
    `).join('');
  },

  renderShop: (containerId) => {
    const container = document.getElementById(containerId);
    if (!container) return;

    const products = RPD.getProducts();
    container.innerHTML = products.map(p => `
      <div class="product-card" data-id="${p.id}">
        <img src="${p.image}" alt="${p.name}" loading="lazy" />
        <div class="product-card__content">
          <h3>${p.name}</h3>
          <div class="product-card__price">
            <span class="current">${format(p.price)}</span>
            ${p.mrp ? `<span class="original">${format(p.mrp)}</span>` : ''}
          </div>
          <div class="product-card__rating">
            ${'★'.repeat(Math.floor(p.rating || 0))}${'☆'.repeat(5 - Math.floor(p.rating || 0))}
            <span>(${p.reviews || 0})</span>
          </div>
        </div>
      </div>
    `).join('');
  },

  initHeader: () => {
    // Initialize header functionality
    const searchForm = document.getElementById('headerSearch');
    if (searchForm) {
      searchForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const query = e.target.querySelector('input').value;
        if (query) {
          // Simple search implementation
          const products = RPD.getProducts();
          const results = products.filter(p =>
            p.name.toLowerCase().includes(query.toLowerCase()) ||
            p.category.toLowerCase().includes(query.toLowerCase())
          );
          console.log('Search results:', results);
        }
      });
    }
  },

  initTestimonials: () => {
    // Initialize testimonials rotator if present
    const testimonials = document.querySelectorAll('.testimonial');
    if (testimonials.length > 1) {
      let current = 0;
      setInterval(() => {
        testimonials[current].style.display = 'none';
        current = (current + 1) % testimonials.length;
        testimonials[current].style.display = 'block';
      }, 5000);
    }
  },

  initOrderDetail: () => {
    // Initialize order detail page if present
    const orderId = new URLSearchParams(window.location.search).get('id');
    if (orderId) {
      const orders = RPD.getOrders();
      const order = orders.find(o => o.id === orderId);
      if (order) {
        // Render order details
        const container = document.getElementById('orderDetail');
        if (container) {
          container.innerHTML = `
            <h2>Order #${order.id}</h2>
            <p>Status: ${order.status}</p>
            <p>Total: ${format(order.total)}</p>
          `;
        }
      }
    }
  }
};

// Initialize RPD when the script loads
document.addEventListener('DOMContentLoaded', () => {
  // Ensure products are initialized
  if (typeof ensureProductsInitialized === 'function') {
    ensureProductsInitialized();
  }
});
