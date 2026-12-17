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

const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
    if (request === 'obsidian') {
        return obsidianStub;
    }
    return originalLoad.call(this, request, parent, isMain);
};

const YandexCalendarIntegrationPlugin = require('../src/main.js');

function createPlugin({ activeFile = null, dailyNotes = null } = {}) {
    const storage = new Map();

    const app = {
        workspace: {
            getActiveFile: () => activeFile
        },
        internalPlugins: {
            getPluginById: (id) => (id === 'daily-notes' && dailyNotes) ? { instance: dailyNotes } : null
        },
        saveLocalStorage: async (key, value) => {
            storage.set(key, value);
        },
        loadLocalStorage: async (key) => storage.has(key) ? storage.get(key) : null
    };

    return new YandexCalendarIntegrationPlugin(app, { id: 'yandex-calendar-integration' });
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
});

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

test('formatCalendarBlock wraps events in yandex-calendar fence', async () => {
    const plugin = createPlugin();
    await plugin.initializePlugin();

    const events = [buildSampleEvent(plugin), buildSampleEvent(plugin)];
    const block = plugin.formatCalendarBlock(events, '- ${summary}');

    assert.equal(block, '```yandex-calendar\n- Созвон по проекту\n- Созвон по проекту\n```\n');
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

test('unescapeTemplateLiterals converts escaped newlines and tabs', async () => {
    const plugin = createPlugin();
    await plugin.initializePlugin();

    assert.equal(await plugin.unescapeTemplateLiterals('a\\nb\\tc'), 'a\nb\tc');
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
    assert.deepEqual(notices, ['Дата заметки: 01.01.2025']);
});

test('DailyNoteService rejects file outside the daily notes folder', async () => {
    const plugin = createPlugin({
        activeFile: { basename: '2025-01-01', path: 'Other/2025-01-01.md' },
        dailyNotes: dailyNotesWith('YYYY-MM-DD', { '2025-01-01': { path: 'Daily/2025-01-01.md' } })
    });
    await plugin.initializePlugin();

    assert.equal(plugin.dailyNotes.getDateFromActiveFile(), null);
    assert.deepEqual(notices, ['Это не ежедневная заметка']);
});

test('DailyNoteService rejects file unknown to the core plugin', async () => {
    const plugin = createPlugin({
        activeFile: { basename: 'Заметки', path: 'Daily/Заметки.md' },
        dailyNotes: dailyNotesWith('YYYY-MM-DD', { '2025-01-01': { path: 'Daily/2025-01-01.md' } })
    });
    await plugin.initializePlugin();

    assert.equal(plugin.dailyNotes.getDateFromActiveFile(), null);
    assert.deepEqual(notices, ['Это не ежедневная заметка']);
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
    assert.deepEqual(notices, ['Не удалось определить дату заметки']);
});

test('DailyNoteService notifies when Daily Notes plugin is missing', async () => {
    const plugin = createPlugin({
        activeFile: { basename: '2025-01-01', path: 'Daily/2025-01-01.md' }
    });
    await plugin.initializePlugin();

    assert.equal(plugin.dailyNotes.getDateFromActiveFile(), null);
    assert.deepEqual(notices, ['Плагин Daily Notes не найден']);
});

test('DailyNoteService notifies when no file is active', async () => {
    const plugin = createPlugin({
        dailyNotes: dailyNotesWith('YYYY-MM-DD', { '2025-01-01': { path: 'Daily/2025-01-01.md' } })
    });
    await plugin.initializePlugin();

    assert.equal(plugin.dailyNotes.getDateFromActiveFile(), null);
    assert.deepEqual(notices, ['Нет активной заметки']);
});

test('initializePlugin wires services and loads default settings', async () => {
    const plugin = createPlugin();

    await plugin.initializePlugin();

    assert.equal(plugin.settings.email, '');
    assert.ok(plugin.settings.pattern.includes('${summary}'));
    assert.ok(plugin.secureSettings instanceof Object);
    assert.ok(plugin.dailyNotes instanceof Object);
    assert.ok(plugin.calendarClient instanceof Object);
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
