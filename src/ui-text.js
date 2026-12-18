'use strict';

const UI_TEXT = {
    commands: {
        insertEvent: 'Insert event from Yandex Calendar at cursor position',
        refreshEvents: 'Refresh events from Yandex Calendar'
    },
    notices: {
        pluginInitFailed: 'Failed to initialize Yandex Calendar plugin',
        noPasswordStored: 'No password stored. Please save a password first.',
        credentialsNotConfigured: 'Email or password not configured',
        updateFailed: 'Failed to update the calendar block',
        noEventsToday: 'No events for today',
        noTemplateInBlock: 'No template lines (${...}) found in the yandex-calendar block, using the default pattern',
        dailyNotesPluginNotFound: 'Daily Notes plugin not found',
        dailyNotesApiUnsupported: 'Daily Notes plugin version is not supported',
        noActiveNote: 'No active note',
        notADailyNote: 'This is not a daily note',
        noteDateUnknown: 'Could not determine the note date',
        requestSuccess: 'Yandex Calendar returned events successfully',
        passwordEmpty: 'Please enter a password',
        passwordSaved: 'Password saved securely!',
        passwordCleared: 'Password cleared',
        noteDate: (dateString) => `Note date: ${dateString}`,
        requestFailed: (message) => `Yandex Calendar request failed: ${message}`
    },
    settings: {
        emailName: 'Email',
        emailDesc: 'Enter the email address that is used for scheduling in the calendar',
        emailPlaceholder: 'Enter your email',
        passwordIntro: 'Enter your Yandex Calendar ',
        appPasswordLink: 'app password',
        passwordName: 'Password',
        passwordPlaceholder: 'Enter password',
        savePassword: 'Save Password',
        clearPassword: 'Clear Password'
    }
};

module.exports = UI_TEXT
