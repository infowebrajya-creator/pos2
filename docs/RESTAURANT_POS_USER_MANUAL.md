# WebRajya Restaurant POS — User Manual & Client Handover Guide

**Software:** WebRajya Invoice POS (Restaurant Edition, 100% Offline)  
**Platform:** Windows Desktop (`WebRajya-Invoice-Setup.exe`)  
**Data Storage:** 100% Local PC Storage (IndexedDB / Dexie + Local JSON Backups) — *No internet required*

---

## 1. Quick Start & First-Time Login

1. Double-click the **WebRajya Invoice POS** shortcut on your Windows Desktop (or Start Menu).
2. On the **Login** screen, enter your credentials:
   - **Admin Login ID (Name):** `admin`
   - **Admin Password:** Configured in **Settings → General Settings → Change Admin Password** *(initial first-time default: `7410852` — change it right after first login)*
   - **Staff Logins:** Enter the staff member's **Name** and **PIN** created in **Settings → Staff & Roles**
3. Click **Sign In**.

> **Security Tip:** After your first login, go to **Settings → Staff & Roles** to create individual accounts with custom PINs for your **Manager**, **Cashier**, and **Waiters**, and avoid sharing the admin password.

---

## 2. Screen Overview (Top Navigation Bar)

| Section | Purpose |
| :--- | :--- |
| **Tables** | View all dine-in tables, occupied/free status, and active table orders *(visible when Table Management is ON in General Settings)*. |
| **Order / POS** (`F2`) | Main billing counter with 1-tap food tiles, category tabs, cart, KOT hold, payment modes, and Bill + KOT printing. |
| **Menu** | Add, edit, or organize dishes, prices, categories, Veg/Non-Veg tags, and GST rates. |
| **Sales** | View past bills, filter by date or payment mode (Cash / UPI / Card), reprint bills, or cancel invoices. |
| **Offers** | Create percentage or flat discounts and promotional offers. |
| **Tools** | Quick access to **Reports**, **CA reports** (Excel/PDF), **Cash register**, and **Support**. |
| **Settings** | Configure Restaurant Profile, Table Management, Staff & Roles, Tax Modes (Simple / GST), Printer & KOT setup, Backups, Sound, and Hotkeys. |

---

## 3. Daily Restaurant Workflows

### A. Dine-In Workflow (Tables + KOT + Hold + Final Bill)
1. **Select a Table:** Open **Tables** (or pick a table directly from **Order / POS**) and tap an available table (e.g., `Table 1`).
2. **Tap Dishes:** Tap food tiles on the POS screen to add items to the order. Use category tabs (e.g., *All*, *Starters*, *Main Course*, *Breads*, *Beverages*) or `F4` to search.
3. **Send KOT & Hold Table:** Press **KOT** to send the Kitchen Order Ticket and automatically hold the order on that table. You can immediately switch to `Table 2` or a `Takeaway` order without losing `Table 1`.
4. **Add More Items Later:** Tap `Table 1` again from **Tables**, add additional dishes, and press **KOT** (only unsent items or full order prints based on your Print Settings).
5. **Settle & Print Final Bill (`F9`):** When the guest is ready to pay, choose payment mode (**Cash**, **UPI**, **Card**, or **Split**), and press **Print Bill (`F9`)**.
   - The system automatically prints **Bill → Auto-Cut → KOT → Auto-Cut** (configurable in Settings).
   - Once billed, the table is automatically **released** and marked free.

### B. Takeaway / Delivery / Counter Billing (No Table Needed)
1. In **Order / POS**, choose **Takeaway** or **Delivery** (or turn off Table Management completely in **Settings → General Settings** for pure counter/fast-food service).
2. Tap food items, select **Cash / UPI / Card**, and press **`F9` (Save & Print)** or **`F8` (Quick Pay)**.

---

## 4. Menu Management

Go to **Menu** in the top bar:
- **Add Dish:** Click **+ Add Product / Dish**, enter Name, Category, Selling Price, and optional GST % (if using GST Mode).
- **Edit / Delete Dish:** Click any item to update its price, availability, or category.
- **Bulk Import:** Use CSV/Excel import if you have a large menu to upload at once.

