# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Primary users are Indonesian livestock farmers (peternak ruminansia: sapi potong, sapi perah, kambing, domba) operating in barns/fields and on desktop/mobile, alongside verified veterinarians (dokter hewan) conducting telehealth consultations and platform administrators monitoring scans, verifications, consultations, and system logs.

## Product Purpose

AniMedix is an integrated veterinary & livestock health ecosystem that connects early AI camera symptom screening, 30-minute QRIS-paid veterinarian teleconsultations, nearby veterinary clinic discovery, digital livestock medical records, farmer community forums, and educational veterinary articles in one unified platform.

## Positioning

Combines instant AI visual symptom screening (`/scan`) directly into verified veterinarian teleconsultation (`/konsultasi/room/[chatId]`) and per-animal digital medical timelines (`/ternak/[id]`), tailored specifically for Indonesian livestock care rather than generic pet clinics.

## Operating Context

Used both outdoors/in-barn on mobile devices (one-handed scanning, quick clinic lookup, active consultation chat) and on desktop for herd record management, article reading, and admin operations. Copy is in Indonesian (with existing English route aliases `/animals`, `/archive`, `/profile`, `/settings`, `/help` preserved).

## Capabilities and Constraints

- Tech stack: Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, TanStack React Query v5, Zustand, Lucide React.
- Must preserve all 34 existing App Router pages and their Indonesian copy, functional flows, mock/API data integrations, and interactive states.
- Target tone: Clinical precision & modern SaaS trust — sharp, clean, high-contrast, authoritative veterinary healthcare.

## Brand Commitments

- Brand name: **AniMedix**
- Committed color palette: Primary Teal (`#133539`, `#1f646b`, `#21abb8`, `#f0fdfa`), Secondary Olive (`#5d7532`, `#7d9e43`, `#9cb958`, `#f7fee7`), Action Coral (`#eb792b`, `#f97316`), Neutral Surface (`#f8fafc`, `#ffffff`, `#e2e8f0`), Semantic Error (`#ef4444`).
- Typography upgraded from rounded/playful `Jua`/`Jaldi` to clinical, high-legibility typography while preserving the committed brand palette.

## Evidence on Hand

- Existing 34 Next.js pages under `frontend/src/app/`
- Design specification in `docs/frontendguide/design.md` and architecture guide in `docs/frontendguide/guidline.md`
- Static assets under `frontend/public/`

## Product Principles

1. **Clinical Trust First:** Every surface communicates veterinary authority, clear hierarchy, and high contrast.
2. **Field-to-Clinic Continuity:** Moving from AI scan to doctor chat, clinic lookup, and animal medical records feels seamless and unified.
3. **Operational Clarity:** Dashboards, tables, timers, and forms prioritize scanability, crisp borders, and unmistakable states over decorative chrome.
4. **Accessible Everywhere:** High legibility (`>= 4.5:1`), visible focus rings, and responsive desktop/mobile ergonomics.

