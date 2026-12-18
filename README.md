# Yandex Calendar Integration Remastered

> Fork of [obsidian-yandex-calendar-integration](https://github.com/CaDuCT-3aTeuHuK/obsidian-yandex-calendar-integration) by [CaDuCT-3aTeuHuK](https://github.com/CaDuCT-3aTeuHuK), the original author.

An Obsidian plugin that fetches the current day's events from all user Yandex calendars and inserts them
into a ```yandex-calendar block in the active daily note. The event format is set by a template that lives
directly in that block in the note, not in the plugin settings. Runs on desktop and mobile; there is no
background sync — events are inserted only when you run the command.

The plugin trusts Obsidian's own definition of a daily note: the active file counts as a daily note only
if the core **Daily notes** plugin lists it (its configured folder and date format). The plugin has no
folder/format settings of its own.

## Architecture

Source lives in `src/` as CommonJS modules; `dst/main.js` is the esbuild bundle that
Obsidian loads. Runtime dependencies: none beyond the `obsidian` module provided by the app.

```
src/
  ├─ main.js                    plugin entry: commands, settings, editor insertion
  ├─ daily-note-service.js      asks the core Daily notes plugin for the active note's date
  ├─ yandex-calendar-client.js  fetches the configured iCal export feeds, iCalendar parsing
  ├─ calendar-event-dto.js      event model + template formatting
  ├─ settings-tab.js            settings UI
  └─ ui-text.js                 all user-facing strings (labels, notices, command names)
```

## Prerequisites

- Obsidian `1.8.0` or newer with the core **Daily notes** plugin enabled and configured (folder +
  date format).
- A Yandex account with calendar access.
- Internet access for the CalDAV requests.
- Node.js `>= 22` — for building and running the test suite.
- [`just`](https://github.com/casey/just) (command runner) — only needed for the `just` recipes in
  `docs/build-and-install.md`; the npm scripts work without it.

## Building and installing from source

See [`docs/build-and-install.md`](docs/build-and-install.md) — build instructions and the
step-by-step guide to installing the plugin into any vault.

## Installation

From the Community plugins catalog (Settings → Community plugins → Browse → "Yandex Calendar
Integration Remastered"), or manually: download the release archive, unzip it into
`<vault>/.obsidian/plugins/yandex-calendar-integration-remastered/`, restart Obsidian and enable the
plugin.

## Usage

1. In Yandex Calendar, open each calendar's settings → **Export** tab and copy the **iCal** export
   link. Then open the plugin settings, add the links with a name of your choice.
2. Put a ```yandex-calendar block with template lines into the daily note — or into the daily-note
   template file, so every new daily note gets it. Every template line must contain at least one
   `${...}` placeholder:

   ````text
   ```yandex-calendar
   - [ ] \[${calendar}] (${url}) | ${timeStart} – ${timeEnd}: ${summary}

   # ${summary} - event title
   # ${calendar} - calendar name
   # ${timeStart} - start time (HH:mm)
   # ${timeEnd} - end time (HH:mm)
   # ${dateStart} - full start date and time
   # ${dateEnd} - full end date and time
   # ${description} - event description
   # ${url} - link to the event
   ```
   ````

3. Run the command **"Yandex Calendar Integration Remastered: Insert event template"** from the command
   palette (`Ctrl/Cmd+P`), or bind it to a hotkey. The plugin fetches the
   day's events, sorts them by start time and fills them into the block below the template lines:

   ````text
   ```yandex-calendar
   - [ ] ${timeStart} - ${timeEnd}: ${summary}
   	Description: ${description}
   	Event link: ${url}
   - [ ] 10:00 - 11:00: Team sync
   	Description: ...
   	Event link: ...
   ```
   ````

   If the note has no ```yandex-calendar block yet, the plugin inserts one at the cursor with the
   default template shown above — edit its template lines to taste. The command also works outside
   daily notes: on the daily-note template file it inserts the block with the template lines only,
   without fetching events.

4. To update the events later, run **"Yandex Calendar Integration Remastered: Update calendar"**
   (default hotkey `Ctrl/Cmd+Shift+E`): it re-fetches the day's events and replaces
   everything in the block except the template lines (lines containing `${...}`) and `#` comment
   lines. If the note has no ```yandex-calendar block, the plugin shows "No calendar block in this
   note" and inserts nothing. If there are no events for the day, the plugin shows "No events for
   today" and writes that line into the block; if only some calendars respond, the block gets a
   `Warning: failed to fetch from calendar: ...` line.

The block is also filled automatically: when a daily note opens whose block contains only template
lines and `#` comments (no generated events yet), the plugin fetches the day's events and fills the
block — this includes a note just created from the daily-note template, since Obsidian opens it
right away. If the fetch fails, the plugin shows a brief notice and writes `Error: ...` into the
block; it stays there until the next successful update. No events — the block gets a "No events
for today" line and is re-checked on the next open. If only some calendars respond, the block gets
a `Warning: failed to fetch from calendar: ...` line.

### Event pattern

The template lives in the ```yandex-calendar block itself: lines that contain `${...}` placeholders
are template lines and are preserved on every refresh; lines starting with `#` are comments,
preserved verbatim; all other lines are plugin-generated events and are replaced on refresh.

Placeholders:

| Placeholder | Meaning |
|---|---|
| `${summary}` | event title |
| `${calendar}` | calendar name |
| `${timeStart}` | start time (HH:mm) |
| `${timeEnd}` | end time (HH:mm) |
| `${dateStart}` | full start date/time |
| `${dateEnd}` | full end date/time |
| `${description}` | description |
| `${url}` | event link |

Default template lines:

```text
- [ ] ${timeStart} - ${timeEnd}: ${summary}
	Description: ${description}
	Event link: ${url}
```

## Testing

```sh
npm test
```

Runs the `node:test` suite in `tests/` — zero dependencies. The `obsidian` module and browser
globals are stubbed in the test file, so nothing outside Node is needed. The npm script runs the
suite in the `Europe/Moscow` timezone; the `TZ=` prefix is POSIX-only, so on Windows run it in WSL
or set the timezone first.

## Known limitations

- System read-only calendars (holidays, birthdays) are skipped — only user calendars are fetched.
- Only the first ```yandex-calendar block in the note is used — keep one block per note.
- Every template line must contain at least one `${...}` placeholder: lines without placeholders are
  treated as generated events and replaced on refresh. Static text belongs outside the block or in
  `#` comment lines.
- Long iCalendar fields that span multiple folded lines (RFC 5545 line folding) are only partially
  parsed: continuations of `DESCRIPTION` and `SUMMARY` are dropped.
- A ```yandex-calendar block inside a larger code fence (for example, in a note documenting the
  plugin) will be rewritten like a regular block.
- Recurring events (`RRULE`) in the iCal feed are not expanded: only concrete `VEVENT` entries are
  shown.
- Only events whose start falls inside the note's day are shown; multi-day events that started
  earlier are skipped.

## Security

- The plugin stores no passwords. The iCal export links contain a private token: anyone with the
  link can read the calendar, and the links live in the plugin settings (`data.json`), which syncs
  with the vault.
- All requests go over HTTPS with Basic auth.
- The plugin only reads user calendars via CalDAV.

## Troubleshooting

**Events are not inserted:**

- Make sure the active file is a daily note (correct folder and date format, per Obsidian's own
  Daily notes settings).
- Check that the calendars are added in the settings and the iCal export links are correct.
- Check the internet connection.

## License

MIT — see `LICENSE`.
