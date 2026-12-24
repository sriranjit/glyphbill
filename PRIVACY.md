# Privacy Policy for GlyphBill

**Effective Date:** December 25, 2026  
**Publisher:** Sri Ranjit M  
**Contact:** sriranjitmohan26@gmail.com  
**Project Website:** https://github.com/sriranjit/glyphbill

## 1. Overview

GlyphBill is a white-label, modular desktop and mobile billing application for tailoring studios, boutiques, retail shops, and service businesses. Every business creates its own isolated workspace with its own branding, team logins, customers, catalog, invoices, and payment ledger.

## 2. Information Collected & Stored

When you create a business workspace or sign in to GlyphBill, we store only the operational data you intentionally enter to run your business:

- **Account Credentials:** Email address and securely hashed password managed through Supabase Auth.
- **Business Profile:** Business name, logo, contact details, UPI ID, GSTIN, invoice footer, and module settings.
- **Business Records:** Customers, tailoring measurement profiles, catalog items, invoices, order workflow stages, and payment ledger entries you record inside your workspace.

GlyphBill does **not**:
- Display third-party advertisements or sell your data to data brokers.
- Collect third-party advertising IDs, behavioral tracking, or location data.

## 3. Multi-Tenant Isolation & Security

- Every business workspace is strictly isolated by organization ID using **PostgreSQL Row-Level Security (RLS)** on the database server.
- Users created by a Shop Admin (Admin or Staff accounts) can access **only** their own business's workspace and are subject to role-based permissions.
- All traffic between GlyphBill (Desktop and Mobile) and the cloud database is encrypted in transit over HTTPS/TLS.
- Offline changes queued on your device are stored locally in browser/app storage and synchronized securely when internet connectivity resumes.

## 4. Data Export, Backup & Deletion

- Shop Admins can export their full business data at any time as JSON backups or Excel workbooks from **Analytics & Cash Book**.
- To request permanent deletion of your account and business workspace data, contact **sriranjitmohan26@gmail.com** from your registered Admin email address.

## 5. Third-Party Services

- **Supabase (PostgreSQL & Authentication):** Used for secure user authentication and isolated cloud synchronization across your desktop and mobile devices.
- **WhatsApp Deep Links (Optional):** When you tap "WhatsApp Bill" or "Ready Alert", GlyphBill opens WhatsApp with a pre-filled text summary on your device; no messages are sent automatically without your action.

## 6. Children's Privacy

GlyphBill is a business billing tool and is not directed at children under 13.

## 7. Changes to This Policy

Updates to this Privacy Policy will be published at this URL with a revised effective date.

## 8. Contact

For privacy questions or data deletion requests, contact **Sri Ranjit M** at **sriranjitmohan26@gmail.com** or open an issue at https://github.com/sriranjit/glyphbill/issues.
