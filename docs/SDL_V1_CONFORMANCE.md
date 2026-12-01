> Portfolio status: [STATUS.md](https://github.com/AndrewLamSingapore/orqevia/blob/main/STATUS.md) is the sole portfolio status reference. Each product owns its source, configuration, contracts and domain records. The [operational manifest](https://github.com/AndrewLamSingapore/orqevia/blob/main/governance/operational-manifest.json) provides dated ORQEVIA component and observation references; it does not establish deployment status.

# Shared Design Language v1 — The Portal / ORQEVIA Conformance

This repository implements Shared Design Language v1 concepts independently. It has no runtime dependency on VELYQUA Cloud or the Game Platform.

## Product boundary

The Portal is a standalone discovery and knowledge-loop product. It may crawl, synthesize, update its own knowledge state, generate digests, and draft content within its own controls. ORQEVIA is the separate successor orchestration platform; optional cross-product integration requires explicit configuration and authorization. Public publishing, spending, and other consequential external actions remain policy-governed.

## Stable Spine contract

Every consequential proposed action must:
1. be represented as an Action Envelope v1;
2. be classified before execution;
3. resolve to one of AUTO, BOUNDED_AUTO, GATED, or PROHIBITED;
4. execute only through an authorized connector path;
5. record execution and verification separately;
6. produce append-oriented audit evidence with the correlation ID;
7. never let a reasoner directly mutate authority or trust state.

## Reasoning isolation

PRIME CORE / Portal reasoning returns a recommendation, proposed Action Envelope, or abstention. Reasoners do not receive connector credentials and cannot self-authorize.

## Store separation

Memory, Event Bus, and Audit Trail are distinct logical systems. Operational records are not promoted to cognitive memory unless a product-level write policy explicitly promotes them.

## Trust

Trust is action-specific evidence consumed by policy. It is not a global agent score. Trust changes only through pre-approved deterministic rules or explicit human authorization.

## Version

Implemented contract target: `SDL 1.0`.
