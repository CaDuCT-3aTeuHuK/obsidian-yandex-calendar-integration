'use strict';

class DailyNoteService {
    constructor(app) {
        this.app = app;
    }

    getDateFromActiveFile() {
        const activeFile = this.app.workspace.getActiveFile();
        const dailyNotes = this.getDailyNotesPlugin();

        if (!dailyNotes) {
            new Notice('Плагин Daily Notes не найден');
            return null;
        }

        if (!activeFile) {
            new Notice('Нет активной заметки');
            return null;
        }

        const entry = Object.entries(dailyNotes.getAllDailyNotes())
            .find(([, file]) => file.path === activeFile.path);

        if (!entry) {
            new Notice('Это не ежедневная заметка');
            return null;
        }

        const [dateString] = entry;
        const parsed = window.moment(dateString, dailyNotes.getFormat(), true);

        if (!parsed.isValid()) {
            new Notice('Не удалось определить дату заметки');
            return null;
        }

        new Notice(`Дата заметки: ${parsed.toDate().toLocaleDateString('ru-RU')}`);
        return parsed.toDate();
    }

    getDailyNotesPlugin() {
        return this.app.internalPlugins?.getPluginById('daily-notes')?.instance ?? null;
    }
}

module.exports = DailyNoteService
