'use strict';

const UI_TEXT = require('./ui-text');

class DailyNoteService {
    constructor(app) {
        this.app = app;
    }

    getDateFromActiveFile() {
        const activeFile = this.app.workspace.getActiveFile();
        const dailyNotes = this.getDailyNotesPlugin();

        if (!dailyNotes) {
            new Notice(UI_TEXT.notices.dailyNotesPluginNotFound);
            return null;
        }

        if (!activeFile) {
            new Notice(UI_TEXT.notices.noActiveNote);
            return null;
        }

        if (typeof dailyNotes.getCurrentFileDateTimestamp === 'function') {
            const timestamp = dailyNotes.getCurrentFileDateTimestamp();

            if (timestamp === null || timestamp === undefined) {
                new Notice(UI_TEXT.notices.notADailyNote);
                return null;
            }

            const date = new Date(timestamp);
            new Notice(UI_TEXT.notices.noteDate(date.toLocaleDateString('en-US')));
            return date;
        }

        if (typeof dailyNotes.getAllDailyNotes !== 'function') {
            new Notice(UI_TEXT.notices.dailyNotesApiUnsupported);
            return null;
        }

        const entry = Object.entries(dailyNotes.getAllDailyNotes())
            .find(([, file]) => file.path === activeFile.path);

        if (!entry) {
            new Notice(UI_TEXT.notices.notADailyNote);
            return null;
        }

        const [dateString] = entry;
        const parsed = window.moment(dateString, dailyNotes.getFormat(), true);

        if (!parsed.isValid()) {
            new Notice(UI_TEXT.notices.noteDateUnknown);
            return null;
        }

        new Notice(UI_TEXT.notices.noteDate(parsed.toDate().toLocaleDateString('en-US')));
        return parsed.toDate();
    }

    getDailyNotesPlugin() {
        return this.app.internalPlugins?.getPluginById('daily-notes')?.instance ?? null;
    }
}

module.exports = DailyNoteService
