const assert = require('node:assert');
const { test, beforeEach } = require('node:test');
const Module = require('module');

const notices = [];

global.Notice = class Notice {
    constructor(message) {
        notices.push(message);
    }
};

global.window = {
    moment: fakeMoment
};

function fakeMoment(value, format) {
    const tokens = [
        { key: 'YYYY', regex: '(\\d{4})', kind: 'year' },
        { key: 'YY', regex: '(\\d{2})', kind: 'yearShort' },
        { key: 'MM', regex: '(\\d{2})', kind: 'month' },
        { key: 'M', regex: '(\\d{1,2})', kind: 'month' },
        { key: 'DD', regex: '(\\d{2})', kind: 'day' },
        { key: 'D', regex: '(\\d{1,2})', kind: 'day' }
    ];

    const order = [];
    let pattern = '';
    let rest = format;

    while (rest.length > 0) {
        const token = tokens.find(candidate => rest.startsWith(candidate.key));

        if (token) {
            order.push(token);
            pattern += token.regex;
            rest = rest.substring(token.key.length);
        } else {
            pattern += rest[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            rest = rest.substring(1);
        }
    }

    const invalid = () => ({ isValid: () => false, toDate: () => { throw new Error('Invalid date'); } });
    const match = new RegExp(`^${pattern}$`).exec(value);

    if (!match) {
        return invalid();
    }

    const parts = { year: 0, month: 0, day: 1 };

    for (let i = 0; i < order.length; i++) {
        const token = order[i];
        const part = parseInt(match[i + 1], 10);

        if (token.kind === 'year') {
            parts.year = part;
        } else if (token.kind === 'yearShort') {
            parts.year = 2000 + part;
        } else if (token.kind === 'month') {
            parts.month = part - 1;
        } else if (token.kind === 'day') {
            parts.day = part;
        }
    }

    const date = new Date(parts.year, parts.month, parts.day);

    if (date.getFullYear() !== parts.year || date.getMonth() !== parts.month || date.getDate() !== parts.day) {
        return invalid();
    }

    return {
        isValid: () => true,
        toDate: () => date
    };
}

const obsidianStub = {
    Plugin: class Plugin {
        constructor(app, manifest) {
            this.app = app;
            this.manifest = manifest;
        }
        addCommand() {}
        addSettingTab() {}
        registerEvent() {}
        async loadData() {
            return null;
        }
        async saveData() {}
    },
    PluginSettingTab: class PluginSettingTab {
        constructor(app, plugin) {
            this.app = app;
            this.plugin = plugin;
        }
    },
    Setting: class Setting {
        constructor(containerEl) {
            this.containerEl = containerEl;
        }
        setName() { return this; }
        setDesc() { return this; }
        addText() { return this; }
        addButton() { return this; }
    }
};

if (typeof global.btoa === 'undefined') {
    global.btoa = (value) => Buffer.from(String(value)).toString('base64');
}

const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
    if (request === 'obsidian') {
        return obsidianStub;
    }
    return originalLoad.call(this, request, parent, isMain);
};

const YandexCalendarIntegrationPlugin = require('../src/main.js');

function createPlugin({ activeFile = null, dailyNotes = null, vault = null } = {}) {
    const storage = new Map();

    const app = {
        workspace: {
            getActiveFile: () => activeFile,
            on: () => null
        },
        vault: vault || { cachedRead: async () => '', process: async () => {} },
        internalPlugins: {
            getPluginById: (id) => (id === 'daily-notes' && dailyNotes) ? { instance: dailyNotes } : null
        },
        saveLocalStorage: async (key, value) => {
            storage.set(key, value);
        },
        loadLocalStorage: async (key) => storage.has(key) ? storage.get(key) : null
    };

    return new YandexCalendarIntegrationPlugin(app, { id: 'yandex-calendar-integration-remastered' });
}

function dailyNotesWith(format, notes) {
    return {
        getFormat: () => format,
        getAllDailyNotes: () => notes
    };
}

function buildSampleEvent(plugin) {
    const ical = [
        'BEGIN:VEVENT',
        'SUMMARY:Созвон по проекту',
        'DTSTART;TZID=Europe/Moscow:20250115T100000',
        'DTEND;TZID=Europe/Moscow:20250115T110000',
        'DESCRIPTION:Обсудить план',
        'URL:https://calendar.yandex.ru/event/123',
        'END:VEVENT'
    ].join('\n');

    return plugin.calendarClient.parseEvent(ical.match(/BEGIN:VEVENT([\s\S]*?)END:VEVENT/)[1]);
}

function createEditor(initialContent, cursor = { line: 0, ch: 0 }) {
    let content = initialContent;

    const posToOffset = (pos) => {
        const lines = content.split('\n');
        let offset = 0;
        for (let i = 0; i < pos.line; i++) {
            offset += lines[i].length + 1;
        }
        return offset + pos.ch;
    };

    return {
        getValue: () => content,
        getCursor: () => cursor,
        offsetToPos: (offset) => {
            const lines = content.split('\n');
            let line = 0;
            let remaining = offset;
            while (line < lines.length - 1 && remaining > lines[line].length) {
                remaining -= lines[line].length + 1;
                line++;
            }
            return { line, ch: remaining };
        },
        replaceRange: (text, from, to = from) => {
            content = content.slice(0, posToOffset(from)) + text + content.slice(posToOffset(to));
        }
    };
}

beforeEach(() => {
    notices.length = 0;
    delete global.requestUrl;
});

function stubRequestUrl(handler) {
    const calls = [];
    global.requestUrl = async (options) => {
        calls.push(options);
        return handler(options, calls);
    };
    return calls;
}

test('buildCalendarQuery injects start and end', async () => {
    const plugin = createPlugin();
    await plugin.initializePlugin();

    const query = plugin.calendarClient.buildCalendarQuery('20250101T000000Z', '20250102T000000Z');

    assert.ok(query.includes('<C:calendar-query'));
    assert.ok(query.includes('start="20250101T000000Z"'));
    assert.ok(query.includes('end="20250102T000000Z"'));
});

test('buildDateRange covers the local day expressed in UTC', { skip: process.env.TZ !== 'Europe/Moscow' }, async () => {
    const plugin = createPlugin();
    await plugin.initializePlugin();

    const range = plugin.calendarClient.buildDateRange(new Date(2025, 0, 1, 12, 0, 0));

    assert.deepEqual(range, { start: '20241231T210000Z', end: '20250101T210000Z' });
});

