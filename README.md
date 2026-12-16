# IdentityGraph — Project documentation

This folder contains the three core planning documents for the IdentityGraph hackathon MVP.

1. [Project Overview](./01-project-overview.md) — vision, problem, positioning, scope, risks, and pitch.
2. [Product Requirements Document](./02-product-requirements.md) — users, workflows, functional requirements, acceptance criteria, metrics, and release checklist.
3. [Technical Design Document](./03-technical-design.md) — architecture, data model, Nexus integration, processing pipeline, ranking, provenance, security, testing, and implementation plan.

## Key product constraint

IdentityGraph generates **provisional, evidence-linked candidate relationships** between identity mentions. It does not verify identity, make legal determinations, or automatically merge records. The hackathon MVP must use synthetic data only.

## Before implementation

Verify the current hackathon rules, selected model availability/license, Nexus access, and open-weight-only eligibility. The technical design pins a model ID as a configuration example; confirm the exact model and supported modalities in the Fireworks account before relying on it.
