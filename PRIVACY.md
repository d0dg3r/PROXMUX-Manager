# Privacy Policy for PROXMUX Manager

Last Updated: 30.12.2026

PROXMUX Manager monitors and operates Proxmox VE clusters in the browser. It runs as a Chrome extension and as a Firefox Desktop add-on. This policy describes which data the extension stores and which servers it contacts. The developer does not receive cluster data, tokens, or settings.

## 1. Local data
PROXMUX Manager stores cluster URLs, API tokens, display settings, SSH export settings, favorites, and Script Store caches in the browser profile through `chrome.storage.local`. Tokens and settings stay on the local machine. They are not sent to a PROXMUX server. The live token store is local browser storage, not an encrypted vault. A Settings-Backup file is encrypted with the password chosen at export. Settings-Backup and SSH export stay on the local machine. They are not a transfer to the developer.

Chrome and Firefox do not share storage. Settings-Backup is the way to carry a setup from one browser to the other. An imported Chrome window id is not treated as a Firefox window. Script cache content, the Floating Window id, and SSH key files do not travel with the backup.

## 2. Proxmox hosts
API requests go only to the Proxmox hosts configured by the user. Those requests send the API token and receive cluster answers. Console and shell tabs open those same hosts. Session checks read the Proxmox login cookie and confirm the session for the configured host.

## 3. Third-party requests
The extension contacts these servers:
- `api.github.com` and `raw.githubusercontent.com` for the Script Store list and install command from the community-scripts/ProxmoxVE tree.
- `community-scripts.org` when a script is opened, to fill the detail stage.
- `fonts.googleapis.com` and `fonts.gstatic.com` for the Outfit typeface used by the Side Panel, the Firefox-Sidebar, and the Floating Window.

No catalog is loaded from a community-scripts.org API. Start credentials from an opened script page stay hidden until revealed and are not shown on the list row.

## 4. Permissions
Both packages use:
- `storage`: local settings, tokens, and caches.
- `tabs` and `scripting`: console tabs and Assisted Install paste into the node shell.
- `downloads` and `downloads.open`: SPICE `.vv` files. Firefox saves the file and opens it only after the Open click.
- `cookies`: Proxmox session check for consoles.
- `host_permissions` (`https://*/*`): configured Proxmox hosts and the Script Store sources above.

Chrome also uses `sidePanel` for the Side Panel and `system.display` for the Floating Window position on a visible screen.

Firefox uses the Firefox-Sidebar on the same surface page. The Firefox package declares required data collection for authentication information and website content. It does not declare that no data is collected.

## 5. Changes
Updates to this policy are recorded in this document.

## 6. Contact
Questions can be sent through the GitHub repository: https://github.com/d0dg3r/PROXMUX-Manager