test('parseCalendarDate parses full timestamp', async () => {
    const plugin = createPlugin();
    await plugin.initializePlugin();

    const date = plugin.calendarClient.parseCalendarDate('20250115T103000');

    assert.equal(date.getFullYear(), 2025);
    assert.equal(date.getMonth(), 0);
    assert.equal(date.getDate(), 15);
    assert.equal(date.getHours(), 10);
    assert.equal(date.getMinutes(), 30);
    assert.equal(date.getSeconds(), 0);
});

test('parseCalendarDate defaults missing time to midnight', async () => {
    const plugin = createPlugin();
    await plugin.initializePlugin();

    const date = plugin.calendarClient.parseCalendarDate('20250115');

    assert.equal(date.getHours(), 0);
    assert.equal(date.getMinutes(), 0);
    assert.equal(date.getSeconds(), 0);
});

test('parseEvent maps VEVENT fields into DTO', async () => {
    const plugin = createPlugin();
    await plugin.initializePlugin();

    const dto = buildSampleEvent(plugin);

    assert.equal(dto.summary, 'Созвон по проекту');
    assert.equal(dto.dateStart.getTime(), new Date(2025, 0, 15, 10, 0, 0).getTime());
    assert.equal(dto.dateEnd.getTime(), new Date(2025, 0, 15, 11, 0, 0).getTime());
    assert.equal(dto.timeStart, '10:00');
    assert.equal(dto.timeEnd, '11:00');
    assert.equal(dto.description, 'Обсудить план');
    assert.equal(dto.url, 'https://calendar.yandex.ru/event/123');
});

test('formatByPatternEvent substitutes known fields and drops unknown', async () => {
    const plugin = createPlugin();
    await plugin.initializePlugin();

    const dto = buildSampleEvent(plugin);

    assert.equal(
        dto.formatByPatternEvent('- [ ] ${timeStart} - ${timeEnd}: ${summary} (${notAField})'),
        '- [ ] 10:00 - 11:00: Созвон по проекту ()'
    );
});

test('formatEventsByPattern joins events with newlines', async () => {
    const plugin = createPlugin();
    await plugin.initializePlugin();

    const events = [buildSampleEvent(plugin), buildSampleEvent(plugin)];

    const formatted = await plugin.formatEventsByPattern(events, '- ${summary}');

    assert.equal(formatted, '- Созвон по проекту\n- Созвон по проекту\n');
});

test('renderCalendarBlock places template lines above the formatted events', async () => {
    const plugin = createPlugin();
    await plugin.initializePlugin();

    const events = [buildSampleEvent(plugin), buildSampleEvent(plugin)];
    const block = plugin.renderCalendarBlock(['- ${summary}'], events);

    assert.equal(block, '```yandex-calendar\n- ${summary}\n- Созвон по проекту\n- Созвон по проекту\n```\n');
});

test('resolveTemplateLines keeps only placeholder lines from the block', async () => {
    const plugin = createPlugin();
    await plugin.initializePlugin();

    const editor = createEditor('```yandex-calendar\n- ${summary}\n\tDesc: ${description}\n- Старое событие\n```\n');

    assert.deepEqual(plugin.resolveTemplateLines(editor), ['- ${summary}', '\tDesc: ${description}']);
});

test('resolveTemplateLines falls back to the default template when the block has no placeholders', async () => {
    const plugin = createPlugin();
    await plugin.initializePlugin();

    const editor = createEditor('```yandex-calendar\n- Вчерашнее событие\n```\n');
    const lines = plugin.resolveTemplateLines(editor);

    assert.deepEqual(lines, ['- [ ] \\[${calendar}] (${url}) | ${timeStart} – ${timeEnd}: ${summary}']);
    assert.deepEqual(notices, ['No template lines (${...}) found in the yandex-calendar block, using the default pattern']);
});

test('resolveTemplateLines returns the default template silently when the note has no block', async () => {
    const plugin = createPlugin();
    await plugin.initializePlugin();

    const editor = createEditor('Заметка без блока\n');
    const lines = plugin.resolveTemplateLines(editor);

    assert.equal(lines.length, 1);
    assert.ok(lines[0].includes('${summary}'));
    assert.equal(notices.length, 0);
});

test('the default template substitutes every placeholder per event', async () => {
    const plugin = createPlugin();
    await plugin.initializePlugin();

    const [templateLine] = plugin.resolveTemplateLines(createEditor('Заметка\n'));
    const event = plugin.calendarClient.parseEvent(
        'SUMMARY:Созвон\nDTSTART:20250115T100000\nDTEND:20250115T110000\nURL:https://calendar.yandex.ru/event/1',
        'Работа'
    );

    assert.equal(
        event.formatByPatternEvent(templateLine),
        '- [ ] \\[Работа] (https://calendar.yandex.ru/event/1) | 10:00 – 11:00: Созвон'
    );
});

test('replaceCalendarBlock replaces existing fenced block in place', async () => {
    const plugin = createPlugin();
    await plugin.initializePlugin();

    const editor = createEditor('Заметка\n```yandex-calendar\n- старьё\n```\nПосле\n');
    plugin.replaceCalendarBlock(editor, '```yandex-calendar\n- новьё\n```\n');

    assert.equal(editor.getValue(), 'Заметка\n```yandex-calendar\n- новьё\n```\nПосле\n');
});

test('replaceCalendarBlock inserts at cursor when no block exists', async () => {
    const plugin = createPlugin();
    await plugin.initializePlugin();

    const editor = createEditor('Заметка\n', { line: 1, ch: 0 });
    plugin.replaceCalendarBlock(editor, '```yandex-calendar\n- новьё\n```\n');

    assert.equal(editor.getValue(), 'Заметка\n```yandex-calendar\n- новьё\n```\n');
});

test('DailyNoteService returns date when active file is in core daily notes', async () => {
    const plugin = createPlugin({
        activeFile: { basename: '2025-01-01', path: 'Daily/2025-01-01.md' },
        dailyNotes: dailyNotesWith('YYYY-MM-DD', { '2025-01-01': { path: 'Daily/2025-01-01.md' } })
    });
    await plugin.initializePlugin();

    const date = plugin.dailyNotes.getDateFromActiveFile();

    assert.equal(date.getFullYear(), 2025);
    assert.equal(date.getMonth(), 0);
    assert.equal(date.getDate(), 1);
    assert.deepEqual(notices, []);
});

