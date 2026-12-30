# PROXMUX Manager - Store Onboarding Guide

This document contains the text, metadata, and justifications for the Chrome Web Store listing of PROXMUX Manager.

The listing describes the overhauled extension. Store upload stays outside this implementation until the overhauled UI stands. Issue Store Listing stays open until the store text is actually updated.

## 1. Store Metadata

- **Product Name**: PROXMUX Manager
- **Short Name**: PROXMUX
- **Detailed Description**: `store/CWS_DESCRIPTION_EN.txt`
- **Summary**: Proxmox VE clusters in the browser: Side Panel, Floating Window, and Script Store.
- **Category**: Developer Tools
- **Additional Category**: Productivity
- **Verified Website**: https://github.com/d0dg3r/PROXMUX-Manager
- **Single Purpose Statement**: Monitoring and operating Proxmox VE clusters in the browser.

The short description is at most 132 characters and names Side Panel, Floating Window, and Script Store.

---

## 2. Store Descriptions

English source: [`store/CWS_DESCRIPTION_EN.txt`](CWS_DESCRIPTION_EN.txt)

German source: [`store/CWS_DESCRIPTION_DE.txt`](CWS_DESCRIPTION_DE.txt)

German copy uses Swiss spelling. There is no second German screenshot series.

The listing describes:
- Side Panel as the default surface
- Floating Window
- Zeilenkonsole with CPU, RAM, and disk
- Script Store with Assisted Install and no silent execution
- Backup jobs for viewing and a confirmed manual backup
- Settings, onboarding, SSH export, and Settings-Backup

community-scripts.org is the page of the opened script, not the catalog source. The listing does not claim encrypted live tokens, a self-signed special case, or that the extension contacts no third-party servers.

---

## 3. Privacy & Permission Justifications

See also [`PRIVACY.md`](../PRIVACY.md).

### Permission Justification Strings

1. **`storage`**: Stores cluster URLs, API tokens, and settings locally in `chrome.storage.local`. Live tokens are not encrypted at rest by the extension.

2. **`sidePanel`**: Opens the Side Panel, the default surface.

3. **`tabs`**: Opens Proxmox console, shell, and script-page tabs.

4. **`scripting`**: Pastes the Assisted Install command into the node shell without pressing Enter.

5. **`downloads` & `downloads.open`**: Writes and opens SPICE `.vv` files.

6. **`cookies`**: Checks the Proxmox login cookie before opening a console.

7. **`system.display`**: Places a remembered Floating Window on a visible screen.

8. **Host Permissions (`https://*/*`)**: Reaches the configured Proxmox hosts, GitHub for the Script Store list and install command, and community-scripts.org for the opened script page. The UI font (Inter) is bundled locally.

### User Data Policy

- **Data Collection**: No personal data, browsing history, or user identity is collected by the developer.
- **Data Usage**: API tokens authenticate only with the user's Proxmox hosts.
- **Data Storage**: Tokens and settings stay in local browser storage. A Settings-Backup file is encrypted with the password chosen at export.
- **Third parties**: GitHub and community-scripts.org are contacted as described in the privacy policy. No external font servers are contacted.

---

## 4. Instructions for Reviewers

This extension manages private, self-hosted Proxmox VE clusters. A live cluster is required for full functionality.

### How to test manually

1. Install the extension.
2. Click the toolbar icon and confirm the Side Panel opens by default. If Side Panel is unavailable, a floating window should open instead.
3. Open the Floating Window and confirm it is a separate workspace that is not always on top.
4. If no cluster is stored, confirm onboarding offers Configure, token help, and Settings-Backup import.
5. Enter a Proxmox URL, user, token ID, and secret, then Save. The first save stores the cluster only after the connection succeeds.
6. Confirm the Zeilenkonsole shows name, type, CPU, RAM, and disk.
7. Expand a guest and confirm backup jobs are listed for viewing.
8. Open the Script Store, open one script, and confirm Assisted Install copies the command and does not execute it.
9. Open Settings from the gear and confirm Save, Test Connection, and Reset stay on every tab.

### API token setup reference

- Canonical guide: [docs/proxmox-token-setup.md](../docs/proxmox-token-setup.md)

---

## 5. Visual Assets Checklist

- **Icon**: 128x128 pixels (`store/proxmux_logo.png`).
- **Screenshots** (`1280x800`, light and dark side by side, English UI, real extension):
  - `store/screenshot_01_zeilenkonsole_1280x800.png`
  - `store/screenshot_02_guest_backup_jobs_1280x800.png`
  - `store/screenshot_03_script_store_1280x800.png`
  - `store/screenshot_04_onboarding_1280x800.png`
  - `store/screenshot_05_floating_window_1280x800.png`
- Start credentials stay hidden. Settings and Settings-Backup are not store images.
- **Marquee/Tile**: small promo and marquee stay as long as they do not claim the old product.
