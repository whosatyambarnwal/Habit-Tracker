/**
 * Satyam's Habit Tracker - Personal Productivity System
 */

// --- DATA ENGINE ---
const Storage = {
    KEYS: {
        HABITS: 'satyam_tracker_habits',
        PROGRESS: 'satyam_tracker_progress',
        SETTINGS: 'satyam_tracker_settings'
    },

    getHabits() {
        const data = localStorage.getItem(this.KEYS.HABITS);
        return data ? JSON.parse(data) : [];
    },

    saveHabits(habits) {
        localStorage.setItem(this.KEYS.HABITS, JSON.stringify(habits));
    },

    getProgress() {
        const data = localStorage.getItem(this.KEYS.PROGRESS);
        return data ? JSON.parse(data) : {};
    },

    saveProgress(progress) {
        localStorage.setItem(this.KEYS.PROGRESS, JSON.stringify(progress));
    },

    getSettings() {
        const data = localStorage.getItem(this.KEYS.SETTINGS);
        return data ? JSON.parse(data) : { theme: 'light' };
    },

    saveSettings(settings) {
        localStorage.setItem(this.KEYS.SETTINGS, JSON.stringify(settings));
    }
};

// --- APP STATE ---
const State = {
    view: 'dashboard',
    currentDate: new Date(),
    habits: Storage.getHabits(),
    progress: Storage.getProgress(),
    editingHabitId: null,
    manageFilter: 'active', // Default filter for manage view

    // Helper to get date string YYYY-MM-DD (Local Time)
    getDateKey(date = this.currentDate) {
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
    },

    getHabitsForToday(date = this.currentDate) {
        const dateKey = this.getDateKey(date);
        const dayTS = new Date(dateKey).getTime();

        return this.habits
            .filter(habit => {
                const startTS = new Date(habit.startDate).getTime();
                const endTS = habit.endDate ? new Date(habit.endDate).getTime() : null;
                return dayTS >= startTS && (!endTS || dayTS <= endTS);
            })
            .map(habit => ({
                ...habit,
                completed: !!(this.progress[dateKey] && this.progress[dateKey][habit.id]),
                streak: this.calculateStreak(habit.id)
            }));
    },

    calculateStreak(habitId) {
        let streak = 0;
        let d = new Date();
        const habit = this.habits.find(h => h.id === habitId);
        if (!habit) return 0;

        const startTS = new Date(habit.startDate).getTime();
        const endTS = habit.endDate ? new Date(habit.endDate).getTime() : null;

        while (true) {
            const dateKey = this.getDateKey(d);
            const currentTS = new Date(dateKey).getTime();

            // If before start date, streak counting stops
            if (currentTS < startTS) break;
            // If after end date, we skip checking (shouldn't really happen for active streaks but safe)
            if (endTS && currentTS > endTS) {
                d.setDate(d.getDate() - 1);
                continue;
            }

            if (this.progress[dateKey] && this.progress[dateKey][habitId]) {
                streak++;
                d.setDate(d.getDate() - 1);
            } else {
                // If it's today and not completed, streak might still be alive from yesterday
                if (dateKey === this.getDateKey(new Date())) {
                    d.setDate(d.getDate() - 1);
                    continue;
                }
                break;
            }
        }
        return streak;
    },

    getStats() {
        let totalCompleted = 0;
        let bestStreak = 0;

        Object.values(this.progress).forEach(day => {
            totalCompleted += Object.values(day).filter(v => v).length;
        });

        this.habits.forEach(h => {
            const s = this.calculateStreak(h.id);
            if (s > bestStreak) bestStreak = s;
        });

        return { totalCompleted, bestStreak };
    }
};

