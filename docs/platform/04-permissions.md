# Who may do what

Decided in the database for every caller. Tested through the same functions and tables the API exposes.

| | Owner | Administrator | Publisher | Editor | Sales | Viewer | Assistant | Visitor |
|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|
| Read published content | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Read drafts and history | ✓ | ✓ | ✓ | ✓ | | ✓ | if granted | |
| Edit content drafts | ✓ | ✓ | ✓ | ✓ | | | if granted | |
| Edit theme, header, footer, motion drafts | ✓ | ✓ | ✓ | | | | if granted | |
| Upload files | ✓ | ✓ | ✓ | ✓ | | | | |
| Publish, unpublish, redirects | ✓ | ✓ | ✓ | | | | only a version a person approved | |
| Approve a request | ✓ | ✓ | ✓ | | | | | |
| Client requests | ✓ | ✓ | | | ✓ | | never | send only |
| Settings, alerts | ✓ | ✓ | | | | | never | |
| Activity log, health | ✓ | ✓ | ✓ | | | | never | |
| People and roles | ✓ | | | | | | never | |

An assistant has the **smaller** of what its person may do and what they granted. If the person's role is lowered or removed, so is the assistant's access, on the next call.

- An account with two-step login on has no role until the code is entered.
- The last owner cannot be removed, also when two people try at the same moment.
- Pausing an account ends its role at once, then blocks sign-in.

## Privileged database functions

All have a fixed `search_path`, and none is callable by everyone by default. Visitors can call exactly these: `send_enquiry`, `send_message`, `site_snapshot`, `preview_open` (needs a token), `alerts_claim` and `alerts_done` (need the alert token), and two read-only checks used by the table rules. A test fails if this list changes.
