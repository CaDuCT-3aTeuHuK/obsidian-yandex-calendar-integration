'use strict';

const CalendarEventDto = require('./calendar-event-dto');
const UI_TEXT = require('./ui-text');

const CALDAV_ORIGIN = 'https://caldav.yandex.ru';

class YandexCalendarClient {
    async fetchEvents(email, password, date) {
        const calendars = await this.listCalendars(email, password);

        if (calendars.length === 0) {
            throw new Error('No user calendars found');
        }

        const { start, end } = this.buildDateRange(date);
        const events = [];

        for (const calendar of calendars) {
            try {
                const data = await this.makeRequest(
                    email, password, 'REPORT', calendar.href,
                    this.buildCalendarQuery(start, end), '1'
                );
                events.push(...this.parseCalendarEvents(data, calendar.name));
            } catch (error) {
                console.error(`Failed to fetch events from calendar "${calendar.name}":`, error);
            }
        }

        new Notice(UI_TEXT.notices.requestSuccess);
        console.log('Parsed events: ', events);
        return events;
    }

    async listCalendars(email, password) {
        const principal = await this.discoverPropertyHref(
            email, password, `${CALDAV_ORIGIN}/`, 'D:current-user-principal', '0'
        );
        const home = await this.discoverPropertyHref(
            email, password, principal, 'C:calendar-home-set', '0'
        );
        const data = await this.makeRequest(email, password, 'PROPFIND', home, this.buildCalendarListQuery(), '1');
        return this.parseCalendarList(data);
    }

    async discoverPropertyHref(email, password, url, propertyTag, depth) {
        const body = `<?xml version="1.0" encoding="utf-8" ?>
<D:propfind xmlns:D="DAV:" xmlns:C="urn:ietf:params:xml:ns:caldav">
    <D:prop>
        <${propertyTag}/>
    </D:prop>
</D:propfind>`;
        const data = await this.makeRequest(email, password, 'PROPFIND', url, body, depth);
        return this.parseHrefProperty(data, propertyTag);
    }

    parseHrefProperty(xmlText, propertyTag) {
        const propMatch = new RegExp(`<${propertyTag}>[\\s\\S]*?<D:href>([\\s\\S]*?)</D:href>`).exec(xmlText);

        if (!propMatch) {
            throw new Error(`CalDAV discovery failed: ${propertyTag} not found in response`);
        }

        return this.resolveHref(propMatch[1]);
    }

    resolveHref(href) {
        const trimmed = String(href).trim();

        if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) {
            return trimmed;
        }

        return CALDAV_ORIGIN + (trimmed.startsWith('/') ? trimmed : '/' + trimmed);
    }

    async makeRequest(email, password, method, url, body, depth = '1') {
        try {
            const response = await requestUrl({
                url,
                method,
                headers: {
                    'Authorization': `Basic ${btoa(`${email}:${password}`)}`,
                    'Content-Type': 'application/xml',
                    'Depth': depth
                },
                body
            });

            return response.text;
        } catch (error) {
            console.error('Yandex Calendar request failed: ', error);
            new Notice(UI_TEXT.notices.requestFailed(error.message));
            throw error;
        }
    }

    buildDateRange(date) {
        const start = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0);
        const end = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1, 0, 0, 0, 0);

        const formatDate = (dateToFormat) => dateToFormat
            .toISOString()
            .replace(/[-:]/g, '')
            .replace(/\.\d{3}/, '');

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

    buildCalendarListQuery() {
        return `<?xml version="1.0" encoding="utf-8" ?>
<D:propfind xmlns:D="DAV:" xmlns:C="urn:ietf:params:xml:ns:caldav">
    <D:prop>
        <D:displayname/>
        <D:resourcetype/>
        <D:current-user-privilege-set/>
    </D:prop>
</D:propfind>`;
    }

    parseCalendarList(xmlText) {
        const calendars = [];
        const responsePattern = /<D:response>([\s\S]*?)<\/D:response>/g;
        let match;

        while ((match = responsePattern.exec(xmlText)) !== null) {
            const block = match[1];

            if (!/<C:calendar\s*\/?>/.test(block)) {
                continue;
            }

            const privilegeSet = /<D:current-user-privilege-set>([\s\S]*?)<\/D:current-user-privilege-set>/.exec(block);
            const privileges = privilegeSet ? privilegeSet[1] : null;

            if (privileges && !this.hasWritePrivilege(privileges)) {
                continue;
            }

            const hrefMatch = /<D:href>([\s\S]*?)<\/D:href>/.exec(block);
            if (!hrefMatch) {
                continue;
            }

            const nameMatch = /<D:displayname>([\s\S]*?)<\/D:displayname>/.exec(block);

            calendars.push({
                href: this.resolveHref(hrefMatch[1]),
                name: nameMatch ? nameMatch[1].trim() : this.nameFromHref(hrefMatch[1])
            });
        }

        return calendars;
    }

    hasWritePrivilege(privilegesXml) {
        return /<D:(write|write-properties|write-content|bind|unbind|all)\s*\/?>/.test(privilegesXml);
    }

    nameFromHref(href) {
        const segments = String(href).split('/').filter(segment => segment.length > 0);
        const last = segments[segments.length - 1] || '';

        try {
            return decodeURIComponent(last);
        } catch (error) {
            return last;
        }
    }

    parseCalendarEvents(xmlText, calendarName = '') {
        const events = [];
        const calendarDataPattern = /<C:calendar-data>([\s\S]*?)<\/C:calendar-data>/g;
        let match;

        while ((match = calendarDataPattern.exec(xmlText)) !== null) {
            const veventPattern = /BEGIN:VEVENT([\s\S]*?)END:VEVENT/g;
            let veventMatch;

            while ((veventMatch = veventPattern.exec(match[1])) !== null) {
                try {
                    events.push(this.parseEvent(veventMatch[1], calendarName));
                } catch (error) {
                    console.error('Error parsing event:', error);
                }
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
