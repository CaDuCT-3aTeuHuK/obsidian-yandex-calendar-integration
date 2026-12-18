'use strict';

const obsidian = require('obsidian');
const DailyNoteService = require('./daily-note-service');
const YandexCalendarClient = require('./yandex-calendar-client');
const YandexCalendarIntegrationSettingTab = require('./settings-tab');
const UI_TEXT = require('./ui-text');

const CALENDAR_BLOCK_FENCE = '```yandex-calendar';
const CALENDAR_BLOCK_PATTERN = /```yandex-calendar[\s\S]*?```\n?/;
const TEMPLATE_LINE_PATTERN = /\$\{[^}]*\}/;
const COMMENT_LINE_PATTERN = /^\s*#/;
const BLOCK_ERROR_PREFIX = 'Error: ';
const BLOCK_WARNING_PREFIX = 'Warning: failed to fetch from calendar: ';

const DEFAULT_TEMPLATE_LINES = [
    '- [ ] \\[${calendar}] | ${timeStart} – ${timeEnd}: ${summary} ${url}'
];

const DEFAULT_COMMENT_LINES = [
    '',
    '# ${summary} - event title',
    '# ${calendar} - calendar name',
    '# ${timeStart} - start time (HH:mm)',
    '# ${timeEnd} - end time (HH:mm)',
    '# ${dateStart} - full start date and time',
    '# ${dateEnd} - full end date and time',
    '# ${description} - event description',
    '# ${url} - link to the event'
];

const DEFAULT_SETTINGS = {
    calendars: [],
    urlLabel: 'link'
}

class YandexCalendarIntegrationPlugin extends obsidian.Plugin {
    settings = null;
    dailyNotes = null;
    calendarClient = null;

    async onload() {
        console.log('Yandex Calendar plugin is starting...');
        this.initializePlugin();
    }

    async initializePlugin() {
        try {
            this.dailyNotes = new DailyNoteService(this.app);
            this.calendarClient = new YandexCalendarClient();
            await this.loadSettings();
            this.addSettingTab(new YandexCalendarIntegrationSettingTab(this.app, this));
            this.registerCommands();
            this.registerEvent(this.app.workspace.on('file-open', (file) => {
                this.autoFillOnOpen(file).catch((error) => console.error('Failed to auto-update calendar block:', error));
            }));
        } catch (error) {
            console.error('Failed to initialize plugin:', error);
            new Notice(UI_TEXT.notices.pluginInitFailed);
        }
    }

    registerCommands() {
        this.addCommand({
            id: 'insert-event-from-yandex-calendar-at-cursor',
            name: UI_TEXT.commands.insertEvent,
            editorCallback: (editor) => {
                this.insertCalendarTemplate(editor);
            }
        });
    }

