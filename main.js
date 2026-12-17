"use strict";
var __getOwnPropNames = Object.getOwnPropertyNames;
var __commonJS = (cb, mod) => function __require() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};

// src/daily-note-service.js
var require_daily_note_service = __commonJS({
  "src/daily-note-service.js"(exports2, module2) {
    "use strict";
    var DailyNoteService2 = class {
      constructor(app) {
        this.app = app;
      }
      getDateFromActiveFile() {
        const activeFile = this.app.workspace.getActiveFile();
        const dailyNotes = this.getDailyNotesPlugin();
        if (!dailyNotes) {
          new Notice("\u041F\u043B\u0430\u0433\u0438\u043D Daily Notes \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D");
          return null;
        }
        if (!activeFile) {
          new Notice("\u041D\u0435\u0442 \u0430\u043A\u0442\u0438\u0432\u043D\u043E\u0439 \u0437\u0430\u043C\u0435\u0442\u043A\u0438");
          return null;
        }
        const entry = Object.entries(dailyNotes.getAllDailyNotes()).find(([, file]) => file.path === activeFile.path);
        if (!entry) {
          new Notice("\u042D\u0442\u043E \u043D\u0435 \u0435\u0436\u0435\u0434\u043D\u0435\u0432\u043D\u0430\u044F \u0437\u0430\u043C\u0435\u0442\u043A\u0430");
          return null;
        }
        const [dateString] = entry;
        const parsed = window.moment(dateString, dailyNotes.getFormat(), true);
        if (!parsed.isValid()) {
          new Notice("\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043E\u043F\u0440\u0435\u0434\u0435\u043B\u0438\u0442\u044C \u0434\u0430\u0442\u0443 \u0437\u0430\u043C\u0435\u0442\u043A\u0438");
          return null;
        }
        new Notice(`\u0414\u0430\u0442\u0430 \u0437\u0430\u043C\u0435\u0442\u043A\u0438: ${parsed.toDate().toLocaleDateString("ru-RU")}`);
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
          new Notice("\u042F\u043D\u0434\u0435\u043A\u0441 \u041A\u0430\u043B\u0435\u043D\u0434\u0430\u0440\u044C \u0443\u0441\u043F\u0435\u0448\u043D\u043E \u0432\u0435\u0440\u043D\u0443\u043B \u0441\u043E\u0431\u044B\u0442\u0438\u044F");
          return response.text;
        } catch (error) {
          console.error("\u0417\u0430\u043F\u0440\u043E\u0441 \u043A \u042F\u043D\u0434\u0435\u043A\u0441 \u041A\u0430\u043B\u0435\u043D\u0434\u0430\u0440\u044E \u0437\u0430\u0432\u0435\u0440\u0448\u0438\u043B\u0441\u044F \u043E\u0448\u0438\u0431\u043A\u043E\u0439: ", error);
          new Notice("\u0417\u0430\u043F\u0440\u043E\u0441 \u043A \u042F\u043D\u0434\u0435\u043A\u0441 \u041A\u0430\u043B\u0435\u043D\u0434\u0430\u0440\u044E \u0437\u0430\u0432\u0435\u0440\u0448\u0438\u043B\u0441\u044F \u043E\u0448\u0438\u0431\u043A\u043E\u0439: " + error.message);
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
        new obsidian2.Setting(containerEl).setName("Email").setDesc("Enter the email address that is used for scheduling in the calendar").addText(
          (text) => text.setPlaceholder("Enter your email").setValue(this.plugin.settings.email).onChange(async (value) => {
            this.plugin.settings.email = value;
            await this.plugin.saveSettings();
          })
        );
      }
      renderPasswordInput(containerEl) {
        const linkContainer = containerEl.createDiv();
        linkContainer.appendText("Enter your Yandex Calendar ");
        const linkElement = document.createElement("a");
        linkElement.href = "https://id.yandex.ru/security/app-passwords";
        linkElement.textContent = "app password";
        linkContainer.appendChild(linkElement);
        let password = "";
        new obsidian2.Setting(containerEl).setName("Password").setDesc(linkContainer).addText(
          (text) => text.setPlaceholder("Enter password").setValue("").onChange((value) => password = value)
        ).addButton(
          (button) => button.setButtonText("Save Password").setCta().onClick(async () => {
            if (!password) {
              new Notice("Please enter a password");
              return;
            }
            await this.plugin.secureSettings.savePassword(password);
            new Notice("Password saved securely!");
            this.display();
          })
        ).addButton(
          (button) => button.setButtonText("Clear Password").setCta().onClick(async () => {
            this.plugin.secureSettings.clearPassword();
            new Notice("Password cleared");
            this.display();
          })
        );
      }
      renderPatternSetting(containerEl) {
        new obsidian2.Setting(containerEl).setName("Event task pattern").setDesc("Enter a pattern for the event task").addText(
          (text) => text.setPlaceholder("Enter pattern").setValue(this.plugin.settings.pattern).onChange(async (value) => {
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
var DEFAULT_SETTINGS = {
  pattern: "- [ ] ${timeStart} - ${timeEnd}: ${summary}\n	\u041E\u043F\u0438\u0441\u0430\u043D\u0438\u0435: ${description}\n	\u0421\u0441\u044B\u043B\u043A\u0430 \u043D\u0430 \u0441\u043E\u0431\u044B\u0442\u0438\u0435: ${url}",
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
      new Notice("Failed to initialize Yandex Calendar plugin");
    }
  }
  registerCommands() {
    this.addCommand({
      id: "insert-event-from-yandex-calendar-at-cursor",
      name: "\u0412\u0441\u0442\u0430\u0432\u0438\u0442\u044C \u0441\u043E\u0431\u044B\u0442\u0438\u0435 \u0438\u0437 \u042F\u043D\u0434\u0435\u043A\u0441 \u041A\u0430\u043B\u0435\u043D\u0434\u0430\u0440\u044F \u0432 \u043F\u043E\u0437\u0438\u0446\u0438\u044E \u043A\u0443\u0440\u0441\u043E\u0440\u0430",
      editorCallback: (editor) => {
        this.insertEvent(editor);
      }
    });
    this.addCommand({
      id: "refresh-events-from-yandex-calendar",
      name: "\u041E\u0431\u043D\u043E\u0432\u0438\u0442\u044C \u0441\u043E\u0431\u044B\u0442\u0438\u044F \u0438\u0437 \u042F\u043D\u0434\u0435\u043A\u0441 \u041A\u0430\u043B\u0435\u043D\u0434\u0430\u0440\u044F",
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
      new Notice("Failed to insert event from Yandex Calendar");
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
      new Notice("Failed to refresh events from Yandex Calendar");
    }
  }
  async buildCalendarBlock() {
    if (!this.validateSecurityRequirements()) {
      return null;
    }
    const events = await this.getEvents();
    if (events.length === 0) {
      new Notice("\u041D\u0435\u0442 \u0441\u043E\u0431\u044B\u0442\u0438\u0439 \u043D\u0430 \u0441\u0435\u0433\u043E\u0434\u043D\u044F");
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
      new Notice("No password stored. Please save a password first.");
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
        new Notice("Email or password not configured");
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