test('DailyNoteService rejects file outside the daily notes folder', async () => {
    const plugin = createPlugin({
        activeFile: { basename: '2025-01-01', path: 'Other/2025-01-01.md' },
        dailyNotes: dailyNotesWith('YYYY-MM-DD', { '2025-01-01': { path: 'Daily/2025-01-01.md' } })
    });
    await plugin.initializePlugin();

    assert.equal(plugin.dailyNotes.getDateFromActiveFile(), null);
    assert.deepEqual(notices, []);
});

test('DailyNoteService rejects file unknown to the core plugin', async () => {
    const plugin = createPlugin({
        activeFile: { basename: 'Заметки', path: 'Daily/Заметки.md' },
        dailyNotes: dailyNotesWith('YYYY-MM-DD', { '2025-01-01': { path: 'Daily/2025-01-01.md' } })
    });
    await plugin.initializePlugin();

    assert.equal(plugin.dailyNotes.getDateFromActiveFile(), null);
    assert.deepEqual(notices, []);
});

test('DailyNoteService accepts single-digit M/D core format', async () => {
    const plugin = createPlugin({
        activeFile: { basename: '2025-1-1', path: 'Daily/2025-1-1.md' },
        dailyNotes: dailyNotesWith('YYYY-M-D', { '2025-1-1': { path: 'Daily/2025-1-1.md' } })
    });
    await plugin.initializePlugin();

    const date = plugin.dailyNotes.getDateFromActiveFile();

    assert.equal(date.getFullYear(), 2025);
    assert.equal(date.getMonth(), 0);
    assert.equal(date.getDate(), 1);
});

test('DailyNoteService supports YY core format', async () => {
    const plugin = createPlugin({
        activeFile: { basename: '25-01-02', path: 'Daily/25-01-02.md' },
        dailyNotes: dailyNotesWith('YY-MM-DD', { '25-01-02': { path: 'Daily/25-01-02.md' } })
    });
    await plugin.initializePlugin();

    const date = plugin.dailyNotes.getDateFromActiveFile();

    assert.equal(date.getFullYear(), 2025);
    assert.equal(date.getMonth(), 0);
    assert.equal(date.getDate(), 2);
});

test('DailyNoteService notifies when core date string fails to parse', async () => {
    const plugin = createPlugin({
        activeFile: { basename: '2025-02-31', path: 'Daily/2025-02-31.md' },
        dailyNotes: dailyNotesWith('YYYY-MM-DD', { '2025-02-31': { path: 'Daily/2025-02-31.md' } })
    });
    await plugin.initializePlugin();

    assert.equal(plugin.dailyNotes.getDateFromActiveFile(), null);
    assert.deepEqual(notices, ['Could not determine the note date']);
});

test('DailyNoteService notifies when Daily Notes plugin is missing', async () => {
    const plugin = createPlugin({
        activeFile: { basename: '2025-01-01', path: 'Daily/2025-01-01.md' }
    });
    await plugin.initializePlugin();

    assert.equal(plugin.dailyNotes.getDateFromActiveFile(), null);
    assert.deepEqual(notices, ['Daily Notes plugin not found']);
});

test('DailyNoteService uses the timestamp API of newer Daily Notes versions', async () => {
    const timestamp = new Date(2025, 0, 15, 0, 0, 0).getTime();
    const plugin = createPlugin({
        activeFile: { basename: '2025-01-15', path: 'Daily/2025-01-15.md' },
        dailyNotes: {
            getCurrentFileDateTimestamp: () => timestamp,
            iterateDailyNotes: () => {}
        }
    });
    await plugin.initializePlugin();

    const date = plugin.dailyNotes.getDateFromActiveFile();

    assert.equal(date.getFullYear(), 2025);
    assert.equal(date.getMonth(), 0);
    assert.equal(date.getDate(), 15);
    assert.deepEqual(notices, []);
});

test('DailyNoteService rejects a non-daily-note file via the timestamp API', async () => {
    const plugin = createPlugin({
        activeFile: { basename: 'Прочее', path: 'Other/Прочее.md' },
        dailyNotes: {
            getCurrentFileDateTimestamp: () => null,
            iterateDailyNotes: () => {}
        }
    });
    await plugin.initializePlugin();

    assert.equal(plugin.dailyNotes.getDateFromActiveFile(), null);
    assert.deepEqual(notices, []);
});

test('DailyNoteService ignores the configured daily-notes template file', async () => {
    const plugin = createPlugin({
        activeFile: { basename: 'Daily', path: 'Templates/Daily.md' },
        dailyNotes: {
            getCurrentFileDateTimestamp: () => new Date(2025, 0, 15).getTime(),
            options: { template: 'Templates/Daily.md', folder: 'Daily', format: 'YYYY-MM-DD' }
        }
    });
    await plugin.initializePlugin();

    assert.equal(plugin.dailyNotes.getDateFromActiveFile(), null);
    assert.deepEqual(notices, []);
});

test('autoFillOnOpen skips the daily-notes template file', async () => {
    let processCalls = 0;
    const plugin = createPlugin({
        activeFile: { basename: 'Daily', path: 'Templates/Daily.md' },
        dailyNotes: {
            getCurrentFileDateTimestamp: () => new Date(2025, 0, 15).getTime(),
            options: { template: 'Templates/Daily.md', folder: 'Daily', format: 'YYYY-MM-DD' }
        },
        vault: {
            cachedRead: async () => '```yandex-calendar\n- ${summary}\n```\n',
            process: async () => { processCalls++; }
        }
    });
    await plugin.initializePlugin();
    await plugin.secureSettings.savePassword('secret');
    plugin.settings.email = 'user@ya.ru';
    plugin.calendarClient.fetchEvents = async () => { throw new Error('must not be called'); };

    await plugin.autoFillOnOpen({ extension: 'md', path: 'Templates/Daily.md' });

    assert.equal(processCalls, 0);
    assert.deepEqual(notices, []);
});

test('DailyNoteService notifies when the Daily Notes API is unknown', async () => {
    const plugin = createPlugin({
        activeFile: { basename: '2025-01-15', path: 'Daily/2025-01-15.md' },
        dailyNotes: {}
    });
    await plugin.initializePlugin();

    assert.equal(plugin.dailyNotes.getDateFromActiveFile(), null);
    assert.deepEqual(notices, ['Daily Notes plugin version is not supported']);
});

test('DailyNoteService notifies when no file is active', async () => {
    const plugin = createPlugin({
        dailyNotes: dailyNotesWith('YYYY-MM-DD', { '2025-01-01': { path: 'Daily/2025-01-01.md' } })
    });
    await plugin.initializePlugin();

    assert.equal(plugin.dailyNotes.getDateFromActiveFile(), null);
    assert.deepEqual(notices, ['No active note']);
});

