'use strict';

const UI_TEXT = {
    commands: {
        insertEvent: 'Insert event template',
        refreshEvents: 'Refresh events'
    },
    notices: {
        pluginInitFailed: 'Failed to initialize Yandex Calendar Remastered plugin',
        credentialsNotConfigured: 'Email or password not configured',
        updateFailed: 'Failed to update the calendar block',
        noEventsToday: 'No events for today',
        noTemplateInBlock: 'No template lines (${...}) found in the yandex-calendar block, using the default pattern',
        dailyNotesPluginNotFound: 'Daily Notes plugin not found',
        dailyNotesApiUnsupported: 'Daily Notes plugin version is not supported',
        noActiveNote: 'No active note',
        noteDateUnknown: 'Could not determine the note date',
        requestSuccess: 'Yandex Calendar Remastered returned events successfully',
        passwordEmpty: 'Please enter a password',
        passwordSaved: 'Password saved securely!',
        passwordCleared: 'Password cleared',
        noteDate: (dateString) => `Note date: ${dateString}`,
        requestFailed: (message) => `Yandex Calendar Remastered request failed: ${message}`
    },
    settings: {
        emailName: 'Email',
        emailDesc: 'Enter the email address that is used for scheduling in the calendar',
        emailPlaceholder: 'Enter your email',
        passwordIntro: 'Enter your Yandex Calendar Remastered ',
        appPasswordLink: 'app password',
        passwordName: 'Password',
        passwordPlaceholder: 'Enter password',
        savePassword: 'Save Password',
        clearPassword: 'Clear Password'
    }
};

module.exports = UI_TEXT
