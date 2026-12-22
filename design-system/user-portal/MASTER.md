# Design System Master File — LotusCare User Portal

> Generated via `ui-ux-pro-max` skill (`--design-system` + `ux` + `html-tailwind` guidelines)
> Location: `design-system/user-portal/MASTER.md`

**Project:** LotusCare User Portal (`/user/*`)
**Category:** Customer Support Portal & Order Tracking Help Center
**Style:** Clean Modern Block-based (soft depth, crisp borders, high contrast, trustworthy commerce blue + warm action accents)

---

## Color Palette

| Role | Hex / Tailwind | Usage |
|---|---|---|
| Primary | `#2563EB` (`blue-600`) | Primary actions, active nav, warranty/order highlights |
| Primary Dark | `#1E40AF` (`blue-800`) | Headings emphasis, hero gradient anchor |
| Secondary | `#0EA5E9` (`sky-500`) | Info badges, shipping state |
| CTA Accent | `#F97316` (`orange-500`) | Delivery highlights / urgent tracking callouts |
| Success | `#059669` (`emerald-600`) | Refund/resolved states, delivered badges |
| Warning | `#D97706` (`amber-600`) | Pending approval, SLA reminders |
| Danger | `#E11D48` (`rose-600`) | Complaint/critical states, errors |
| Background | `#F8FAFC` (`slate-50`) | Page canvas |
| Surface | `#FFFFFF` (`white`) | Cards, modals, tables, navbar |
| Border | `#E2E8F0` (`slate-200`) | Hairline card & table dividers |
| Text Primary | `#0F172A` (`slate-900`) | Titles & body text (contrast > 15:1) |
| Text Muted | `#475569` (`slate-600`) | Helper text, subtitles (contrast > 7:1) |

---

## Typography

- **Font Family:** `Inter` (`var(--font-inter)` — already loaded in `app/layout.tsx` with full Vietnamese glyphs)
- **Monospace:** `font-mono` for codes (`DH-1026`, `TK-882194`, `REF-...`, `WAR-...`, `CMP-...`, `SN-...`) and VND amounts (`tabular-nums`)
- **Scale:**
  - Page H1: `text-2xl sm:text-3xl font-bold tracking-tight text-slate-900`
  - Section H2: `text-lg font-bold text-slate-900`
  - Card Title: `text-sm font-bold text-slate-900`
  - Body: `text-sm text-slate-600 leading-relaxed`
  - Meta / Label: `text-xs font-semibold text-slate-600`

---

## Layout & Spacing Rules

- Consistent `max-w-7xl mx-auto px-4 sm:px-6 lg:px-8` shell across all pages
- Form pages: `max-w-5xl mx-auto` with 2-column layout on desktop (`lg:grid-cols-12`: 8 cols form + 4 cols summary/policy sidebar)
- Card surface: `bg-white rounded-2xl border border-slate-200/90 shadow-sm`
- Interactive cards: `cursor-pointer transition-all duration-200 hover:border-blue-300 hover:shadow-md` (no layout-shifting scale transforms!)
- Always use Lucide SVG icons — **zero emoji icons** in UI labels or status badges
- Always associate `<label htmlFor="...">` with every form control
- Always show explicit **loading skeleton**, **error state with retry**, **empty state with clear CTA**, and **login prompt banner** when unauthenticated (never silent failures!)
- Responsive tables wrapped in `overflow-x-auto` with clean mobile card view where appropriate
- Respect `prefers-reduced-motion` (`motion-reduce:transition-none motion-reduce:animate-none`)

---

## Key New User Portal UX Features

1. **Unified History Hub (`/user/orders`)** — Real page (replacing redirect!) with tabbed navigation:
   - **Đơn hàng** (Orders + expand/collapse items, serial numbers, tracking code, direct CTA buttons: *Hoàn tiền* / *Bảo hành* / *Khiếu nại* pre-filling order code & serial!)
   - **Hoàn tiền** (Refund history + amount + status + evidence link + inline order/evidence supplement)
   - **Bảo hành** (Active warranties + repair/warranty case history + remaining days badge)
   - **Khiếu nại** (Complaint history + severity/SLA due date + department/staff)
   - **Vé hỗ trợ** (Quick summary & link to full `/user/tickets` timeline)
2. **Smart Order / Warranty Picker Component (`OrderPicker.tsx`)** — Reusable across:
   - **`/user/refund`**: loads customer's real orders (`GET /api/portal/orders`), lets user pick an order card → auto-fills `orderCode` & `amount` (editable), supports manual fallback!
   - **`/user/warranty`**: loads customer's real warranties (`GET /api/portal/warranties`) + orders (`GET /api/portal/orders`), lets user pick a device/serial card → auto-fills `serialNumber` & `orderCode` + shows warranty expiry badge!
   - **`/user/complaint`**: loads customer's real orders & tickets, lets user pick an order or ticket to attach as `relatedCode`!
   - **`/user/new`**: optional order selector dropdown/cards to link an order right inside the ticket subject/content!
3. **Consistent Navigation (`user/layout.tsx`)** — Clean single-row floating/sticky navbar highlighting active page with clear links: *Trang Chủ*, *Đơn & Lịch Sử* (`/user/orders`), *Trợ Giúp*, *Vé Hỗ Trợ*, *Thông Báo*, *Gửi Yêu Cầu*, plus *Tư vấn ngay* CTA & user menu.
4. **Zero Internal Jargon Leaks** — Remove internal workflow labels like `"LUỒNG L09"`, `"Luồng L12"`, `"Luồng 1"` from customer-facing badges/copy; replace with human-friendly Vietnamese copy (*Hoàn tiền nhanh*, *Bảo hành chính hãng*, *Khiếu nại ưu tiên*, *Khảo sát hài lòng*).
