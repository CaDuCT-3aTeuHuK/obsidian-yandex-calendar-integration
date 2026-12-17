# Yandex Calendar Integration

An Obsidian plugin that fetches the current day's events from Yandex Calendar and inserts them at
the cursor in the active daily note, formatted with a configurable template. Runs on desktop and
mobile; there is no background sync — events are inserted only when you run the command.

The plugin trusts Obsidian's own definition of a daily note: the active file counts as a daily note
only if the core **Daily notes** plugin lists it (its configured folder and date format). The plugin
has no folder/format settings of its own.

## Architecture

Source lives in `src/` as CommonJS modules; `main.js` in the repo root is the esbuild bundle that
Obsidian loads. Runtime dependencies: none beyond the `obsidian` module provided by the app.

```
src/
  ├─ main.js                    plugin entry: commands, settings, editor insertion
  ├─ daily-note-service.js      asks the core Daily notes plugin for the active note's date
  ├─ yandex-calendar-client.js  CalDAV REPORT to caldav.yandex.ru, iCalendar parsing
  ├─ calendar-event-dto.js      event model + template formatting
  ├─ settings-tab.js            settings UI
  ├─ secure-settings.js         app password in app.saveLocalStorage
  └─ ui-text.js                 all user-facing strings (labels, notices, command names)
```

- `src/main.js` — `YandexCalendarIntegrationPlugin` and `DEFAULT_SETTINGS`.
- `src/daily-note-service.js` — `DailyNoteService`: calls `getAllDailyNotes()` on the core plugin's
  instance, matches the active file by path, and parses the matched date key with
  `window.moment(key, format, true)` in strict mode.
- `src/yandex-calendar-client.js` — `YandexCalendarClient`: builds a CalDAV `calendar-query` XML
  body, sends a `REPORT` request to `https://caldav.yandex.ru/calendars/<email>/events-default`
  with Basic auth, and parses the returned iCalendar data into `CalendarEventDto`s. Only the
  default calendar is queried.
- `src/calendar-event-dto.js` — `CalendarEventDto`: event fields + template formatting.
- `src/settings-tab.js` — `YandexCalendarIntegrationSettingTab`.
- `src/secure-settings.js` — `SecureSettings`: app password in `app.saveLocalStorage`.
- `src/ui-text.js` — `UI_TEXT`: all user-facing strings (labels, notices, command names).
- `main.js` — generated esbuild bundle (do not edit; rebuild with `npm run build`).
- `manifest.json` — plugin metadata (`minAppVersion: 1.8.0`); no `main` field, so Obsidian defaults
  to `main.js`.
- `package.json` — `build`/`dev`/`test` scripts, esbuild as the only dev dependency.
- `tests/main.test.js` — the `node:test` suite, run against `src/` directly (no build needed); stubs
  the `obsidian` module and browser globals (see Testing).
- `docs/imgs/` — screenshots.

## Prerequisites

- Obsidian `1.8.0` or newer with the core **Daily notes** plugin enabled and configured (folder +
  date format).
- A Yandex account with calendar access and an
  [app password](https://id.yandex.ru/security/app-passwords) (account passwords are not accepted).
- Internet access for the CalDAV requests.
- Node.js `>= 22` — for building and running the test suite.
- [`just`](https://github.com/casey/just) (command runner) — only needed for the `just` recipes
  below; the npm scripts work without it.

## Build

```sh
npm install
npm run build
```

Bundles `src/` into the root `main.js` (CommonJS, `obsidian` external). `npm run dev` rebuilds on
change during development.

All common tasks are also available as `just` recipes:

| Command | What it does |
|---|---|
| `just install` | Install dependencies, including devDependencies even with `NODE_ENV=production` |
| `just build` | Bundle `src/` into the root `main.js` |
| `just dev` | Rebuild `main.js` on change during development |
| `just test` | Run the `node:test` suite against `src/`, no build needed |
| `just check` | Syntax-check all `src/` modules |

## Installation

From the Community plugins catalog (Settings → Community plugins → Browse → "Yandex Calendar
Integration"), or manually: download the release archive, unzip it into
`<vault>/.obsidian/plugins/obsidian-yandex-calendar-integration/`, restart Obsidian and enable the
plugin.

## Usage

1. Open the plugin settings: set the **Email** used for the calendar, paste the app password and
   press **Save Password** (stored via Obsidian's `app.saveLocalStorage`), adjust the **Event task
   pattern** if needed.
2. Open a daily note and put the cursor where the events should go.
3. Run the command **"Yandex Calendar Integration: Insert event from Yandex Calendar at cursor
   position"** from the command palette (`Ctrl/Cmd+P`), or bind it to a hotkey.

To update the block later, run **"Yandex Calendar Integration: Refresh events from Yandex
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

- Only the default calendar (`events-default`) is queried.
- The insert command never updates a previously inserted block — use the refresh command
  (`Ctrl/Cmd+Shift+E`) to replace it in place.

## Security

- The app password is stored via Obsidian's `app.saveLocalStorage`; the plugin never writes it to a
  file.
- All requests go over HTTPS with Basic auth.
- The plugin only reads the single Yandex calendar.

## Troubleshooting

**Events are not inserted:**

- Make sure the active file is a daily note (correct folder and date format, per Obsidian's own
  Daily notes settings).
- Check the email and app password in the settings.
- Check the internet connection.

## License

MIT — see `LICENSE`.
