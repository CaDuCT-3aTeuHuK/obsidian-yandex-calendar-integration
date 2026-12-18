# 1.1.0

- "Update events from calendar" command is back: it appends only events missing from the note's calendar region, never rewrites or deletes user lines; existing events are matched by title and start time
- Filled daily notes now wrap the calendar section in `%% Yandex Calendar Integration Remastered startregion %%` / `%% ... endregion %%` markers (invisible in reading mode), so updates can find the section
- The yandex-calendar block can now configure the section heading: a `#`–`######` line as the block's first line enables it (level = number of `#`, text = headingName); an empty line right after it sets emptyLineAfterHeading; "Insert event template" inserts the default block with `## Yandex Calendar Events`
- The update command reads the template from the yandex-calendar block in the daily-note template file; falls back to the default pattern
- Service lines (`Error: ...`, `Warning: ...`, "No events for today") are removed from the region on a successful update

# 1.0.0

- Daily notes are filled exactly once, when they are created: the ```yandex-calendar block is replaced by plain event lines without a code fence
- "Update calendar" command removed (deprecated); events are no longer re-fetched on demand
- ${url} now renders as an Obsidian markdown link; the link label is configurable in the settings (default "link")

# 0.3.1

- Calendars are now configured as a list of iCal export links in the plugin settings; CalDAV, email and app password storage are gone

# 0.3.0

- App password moved to Obsidian's encrypted secretStorage (minAppVersion 1.11.5); the existing localStorage password is migrated automatically
- "Refresh events" command renamed to "Update calendar": it no longer inserts a block and shows "No calendar block in this note" when the note has none
- The block now reflects the fetch result: "No events for today" on success with zero events, "Error: ..." on failures, "Warning: failed to fetch from calendar: ..." when only some calendars respond; all calendars failing counts as an error
- Removed the "Note date" notice on manual refreshes

# 0.2.2

- The daily-notes template file is no longer treated as a daily note: opening it doesn't trigger automatic updates, and the manual command keeps inserting the block without fetching events

# 0.2.1

- Default template is now a single line using the calendar, url and time placeholders, followed by a `#` comment section describing every variable; `#` lines inside the block are preserved on refresh
- Daily notes are filled automatically when opened (including notes just created from the daily-note template); fetch and configuration errors are written into the block next to a brief notice

# 0.2.0

- The ```yandex-calendar block can now be inserted into any note, including the daily-note template file: outside a daily note the block is inserted or refreshed with template lines only, without fetching events
- Removed the "This is not a daily note" notice; "No events for today" now appears only when a daily note has no events, and the block is left untouched
- Block updates no longer require a stored password; credentials are still needed to fetch events in a daily note
- Command names and notices now use "Yandex Calendar Remastered"; commands are "Insert event template" and "Refresh events"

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