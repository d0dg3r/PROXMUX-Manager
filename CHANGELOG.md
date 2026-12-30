# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.5.1] - 2026-12-30

### Security
- Replaced all `innerHTML` assignments in `popup/popup.js` and `options/options.js` with safe DOM/SVG node construction (`lib/dom-helpers.js`), eliminating all 16 Mozilla AMO `Unsafe assignment to innerHTML` linter warnings.

## [1.5.0] - 2026-12-30

### Added
- Tactile precision UI with stepped surfaces, 1px top highlights, segmented cluster tabs with cluster color dots, elevated KPI dashboard tiles, and tinted task status badges.
- Three curated visual style presets (**Precision Ops**, **Warm Brass**, **Classic Proxmux**) with full Dark and Light palettes, selectable via live visual swatch cards in inline settings and the options page (included in Settings-Backup and factory reset).
- Inline 3px CPU, RAM, and disk load bars in each resource row with automatic threshold coloring (normal, warning at 70%, critical at 85%).
- Protocol icons on console buttons (`noVNC`, `SPICE`, `Shell`, `SSH`) with semantic hover highlighting.
- Proxmox VE manager version (`PVE x.y.z`) displayed on online node rows before uptime.
- Bundled local Inter typeface (`popup/fonts/`) paired with `ui-monospace` (`tabular-nums`) for technical telemetry; removes external Google Fonts requests.

### Changed
- Recent cluster tasks and backup jobs start as collapsible docks below the resource list to maximize visible guest rows.
- Store descriptions, privacy policies, and store screenshots updated for Chrome Web Store and Firefox AMO.

### Fixed
- Restored `UI Scale` scaling (`calc(16px * var(--ui-scale))`) across the tactile surface layer.

## [1.4.1] - 2026-12-30

### Changed
- An opened Script Store fills the surface. The detail stage uses the remaining height instead of a short panel above the resource list.
- Settings on the side surface, the Floating Window, and the options page use the same compact labeled fields as the Zeilenkonsole.
- Onboarding fills the surface until a cluster with URL and token is stored.

## [1.4.0] - 2026-12-30

### Added
- Firefox Desktop from 140.0 runs the same product, with the Firefox-Sidebar as the default surface and its own install package.
- The Script Store is a detail stage: a narrow rail of filename and type, and an opened script shows the matching page, screenshots, and start credentials that stay hidden until Reveal.
- Assisted Install copies the install command, opens the node shell, and pastes without Enter. The extension does not execute the script.
- Settings, Onboarding, SSH export, and Settings-Backup share one surface on the side panel or Firefox-Sidebar, the Floating Window, and the options page.
- Existing clusters, tokens, and settings migrate forward. Chrome and Firefox do not share storage; Settings-Backup carries a setup between them.

### Changed
- Guest rows show name, type, CPU, RAM, and disk. The Floating Window also shows ID, node, and IP.
- The catalog list and the install command come from the GitHub tree of community-scripts/ProxmoxVE. The community-scripts.org page fills the stage only when it matches that tree file.
- Store screenshots show the detail stage for Chrome and for the real Firefox UI.

### Fixed
- About text on an opened script page stops before category, badges, and visible start credentials, even when no later heading follows.
- A page that names a different tree file with the same filename does not fill the stage.

## [1.3.1] - 2026-09-18

### Fixed
- Cluster tab names are rendered as text nodes, so a crafted cluster name cannot inject HTML into the popup.
- Expanded resource details now replay cached OS/IP/disk data after filter/search re-renders, and a failed detail fetch can retry.
- Console URLs and session checks follow the live failover host instead of always using the configured primary URL.
- Self-signed and TLS errors are classified separately from generic network failures.
- Toolbar clicks fall back to a floating window when Side Panel is unavailable or fails to open.
- Floating window IDs are cleared when the window is closed.
- Two-step reset/remove confirmations expire after a few seconds.
- Auto-discovered failover hosts are stored only when the node name is an IP/FQDN or a sibling of the primary hostname.
- Cluster dashboard/tasks no longer throw when the resource list renders before the tasks-loading flag is initialized.

### Changed
- Verbose session-check console logging is no longer emitted in production.
- Release CI now runs tests and version/locale gates, and the release ZIP excludes test and mock assets.