test('initializePlugin wires services and loads default settings', async () => {
    const plugin = createPlugin();

    await plugin.initializePlugin();

    assert.equal(plugin.settings.email, '');
    assert.deepEqual(plugin.settings, { email: '' });
    assert.ok(plugin.secureSettings instanceof Object);
    assert.ok(plugin.dailyNotes instanceof Object);
    assert.ok(plugin.calendarClient instanceof Object);
});

test('parseCalendarList keeps calendars and skips non-calendar collections', async () => {
    const plugin = createPlugin();
    await plugin.initializePlugin();

    const xml = [
        '<D:multistatus xmlns:D="DAV:" xmlns:C="urn:ietf:params:xml:ns:caldav">',
        '<D:response>',
        '<D:href>/calendars/user@ya.ru/</D:href>',
        '<D:propstat><D:prop><D:resourcetype><D:collection/></D:resourcetype></D:prop></D:propstat>',
        '</D:response>',
        '<D:response>',
        '<D:href>/calendars/user@ya.ru/events-default/</D:href>',
        '<D:propstat><D:prop>',
        '<D:resourcetype><D:collection/><C:calendar/></D:resourcetype>',
        '<D:displayname>Мой календарь</D:displayname>',
        '</D:prop></D:propstat>',
        '</D:response>',
        '</D:multistatus>'
    ].join('\n');

    const calendars = plugin.calendarClient.parseCalendarList(xml);

    assert.equal(calendars.length, 1);
    assert.equal(calendars[0].name, 'Мой календарь');
    assert.equal(calendars[0].href, 'https://caldav.yandex.ru/calendars/user@ya.ru/events-default/');
});

test('parseCalendarList skips calendars without write privileges', async () => {
    const plugin = createPlugin();
    await plugin.initializePlugin();

    const xml = [
        '<D:multistatus xmlns:D="DAV:" xmlns:C="urn:ietf:params:xml:ns:caldav">',
        '<D:response>',
        '<D:href>/calendars/user@ya.ru/holidays/</D:href>',
        '<D:propstat><D:prop>',
        '<D:resourcetype><D:collection/><C:calendar/></D:resourcetype>',
        '<D:displayname>Праздники</D:displayname>',
        '<D:current-user-privilege-set>',
        '<D:privilege><D:read/></D:privilege>',
        '<D:privilege><D:read-acl/></D:privilege>',
        '</D:current-user-privilege-set>',
        '</D:prop></D:propstat>',
        '</D:response>',
        '<D:response>',
        '<D:href>/calendars/user@ya.ru/work/</D:href>',
        '<D:propstat><D:prop>',
        '<D:resourcetype><D:collection/><C:calendar/></D:resourcetype>',
        '<D:displayname>Работа</D:displayname>',
        '<D:current-user-privilege-set>',
        '<D:privilege><D:read/></D:privilege>',
        '<D:privilege><D:write-content/></D:privilege>',
        '</D:current-user-privilege-set>',
        '</D:prop></D:propstat>',
        '</D:response>',
        '</D:multistatus>'
    ].join('\n');

    const calendars = plugin.calendarClient.parseCalendarList(xml);

    assert.equal(calendars.length, 1);
    assert.equal(calendars[0].name, 'Работа');
});

test('parseCalendarList keeps calendar when privileges are not reported', async () => {
    const plugin = createPlugin();
    await plugin.initializePlugin();

    const xml = [
        '<D:multistatus xmlns:D="DAV:" xmlns:C="urn:ietf:params:xml:ns:caldav">',
        '<D:response>',
        '<D:href>/calendars/user@ya.ru/events-default/</D:href>',
        '<D:propstat><D:prop>',
        '<D:resourcetype><D:collection/><C:calendar/></D:resourcetype>',
        '<D:displayname>Мой календарь</D:displayname>',
        '</D:prop></D:propstat>',
        '</D:response>',
        '</D:multistatus>'
    ].join('\n');

    const calendars = plugin.calendarClient.parseCalendarList(xml);

    assert.equal(calendars.length, 1);
});

test('parseCalendarList falls back to href segment as calendar name', async () => {
    const plugin = createPlugin();
    await plugin.initializePlugin();

    const xml = [
        '<D:multistatus xmlns:D="DAV:" xmlns:C="urn:ietf:params:xml:ns:caldav">',
        '<D:response>',
        '<D:href>/calendars/user@ya.ru/events-default/</D:href>',
        '<D:propstat><D:prop>',
        '<D:resourcetype><D:collection/><C:calendar/></D:resourcetype>',
        '</D:prop></D:propstat>',
        '</D:response>',
        '</D:multistatus>'
    ].join('\n');

    const calendars = plugin.calendarClient.parseCalendarList(xml);

    assert.equal(calendars.length, 1);
    assert.equal(calendars[0].name, 'events-default');
});

test('resolveHref keeps absolute URLs and resolves relative hrefs against the CalDAV origin', async () => {
    const plugin = createPlugin();
    await plugin.initializePlugin();

    assert.equal(plugin.calendarClient.resolveHref('https://example.com/x/'), 'https://example.com/x/');
    assert.equal(plugin.calendarClient.resolveHref('/calendars/user@ya.ru/'), 'https://caldav.yandex.ru/calendars/user@ya.ru/');
    assert.equal(plugin.calendarClient.resolveHref('calendars/user@ya.ru/'), 'https://caldav.yandex.ru/calendars/user@ya.ru/');
});

test('parseEvent parses all-day DATE values and carries calendar name', async () => {
    const plugin = createPlugin();
    await plugin.initializePlugin();

    const dto = plugin.calendarClient.parseEvent(
        ['SUMMARY:Праздник', 'DTSTART;VALUE=DATE:20250115', 'DTEND;VALUE=DATE:20250116'].join('\n'),
        'Праздники'
    );

    assert.equal(dto.summary, 'Праздник');
    assert.equal(dto.dateStart.getTime(), new Date(2025, 0, 15, 0, 0, 0).getTime());
    assert.equal(dto.dateEnd.getTime(), new Date(2025, 0, 16, 0, 0, 0).getTime());
    assert.equal(dto.timeStart, '00:00');
    assert.equal(dto.calendar, 'Праздники');
});

