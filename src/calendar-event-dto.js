'use strict';

class CalendarEventDto {
    constructor(summary, dateStart, dateEnd, timeStart, timeEnd, description, url, calendar = '') {
        this.summary = summary;
        this.dateStart = dateStart;
        this.dateEnd = dateEnd;
        this.timeStart = timeStart;
        this.timeEnd = timeEnd;
        this.description = description;
        this.url = url;
        this.calendar = calendar;
    }

    formatByPatternEvent(pattern, urlLabel = 'link') {
        return pattern.replace(/\${(.*?)}/g, (match, key) => {
            if (key === 'url') {
                return this.url ? `[${urlLabel}](${this.url})` : '';
            }
            return this.hasOwnProperty(key) && this[key] ? this[key] : '';
        });
    }
}

module.exports = CalendarEventDto
