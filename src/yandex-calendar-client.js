'use strict';

const CalendarEventDto = require('./calendar-event-dto');

class YandexCalendarClient {
    async fetchEvents(calendars, date) {
        const { start, end } = this.buildDateRange(date);
        const events = [];
        const failures = [];

        for (const calendar of calendars) {
            try {
                const response = await requestUrl({ url: calendar.url });

                if (response.status >= 400) {
                    throw new Error(`Request returned HTTP ${response.status}`);
                }

                const dayEvents = this.parseCalendarEvents(response.text, calendar.name)
                    .filter(event => event.dateStart >= start && event.dateStart < end);
                events.push(...dayEvents);
            } catch (error) {
                console.error(`Failed to fetch events from calendar "${calendar.name}":`, error);
                failures.push(calendar.name);
            }
        }

        if (calendars.length > 0 && failures.length === calendars.length) {
            throw new Error('All calendars failed to respond');
        }

        return { events, failures };
    }

    buildDateRange(date) {
        const start = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0);
        const end = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1, 0, 0, 0, 0);

        return { start, end };
    }

    parseCalendarEvents(icsText, calendarName = '') {
        const events = [];
        const veventPattern = /BEGIN:VEVENT([\s\S]*?)END:VEVENT/g;
        let match;

        while ((match = veventPattern.exec(icsText)) !== null) {
            try {
                events.push(this.parseEvent(match[1], calendarName));
            } catch (error) {
                console.error('Error parsing event:', error);
            }
        }

        return events;
    }

    parseEvent(content, calendarName = '') {
        const lines = String(content).split('\n');
        const eventData = {};

        for (const line of lines) {
            const trimmed = line.trim();

            if (trimmed.startsWith('SUMMARY:')) {
                eventData.summary = trimmed.substring(8);
            } else if (trimmed.startsWith('DTSTART')) {
                eventData.dateStart = this.parseCalendarDate(trimmed.substring(trimmed.indexOf(':') + 1));
            } else if (trimmed.startsWith('DTEND')) {
                eventData.dateEnd = this.parseCalendarDate(trimmed.substring(trimmed.indexOf(':') + 1));
            } else if (trimmed.startsWith('DESCRIPTION:')) {
                eventData.description = trimmed.substring(12);
            } else if (trimmed.startsWith('URL:')) {
                eventData.url = trimmed.substring(4);
            }
        }

        return new CalendarEventDto(
            eventData.summary,
            eventData.dateStart,
            eventData.dateEnd,
            this.getTimeOnly(eventData.dateStart),
            this.getTimeOnly(eventData.dateEnd),
            eventData.description,
            eventData.url,
            calendarName
        );
    }

    getTimeOnly(dateString) {
        if (!dateString) return '';

        const date = new Date(dateString);
        return date.toLocaleTimeString('ru-RU', {
            hour: '2-digit',
            minute: '2-digit'
        });
    }

    parseCalendarDate(dateStr) {
        const [year, month, day, hour, minute, second] = [
            dateStr.substring(0, 4),
            dateStr.substring(4, 6),
            dateStr.substring(6, 8),
            dateStr.substring(9, 11) || '00',
            dateStr.substring(11, 13) || '00',
            dateStr.substring(13, 15) || '00'
        ];

        return new Date(
            parseInt(year),
            parseInt(month) - 1,
            parseInt(day),
            parseInt(hour),
            parseInt(minute),
            parseInt(second)
        );
    }
}

module.exports = YandexCalendarClient
