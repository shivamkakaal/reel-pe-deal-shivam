# Affiliate Product Site — Full Prompt/Specification

## Project Goal
Build a fast, static, mobile-first product discovery site that:
- Renders dynamic product cards with category browsing and search.
- Uses affiliate links on product images only.
- Has a separate "Shop Now" that jumps to a filtered shop view by category.
- Provides an optional local Add to Cart + order flow (no backend).
- Includes an Admin panel to manage products (MRP, discounted price, rating, reviews, URL, image upload).
- Persists data in localStorage, with safe migrations.

## Tech Stack
- HTML, CSS, Vanilla JavaScript
- localStorage for persistence
- Static hosting compatible (Netlify-ready)

## File/Folder Structure
- `index.html` — Home (featured products, category tabs, header search, testimonials)
- `shop.html` — Shop grid with tabs, search, URL-driven filters
- `order.html` — Order placement/checkout page (optional flow)
- `admin.html` — Admin panel (login; tabs for Products/Leads/Orders)
- `welcome.html` — Optional onboarding gate
- `assets/css/styles.css` — Styles
- `assets/js/products.js` — Seed data as `window.RPD_PRODUCTS`
- `assets/js/app.js` — App logic and UI behaviors
- `photos/` — Static images
- `netlify.toml` — Deployment config (optional)

## Data Model
Products are stored under `localStorage` key `rpd_products_v1` with this schema:
```json
{
  "id": "PRD-1234567890",
  "name": "Mini Projector",
  "price": 1499,               // Discounted price (required)
  "mrp": 1999,                  // Optional; if > price, show strike-through + discount %
  "category": "Trending Gadgets",
  "image": "data:image/..." or "photos/xyz.jpg",
  "url": "https://affiliate.example/item",  // Optional product URL
  "affiliate": "https://affiliate.example/item?ref=abc", // Used for image click; falls back to url
  "rating": 4,                  // Optional 1–5
  "reviews": 120                // Optional integer
}
```
Other localStorage keys:
- `rpd_cart_v1` — Array of items `{id,name,price,image,qty}`
- `rpd_user` — Minimal user gating record
- `rpd_orders_v1` — Orders list
- `rpd_leads_v1` — Leads list
- `rpd_address_v1` — Last used checkout address

## Core Behaviors
### Product Cards (Home and Shop)
- Image: opens `product.affiliate || product.url` in a new tab with `rel="noopener noreferrer"`.
- Shop Now: navigates to `shop.html?cat=<product.category>` (browse by category).
- Add to Cart: adds item to cart without navigation; updates cart count.
- Pricing: always show discounted price; if `mrp > price`, show MRP strike-through and a green "-XX%" badge (rounded percentage).
- Ratings/Reviews: if provided, show stars (1–5) and reviews count `(N)`.

### Home (`index.html`)
- Header search with suggestions dropdown (click/keyboard selection).
- Featured products section with category tabs and live refresh via `RPD.refreshFeaturedView()`.
- Optional testimonials carousel (1-by-1 rotation, dots, swipe support).

### Shop (`shop.html`)
- Category tabs with dynamic counts.
- Search input with live filtering; updates URL without reload.
- URL parameters:
  - `?q=<term>` pre-fills and filters by name.
  - `?cat=<Category>` selects the category tab and filters grid.

### Admin (`admin.html`)
- Demo login (User: `admin`, Pass: `admin123`).
- Tabs:
  - Products:
    - Form fields: Name (req), MRP (opt), Discounted Price (req), Category (req), Rating 1–5 (opt), Reviews Count (opt), Product URL (opt), Image upload (Data URL).
    - Table shows: Name, MRP, Price, Category, Rating, Reviews, URL, Image, Actions.
    - Edit pre-fills the form; Save stores to `rpd_products_v1` with validation:
      - Price is required numeric.
      - If MRP set, it must be >= Price.
      - If Rating set, 1 ≤ rating ≤ 5.
  - Leads: renders from `rpd_leads_v1`.
  - Orders: renders from `rpd_orders_v1` with status update buttons.
- Toolbar: open site pages and logout.

### Cart & Orders (Local Flow)
- `Cart` API: `get/save/add/setQty/remove/clear` with header count updates.
- `RPD.renderCart()` renders items, qty controls, totals.
- Checkout: validates address and creates an order in `rpd_orders_v1`. Optionally opens a WhatsApp deep link with order details.

### Data Initialization & Migration
- `ensureProductsInitialized()` runs at startup:
  - Seeds from `window.RPD_PRODUCTS` if no products exist.
  - Safe migration: if any saved product lacks `affiliate`, add it using `product.url` if available, else seed by `id`, else fallback URL. Never overwrite existing user data.
- Cross-tab sync: `storage` listener refreshes Home/Shop grids when products change in another tab.

## Key Functions (in `assets/js/app.js`)
- Data/Migration: `ensureProductsInitialized()`, `RPD.getProducts()`, `RPD.setProducts()`
- Cards/Grid: `productCard(p)`, `renderGrid(containerId, products)`
- Header/Search: `RPD.initHeader()`, suggestions logic, cart count updates
- Home: `RPD.renderFeatured()`, `RPD.initFeaturedTabs()`, `RPD.refreshFeaturedView()`
- Shop: `RPD.initShop()` (tabs, counts, URL params, live search), `RPD.refreshShopView()`
- Cart/Checkout: `Cart.*`, `RPD.renderCart()`
- Auth/Gate: `needsGate()`, `enforceGate()`, `RPD.logout()`

## UX/Accessibility/Security
- Alt text for images (`alt="${p.name}"`).
- External links use `target="_blank"` + `rel="noopener noreferrer"`.
- Semantic headings; ARIA labels for ratings.
- Mobile-friendly tap targets and spacing.

## Categories (example set)
- Trending Gadgets
- Cute & Funny
- Home & Kitchen Hacks

## Example Seed (`assets/js/products.js`)
```js
window.RPD_PRODUCTS = [
  {
    id: "PRD-1",
    name: "Bluetooth Speaker",
    price: 1299,
    mrp: 1699,
    category: "Trending Gadgets",
    image: "photos/speaker.jpg",
    url: "https://affiliate.example/speaker",
    affiliate: "https://affiliate.example/speaker?ref=abc",
    rating: 4,
    reviews: 248
  }
];
```

## Acceptance Criteria
- Image opens affiliate/url in new tab; Shop Now navigates to category-filtered Shop; Add to Cart adds only.
- Discounted price, optional MRP with strike-through and automatic "-XX%" badge.
- Ratings and reviews shown when provided.
- Shop supports `?cat` and `?q` URL params and live search.
- Admin CRUD persists all fields with validation.
- Data migration enriches without overwriting user data.
- Cross-tab updates refresh product grids automatically.

## How to Run
- Serve statically (any local HTTP server). Ensure `assets/js/products.js` loads before `assets/js/app.js`.
- Open `index.html` or `shop.html` for storefront; `admin.html` for management (user: admin, pass: admin123).

## Optional Enhancements
- Toast notification for "Added to cart".
- Discount ribbon over card image.
- Sorting by price/discount/rating on Shop.
- Migrate localStorage to a backend API for multi-user edits.
