'use strict';

class SecureSettings {
    constructor(plugin) {
        this.plugin = plugin;
        this.secretId = 'yandex-calendar-integration-remastered-password';
        this.legacyStorageKey = 'yandex-calendar-yandex-calendar-integration-remastered';
    }

    get secretStorage() {
        return this.plugin.app.secretStorage ?? null;
    }

    async savePassword(password) {
        try {
            if (this.secretStorage) {
                await this.secretStorage.setSecret(this.secretId, password);
            } else if (this.plugin.app.saveLocalStorage) {
                await this.plugin.app.saveLocalStorage(this.legacyStorageKey, password);
            } else {
                return false;
            }
            return true;
        } catch (error) {
            console.error('Failed to save password:', error);
        }
        return false;
    }

    async getPassword() {
        try {
            if (this.secretStorage) {
                const secret = await this.secretStorage.getSecret(this.secretId);
                if (secret !== null) {
                    return secret;
                }

                const legacy = await this.plugin.app.loadLocalStorage(this.legacyStorageKey);
                if (legacy) {
                    await this.secretStorage.setSecret(this.secretId, legacy);
                    await this.plugin.app.saveLocalStorage(this.legacyStorageKey, null);
                    return legacy;
                }
                return null;
            }

            return await this.plugin.app.loadLocalStorage(this.legacyStorageKey);
        } catch (error) {
            console.error('Failed to load password:', error);
        }
        return null;
    }

    async hasStoredPassword() {
        return (await this.getPassword()) !== null;
    }

    async clearPassword() {
        try {
            if (this.secretStorage) {
                await this.secretStorage.setSecret(this.secretId, null);
            }
            if (this.plugin.app.saveLocalStorage) {
                await this.plugin.app.saveLocalStorage(this.legacyStorageKey, null);
            }
        } catch (error) {
            console.error('Failed to clear password:', error);
        }
    }
}

module.exports = SecureSettings
