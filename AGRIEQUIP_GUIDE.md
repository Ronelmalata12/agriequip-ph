# AgriEquip PH application guide

AgriEquip PH now uses one responsive website and a shared Node.js + SQLite backend. The Web/Mobile presentation selector, iframe, and simulated phone frame have been removed.

See [README.md](README.md) for installation, administrator configuration, phone testing, production startup, database storage, and verification commands. Older presentation instructions about browser-only records and fixed sample login credentials no longer apply.

## Farmer workflow

1. Create a farmer account and sign in with the registered mobile number.
2. Browse equipment, search, and filter by category and availability.
3. Review the equipment, owner, location, daily rate, and inclusions.
4. Choose dates and pickup or delivery. Both selected dates count.
5. Review the estimate and submit the request.
6. Wait for administrator approval, then confirm the booking in My Rentals.
7. Coordinate pickup. The administrator records the inspection and marks the rental Active.
8. Return the equipment. The administrator records return checks and marks it Completed.
9. Review previous rentals and status history. Cancel an eligible request with a reason if plans change.

## Administrator workflow

1. Sign in using the administrator account created on the server.
2. Review requests, equipment photos, farmer contacts, dates, pickup/delivery, and estimates.
3. Approve an available request or reject it with a reason. Conflicting approved dates cannot be saved.
4. After farmer confirmation, record pickup and return inspections.
5. Manage equipment availability, rates, images, and owner/cooperative records.
6. Review transactions and in-app notifications.

An administrator cannot submit a farmer rental request. Screen size changes the layout only; it never changes the account's permissions.

## Shared records

All operational records are stored in the server database. Sign in on different devices to see the same account's records. Use a separate browser profile or incognito window to show another account simultaneously. Data from the old browser simulation is not automatically migrated.

The starting catalog is fictional. Online payments and external messaging providers are not connected. A Node server with persistent storage is required; GitHub Pages alone cannot host the complete application.
