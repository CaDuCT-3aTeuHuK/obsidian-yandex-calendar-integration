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
  └─ secure-settings.js         app password in app.saveLocalStorage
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

## Build

```sh
npm install
npm run build
```

Bundles `src/` into the root `main.js` (CommonJS, `obsidian` external). `npm run dev` rebuilds on
change during development.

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
3. Run the command **"Yandex Calendar Integration: Вставить событие из Яндекс Календаря в позицию
   курсора"** from the command palette (`Ctrl/Cmd+P`), or bind it to a hotkey.

The day's events are fetched, sorted by start time, formatted with the pattern and inserted at the
cursor. Running the command again appends again — previously inserted events are never updated or
removed.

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
	Описание: ${description}
	Ссылка на событие: ${url}
```

![Example of events inserted with the default pattern](<docs/imgs/Pasted image 20251125023331.png>)

## Testing

```sh
npm test
```

Runs the `node:test` suite in `tests/` — 18 tests, zero dependencies. The `obsidian` module and
browser globals are stubbed in the test file, so nothing outside Node is needed. The suite
deliberately pins the date-range UTC quirk below. The npm script runs the suite in the
`Europe/Moscow` timezone; the `TZ=` prefix is POSIX-only, so on Windows run it in WSL or set the
timezone first.

## Known limitations

- **Date-range UTC quirk:** `buildDateRange` builds the query window from local midnight but formats
  it with UTC getters, so outside UTC the CalDAV window shifts by the timezone offset. Pinned by the
  `buildDateRange keeps the UTC-component quirk` test; fixing it is a deliberate behavior change.
- Only the default calendar (`events-default`) is queried.
- The command inserts events but never replaces or updates previously inserted ones.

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
