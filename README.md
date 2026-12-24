# GlyphBill

**White-Label Modular Desktop & Mobile Billing Software** — built for boutiques, tailoring studios, retail shops, and service businesses with customizable logo, business name, brand colors, modules, and PostgreSQL Row-Level Security.

## Quick Setup (2 Minutes)

### 1. Create a Fresh Supabase Project (Free Tier)
1. Open [supabase.com/dashboard](https://supabase.com/dashboard) → **New Project** (choose **South Asia / Mumbai `ap-south-1`** for best latency in India).
2. Open **SQL Editor → New Query**, paste the full contents of [`supabase/setup_all.sql`](supabase/setup_all.sql), and click **Run**.
3. Open **Authentication → Providers → Email** and turn **OFF** *Confirm email*.
4. Open **Authentication → Users → Add User** and create your first **Admin** account (check *Auto Confirm User*).
5. Copy **Project URL** and **`anon` / Publishable Key** from **Project Settings → API** into `app/.env` (copy from `app/.env.example`) — or paste them directly inside the GlyphBill Sign-In screen under **Connect Supabase server**.
6. Sign in as your Admin user → complete the 60-second **Workspace Setup Wizard** (upload your logo, enter business name/UPI, pick a preset). Your Admin account is automatically promoted and ready!

### 2. Run Locally
```bash
npm run dev          # Fast browser preview at http://localhost:5175
npm run build        # Production TypeScript check + Vite bundle
```

### 3. Push to Your New GitHub Repo (`sriranjit/glyphbill`)
After creating an empty repository at `https://github.com/new` named **`glyphbill`**:
```bash
cd "/home/software/Documents/Sri Ranjit Notes/glyphbill"
git push -u origin main
```

## Architecture Highlights
- **White-Label Multi-Tenant + Hybrid DB:** One binary supports multiple strictly isolated businesses (`org_id` + PostgreSQL RLS) **or** per-client dedicated Supabase projects via `GB1:` Setup Codes.
- **Modular Presets:** Tailoring & Designer Boutique (24 measurements + custom add-ons + job slips), Hybrid Boutique, General Retail POS (with stock tracking), and Service Workshop.
- **Edge Functions:** [`supabase/functions/manage-staff`](supabase/functions/manage-staff/index.ts) and [`supabase/functions/onboard-business`](supabase/functions/onboard-business/index.ts) for server-side staff and tenant onboarding without exposing `service_role`.
