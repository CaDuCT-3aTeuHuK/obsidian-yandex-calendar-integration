'use strict';

const obsidian = require('obsidian');
const DailyNoteService = require('./daily-note-service');
const YandexCalendarClient = require('./yandex-calendar-client');
const YandexCalendarIntegrationSettingTab = require('./settings-tab');
const SecureSettings = require('./secure-settings');
const UI_TEXT = require('./ui-text');

const CALENDAR_BLOCK_FENCE = '```yandex-calendar';
const CALENDAR_BLOCK_PATTERN = /```yandex-calendar[\s\S]*?```\n?/;
const TEMPLATE_LINE_PATTERN = /\$\{[^}]*\}/;
const COMMENT_LINE_PATTERN = /^\s*#/;

const DEFAULT_TEMPLATE_LINES = [
    '- [ ] ${timeStart} - ${timeEnd}: ${summary}',
    '\tDescription: ${description}',
    '\tEvent link: ${url}',
    '\tCalendar: ${calendar}',
    '\t${dateStart} - ${dateEnd}'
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
    email: ''
}

class YandexCalendarIntegrationPlugin extends obsidian.Plugin {
    settings = null;
    secureSettings = null;
    dailyNotes = null;
    calendarClient = null;

    async onload() {
        console.log('Yandex Calendar plugin is starting...');
        this.initializePlugin();
    }

    async initializePlugin() {
        try {
            this.secureSettings = new SecureSettings(this);
            this.dailyNotes = new DailyNoteService(this.app);
            this.calendarClient = new YandexCalendarClient();
            await this.loadSettings();
            this.addSettingTab(new YandexCalendarIntegrationSettingTab(this.app, this));
            this.registerCommands();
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
                this.updateCalendarBlock(editor);
            }
        });

        this.addCommand({
            id: 'refresh-events-from-yandex-calendar',
            name: UI_TEXT.commands.refreshEvents,
            hotkeys: [{ modifiers: ['Mod', 'Shift'], key: 'E' }],
            editorCallback: (editor) => {
                this.updateCalendarBlock(editor);
            }
        });
    }

    async loadSettings() {
        this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData())
    }

    async saveSettings() {
        await this.saveData(this.settings)
    }

    async updateCalendarBlock(editor) {
        try {
            const templateLines = this.resolveTemplateLines(editor);
            const commentLines = this.resolveCommentLines(editor);
            const events = await this.getEvents();

            if (events === null) {
                this.replaceCalendarBlock(editor, this.renderCalendarBlock(templateLines, [], commentLines));
                return;
            }

            if (events.length === 0) {
                new Notice(UI_TEXT.notices.noEventsToday);
                return;
            }

            const sortedEvents = events.sort((a, b) => a.dateStart.getTime() - b.dateStart.getTime());
            const block = this.renderCalendarBlock(templateLines, sortedEvents, commentLines);
            this.replaceCalendarBlock(editor, block);
        } catch (error) {
            console.error('Failed to update calendar block:', error);
            new Notice(UI_TEXT.notices.updateFailed);
        }
    }

    resolveTemplateLines(editor) {
        const match = editor.getValue().match(CALENDAR_BLOCK_PATTERN);

        if (!match) {
            return DEFAULT_TEMPLATE_LINES.slice();
        }

        const body = match[0]
            .replace(/^```yandex-calendar\n?/, '')
            .replace(/```\n?$/, '');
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

        const body = match[0]
            .replace(/^```yandex-calendar\n?/, '')
            .replace(/```\n?$/, '');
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

    renderCalendarBlock(templateLines, events, commentLines = []) {
        const pattern = templateLines.join('\n');
        const eventsText = this.formatEventsByPattern(events, pattern).replace(/\n$/, '');
        const commentsText = commentLines.join('\n');
        const staticText = [commentsText, eventsText].filter(text => text.length > 0).join('\n');
        return `${CALENDAR_BLOCK_FENCE}\n${pattern}${staticText ? `\n${staticText}` : ''}\n\`\`\`\n`;
    }

    async getStoredPassword() {
        return this.secureSettings.hasStoredPassword()
            ? await this.secureSettings.getPassword()
            : null;
    }

    async getEvents() {
        const date = this.dailyNotes.getDateFromActiveFile();

        if (!date) {
            return null;
        }

        const email = this.settings.email;
        const password = await this.getStoredPassword();

        if (!email || !password) {
            new Notice(UI_TEXT.notices.credentialsNotConfigured);
            return [];
        }

        return await this.calendarClient.fetchEvents(email, password, date);
    }

    formatEventsByPattern(events, pattern) {
        let patternFormattedEvents = '';
        for (let event of events) {
            let formatText = event.formatByPatternEvent(pattern);
            patternFormattedEvents = patternFormattedEvents + formatText + '\n';
        }
        return patternFormattedEvents;
    }
}

module.exports = YandexCalendarIntegrationPlugin