    async loadSettings() {
        this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData())
    }

    async saveSettings() {
        await this.saveData(this.settings)
    }

    insertCalendarTemplate(editor) {
        const templateLines = this.resolveTemplateLines(editor);
        const commentLines = this.resolveCommentLines(editor);
        this.replaceCalendarBlock(editor, this.renderCalendarBlock(templateLines, [], commentLines));
    }

    resolveTemplateLines(editor) {
        const match = editor.getValue().match(CALENDAR_BLOCK_PATTERN);

        if (!match) {
            return DEFAULT_TEMPLATE_LINES.slice();
        }

        return this.templateLinesFromBody(this.extractBlockBody(match[0]));
    }

    extractBlockBody(blockText) {
        return blockText
            .replace(/^```yandex-calendar\n?/, '')
            .replace(/```\n?$/, '');
    }

    templateLinesFromBody(body) {
        const templateLines = body.split('\n').filter(line => TEMPLATE_LINE_PATTERN.test(line) && !COMMENT_LINE_PATTERN.test(line));

        if (templateLines.length === 0) {
            new Notice(UI_TEXT.notices.noTemplateInBlock);
            return DEFAULT_TEMPLATE_LINES.slice();
        }

        return templateLines;
    }

    resolveCommentLines(editor) {
        const match = editor.getValue().match(CALENDAR_BLOCK_PATTERN);

        if (!match) {
            return DEFAULT_COMMENT_LINES.slice();
        }

        return this.commentLinesFromBody(this.extractBlockBody(match[0]));
    }

    commentLinesFromBody(body) {
        return body.split('\n').filter(line => COMMENT_LINE_PATTERN.test(line));
    }

    replaceCalendarBlock(editor, block) {
        const match = editor.getValue().match(CALENDAR_BLOCK_PATTERN);

        if (!match) {
            const cursor = editor.getCursor();
            editor.replaceRange(block, cursor);
            return;
        }

        const from = editor.offsetToPos(match.index);
        const to = editor.offsetToPos(match.index + match[0].length);
        editor.replaceRange(block, from, to);
    }

    renderCalendarBlock(templateLines, events, commentLines = [], extraLines = []) {
        const pattern = templateLines.join('\n');
        const eventsText = this.formatEventsByPattern(events, pattern).replace(/\n$/, '');
        const commentsText = commentLines.join('\n');
        const extraText = extraLines.join('\n');
        const staticText = [commentsText, eventsText, extraText].filter(text => text.length > 0).join('\n');
        return `${CALENDAR_BLOCK_FENCE}\n${pattern}${staticText ? `\n${staticText}` : ''}\n\`\`\`\n`;
    }

    async autoFillOnOpen(file) {
        if (!file || file.extension !== 'md') {
            return;
        }

        const date = this.dailyNotes.getDateFromActiveFile(true);
        if (!date) {
            return;
        }

        const content = await this.app.vault.cachedRead(file);
        const match = content.match(CALENDAR_BLOCK_PATTERN);
        if (!match) {
            return;
        }

        const body = this.extractBlockBody(match[0]);
        const hasGeneratedLines = body.split('\n').some(line => {
            const trimmed = line.trim();
            return trimmed.length > 0 && !TEMPLATE_LINE_PATTERN.test(line) && !COMMENT_LINE_PATTERN.test(line);
        });
        if (hasGeneratedLines) {
            return;
        }

        let events = [];
        let errorText = '';
        let failures = [];

        try {
            if (this.settings.calendars.length === 0) {
                errorText = UI_TEXT.notices.noCalendarsConfigured;
            } else {
                const result = await this.calendarClient.fetchEvents(this.settings.calendars, date);
                events = result.events;
                failures = result.failures;
            }
        } catch (error) {
            console.error('Failed to auto-update calendar block:', error);
            errorText = error.message || String(error);
        }

        const lines = [];

        if (errorText) {
            lines.push(`${BLOCK_ERROR_PREFIX}${errorText}`);
        } else {
            const pattern = this.templateLinesFromBody(body).join('\n');
            const eventsText = this.formatEventsByPattern(events, pattern, this.settings.urlLabel).replace(/\n$/, '');
            if (eventsText) {
                lines.push(...eventsText.split('\n'));
            }
            if (failures.length > 0) {
                lines.push(`${BLOCK_WARNING_PREFIX}${failures.join(', ')}`);
            }
            if (events.length === 0 && failures.length === 0) {
                lines.push(UI_TEXT.notices.noEventsToday);
            }
        }

        const replacement = lines.join('\n') + '\n';

        await this.app.vault.process(file, (data) => {
            const blockMatch = data.match(CALENDAR_BLOCK_PATTERN);
            if (!blockMatch) {
                return data;
            }
            return data.slice(0, blockMatch.index) + replacement + data.slice(blockMatch.index + blockMatch[0].length);
        });

        if (errorText) {
            new Notice(UI_TEXT.notices.updateFailed);
        }
    }

    formatEventsByPattern(events, pattern, urlLabel = 'link') {
        let patternFormattedEvents = '';
        for (let event of events) {
            let formatText = event.formatByPatternEvent(pattern, urlLabel);
            patternFormattedEvents = patternFormattedEvents + formatText + '\n';
        }
        return patternFormattedEvents;
    }
}

module.exports = YandexCalendarIntegrationPlugin
