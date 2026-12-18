'use strict';

const UI_TEXT = {
    commands: {
        insertEvent: 'Insert event template',
        refreshEvents: 'Update calendar'
    },
    notices: {
        pluginInitFailed: 'Failed to initialize Yandex Calendar Remastered plugin',
        updateFailed: 'Failed to update the calendar block',
        noEventsToday: 'No events for today',
        noCalendarBlock: 'No calendar block in this note',
        noCalendarsConfigured: 'No calendars configured. Add iCal export links in the plugin settings.',
        noTemplateInBlock: 'No template lines (${...}) found in the yandex-calendar block, using the default pattern',
        dailyNotesPluginNotFound: 'Daily Notes plugin not found',
        dailyNotesApiUnsupported: 'Daily Notes plugin version is not supported',
        noActiveNote: 'No active note',
        noteDateUnknown: 'Could not determine the note date'
    },
    settings: {
        calendarsName: 'Calendars',
        calendarsDesc: 'Add the iCal export links from Yandex Calendar (calendar settings → Export → iCal).',
        calendarNamePlaceholder: 'Calendar name',
        calendarUrlPlaceholder: 'https://calendar.yandex.ru/export/ics.xml?...',
        addCalendar: 'Add calendar',
        removeCalendar: 'Remove'
    }
};

module.exports = UI_TEXT
