# LP Management

This repository is the public sales-surface registry for products for sale and clearly labeled consultation listings.

The goal of this file is to stop landing-page copy, pricing, affiliate wording, and product positioning from drifting across scattered files.

## Source hierarchy

Use this order when information conflicts:

1. **Canonical product repository** — implementation state, supported features, security boundaries, runtime behavior.
2. **`data/products.json`** — catalog metadata such as public product name, current catalog price, URLs, partner status, and commission basis.
3. **`products/<product-id>/sales.html`** — customer-facing sales narrative and offer.
4. **`products/<product-id>/index.html`** — short product overview.
5. **`products/<product-id>/affiliate.html`** — partner-facing sales summary. It must not invent guarantees beyond the Sales LP or Canonical Repository.
6. Completion/support/operator pages — transactional or operational pages only. They must not become a second sales source of truth.

## Review disclosures before linking

`sales-catalog` is the entry point for product overviews, sales pages and inquiries. Maintain seller information and product-specific disclosures in [`rts01-offer/legal/`](https://github.com/nobutakayamauchi/rts01-offer/tree/main/legal). Coverage is incomplete. The seller index alone does not confirm that an offer has a matching disclosure.

1. Start with the product ID, status, `overview_url` and `sales_url` in [the catalog](data/products.json). Check the sales channel too. A product name or matching price alone cannot identify the applicable terms.
2. Compare the offer with the seller index and the product page for that channel. Check price, fees, payment timing, delivery, cancellation and refunds. If a page is missing or terms are unverified, record the gap in the review and hold the link change.
3. Follow the [approval rules](AGENTS.md). Verify the approved disclosure at its public URL before publishing links from the catalog. Check the payment provider's disclosure URL separately, where applicable.
4. Test both directions from the overview and sales page, counting a shared page once. Verify the return link and inquiry form select the same product. Record the URLs checked, result and any gaps in the pull request.

## Standard LP bundle

Each sellable product should use this bundle where applicable:

```text
products/<product-id>/
├── index.html          # Product Overview
├── sales.html          # Customer-facing canonical Sales LP
├── affiliate.html      # Partner guide, when partner sales are enabled
├── sales.css           # Product-specific LP presentation, if needed
└── *-complete.html     # Transaction completion pages, when needed
```

The product must also have one record in `data/products.json`.

## Change rule

A meaningful offer change is not complete until all affected surfaces are checked in the same change set.

Changes that normally require a cross-file check:

- price or pricing model;
- target customer / positioning;
- supported AI/provider/model;
- current vs planned feature wording;
- checkout URL;
- partner status or commission;
- support terms;
- hosting / BYOK / inference-payer policy;
- security or availability claims;
- product name or canonical repository.

For a price change, check at minimum:

```text
data/products.json
products/<product-id>/sales.html
products/<product-id>/index.html
products/<product-id>/affiliate.html
README.md
```

For a product capability change, check the Canonical Repository first. Do not promote a planned capability to a current capability only because it appears in marketing copy.

## Current WebAI Bridge positioning

Customer-facing message:

> AIを借りるのではなく、AIを配る場所を自分で持つ。

Current commercial boundary:

- current public edition: ChatGPT / OpenAI compatible edition;
- standard inference policy: BYOK;
- future provider editions may include high-demand providers such as Claude or Gemini after implementation and verification;
- unsupported providers can be discussed before purchase, but support is not guaranteed;
- creator/platform-funded self-hosted inference is not a general public offer;
- self-hosted inference may only be considered as an individually reviewed contract with explicit usage, budget, prohibited-use, suspension, and risk terms;
- customer-facing price should be revealed after the value proposition in the Sales LP rather than dominating the hero section.

## Time-sensitive platform claims

Claims about external platforms such as ChatGPT / GPTs, provider pricing, plan eligibility, API policy, or publishing availability can become stale.

When such a claim appears in an LP:

- include an explicit date when useful;
- link to an official source where practical;
- re-check the source before materially rewriting the LP;
- do not turn a provider risk into a guaranteed outcome (for example, avoid claiming that an account will definitely be permanently banned).

## Affiliate discipline

Affiliate copy is a summary, not an independent product specification.

Partners should be sent to `sales.html` for the customer-facing offer. Technical questions should resolve to `index.html` or the Canonical Repository. Affiliate pages must not independently promise provider support, hosted inference, delivery dates, or security guarantees.

## Why this exists

The catalog already centralizes public product pages. The remaining failure mode is semantic drift: one page says one price, another says another; one page calls a feature current while another calls it planned; one partner page over-promises something the runtime does not support.

Treat the LP bundle and `data/products.json` as one managed sales artifact, not as unrelated HTML files.

## Readiness and checkout

- `for_sale`: existing service offer; scope is agreed through inquiry.
- `consultation_required`: price is listed, but delivery and commercial terms must be confirmed before purchase.
- `consultation_only`: development-stage inquiry; a reference price is not a released-product offer.
- Keep catalog labels, all LPs, partner summaries, and dynamically inserted mobile CTAs aligned.
- Do not restore direct checkout until the actual deliverable, applicable commercial disclosures, and purchase conditions have been verified. Do not reuse the Brain draft as Stripe terms.

## Product-specific commercial disclosures

Use the existing [RS AI disclosure page](https://nobutakayamauchi.github.io/RTS/bridgepatch/tokusho.html) for catalog products. Each sales page links from its price or inquiry section to the matching `#<id>` from `data/products.json`. Each disclosure section links back to that product's `sales_url`.

When adding a product or changing its offer, review its sales page, catalog entry and applicable payment link together. Update the corresponding disclosure section with the verified price, delivery, fees and cancellation terms for that offer. Keep estimates, planned prices and inquiry-only offers labeled as such. Publish and check the disclosure section before publishing the link to it. Test both directions with the public URLs.
