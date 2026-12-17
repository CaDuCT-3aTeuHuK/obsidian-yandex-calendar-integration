"use strict";
var __getOwnPropNames = Object.getOwnPropertyNames;
var __commonJS = (cb, mod) => function __require() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};

// src/ui-text.js
var require_ui_text = __commonJS({
  "src/ui-text.js"(exports2, module2) {
    "use strict";
    var UI_TEXT2 = {
      commands: {
        insertEvent: "Insert event from Yandex Calendar at cursor position",
        refreshEvents: "Refresh events from Yandex Calendar"
      },
      notices: {
        pluginInitFailed: "Failed to initialize Yandex Calendar plugin",
        noPasswordStored: "No password stored. Please save a password first.",
        credentialsNotConfigured: "Email or password not configured",
        insertFailed: "Failed to insert event from Yandex Calendar",
        refreshFailed: "Failed to refresh events from Yandex Calendar",
        noEventsToday: "No events for today",
        dailyNotesPluginNotFound: "Daily Notes plugin not found",
        noActiveNote: "No active note",
        notADailyNote: "This is not a daily note",
        noteDateUnknown: "Could not determine the note date",
        requestSuccess: "Yandex Calendar returned events successfully",
        passwordEmpty: "Please enter a password",
        passwordSaved: "Password saved securely!",
        passwordCleared: "Password cleared",
        noteDate: (dateString) => `Note date: ${dateString}`,
        requestFailed: (message) => `Yandex Calendar request failed: ${message}`
      },
      settings: {
        emailName: "Email",
        emailDesc: "Enter the email address that is used for scheduling in the calendar",
        emailPlaceholder: "Enter your email",
        passwordIntro: "Enter your Yandex Calendar ",
        appPasswordLink: "app password",
        passwordName: "Password",
        passwordPlaceholder: "Enter password",
        savePassword: "Save Password",
        clearPassword: "Clear Password",
        patternName: "Event task pattern",
        patternDesc: "Enter a pattern for the event task",
        patternPlaceholder: "Enter pattern"
      }
    };
    module2.exports = UI_TEXT2;
  }
});

// src/daily-note-service.js
var require_daily_note_service = __commonJS({
  "src/daily-note-service.js"(exports2, module2) {
    "use strict";
    var UI_TEXT2 = require_ui_text();
    var DailyNoteService2 = class {
      constructor(app) {
        this.app = app;
      }
      getDateFromActiveFile() {
        const activeFile = this.app.workspace.getActiveFile();
        const dailyNotes = this.getDailyNotesPlugin();
        if (!dailyNotes) {
          new Notice(UI_TEXT2.notices.dailyNotesPluginNotFound);
          return null;
        }
        if (!activeFile) {
          new Notice(UI_TEXT2.notices.noActiveNote);
          return null;
        }
        const entry = Object.entries(dailyNotes.getAllDailyNotes()).find(([, file]) => file.path === activeFile.path);
        if (!entry) {
          new Notice(UI_TEXT2.notices.notADailyNote);
          return null;
        }
        const [dateString] = entry;
        const parsed = window.moment(dateString, dailyNotes.getFormat(), true);
        if (!parsed.isValid()) {
          new Notice(UI_TEXT2.notices.noteDateUnknown);
          return null;
        }
        new Notice(UI_TEXT2.notices.noteDate(parsed.toDate().toLocaleDateString("en-US")));
        return parsed.toDate();
      }
      getDailyNotesPlugin() {
        return this.app.internalPlugins?.getPluginById("daily-notes")?.instance ?? null;
      }
    };
    module2.exports = DailyNoteService2;
  }
});

// src/calendar-event-dto.js
var require_calendar_event_dto = __commonJS({
  "src/calendar-event-dto.js"(exports2, module2) {
    "use strict";
    var CalendarEventDto = class {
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
          return this.hasOwnProperty(key) && this[key] ? this[key] : "";
        });
      }
    };
    module2.exports = CalendarEventDto;
  }
});

