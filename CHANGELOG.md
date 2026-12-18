# 0.1.2

- Calendars are now listed directly from the calendar home collection; broken CalDAV discovery removed (fixes "No events for today" when events exist)
- Fetch failures are no longer misreported as "No events for today": real errors surface as "Failed to update the calendar block" with details in the console
- CalDAV responses with HTTP status 400+ now raise an error
- Added support for the Daily Notes plugin API reworked in Obsidian 1.10+ (fixed "getAllDailyNotes is not a function" on newer versions); older Obsidian versions keep working via fallback

# 0.1.1

- Event template moved into the ```yandex-calendar block in the daily note; the pattern setting was removed from plugin settings
- Events are fetched from all user calendars

# 0.0.1

- Initial release