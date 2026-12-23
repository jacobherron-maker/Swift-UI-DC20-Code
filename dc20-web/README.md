# DC20 Hub — Web App

DC20 Hub is a cross-platform React and TypeScript companion for building characters, preparing encounters, running combat, and organizing DC20 campaigns. It is the browser-based counterpart to the native macOS SwiftUI app and is configured for Netlify.

## Beta 0.11 workspace

Choose **0.11 Beta** in the rules version menu. A new browser starts with 0.10.5. The edition preference persists on this device, and invitations open the edition that created the party. New 0.11 party and invite IDs start with `b11-`. Unprefixed invitations continue to open 0.10.5.

- **Dashboard** uses the shared sidebar, mobile drawer, search, creation shortcuts, dice, GM Tools and appearance controls. The first 0.11 workspace inherits the device’s theme settings. Later changes belong to that edition.
- **Characters** supports levels 1–20 with the 13 core classes, 15 ancestries, four attribute saves, skill and trade budgets, paths, talents, boons, gear, checks, conditions and resources. Characters have portraits, inventory, currency, equipment, powers, features, companion sheets and notes. The builder allows unfinished characters. Use Notes and Adjustments for feature choices and bonuses that require manual resolution.
- **Library** searches the core chapters, progression tables, spells, maneuvers, equipment and changelog by name, text or page. Check the cited pages for table formatting or ambiguous text.
- **Campaigns** includes solo campaigns, NPCs, notes, connected parties, invitation links, published character sheets and shared inventory. Use **Library → GM Vault** for custom content. The bestiary and supplemental items retain their original sourcebooks. Check older mechanics and apply untracked custom bonuses in Adjustments.
- **Encounters** includes the encounter builder, bestiary, custom monsters and saved combat tracker. The tracker supports initiative, conditions, damage, history, undo and player view. Include hit bonuses when entering damage. **Shared turns & damage** retains the original 0.11 grouped initiative tracker and session notes. It can copy local heroes and enemies from a saved combat. Its enemy HP and turns remain separate. Resolve timing, targeting and effects manually unless explicitly tracked.
- **Backups** saves this edition's private workspace, campaign links and session notes together. Shared party data remains online. Earlier 0.11 saves are supported. Each edition rejects the other edition's backup format.

### Converting a 0.10.5 character

Open **0.11 Beta → Characters → Review conversion** on the desired character. Choose a replacement for any unsupported class or ancestry, then select **Save copy**. Check off review items as you go. **Edit character** reopens the checklist after saving. Cancel discards the draft. Every conversion uses a new ID and starts rested.

Matching powers, equipment, languages and training transfer where possible. The converter copies portraits, coins and matched inventory quantities, and records a snapshot in Notes. Rebuild talents, ancestry traits and class choices, then allocate Save Points. Original characters, campaigns, party links, homebrew, companions and supplemental class builds remain in 0.10.5.

### Development and release checks

The 0.11 catalog and save adapters live in `src/beta11`. The shared views run inside a dedicated Zustand store with no legacy persistence middleware. The hero records supply sheet and combat statistics. Common workspace data is saved in the optional `hub` field. Its per-user browser key is `dc20hub:0.11:<uid>` with a separate local fallback. Signed-in sync uses `hub_state/{uid}/editions/0.11`. Deploy the updated `firebase/firestore.rules` separately and verify owner access, cross-user denial and conflicting writes from two devices before enabling cloud use. Local exports remain available when sync fails.

The checked-in catalog requires no PDF at runtime. To rebuild it, use Python with PyMuPDF 1.26.6 and run the following from `dc20-web`. The importer verifies the supplied edition by SHA-256 and uses the 0.10.5 catalogs to identify renamed powers and classes. Keep the source PDF outside the repository.

```bash
python scripts/export_beta11.py /path/to/DC20_Core_Rules_Beta_0_11.pdf
npm test
npm run lint
npm run build
```

Bump the worker cache name when changing the catalog. For a release check, convert a copy, reload, restore a backup, return to 0.10.5 and verify the original. Verify the cached library after a second online load and an offline reload.

## Beta 0.10.5 feature set

- Comprehensive Rules library with Core, Combat, General, Character Creation, and Classes sections
- 502 searchable reference documents, including conditions, class tables, standalone subclasses, Artificer Rituals, and Infusions
- 160 spells and 30 maneuvers with complete metadata, descriptions, and enhancements
- Six-step DC20 character builder with calculated summary and interactive character sheet
- Uploadable square character avatars optimized for backups and Firestore synchronization
- All 16 supported classes, including Artificer, Psion, and Summoner, plus Psyborn ancestry support
- Correct skill, trade, language, mastery-cap, ancestry-trait, talent, path, equipment, and resource logic
- 98-item equipment catalog with character inventory and equipped-state support
- 31 read-only sourcebook monsters plus a full custom monster builder
- Persistent encounter builder and combat tracker synchronized with characters and custom monsters
- Solo campaign workspaces plus connected party campaigns with GM/player roles, reusable invitation links, live read-only party sheets, shared notes, and shared inventory
- Party characters can be added to the combat tracker with live player-controlled HP
- Standard dice roller and stacked advantage/disadvantage
- Sixteen class-themed palettes plus the default Amethyst Archive palette
- Firebase accounts with email/password and Google sign-in
- Private cross-device cloud synchronization with local fallback and JSON backup export/restore
- Installable web app manifest and offline reference caching

