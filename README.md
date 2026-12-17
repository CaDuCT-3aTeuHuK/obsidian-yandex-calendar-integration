# Yandex Calendar Integration Remastered

> Fork of [obsidian-yandex-calendar-integration](https://github.com/CaDuCT-3aTeuHuK/obsidian-yandex-calendar-integration) by [CaDuCT-3aTeuHuK](https://github.com/CaDuCT-3aTeuHuK), the original author.

An Obsidian plugin that fetches the current day's events from all user Yandex calendars and inserts them at
the cursor in the active daily note, formatted with a configurable template. Runs on desktop and
mobile; there is no background sync — events are inserted only when you run the command.

The plugin trusts Obsidian's own definition of a daily note: the active file counts as a daily note
only if the core **Daily notes** plugin lists it (its configured folder and date format). The plugin
has no folder/format settings of its own.

## Architecture

Source lives in `src/` as CommonJS modules; `dst/main.js` is the esbuild bundle that
Obsidian loads. Runtime dependencies: none beyond the `obsidian` module provided by the app.

```
src/
  ├─ main.js                    plugin entry: commands, settings, editor insertion
  ├─ daily-note-service.js      asks the core Daily notes plugin for the active note's date
  ├─ yandex-calendar-client.js  CalDAV discovery (PROPFIND) and REPORT to caldav.yandex.ru, iCalendar parsing
  ├─ calendar-event-dto.js      event model + template formatting
  ├─ settings-tab.js            settings UI
  ├─ secure-settings.js         app password in app.saveLocalStorage
  └─ ui-text.js                 all user-facing strings (labels, notices, command names)
```

## Prerequisites

- Obsidian `1.8.0` or newer with the core **Daily notes** plugin enabled and configured (folder +
  date format).
- A Yandex account with calendar access and an
  [app password](https://id.yandex.ru/security/app-passwords) (account passwords are not accepted).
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

1. Open the plugin settings: set the **Email** used for the calendar, paste the app password and
   press **Save Password** (stored via Obsidian's `app.saveLocalStorage`), adjust the **Event task
   pattern** if needed.
2. Open a daily note and put the cursor where the events should go.
3. Run the command **"Yandex Calendar Integration Remastered: Insert event from Yandex Calendar at cursor
   position"** from the command palette (`Ctrl/Cmd+P`), or bind it to a hotkey.

To update the block later, run **"Yandex Calendar Integration Remastered: Refresh events from Yandex
Calendar"** (default hotkey `Ctrl/Cmd+Shift+E`): it re-fetches the day's events and replaces the
existing ```yandex-calendar block in the active note, or inserts a new one if none exists.

The day's events are fetched, sorted by start time, formatted with the pattern and inserted at the
cursor, wrapped in a fenced code block so the plugin can find its own block later:

````text
```yandex-calendar
- [ ] 10:00 - 11:00: Team sync
	Description: ...
	Event link: ...
```
````

If there are no events for the day, nothing is inserted. The insert command always appends a new
block at the cursor; use the refresh command to update an existing block in place.

### Event pattern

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

Default pattern:

```text
- [ ] ${timeStart} - ${timeEnd}: ${summary}
	Description: ${description}
	Event link: ${url}
```

![Example of events inserted with the default pattern](<docs/imgs/Pasted image 20251125023331.png>)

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
- The insert command never updates a previously inserted block — use the refresh command
  (`Ctrl/Cmd+Shift+E`) to replace it in place.

## Security

- The app password is stored via Obsidian's `app.saveLocalStorage`; the plugin never writes it to a
  file.
- All requests go over HTTPS with Basic auth.
- The plugin only reads user calendars via CalDAV.

## Troubleshooting

**Events are not inserted:**

- Make sure the active file is a daily note (correct folder and date format, per Obsidian's own
  Daily notes settings).
- Check the email and app password in the settings.
- Check the internet connection.

## License

MIT — see `LICENSE`.
