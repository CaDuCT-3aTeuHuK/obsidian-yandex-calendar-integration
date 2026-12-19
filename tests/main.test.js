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
        vault: vault || { cachedRead: async () => '', process: async () => {}, getAbstractFileByPath: () => null },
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

test('buildDateRange covers the local day', async () => {
    const plugin = createPlugin();
    await plugin.initializePlugin();

    const range = plugin.calendarClient.buildDateRange(new Date(2025, 0, 15, 12, 0, 0));

    assert.equal(range.start.getTime(), new Date(2025, 0, 15, 0, 0, 0, 0).getTime());
    assert.equal(range.end.getTime(), new Date(2025, 0, 16, 0, 0, 0, 0).getTime());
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

test('renderRegion wraps the calendar section in region markers', async () => {
    const plugin = createPlugin();
    await plugin.initializePlugin();

    const region = plugin.renderRegion(
        { isHeadingEnabled: true, headingLevel: 2, headingName: 'Yandex Calendar Events', emptyLineAfterHeading: true },
        ['- Созвон']
    );

    assert.equal(region, '%% Yandex Calendar Integration Remastered startregion %%\n## Yandex Calendar Events\n\n- Созвон\n%% Yandex Calendar Integration Remastered endregion %%');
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

    assert.deepEqual(lines, ['- [ ] \\[${calendar}] | ${timeStart} – ${timeEnd}: ${summary} ${url}']);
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
        '- [ ] \\[Работа] | 10:00 – 11:00: Созвон [link](https://calendar.yandex.ru/event/1)'
    );
});

test('formatByPatternEvent renders url as a markdown link with a custom label', async () => {
    const plugin = createPlugin();
    await plugin.initializePlugin();

    const dto = plugin.calendarClient.parseEvent('SUMMARY:X\nURL:https://example.com/e/1');

    assert.equal(dto.formatByPatternEvent('${url}'), '[link](https://example.com/e/1)');
    assert.equal(dto.formatByPatternEvent('${url}', 'open'), '[open](https://example.com/e/1)');
    assert.equal(plugin.calendarClient.parseEvent('SUMMARY:NoUrl').formatByPatternEvent('${url}'), '');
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
        activeFile: { basename: '2025-01-15', path: 'Daily/2025-01-15.md', extension: 'md' },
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
        activeFile: { basename: 'Прочее', path: 'Other/Прочее.md', extension: 'md' },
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
    plugin.settings.calendars = [{ name: 'Работа', url: 'https://example.com/work' }];
    plugin.calendarClient.fetchEvents = async () => { throw new Error('must not be called'); };

    await plugin.autoFillOnOpen({ extension: 'md', path: 'Templates/Daily.md' });

    assert.equal(processCalls, 0);
    assert.deepEqual(notices, []);
});

test('DailyNoteService notifies when the Daily Notes API is unknown', async () => {
    const plugin = createPlugin({
        activeFile: { basename: '2025-01-15', path: 'Daily/2025-01-15.md', extension: 'md' },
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

    assert.deepEqual(plugin.settings, { calendars: [], urlLabel: 'link' });
    assert.ok(plugin.dailyNotes instanceof Object);
    assert.ok(plugin.calendarClient instanceof Object);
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

test('fetchEvents fetches iCal export links and keeps only events of the given day', async () => {
    const plugin = createPlugin();
    await plugin.initializePlugin();

    const calls = [];
    global.requestUrl = async (options) => {
        calls.push(options);
        return {
            status: 200,
            text: [
                'BEGIN:VCALENDAR',
                'BEGIN:VEVENT',
                'SUMMARY:Сегодня',
                'DTSTART:20250115T100000',
                'END:VEVENT',
                'BEGIN:VEVENT',
                'SUMMARY:Завтра',
                'DTSTART:20250116T090000',
                'END:VEVENT',
                'END:VCALENDAR'
            ].join('\n')
        };
    };

    const calendars = [{ name: 'Работа', url: 'https://calendar.yandex.ru/export/ics.xml?private_token=abc' }];
    const { events, failures } = await plugin.calendarClient.fetchEvents(calendars, new Date(2025, 0, 15));

    assert.equal(events.length, 1);
    assert.equal(events[0].summary, 'Сегодня');
    assert.deepEqual(failures, []);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, calendars[0].url);
    assert.equal(calls[0].headers, undefined);
});

test('fetchEvents skips a failing export link and returns the rest', async () => {
    const plugin = createPlugin();
    await plugin.initializePlugin();

    stubRequestUrl((options) => {
        if (options.url.includes('work')) {
            throw new Error('network down');
        }
        return { status: 200, text: 'BEGIN:VEVENT\nSUMMARY:Спортзал\nDTSTART:20250115T180000\nEND:VEVENT' };
    });

    const { events, failures } = await plugin.calendarClient.fetchEvents(
        [
            { name: 'Работа', url: 'https://example.com/work' },
            { name: 'Личное', url: 'https://example.com/private' }
        ],
        new Date(2025, 0, 15)
    );

    assert.equal(events.length, 1);
    assert.equal(events[0].calendar, 'Личное');
    assert.deepEqual(failures, ['Работа']);
});

test('fetchEvents throws when every export link fails', async () => {
    const plugin = createPlugin();
    await plugin.initializePlugin();

    stubRequestUrl(() => { throw new Error('network down'); });

    await assert.rejects(
        () => plugin.calendarClient.fetchEvents(
            [
                { name: 'Работа', url: 'https://example.com/work' },
                { name: 'Личное', url: 'https://example.com/private' }
            ],
            new Date(2025, 0, 15)
        ),
        /All calendars failed to respond/
    );
});

test('insertCalendarTemplate replaces the block with template lines only', async () => {
    const plugin = createPlugin({
        activeFile: { basename: '2025-01-15', path: 'Daily/2025-01-15.md', extension: 'md' },
        dailyNotes: dailyNotesWith('YYYY-MM-DD', { '2025-01-15': { path: 'Daily/2025-01-15.md' } })
    });
    await plugin.initializePlugin();

    const editor = createEditor('```yandex-calendar\n- ${summary}\n- Вчерашнее\n```\n');
    plugin.insertCalendarTemplate(editor);

    assert.equal(editor.getValue(), '```yandex-calendar\n- ${summary}\n```\n');
    assert.deepEqual(notices, []);
});

test('insertCalendarTemplate inserts the default template block at the cursor', async () => {
    const plugin = createPlugin({
        activeFile: { basename: '2025-01-15', path: 'Daily/2025-01-15.md', extension: 'md' },
        dailyNotes: dailyNotesWith('YYYY-MM-DD', { '2025-01-15': { path: 'Daily/2025-01-15.md' } })
    });
    await plugin.initializePlugin();

    const editor = createEditor('Заметка\n', { line: 1, ch: 0 });
    plugin.insertCalendarTemplate(editor);

    assert.ok(editor.getValue().startsWith('Заметка\n```yandex-calendar\n## Yandex Calendar Events\n\n# The empty line above is emptyLineAfterHeading: true. Delete it to render events right after the heading.\n- [ ] \\[${calendar}] | ${timeStart} – ${timeEnd}: ${summary} ${url}\n'));
});

test('insertCalendarTemplate inserts the template block into a non-daily note', async () => {
    const plugin = createPlugin({
        activeFile: { basename: 'Шаблон', path: 'Templates/Шаблон.md' },
        dailyNotes: dailyNotesWith('YYYY-MM-DD', { '2025-01-15': { path: 'Daily/2025-01-15.md' } })
    });
    await plugin.initializePlugin();

    const editor = createEditor('Заметка\n', { line: 1, ch: 0 });
    plugin.insertCalendarTemplate(editor);

    assert.equal(editor.getValue(), 'Заметка\n```yandex-calendar\n## Yandex Calendar Events\n\n# The empty line above is emptyLineAfterHeading: true. Delete it to render events right after the heading.\n- [ ] \\[${calendar}] | ${timeStart} – ${timeEnd}: ${summary} ${url}\n\n# ${summary} - event title\n# ${calendar} - calendar name\n# ${timeStart} - start time (HH:mm)\n# ${timeEnd} - end time (HH:mm)\n# ${dateStart} - full start date and time\n# ${dateEnd} - full end date and time\n# ${description} - event description\n# ${url} - link to the event\n```\n');
    assert.deepEqual(notices, []);
});

test('insertCalendarTemplate keeps comment lines verbatim', async () => {
    const plugin = createPlugin({
        activeFile: { basename: '2025-01-15', path: 'Daily/2025-01-15.md', extension: 'md' },
        dailyNotes: dailyNotesWith('YYYY-MM-DD', { '2025-01-15': { path: 'Daily/2025-01-15.md' } })
    });
    await plugin.initializePlugin();

    const editor = createEditor('```yandex-calendar\n- ${summary}\n\n# ${summary} - event title\n- Вчерашнее\n```\n');
    plugin.insertCalendarTemplate(editor);

    assert.equal(editor.getValue(), '```yandex-calendar\n- ${summary}\n# ${summary} - event title\n```\n');
});

test('insertCalendarTemplate resets the block to template lines in a non-daily note', async () => {
    const plugin = createPlugin({
        activeFile: { basename: 'Шаблон', path: 'Templates/Шаблон.md' },
        dailyNotes: dailyNotesWith('YYYY-MM-DD', { '2025-01-15': { path: 'Daily/2025-01-15.md' } })
    });
    await plugin.initializePlugin();

    const editor = createEditor('```yandex-calendar\n- ${summary}\n- Вчерашнее\n```\n');
    plugin.insertCalendarTemplate(editor);

    assert.equal(editor.getValue(), '```yandex-calendar\n- ${summary}\n```\n');
    assert.deepEqual(notices, []);
});

test('autoFillOnOpen fills an unfilled block when a daily note is opened', async () => {
    const content = '```yandex-calendar\n- ${summary}\n```\n';
    let processed = null;

    const plugin = createPlugin({
        activeFile: { basename: '2025-01-15', path: 'Daily/2025-01-15.md', extension: 'md' },
        dailyNotes: dailyNotesWith('YYYY-MM-DD', { '2025-01-15': { path: 'Daily/2025-01-15.md' } }),
        vault: {
            cachedRead: async () => content,
            process: async (file, fn) => { processed = fn(content); }
        }
    });
    await plugin.initializePlugin();
    plugin.settings.calendars = [{ name: 'Работа', url: 'https://example.com/work' }];

    plugin.calendarClient.fetchEvents = async () => ({
        events: [plugin.calendarClient.parseEvent('SUMMARY:Созвон\nDTSTART:20250115T100000', 'Работа')],
        failures: []
    });

    await plugin.autoFillOnOpen({ extension: 'md', path: 'Daily/2025-01-15.md' });

    assert.equal(processed, '%% Yandex Calendar Integration Remastered startregion %%\n- Созвон\n%% Yandex Calendar Integration Remastered endregion %%\n');
    assert.deepEqual(notices, []);
});

test('autoFillOnOpen writes the error into the block when fetching fails', async () => {
    const content = '```yandex-calendar\n- ${summary}\n```\n';
    let processed = null;

    const plugin = createPlugin({
        activeFile: { basename: '2025-01-15', path: 'Daily/2025-01-15.md', extension: 'md' },
        dailyNotes: dailyNotesWith('YYYY-MM-DD', { '2025-01-15': { path: 'Daily/2025-01-15.md' } }),
        vault: {
            cachedRead: async () => content,
            process: async (file, fn) => { processed = fn(content); }
        }
    });
    await plugin.initializePlugin();
    plugin.settings.calendars = [{ name: 'Работа', url: 'https://example.com/work' }];
    plugin.calendarClient.fetchEvents = async () => { throw new Error('network down'); };

    await plugin.autoFillOnOpen({ extension: 'md', path: 'Daily/2025-01-15.md' });

    assert.equal(processed, '%% Yandex Calendar Integration Remastered startregion %%\nError: network down\n%% Yandex Calendar Integration Remastered endregion %%\n');
    assert.deepEqual(notices, ['Failed to update the calendar block']);
});

test('autoFillOnOpen leaves an already filled block untouched', async () => {
    const content = '```yandex-calendar\n- ${summary}\n- Вчерашнее\n```\n';
    let processCalls = 0;

    const plugin = createPlugin({
        activeFile: { basename: '2025-01-15', path: 'Daily/2025-01-15.md', extension: 'md' },
        dailyNotes: dailyNotesWith('YYYY-MM-DD', { '2025-01-15': { path: 'Daily/2025-01-15.md' } }),
        vault: {
            cachedRead: async () => content,
            process: async () => { processCalls++; }
        }
    });
    await plugin.initializePlugin();
    plugin.settings.calendars = [{ name: 'Работа', url: 'https://example.com/work' }];
    plugin.calendarClient.fetchEvents = async () => { throw new Error('must not be called'); };

    await plugin.autoFillOnOpen({ extension: 'md', path: 'Daily/2025-01-15.md' });

    assert.equal(processCalls, 0);
    assert.deepEqual(notices, []);
});

test('autoFillOnOpen fills the block once and leaves no fence behind', async () => {
    let content = '```yandex-calendar\n- ${summary}\n```\n';
    let processed = null;
    let fetchCalls = 0;

    const plugin = createPlugin({
        activeFile: { basename: '2025-01-15', path: 'Daily/2025-01-15.md', extension: 'md' },
        dailyNotes: dailyNotesWith('YYYY-MM-DD', { '2025-01-15': { path: 'Daily/2025-01-15.md' } }),
        vault: {
            cachedRead: async () => content,
            process: async (file, fn) => { processed = fn(content); content = processed; }
        }
    });
    await plugin.initializePlugin();
    plugin.settings.calendars = [{ name: 'Работа', url: 'https://example.com/work' }];

    plugin.calendarClient.fetchEvents = async () => {
        fetchCalls++;
        return { events: [], failures: [] };
    };
    await plugin.autoFillOnOpen({ extension: 'md', path: 'Daily/2025-01-15.md' });

    assert.equal(processed, '%% Yandex Calendar Integration Remastered startregion %%\nNo events for today\n%% Yandex Calendar Integration Remastered endregion %%\n');
    assert.deepEqual(notices, []);

    await plugin.autoFillOnOpen({ extension: 'md', path: 'Daily/2025-01-15.md' });

    assert.equal(fetchCalls, 1);
    assert.equal(processed, '%% Yandex Calendar Integration Remastered startregion %%\nNo events for today\n%% Yandex Calendar Integration Remastered endregion %%\n');
});

test('parseBlockConfig disables the heading when the block has no heading line', async () => {
    const plugin = createPlugin();
    await plugin.initializePlugin();

    assert.deepEqual(plugin.parseBlockConfig('- ${summary}\n'), {
        isHeadingEnabled: false,
        headingLevel: 2,
        headingName: 'Yandex Calendar Events',
        emptyLineAfterHeading: false
    });
});

test('parseBlockConfig reads heading level, name and the empty line flag', async () => {
    const plugin = createPlugin();
    await plugin.initializePlugin();

    const config = plugin.parseBlockConfig('### Мои события\n\n- ${summary}\n');

    assert.deepEqual(config, {
        isHeadingEnabled: true,
        headingLevel: 3,
        headingName: 'Мои события',
        emptyLineAfterHeading: true
    });
});

test('parseBlockConfig treats a missing empty line as emptyLineAfterHeading false', async () => {
    const plugin = createPlugin();
    await plugin.initializePlugin();

    const config = plugin.parseBlockConfig('## События\n- ${summary}\n');

    assert.equal(config.isHeadingEnabled, true);
    assert.equal(config.headingName, 'События');
    assert.equal(config.emptyLineAfterHeading, false);
});

test('parseBlockConfig ignores a placeholder comment line as the first line', async () => {
    const plugin = createPlugin();
    await plugin.initializePlugin();

    const config = plugin.parseBlockConfig('# ${summary} - event title\n- ${summary}\n');

    assert.equal(config.isHeadingEnabled, false);
});

test('insertCalendarTemplate preserves the heading config of the existing block', async () => {
    const plugin = createPlugin({
        activeFile: { basename: '2025-01-15', path: 'Daily/2025-01-15.md', extension: 'md' },
        dailyNotes: dailyNotesWith('YYYY-MM-DD', { '2025-01-15': { path: 'Daily/2025-01-15.md' } })
    });
    await plugin.initializePlugin();

    const editor = createEditor('```yandex-calendar\n#### Планы\n- ${summary}\n- Вчерашнее\n```\n');
    plugin.insertCalendarTemplate(editor);

    assert.equal(editor.getValue(), '```yandex-calendar\n#### Планы\n- ${summary}\n```\n');
    assert.deepEqual(notices, []);
});

test('autoFillOnOpen renders the heading and empty line from the block config', async () => {
    const content = '```yandex-calendar\n## Yandex Calendar Events\n\n- ${summary}\n```\n';
    let processed = null;

    const plugin = createPlugin({
        activeFile: { basename: '2025-01-15', path: 'Daily/2025-01-15.md', extension: 'md' },
        dailyNotes: dailyNotesWith('YYYY-MM-DD', { '2025-01-15': { path: 'Daily/2025-01-15.md' } }),
        vault: {
            cachedRead: async () => content,
            process: async (file, fn) => { processed = fn(content); }
        }
    });
    await plugin.initializePlugin();
    plugin.settings.calendars = [{ name: 'Работа', url: 'https://example.com/work' }];
    plugin.calendarClient.fetchEvents = async () => ({
        events: [plugin.calendarClient.parseEvent('SUMMARY:Созвон\nDTSTART:20250115T100000', 'Работа')],
        failures: []
    });

    await plugin.autoFillOnOpen({ extension: 'md', path: 'Daily/2025-01-15.md' });

    assert.equal(processed, '%% Yandex Calendar Integration Remastered startregion %%\n## Yandex Calendar Events\n\n- Созвон\n%% Yandex Calendar Integration Remastered endregion %%\n');
    assert.deepEqual(notices, []);
});

test('updateCalendarEvents appends only missing events and keeps modified lines', async () => {
    const content = [
        '%% Yandex Calendar Integration Remastered startregion %%',
        '## Yandex Calendar Events',
        '',
        '- [ ] \\[Работа] | 10:00 – 11:00: Созвон [link](https://cal.yandex/e/1)',
        '- [x] \\[Работа] | 12:00 – 13:00: Обед [link](https://cal.yandex/e/2)',
        '%% Yandex Calendar Integration Remastered endregion %%',
        ''
    ].join('\n');
    let processed = null;

    const plugin = createPlugin({
        activeFile: { basename: '2025-01-15', path: 'Daily/2025-01-15.md', extension: 'md' },
        dailyNotes: dailyNotesWith('YYYY-MM-DD', { '2025-01-15': { path: 'Daily/2025-01-15.md' } }),
        vault: {
            getAbstractFileByPath: () => null,
            cachedRead: async () => content,
            process: async (file, fn) => { processed = fn(content); }
        }
    });
    await plugin.initializePlugin();
    plugin.settings.calendars = [{ name: 'Работа', url: 'https://example.com/work' }];
    plugin.calendarClient.fetchEvents = async () => ({
        events: [
            plugin.calendarClient.parseEvent('SUMMARY:Созвон\nDTSTART:20250115T100000\nURL:https://cal.yandex/e/1', 'Работа'),
            plugin.calendarClient.parseEvent('SUMMARY:Обед\nDTSTART:20250115T120000\nURL:https://cal.yandex/e/2', 'Работа'),
            plugin.calendarClient.parseEvent('SUMMARY:Ревью\nDTSTART:20250115T140000\nDTEND:20250115T150000\nURL:https://cal.yandex/e/3', 'Работа')
        ],
        failures: []
    });

    await plugin.updateCalendarEvents();

    assert.ok(processed.includes('- [ ] \\[Работа] | 10:00 – 11:00: Созвон [link](https://cal.yandex/e/1)'));
    assert.ok(processed.includes('- [x] \\[Работа] | 12:00 – 13:00: Обед [link](https://cal.yandex/e/2)'));
    assert.ok(processed.includes('- [ ] \\[Работа] | 14:00 – 15:00: Ревью [link](https://cal.yandex/e/3)'));
    assert.deepEqual(notices, []);
});

test('updateCalendarEvents uses the template from the daily-note template file', async () => {
    const noteContent = '%% Yandex Calendar Integration Remastered startregion %%\n## Yandex Calendar Events\n\n- Старое\n%% Yandex Calendar Integration Remastered endregion %%\n';
    const templateContent = '```yandex-calendar\n## Yandex Calendar Events\n\n- ${timeStart}: ${summary}\n```\n';
    const templateFile = { path: 'Templates/Daily.md' };
    let processed = null;

    const plugin = createPlugin({
        activeFile: { basename: '2025-01-15', path: 'Daily/2025-01-15.md', extension: 'md' },
        dailyNotes: {
            getCurrentFileDateTimestamp: () => new Date(2025, 0, 15).getTime(),
            iterateDailyNotes: () => {},
            options: { template: 'Templates/Daily.md', folder: 'Daily', format: 'YYYY-MM-DD' }
        },
        vault: {
            getAbstractFileByPath: (path) => (path === 'Templates/Daily.md' ? templateFile : null),
            cachedRead: async (file) => (file === templateFile ? templateContent : noteContent),
            process: async (file, fn) => { processed = fn(noteContent); }
        }
    });
    await plugin.initializePlugin();
    plugin.settings.calendars = [{ name: 'Работа', url: 'https://example.com/work' }];
    plugin.calendarClient.fetchEvents = async () => ({
        events: [plugin.calendarClient.parseEvent('SUMMARY:Созвон\nDTSTART:20250115T100000', 'Работа')],
        failures: []
    });

    await plugin.updateCalendarEvents();

    assert.equal(processed, '%% Yandex Calendar Integration Remastered startregion %%\n## Yandex Calendar Events\n\n- Старое\n- 10:00: Созвон\n%% Yandex Calendar Integration Remastered endregion %%\n');
    assert.deepEqual(notices, []);
});

test('updateCalendarEvents notifies when the note has no calendar region', async () => {
    const plugin = createPlugin({
        activeFile: { basename: '2025-01-15', path: 'Daily/2025-01-15.md', extension: 'md' },
        dailyNotes: dailyNotesWith('YYYY-MM-DD', { '2025-01-15': { path: 'Daily/2025-01-15.md' } }),
        vault: {
            getAbstractFileByPath: () => null,
            cachedRead: async () => 'Заметка без региона\n',
            process: async () => { throw new Error('must not be called'); }
        }
    });
    await plugin.initializePlugin();

    await plugin.updateCalendarEvents();

    assert.deepEqual(notices, ['Info: No calendar region in this note']);
});

test('updateCalendarEvents notifies outside daily notes', async () => {
    const plugin = createPlugin({
        activeFile: { basename: 'Прочее', path: 'Other/Прочее.md', extension: 'md' },
        dailyNotes: dailyNotesWith('YYYY-MM-DD', { '2025-01-15': { path: 'Daily/2025-01-15.md' } })
    });
    await plugin.initializePlugin();

    await plugin.updateCalendarEvents();

    assert.deepEqual(notices, ['Info: Works only in daily notes']);
});

test('updateCalendarEvents notifies when no calendars are configured', async () => {
    const plugin = createPlugin({
        activeFile: { basename: '2025-01-15', path: 'Daily/2025-01-15.md', extension: 'md' },
        dailyNotes: dailyNotesWith('YYYY-MM-DD', { '2025-01-15': { path: 'Daily/2025-01-15.md' } }),
        vault: {
            getAbstractFileByPath: () => null,
            cachedRead: async () => '%% Yandex Calendar Integration Remastered startregion %%\n- Старое\n%% Yandex Calendar Integration Remastered endregion %%\n',
            process: async () => {}
        }
    });
    await plugin.initializePlugin();

    await plugin.updateCalendarEvents();

    assert.deepEqual(notices, ['Info: No calendars configured. Add iCal export links in the plugin settings.']);
});

test('updateCalendarEvents notifies and leaves the note untouched when fetching fails', async () => {
    const content = '%% Yandex Calendar Integration Remastered startregion %%\n- Старое\n%% Yandex Calendar Integration Remastered endregion %%\n';
    let processCalls = 0;

    const plugin = createPlugin({
        activeFile: { basename: '2025-01-15', path: 'Daily/2025-01-15.md', extension: 'md' },
        dailyNotes: dailyNotesWith('YYYY-MM-DD', { '2025-01-15': { path: 'Daily/2025-01-15.md' } }),
        vault: {
            getAbstractFileByPath: () => null,
            cachedRead: async () => content,
            process: async () => { processCalls++; }
        }
    });
    await plugin.initializePlugin();
    plugin.settings.calendars = [{ name: 'Работа', url: 'https://example.com/work' }];
    plugin.calendarClient.fetchEvents = async () => { throw new Error('network down'); };

    await plugin.updateCalendarEvents();

    assert.equal(processCalls, 0);
    assert.deepEqual(notices, ['Error: network down']);
});

test('updateCalendarEvents warns about failed calendars and still appends new events', async () => {
    const content = '%% Yandex Calendar Integration Remastered startregion %%\n## Yandex Calendar Events\n\n- Старое\n%% Yandex Calendar Integration Remastered endregion %%\n';
    let processed = null;

    const plugin = createPlugin({
        activeFile: { basename: '2025-01-15', path: 'Daily/2025-01-15.md', extension: 'md' },
        dailyNotes: dailyNotesWith('YYYY-MM-DD', { '2025-01-15': { path: 'Daily/2025-01-15.md' } }),
        vault: {
            getAbstractFileByPath: () => null,
            cachedRead: async () => content,
            process: async (file, fn) => { processed = fn(content); }
        }
    });
    await plugin.initializePlugin();
    plugin.settings.calendars = [{ name: 'Работа', url: 'https://example.com/work' }];
    plugin.calendarClient.fetchEvents = async () => ({
        events: [plugin.calendarClient.parseEvent('SUMMARY:Новое\nDTSTART:20250115T140000\nDTEND:20250115T150000', 'Работа')],
        failures: ['Личное']
    });

    await plugin.updateCalendarEvents();

    assert.ok(processed.includes('- [ ] \\[Работа] | 14:00 – 15:00: Новое'));
    assert.deepEqual(notices, ['Warning: failed to fetch from calendar: Личное']);
});

test('updateCalendarEvents removes service lines from the region on success', async () => {
    const content = [
        '%% Yandex Calendar Integration Remastered startregion %%',
        '## Yandex Calendar Events',
        '',
        'Error: network down',
        'No events for today',
        '%% Yandex Calendar Integration Remastered endregion %%',
        ''
    ].join('\n');
    let processed = null;

    const plugin = createPlugin({
        activeFile: { basename: '2025-01-15', path: 'Daily/2025-01-15.md', extension: 'md' },
        dailyNotes: dailyNotesWith('YYYY-MM-DD', { '2025-01-15': { path: 'Daily/2025-01-15.md' } }),
        vault: {
            getAbstractFileByPath: () => null,
            cachedRead: async () => content,
            process: async (file, fn) => { processed = fn(content); }
        }
    });
    await plugin.initializePlugin();
    plugin.settings.calendars = [{ name: 'Работа', url: 'https://example.com/work' }];
    plugin.calendarClient.fetchEvents = async () => ({
        events: [plugin.calendarClient.parseEvent('SUMMARY:Созвон\nDTSTART:20250115T100000\nDTEND:20250115T110000\nURL:https://cal.yandex/e/1', 'Работа')],
        failures: []
    });

    await plugin.updateCalendarEvents();

    assert.equal(processed, '%% Yandex Calendar Integration Remastered startregion %%\n## Yandex Calendar Events\n\n- [ ] \\[Работа] | 10:00 – 11:00: Созвон [link](https://cal.yandex/e/1)\n%% Yandex Calendar Integration Remastered endregion %%\n');
    assert.deepEqual(notices, []);
});

test('updateCalendarEvents matches events by name and start time', async () => {
    const content = '%% Yandex Calendar Integration Remastered startregion %%\n## Yandex Calendar Events\n\n- [ ] \\[Работа] | 10:00 – 11:00: Созвон [link](https://cal.yandex/e/1)\n%% Yandex Calendar Integration Remastered endregion %%\n';
    let processed = null;

    const plugin = createPlugin({
        activeFile: { basename: '2025-01-15', path: 'Daily/2025-01-15.md', extension: 'md' },
        dailyNotes: dailyNotesWith('YYYY-MM-DD', { '2025-01-15': { path: 'Daily/2025-01-15.md' } }),
        vault: {
            getAbstractFileByPath: () => null,
            cachedRead: async () => content,
            process: async (file, fn) => { processed = fn(content); }
        }
    });
    await plugin.initializePlugin();
    plugin.settings.calendars = [{ name: 'Работа', url: 'https://example.com/work' }];
    plugin.calendarClient.fetchEvents = async () => ({
        events: [
            plugin.calendarClient.parseEvent('SUMMARY:Созвон\nDTSTART:20250115T100000\nDTEND:20250115T110000\nURL:https://cal.yandex/e/1', 'Работа'),
            plugin.calendarClient.parseEvent('SUMMARY:Созвон\nDTSTART:20250115T160000\nDTEND:20250115T170000\nURL:https://cal.yandex/e/4', 'Работа')
        ],
        failures: []
    });

    await plugin.updateCalendarEvents();

    assert.ok(processed.includes('- [ ] \\[Работа] | 16:00 – 17:00: Созвон [link](https://cal.yandex/e/4)'));
    assert.equal((processed.match(/Созвон/g) || []).length, 2);
    assert.deepEqual(notices, []);
});

test('updateCalendarEvents notifies when there is nothing new', async () => {
    const content = '%% Yandex Calendar Integration Remastered startregion %%\n- [ ] \\[Работа] | 10:00 – 11:00: Созвон [link](https://cal.yandex/e/1)\n%% Yandex Calendar Integration Remastered endregion %%\n';
    let processCalls = 0;

    const plugin = createPlugin({
        activeFile: { basename: '2025-01-15', path: 'Daily/2025-01-15.md', extension: 'md' },
        dailyNotes: dailyNotesWith('YYYY-MM-DD', { '2025-01-15': { path: 'Daily/2025-01-15.md' } }),
        vault: {
            getAbstractFileByPath: () => null,
            cachedRead: async () => content,
            process: async () => { processCalls++; }
        }
    });
    await plugin.initializePlugin();
    plugin.settings.calendars = [{ name: 'Работа', url: 'https://example.com/work' }];
    plugin.calendarClient.fetchEvents = async () => ({
        events: [plugin.calendarClient.parseEvent('SUMMARY:Созвон\nDTSTART:20250115T100000\nURL:https://cal.yandex/e/1', 'Работа')],
        failures: []
    });

    await plugin.updateCalendarEvents();

    assert.equal(processCalls, 1);
    assert.deepEqual(notices, ['Info: No new events']);
});
