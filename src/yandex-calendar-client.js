'use strict';

const CalendarEventDto = require('./calendar-event-dto');

class YandexCalendarClient {
    async fetchEvents(email, password, date) {
        const { start, end } = this.buildDateRange(date);
        const data = await this.makeRequest(email, password, this.buildCalendarQuery(start, end));
        const events = this.parseCalendarEvents(data);
        console.log('Parsed events: ', events);
        return events;
    }

    async makeRequest(email, password, body) {
        try {
            const url = `https://caldav.yandex.ru/calendars/${email}/events-default`;
            const response = await requestUrl({
                url,
                method: 'REPORT',
                headers: {
                    'Authorization': `Basic ${btoa(`${email}:${password}`)}`,
                    'Content-Type': 'application/xml',
                    'Depth': '1'
                },
                body
            });

            new Notice('Яндекс Календарь успешно вернул события');
            return response.text;
        } catch (error) {
            console.error('Запрос к Яндекс Календарю завершился ошибкой: ', error);
            new Notice('Запрос к Яндекс Календарю завершился ошибкой: ' + error.message);
            throw error;
        }
    }

    buildDateRange(date) {
        const start = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0);
        const end = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1, 0, 0, 0, 0);

        const formatDate = (dateToFormat) => {
            const year = dateToFormat.getUTCFullYear();
            const month = String(dateToFormat.getUTCMonth() + 1).padStart(2, '0');
            const day = String(dateToFormat.getUTCDate()).padStart(2, '0');
            const hours = String(dateToFormat.getUTCHours()).padStart(2, '0');
            const minutes = String(dateToFormat.getUTCMinutes()).padStart(2, '0');
            const seconds = String(dateToFormat.getUTCSeconds()).padStart(2, '0');

            return `${year}${month}${day}T${hours}${minutes}${seconds}Z`;
        };

        return {
            start: formatDate(start),
            end: formatDate(end)
        };
    }

    buildCalendarQuery(start, end) {
        return `<?xml version="1.0" encoding="utf-8" ?>
<C:calendar-query xmlns:D="DAV:" xmlns:C="urn:ietf:params:xml:ns:caldav">
    <D:prop>
        <D:getetag/>
        <C:calendar-data>
            <C:comp name="VCALENDAR">
                <C:comp name="VEVENT">
                    <C:prop name="SUMMARY"/>
                    <C:prop name="DTSTART"/>
                    <C:prop name="DTEND"/>
                    <C:prop name="DESCRIPTION"/>
                    <C:prop name="URL"/>
                </C:comp>
                <C:comp name="VTIMEZONE"/></C:comp>
        </C:calendar-data>
    </D:prop>
    <C:filter>
        <C:comp-filter name="VCALENDAR">
            <C:comp-filter name="VEVENT">
                <C:time-range start="${start}" end="${end}"/>
            </C:comp-filter>
        </C:comp-filter>
    </C:filter>
</C:calendar-query>`;
    }

    parseCalendarEvents(xmlText) {
        const parser = new DOMParser();
        const xmlDoc = parser.parseFromString(xmlText, 'text/xml');
        const responses = xmlDoc.getElementsByTagNameNS('DAV:', 'response');

        return Array.from(responses).map(response => {
            try {
                const calendarData = response.getElementsByTagNameNS('urn:ietf:params:xml:ns:caldav', 'calendar-data')[0];
                if (!calendarData) return null;

                const icalText = calendarData.textContent;
                const veventMatch = icalText.match(/BEGIN:VEVENT([\s\S]*?)END:VEVENT/);

                return veventMatch ? this.parseEvent(veventMatch[1]) : null;
            } catch (error) {
                console.error('Error parsing event:', error);
                return null;
            }
        }).filter(event => event !== null);
    }

    parseEvent(content) {
        const lines = String(content).split('\n');
        const eventData = {};

        for (const line of lines) {
            const trimmed = line.trim();

            if (trimmed.startsWith('SUMMARY:')) {
                eventData.summary = trimmed.substring(8);
            } else if (trimmed.startsWith('DTSTART;TZID=')) {
                eventData.dateStart = this.parseCalendarDate(trimmed.substring(trimmed.indexOf(':') + 1));
            } else if (trimmed.startsWith('DTEND;TZID=')) {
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
            eventData.url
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
