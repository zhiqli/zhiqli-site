"use strict";

(function () {
    const dashboard = document.querySelector("[data-running-dashboard]");
    if (!dashboard) return;

    const sourceUrl = dashboard.dataset.sourceUrl;
    const sourceUrls = [...new Set([
        sourceUrl,
        "https://zhiqli.github.io/running_page/activities.json",
        "https://zhiqli.github.io/running_page/static/activities.json",
        "https://zhiqli.github.io/running_page/src/static/activities.json",
        "https://raw.githubusercontent.com/zhiqli/running_page/main/src/static/activities.json",
        "https://raw.githubusercontent.com/zhiqli/running_page/master/src/static/activities.json",
    ].filter(Boolean))];

    const $ = (selector) => dashboard.querySelector(selector);
    const sports = {
        all: "全部",
        run: "跑步",
        ride: "骑行",
        hike: "徒步",
        walk: "步行",
        soccer: "足球",
        swim: "游泳",
        strength: "力量训练",
        other: "其他运动",
    };
    const sportByType = new Map(Object.entries({
        run: "run", running: "run", trackrun: "run", trackrunning: "run",
        trailrun: "run", trailrunning: "run", treadmillrunning: "run",
        virtualrun: "run", indoorrunning: "run", ultrarun: "run",
        ride: "ride", cycling: "ride", roadbiking: "ride", mountainbiking: "ride",
        mountainbikeride: "ride", indoorcycling: "ride", virtualride: "ride",
        ebikeride: "ride", gravelcycling: "ride", gravelride: "ride", ebikefitness: "ride",
        hike: "hike", hiking: "hike", walk: "walk", walking: "walk",
        speedwalking: "walk", indoorwalking: "walk",
        soccer: "soccer", football: "soccer",
        swim: "swim", swimming: "swim", lapswimming: "swim", openwaterswimming: "swim",
        strengthtraining: "strength", strength: "strength", weighttraining: "strength",
    }));
    const distanceSports = new Set(["run", "ride", "hike", "walk"]);
    const tablePageSize = 12;
    let renderedActivities = [];
    let visibleActivityCount = tablePageSize;

    const setText = (selector, value) => {
        const el = $(selector);
        if (el) el.textContent = value;
    };

    const formatKm = (value) => `${value.toLocaleString(undefined, { maximumFractionDigits: 1 })} km`;
    const formatCount = (value) => `${value.toLocaleString()} 次`;
    const pad = (n) => String(n).padStart(2, "0");
    const escapeHtml = (value) => String(value).replace(/[&<>"]/g, (char) => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;",
    })[char]);

    function parseDate(activity) {
        const raw = activity.start_date_local || activity.start_date || activity.date || activity.begin_datetime;
        const date = raw ? new Date(String(raw).replace(" ", "T")) : null;
        return date && !Number.isNaN(date.getTime()) ? date : null;
    }

    function parseSeconds(value) {
        if (typeof value === "number") return value;
        if (!value) return 0;
        const text = String(value);
        const match = text.match(/(\d{1,2}):(\d{2}):(\d{2})(?:\.\d+)?$/);
        if (match) return Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]);
        const asNumber = Number(text);
        return Number.isFinite(asNumber) ? asNumber : 0;
    }

    function normalizeDistance(value, inMeters) {
        const distance = Number(value || 0);
        if (!Number.isFinite(distance)) return 0;
        return inMeters || distance > 300 ? distance / 1000 : distance;
    }

    function normalizeActivity(activity) {
        const date = parseDate(activity);
        const distance = activity.distance ?? activity.total_distance;
        const distanceKm = normalizeDistance(distance ?? activity.dis, distance != null);
        const seconds = parseSeconds(activity.moving_time || activity.elapsed_time || activity.duration);
        const type = activity.sport_type || activity.type || activity.activity_type || "";
        const typeKey = String(type).toLowerCase().replace(/[^a-z0-9]/g, "");
        const sport = sportByType.get(typeKey) || "other";
        return {
            name: activity.name || activity.title || sports[sport],
            date,
            distanceKm: Math.max(0, distanceKm),
            seconds: Math.max(0, seconds),
            sport,
            sportLabel: sport === "other" && type ? type : sports[sport],
        };
    }

    function formatDuration(seconds) {
        if (!seconds) return "--";
        const hours = Math.floor(seconds / 3600);
        const minutes = Math.floor((seconds % 3600) / 60);
        const secs = Math.floor(seconds % 60);
        return hours ? `${hours}:${pad(minutes)}:${pad(secs)}` : `${minutes}:${pad(secs)}`;
    }

    function formatTotalDuration(seconds) {
        if (!seconds) return "—";
        const hours = Math.floor(seconds / 3600);
        const minutes = Math.floor(seconds / 60) % 60;
        if (hours) return `${hours} 小时 ${minutes} 分`;
        return minutes ? `${minutes} 分` : `${Math.floor(seconds)} 秒`;
    }

    function formatPace(seconds) {
        if (!seconds) return "--";
        const rounded = Math.round(seconds);
        return `${Math.floor(rounded / 60)}'${pad(rounded % 60)}" /km`;
    }

    function formatRate(sport, distance, seconds) {
        if (!distance || !seconds) return "--";
        if (sport === "ride") return `${(distance * 3600 / seconds).toFixed(1)} km/h`;
        return distanceSports.has(sport) ? formatPace(seconds / distance) : "--";
    }

    function dayKey(date) {
        return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
    }

    function monthKey(date) {
        return `${date.getFullYear()}-${pad(date.getMonth() + 1)}`;
    }

    function sportSegments(counts) {
        return Object.keys(sports).filter((sport) => counts.has(sport)).map((sport) =>
            `<span class="running-sport-segment" data-sport="${sport}" style="--sport-count:${counts.get(sport)}"></span>`
        ).join("");
    }

    const weekdays = ["日", "一", "二", "三", "四", "五", "六"];
    const months = ["1月", "2月", "3月", "4月", "5月", "6月", "7月", "8月", "9月", "10月", "11月", "12月"];

    function renderCalendars(activities, yearTotals, byDistance, showSports) {
        const target = $("[data-running-calendar]");
        const years = [...yearTotals.keys()].sort((a, b) => b - a);
        const maxYearTotal = Math.max(...yearTotals.values(), 1);
        const calendars = years.map((year) => {
            const yearActivities = activities.filter(({ date }) => date?.getFullYear() === year);
            return renderYearCalendar(yearActivities, year, yearTotals.get(year), maxYearTotal, byDistance, showSports);
        });
        target.innerHTML = calendars.map(({ html }) => html).join("");
        [...target.children].forEach((panel, index) => setupCalendar(panel, calendars[index]));
    }

    function renderYearCalendar(activities, year, yearTotal, maxYearTotal, byDistance, showSports) {
        const daily = new Map();
        const yearlySports = new Map();
        for (const activity of activities) {
            const key = dayKey(activity.date);
            const day = daily.get(key) || { activities: [], distance: 0, sports: new Map() };
            day.activities.push(activity);
            day.distance += activity.distanceKm;
            if (showSports) {
                const { sport } = activity;
                day.sports.set(sport, (day.sports.get(sport) || 0) + 1);
                yearlySports.set(sport, (yearlySports.get(sport) || 0) + 1);
            }
            daily.set(key, day);
        }

        const start = new Date(year, 0, 1);
        const leading = start.getDay();
        const latest = activities[0].date;
        const latestDay = dayKey(latest);
        const maxDistance = Math.max(...Array.from(daily.values(), (day) => day.distance), 1);
        const cells = Array(leading).fill('<span class="calendar-cell calendar-empty"></span>');
        const monthLabels = [];
        const unit = byDistance ? formatKm : formatCount;

        function renderDay(date, monthly = false) {
            const key = dayKey(date);
            const day = daily.get(key);
            const number = monthly ? `<span class="running-day-number">${date.getDate()}</span>` : "";
            if (!day) return `<span class="calendar-cell level-0">${number}</span>`;

            const count = day.activities.length;
            const level = byDistance ? Math.max(1, Math.ceil(day.distance / maxDistance * 4)) : Math.min(count, 4);
            const breakdown = [...day.sports].map(([sport, total]) => `${sports[sport]} ${formatCount(total)}`);
            const details = [key, formatCount(count), ...(byDistance ? [formatKm(day.distance)] : breakdown)].join(" · ");
            const segments = showSports ? sportSegments(day.sports) : "";
            const tabIndex = monthly || key === latestDay ? 0 : -1;
            return `<button type="button" tabindex="${tabIndex}" class="calendar-cell level-${level} has-run" data-day="${key}" data-details="${details}" aria-label="${details}" aria-pressed="false">${segments}${number}</button>`;
        }

        for (let date = new Date(start); date.getFullYear() === year; date.setDate(date.getDate() + 1)) {
            if (date.getDate() === 1) {
                monthLabels.push(`<span style="grid-column:${Math.floor(cells.length / 7) + 1}">${months[date.getMonth()]}</span>`);
            }
            cells.push(renderDay(date));
        }

        const yearWidth = (yearTotal / maxYearTotal * 100).toFixed(2);
        const totalWeeks = Math.ceil(cells.length / 7);
        const html = `
            <div class="running-calendar-year">
                <div class="running-calendar-year-label">
                    <span>${year}</span>
                    <em aria-hidden="true"><i style="width:${yearWidth}%">${sportSegments(yearlySports)}</i></em>
                    <strong>${unit(yearTotal)}</strong>
                </div>
                <div class="running-calendar-wrap">
                    <div class="running-calendar-weekdays" aria-hidden="true">
                        <span>一</span><span>三</span><span>五</span>
                    </div>
                    <div class="running-calendar-body" style="--running-weeks:${totalWeeks}">
                        <div class="running-calendar-months" aria-hidden="true">${monthLabels.join("")}</div>
                        <div class="running-calendar" role="group" aria-label="${year} 年活动，使用方向键切换日期">${cells.join("")}</div>
                    </div>
                </div>
                <div class="running-month-calendar">
                    <div class="running-month-heading">
                        <button type="button" data-month-step="-1">上月</button>
                        <strong data-running-month-title aria-live="polite"></strong>
                        <button type="button" data-month-step="1">下月</button>
                    </div>
                    <div class="running-month-grid">
                        ${weekdays.map((day) => `<span class="running-month-weekday" aria-hidden="true">${day}</span>`).join("")}
                        <div class="running-month-days" data-running-month-days></div>
                    </div>
                </div>
                <div class="running-day-details" data-running-day-details aria-live="polite"></div>
            </div>
        `;
        return { html, daily, renderDay, latest };
    }

    function setupCalendar(panel, { daily, renderDay, latest }) {
        const details = panel.querySelector("[data-running-day-details]");
        const monthDays = panel.querySelector("[data-running-month-days]");
        const monthTitle = panel.querySelector("[data-running-month-title]");
        const monthControls = [...panel.querySelectorAll("[data-month-step]")];
        const annual = panel.querySelector(".running-calendar");
        const annualDays = [...annual.querySelectorAll("[data-day]")];
        const year = latest.getFullYear();
        let month = latest.getMonth();
        let selectedDay;

        function renderMonth() {
            const start = new Date(year, month, 1);
            const cells = Array(start.getDay()).fill("<span></span>");
            for (const date = start; date.getMonth() === month; date.setDate(date.getDate() + 1)) {
                cells.push(renderDay(date, true));
            }
            monthDays.innerHTML = cells.join("");
            monthTitle.textContent = `${year} 年 ${months[month]}`;
            monthControls[0].disabled = month === 0;
            monthControls[1].disabled = month === 11;
            if (selectedDay) monthDays.querySelector(`[data-day="${selectedDay}"]`)?.setAttribute("aria-pressed", "true");
        }

        function selectDay(day) {
            selectedDay = day;
            panel.querySelectorAll('[data-day][aria-pressed="true"]').forEach((button) => button.setAttribute("aria-pressed", "false"));
            panel.querySelectorAll(`[data-day="${day}"]`).forEach((button) => button.setAttribute("aria-pressed", "true"));
            const { activities } = daily.get(day);
            const rows = activities.map((activity) => `
                <li>
                    <span class="running-sport-tag" data-sport="${activity.sport}">${escapeHtml(activity.sportLabel)}</span>
                    <span>${escapeHtml(activity.name)}</span>
                    <small>${[activity.distanceKm && formatKm(activity.distanceKm), activity.seconds && formatDuration(activity.seconds)].filter(Boolean).join(" · ")}</small>
                </li>
            `).join("");
            details.innerHTML = `<p><strong>${day}</strong> · ${formatCount(activities.length)}</p><ul>${rows}</ul>`;
        }

        panel.addEventListener("click", (event) => {
            const button = event.target.closest("button");
            if (button?.dataset.day) {
                selectDay(button.dataset.day);
            } else if (button?.dataset.monthStep) {
                month += Number(button.dataset.monthStep);
                renderMonth();
                if (button.disabled) monthControls.find((control) => !control.disabled).focus();
            }
        });

        annual.addEventListener("focusin", (event) => {
            annual.querySelector('[tabindex="0"]')?.setAttribute("tabindex", "-1");
            event.target.tabIndex = 0;
        });
        annual.addEventListener("keydown", (event) => {
            const offset = { ArrowUp: -1, ArrowDown: 1, ArrowLeft: -7, ArrowRight: 7 }[event.key];
            if (!offset && event.key !== "Home" && event.key !== "End") return;
            event.preventDefault();
            if (event.key === "Home" || event.key === "End") {
                annualDays[event.key === "Home" ? 0 : annualDays.length - 1].focus();
                return;
            }
            const date = new Date(`${event.target.dataset.day}T00:00:00`);
            date.setDate(date.getDate() + offset);
            const key = dayKey(date);
            const orderedDays = offset > 0 ? annualDays : [...annualDays].reverse();
            const target = orderedDays.find(({ dataset }) => offset > 0 ? dataset.day >= key : dataset.day <= key);
            target?.focus();
        });

        renderMonth();
    }

    function renderTable() {
        const target = $("[data-running-table]");
        const more = $("[data-running-load-more]");
        if (!target) return;
        const visible = renderedActivities.slice(0, visibleActivityCount);
        target.innerHTML = visible.map((activity) => `
            <tr>
                <td>${activity.date ? dayKey(activity.date) : "--"}</td>
                <td>${escapeHtml(activity.name)}</td>
                <td><span class="running-sport-tag" data-sport="${activity.sport}">${escapeHtml(activity.sportLabel)}</span></td>
                <td>${activity.distanceKm ? formatKm(activity.distanceKm) : "—"}</td>
                <td>${formatDuration(activity.seconds)}</td>
                <td>${formatRate(activity.sport, activity.distanceKm, activity.seconds)}</td>
            </tr>
        `).join("");

        setText("[data-running-recent-count]", `${visible.length} / ${renderedActivities.length}`);
        if (more) {
            const hasMore = visibleActivityCount < renderedActivities.length;
            more.hidden = !hasMore;
            more.textContent = hasMore ? `加载更多（${renderedActivities.length - visibleActivityCount}）` : "已全部加载";
        }
    }

    function renderView(activities, sport) {
        renderedActivities = sport === "all" ? activities : activities.filter((activity) => activity.sport === sport);
        visibleActivityCount = tablePageSize;
        const byDistance = distanceSports.has(sport);
        const unit = byDistance ? formatKm : formatCount;
        const now = new Date();
        const yearTotals = new Map();
        let total = 0;
        let monthTotal = 0;
        let totalSeconds = 0;
        let rateDistance = 0;
        let rateSeconds = 0;

        renderedActivities.forEach((activity) => {
            const value = byDistance ? activity.distanceKm : 1;
            total += value;
            totalSeconds += activity.seconds;
            if (byDistance && activity.distanceKm > 0 && activity.seconds > 0) {
                rateDistance += activity.distanceKm;
                rateSeconds += activity.seconds;
            }
            if (!activity.date) return;
            const year = activity.date.getFullYear();
            yearTotals.set(year, (yearTotals.get(year) || 0) + value);
            if (monthKey(activity.date) === monthKey(now)) monthTotal += value;
        });

        setText('[data-running-label="total"]', byDistance ? "总里程" : "总次数");
        setText('[data-running-label="year"]', byDistance ? "今年里程" : "今年次数");
        setText('[data-running-label="month"]', byDistance ? "本月里程" : "本月次数");
        setText('[data-running-label="pace"]', byDistance ? (sport === "ride" ? "平均速度" : "平均配速") : "运动时长");
        setText("[data-running-total]", unit(total));
        setText("[data-running-year]", unit(yearTotals.get(now.getFullYear()) || 0));
        setText("[data-running-month]", unit(monthTotal));
        setText("[data-running-pace]", byDistance ? formatRate(sport, rateDistance, rateSeconds) : formatTotalDuration(totalSeconds));

        dashboard.dataset.sport = sport;
        renderCalendars(renderedActivities, yearTotals, byDistance, sport === "all");
        renderTable();
    }

    function render(raw) {
        const list = Array.isArray(raw) ? raw : raw.activities || raw.runs || raw.data || [];
        const activities = list
            .map(normalizeActivity)
            .filter((activity) => activity.date || activity.distanceKm > 0 || activity.seconds > 0)
            .sort((a, b) => (b.date || 0) - (a.date || 0));

        if (!activities.length) throw new Error("activities.json 中没有可用运动记录");
        const counts = new Map([["all", activities.length]]);
        activities.forEach(({ sport }) => counts.set(sport, (counts.get(sport) || 0) + 1));

        const filters = $("[data-running-sports]");
        filters.innerHTML = Object.entries(sports).filter(([sport]) => counts.has(sport)).map(([sport, label]) => `
            <button type="button" data-sport="${sport}" aria-pressed="${sport === "all"}">
                ${label}<span>${counts.get(sport).toLocaleString()}</span>
            </button>
        `).join("");
        filters.hidden = false;
        filters.addEventListener("click", (event) => {
            const button = event.target.closest("button[data-sport]");
            if (!button || button.getAttribute("aria-pressed") === "true") return;
            filters.querySelector('[aria-pressed="true"]').setAttribute("aria-pressed", "false");
            button.setAttribute("aria-pressed", "true");
            renderView(activities, button.dataset.sport);
        });

        $("[data-running-load-more]").addEventListener("click", () => {
            visibleActivityCount += tablePageSize;
            renderTable();
        });
        renderView(activities, "all");
        return activities.find(({ date }) => date)?.date;
    }

    async function load() {
        for (const url of sourceUrls) {
            try {
                const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(4500) });
                if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
                const data = await response.json();
                const latest = render(data);
                const source = url === sourceUrl ? "" : " · 备用数据源";
                setText("[data-running-status]", `最新活动 ${latest ? dayKey(latest) : "日期未知"}${source}`);
                return;
            } catch {
                // Try the next configured source.
            }
        }
        setText("[data-running-status]", "暂时无法加载活动");
        const table = $("[data-running-table]");
        if (table) table.innerHTML = '<tr><td colspan="6">无法读取 zhiqli/running_page 的 activities.json。</td></tr>';
    }

    load();
})();
