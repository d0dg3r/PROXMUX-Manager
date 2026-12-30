![PROXMUX Banner](store/small_promo_tile_new.png)

<p align="center">
  <a href="https://github.com/d0dg3r/PROXMUX-Manager/releases"><img src="https://img.shields.io/github/v/release/d0dg3r/PROXMUX-Manager?style=flat-square&logo=github" alt="Release"></a>
  <a href="https://github.com/d0dg3r/PROXMUX-Manager/releases?q=beta"><img src="https://img.shields.io/github/v/release/d0dg3r/PROXMUX-Manager?include_prereleases&label=pre-release&logo=github&style=flat-square" alt="Pre-release"></a>
  <a href="https://chrome.google.com/webstore/detail/proxmux-manager"><img src="https://img.shields.io/badge/Chrome_Web_Store-4285F4?style=flat-square&logo=googlechrome&logoColor=white" alt="Chrome Web Store"></a>
  <a href="https://github.com/sponsors/d0dg3r"><img src="https://img.shields.io/static/v1?label=Sponsor&message=%E2%9D%A4&logo=GitHub&color=ff69b4&style=flat-square" alt="Sponsor"></a>
</p>

# PROXMUX Manager

PROXMUX Manager monitors and operates Proxmox VE clusters in the browser. It runs in Chrome and in Firefox Desktop from version 140.0. It is the same product, not a separate web application.

- **Side Panel**: In Chrome, the toolbar click opens the Side Panel by default.
- **Firefox-Sidebar**: In Firefox Desktop, the toolbar click opens the Firefox-Sidebar by default. The sidebar does not open at install. There is no toolbar popup.
- **Floating Window**: One wide workspace beside the browser. Size and position stay remembered. The window is not kept always on top.
- **Zeilenkonsole**: Each guest is a dense row with name, type, CPU, RAM, and disk. The Floating Window also shows ID, node, and IP. The Side Panel and the Firefox-Sidebar leave ID, node, and IP out of the row.
- **Guest workbench**: Expanding a row shows status, uptime, disks, power actions, and snapshots.
- **Backup jobs**: The active cluster lists backup jobs for viewing. A manual backup of the selected guest starts only after a confirmation that names the guest.
- **Script Store**: A detail stage for Proxmox VE scripts. The list and the install command come from the GitHub tree of community-scripts/ProxmoxVE. Opening a script loads the matching community-scripts.org page for the detail.
- **Assisted Install**: Copies the install command, opens the node shell, and pastes without Enter. The extension does not execute the script.
- **Settings**: Cluster access, display, console tabs, toolbar click, script cache, default script node, Settings-Backup, SSH export, help, and about live on the Side Panel or Firefox-Sidebar, the Floating Window, and the options page. Firefox settings name the Firefox-Sidebar.
- **Onboarding**: Shown while no cluster with URL and token is stored. Configure, token help, and Settings-Backup import are the three paths in.
- **SSH export**: OpenSSH config, PuTTY `.reg`, or CSV for Linux guests with an address.
- **Settings-Backup**: Password-encrypted export and import of the extension settings. This is not a Proxmox backup job. Chrome and Firefox do not share storage. Settings-Backup is the way to carry a setup between them.
- **Visual presets**: Choose between three curated Dark & Light presets (**Precision Ops**, **Warm Brass**, **Classic Proxmux**) directly from settings.
- **Local tokens**: API tokens stay in `chrome.storage.local`. They are not encrypted at rest by the extension. Requests go only to the configured Proxmox host.
- **Third-party hosts**: The Script Store loads the list from GitHub and the opened detail page from community-scripts.org. The UI typeface (Inter) is bundled locally; no external font servers are contacted.

## UI & Themes

Primary screenshot:

![Zeilenkonsole](store/screenshot_01_zeilenkonsole_1280x800.png)

Additional screenshots:

<p>
  <img src="store/screenshot_02_guest_backup_jobs_1280x800.png" alt="Expanded guest with backup jobs" width="24%">
  <img src="store/screenshot_03_script_store_1280x800.png" alt="Script Store detail stage" width="24%">
  <img src="store/screenshot_04_onboarding_1280x800.png" alt="Onboarding" width="24%">
  <img src="store/screenshot_05_floating_window_1280x800.png" alt="Floating Window" width="24%">
</p>

## Installation

### From Chrome Web Store (Recommended)

