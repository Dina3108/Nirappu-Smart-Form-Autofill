<p align="center">
  <img src="icons/icon128.png" alt="Nirappu Logo" width="88" />
</p>

<h1 align="center">Nirappu — Smart Form Autofill</h1>

<p align="center">
  A lightweight Manifest V3 Chrome &amp; Edge extension to auto-fill web forms, Google Forms, and job applications in one click or with <code>Alt+Shift+F</code>.
</p>

---

## Previews

| Light Mode (Profile Tab) | Nightlight Dark Mode (Custom Fields Tab) |
| :---: | :---: |
| <img src="docs/nirappu-light.jpg" alt="Nirappu Light Mode" width="320" /> | <img src="docs/nirappu-dark.jpg" alt="Nirappu Nightlight Dark Mode" width="320" /> |

---

## Features

- **One-Click & Shortcut Autofill (`Alt+Shift+F` / `Cmd+Shift+F`)**  
  Fills text inputs, textareas, `<select>` dropdowns, radio buttons, checkboxes, and ARIA/Google Forms multiple-choice questions across all frames using native property setters and `input`/`change`/`blur` events (compatible with React, Vue, Angular, and Google Forms).

- **Personal & Official Mail IDs**  
  Store both a **Personal Mail ID** and an **Official Mail ID**:
  - Automatically fills **Official** when a field mentions `official`, `work`, `company`, `college`, `university`, or `office` (in any word order, e.g. `Mail id (official) *`).
  - Automatically fills **Personal** when a field mentions `personal` or `private`.
  - Uses the **Personal | Official** toggle for generic `Mail ID` / `Email` fields.

- **Resume (PDF) & Custom File Uploads**  
  Attach your Resume PDF once (stored locally with `unlimitedStorage` and uploaded via `Full View` tab so the window stays open during file selection). Automatically populates both visible and hidden `<input type="file">` fields via `DataTransfer`.

- **Learn Page (Zero-Effort Field Discovery)**  
  Click **Learn Page** on any form to scan the page:
  - Captures already-filled values into your profile or **Custom Fields**.
  - Discovers unfilled new fields on the page and adds their labels to **Custom Fields** so you only enter the values once.

- **Custom Fields (`Text` & `File`)**  
  Add unlimited custom label-to-value rules in spacious 2-line cards, supporting both text values and custom file attachments (e.g., Cover Letter, ID card). Includes a **Clear Empty** button to clean up unfilled rows in one click.

- **Multiple Profiles & Live Cross-Tab Search**  
  Create, switch, and delete profiles (e.g., Personal, Work). Use **Search any field...** to filter fields across all 3 tabs (**Profile**, **Work & Address**, **Custom**) instantly.

- **Nightlight Dark Theme & Local Privacy**  
  Toggle between Mint Light and Forest-Emerald Dark mode from the header. All profile data and files stay 100% local in `chrome.storage.local`—no external servers or tracking.

---

## Installation (Chrome / Edge / Brave)

1. Clone or download this repository.
2. Open `chrome://extensions` (or `edge://extensions` / `brave://extensions`).
3. Enable **Developer mode** (top-right toggle).
4. Click **Load unpacked** and select the project folder.
5. Open **Nirappu**, enter your details, and click **Save Profile**.

---

## Project Structure

- `manifest.json` — Manifest V3 configuration, permissions (`storage`, `unlimitedStorage`, `activeTab`, `scripting`), and `Alt+Shift+F` command.
- `autofill.js` — Form-filling and page-scanning engine (`fillDocument`, `scanDocument`).
- `background.js` — Service worker handling the `Alt+Shift+F` keyboard shortcut.
- `popup.html`, `popup.css`, `popup.js` — Tabbed popup & Full View UI with Quattrocento Sans typography and Nightlight theme.
- `icons/` & `fonts/` — Extension icons and bundled `Quattrocento Sans` `.woff2` fonts.

