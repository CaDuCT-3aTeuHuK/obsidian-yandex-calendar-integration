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
        insertFailed: 'Failed to insert event from Yandex Calendar',
        refreshFailed: 'Failed to refresh events from Yandex Calendar',
        noEventsToday: 'No events for today',
        dailyNotesPluginNotFound: 'Daily Notes plugin not found',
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
        clearPassword: 'Clear Password',
        patternName: 'Event task pattern',
        patternDesc: 'Enter a pattern for the event task',
        patternPlaceholder: 'Enter pattern'
    }
};

module.exports = UI_TEXT