test('parseEvent parses DTSTART without TZID', async () => {
    const plugin = createPlugin();
    await plugin.initializePlugin();

    const dto = plugin.calendarClient.parseEvent(['SUMMARY:X', 'DTSTART:20250115T103000', 'DTEND:20250115T110000'].join('\n'));

    assert.equal(dto.dateStart.getHours(), 10);
    assert.equal(dto.dateStart.getMinutes(), 30);
});

test('formatByPatternEvent substitutes calendar', async () => {
    const plugin = createPlugin();
    await plugin.initializePlugin();

    const dto = plugin.calendarClient.parseEvent('SUMMARY:X', 'Работа');

    assert.equal(dto.formatByPatternEvent('${summary} @ ${calendar}'), 'X @ Работа');
});

test('fetchEvents lists calendars from the home collection and merges events from all of them', async () => {
    const plugin = createPlugin();
    await plugin.initializePlugin();

    const reportXml = (summary, hour) => [
        '<D:multistatus xmlns:D="DAV:" xmlns:C="urn:ietf:params:xml:ns:caldav">',
        '<D:response>',
        '<D:href>/calendars/user@ya.ru/event.ics</D:href>',
        '<D:propstat><D:prop>',
        '<C:calendar-data>BEGIN:VCALENDAR',
        'BEGIN:VEVENT',
        `SUMMARY:${summary}`,
        `DTSTART;TZID=Europe/Moscow:20250115T${hour}0000`,
        'END:VEVENT',
        'END:VCALENDAR</C:calendar-data>',
        '</D:prop></D:propstat>',
        '</D:response>',
        '</D:multistatus>'
    ].join('\n');

    const calls = stubRequestUrl((options) => {
        if (options.url === 'https://caldav.yandex.ru/calendars/user@ya.ru/' && options.method === 'PROPFIND') {
            return {
                status: 207,
                text: [
                    '<D:multistatus xmlns:D="DAV:" xmlns:C="urn:ietf:params:xml:ns:caldav">',
                    '<D:response>',
                    '<D:href>/calendars/user@ya.ru/work/</D:href>',
                    '<D:propstat><D:prop>',
                    '<D:resourcetype><D:collection/><C:calendar/></D:resourcetype>',
                    '<D:displayname>Работа</D:displayname>',
                    '<D:current-user-privilege-set><D:privilege><D:write-content/></D:privilege></D:current-user-privilege-set>',
                    '</D:prop></D:propstat>',
                    '</D:response>',
                    '<D:response>',
                    '<D:href>/calendars/user@ya.ru/private/</D:href>',
                    '<D:propstat><D:prop>',
                    '<D:resourcetype><D:collection/><C:calendar/></D:resourcetype>',
                    '<D:displayname>Личное</D:displayname>',
                    '<D:current-user-privilege-set><D:privilege><D:write-content/></D:privilege></D:current-user-privilege-set>',
                    '</D:prop></D:propstat>',
                    '</D:response>',
                    '<D:response>',
                    '<D:href>/calendars/user@ya.ru/holidays/</D:href>',
                    '<D:propstat><D:prop>',
                    '<D:resourcetype><D:collection/><C:calendar/></D:resourcetype>',
                    '<D:displayname>Праздники</D:displayname>',
                    '<D:current-user-privilege-set><D:privilege><D:read/></D:privilege></D:current-user-privilege-set>',
                    '</D:prop></D:propstat>',
                    '</D:response>',
                    '</D:multistatus>'
                ].join('\n')
            };
        }

        if (options.method === 'REPORT') {
            if (options.url.includes('/work/')) {
                return { status: 207, text: reportXml('Созвон', '10') };
            }
            return { status: 207, text: reportXml('Спортзал', '18') };
        }

        throw new Error(`Unexpected request: ${options.method} ${options.url}`);
    });

    const { events, failures } = await plugin.calendarClient.fetchEvents('user@ya.ru', 'secret', new Date(2025, 0, 15));

    assert.equal(calls.length, 3);
    assert.equal(calls.filter(call => call.method === 'PROPFIND').length, 1);
    assert.equal(calls.filter(call => call.method === 'REPORT').length, 2);
    assert.equal(events.length, 2);
    assert.deepEqual(events.map(event => event.calendar), ['Работа', 'Личное']);
    assert.deepEqual(failures, []);
    assert.ok(notices.includes('Yandex Calendar Remastered returned events successfully'));

    const reportCall = calls.find(call => call.method === 'REPORT');
    assert.equal(reportCall.headers.Depth, '1');
    assert.ok(reportCall.headers.Authorization.startsWith('Basic '));
    assert.ok(reportCall.body.includes('C:calendar-query'));
});

test('fetchEvents skips a failing calendar and returns the rest', async () => {
    const plugin = createPlugin();
    await plugin.initializePlugin();

    const calendarsXml = [
        '<D:multistatus xmlns:D="DAV:" xmlns:C="urn:ietf:params:xml:ns:caldav">',
        '<D:response>',
        '<D:href>/calendars/user@ya.ru/work/</D:href>',
        '<D:propstat><D:prop>',
        '<D:resourcetype><D:collection/><C:calendar/></D:resourcetype>',
        '<D:displayname>Работа</D:displayname>',
        '</D:prop></D:propstat>',
        '</D:response>',
        '<D:response>',
        '<D:href>/calendars/user@ya.ru/private/</D:href>',
        '<D:propstat><D:prop>',
        '<D:resourcetype><D:collection/><C:calendar/></D:resourcetype>',
        '<D:displayname>Личное</D:displayname>',
        '</D:prop></D:propstat>',
        '</D:response>',
        '</D:multistatus>'
    ].join('\n');

    stubRequestUrl((options) => {
        if (options.method === 'PROPFIND' && options.url === 'https://caldav.yandex.ru/calendars/user@ya.ru/') {
            return { status: 207, text: calendarsXml };
        }

        if (options.method === 'REPORT' && options.url.includes('/work/')) {
            throw new Error('network down');
        }

        if (options.method === 'REPORT') {
            return {
                status: 207,
                text: [
                    '<D:multistatus xmlns:D="DAV:" xmlns:C="urn:ietf:params:xml:ns:caldav">',
                    '<D:response>',
                    '<D:propstat><D:prop>',
                    '<C:calendar-data>BEGIN:VCALENDAR',
                    'BEGIN:VEVENT',
                    'SUMMARY:Спортзал',
                    'DTSTART:20250115T180000',
                    'END:VEVENT',
                    'END:VCALENDAR</C:calendar-data>',
                    '</D:prop></D:propstat>',
                    '</D:response>',
                    '</D:multistatus>'
                ].join('\n')
            };
        }

        throw new Error(`Unexpected request: ${options.method} ${options.url}`);
    });

    const { events, failures } = await plugin.calendarClient.fetchEvents('user@ya.ru', 'secret', new Date(2025, 0, 15));

    assert.equal(events.length, 1);
    assert.equal(events[0].calendar, 'Личное');
    assert.deepEqual(failures, ['Работа']);
    assert.ok(notices.includes('Yandex Calendar Remastered request failed: network down'));
    assert.ok(notices.includes('Yandex Calendar Remastered returned events successfully'));
});

