'use strict';

class CalendarEventDto {
    constructor(summary, dateStart, dateEnd, timeStart, timeEnd, description, url) {
        this.summary = summary;
        this.dateStart = dateStart;
        this.dateEnd = dateEnd;
        this.timeStart = timeStart;
        this.timeEnd = timeEnd;
        this.description = description;
        this.url = url;
    }

    formatByPatternEvent(pattern) {
        return pattern.replace(/\${(.*?)}/g, (match, key) => {
            return this.hasOwnProperty(key) && this[key] ? this[key] : '';
        });
    }
}

module.exports = CalendarEventDto
