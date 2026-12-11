# LR Inventory — Learning Resources Inventory System

Division-wide inventory of learning resources for the **Schools Division of Agusan del Norte (LRMS)**.

- **Frontend:** static site hosted on **GitHub Pages** (`frontend/`)
- **Backend:** **Google Apps Script** web app (`backend/Code.gs`)
- **Database:** **Google Sheets** (tabs: Users, Schools, Resources, Logs, Settings)
- **Photos:** **Google Drive** folder `LRIS - Resource Images` (one subfolder per school)

---

## Features

| Area | What it does |
|---|---|
| **Roles** | 1 Super Admin · up to 3 Admins (division level) · 1 account per school (200+ schools) |
| **Inventory** | Add/edit/delete resources. Fields: type, learning area, grade level, curriculum, ISBN/code, publisher, source/funding, year acquired, total copies, serviceable/unserviceable, storage location, remarks |
| **Photos & scanning** | Take photos with the phone camera or upload images (up to 4, compressed automatically). Scan an ISBN barcode or QR code with the camera (or from a photo). An ISBN also fills in the title and publisher from Open Library when it has a record |
| **Data map** | Leaflet map (street + satellite). Each school is colour-coded: meets the target, below target, no inventory yet, or no enrollment data. Circle size shows copies on hand. Set coordinates by typing them, clicking the map, dragging the pin, or using the device's GPS |
| **Dashboard** | KPIs (schools reporting, titles, copies, serviceable %, resources per learner, schools mapped). Charts by type, condition, learning area, grade, source and curriculum. **Grade × Learning-area coverage heatmap** (empty cells are gaps). District table, non-reporting schools, lowest ratios, recent additions. District filter. Print-friendly |
| **Schools** | Add one at a time or **bulk import from CSV** (creates school accounts automatically). Filter schools with missing coordinates or no account |
| **Accounts** | Create admins and school accounts, reset passwords (temporary password + forced change), activate/deactivate, "create missing school accounts" in one click |
| **Lists & Settings** | Edit the dropdown lists (types, learning areas, grade levels, sources, curriculum, levels, districts) without touching code |
| **Exports** | Inventory, schools, district summary and activity log as CSV (opens in Excel or Google Sheets) |
| **Security** | Salted SHA-256 password hashes, 6-hour sessions, lockout after 5 failed logins, role checks on every backend action, activity log |
| **Devices** | Responsive for phones, tablets and desktops. Can be installed as an app (PWA manifest) |

**What each role can do**

| | Super Admin | Admin (max 3) | School (1 per school) |
|---|---|---|---|
| View all schools / division dashboard | ✅ | ✅ | own school only |
| Add/edit inventory | all schools | all schools | own school |
| Add / import / edit schools | ✅ | ✅ | edit own profile (enrollment, head, contact, coordinates) |
| Delete schools | ✅ | — | — |
| Manage Admin accounts | ✅ | — | — |
| Manage School accounts | ✅ | ✅ | — |
| Edit lists, view the activity log | ✅ | ✅ | — |

---

## Deployment (about 15 minutes)

### Step 1: Backend (Google Sheets + Apps Script)
1. Using the division's LRMS Google account, create a new **Google Sheet** named `LRIS Database`.
2. Open **Extensions → Apps Script**. Delete the sample code and paste the full contents of `backend/Code.gs`. Save.
3. *(Optional)* In the `CONFIG` block at the top, change `SUPERADMIN_PASSWORD` and `DEFAULT_SCHOOL_PASSWORD`.
4. In the function dropdown, choose **`setup`** and click **Run**. Authorize when asked (Sheets + Drive).
   This creates the tabs, the default lists, the image folder, and the Super Admin account:
   - username: `superadmin`
   - password: `ChangeMe@2026` (you must change it at first sign-in)
5. Click **Deploy → New deployment → ⚙ → Web app**
   - Description: `LRIS v1`
   - Execute as: **Me**
   - Who has access: **Anyone**
   - Click **Deploy** and copy the **Web app URL** (it ends with `/exec`).

> "Anyone" only makes the URL reachable. Every action except login still needs a valid session token, and all data stays in your private Sheet.

### Step 2: Frontend (GitHub Pages)
1. Open `frontend/config.js` and paste the Web app URL into `API_URL`. You can also change the app name, division, map center and the resources-per-learner target here.
2. Create a GitHub repository (for example `adnlrms/lr-inventory`) and upload the **contents of the `frontend/` folder** to the repository root (`index.html` must be at the top level).
3. In the repository, go to **Settings → Pages → Build and deployment → Source: Deploy from a branch**, choose branch `main` and folder `/ (root)`, then **Save**.
4. After about a minute the site is live at `https://<your-account>.github.io/<repo>/`.

### Step 3: First use
1. Sign in as `superadmin` and set a new password.
2. **Schools → Import CSV**: download the template, fill in all your schools (School ID, name, district, level, enrollment, latitude, longitude, …), then import. Keep **Create a login account for each new school** ticked.
   Each school's login is **username = School ID**, **password = `LRMS@2026`**, and they must change it at first sign-in.
3. **Accounts → Add account**: create up to 3 Admins. Each gets a temporary password to hand over.
4. Send the site link and their login details to the schools.

---

## Updating the backend later
After you change `Code.gs`: **Deploy → Manage deployments → ✏ Edit → Version: New version → Deploy**. The URL stays the same, so there's no need to touch the frontend.

## Getting coordinates for schools
- In Google Maps, right-click the school → click the numbers shown (e.g., `8.97451, 125.40873`) to copy them → paste them into the Latitude/Longitude columns.
- Or have each school open **School Profile** and press **Use my current location** while on campus.

## Capacity notes
- Google Sheets holds up to 10 million cells. With 21 columns that's roughly 450,000 resource rows, far more than 200+ schools will need.
- Apps Script free quota: 20,000+ URL calls per day per account, and each request runs for at most 6 minutes. Bulk imports are sent in batches of 100.
- Photos are compressed to roughly 150–300 KB. 15 GB of Drive (free) holds about 50,000 photos. Use a Google Workspace (DepEd) account for more space.
- The dashboard is cached for 5 minutes and refreshes automatically after any change.

## Troubleshooting
| Problem | Fix |
|---|---|
| "Unexpected server response" | The deployment access must be **Anyone**, and `API_URL` must be the `/exec` URL |
| Changes in Code.gs not taking effect | Deploy a **New version** (see above) |
| Photos don't show as thumbnails | Your domain may block public Drive links. The app automatically falls back to loading them through the backend, which is slower but works |
| Camera / barcode scanner doesn't open | The site must be opened over **https** (GitHub Pages is), and camera permission must be allowed in the browser |
| Super Admin locked out | In Apps Script, run **`resetSuperAdminPassword`** to restore the password in `CONFIG` |

## File structure
```
backend/Code.gs            Apps Script backend (paste into the Sheet's Apps Script)
frontend/index.html        App shell
frontend/config.js         ← put your Web app URL here
frontend/manifest.json     Install-as-app settings
frontend/assets/app.js     Application logic
frontend/assets/style.css  Styles
frontend/assets/icon.svg   App icon
templates/schools_template.csv  Template for bulk school import
```

---
Developed by ADN|LRMS Systems Development Team
