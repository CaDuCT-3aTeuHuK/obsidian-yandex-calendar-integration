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
const BLOCK_INFO_PREFIX = 'Info: ';

const REGION_START_LINE = '%% Yandex Calendar Integration Remastered startregion %%';
const REGION_END_LINE = '%% Yandex Calendar Integration Remastered endregion %%';
const REGION_PATTERN = /%% Yandex Calendar Integration Remastered startregion %%\n([\s\S]*?)%% Yandex Calendar Integration Remastered endregion %%\n?/;

const HEADING_LINE_PATTERN = /^(#{1,6})\s+(.+?)\s*$/;
const DEFAULT_HEADING_NAME = 'Yandex Calendar Events';
const DEFAULT_HEADING_LEVEL = 2;
const EMPTY_LINE_COMMENT = '# The empty line above is emptyLineAfterHeading: true. Delete it to render events right after the heading.';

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

        this.addCommand({
            id: 'update-events-from-yandex-calendar',
            name: UI_TEXT.commands.updateEvents,
            callback: () => {
                this.updateCalendarEvents().catch((error) => console.error('Failed to update calendar events:', error));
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
        const match = editor.getValue().match(CALENDAR_BLOCK_PATTERN);
        const config = match ? this.parseBlockConfig(this.extractBlockBody(match[0])) : this.defaultBlockConfig();
        const templateLines = this.resolveTemplateLines(editor);
        const commentLines = this.resolveCommentLines(editor);
        this.replaceCalendarBlock(editor, this.renderCalendarBlock(config, templateLines, commentLines));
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

    parseBlockConfig(body) {
        const config = {
            isHeadingEnabled: false,
            headingLevel: DEFAULT_HEADING_LEVEL,
            headingName: DEFAULT_HEADING_NAME,
            emptyLineAfterHeading: false
        };
        const lines = body.split('\n');
        const headingIndex = lines.findIndex(line => line.trim().length > 0);

        if (headingIndex === -1) {
            return config;
        }

        const headingMatch = lines[headingIndex].match(HEADING_LINE_PATTERN);

        if (!headingMatch || TEMPLATE_LINE_PATTERN.test(headingMatch[2])) {
            return config;
        }

        config.isHeadingEnabled = true;
        config.headingLevel = headingMatch[1].length;
        config.headingName = headingMatch[2];
        config.emptyLineAfterHeading = lines[headingIndex + 1] !== undefined && lines[headingIndex + 1].trim() === '';
        return config;
    }

    defaultBlockConfig() {
        return {
            isHeadingEnabled: true,
            headingLevel: DEFAULT_HEADING_LEVEL,
            headingName: DEFAULT_HEADING_NAME,
            emptyLineAfterHeading: true
        };
    }

    renderHeading(config) {
        if (!config.isHeadingEnabled) {
            return '';
        }

        const headingLine = `${'#'.repeat(config.headingLevel)} ${config.headingName}\n`;
        return config.emptyLineAfterHeading ? `${headingLine}\n${EMPTY_LINE_COMMENT}\n` : headingLine;
    }

    resolveCommentLines(editor) {
        const match = editor.getValue().match(CALENDAR_BLOCK_PATTERN);

        if (!match) {
            return DEFAULT_COMMENT_LINES.slice();
        }

        return this.commentLinesFromBody(this.extractBlockBody(match[0]));
    }

    commentLinesFromBody(body) {
        const config = this.parseBlockConfig(body);
        const headingLine = config.isHeadingEnabled
            ? `${'#'.repeat(config.headingLevel)} ${config.headingName}`
            : null;

        return body.split('\n').filter(line => {
            const trimmed = line.trim();
            if (!COMMENT_LINE_PATTERN.test(trimmed)) {
                return false;
            }
            if (headingLine && trimmed === headingLine) {
                return false;
            }
            return trimmed !== EMPTY_LINE_COMMENT;
        });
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

    renderCalendarBlock(config, templateLines, commentLines = []) {
        const pattern = templateLines.join('\n');
        const commentsText = commentLines.join('\n');
        return `${CALENDAR_BLOCK_FENCE}\n${this.renderHeading(config)}${pattern}${commentsText ? `\n${commentsText}` : ''}\n\`\`\`\n`;
    }

    renderRegion(config, lines) {
        const parts = [REGION_START_LINE];

        if (config.isHeadingEnabled) {
            parts.push(`${'#'.repeat(config.headingLevel)} ${config.headingName}`);
            if (config.emptyLineAfterHeading) {
                parts.push('');
            }
        }

        parts.push(...lines);
        parts.push(REGION_END_LINE);
        return parts.join('\n');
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

        const config = this.parseBlockConfig(body);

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

        const replacement = this.renderRegion(config, lines) + '\n';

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

    async updateCalendarEvents() {
        const file = this.app.workspace.getActiveFile();

        if (!file || file.extension !== 'md') {
            new Notice(`${BLOCK_INFO_PREFIX}${UI_TEXT.notices.noActiveNote}`);
            return;
        }

        const date = this.dailyNotes.getDateFromActiveFile(true);
        if (!date) {
            new Notice(`${BLOCK_INFO_PREFIX}${UI_TEXT.notices.worksOnlyInDailyNote}`);
            return;
        }

        const content = await this.app.vault.cachedRead(file);
        const regionMatch = content.match(REGION_PATTERN);
        if (!regionMatch) {
            new Notice(`${BLOCK_INFO_PREFIX}${UI_TEXT.notices.noCalendarRegion}`);
            return;
        }

        if (this.settings.calendars.length === 0) {
            new Notice(`${BLOCK_INFO_PREFIX}${UI_TEXT.notices.noCalendarsConfigured}`);
            return;
        }

        const templateLines = await this.templateLinesFromDailyNoteTemplate();
        const pattern = templateLines.join('\n');
        const patternHasTime = pattern.includes('${timeStart}');

        let events = [];
        let failures = [];

        try {
            const result = await this.calendarClient.fetchEvents(this.settings.calendars, date);
            events = result.events;
            failures = result.failures;
        } catch (error) {
            console.error('Failed to update calendar events:', error);
            new Notice(`${BLOCK_ERROR_PREFIX}${error.message || String(error)}`);
            return;
        }

        const existingLines = regionMatch[1].split('\n')
            .map(line => line.trim())
            .filter(line => line.length > 0);
        const newLines = [];

        for (const event of events) {
            if (this.isEventPresent(existingLines, event, patternHasTime)) {
                continue;
            }
            newLines.push(event.formatByPatternEvent(pattern, this.settings.urlLabel));
        }

        if (failures.length > 0) {
            new Notice(`${BLOCK_WARNING_PREFIX}${failures.join(', ')}`);
        }

        await this.app.vault.process(file, (data) => {
            const match = data.match(REGION_PATTERN);
            if (!match) {
                return data;
            }

            const cleaned = this.removeServiceLines(match[1]).replace(/\n$/, '');
            const parts = [cleaned, ...newLines].filter(text => text.length > 0);
            const newBody = parts.length > 0 ? parts.join('\n') + '\n' : '';

            return data.slice(0, match.index)
                + `${REGION_START_LINE}\n${newBody}${REGION_END_LINE}\n`
                + data.slice(match.index + match[0].length);
        });

        if (newLines.length === 0) {
            new Notice(`${BLOCK_INFO_PREFIX}${UI_TEXT.notices.noNewEvents}`);
        }
    }

    isEventPresent(existingLines, event, patternHasTime) {
        if (!event.summary) {
            return false;
        }

        const nameRegex = new RegExp(this.escapeRegex(event.summary), 'i');

        return existingLines.some(line => {
            if (!nameRegex.test(line)) {
                return false;
            }
            return !patternHasTime || !event.timeStart || line.includes(event.timeStart);
        });
    }

    escapeRegex(text) {
        return String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }

    removeServiceLines(body) {
        return body.split('\n').filter(line => {
            const trimmed = line.trim();
            if (trimmed.length === 0) {
                return true;
            }
            if (trimmed.startsWith(BLOCK_ERROR_PREFIX)) {
                return false;
            }
            if (trimmed.startsWith(BLOCK_WARNING_PREFIX)) {
                return false;
            }
            return trimmed !== UI_TEXT.notices.noEventsToday;
        }).join('\n');
    }

    async templateLinesFromDailyNoteTemplate() {
        const templatePath = this.dailyNotes.getDailyNotesPlugin()?.options?.template;
        const templateFile = templatePath ? this.app.vault.getAbstractFileByPath(templatePath) : null;

        if (templateFile) {
            const templateContent = await this.app.vault.cachedRead(templateFile);
            const match = templateContent.match(CALENDAR_BLOCK_PATTERN);
            if (match) {
                return this.templateLinesFromBody(this.extractBlockBody(match[0]));
            }
        }

        return DEFAULT_TEMPLATE_LINES.slice();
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