### Tests
- Added unit coverage for encrypted backups, cluster-store helpers, install-command validation, toolbar routing, failover, and session checks.
- Added a Playwright interaction test for dashboard, tasks, session banner, snapshots, and power confirmation.

## [1.3.0] - 2026-05-30

### Added
- **Session Banner**: When the active cluster has no `PVEAuthCookie`, a non-blocking banner is shown above the resource list explaining that the list works through the API token but consoles need a browser sign-in. Includes a `Sign in` button that opens the cluster URL and a per-cluster dismiss action.
- **Empty-State Hints**: The resource list now renders an explanatory message instead of being silently empty: distinct hints for "no matches for current search/filter" (with a `Clear filters` button), "cluster reachable but empty" (token may lack audit permissions), and "no resources to display" (check token, host reachability, sign-in).
- **Cluster Dashboard**: Optional aggregated CPU, memory, and storage tiles plus node and guest health summary at the top of the resource list, with severity coloring and an "Open dashboard" toggle in inline display settings.
- **Group by Node**: Optional grouping of resources by node with sticky group headers showing per-node guest counts.
- **Snapshot Management**: Per-resource snapshot drawer in the detail card supports listing, creating, deleting, and rolling back snapshots, with two-step confirmations and EN/DE strings.
- **Auto-Refresh**: Configurable interval (`Off / 15s / 30s / 60s / 2m / 5m`) for the active cluster tab; pauses while inline settings are open and resumes after manual refresh.
- **Power Confirmations**: Two-step in-extension confirmation for destructive VM, container, and node power actions (`stop`, `shutdown`, `reboot`, `pause`, `resume`, `suspend`) plus an opt-out toggle in display settings.
- **Pause / Resume**: First-class pause/resume buttons for QEMU guests with full localization and confirmation handling.
- **Recent Cluster Tasks Panel**: Optional task list rendered alongside the dashboard, fed from `/cluster/tasks` with status pills (running, ok, failed) and refresh button.
- **Connection Error UX**: Self-signed-certificate / TLS / network failures now surface a tailored hint plus an `Open Proxmox URL` action, so users can accept the certificate in one click.
- **Lazy Resource Details**: Per-resource OS/IP/disks fetches are now lazy and concurrency-limited (max 4 in flight) — large clusters render their list immediately and only fetch details when a card is expanded or `Expand details by default` is enabled.
- **i18n**: New EN/DE keys for dashboard, group-by-node, snapshots, auto-refresh, power confirmations, tasks panel, and connection error hint.

### Changed
- **Settings Backup / Reset**: Backup and factory-reset now include `autoRefreshIntervalSeconds`, `skipPowerConfirmations`, `groupByNode`, and `showClusterDashboard`.

### Tests
- New unit tests for snapshot endpoints, cluster tasks, pause/resume actions, connection-error categorization, and the auto-refresh helper. Source-level e2e check verifies the snapshots, dashboard, auto-refresh, and power-confirmation artifacts ship in the bundle.

## [1.2.2] - 2026-04-13

### Added
- **Partial cluster load feedback**: In `All Clusters` / `Favorites`, per-cluster refresh failures show a compact banner, error styling on the cluster tab (with tooltip), and English/German strings for the host login hint and partial-load summary.
- **E2E coverage**: Playwright scenario asserting partial failure (one cluster rejects `cluster/resources`) while another cluster still renders.

### Fixed
- **Console session login host**: `Log in` from the session-required overlay opens the Proxmox base URL of the cluster you tried to use, not only the globally active cluster; optional host line clarifies where to authenticate.
- **Connection overlay UX**: Loading error UI stays visible until **Retry** or a successful load; a later header refresh dismisses a stuck error overlay even when the silent refresh path is used.
- **Multi-cluster refresh isolation**: `All Clusters` / `Favorites` loads use `Promise.allSettled` so one failing cluster does not block the rest; last-known resources for a failed cluster are kept when available.
- **Cross-cluster cache on single-tab refresh**: Cached `resourcesByClusterId` entries for clusters not currently being refreshed are preserved instead of clearing the entire map on every fetch.
- **Per-cluster failover persistence**: Discovered node URLs are written to `clusters[id].failoverUrls` and saved with cluster state (replacing ineffective legacy top-level `failoverUrls` writes for multi-cluster clients).

## [1.2.1] - 2026-03-16

