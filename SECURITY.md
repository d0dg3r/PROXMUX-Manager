# Security Policy

## Supported Versions

Currently, only the latest release is actively supported with security updates.

| Version | Supported          |
| ------- | ------------------ |
| 1.3.x   | :white_check_mark: |
| < 1.3   | :x:                |

## Reporting a Vulnerability

If you believe you have found a security vulnerability, please do not open a public issue. Report it through GitHub private vulnerability reporting on the repository if available, or through the repository contact path.

## Data handling
- API tokens and settings stay in local `chrome.storage.local`. Chrome and Firefox do not share that storage.
- Live tokens are not encrypted at rest by the extension.
- Settings-Backup exports are encrypted with the password chosen by the user. Settings-Backup is the transfer path between Chrome and Firefox.
- Assisted Install copies the install command, opens the node shell, and pastes without Enter. The extension does not execute the script.
- Script Store install commands come only from the allowed raw GitHub URL of the selected tree file.
- Firefox opens a saved SPICE file only after the Open click. The developer does not receive tokens, sessions, or cluster answers.
