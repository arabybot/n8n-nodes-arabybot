# Changelog

## 1.0.4 — 2026-12-15

- **Variables** of Send Template moved under *Additional Fields*, next to the header and buttons (a template may have none).
- **Tracking Number** (Order → Add Tracking) and **Stock Change** (Product → Update Stock) are now required, so n8n's package scanner reports no warnings.

## 1.0.3 — 2026-12-15

Changes asked for in n8n's verification review:

- Optional fields moved into collections: **From Number** under *Filters* (WhatsApp Template → Get Many), **Note** under *Additional Fields* (Order → Update Status), **Carrier** and **Tracking URL** under *Additional Fields* (Order → Add Tracking).
- The Verify notice is now the description of the **Code** field and of the Verify operation.
- The Store Trigger notice keeps only the sentence about adding and removing its address; the store key requirement and the settings path are in the README.

## 1.0.2 — 2026-12-04

- **Simplify** option (on by default) for Order Get, Order Get Many and Product Get Many: ten flat fields; turn it off for the full record.
- Every refusal now says how to solve it (check the credential, use a write key, wait and run again…), as n8n's UX guidelines ask.
- Action names without articles, a description on every operation, placeholders that start with "e.g.".

## 1.0.1 — 2026-12-04

- Built with n8n's community node tooling (`@n8n/node-cli`): TypeScript sources, `n8n-node lint` clean, strict mode for n8n Cloud.
- Published from GitHub Actions with npm provenance.
- **ArabyBot Store Trigger** now adds its webhook address to the store when the workflow is activated and removes it when deactivated, using the **ArabyBot Store API** credential (a key with write access). The separate «ArabyBot Store Webhook» credential is no longer needed.
- Icons for the light and dark themes.

## 1.0.0 — 2026-12-04

- First release: WhatsApp messages and templates, WhatsApp verification codes, store orders and products, and a signed store trigger.