### Added
- **Calm Premium Navigation System**: Introduced a calmer, premium visual hierarchy for cluster tabs and filter rows with a single strong active-state signal.

### Changed
- **Filter Interaction Model**: Replaced single-select `All` type behavior with independent multi-toggle filters for `Node`, `VM`, `LXC`, `Online`, and `Offline`.
- **Default Filter Semantics**: Type and status filters now initialize with all toggles enabled and persist per-scope multi-select state.

### Fixed
- **Node Visibility With Status Filters**: Mapped node statuses (`online`/`offline`) to filter statuses (`running`/`stopped`) so nodes remain visible under active status filtering.

## [1.2.1-beta.2] - 2026-03-16

### Added
- **UI Scale Presets**: Added global UI scaling controls (`Compact`, `Standard`, `Large` + fine slider) for popup/sidepanel and options page.
- **Multi-Format SSH Export**: Added OpenSSH, PuTTY `.reg`, and CSV export output with format-aware filenames and MIME types.

### Changed
- **Resource Card Consistency**: Unified row structure and chip placement across `All`, `Favorites`, and cluster-specific tabs.
- **Status Presentation Refresh**: Updated running/stopped/unknown indicators, status filter pills, and transient power-action status chips for clearer state feedback.
- **Stats Alignment**: Standardized details rows to a stable 3-column layout so progress bars share equal width and right-side values align on one vertical line.
- **Control Sizing Consistency**: Rebalanced search field and settings tab sizing/weight in popup and options for better visual hierarchy.

### Fixed
- **Search Field Height Regression**: Fixed oversized popup search input height by constraining rendered control height to match other form controls.
- **Cross-View Scale Sync**: UI scale changes now propagate live between open popup/sidepanel/options contexts via storage change listeners.

## [1.2.0] - 2026-03-15

### Added
- **No-Config Import Entry Flow**: The no-config banner now offers separate `Configure` and `Import Settings` entry points, with direct subtab routing.
- **Encrypted Backup UX Refinement**: In no-config import mode, backup export and Save/Test actions are hidden to keep focus on restore-first onboarding.
- **Factory Reset Helper**: Added a shared reset service that resets all clusters to a single default cluster and restores global defaults consistently.
- **Token Onboarding Guide**: Added a complete setup guide for Proxmox API tokens with best-practice and root fallback paths.
- **Interactive Token Helper Script**: Added `scripts/setup_proxmox_token.sh` to create/manage API users, assign ACLs, create tokens, and print zsh-safe validation commands.
- **Secure Secret Handling**: Token helper now supports unique secret-file output (`600` permissions), plus explicit password-manager import and deletion guidance.

### Changed
- **Multi-Cluster Reset Semantics**: `Reset Settings` now performs a true factory-style reset across all clusters instead of resetting only the active cluster.
- **Screenshot Pipeline**: Store screenshot generation now builds dedicated cluster/connection/settings scenes and exports combined Light+Dark 1280x800 assets.
- **Store Visual Assets**: Replaced old split dark/light screenshot references with new combined release-ready store images.
- **User Docs Formatting**: Standardized user-facing docs with markdown links for internal doc references and fenced `bash` blocks for runnable command sequences.
- **Release Screenshot Process**: Switched screenshot flow to release-integrated handling (assets updated/committed in release branch PRs).

### Fixed
- **Native Browser Dialog Removal**: Removed remaining `window.confirm`/`alert` usage in reset and SPICE error flows; replaced with in-extension confirmation/status UX.
- **Reset Confirmation Consistency**: Added consistent in-addon two-step reset confirmations in popup and options views, including proper state reset on interaction changes.
- **Screenshot Workflow Permissions**: Removed auto-PR behavior from screenshot workflow to avoid GitHub Actions permission failures.
- **Release Notes Consistency**: Updated README release notes heading to match the final stable release.

## [1.2.0-beta.3] - 2026-03-15

### Added
- **No-Config Import Entry Flow**: The no-config banner now offers separate `Configure` and `Import Settings` entry points, with direct subtab routing.
- **Encrypted Backup UX Refinement**: In no-config import mode, backup export and Save/Test actions are hidden to keep focus on restore-first onboarding.
- **Factory Reset Helper**: Added a shared reset service that resets all clusters to a single default cluster and restores global defaults consistently.

