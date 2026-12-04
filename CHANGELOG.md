# Changelog

## 1.0.1 — 2026-12-04

- Built with n8n's community node tooling (`@n8n/node-cli`): TypeScript sources, `n8n-node lint` clean, strict mode for n8n Cloud.
- Published from GitHub Actions with npm provenance.
- **ArabyBot Store Trigger** now adds its webhook address to the store when the workflow is activated and removes it when deactivated, using the **ArabyBot Store API** credential (a key with write access). The separate «ArabyBot Store Webhook» credential is no longer needed.
- Icons for the light and dark themes.

## 1.0.0 — 2026-12-04

- First release: WhatsApp messages and templates, WhatsApp verification codes, store orders and products, and a signed store trigger.
