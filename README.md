# Yandex Calendar Integration Remastered

> Fork of [obsidian-yandex-calendar-integration](https://github.com/CaDuCT-3aTeuHuK/obsidian-yandex-calendar-integration) by [CaDuCT-3aTeuHuK](https://github.com/CaDuCT-3aTeuHuK), the original author.

An Obsidian plugin that fetches the current day's events from all user Yandex calendars and inserts them
into the active daily note. The event format is set by a template that lives in a ```yandex-calendar block
in the daily-note template file, not in the plugin settings. Runs on desktop and mobile; there is no
background sync — the note is filled when it opens and updated only when you run the update command.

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
2. Put a ```yandex-calendar block with template lines into the daily-note template file, so every
   new daily note gets it. Every template line must contain at least one `${...}` placeholder.
   The block's first line configures the section heading: a `#`–`######` line enables it (the
   number of `#` is the level, the rest of the line is its text); an empty line right after it
   renders events below the heading, delete it to render them right after it. A block without a
   heading line produces a section without a heading:

   ````text
   ```yandex-calendar
   ## Yandex Calendar Events

   # The empty line above is emptyLineAfterHeading: true. Delete it to render events right after the heading.
   - [ ] \[${calendar}] | ${timeStart} – ${timeEnd}: ${summary} ${url}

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

3. Run the command **"Yandex Calendar Integration Remastered: Insert event template"** from the
   command palette (`Ctrl/Cmd+P`), or bind it to a hotkey: the plugin inserts the block shown above
   at the cursor. Put the block into the daily-note template file, so every new daily note gets it.

4. When a daily note opens whose block still contains only template lines and `#` comments, the
   plugin fetches the day's events and replaces the block with a calendar section wrapped in
   invisible `%%` region markers:

   ```markdown
   %% Yandex Calendar Integration Remastered startregion %%
   ## Yandex Calendar Events

   - [ ] \[Main] | 10:00 – 11:00: Team sync [link](https://calendar.yandex.ru/event/123)
   %% Yandex Calendar Integration Remastered endregion %%
   ```

   If the fetch fails, an `Error: ...` line is written into the region; with no events the region
   gets "No events for today"; if only some calendars respond, a `Warning: failed to fetch from
   calendar: ...` line is added.

5. Run **"Yandex Calendar Integration Remastered: Update events from calendar"** any time during
   the day: the plugin re-fetches events and appends only the ones missing from the region. It
   never rewrites or deletes lines, so events you edited or checked stay as they are. An event
   already counts as present when a region line matches its title (case-insensitive) and contains
   its start time; the template used to render new events is read from the yandex-calendar block
   in the daily-note template file (falls back to the default pattern). On a successful update the
   plugin's own service lines (`Error: ...`, `Warning: ...`, "No events for today") are removed
   from the region. The command works only in daily notes and never touches anything outside the
   region.

The block is filled automatically when a daily note opens whose block still contains only template
lines, the heading and `#` comments — this includes a note just created from the daily-note
template, since Obsidian opens it right away. The fenced block is then replaced by the region, so
the note keeps no ```yandex-calendar fence. Also set the **Link label** in the settings: `${url}`
is rendered as an Obsidian link `[label](url)`, the default label is "link".

### Event pattern

The template lives in the ```yandex-calendar block itself: lines that contain `${...}` placeholders
are template lines; lines starting with `#` are comments; all other lines are plugin-generated
events and block the automatic fill.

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
  treated as generated events and block the automatic fill. Static text belongs outside the block or
  in `#` comment lines.
- The first non-empty line of the yandex-calendar block is treated as the section heading when it
  matches `#`–`######` and contains no `${...}` placeholders; `#` comment lines belong after the
  template lines.
- During an update, events already in the note are matched by title and start time: a renamed event
  reappears as a duplicate, and two events with the same title and start time count as one.
- The update command reads the template from the daily-note template file; notes without it use the
  default pattern.
- Long iCalendar fields that span multiple folded lines (RFC 5545 line folding) are only partially
  parsed: continuations of `DESCRIPTION` and `SUMMARY` are dropped.
- A ```yandex-calendar block inside a larger code fence (for example, in a note documenting the
  plugin) will be replaced by a calendar region like a regular block.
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
