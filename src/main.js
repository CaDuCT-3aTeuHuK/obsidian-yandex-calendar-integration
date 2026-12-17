'use strict';

const obsidian = require('obsidian');
const DailyNoteService = require('./daily-note-service');
const YandexCalendarClient = require('./yandex-calendar-client');
const YandexCalendarIntegrationSettingTab = require('./settings-tab');
const SecureSettings = require('./secure-settings');

const DEFAULT_SETTINGS = {
    pattern: "- [ ] ${timeStart} - ${timeEnd}: ${summary}\n\tОписание: ${description}\n\tСсылка на событие: ${url}",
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
            new Notice('Failed to initialize Yandex Calendar plugin');
        }
    }

    registerCommands() {
        this.addCommand({
            id: 'insert-event-from-yandex-calendar-at-cursor',
            name: 'Вставить событие из Яндекс Календаря в позицию курсора',
            editorCallback: (editor) => {
                this.insertEvent(editor);
            }
        });

        this.addCommand({
            id: 'refresh-events-from-yandex-calendar',
            name: 'Обновить события из Яндекс Календаря',
            hotkeys: [{ modifiers: ['Mod', 'Shift'], key: 'E' }],
            editorCallback: (editor) => {
                this.refreshEvents(editor);
            }
        });
    }

    async loadSettings() {
        this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData())
    }

    async saveSettings() {
        await this.saveData(this.settings)
    }

    async insertEvent(editor) {
        try {
            const block = await this.buildCalendarBlock();

            if (block === null) {
                return;
            }

            const cursor = editor.getCursor();
            editor.replaceRange(block, cursor);
        } catch (error) {
            console.error('Failed to insert event:', error);
            new Notice('Failed to insert event from Yandex Calendar');
        }
    }

    async refreshEvents(editor) {
        try {
            const block = await this.buildCalendarBlock();

            if (block === null) {
                return;
            }

            this.replaceCalendarBlock(editor, block);
        } catch (error) {
            console.error('Failed to refresh events:', error);
            new Notice('Failed to refresh events from Yandex Calendar');
        }
    }

    async buildCalendarBlock() {
        if (!this.validateSecurityRequirements()) {
            return null;
        }

        const events = await this.getEvents();

        if (events.length === 0) {
            new Notice('Нет событий на сегодня');
            return null;
        }

        const sortedEvents = events.sort((a, b) => a.dateStart.getTime() - b.dateStart.getTime());
        return this.formatCalendarBlock(sortedEvents, this.settings.pattern);
    }

    replaceCalendarBlock(editor, block) {
        const match = editor.getValue().match(/```yandex-calendar[\s\S]*?```\n?/);

        if (!match) {
            const cursor = editor.getCursor();
            editor.replaceRange(block, cursor);
            return;
        }

        const from = editor.offsetToPos(match.index);
        const to = editor.offsetToPos(match.index + match[0].length);
        editor.replaceRange(block, from, to);
    }

    formatCalendarBlock(events, pattern) {
        return `\`\`\`yandex-calendar\n${this.formatEventsByPattern(events, pattern)}\`\`\`\n`;
    }

    validateSecurityRequirements() {
        if (!this.secureSettings.hasStoredPassword()) {
            new Notice('No password stored. Please save a password first.');
            return false;
        }
        return true;
    }

    async getStoredPassword() {
        return this.secureSettings.hasStoredPassword()
            ? await this.secureSettings.getPassword()
            : null;
    }

    async getEvents() {
        try {
            const email = this.settings.email;
            const password = await this.getStoredPassword();

            if (!email || !password) {
                new Notice('Email or password not configured');
                return [];
            }

            const date = this.dailyNotes.getDateFromActiveFile();

            if (!date) {
                return [];
            }

            return await this.calendarClient.fetchEvents(email, password, date);
        } catch (error) {
            console.error('Failed to get events:', error);
            return [];
        }
    }

    formatEventsByPattern(events, pattern) {
        let patternFormattedEvents = '';
        for (let event of events) {
            let formatText = event.formatByPatternEvent(pattern);
            patternFormattedEvents = patternFormattedEvents + formatText + '\n';
        }
        return this.unescapeTemplateLiterals(patternFormattedEvents);
    }

    unescapeTemplateLiterals(text) {
        return text.replace(/\\n/g, '\n')
            .replace(/\\t/g, '\t')
            .replace(/\\r/g, '\r');
    }
}

module.exports = YandexCalendarIntegrationPlugin