### Changed
- **Multi-Cluster Reset Semantics**: `Reset Settings` now performs a true factory-style reset across all clusters instead of resetting only the active cluster.
- **Screenshot Pipeline**: Store screenshot generation now builds dedicated cluster/connection/settings scenes and exports combined Light+Dark 1280x800 assets.
- **Store Visual Assets**: Replaced old split dark/light screenshot references with new combined release-ready store images.

### Fixed
- **Native Browser Dialog Removal**: Removed remaining `window.confirm`/`alert` usage in reset and SPICE error flows; replaced with in-extension confirmation/status UX.
- **Reset Confirmation Consistency**: Added consistent in-addon two-step reset confirmations in popup and options views, including proper state reset on interaction changes.

## [1.2.0-beta.2] - 2026-03-15

### Added
- **Token Onboarding Guide**: Added a complete setup guide for Proxmox API tokens with best-practice and root fallback paths.
- **Interactive Token Helper Script**: Added `scripts/setup_proxmox_token.sh` to create/manage API users, assign ACLs, create tokens, and print zsh-safe validation commands.
- **Secure Secret Handling**: Token helper now supports unique secret-file output (`600` permissions), plus explicit password-manager import and deletion guidance.

### Changed
- **User Docs Formatting**: Standardized user-facing docs with markdown links for internal doc references and fenced `bash` blocks for runnable command sequences.
- **Release Screenshot Process**: Switched screenshot flow to release-integrated handling (assets updated/committed in release branch PRs).

### Fixed
- **Screenshot Workflow Permissions**: Removed auto-PR behavior from screenshot workflow to avoid GitHub Actions permission failures.
- **Release Notes Consistency**: Updated README “What’s New” heading to match `v1.2.0-beta.2`.

## [1.2.0-beta.1] - 2026-03-15

### Added
- **Toolbar Action Modes**: Added configurable default toolbar click behavior to open either Side Panel or a persistent floating window.
- **Inline Advanced Settings**: Settings now open inside the extension UI (side panel/floating view) for faster in-context configuration.
- **Floating Window Controls**: Added direct open/close controls for the floating manager window.

### Changed
- **Display Controls UX**: Moved display toggles directly under filters and redesigned them as compact chips for faster scanning.
- **Visual Consistency**: Unified filter/display chip styling, reduced chip height, and improved section icon/divider alignment.
- **Light Theme Contrast**: Increased contrast across key surfaces and action controls for better readability.
- **Console Actions**: Standardized noVNC/SPICE/SSH/Shell button coloring across light and dark themes.
- **Console Button Order**: Adjusted action order to show `Shell` before `SSH`.

### Fixed
- Side panel opening reliability from toolbar clicks and floating-window transitions.
- In-view settings navigation behavior to avoid opening separate browser tabs/windows.
- Inline settings action styling and visibility cleanup for a clearer, professional settings workflow.

## [1.1.4] - 2026-03-14

### Added
- **Node Management**: Node resources now feature management IP addresses and direct SSH connectivity.
- **Tab Management**: Added advanced tab behavior settings (Always New, Reuse Dedicated, or Focus Machine).
- **Tab Duplicate Prevention**: Intelligently focuses existing console tabs for the same machine, reducing clutter (Default behavior).
- **Console Experience**: Switched Node Shell and LXC consoles to `xterm.js` for native scaling and reliable copy/paste.

### Fixed
- German translations for missing tab management and shell settings.

## [1.1.3] - 2026-03-09

### Added
- Search reset UX with a clear button in the popup search field.
- Keyboard reset behavior for search input via `Escape`.
- Additional store screenshot outputs in `640x400` alongside `1280x800`.

### Changed
- Refreshed store mock and screenshot generation flow to keep dark/light captures aligned with the current popup UI.
- Updated E2E coverage for search clear/reset and filter toggle state behavior.

### Fixed
- Power action status refresh reliability by preserving confirmed target states until cluster resources catch up.
- Search/filter top-bar layout collisions (filter toggle and clear button overlap).
- Screenshot consistency between dark and light variants.

## [1.1.2] - 2026-03-08

