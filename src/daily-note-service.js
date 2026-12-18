'use strict';

const UI_TEXT = require('./ui-text');

class DailyNoteService {
    constructor(app) {
        this.app = app;
    }

    getDateFromActiveFile(silent = false) {
        const activeFile = this.app.workspace.getActiveFile();
        const dailyNotes = this.getDailyNotesPlugin();

        if (!dailyNotes) {
            if (!silent) new Notice(UI_TEXT.notices.dailyNotesPluginNotFound);
            return null;
        }

        if (!activeFile) {
            if (!silent) new Notice(UI_TEXT.notices.noActiveNote);
            return null;
        }

        if (this.isDailyNotesTemplate(activeFile)) {
            return null;
        }

        if (typeof dailyNotes.getCurrentFileDateTimestamp === 'function') {
            const timestamp = dailyNotes.getCurrentFileDateTimestamp();

            if (timestamp === null || timestamp === undefined) {
                return null;
            }

            const date = new Date(timestamp);
            if (!silent) new Notice(UI_TEXT.notices.noteDate(date.toLocaleDateString('en-US')));
            return date;
        }

        if (typeof dailyNotes.getAllDailyNotes !== 'function') {
            if (!silent) new Notice(UI_TEXT.notices.dailyNotesApiUnsupported);
            return null;
        }

        const entry = Object.entries(dailyNotes.getAllDailyNotes())
            .find(([, file]) => file.path === activeFile.path);

        if (!entry) {
            return null;
        }

        const [dateString] = entry;
        const parsed = window.moment(dateString, dailyNotes.getFormat(), true);

        if (!parsed.isValid()) {
            if (!silent) new Notice(UI_TEXT.notices.noteDateUnknown);
            return null;
        }

        if (!silent) new Notice(UI_TEXT.notices.noteDate(parsed.toDate().toLocaleDateString('en-US')));
        return parsed.toDate();
    }

    getDailyNotesPlugin() {
        return this.app.internalPlugins?.getPluginById('daily-notes')?.instance ?? null;
    }

    isDailyNotesTemplate(file) {
        const templatePath = this.getDailyNotesPlugin()?.options?.template;
        return Boolean(templatePath && file && file.path === templatePath);
    }
}

module.exports = DailyNoteService
