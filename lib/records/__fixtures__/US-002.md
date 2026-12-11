---
id: US-002
title: Hold each exception as one case with its ERP data
epic: EP-001
status: changed
requirements: [REQ-001, REQ-002, REQ-003, REQ-011]
design: [SD-002]
spm_number: STRY0010019
---

## Story

As an AP agent, I want each invoice exception held as one case with its ERP data so that I have everything I need without opening the spreadsheet.

## Acceptance criteria

1. Given an exception case, when I open it, then I see invoice number, PO number, supplier, exception type and variance amount in GBP.
2. Given I set the exception type, when I open the choice list, then the values are exactly: price mismatch, quantity mismatch, missing goods receipt, missing purchase order, suspected duplicate, tax code mismatch, blocked supplier.
3. Given an exception case, when I view its ERP hold state, then the values are none, hold requested, held, hold failed, release requested and released.
4. Given an exception case, when I view it, then it has a services PO flag and a root cause field.
5. Given an exception case, when I view it, then it has a number, an assignee and a state like any other task.

## Notes

Table `x_imap_mockco_ptp_exception` extends Task (SD-002). Fields: invoice_number, po_number, supplier, exception_type, variance_amount, services_po, erp_hold_state, root_cause, erp_event_id.

## Open questions

- Root cause values (REQ-011).
- How the services PO flag is set (REQ-003).
- Case number prefix.

## Change history

| Date | Change | Source |
| --- | --- | --- |
| 2026-12-10 | AC2 changed: old six values, new seven (blocked supplier added), per SD-002 | inputs/meetings/2026-12-10-ptp-follow-up-2.md#00:01:30 |
