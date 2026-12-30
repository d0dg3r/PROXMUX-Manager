# PROXMUX Manager - Technical Architecture

This document describes the technical architecture of PROXMUX Manager.

## 1. Overview
PROXMUX Manager is a Manifest V3 extension for monitoring and operating Proxmox VE clusters. Chrome uses the Side Panel as the default surface. Firefox Desktop from 140.0 uses the Firefox-Sidebar as the default surface. The Floating Window is the wide workspace beside the browser. There is no separate web application. Two packages are built from one source.

## 2. Component Diagram

```mermaid
graph TD
    UI[Side Panel / Firefox-Sidebar / Floating Window / Options] --> API[ProxmoxAPI Library]
    UI --> CS[Script Store Provider]
    UI --> BJ[Backup Job Rules]
    UI --> WL[WindowLauncher Utility]
    BG[Background Service Worker or Firefox event page] --> UI
    BG --> SidePanel[chrome.sidePanel API]
    BG --> Sidebar[browser.sidebarAction API]
    BG --> WinAPI[chrome.windows API]
    BG --> Display[chrome.system.display]
    API --> PVE[Proxmox VE API]
    UI --> Storage[chrome.storage.local]
    API --> Cookies[chrome.cookies API]
    UI --> Tabs[chrome.tabs API]
    CS --> GitHub[GitHub tree and raw files]
    CS --> CSWebsite[community-scripts.org opened script page]
    UI --> Fonts[Google Fonts]
```

## 3. Core Components

### 3.1 ProxmoxAPI (`lib/proxmox-api.js`)
- **Authentication**: Uses `PVEAPIToken` for resource requests.
- **Session Management**: Checks `PVEAuthCookie` so interactive consoles can open. Consoles and the session check use the failover host that served the list.
- **Failover Logic**: Retries discovered cluster nodes if the primary node is unreachable.
- **Snapshot Management**: `getSnapshots`, `createSnapshot`, `deleteSnapshot`, and `rollbackSnapshot` for QEMU and LXC guests.
- **Cluster Tasks**: `getClusterTasks({ limit, source, errors })` feeds the task panel. The panel stays visible without the dashboard and names the cluster.
- **Backup Jobs**: `getBackupJobs()` reads `GET /cluster/backup`. A manual backup posts to `/nodes/{node}/vzdump`. Jobs are view-only.
- **Pause / Resume / Suspend**: `vmAction` accepts `pause`, `resume`, and `suspend` for QEMU guests.
- **Connection Diagnostics**: `categorizeConnectionError` classifies request failures into `selfsigned`, `tls`, `network`, `timeout`, `auth`, `https-only`, `permission`, and `unknown`. Certificate messages map to `selfsigned`, TLS messages map to `tls`, and generic fetch failures stay `network`. The connection overlay is reachable on a single-cluster tab and still offers `Open Proxmox URL` so a self-signed certificate can be accepted.
- **Effective API origin**: After failover, `currentUrl` is the live host. `getConsoleUrl()` and `checkSession()` use that origin. On Firefox, a cookie hit alone does not prove the session.
- **Failover URL derivation**: Node names become failover hosts only when they are already an IP/FQDN or can be derived as a sibling of the primary hostname (`pve1.lan` + `pve2` → `pve2.lan`). Bare short names are not stored.

### 3.2 UI Layer (`popup/`)
Side Panel, Firefox-Sidebar, and Floating Window share one UI.
- **Zeilenkonsole**: Resources are dense rows. Each row shows name, type, CPU, RAM, and disk. The Floating Window also shows ID, node, and IP. The Side Panel and the Firefox-Sidebar omit those three fields.
- **Expanded row**: Status, uptime, disk, power actions, snapshots, and a manual backup for the selected guest.
- **Adaptive Density Controls**: Global `uiScale` is applied as a CSS variable and synchronized live across surfaces. Theme and scale save immediately.
- **Multi-Cluster Tabs**: Per-cluster tabs plus `All Clusters` and `Favorites`. Aggregated refresh uses independent per-cluster fetches.
- **Cluster Dashboard**: Optional aggregated CPU, memory, and storage tiles, gated by `showClusterDashboard`. Storage counts QEMU disk usage.
- **Session Banner**: Warns when a cluster has no `PVEAuthCookie`. Dismissing one banner keeps other missing logins visible.
- **Empty-State Hints**: The resource list explains an empty result instead of appearing silently broken.
- **Group by Node**: Optional grouping with sticky headers, gated by `groupByNode`.
- **Auto-Refresh**: Configurable interval; pauses while Settings are open.
- **Power Confirmations**: Two-step confirmation for destructive actions. Skipping power confirmations does not skip the backup confirmation.
- **Backup Jobs**: Dense list of the active cluster jobs under the resources. Disabled jobs stay visible and supply neither storage nor mode.
- **Script Store**: Detail stage. Exactly one script. Assisted Install stays locked until a script is opened. The side surface and the Floating Window share the selected script.
- **Lazy Detail Fetch**: OS, IP, and disks load when a row expands and survive search, filter, and refresh.
- **Onboarding**: Shown while no cluster with URL and token is stored, on the side surface, the Floating Window, and the options page. Paths are Configure, token help, and Settings-Backup import.
- **i18n**: English and German. German copy uses Swiss spelling.