// --- UI ENGINE ---
const UI = {
    elements: {
        app: document.getElementById('app'),
        viewTitle: document.getElementById('view-title'),
        mainContent: document.getElementById('main-content'),
        navBtns: document.querySelectorAll('.nav-btn'),
        views: document.querySelectorAll('.view'),
        habitsList: document.getElementById('habits-list'),
        calendarGrid: document.getElementById('calendar-grid'),
        currentDateDisplay: document.getElementById('current-date-display'),
        progressBarFill: document.getElementById('progress-bar-fill'),
        progressText: document.getElementById('progress-text'),
        modal: document.getElementById('modal-container'),
        habitForm: document.getElementById('habit-form'),
        habitModal: document.getElementById('habit-modal'),
        deleteBtn: document.getElementById('delete-habit-btn'),
        colorOptions: document.querySelectorAll('.color-option'),
        emojiOptions: document.querySelectorAll('.emoji-grid span'),
        // Stats elements
        totalCompleted: document.getElementById('total-completed'),
        bestStreak: document.getElementById('best-streak'),
        consistencyList: document.getElementById('consistency-list'),
        motivationQuote: document.getElementById('motivation-quote'),
        addHabitBtn: document.getElementById('add-habit-btn')
    },

    init() {
        this.setupEventListeners();
        this.render();
        this.updateTheme();
    },

    setupEventListeners() {
        // Navigation
        this.elements.navBtns.forEach(btn => {
            btn.addEventListener('click', () => {
                this.switchView(btn.dataset.view);
            });
        });

        // Date navigation
        document.getElementById('prev-day').onclick = () => this.changeDate(-1);
        document.getElementById('next-day').onclick = () => this.changeDate(1);

        document.getElementById('prev-month').onclick = () => this.changeMonth(-1);
        document.getElementById('next-month').onclick = () => this.changeMonth(1);

        // Modal triggers
        document.getElementById('add-habit-btn').onclick = () => this.openHabitModal();
        document.getElementById('close-modal').onclick = () => this.closeModal();
        this.elements.modal.onclick = (e) => { if (e.target === this.elements.modal) this.closeModal(); };

        // Form handling
        this.elements.habitForm.onsubmit = (e) => this.handleHabitSubmit(e);
        this.elements.deleteBtn.onclick = () => this.handleDeleteHabit();

        // Asset Pickers (Emoji & Color)
        this.elements.emojiOptions.forEach(opt => {
            opt.onclick = () => {
                document.getElementById('habit-icon').value = opt.innerText;
            };
        });

        this.elements.colorOptions.forEach(opt => {
            opt.onclick = () => {
                this.elements.colorOptions.forEach(o => o.classList.remove('selected'));
                opt.classList.add('selected');
            };
        });

        const filterSelect = document.getElementById('habit-filter');
        if (filterSelect) {
            filterSelect.onchange = (e) => {
                State.manageFilter = e.target.value;
                this.render();
            };
        }
    },

    switchView(viewName) {
        State.view = viewName;
        this.elements.views.forEach(v => v.classList.remove('active'));
        document.getElementById(`${viewName}-view`).classList.add('active');

        this.elements.navBtns.forEach(b => {
            b.classList.toggle('active', b.dataset.view === viewName);
        });

        const messages = {
            dashboard: "Track your habits and stay consistent, Satyam.",
            calendar: "Visualize your journey and growth, Satyam.",
            stats: "Analyze your streaks and progress, Satyam.",
            manage: "Organize and refine your daily goals, Satyam.",
            about: "Your private, personal productivity system."
        };

        if (this.elements.motivationQuote) {
            this.elements.motivationQuote.innerText = messages[viewName] || messages.dashboard;
        }

        if (this.elements.addHabitBtn) {
            this.elements.addHabitBtn.classList.toggle('hidden', viewName !== 'manage');
        }

        if (viewName === 'about') {
            this.elements.viewTitle.innerText = "About App";
        } else if (viewName === 'dashboard') {
            this.elements.viewTitle.innerText = "Satyam's Tracker";
        } else {
            this.elements.viewTitle.innerText = viewName.charAt(0).toUpperCase() + viewName.slice(1);
        }

        this.render();
    },

    changeDate(delta) {
        State.currentDate.setDate(State.currentDate.getDate() + delta);
        this.render();
    },

    changeMonth(delta) {
        // Safe month change: set to 1st to avoid overflow errors (e.g. Mar 31 -> Feb 31 -> Mar 3)
        State.currentDate.setDate(1);
        State.currentDate.setMonth(State.currentDate.getMonth() + delta);
        this.render();
    },

    render() {
        if (State.view === 'dashboard') this.renderDashboard();
        if (State.view === 'calendar') this.renderCalendar();
        if (State.view === 'stats') this.renderStats();
        if (State.view === 'manage') this.renderManage();
    },

    renderDashboard() {
        const habits = State.getHabitsForToday();
        this.elements.currentDateDisplay.innerText = this.formatDate(State.currentDate);

        const completedCount = habits.filter(h => h.completed).length;
        const total = habits.length;
        const percent = total > 0 ? (completedCount / total) * 100 : 0;

        this.elements.progressText.innerText = `${completedCount} / ${total} habits completed`;
        this.elements.progressBarFill.style.width = `${percent}%`;

        if (total === 0) {
            this.elements.habitsList.innerHTML = '<div class="empty-state"><p>No habits yet. Tap + to start!</p></div>';
            return;
        }

        this.elements.habitsList.innerHTML = habits.map(h => `
            <div class="habit-item ${h.completed ? 'completed' : ''}" onclick="UI.toggleHabit('${h.id}')">
                <div class="habit-icon-wrap" style="background: ${h.color}15; color: ${h.color}">
                    ${h.icon}
                </div>
                <div class="habit-content">
                    <div class="habit-name">${h.name}</div>
                    <div class="habit-streak">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:14px"><path d="M12 2c1.2 5 2 12 0 20-2-8-4-15 0-20z"/><path d="M20.2 13s-1.5 5.5-8.2 5.5S3.8 13 3.8 13s.5-5.5 8.2-5.5 8.2 5.5 8.2 5.5z"/></svg>
                        ${h.streak} day streak
                    </div>
                </div>
                <div class="habit-checkbox">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><polyline points="20 6 9 17 4 12"/></svg>
                </div>
            </div>
        `).join('');
    },

    toggleHabit(id) {
        const dateKey = State.getDateKey();
        if (!State.progress[dateKey]) State.progress[dateKey] = {};

        State.progress[dateKey][id] = !State.progress[dateKey][id];
        Storage.saveProgress(State.progress);
        this.render();
    },

    renderCalendar() {
        const date = State.currentDate;
        document.getElementById('current-month-display').innerText = date.toLocaleString('default', { month: 'long', year: 'numeric' });

        const firstDay = new Date(date.getFullYear(), date.getMonth(), 1).getDay();
        const daysInMonth = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();

        let html = '';
        const dayNames = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
        dayNames.forEach(d => html += `<div class="calendar-day header">${d}</div>`);

        for (let i = 0; i < firstDay; i++) html += '<div class="calendar-day empty"></div>';

        const habitsCount = State.habits.length;
        let monthStats = { complete: 0, partial: 0, missed: 0 };

        for (let day = 1; day <= daysInMonth; day++) {
            const currentLoopDate = new Date(date.getFullYear(), date.getMonth(), day);
            const key = State.getDateKey(currentLoopDate);
            const isToday = key === State.getDateKey(new Date());

            // Get habits active on THIS specific day in the calendar
            const activeHabitsOnDay = State.getHabitsForToday(currentLoopDate);
            const activeCount = activeHabitsOnDay.length;
            const completedCount = activeHabitsOnDay.filter(h => h.completed).length;

            let statusClass = '';
            if (activeCount > 0) {
                if (completedCount === activeCount) {
                    statusClass = 'full-complete';
                    monthStats.complete++;
                } else if (completedCount > 0) {
                    statusClass = 'partial-complete';
                    monthStats.partial++;
                } else if (new Date() > currentLoopDate && !isToday) {
                    statusClass = 'missed';
                    monthStats.missed++;
                }
            }

            html += `
                <div class="calendar-day ${isToday ? 'today' : ''} ${statusClass}" onclick="UI.viewDate('${key}')">
                    ${day}
                </div>
            `;
        }

        this.elements.calendarGrid.innerHTML = html;
        this.renderMonthStats(monthStats);
    },

    renderMonthStats(stats) {
        const container = document.getElementById('month-stats');
        if (!container) return;

        container.innerHTML = `
            <div class="stat-card">
                <span class="stat-label">Full Clear</span>
                <span class="stat-value" style="color: var(--secondary)">${stats.complete}</span>
            </div>
            <div class="stat-card">
                <span class="stat-label">Partial</span>
                <span class="stat-value" style="color: var(--primary-light)">${stats.partial}</span>
            </div>
            <div class="stat-card">
                <span class="stat-label">Missed</span>
                <span class="stat-value" style="color: var(--danger)">${stats.missed}</span>
            </div>
        `;
    },

    viewDate(key) {
        State.currentDate = new Date(key);
        this.switchView('dashboard');
    },

    renderStats() {
        const stats = State.getStats();
        this.elements.totalCompleted.innerText = stats.totalCompleted;
        this.elements.bestStreak.innerText = stats.bestStreak;

        // Render consistency per habit
        this.elements.consistencyList.innerHTML = State.habits.map(h => {
            const streak = State.calculateStreak(h.id);
            const completions = Object.values(State.progress).filter(p => p[h.id]).length;
            return `
                <div class="habit-item">
                    <div class="habit-icon-wrap" style="background: ${h.color}15; color: ${h.color}">${h.icon}</div>
                    <div class="habit-content">
                        <div class="habit-name">${h.name}</div>
                        <div class="habit-streak">${completions} total completions | ${streak} day streak</div>
                    </div>
                </div>
            `;
        }).join('');
    },

    renderManage() {
        const list = document.getElementById('manage-habits-list');
        const now = new Date();
        const nowKey = State.getDateKey(now);
        const nowTS = new Date(nowKey).getTime();

        // 1. Filter
        let filteredHabits = State.habits.filter(h => {
            const startTS = new Date(h.startDate).getTime();
            const endTS = h.endDate ? new Date(h.endDate).getTime() : null;
            const isActive = nowTS >= startTS && (!endTS || nowTS <= endTS);

            if (State.manageFilter === 'active') return isActive;
            if (State.manageFilter === 'inactive') return !isActive;
            return true;
        });

        // 2. Sort Logic:
        // - Primary: Items with NO end date (or future end date) first? 
        // - User requested: Sort based on first end date (last), otherwise start date (earliest first).
        filteredHabits.sort((a, b) => {
            // Logic: If both have end dates, earliest end date goes LAST
            if (a.endDate && b.endDate) {
                return new Date(a.endDate) - new Date(b.endDate); // This puts earlier end dates FIRST.
                // User said: "end date present then check which is the first end date that should be last"
                // So earliest end date should be at the BOTTOM.
                // wait: "earliest end date that should be last" -> return b.end - a.end
            }

            // "if end date present then check which is the first end date that should be last"
            if (a.endDate && !b.endDate) return 1; // a goes after b
            if (!a.endDate && b.endDate) return -1; // a goes before b

            if (a.endDate && b.endDate) {
                return new Date(b.endDate) - new Date(a.endDate); // Earliest end date is last
            }

            // "if there is no end date then we will check start date, earliest start date should be first"
            return new Date(a.startDate) - new Date(b.startDate);
        });

        if (filteredHabits.length === 0) {
            list.innerHTML = `<div class="empty-state"><p>No ${State.manageFilter} habits found.</p></div>`;
            return;
        }

        list.innerHTML = filteredHabits.map(h => {
            const startTS = new Date(h.startDate).getTime();
            const endTS = h.endDate ? new Date(h.endDate).getTime() : null;
            const isActive = nowTS >= startTS && (!endTS || nowTS <= endTS);

            return `
                <div class="habit-item ${!isActive ? 'inactive-habit' : ''}" onclick="UI.openHabitModal('${h.id}')">
                    <div class="habit-icon-wrap" style="background: ${h.color}15; color: ${h.color}">${h.icon}</div>
                    <div class="habit-content">
                        <div class="habit-name">${h.name} ${!isActive ? '<span class="status-badge">Inactive</span>' : ''}</div>
                        <div class="habit-streak">${h.startDate} ${h.endDate ? 'to ' + h.endDate : '(No end)'}</div>
                    </div>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:20px; color: var(--text-muted)"><path d="M9 18l6-6-6-6"/></svg>
                </div>
            `;
        }).join('');
    },

    // --- MODAL & FORM LOGIC ---
    openHabitModal(id = null) {
        State.editingHabitId = id;
        const modalTitle = document.getElementById('modal-title');
        const nameInput = document.getElementById('habit-name');
        const iconInput = document.getElementById('habit-icon');
        const startInput = document.getElementById('habit-start-date');
        const endInput = document.getElementById('habit-end-date');

        if (id) {
            const habit = State.habits.find(h => h.id === id);
            modalTitle.innerText = 'Edit Habit';
            nameInput.value = habit.name;
            iconInput.value = habit.icon;
            startInput.value = habit.startDate;
            endInput.value = habit.endDate || '';
            this.elements.deleteBtn.classList.remove('hidden');
            // Set color
            this.elements.colorOptions.forEach(opt => {
                opt.classList.toggle('selected', opt.dataset.color === habit.color);
            });
        } else {
            modalTitle.innerText = 'New Habit';
            nameInput.value = '';
            iconInput.value = '✨';
            startInput.value = State.getDateKey(new Date());
            endInput.value = '';
            this.elements.deleteBtn.classList.add('hidden');
        }

        this.elements.modal.classList.remove('hidden');
    },

    closeModal() {
        this.elements.modal.classList.add('hidden');
    },

    handleHabitSubmit(e) {
        e.preventDefault();
        const name = document.getElementById('habit-name').value;
        const icon = document.getElementById('habit-icon').value;
        const startDate = document.getElementById('habit-start-date').value;
        const endDate = document.getElementById('habit-end-date').value;
        const color = document.querySelector('.color-option.selected').dataset.color;

        if (State.editingHabitId) {
            const index = State.habits.findIndex(h => h.id === State.editingHabitId);
            State.habits[index] = { ...State.habits[index], name, icon, color, startDate, endDate };
        } else {
            const newHabit = {
                id: Date.now().toString(),
                name,
                icon,
                color,
                startDate,
                endDate,
                createdAt: new Date().toISOString()
            };
            State.habits.push(newHabit);
        }

        Storage.saveHabits(State.habits);
        this.closeModal();
        this.render();
    },

    handleDeleteHabit() {
        if (!confirm('Are you sure you want to delete this habit? All progress will be lost.')) return;

        State.habits = State.habits.filter(h => h.id !== State.editingHabitId);
        // Also cleanup progress? Optional but cleaner
        Object.keys(State.progress).forEach(date => {
            delete State.progress[date][State.editingHabitId];
        });

        Storage.saveHabits(State.habits);
        Storage.saveProgress(State.progress);
        this.closeModal();
        this.render();
    },

    // --- UTILS ---
    formatDate(date) {
        const today = new Date();
        if (date.toDateString() === today.toDateString()) return 'Today, ' + date.toLocaleDateString('default', { month: 'short', day: 'numeric' });
        return date.toLocaleDateString('default', { weekday: 'long', month: 'short', day: 'numeric' });
    },

    updateTheme() {
        const settings = Storage.getSettings();
        document.body.classList.toggle('dark-theme', settings.theme === 'dark');
    }
};

// Start the app
document.addEventListener('DOMContentLoaded', () => UI.init());
