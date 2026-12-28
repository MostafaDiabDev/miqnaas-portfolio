# Publishing and files

## Steps

```mermaid
stateDiagram-v2
  [*] --> preparing: publish_begin checks permission, version, content, files
  preparing --> published: publish_commit, one transaction
  preparing --> failed: conflict, error, cancelled, or left for 30 minutes
  failed --> preparing: tried again
```

`publish_commit` checks everything a second time under a lock. Then, all together or not at all: the version is frozen in the history, the public copy is replaced, old addresses are forwarded, the request is closed, and the site's version number grows. The same key repeated publishes once.

## Asking and approving

`pending → approved → published`, or `rejected`, `revoked`, `expired`. Any change to the draft makes it `superseded`.

An approval names one item, one version and its exact content. It lasts 15 minutes, works once, can be withdrawn, and needs a person with publishing permission in the studio.

## Files

| | Before | Now |
|---|---|---|
| Uploaded | private | private |
| Checked | in the browser | in the browser, then by the server from the file's first bytes. Unchecked files cannot be published |
| Published | copied to a public place **before** publishing succeeded | stays private; the server hands it out only while published content uses it |
| Unpublished | public address kept working | 404 within a second. Browsers ask again every time |

While GitHub Pages still serves the site it needs public copies (`media_delivery = copy`). Even then a copy can only be made for a publication that has just passed every check, by the person publishing, and is removed if the last step fails. Leftovers are found by `media_leftovers()` and cleaned from System health.

A file someone already downloaded cannot be taken back.

## Previews

`/preview/<token>/` shows one saved version. Only a hash of the token is stored. A link lasts 5 minutes to 24 hours, can be ended, and ends when its maker loses access. It is never cached or indexed. An ended link answers 410.

## Undoing

- **One page:** History, Restore as draft, Publish. History is never deleted.
- **The whole site as visitors see it:** publish the earlier version of each changed item. The Activity log lists them.