test('fetchEvents throws when every calendar fails', async () => {
    const plugin = createPlugin();
    await plugin.initializePlugin();

    const calendarsXml = [
        '<D:multistatus xmlns:D="DAV:" xmlns:C="urn:ietf:params:xml:ns:caldav">',
        '<D:response>',
        '<D:href>/calendars/user@ya.ru/work/</D:href>',
        '<D:propstat><D:prop>',
        '<D:resourcetype><D:collection/><C:calendar/></D:resourcetype>',
        '<D:displayname>Работа</D:displayname>',
        '</D:prop></D:propstat>',
        '</D:response>',
        '<D:response>',
        '<D:href>/calendars/user@ya.ru/private/</D:href>',
        '<D:propstat><D:prop>',
        '<D:resourcetype><D:collection/><C:calendar/></D:resourcetype>',
        '<D:displayname>Личное</D:displayname>',
        '</D:prop></D:propstat>',
        '</D:response>',
        '</D:multistatus>'
    ].join('\n');

    stubRequestUrl((options) => {
        if (options.method === 'PROPFIND' && options.url === 'https://caldav.yandex.ru/calendars/user@ya.ru/') {
            return { status: 207, text: calendarsXml };
        }

        if (options.method === 'REPORT') {
            throw new Error('network down');
        }

        throw new Error(`Unexpected request: ${options.method} ${options.url}`);
    });

    await assert.rejects(
        () => plugin.calendarClient.fetchEvents('user@ya.ru', 'secret', new Date(2025, 0, 15)),
        /All calendars failed to respond/
    );
});

test('fetchEvents throws when no user calendars are listed', async () => {
    const plugin = createPlugin();
    await plugin.initializePlugin();

    stubRequestUrl((options) => {
        if (options.method === 'PROPFIND' && options.url === 'https://caldav.yandex.ru/calendars/user@ya.ru/') {
            return {
                status: 207,
                text: [
                    '<D:multistatus xmlns:D="DAV:" xmlns:C="urn:ietf:params:xml:ns:caldav">',
                    '<D:response>',
                    '<D:href>/calendars/user@ya.ru/</D:href>',
                    '<D:propstat><D:prop>',
                    '<D:resourcetype><D:collection/></D:resourcetype>',
                    '</D:prop></D:propstat>',
                    '</D:response>',
                    '</D:multistatus>'
                ].join('\n')
            };
        }

        throw new Error(`Unexpected request: ${options.method} ${options.url}`);
    });

    await assert.rejects(
        () => plugin.calendarClient.fetchEvents('user@ya.ru', 'secret', new Date(2025, 0, 15)),
        /No user calendars found/
    );
});

test('updateCalendarBlock replaces the block, keeping template lines and sorting events', async () => {
    const plugin = createPlugin({
        activeFile: { basename: '2025-01-15', path: 'Daily/2025-01-15.md' },
        dailyNotes: dailyNotesWith('YYYY-MM-DD', { '2025-01-15': { path: 'Daily/2025-01-15.md' } })
    });
    await plugin.initializePlugin();
    await plugin.secureSettings.savePassword('secret');
    plugin.settings.email = 'user@ya.ru';

    plugin.calendarClient.fetchEvents = async () => ({
        events: [
            plugin.calendarClient.parseEvent('SUMMARY:Позже\nDTSTART:20250115T120000', 'A'),
            plugin.calendarClient.parseEvent('SUMMARY:Раньше\nDTSTART:20250115T090000', 'B')
        ],
        failures: []
    });

    const editor = createEditor('```yandex-calendar\n- ${summary}\n- Вчерашнее\n```\n');
    await plugin.updateCalendarBlock(editor);

    const value = editor.getValue();
    assert.ok(value.startsWith('```yandex-calendar\n- ${summary}\n'));
    assert.ok(value.indexOf('Раньше') < value.indexOf('Позже'));
    assert.ok(!value.includes('Вчерашнее'));
});

test('updateCalendarBlock inserts a default template block at the cursor when the note has no block', async () => {
    const plugin = createPlugin({
        activeFile: { basename: '2025-01-15', path: 'Daily/2025-01-15.md' },
        dailyNotes: dailyNotesWith('YYYY-MM-DD', { '2025-01-15': { path: 'Daily/2025-01-15.md' } })
    });
    await plugin.initializePlugin();
    await plugin.secureSettings.savePassword('secret');
    plugin.settings.email = 'user@ya.ru';

    plugin.calendarClient.fetchEvents = async () => ({
        events: [plugin.calendarClient.parseEvent('SUMMARY:Позже\nDTSTART:20250115T120000', 'A')],
        failures: []
    });

    const editor = createEditor('Заметка\n', { line: 1, ch: 0 });
    await plugin.updateCalendarBlock(editor);

    assert.ok(editor.getValue().startsWith('Заметка\n```yandex-calendar\n- [ ] \\[${calendar}] (${url}) | ${timeStart} – ${timeEnd}: ${summary}\n'));
});

test('updateCalendarBlock writes the no-events line into the block when there are no events', async () => {
    const plugin = createPlugin({
        activeFile: { basename: '2025-01-15', path: 'Daily/2025-01-15.md' },
        dailyNotes: dailyNotesWith('YYYY-MM-DD', { '2025-01-15': { path: 'Daily/2025-01-15.md' } })
    });
    await plugin.initializePlugin();
    await plugin.secureSettings.savePassword('secret');
    plugin.settings.email = 'user@ya.ru';

    plugin.calendarClient.fetchEvents = async () => ({ events: [], failures: [] });

    const editor = createEditor('```yandex-calendar\n- ${summary}\n```\n');
    await plugin.updateCalendarBlock(editor);

    assert.equal(editor.getValue(), '```yandex-calendar\n- ${summary}\nNo events for today\n```\n');
    assert.ok(notices.includes('No events for today'));
});