### Added
- **Tags Support**: Machine tags from Proxmox are now displayed as pills in the resource list.
- **Interactive Tag Filters**: Discover and click cluster-wide tags in the search bar for instant filtering.
- **Uptime Display**: Real-time, human-readable uptime (e.g., `2d 5h`) for all running resources.
- **Tabbed Settings UI**: Organized "General", "Help", and "About" sections.
- **Enhanced Help**: Comprehensive troubleshooting guide for SPICE, SSH (Guest Agent), SSL, and more.
- **Theme Selection**: Dedicated toggle button in the popup header for quick-switching, plus advanced settings in the options page.
- **Manual Refresh**: Dedicated button in the popup header for on-demand updates.
- **Test Connection**: Instant API validation in the settings page.

### Fixed
- Sidepanel height: now properly fills the screen space.
- Header-based alerts: login/session prompts are always visible during scroll.
- Character Encoding: Fixed heart emoji (❤️) and UTF-8 meta tags.
- Renamed project to **PROXMUX-Manager** and updated all repository references.

## [1.1.1] - 2026-03-08

### Added
- Robust session detection using `chrome.cookies` API for consoles.
- New **Login Required** overlay to guide users when their Proxmox session expires.
- Turquoise (**PROX**) and Orange/Brown (**MUX**) branding overhaul for a premium look.
- Detailed debugging status in the popup for easier troubleshooting.

### Fixed
- Resolved 401 errors when opening consoles due to expired browser sessions.

## [1.1.0] - 2026-03-08
- Feature release with improved UI and session handling (Internal).

## [1.0.2] - 2026-03-07

### Fixed
- Fixed a `ReferenceError` in the popup where `updateFailoverNodes` was not defined, breaking the initial resource load for some users.

## [1.0.1] - 2026-03-07
- Critical bug where the "Save Settings" button on the options page was unresponsive due to an ID mismatch.

## [1.0.0] - 2026-03-07

### Added
- Complete **PROXMUX** branding overhaul (All-Caps branding).
- Dark and Light mode support based on system preferences.
- Automated store screenshot generation (1280x800 JPEG).
- Comprehensive Chrome Web Store onboarding documentation.
- SSH console support for Linux-based VMs and Containers.
- Node Failover logic and automatic cluster node discovery.
- Internationalization support for English and German.
- Privacy Policy and Store Onboarding guide.

### Changed
- Refactored options page for better usability.
- Unified console detection logic for noVNC, SPICE, and Shell.

## [1.0.0-beta.2] - 2026-03-05

### Added
- Initial GitHub Actions release workflow.
- SPICE (.vv) file auto-open functionality.
- Side Panel support for persistent cluster management.
- Proxmox API integration for resource monitoring.

[1.2.2]: https://github.com/d0dg3r/PROXMUX-Manager/compare/v1.2.1...v1.2.2
[1.2.1]: https://github.com/d0dg3r/PROXMUX-Manager/compare/v1.2.1-beta.2...v1.2.1
[1.2.1-beta.2]: https://github.com/d0dg3r/PROXMUX-Manager/compare/v1.2.0...v1.2.1-beta.2
[1.2.0]: https://github.com/d0dg3r/PROXMUX-Manager/compare/v1.2.0-beta.3...v1.2.0
[1.2.0-beta.3]: https://github.com/d0dg3r/PROXMUX-Manager/compare/v1.2.0-beta.2...v1.2.0-beta.3
[1.2.0-beta.2]: https://github.com/d0dg3r/PROXMUX-Manager/compare/v1.2.0-beta.1...v1.2.0-beta.2
[1.2.0-beta.1]: https://github.com/d0dg3r/PROXMUX-Manager/compare/v1.1.4...v1.2.0-beta.1
[1.1.4]: https://github.com/d0dg3r/PROXMUX-Manager/compare/v1.1.3...v1.1.4
[1.1.3]: https://github.com/d0dg3r/PROXMUX-Manager/compare/v1.1.2...v1.1.3
[1.1.2]: https://github.com/d0dg3r/PROXMUX-Manager/compare/v1.1.1...v1.1.2
[1.0.1]: https://github.com/d0dg3r/PROXMUX-Manager/compare/v1.0.0...v1.0.1
[1.0.0]: https://github.com/d0dg3r/PROXMUX-Manager/compare/v1.0.0-beta.2...v1.0.0
[1.0.0-beta.2]: https://github.com/d0dg3r/PROXMUX-Manager/releases/tag/v1.0.0-beta.2
