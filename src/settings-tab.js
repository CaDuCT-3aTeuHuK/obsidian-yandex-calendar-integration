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

        this.renderEmailSetting(containerEl);
        this.renderPasswordInput(containerEl);
        this.renderPatternSetting(containerEl);
    }

    renderEmailSetting(containerEl) {
        new obsidian.Setting(containerEl)
            .setName(UI_TEXT.settings.emailName)
            .setDesc(UI_TEXT.settings.emailDesc)
            .addText((text) => text
                .setPlaceholder(UI_TEXT.settings.emailPlaceholder)
                .setValue(this.plugin.settings.email)
                .onChange(async (value) => {
                    this.plugin.settings.email = value;
                    await this.plugin.saveSettings();
                })
            );
    }

    renderPasswordInput(containerEl) {
        const linkContainer = containerEl.createDiv();
        linkContainer.appendText(UI_TEXT.settings.passwordIntro);

        const linkElement = document.createElement('a');
        linkElement.href = 'https://id.yandex.ru/security/app-passwords';
        linkElement.textContent = UI_TEXT.settings.appPasswordLink;
        linkContainer.appendChild(linkElement);

        let password = '';

        new obsidian.Setting(containerEl)
            .setName(UI_TEXT.settings.passwordName)
            .setDesc(linkContainer)
            .addText(text => text
                .setPlaceholder(UI_TEXT.settings.passwordPlaceholder)
                .setValue('')
                .onChange((value) => password = value)
            )
            .addButton(button => button
                .setButtonText(UI_TEXT.settings.savePassword)
                .setCta()
                .onClick(async () => {
                    if (!password) {
                        new Notice(UI_TEXT.notices.passwordEmpty);
                        return;
                    }

                    await this.plugin.secureSettings.savePassword(password);
                    new Notice(UI_TEXT.notices.passwordSaved);
                    this.display();
                })
            ).addButton(button => button
                .setButtonText(UI_TEXT.settings.clearPassword)
                .setCta()
                .onClick(async () => {
                    this.plugin.secureSettings.clearPassword();
                    new Notice(UI_TEXT.notices.passwordCleared);
                    this.display();
                })
            );
    }

    renderPatternSetting(containerEl) {
        new obsidian.Setting(containerEl)
            .setName(UI_TEXT.settings.patternName)
            .setDesc(UI_TEXT.settings.patternDesc)
            .addText((text) => text
                .setPlaceholder(UI_TEXT.settings.patternPlaceholder)
                .setValue(this.plugin.settings.pattern)
                .onChange(async (value) => {
                    this.plugin.settings.pattern = value;
                    await this.plugin.saveSettings();
                })
            );
    }
}

module.exports = YandexCalendarIntegrationSettingTab