You can install PROXMUX Manager directly from the [Chrome Web Store](https://chromewebstore.google.com/detail/proxmux-manager).

### From Source (Developer Mode)

1. Clone this repository.
2. Build the packages with `npm run build`.
3. Chrome: open `chrome://extensions/`, enable **Developer mode**, and load `dist/chrome`.
4. Firefox Desktop 140.0 or newer: open `about:debugging`, choose **This Firefox**, and load the temporary add-on from `dist/firefox/manifest.json`.

The Firefox listing on addons.mozilla.org is prepared in `store/AMO_ONBOARDING.md`. Upload and review stay outside this step.

## Configuration

1. Open PROXMUX Manager. If no cluster with URL and token is stored, onboarding appears.
2. Click **Configure** and enter:
    - **Proxmox URL**: Your primary node URL (e.g., <https://px01.example.com:8006>).
    - **User & Realm**: e.g., root@pam.
    - **Token ID**: your API token name (e.g., automation).
    - **API Secret**: the token secret value.
3. Click **Save Settings** and grant host permissions. The first save stores the cluster only after the connection succeeds.
4. **Test Connection** only checks the host. It does not save.
5. **High Availability**: Once configured, the extension discovers other cluster nodes and stores them for failover.
6. A stored cluster with URL and token stays configured even if the host is currently unreachable.

### SSH Config Export

- Open **Settings** and switch to the **Extras** tab.
- Set an optional global **Default SSH user** (for example `root` or `ubuntu`).
- Maintain a custom **SSH key catalog** (`label + path`); common `~/.ssh` key paths are auto-added to the dropdowns.
- Select an optional global **Default SSH key** from the dropdown.
- Add one or more per-host overrides using the row editor (`Host alias` + optional `User` + optional `SSH key` from dropdown).
- Define shared host defaults with OpenSSH directives (for example `Port 22`, `IdentityFile ~/.ssh/id_ed25519`, `ProxyJump bastion.example.com`).
- Choose OpenSSH, PuTTY `.reg`, or CSV.
- SSH user, keys, extra fields, and export format save when you leave Settings and when you export. Invalid SSH fields keep Settings open.
- Use **Download SSH Config** or **Copy SSH Config** to export Linux hosts with IP addresses.
- If `IdentityFile` is already set in SSH host defaults, it stays the primary default and the selected default key is ignored.
- Exported `Host` aliases use the visible machine names in lowercase; only collisions get a cluster suffix.
- Add the output to your `~/.ssh/config`.

## Proxmox API Token Setup

- Default recommendation: create a dedicated API user and assign ACLs explicitly.
- Root token setup is available as a fallback for lab/test environments.
- Full guide: [docs/proxmox-token-setup.md](docs/proxmox-token-setup.md)
- Run the interactive helper directly on a Proxmox host:

```bash
curl -fsSL 'https://raw.githubusercontent.com/d0dg3r/PROXMUX-Manager/refs/heads/main/scripts/setup_proxmox_token.sh' -o '/tmp/setup_proxmox_token.sh' && chmod 700 '/tmp/setup_proxmox_token.sh' &&
bash '/tmp/setup_proxmox_token.sh'
```

- The helper asks whether to store the token in a uniquely named local file with restrictive permissions (`600`), default `Yes`.
- Import the token into your password manager immediately, then delete the local token file (`shred -u` preferred, otherwise `rm`).
- zsh-safe curl sample (quotes are important):

```bash
curl -k -s -H 'Authorization: PVEAPIToken=USER_REALM!TOKEN_ID=TOKEN_SECRET' 'https://YOUR_HOST:8006/api2/json/cluster/resources?type=vm'
```

If PROXMUX only shows nodes but not VMs/LXCs, validate token rights first (`Sys.Audit` and VM/LXC audit scope) using the curl checks in the guide.

## Requirements

- Proxmox VE 6.x or newer.
- Chrome, or Firefox Desktop 140.0 or newer. Firefox for Android is not supported.
- API Token with appropriate permissions (VM.Console and Sys.Audit for node discovery).
- Consoles need a browser sign-in to the Proxmox web UI of that cluster. The resource list works through the API token.
- Firefox checks the session for the console host. A cookie hit alone does not open the console.

## Script Store

- The catalog and the install command come from the GitHub tree of community-scripts/ProxmoxVE.
- TOOLS is its own type filter. The list is not capped at 180 entries.
- Exactly one script can be selected. Opening a script selects it and shows the detail stage.
- community-scripts.org is loaded only when a script is opened, and only a page that uniquely matches the tree file may fill the stage.
- Start credentials stay hidden until revealed and never appear on the list row.
- Assisted Install stays locked until a script is selected.
- Integration details: [docs/community-scripts-integration.md](docs/community-scripts-integration.md).

## Privacy

See [PRIVACY.md](PRIVACY.md), [PRIVACY_DE.md](PRIVACY_DE.md), and [SECURITY.md](SECURITY.md). Tokens stay local. Settings-Backup files are encrypted with the password chosen at export. The developer does not receive cluster data.

## Release Asset Process

- Screenshot assets are maintained as part of release preparation.
- Regenerate the Chrome images with `node store/generate_screenshots_ci.js` when the UI changes.
- Firefox images come from the real Firefox UI and are not copies of the Chrome images. At least one shows the Firefox-Sidebar. Regenerate them with `node store/generate_firefox_screenshots.js`.
- Chrome assets:
  - `store/screenshot_01_zeilenkonsole_1280x800.png`
  - `store/screenshot_02_guest_backup_jobs_1280x800.png`
  - `store/screenshot_03_script_store_1280x800.png`
  - `store/screenshot_04_onboarding_1280x800.png`
  - `store/screenshot_05_floating_window_1280x800.png`
- Firefox assets:
  - `store/firefox_screenshot_01_zeilenkonsole_1280x800.png`
  - `store/firefox_screenshot_02_guest_backup_jobs_1280x800.png`
  - `store/firefox_screenshot_03_script_store_1280x800.png`
  - `store/firefox_screenshot_04_onboarding_1280x800.png`
  - `store/firefox_screenshot_05_floating_window_1280x800.png`

## What's New in v1.5.0

- **Tactile Precision UI**: Stepped surfaces, segmented cluster tabs with color dots, elevated KPI dashboard tiles, tinted task status badges, and inline CPU/RAM/disk load bars with threshold coloring.
- **3 Visual Style Presets**: Switch live between **Precision Ops** (default), **Warm Brass**, and **Classic Proxmux** — each tuned for both Dark and Light mode.
- **Local Typography**: Bundled Inter UI font paired with tabular monospace telemetry, removing external Google Fonts requests.
- **Node PVE Version & Collapsible Docks**: Online nodes show their PVE version inline, while Recent Tasks and Backup Jobs fold cleanly as compact docks.

## What's New in v1.4.1

- **Script Store**: Opening the store fills the surface. The detail stage uses the remaining height.
- **Settings**: Inline settings and the options page use the same compact labeled fields as the Zeilenkonsole.
- **Onboarding**: Without a configured cluster, the entry surface fills the side panel, the Firefox-Sidebar, the Floating Window, and the options page.

## What's New in v1.4.0

- **Firefox Desktop**: The same product runs in Firefox Desktop from 140.0. The toolbar opens the Firefox-Sidebar. Chrome keeps the Side Panel and the Floating Window.
- **Script Store**: Open one script. The detail stage shows the matching page, screenshots, and start credentials. Credentials stay hidden until Reveal.
- **Assisted Install**: Copies the command, opens the node shell, and pastes without Enter. The script is not executed by the extension.
- **Daily surfaces**: Guest rows stay dense. Settings, Onboarding, SSH export, and Settings-Backup use one shared surface. Existing clusters and tokens keep working.
- **Settings transfer**: Chrome and Firefox do not share storage. A password-protected Settings-Backup carries the setup between them.

## What's New in v1.3.1

- **Safer Cluster Tabs**: Cluster names render as text, so a crafted name cannot inject HTML into the popup.
- **Detail Cache Replay**: Expanded OS/IP/disk details stay visible after search or filter re-renders; failed detail fetches can retry.
- **Console Failover**: noVNC, shell, and session checks use the live failover host instead of a dead primary URL.
- **Clearer TLS Errors**: Self-signed and TLS handshake failures are classified separately from generic network errors.
- **Toolbar Fallback**: If Side Panel is unavailable or fails to open, the extension opens the floating window.
- **Safer Confirmations**: Reset/remove "click again" prompts expire after a few seconds.
- **Smarter Failover Hosts**: Auto-discovered node URLs are stored only when they are an IP, FQDN, or a sibling of the primary hostname.
- **Dashboard Startup Fix**: Cluster dashboard and recent tasks no longer fail when the list renders before the tasks panel is ready.

## What's New in v1.3.0

- **Session Banner**: A clear hint when you are not signed in to the Proxmox cluster. The resource list still works through the API token, but consoles need a browser sign-in — the banner says so and offers a one-click `Sign in`.
- **Empty-State Hints**: Instead of an empty list, the popup now explains why: filter mismatch, an actually empty cluster, or a cluster you have not signed into yet — each with a tailored next step.
- **Cluster Dashboard**: Optional summary tiles for cluster CPU, memory, storage, and node/guest health at the top of the resource list, with severity coloring.
- **Group by Node**: Optional grouping with sticky node headers and per-node guest counts for large clusters.
- **Snapshot Management**: List, create, delete, and roll back QEMU/LXC snapshots from the expanded guest row with two-step destructive confirmations.
- **Auto-Refresh**: Pick an interval (`Off`, `15s`, `30s`, `60s`, `2m`, `5m`) for the active tab; auto-refresh pauses while Settings are open.
- **Power Confirmations**: Two-step confirmation for `stop`, `shutdown`, `reboot`, `pause`, `resume`, and `suspend` on guests and nodes, with an opt-out toggle. Skipping power confirmations does not skip the backup confirmation.
- **Pause / Resume**: First-class pause/resume buttons for QEMU guests, fully localized.
- **Cluster Tasks**: Compact task panel that stays visible without the dashboard and names the cluster.
- **Connection Errors**: TLS and network failures show a targeted hint, including on a single-cluster tab.
- **Lazy + Throttled Detail Fetch**: Per-resource OS/IP/disk lookups run only on expand and cap concurrent requests at 4. Search and filters keep those details.

## What's New in v1.2.2

- **Multi-cluster refresh**: `All Clusters` / `Favorites` refresh each cluster independently; failures show a banner and highlight the affected tab while other clusters keep working.
- **Session login target**: Opening a console without a browser Proxmox session shows which host to use; **Log in** opens that cluster's URL (not only the active cluster context).
- **Clearer connection errors**: The loading error panel stays until you retry or the list loads successfully; a normal header refresh also clears a stuck error state.
- **Safer cache + failover**: Single-cluster refreshes no longer wipe cached resources for other clusters; discovered failover URLs are stored per cluster in settings.

## What's New in v1.2.1

- **Global UI Scaling**: Added presets plus fine slider with live sync between open popup/sidepanel/options surfaces.
- **SSH Export Formats**: Added OpenSSH, PuTTY `.reg`, and CSV outputs with matching file extensions on download.
- **Resource Card Layout Cleanup**: Unified row/chip placement across mixed views and cluster tabs for consistent scanning.
- **Calm Premium Filter UX**: Reworked tabs and filter/chip rows for clearer active-state contrast and calmer visual density.
- **Multi-Toggle Filter Model**: Type and status filters are independently toggleable (`Node/VM/LXC`, `Online/Offline`) with OR logic within each group.
- **Node Filter Compatibility Fix**: Node `online/offline` states are normalized to the status filter model so node visibility remains correct.
- **Status UX Refresh**: Modernized running/stopped/unknown visuals, status filter pills, and power action feedback chip.
- **Stats Column Alignment**: Detail bars now share consistent width and value text aligns to one left-starting vertical value column.

## Version 1.1.3 Release Notes

- **Reliable Power State Sync**: Improved status refresh flow after start/stop/shutdown/reboot actions to avoid stale status rollbacks.
- **Search Reset UX**: Added clear-search support in the popup search field plus keyboard reset with `Escape`.
- **Top-Bar Layout Fix**: Fixed overlap issues between filter toggle and search clear control.
- **E2E Coverage Expansion**: Added tests for search clear/reset and filter toggle active/collapsed behavior.
- **Store Assets Refresh**: Updated screenshot pipeline and generated both `1280x800` and `640x400` dark/light variants.

## Version 1.1.2 Release Notes

- **Power Features**: Introduced **Interactive Tags** and **Uptime Display** for better cluster oversight.
- **Settings Refactor**: New **Tabbed UI** for settings with expanded **Help** guides (SPICE, SSH, SSL).
- **Theme Control**: Manual theme overrides (Dark/Light/Auto).
- **Branding Excellence**: Official rename to **PROXMUX-Manager** and repository-wide synchronization.
- **Manual Refresh**: Dedicated refresh button in the header.
- **Stability**: Fixed sidepanel height and improved character encoding (UTF-8).

## Version 1.1.1 Release Notes

- **Session Safety**: Robust detection of expired browser sessions using cookie-level checks to prevent 401 errors.
- **Debug Insights**: Real-time status indicators in the popup for better transparency.

## Version 1.1.0 Release Notes

- **Real-time Search**: Integrated deep search across your entire cluster.
- **Resource Filtering**: New type-based (Node/VM/LXC) and status-based (Online/Offline) filters.
- **Sticky UI**: Fixed header and search bar using robust Flexbox layout for better scrolling.
- **Auto-Focus**: Instant interaction with the search field upon opening.

## Version 1.0.0 Release Notes

- **Theme Support**: Full Dark and Light mode support.
- **High Availability**: Automatic cluster node discovery and failover.
- **Dedicated Settings**: New options page for secure and easy configuration.
- **Enhanced Consoles**: Support for SPICE (with auto-open), noVNC, and Shell.
- **Linux Optimized**: Intelligent SSH detection for VMs and LXCs.

## Support the Project

If you find **PROXMUX Manager** useful, please consider supporting its development:

- **Star the Repository**: Help others discover the project.
- **GitHub Sponsors**: [Sponsor d0dg3r](https://github.com/sponsors/d0dg3r) to help maintain the extension.
- **Contribute**: Feel free to open issues or pull requests to improve the extension.