test('updateCalendarBlock writes the error into the block when fetching throws', async () => {
    const plugin = createPlugin({
        activeFile: { basename: '2025-01-15', path: 'Daily/2025-01-15.md' },
        dailyNotes: dailyNotesWith('YYYY-MM-DD', { '2025-01-15': { path: 'Daily/2025-01-15.md' } })
    });
    await plugin.initializePlugin();
    await plugin.secureSettings.savePassword('secret');
    plugin.settings.email = 'user@ya.ru';

    plugin.calendarClient.fetchEvents = async () => {
        throw new Error('network down');
    };

    const editor = createEditor('```yandex-calendar\n- ${summary}\n```\n');
    await plugin.updateCalendarBlock(editor);

    assert.equal(editor.getValue(), '```yandex-calendar\n- ${summary}\nError: network down\n```\n');
    assert.ok(notices.includes('Failed to update the calendar block'));
    assert.ok(!notices.includes('No events for today'));
});

test('updateCalendarBlock writes the credentials error into the block', async () => {
    const plugin = createPlugin({
        activeFile: { basename: '2025-01-15', path: 'Daily/2025-01-15.md' },
        dailyNotes: dailyNotesWith('YYYY-MM-DD', { '2025-01-15': { path: 'Daily/2025-01-15.md' } })
    });
    await plugin.initializePlugin();

    const editor = createEditor('```yandex-calendar\n- ${summary}\n```\n');
    await plugin.updateCalendarBlock(editor);

    assert.equal(editor.getValue(), '```yandex-calendar\n- ${summary}\nError: Email or password not configured\n```\n');
    assert.ok(notices.includes('Email or password not configured'));
    assert.ok(!notices.includes('No events for today'));
});

test('updateCalendarBlock marks partial calendar failures with a warning line', async () => {
    const plugin = createPlugin({
        activeFile: { basename: '2025-01-15', path: 'Daily/2025-01-15.md' },
        dailyNotes: dailyNotesWith('YYYY-MM-DD', { '2025-01-15': { path: 'Daily/2025-01-15.md' } })
    });
    await plugin.initializePlugin();
    await plugin.secureSettings.savePassword('secret');
    plugin.settings.email = 'user@ya.ru';

    plugin.calendarClient.fetchEvents = async () => ({
        events: [plugin.calendarClient.parseEvent('SUMMARY:Созвон\nDTSTART:20250115T100000', 'Работа')],
        failures: ['Личное']
    });

    const editor = createEditor('```yandex-calendar\n- ${summary}\n```\n');
    await plugin.updateCalendarBlock(editor);

    assert.equal(editor.getValue(), '```yandex-calendar\n- ${summary}\n- Созвон\nWarning: failed to fetch from calendar: Личное\n```\n');
    assert.deepEqual(notices, []);
});

test('Update calendar shows a message and inserts nothing when the note has no block', async () => {
    const plugin = createPlugin({
        activeFile: { basename: '2025-01-15', path: 'Daily/2025-01-15.md' },
        dailyNotes: dailyNotesWith('YYYY-MM-DD', { '2025-01-15': { path: 'Daily/2025-01-15.md' } })
    });
    await plugin.initializePlugin();

    const editor = createEditor('Заметка\n');
    await plugin.updateCalendarBlock(editor, { insertWhenMissing: false });

    assert.equal(editor.getValue(), 'Заметка\n');
    assert.deepEqual(notices, ['No calendar block in this note']);
});

test('updateCalendarBlock inserts the template block into a non-daily note without fetching events', async () => {
    const plugin = createPlugin({
        activeFile: { basename: 'Шаблон', path: 'Templates/Шаблон.md' },
        dailyNotes: dailyNotesWith('YYYY-MM-DD', { '2025-01-15': { path: 'Daily/2025-01-15.md' } })
    });
    await plugin.initializePlugin();

    const editor = createEditor('Заметка\n', { line: 1, ch: 0 });
    await plugin.updateCalendarBlock(editor);

    assert.equal(editor.getValue(), 'Заметка\n```yandex-calendar\n- [ ] \\[${calendar}] (${url}) | ${timeStart} – ${timeEnd}: ${summary}\n\n# ${summary} - event title\n# ${calendar} - calendar name\n# ${timeStart} - start time (HH:mm)\n# ${timeEnd} - end time (HH:mm)\n# ${dateStart} - full start date and time\n# ${dateEnd} - full end date and time\n# ${description} - event description\n# ${url} - link to the event\n```\n');
    assert.deepEqual(notices, []);
});

test('updateCalendarBlock keeps comment lines verbatim and renders them once', async () => {
    const plugin = createPlugin({
        activeFile: { basename: '2025-01-15', path: 'Daily/2025-01-15.md' },
        dailyNotes: dailyNotesWith('YYYY-MM-DD', { '2025-01-15': { path: 'Daily/2025-01-15.md' } })
    });
    await plugin.initializePlugin();
    await plugin.secureSettings.savePassword('secret');
    plugin.settings.email = 'user@ya.ru';

    plugin.calendarClient.fetchEvents = async () => ({
        events: [plugin.calendarClient.parseEvent('SUMMARY:Созвон\nDTSTART:20250115T100000', 'Работа')],
        failures: []
    });

    const editor = createEditor('```yandex-calendar\n- ${summary}\n\n# ${summary} - event title\n```\n');
    await plugin.updateCalendarBlock(editor);

    assert.equal(editor.getValue(), '```yandex-calendar\n- ${summary}\n# ${summary} - event title\n- Созвон\n```\n');
});

test('updateCalendarBlock resets the block to template lines in a non-daily note', async () => {
    const plugin = createPlugin({
        activeFile: { basename: 'Шаблон', path: 'Templates/Шаблон.md' },
        dailyNotes: dailyNotesWith('YYYY-MM-DD', { '2025-01-15': { path: 'Daily/2025-01-15.md' } })
    });
    await plugin.initializePlugin();

    const editor = createEditor('```yandex-calendar\n- ${summary}\n- Вчерашнее\n```\n');
    await plugin.updateCalendarBlock(editor);

    assert.equal(editor.getValue(), '```yandex-calendar\n- ${summary}\n```\n');
    assert.deepEqual(notices, []);
});

