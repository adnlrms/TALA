# TALA — Tracking and Administration of Learning Assets
**Learning Resource Inventory System** · *Every Resource. Accounted For.*

*Tala* means "record" or "star" in Filipino: a reliable record of every learning resource entrusted to schools.

TALA is a centralized platform for inventorying and monitoring learning resources, instructional materials, equipment, and other assets managed by the LRMS of the **Schools Division of Agusan del Norte**.

| Part | Technology |
|---|---|
| Frontend | Static site on **GitHub Pages** (`frontend/`) |
| Backend | **Google Apps Script** web app (`backend/Code.gs`) |
| Database | **Google Sheets** (tabs: Users, Schools, Resources, Registry, Transactions, Logs, Settings) |
| Photos & backgrounds | **Google Drive** folder `TALA - Images` |

---

## Modules

| Module | What it does |
|---|---|
| **Dashboard** | Inventory overview, statistics and **alerts**: overdue loans, unserviceable items, items due for physical count, schools not reporting, schools without map coordinates. Charts by type, category, condition, source, learning area and grade. Grade × learning-area coverage heatmap. District table and transaction activity. **Fits phones, tablets and desktops.** |
| **School Map** | Map of schools, colour-coded by status, with each school's stock figures. |
| **Resource Registry** | Division **masterlist** of learning resources and equipment. Shows how many schools hold each item. Doubles as the **digital learning resource directory**: add a link to a digital copy, then filter "Digital resource directory". Schools pick from it when encoding inventory. |
| **School Inventory** | Resource records per school. Covers photos, ISBN and barcode scanning, property/serial numbers, quantity, serviceable/unserviceable, on-loan and available counts, and location. |
| **Issuance & Transfers** | **Borrowing**, **Issuance** (e.g., to learners for the school year), **Returns** (partial, damaged, lost), **Transfers** to another school, **Receipts/Deliveries**, and **Disposal/Write-off**. Every transaction updates stock automatically. Overdue loans are flagged. |
| **QR Inventory** | Every registered item gets its own QR code (`TALA:<ItemID>`). **Print 2 × 2 in labels**: 15 per A4 sheet, one per item or one per copy, with the item name, ID and school. TALA offers to print the label right after you register an item. **Inventory check**: the inventory team scans labels one after another with a phone camera, sees each item's details and stock, and marks it **In order**, **Damaged** or **For disposal** (also *Repaired*, *Remove from disposal list*, *Physical count*). Export the session checklist to Excel. |
| **Inventory Reports** | Printable reports (Print / Save as PDF, or Excel) with the division header and signatories. |
| **Audit Trail** | Transaction history and user activities, filterable by user, action, school and date. Schools see their own school's trail. |
| **Settings** | **Branding** (Super Admin): login page and side panel backgrounds from a **Google Drive link** or an upload, with an adjustable overlay. Also: dropdown lists, report header lines and report signatories. |

### Reports
| Report | Super Admin / Admin | School |
|---|---|---|
| Division Inventory Summary (per district, by category and by type) | ✅ | — |
| District Inventory Report (per school) | ✅ | — |
| School Inventory Report (itemized, grouped by category, with signatories) | any school | own school |
| Physical Count Sheet (worksheet for annual inventory) | any school | own school |
| Coverage by Grade & Learning Area | division / district / school | own school |
| Unserviceable & For Disposal | division / district / school | own school |
| Issuance, Borrowing & Transfers (by date range and type) | division / district / school | own school |
| Outstanding & Overdue Loans | division / district / school | own school |
| Reporting & Data Compliance | ✅ | — |

### Roles
| | Super Admin (1) | Admin (max 3) | School (1 per school) |
|---|---|---|---|
| Dashboard, map, reports | whole division | whole division | own school |
| Inventory and transactions | all schools | all schools | own school (can transfer to other schools) |
| Resource Registry | manage | manage | view and add to own inventory |
| Schools | add, import, edit, delete | add, import, edit | edit own profile (enrollment, head, contact, location) |
| Accounts | admins and schools | schools | — |
| Settings: lists and signatories | ✅ | ✅ | — |
| Settings: branding (backgrounds) | ✅ | — | — |
| Audit trail | everything | everything | own school |

---

## Deployment

### 1. Backend (Google Sheets + Apps Script)
1. With the LRMS Google account, create a Google Sheet named `TALA Database`.
2. Open **Extensions → Apps Script**, replace the sample code with all of `backend/Code.gs`, and save.
4. Select **`setup`** and click **Run**. Authorize when asked. This creates all tabs, the default lists and the Super Admin:
   **username** `superadmin`, plus a **random one-time password** shown in the **Execution log**. Sign in right away; you must set your own password.
5. Go to **Deploy → New deployment → Web app**. Set **Execute as: Me** and **Who has access: Anyone**, then **Deploy**. Copy the URL ending in `/exec`.

### 2. Frontend (GitHub Pages)
1. Paste the URL into `API_URL` in `frontend/config.js`.
2. Upload the **contents** of `frontend/` to the root of a GitHub repository (`index.html` at the top level).
3. Go to **Settings → Pages → Deploy from a branch**, choose `main` and `/ (root)`, then **Save**. The site goes live at `https://<account>.github.io/<repo>/`.