### 3.3 Action Routing Layer (`background.js`, `lib/window-launcher.js`)
- **`background.js`**: Routes the toolbar click to the side surface or the Floating Window. Chrome opens the Side Panel. Firefox opens the Firefox-Sidebar from the same user action.
- **`lib/window-launcher.js`**: Keeps exactly one Floating Window. Size and position persist. If the remembered position is on no screen, the window opens on the current screen at the remembered size. The window is not always on top. Chrome uses `system.display` for that check. Firefox has no `system.display` and no `windows.onBoundsChanged`; geometry is stored from focus changes, a short poll, and the floating page itself.
- Opening the side surface leaves an already open Floating Window open. The surfaces share cluster, filter, selection, search, expanded row, open Settings, and the selected script.
- **Packages**: `scripts/build-packages.js` writes `dist/chrome` and `dist/firefox`. The Chrome package keeps the service worker, Side Panel, and Chrome permissions. The Firefox package uses `sidebar_action`, an event-page background, Gecko id `proxmux-manager@proxmux.devops-geek`, and minimum version 140.0. It has no Side Panel, no service worker, and no toolbar popup.

### 3.4 Data Storage
`chrome.storage.local` stores:
- Cluster map and active cluster context.
- API tokens and settings. Tokens are not encrypted at rest by the extension.
- Failover node URLs per cluster.
- Theme, display chips, toolbar click mode, UI scale, console tab mode.
- SSH export preferences, including export format.
- Script Store catalog and opened-page caches, cache TTL, and default script node.
- Selected script slug, Settings view state, Floating Window id and geometry.
- `settingsMigrationVersion` after the automatic forward migration.

`localStorage` keeps popup session state such as search, filters, and the expanded row.

A Settings-Backup file is encrypted with the password chosen at export. Old password-encrypted backups still import. Existing clusters and tokens keep working. The forward migration writes missing `sshExportFormat` and `settingsMigrationVersion`. A failed migration deletes nothing. This release adds no new token encryption.

## 4. Key Flows

### 4.1 Resource Loading & Failover
1. The extension calls `api.getResources()` on the relevant client.
2. `ProxmoxAPI` tries the primary URL, then that cluster's failover URLs.
3. After a successful render, failover URLs are stored per cluster.
4. In `All Clusters` / `Favorites`, fetches run in parallel. One failed cluster does not discard the others.

### 4.2 Console Authorization
Before opening noVNC or a shell, the extension checks the Proxmox session for that cluster and the failover host. SPICE is offered only for guests whose display is actually SPICE-capable. Without a session, the login overlay names the host to use. Firefox does not treat a cookie hit alone as a session. After a SPICE download, Firefox shows Open and starts the viewer only from that click.

### 4.3 Power Action Status Synchronization
1. Send the action to Proxmox.
2. Poll status until the target state is confirmed.
3. Keep an in-memory override so a refresh does not roll the row back to a stale state.

### 4.4 Search and Filter
Search covers name, tags, and IP. Type and status filters are independent multi-toggle groups. Display chips in the filter row save immediately. Search, filters, and the expanded row are restored when the surface opens again.

