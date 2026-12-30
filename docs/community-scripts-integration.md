# Script Store Integration

This document describes how PROXMUX Manager finds Proxmox VE scripts, shows one opened script, and prepares Assisted Install.

## Catalog source

The list and the install command come only from the GitHub tree of `community-scripts/ProxmoxVE`:

1. `https://api.github.com/repos/community-scripts/ProxmoxVE/git/trees/main?recursive=1`
2. Normalization maps each tree file to a script record (`slug`, `type`, `name`, `installUrl`, `scriptPath`).
3. The list shows the name from the file name and the type from the folder. ALPINE stays the file-name rule `ct/alpine-*.sh`.
4. TOOLS is its own type filter. The list is not capped.
5. Search hits file name, slug, and type.
6. If GitHub is temporarily unavailable, a stale catalog cache may still be shown.

Website scripts without a tree file do not appear. The store does not use a community-scripts.org `/api/`, DevScripts, a database, or script headers as the catalog.

This catalog path lives in `lib/community-scripts.js`.

## Opened detail

A community-scripts.org page loads only when a script is opened:

`https://community-scripts.org/scripts/<slug>`

Only a page that uniquely matches the tree file may fill the detail stage. The stage may show website name, description, category, logo, screenshots, resources, OS, architecture, app website, update notes, and badges when that page supplies them.

If the page is missing, unsafe, or incomplete, the tree entry stays visible and the stage says that details are missing. The extension does not invent fields and does not take start credentials from a foreign page.

Start credentials stay hidden until revealed. They never appear on the list row.

The install command still comes only from the tree path and the allowed raw URL:

`https://raw.githubusercontent.com/community-scripts/ProxmoxVE/main/...`

A different address on the website does not replace that command.

## Selection

Exactly one script can be selected. Opening a script selects it and shows the detail stage. Opening another script replaces the selection. Closing the detail, or a search, type filter, or catalog refresh that hides the script, clears the selection. Changing cluster keeps the selected script. The side surface and the Floating Window share the selection. Assisted Install stays locked until a script is selected.

## Caching

`chrome.storage.local` keeps:

- `communityScriptsCatalogCacheV1`
- `communityScriptsDetailsCacheV1`
- `selectedScriptSlug`

The catalog cache TTL is the Settings field `communityScriptsCacheTtlHours`. An opened page may stay cached. The tree list keeps its own cache.

## Install command

Command generation lives in `lib/install-command.js`. Only trusted raw GitHub URLs are accepted.

```bash
bash -c '$(curl -fsSL https://raw.githubusercontent.com/community-scripts/ProxmoxVE/main/ct/example.sh)'
```

## Assisted Install

1. The user opens one script.
2. The extension copies the tree command.
3. The extension opens the node shell on the chosen cluster and the configured default script node, including from All and Favorites.
4. The extension pastes the command without pressing Enter.
5. The person reviews the command and executes it.

The extension does not execute the script. There is no second copy button and no switch that disables paste.

Assisted Install counts as prepared when the command is on the clipboard and the node shell is open. If the shell does not open or paste fails, the command stays copied and the surface says to paste it manually. "Automatically pasted" appears only when the command is visible in the open node shell. After a visible paste, the surface says to review the command and execute it.

## Limitations

- Public guide slugs can differ from file names. Deterministic rules and a small override map cover known collisions.
- GitHub API rate limits can apply when the catalog is refreshed very often.
- A community-scripts.org page that does not uniquely match the tree file does not fill the stage.

## UI

The Script Store is the detail stage in:

- `popup/popup.html`
- `popup/popup.js`
- `popup/popup.css`

Script cache hours and the default script node are Settings fields on the Side Panel or Firefox-Sidebar, the Floating Window, and the options page.
