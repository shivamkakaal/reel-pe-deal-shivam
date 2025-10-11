# Affiliate Product Site

A fast, static, mobile-first product discovery site with affiliate-driven navigation, optional local cart/order flow, and an Admin panel.

## Quick Links
- Full spec/prompt: `prompts/website_prompt.md`
- Executive summary: `prompts/executive_summary.md`
- Home: `index.html`
- Shop: `shop.html`
- Admin: `admin.html` (demo: admin / admin123)

## Features
- Affiliate image clicks (secure) and category-driven Shop Now.
- Separate Add to Cart with live cart count (no redirect).
- Pricing UI: discounted price, optional MRP strike-through, automatic “-XX%”.
- Ratings (1–5) and reviews count on cards.
- Shop filters by category and search; URL params `?cat` and `?q`.
- Admin CRUD with validation; image upload stored as Data URL.
- localStorage persistence with safe migrations; cross-tab refresh.

## Run Locally
Serve the folder with any static server and open the HTML files in a browser. Ensure `assets/js/products.js` loads before `assets/js/app.js`.

## Next Steps
- Toast for Add-to-Cart
- Discount ribbon on images
- Sort by price/discount/rating in Shop
- Optional backend API for multi-user management
