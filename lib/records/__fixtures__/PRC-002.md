---
id: PRC-002
title: Supplier enquiry
status: agreed
source: inputs/meetings/2026-12-11-supplier-enquiry-portal.md
requirements: [REQ-014, REQ-015]
miro: not drawn
---

Step lists as stated in the scoping call. No Miro board yet: the call asked for the form and home page in Figma instead (inputs/meetings/2026-12-11-supplier-enquiry-portal.md#00:09:10).

## As-is

| Step | Actor | What happens | Source |
| --- | --- | --- | --- |
| EAS-01 | Supplier | Emails the AP mailbox or phones AP to ask about payment status or for a remittance advice | inputs/meetings/2026-12-11-supplier-enquiry-portal.md#00:00:40 |
| EAS-02 | AP | Logs the enquiry in the exceptions spreadsheet | inputs/meetings/2026-12-11-supplier-enquiry-portal.md#00:01:50 |
| EAS-03 | Supplier | Hears nothing back and chases | inputs/meetings/2026-12-11-supplier-enquiry-portal.md#00:01:50 |

Pain points: enquiries fill the mailbox (EAS-01); no status for the supplier, so they chase (EAS-03).

## To-be

| Step | Actor | What happens | Requirement | Source |
| --- | --- | --- | --- | --- |
| ETB-01 | Supplier | Logs in to the Mockco branded supplier portal | REQ-015 | inputs/meetings/2026-12-11-supplier-enquiry-portal.md#00:04:15 |
| ETB-02 | Supplier | Submits an enquiry: invoice number, enquiry type, description | REQ-014 | inputs/meetings/2026-12-11-supplier-enquiry-portal.md#00:05:30 |
| ETB-03 | System | Creates a case for AP | REQ-014 | inputs/meetings/2026-12-11-supplier-enquiry-portal.md#00:06:45 |
| ETB-04 | AP | Works the case and replies | REQ-014 | inputs/meetings/2026-12-11-supplier-enquiry-portal.md#00:06:45 |
| ETB-05 | Supplier | Sees the case status and AP's reply on the portal | REQ-014 | inputs/meetings/2026-12-11-supplier-enquiry-portal.md#00:06:45 |

## Open questions

- How a supplier gets a login before ETB-01 (ACT-005).
- Who in AP picks up the case at ETB-04, and how they hear about it.

## Change history

| Date | Change | Source |
| --- | --- | --- |
| 2026-12-11 | Created | inputs/meetings/2026-12-11-supplier-enquiry-portal.md |