### 3. First use
1. Sign in as `superadmin` and set a new password.
2. **Schools → Import CSV**: import all schools from `templates/schools_template.csv`. School accounts are created automatically with **username = School ID** and a **random one-time password per school**. Download the list when it appears (it's shown only once) and send each school its own password privately. They must set a new password at first sign-in.
3. **Accounts**: create up to 3 Admins.
4. **Settings → Branding**: set the login and side panel backgrounds.
5. **Settings → Report signatories**: enter the names for Prepared by, Reviewed by and Approved by.
6. **Resource Registry**: add the common learning resources so schools can pick them.

### Setting a background from Google Drive
Upload the image to Drive → right-click → **Share** → General access: **Anyone with the link (Viewer)** → **Copy link** → paste it in **Settings → Branding** → **Save branding**. You can also use **Upload an image** to send a file directly. Use the overlay slider to keep the text readable.

---

## Updating the backend later
Paste the new `Code.gs`, run **`setup`** once (it safely adds any new columns or tabs and keeps your data), then go to **Deploy → Manage deployments → ✏ Edit → Version: New version → Deploy**. The URL stays the same.

## How the stock numbers work
- **Total quantity** = serviceable + unserviceable.
- **On loan** = copies out on open Borrowing/Issuance transactions.
- **Available** = serviceable − on loan.
- Borrow/Issue: on loan goes up. Return: on loan goes down; damaged copies become unserviceable; lost copies leave the total.
- Transfer: copies leave this school and are added to the receiving school's matching record (or a new one is created there).
- Receive: adds serviceable copies. Dispose: removes unserviceable copies first, and always requires a reason.
- Inventory check: *Damaged* moves copies from serviceable to unserviceable. *For disposal* flags copies, taking unserviceable copies first and turning serviceable ones unserviceable if needed. Flags are reviewed on the **Unserviceable & For Disposal** report; copies leave the inventory only when a **Disposal** transaction is recorded, and that uses flagged copies first. *Repaired* returns copies to service. Every marking is saved in the item's history and the audit trail.
- Print QR labels at **100% / "Actual size"** so each label is exactly 2 × 2 inches.
- Physical count: you enter what's actually on the shelf; copies on loan are added automatically. The date is recorded, and items not counted in 365 days are flagged.

## Printed reports
Every report prints on A4 with the official **SDO Agusan del Norte letterhead**: the **header on the first page only**, and the **footer (address, hotlines, email, website, with the DepEd, Bagong Pilipinas and Division seals) on every page**, aligned left. The header and footer lines span the full page width in both portrait and landscape. Pages are numbered "Page X of Y", and table column headings repeat on each page. Excel copies start with the same letterhead lines.
To change the letterhead, replace `frontend/assets/img/report-header.png` and `report-footer.png`. Don't include the horizontal lines in the images; TALA draws them.

## Security
See **SECURITY.md** for the full review. In short: random one-time passwords, server-enforced password change, instant session revocation, strong password hashing, formula-injection protection, photo access limited to TALA folders, a Content Security Policy, pinned library hashes and clickjacking protection. **Turn on 2-Step Verification for the Google account that owns TALA, and never share the database Sheet.**

## Capacity and performance
| Concern | How TALA handles it |
|---|---|
| **Lots of data** | A Google Sheet holds 10 million cells (about 300,000 inventory records). Resources and transactions are **cached per school**, so a school's screens never re-read the whole division's data. Saves update the cache directly, and single items are found with a one-row lookup. In a 30,000-item test, warm school screens did no full-sheet reads. |
| **Lots of photos** | Photos are **compressed automatically** on the device before upload (max 1400 px, JPEG): a 4–8 MB phone photo becomes about 150–300 KB. They're stored in Google Drive, one folder per school, not in the Sheet. Thumbnails load directly from Drive. Storage depends on the owner account: about 15 GB on a free account (roughly 50,000+ photos), more on DepEd/Workspace accounts. |
| **Many users at once** | Apps Script runs up to 30 requests at the same moment for the owner account. When Google is busy, TALA **retries automatically** (up to 6 times, with increasing waits) and shows "Retrying automatically…". Every save has a unique request ID, so a retried save is **never recorded twice**. Photos upload before the save queue, so the queue only holds the quick sheet update. |
| **Division dashboard** | Shared by all admins and refreshed every 3 minutes. **Refresh** and all **reports** always use the latest data. School dashboards are always live. |

Tips for deadline days: give each district its own encoding schedule. If TALA ever needs hundreds of people saving at the same second, the backend can move to a database service (e.g., Firebase or Supabase) without changing the screens.

## Troubleshooting
| Problem | Fix |
|---|---|
| "Unexpected server response" | Deployment access must be **Anyone**, and `API_URL` must be the `/exec` URL |
| Changes in Code.gs not working | Run `setup`, then deploy a **New version** |
| Background or photos don't show | Share the Drive file as **Anyone with the link**. If your domain blocks that, TALA loads images through the backend instead, which is slower |
| Camera / QR scanner won't open | The site must use **https** (GitHub Pages does), and the camera must be allowed |
| Super Admin locked out | In Apps Script, run **`resetSuperAdminPassword`**. A new one-time password appears in the Execution log |

## Files
```
backend/Code.gs                 Apps Script backend
frontend/index.html             App shell
frontend/config.js              ← your Web app URL, names, tagline, map center, loan days
frontend/manifest.json          Install-as-app settings
frontend/assets/style.css       Styles
frontend/assets/img/            TALA logo, app icons, report-header.png / report-footer.png (official letterhead)
frontend/assets/js/theme.js     Theme + frame protection (runs first)
frontend/assets/js/core.js      Shared: API, UI, branding, router, letterhead
frontend/assets/js/main.js      Starts the app
frontend/assets/js/dashboard.js Dashboard
frontend/assets/js/inventory.js Resource Registry, School Inventory, item details, physical count
frontend/assets/js/transactions.js  Issuance & Transfers, QR Inventory
frontend/assets/js/reports.js   Inventory Reports
frontend/assets/js/admin.js     Map, Schools, Accounts, Settings, Audit Trail
templates/schools_template.csv  Bulk school import template
```

---
Developed by ADN|LRMS Systems Development Team