### 4.5 Script Store and Assisted Install
1. The catalog list comes from the GitHub tree of community-scripts/ProxmoxVE. TOOLS is a type filter. There is no 180-entry cap.
2. Opening a script selects it. The install command comes only from the tree path and the allowed raw GitHub URL.
3. The community-scripts.org page loads only when the script is opened. Only a page that uniquely matches the tree file may fill the detail stage. Start credentials stay hidden until revealed.
4. Assisted Install copies the command, opens the node shell on the chosen cluster and default script node, and pastes without Enter. The person executes the script. Nothing is executed remotely by the extension.
5. Success means the command is on the clipboard and the node shell is open. "Automatically pasted" appears only when the command is visible in that open shell.

### 4.6 Toolbar Click and Window Mode
1. The toolbar click opens the Side Panel in Chrome, or the Firefox-Sidebar in Firefox, by default. The saved Floating Window mode opens the Floating Window.
2. The Floating Window reuses the existing window when one is already open.
3. The side surface and the Floating Window can stay open together.

### 4.7 Settings
1. The gear is named Settings and opens the same Settings on the side surface, the Floating Window, and the options page. Firefox names the side choice Firefox-Sidebar.
2. Tabs cover cluster, display, console tabs, toolbar click, script cache, default script node, Settings-Backup, SSH, help, and about.
3. Save covers cluster access, console tabs, toolbar click, script cache, and default script node. Test Connection only checks. Save, Test Connection, and Reset stay visible on every Settings tab.
4. Leaving Settings without Save discards unsaved Save fields. SSH fields save when leaving Settings and when exporting. Invalid SSH fields keep Settings open.
5. The first Save stores a cluster only after the connection succeeds. A later Save may store credentials even if the host is unreachable.

### 4.8 Settings-Backup
1. Export collects the settings keys and encrypts them with the chosen password.
2. Import decrypts, validates, and restores storage. Settings-Backup is the only path between Chrome and Firefox.
3. A successful import leaves onboarding and shows the list. A failed import stays with the error. An imported Chrome window id is dropped. Script cache content, the Floating Window id, and SSH key files are not part of the backup.

### 4.9 Factory Reset
1. Reset asks for a second confirmation.
2. The reset clears the cluster skeleton, script caches, and the remembered Floating Window id.
3. The surface returns to onboarding.

### 4.10 SSH Config Export
1. Settings, Extras, holds user, key catalog, per-host overrides, host defaults, and export format.
2. The extension reads enabled clusters and exports Linux guests that have an address. LXC addresses are not limited to eth0.
3. Output is OpenSSH, PuTTY `.reg`, or CSV.

### 4.11 Manual Backup
1. Backup jobs are listed from `GET /cluster/backup`.
2. One covering active job supplies storage and mode. Several covering jobs require a choice. Without a covering job the user chooses a backup storage and the mode is snapshot.
3. The confirmation names the guest. Cancel starts nothing. After start, the task appears in the cluster tasks.

## 5. Security Model
- **Tokens**: Stored locally in `chrome.storage.local`, not encrypted at rest by the extension, and sent only to the configured Proxmox host.
- **Settings-Backup**: The exported file is encrypted with the user password. Live storage is not that file.
- **Third-party requests**: GitHub for the Script Store list and install command, community-scripts.org for the opened script page, Google Fonts for Outfit.
- **Permissions**: both packages use `storage`, `tabs`, `scripting`, `downloads`, `downloads.open`, `cookies`, and host access for the configured Proxmox hosts and those third-party sources. Chrome also uses `sidePanel` and `system.display`. Firefox declares authentication information and website content as required data collection.

## 6. Quality and Release Verification
- **Tests**: Playwright covers the Chrome product surfaces, the library seams, and both install packages. Firefox Desktop is checked on the current Release and the current ESR with `node scripts/check-firefox-runtime.js`.
- **Screenshots**: Five Chrome `1280x800` images and five Firefox `1280x800` images, light and dark side by side, English UI: Zeilenkonsole, expanded guest with backup jobs, Script Store detail stage, onboarding, and Floating Window. At least one Firefox image shows the Firefox-Sidebar. Start credentials stay hidden. Settings and Settings-Backup are not store images. Chrome images are not reused for Firefox.
- **Release Discipline**: Version bumps, docs, screenshot refresh, and local tests stay release gates. `npm run check:release` verifies version consistency and English/German locale key parity. The GitHub release ZIP excludes tests, Playwright output, mock tooling, and portfolio sources. Store upload waits until the overhauled UI stands.
