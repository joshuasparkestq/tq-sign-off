---
id: SD-002
title: Exception case table extends Task
area: data-model
fit: customise
status: changed
requirements: [REQ-001, REQ-002, REQ-003, REQ-011]
stories: [US-002]
---

## Design decision

One table, `x_imap_mockco_ptp_exception` (Invoice exception), extends Task. Each ERP exception event creates one record. It holds the event data, the exception type, the hold state and the root cause.

## ServiceNow elements

| Element | Type | Notes |
| --- | --- | --- |
| `x_imap_mockco_ptp_exception` | table | Extends `task`. Number prefix to confirm. |
| invoice_number | field | String. From the event. |
| po_number | field | String. From the event. |
| supplier | field | String. From the event. No supplier master in scope yet. |
| exception_type | field | Choice: price mismatch, quantity mismatch, missing goods receipt, missing purchase order, suspected duplicate, tax code mismatch, blocked supplier |
| variance_amount | field | Currency, GBP. From the event. |
| services_po | field | True/false. Drives routing in SD-005. Source not yet known. |
| erp_hold_state | field | Choice: none, hold requested, held, hold failed, release requested, released |
| root_cause | field | Choice. Values not yet agreed. |
| erp_event_id | field | String. For duplicate event checks, if the ERP sends one. |

## Platform fit

Extending Task gives assignment, state, approvals, SLAs, journal fields and workspace support without custom code. A new table is needed because SD-001 rules out AP Operations tables.

## Upgrade impact

Low. Custom table in the app scope. Re-test forms and lists if Task changes in an upgrade.

## Open questions

- Exception type code values sent by the ERP (REQ-002).
- How a services purchase order is identified; the event does not carry PO type (REQ-003).
- Root cause values and who sets them (REQ-011).
- Whether the ERP sends a unique event ID for duplicate event checks.
- Whether supplier should reference a supplier table later. Phase one keeps it as text.

## Change history

| Date | Change | Source |
| --- | --- | --- |
| 2026-12-03 | Created | /design |
| 2026-12-03 | Stories linked: US-002 | /stories |
| 2026-12-10 | exception_type choices changed: old six values, new seven (blocked supplier added) | inputs/meetings/2026-12-10-ptp-follow-up-2.md#00:01:30 |