// src/yandex-calendar-client.js
var require_yandex_calendar_client = __commonJS({
  "src/yandex-calendar-client.js"(exports2, module2) {
    "use strict";
    var CalendarEventDto = require_calendar_event_dto();
    var UI_TEXT2 = require_ui_text();
    var YandexCalendarClient2 = class {
      async fetchEvents(email, password, date) {
        const { start, end } = this.buildDateRange(date);
        const data = await this.makeRequest(email, password, this.buildCalendarQuery(start, end));
        const events = this.parseCalendarEvents(data);
        console.log("Parsed events: ", events);
        return events;
      }
      async makeRequest(email, password, body) {
        try {
          const url = `https://caldav.yandex.ru/calendars/${email}/events-default`;
          const response = await requestUrl({
            url,
            method: "REPORT",
            headers: {
              "Authorization": `Basic ${btoa(`${email}:${password}`)}`,
              "Content-Type": "application/xml",
              "Depth": "1"
            },
            body
          });
          new Notice(UI_TEXT2.notices.requestSuccess);
          return response.text;
        } catch (error) {
          console.error("Yandex Calendar request failed: ", error);
          new Notice(UI_TEXT2.notices.requestFailed(error.message));
          throw error;
        }
      }
      buildDateRange(date) {
        const start = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0);
        const end = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1, 0, 0, 0, 0);
        const formatDate = (dateToFormat) => dateToFormat.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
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
        const xmlDoc = parser.parseFromString(xmlText, "text/xml");
        const responses = xmlDoc.getElementsByTagNameNS("DAV:", "response");
        return Array.from(responses).map((response) => {
          try {
            const calendarData = response.getElementsByTagNameNS("urn:ietf:params:xml:ns:caldav", "calendar-data")[0];
            if (!calendarData) return null;
            const icalText = calendarData.textContent;
            const veventMatch = icalText.match(/BEGIN:VEVENT([\s\S]*?)END:VEVENT/);
            return veventMatch ? this.parseEvent(veventMatch[1]) : null;
          } catch (error) {
            console.error("Error parsing event:", error);
            return null;
          }
        }).filter((event) => event !== null);
      }
      parseEvent(content) {
        const lines = String(content).split("\n");
        const eventData = {};
        for (const line of lines) {
          const trimmed = line.trim();
          if (trimmed.startsWith("SUMMARY:")) {
            eventData.summary = trimmed.substring(8);
          } else if (trimmed.startsWith("DTSTART;TZID=")) {
            eventData.dateStart = this.parseCalendarDate(trimmed.substring(trimmed.indexOf(":") + 1));
          } else if (trimmed.startsWith("DTEND;TZID=")) {
            eventData.dateEnd = this.parseCalendarDate(trimmed.substring(trimmed.indexOf(":") + 1));
          } else if (trimmed.startsWith("DESCRIPTION:")) {
            eventData.description = trimmed.substring(12);
          } else if (trimmed.startsWith("URL:")) {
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
        if (!dateString) return "";
        const date = new Date(dateString);
        return date.toLocaleTimeString("ru-RU", {
          hour: "2-digit",
          minute: "2-digit"
        });
      }
      parseCalendarDate(dateStr) {
        const [year, month, day, hour, minute, second] = [
          dateStr.substring(0, 4),
          dateStr.substring(4, 6),
          dateStr.substring(6, 8),
          dateStr.substring(9, 11) || "00",
          dateStr.substring(11, 13) || "00",
          dateStr.substring(13, 15) || "00"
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
    };
    module2.exports = YandexCalendarClient2;
  }
});

// src/settings-tab.js
var require_settings_tab = __commonJS({
  "src/settings-tab.js"(exports2, module2) {
    "use strict";
    var obsidian2 = require("obsidian");
    var UI_TEXT2 = require_ui_text();
    var YandexCalendarIntegrationSettingTab2 = class extends obsidian2.PluginSettingTab {
      constructor(app, plugin) {
        super(app, plugin);
        this.plugin = plugin;
      }
      display() {
        const { containerEl } = this;
        containerEl.empty();
        this.renderEmailSetting(containerEl);
        this.renderPasswordInput(containerEl);
        this.renderPatternSetting(containerEl);
      }
      renderEmailSetting(containerEl) {
        new obsidian2.Setting(containerEl).setName(UI_TEXT2.settings.emailName).setDesc(UI_TEXT2.settings.emailDesc).addText(
          (text) => text.setPlaceholder(UI_TEXT2.settings.emailPlaceholder).setValue(this.plugin.settings.email).onChange(async (value) => {
            this.plugin.settings.email = value;
            await this.plugin.saveSettings();
          })
        );
      }
      renderPasswordInput(containerEl) {
        const linkContainer = containerEl.createDiv();
        linkContainer.appendText(UI_TEXT2.settings.passwordIntro);
        const linkElement = document.createElement("a");
        linkElement.href = "https://id.yandex.ru/security/app-passwords";
        linkElement.textContent = UI_TEXT2.settings.appPasswordLink;
        linkContainer.appendChild(linkElement);
        let password = "";
        new obsidian2.Setting(containerEl).setName(UI_TEXT2.settings.passwordName).setDesc(linkContainer).addText(
          (text) => text.setPlaceholder(UI_TEXT2.settings.passwordPlaceholder).setValue("").onChange((value) => password = value)
        ).addButton(
          (button) => button.setButtonText(UI_TEXT2.settings.savePassword).setCta().onClick(async () => {
            if (!password) {
              new Notice(UI_TEXT2.notices.passwordEmpty);
              return;
            }
            await this.plugin.secureSettings.savePassword(password);
            new Notice(UI_TEXT2.notices.passwordSaved);
            this.display();
          })
        ).addButton(
          (button) => button.setButtonText(UI_TEXT2.settings.clearPassword).setCta().onClick(async () => {
            this.plugin.secureSettings.clearPassword();
            new Notice(UI_TEXT2.notices.passwordCleared);
            this.display();
          })
        );
      }
      renderPatternSetting(containerEl) {
        new obsidian2.Setting(containerEl).setName(UI_TEXT2.settings.patternName).setDesc(UI_TEXT2.settings.patternDesc).addText(
          (text) => text.setPlaceholder(UI_TEXT2.settings.patternPlaceholder).setValue(this.plugin.settings.pattern).onChange(async (value) => {
            this.plugin.settings.pattern = value;
            await this.plugin.saveSettings();
          })
        );
      }
    };
    module2.exports = YandexCalendarIntegrationSettingTab2;
  }
});

// src/secure-settings.js
var require_secure_settings = __commonJS({
  "src/secure-settings.js"(exports2, module2) {
    "use strict";
    var SecureSettings2 = class {
      constructor(plugin) {
        this.plugin = plugin;
        this.serviceId = `yandex-calendar-${plugin.manifest.id}`;
      }
      async savePassword(password) {
        try {
          if (this.plugin.app.saveLocalStorage) {
            await this.plugin.app.saveLocalStorage(this.serviceId, password);
            return true;
          }
        } catch (error) {
          console.error("Failed to save password:", error);
        }
        return false;
      }
      async getPassword() {
        try {
          if (this.plugin.app.loadLocalStorage) {
            return await this.plugin.app.loadLocalStorage(this.serviceId);
          }
        } catch (error) {
          console.error("Failed to load password:", error);
        }
        return null;
      }
      async hasStoredPassword() {
        return this.getPassword().then((pwd) => pwd !== null);
      }
      async clearPassword() {
        try {
          if (this.plugin.app.saveLocalStorage) {
            await this.plugin.app.saveLocalStorage(this.serviceId, null);
            console.log("Cleared password via saveLocalStorage(null)");
          }
        } catch (error) {
          console.error("Failed to clear password:", error);
        }
      }
    };
    module2.exports = SecureSettings2;
  }
});

// src/main.js
var obsidian = require("obsidian");
var DailyNoteService = require_daily_note_service();
var YandexCalendarClient = require_yandex_calendar_client();
var YandexCalendarIntegrationSettingTab = require_settings_tab();
var SecureSettings = require_secure_settings();
var UI_TEXT = require_ui_text();
var DEFAULT_SETTINGS = {
  pattern: "- [ ] ${timeStart} - ${timeEnd}: ${summary}\n	Description: ${description}\n	Event link: ${url}",
  email: ""
};
var YandexCalendarIntegrationPlugin = class extends obsidian.Plugin {
  settings = null;
  secureSettings = null;
  dailyNotes = null;
  calendarClient = null;
  async onload() {
    console.log("Yandex Calendar plugin is starting...");
    this.initializePlugin();
  }
  async initializePlugin() {
    try {
      this.secureSettings = new SecureSettings(this);
      this.dailyNotes = new DailyNoteService(this.app);
      this.calendarClient = new YandexCalendarClient();
      await this.loadSettings();
      this.addSettingTab(new YandexCalendarIntegrationSettingTab(this.app, this));
      this.registerCommands();
    } catch (error) {
      console.error("Failed to initialize plugin:", error);
      new Notice(UI_TEXT.notices.pluginInitFailed);
    }
  }
  registerCommands() {
    this.addCommand({
      id: "insert-event-from-yandex-calendar-at-cursor",
      name: UI_TEXT.commands.insertEvent,
      editorCallback: (editor) => {
        this.insertEvent(editor);
      }
    });
    this.addCommand({
      id: "refresh-events-from-yandex-calendar",
      name: UI_TEXT.commands.refreshEvents,
      hotkeys: [{ modifiers: ["Mod", "Shift"], key: "E" }],
      editorCallback: (editor) => {
        this.refreshEvents(editor);
      }
    });
  }
  async loadSettings() {
    this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
  }
  async saveSettings() {
    await this.saveData(this.settings);
  }
  async insertEvent(editor) {
    try {
      const block = await this.buildCalendarBlock();
      if (block === null) {
        return;
      }
      const cursor = editor.getCursor();
      editor.replaceRange(block, cursor);
    } catch (error) {
      console.error("Failed to insert event:", error);
      new Notice(UI_TEXT.notices.insertFailed);
    }
  }
  async refreshEvents(editor) {
    try {
      const block = await this.buildCalendarBlock();
      if (block === null) {
        return;
      }
      this.replaceCalendarBlock(editor, block);
    } catch (error) {
      console.error("Failed to refresh events:", error);
      new Notice(UI_TEXT.notices.refreshFailed);
    }
  }
  async buildCalendarBlock() {
    if (!this.validateSecurityRequirements()) {
      return null;
    }
    const events = await this.getEvents();
    if (events.length === 0) {
      new Notice(UI_TEXT.notices.noEventsToday);
      return null;
    }
    const sortedEvents = events.sort((a, b) => a.dateStart.getTime() - b.dateStart.getTime());
    return this.formatCalendarBlock(sortedEvents, this.settings.pattern);
  }
  replaceCalendarBlock(editor, block) {
    const match = editor.getValue().match(/```yandex-calendar[\s\S]*?```\n?/);
    if (!match) {
      const cursor = editor.getCursor();
      editor.replaceRange(block, cursor);
      return;
    }
    const from = editor.offsetToPos(match.index);
    const to = editor.offsetToPos(match.index + match[0].length);
    editor.replaceRange(block, from, to);
  }
  formatCalendarBlock(events, pattern) {
    return `\`\`\`yandex-calendar
${this.formatEventsByPattern(events, pattern)}\`\`\`
`;
  }
  validateSecurityRequirements() {
    if (!this.secureSettings.hasStoredPassword()) {
      new Notice(UI_TEXT.notices.noPasswordStored);
      return false;
    }
    return true;
  }
  async getStoredPassword() {
    return this.secureSettings.hasStoredPassword() ? await this.secureSettings.getPassword() : null;
  }
  async getEvents() {
    try {
      const email = this.settings.email;
      const password = await this.getStoredPassword();
      if (!email || !password) {
        new Notice(UI_TEXT.notices.credentialsNotConfigured);
        return [];
      }
      const date = this.dailyNotes.getDateFromActiveFile();
      if (!date) {
        return [];
      }
      return await this.calendarClient.fetchEvents(email, password, date);
    } catch (error) {
      console.error("Failed to get events:", error);
      return [];
    }
  }
  formatEventsByPattern(events, pattern) {
    let patternFormattedEvents = "";
    for (let event of events) {
      let formatText = event.formatByPatternEvent(pattern);
      patternFormattedEvents = patternFormattedEvents + formatText + "\n";
    }
    return this.unescapeTemplateLiterals(patternFormattedEvents);
  }
  unescapeTemplateLiterals(text) {
    return text.replace(/\\n/g, "\n").replace(/\\t/g, "	").replace(/\\r/g, "\r");
  }
};
module.exports = YandexCalendarIntegrationPlugin;