test('autoFillOnOpen fills an unfilled block when a daily note is opened', async () => {
    const content = '```yandex-calendar\n- ${summary}\n```\n';
    let processed = null;

    const plugin = createPlugin({
        activeFile: { basename: '2025-01-15', path: 'Daily/2025-01-15.md' },
        dailyNotes: dailyNotesWith('YYYY-MM-DD', { '2025-01-15': { path: 'Daily/2025-01-15.md' } }),
        vault: {
            cachedRead: async () => content,
            process: async (file, fn) => { processed = fn(content); }
        }
    });
    await plugin.initializePlugin();
    await plugin.secureSettings.savePassword('secret');
    plugin.settings.email = 'user@ya.ru';

    plugin.calendarClient.fetchEvents = async () => ({
        events: [plugin.calendarClient.parseEvent('SUMMARY:Созвон\nDTSTART:20250115T100000', 'Работа')],
        failures: []
    });

    await plugin.autoFillOnOpen({ extension: 'md', path: 'Daily/2025-01-15.md' });

    assert.equal(processed, '```yandex-calendar\n- ${summary}\n- Созвон\n```\n');
    assert.deepEqual(notices, []);
});

test('autoFillOnOpen writes the error into the block when fetching fails', async () => {
    const content = '```yandex-calendar\n- ${summary}\n```\n';
    let processed = null;

    const plugin = createPlugin({
        activeFile: { basename: '2025-01-15', path: 'Daily/2025-01-15.md' },
        dailyNotes: dailyNotesWith('YYYY-MM-DD', { '2025-01-15': { path: 'Daily/2025-01-15.md' } }),
        vault: {
            cachedRead: async () => content,
            process: async (file, fn) => { processed = fn(content); }
        }
    });
    await plugin.initializePlugin();
    await plugin.secureSettings.savePassword('secret');
    plugin.settings.email = 'user@ya.ru';
    plugin.calendarClient.fetchEvents = async () => { throw new Error('network down'); };

    await plugin.autoFillOnOpen({ extension: 'md', path: 'Daily/2025-01-15.md' });

    assert.equal(processed, '```yandex-calendar\n- ${summary}\nError: network down\n```\n');
    assert.deepEqual(notices, ['Failed to update the calendar block']);
});

test('autoFillOnOpen leaves an already filled block untouched', async () => {
    const content = '```yandex-calendar\n- ${summary}\n- Вчерашнее\n```\n';
    let processCalls = 0;

    const plugin = createPlugin({
        activeFile: { basename: '2025-01-15', path: 'Daily/2025-01-15.md' },
        dailyNotes: dailyNotesWith('YYYY-MM-DD', { '2025-01-15': { path: 'Daily/2025-01-15.md' } }),
        vault: {
            cachedRead: async () => content,
            process: async () => { processCalls++; }
        }
    });
    await plugin.initializePlugin();
    await plugin.secureSettings.savePassword('secret');
    plugin.settings.email = 'user@ya.ru';
    plugin.calendarClient.fetchEvents = async () => { throw new Error('must not be called'); };

    await plugin.autoFillOnOpen({ extension: 'md', path: 'Daily/2025-01-15.md' });

    assert.equal(processCalls, 0);
    assert.deepEqual(notices, []);
});

test('autoFillOnOpen writes the no-events line silently and re-checks on the next open', async () => {
    let content = '```yandex-calendar\n- ${summary}\n```\n';
    let processed = null;

    const plugin = createPlugin({
        activeFile: { basename: '2025-01-15', path: 'Daily/2025-01-15.md' },
        dailyNotes: dailyNotesWith('YYYY-MM-DD', { '2025-01-15': { path: 'Daily/2025-01-15.md' } }),
        vault: {
            cachedRead: async () => content,
            process: async (file, fn) => { processed = fn(content); content = processed; }
        }
    });
    await plugin.initializePlugin();
    await plugin.secureSettings.savePassword('secret');
    plugin.settings.email = 'user@ya.ru';

    plugin.calendarClient.fetchEvents = async () => ({ events: [], failures: [] });
    await plugin.autoFillOnOpen({ extension: 'md', path: 'Daily/2025-01-15.md' });

    assert.equal(processed, '```yandex-calendar\n- ${summary}\nNo events for today\n```\n');
    assert.deepEqual(notices, []);

    plugin.calendarClient.fetchEvents = async () => ({
        events: [plugin.calendarClient.parseEvent('SUMMARY:Созвон\nDTSTART:20250115T100000', 'Работа')],
        failures: []
    });
    await plugin.autoFillOnOpen({ extension: 'md', path: 'Daily/2025-01-15.md' });

    assert.equal(processed, '```yandex-calendar\n- ${summary}\n- Созвон\n```\n');
});

test('SecureSettings save, has, get and clear roundtrip via secretStorage', async () => {
    const plugin = createPlugin();
    await plugin.initializePlugin();

    const secrets = new Map();
    plugin.app.secretStorage = {
        getSecret: async (id) => secrets.has(id) ? secrets.get(id) : null,
        setSecret: async (id, value) => { secrets.set(id, value); }
    };

    assert.equal(await plugin.secureSettings.hasStoredPassword(), false);
    assert.equal(await plugin.secureSettings.savePassword('secret'), true);
    assert.equal(await plugin.secureSettings.hasStoredPassword(), true);
    assert.equal(await plugin.getStoredPassword(), 'secret');

    await plugin.secureSettings.clearPassword();

    assert.equal(await plugin.secureSettings.hasStoredPassword(), false);
});

test('SecureSettings migrates the legacy localStorage password into secretStorage', async () => {
    const plugin = createPlugin();
    await plugin.initializePlugin();

    const legacyKey = 'yandex-calendar-yandex-calendar-integration-remastered';
    await plugin.app.saveLocalStorage(legacyKey, 'legacy-secret');

    const secrets = new Map();
    plugin.app.secretStorage = {
        getSecret: async (id) => secrets.has(id) ? secrets.get(id) : null,
        setSecret: async (id, value) => { secrets.set(id, value); }
    };

    assert.equal(await plugin.getStoredPassword(), 'legacy-secret');
    assert.equal(secrets.get('yandex-calendar-integration-remastered-password'), 'legacy-secret');
    assert.equal(await plugin.app.loadLocalStorage(legacyKey), null);
});

test('SecureSettings save, has, get and clear roundtrip', async () => {
    const plugin = createPlugin();
    await plugin.initializePlugin();

    assert.equal(await plugin.secureSettings.hasStoredPassword(), false);
    assert.equal(await plugin.secureSettings.savePassword('secret'), true);
    assert.equal(await plugin.secureSettings.hasStoredPassword(), true);
    assert.equal(await plugin.getStoredPassword(), 'secret');

    await plugin.secureSettings.clearPassword();

    assert.equal(await plugin.secureSettings.hasStoredPassword(), false);
});
