'use strict';

const obsidian = require('obsidian');
const UI_TEXT = require('./ui-text');

class YandexCalendarIntegrationSettingTab extends obsidian.PluginSettingTab {
    constructor(app, plugin) {
        super(app, plugin);
        this.plugin = plugin;
    }

    display() {
        const { containerEl } = this;

        containerEl.empty();
        this.renderUrlLabelSetting(containerEl);
        this.renderCalendarsSetting(containerEl);
    }

    renderUrlLabelSetting(containerEl) {
        new obsidian.Setting(containerEl)
            .setName(UI_TEXT.settings.urlLabelName)
            .setDesc(UI_TEXT.settings.urlLabelDesc)
            .addText(text => text
                .setPlaceholder(UI_TEXT.settings.urlLabelPlaceholder)
                .setValue(this.plugin.settings.urlLabel)
                .onChange(async (value) => {
                    this.plugin.settings.urlLabel = value;
                    await this.plugin.saveSettings();
                })
            );
    }

    renderCalendarsSetting(containerEl) {
        new obsidian.Setting(containerEl)
            .setName(UI_TEXT.settings.calendarsName)
            .setDesc(UI_TEXT.settings.calendarsDesc);

        this.plugin.settings.calendars.forEach((calendar, index) => {
            this.renderCalendarRow(containerEl, index);
        });

        new obsidian.Setting(containerEl)
            .addButton(button => button
                .setButtonText(UI_TEXT.settings.addCalendar)
                .setCta()
                .onClick(async () => {
                    this.plugin.settings.calendars.push({ name: '', url: '' });
                    await this.plugin.saveSettings();
                    this.display();
                })
            );
    }

    renderCalendarRow(containerEl, index) {
        new obsidian.Setting(containerEl)
            .addText(text => text
                .setPlaceholder(UI_TEXT.settings.calendarNamePlaceholder)
                .setValue(this.plugin.settings.calendars[index].name)
                .onChange(async (value) => {
                    this.plugin.settings.calendars[index].name = value;
                    await this.plugin.saveSettings();
                })
            )
            .addText(text => text
                .setPlaceholder(UI_TEXT.settings.calendarUrlPlaceholder)
                .setValue(this.plugin.settings.calendars[index].url)
                .onChange(async (value) => {
                    this.plugin.settings.calendars[index].url = value;
                    await this.plugin.saveSettings();
                })
            )
            .addButton(button => button
                .setButtonText(UI_TEXT.settings.removeCalendar)
                .onClick(async () => {
                    this.plugin.settings.calendars.splice(index, 1);
                    await this.plugin.saveSettings();
                    this.display();
                })
            );
    }
}

module.exports = YandexCalendarIntegrationSettingTab