## Run locally

Requirements: Node.js 20.19 or newer. Netlify uses Node 22.

```bash
npm ci
npm run dev
```

Open `http://localhost:5173`.

## Verify a change

```bash
npm run build
npm run lint
npm test
```

The test suite covers character calculations and progression, equipment behavior, monster/encounter/combat rules, persistence migration, and backup restoration.

## Sourcebook intake

The project’s continuing sourcebook intake folder is [DC20 Sourcebooks on Google Drive](https://drive.google.com/drive/folders/167wGgq5lYTC3MZsEh9NsaA4nbA9__9Pu?usp=sharing). Future sourcebooks added there should be audited against the existing reference catalogs before their structured rules are added to the app.

The current supplemental class sources include **DC20 Magazine 01 — Psion v2**, **DC20 Magazine 09 — Psion Subclasses v1.1**, **DC20 Magazine 16 — Artificer**, and **DC20 Magazine 23 — The Summoner v1.0**. The deployable app stores structured reference data only; the PDFs remain in the source folder and are not copied into the public build.

## Accounts, cloud saves, and backups

When Firebase environment variables are configured, DC20 Hub requires an account and automatically synchronizes a user's complete hub between devices. Each account can read and update only its own private Firestore document. Connected party campaigns use separate membership-protected documents: the GM manages membership, each player owns their published character snapshot, and party members share notes and inventory. The browser retains a local copy for resilience, and the header shows the current cloud-save state.

Without those environment variables, the app remains in local-only mode so development and existing deployments continue to work.

Use **Export Data** in the sidebar to download a complete versioned JSON backup. Use **Customize → Import Backup** to restore it in another supported browser or operating system.

## Configure Firebase authentication and Firestore

1. Create a Firebase project on the no-cost Spark plan, then register a Web app from the project overview.
2. Open **Build → Authentication → Sign-in method**. Enable **Email/Password** and **Google**.
3. In **Authentication → Settings → Authorized domains**, add the production Netlify hostname. For local development, also add `localhost` explicitly; Firebase projects created after April 28, 2025 no longer include it automatically.
4. Open **Build → Firestore Database**, create the default database, and select an appropriate region.
5. Open the Firestore **Rules** tab, replace its contents with [`firebase/firestore.rules`](firebase/firestore.rules), and publish the rules. They protect private hub saves and enforce connected-party GM/member permissions. Republish this file after pulling an update that changes the party data model.
6. Copy the corresponding values from the Firebase Web app configuration into these Netlify environment variables, then redeploy:

```text
VITE_FIREBASE_API_KEY=YOUR_WEB_API_KEY
VITE_FIREBASE_AUTH_DOMAIN=YOUR_PROJECT.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=YOUR_PROJECT_ID
VITE_FIREBASE_APP_ID=YOUR_WEB_APP_ID
```

These values identify the Firebase Web app and are intended for browser use. Data privacy is enforced by the published Firestore Security Rules, so do not skip that step or replace them with public-access rules.

## Install on another operating system

Once deployed to HTTPS, supported browsers can install DC20 Hub as an app:

- Windows and Linux: use the browser’s **Install app** option.
- macOS: use Safari’s **Add to Dock** or a Chromium browser’s install option.
- iPhone and iPad: use **Share → Add to Home Screen**.
- Android: use **Install app** or **Add to Home screen**.

The service worker caches the app shell and local reference catalogs for use after an initial online visit. Signed-in user data synchronizes through Firestore while a local browser copy and manual backups provide additional resilience.

## Netlify deployment

The repository root and `dc20-web` directory each contain a compatible Netlify configuration. From the repository root, Netlify runs:

```text
npm --prefix dc20-web ci
npm --prefix dc20-web run build
```

and publishes `dc20-web/dist`.

Cloud-enabled deployments require the four Firebase Web app variables shown above. No environment variables are needed for local-only mode.

## Project layout

```text
dc20-web/
├── firebase/           # Private-save and connected-party Firestore security rules
├── public/data/        # Curated runtime catalogs; no sourcebook PDFs
├── scripts/            # Reproducible Swift-to-JSON source exporters
├── src/components/     # Layout, builder, sheet, and module views
├── src/data/           # Curated UI data such as class palettes
├── src/hooks/          # Validated catalog loaders
├── src/store/          # Versioned Zustand persistence and migrations
├── src/types/          # DC20 domain models
└── src/utils/          # Rules calculations and synchronization logic
```

## Distribution note

The deployable tree intentionally contains no sourcebook PDFs, ZIP archives, or raw PDF/OCR text. The structured reference catalogs still contain rules-facing material. Confirm the publisher’s licensing terms before making a full-reference deployment public or distributing the repository history.
