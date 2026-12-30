# PROXMUX Manager - Firefox Listing

This document holds the Firefox listing text for PROXMUX Manager. It is a separate Firefox listing, not the Chrome Web Store listing. Upload and review stay outside this step.

## 1. Listing metadata

- **Product Name**: PROXMUX Manager
- **Summary**: Proxmox VE clusters in Firefox: Firefox-Sidebar, Floating Window, and Script Store.
- **Description**: `store/AMO_DESCRIPTION_EN.txt`
- **Category**: web-development
- **License**: MIT
- **Support**: https://github.com/d0dg3r/PROXMUX-Manager
- **Privacy policy**: `PRIVACY.md`, German `PRIVACY_DE.md`
- **Single purpose**: Monitoring and operating Proxmox VE clusters in the browser.
- **Icon**: `store/proxmux_icon_128.png`, square, 128×128, from the product logo.
- **Experimental**: no
- **Payment**: no
- **Android**: not offered

The summary names Firefox-Sidebar, Floating Window, and Script Store. The live AMO length is checked at upload. This text does not upload.

## 2. Listing text

English source: [`AMO_DESCRIPTION_EN.txt`](AMO_DESCRIPTION_EN.txt)

German source: [`AMO_DESCRIPTION_DE.txt`](AMO_DESCRIPTION_DE.txt)

German copy uses Swiss spelling.

The listing describes:
- Firefox Desktop from 140.0
- Firefox-Sidebar as the default surface
- Floating Window
- Zeilenkonsole with CPU, RAM, and disk
- Script Store with Assisted Install and no silent execution
- Settings-Backup as the way to carry a Chrome setup into Firefox
- Transfers to the configured Proxmox host, GitHub, and community-scripts.org (the UI font Inter is bundled locally)

The listing does not claim encrypted live tokens or that the extension contacts no third-party servers.

## 3. Permissions named with the listing

- `storage`, `tabs`, `scripting`, `downloads`, `downloads.open`, `cookies`
- Host access `https://*/*`
- Required data collection: authentication information and website content

## 4. Screenshots

Five images from the real Firefox UI, English, light and dark side by side, credentials hidden:

- `store/firefox_screenshot_01_zeilenkonsole_1280x800.png`
- `store/firefox_screenshot_02_guest_backup_jobs_1280x800.png`
- `store/firefox_screenshot_03_script_store_1280x800.png`
- `store/firefox_screenshot_04_onboarding_1280x800.png`
- `store/firefox_screenshot_05_floating_window_1280x800.png`

At least the Zeilenkonsole image shows the Firefox-Sidebar. Chrome screenshots are not reused. If AMO accepts 1280×800, that size is used.

## 5. Notes for reviewers

- Same product as the Chrome extension. Firefox package: `npm run build`, then `dist/firefox`.
- Gecko id: `proxmux-manager@proxmux.devops-geek`
- Minimum Firefox Desktop version: 140.0
- No remote code execution. Assisted Install pastes the command and does not press Enter.
- A Proxmox host and API token are needed to see cluster data. Consoles also need a browser sign-in to that host.