---

## 5. Settings Guide (Admin Only)

Open **Settings** to configure all 8 modules:

1. **General Settings:**
   - **Table Management (ON/OFF):** Turn OFF for QSR / takeaway counters; turn ON for dine-in restaurants.
   - **Admin PIN Lock (ON/OFF):** Require PIN confirmation for sensitive actions.
2. **Staff & Roles:**
   - Add **Waiter**, **Cashier**, or **Manager** accounts with local PINs and role-based permissions.
3. **Restaurant Profile:**
   - Set your Restaurant Name, Address, Phone Number, Invoice Prefix, UPI ID (for QR/payment info), and Bill Footer note.
4. **Invoice & Tax Modes:**
   - Switch between **Simple Mode (GST OFF)** for non-GST cash memos and **GST Mode (GST ON)** for Tax Invoices (with optional IGST).
5. **Print & Paper Settings:**
   - Choose thermal paper width (**80mm** or **58mm**) or **A5**.
   - Configure **Bill → Auto-Cut → KOT → Auto-Cut** behavior (`Unsent items only`, `Full order`, or `OFF`).
   - Customize what prints on Bill and KOT (Table / Order Type, Waiter Name, Order Time, Cooking Notes, KOT Header Title).
   - Configure **Silent Print Manager** (auto-detects native Windows printer in the Desktop app, or local bridge `http://127.0.0.1:9191`).
6. **Local Backup & Restore:**
   - **Export Backup:** Downloads a complete `.json` snapshot of your menu, sales, staff, and settings to your PC.
   - **Restore Backup:** Restores your full database from a saved `.json` file in 1 click.
7. **Sound & Audio Effects:**
   - Toggle POS tap beeps and cash register chimes ON/OFF.
8. **POS Shortcuts & Hotkeys:**
   - Reference for fast keyboard billing.

---

## 6. Keyboard Shortcuts

| Key | Action |
| :--- | :--- |
| `F2` | New Bill / Jump to Order / POS |
| `F3` | Add / Select Customer |
| `F4` | Focus Dish / Item Search |
| `F6` or `Alt + G` | Toggle GST Mode |
| `F7` | Save Bill Only (No Print) |
| `F8` | Quick Pay Modal |
| `F9` | Save & Print (Bill + Auto-Cut + KOT + Auto-Cut) |
| `F10` | Hold Draft |
| `F11` or `Alt + C` | Clear Current Order |
| `Esc` | Close Active Modal |

---

## 7. Reports, Cash Register & Daily Backup

- **Sales History (`Sales`):** Filter by Today / Yesterday / Last 7 Days / This Month, payment mode (Cash, UPI, Khata), or bill type. Reprint any invoice anytime.
- **Reports (`Tools → Reports`):** View daily sales totals, gross profit, and tax summaries.
- **CA Reports (`Tools → CA reports`):** Export monthly Excel and PDF packs for your accountant.
- **Cash Register (`Tools → Cash register`):** Check opening float, cash collected, UPI/Card totals, petty expenses, and note denominations.
- **Daily Backup Habit (Important):** Because all data is stored locally on your Windows PC, export a **Local Backup (`.json`)** from **Settings → Local Backup & Restore** at the end of every week (or daily) onto a USB drive or secondary folder.

---

## 8. Troubleshooting

| Issue | Quick Fix |
| :--- | :--- |
| **Thermal printer shows print dialog instead of silent print** | Ensure you are using the **Windows Desktop App** (`WebRajya Invoice POS`) and your thermal printer is set as the default Windows printer in **Settings → Print & Paper Settings**. |
| **Paper does not auto-cut between Bill and KOT** | Enable **KOT: Auto-Cut Paper** in **Settings → Print & Paper Settings** and verify your printer driver has auto-cut enabled in Windows Printer Preferences. |
| **Tables tab is missing from top bar** | Go to **Settings → General Settings** and turn **Table Management** ON. |
| **Cannot log in as another staff user** | Log out the currently active user first (the system enforces one active user per counter PC at a time). |
| **Need technical support** | Open **Tools → Support** or contact **+91 9630013483** (`infowebrajya@gmail.com`). |
