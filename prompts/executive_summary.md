# Executive Summary — Affiliate Product Site

This is a fast, static, mobile-first product discovery site with affiliate-driven navigation, optional local cart/order flow, and an Admin panel.

## Core Value
- Showcase products with clean pricing (MRP vs discounted), ratings, and reviews.
- Drive traffic via affiliate links (image click) while keeping on-site browsing with category-driven Shop.
- Manage products without a backend (Admin + localStorage).

## Key Features
- Product Cards:
  - Image → opens affiliate/url in new tab (secure).
  - Shop Now → navigates to Shop filtered by the product’s category.
  - Add to Cart → adds only (no navigation) and updates header cart count.
  - Pricing UI → discounted price + strike-through MRP and automatic “-XX%” when MRP > price.
  - Ratings & Reviews → stars (1–5) and count if provided.
- Home Page:
  - Featured products with category tabs.
  - Header search with suggestions.
- Shop Page:
  - Tabs with dynamic counts, live search, URL params `?cat` and `?q`.
- Admin Panel:
  - Login gate (demo: admin/admin123).
  - Products CRUD: Name, MRP, Discounted Price, Category, Rating, Reviews, URL, Image upload.
  - Validation: Price required; MRP ≥ Price if set; Rating in 1–5.
  - Lists Leads and Orders from localStorage.
- Cart/Order (Local):
  - Full cart API; simple checkout; optional WhatsApp deep link for order summary.
- Data:
  - `ensureProductsInitialized()` seeds from `window.RPD_PRODUCTS` and enriches missing `affiliate` without overwriting existing user data.
  - Cross-tab sync refreshes Home/Shop on product updates.

## Tech
- HTML/CSS/Vanilla JS; localStorage; static hosting ready.

## Files
- `index.html`, `shop.html`, `admin.html`, `assets/js/app.js`, `assets/js/products.js`, `assets/css/styles.css`, `photos/`, `netlify.toml`.

## Hand-off
- Detailed spec: `prompts/website_prompt.md`.
- Suggested next steps: toasts for Add-to-Cart, discount ribbon on images, sorting in Shop, backend API migration.
