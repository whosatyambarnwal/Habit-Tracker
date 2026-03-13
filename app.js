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

    // Helper to get date string YYYY-MM-DD
    getDateKey(date = this.currentDate) {
        return date.toISOString().split('T')[0];
    },

    getHabitsForToday() {
        const dateKey = this.getDateKey();
        return this.habits.map(habit => ({
            ...habit,
            completed: !!(this.progress[dateKey] && this.progress[dateKey][habit.id]),
            streak: this.calculateStreak(habit.id)
        }));
    },

    calculateStreak(habitId) {
        let streak = 0;
        let d = new Date();
        // Check today first, then go backwards
        while (true) {
            const key = d.toISOString().split('T')[0];
            if (this.progress[key] && this.progress[key][habitId]) {
                streak++;
                d.setDate(d.getDate() - 1);
            } else {
                // If it's today and not completed, streak might still be alive from yesterday
                if (key === new Date().toISOString().split('T')[0]) {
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
        consistencyList: document.getElementById('consistency-list')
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
    },

    switchView(viewName) {
        State.view = viewName;
        this.elements.views.forEach(v => v.classList.remove('active'));
        document.getElementById(`${viewName}-view`).classList.add('active');

        this.elements.navBtns.forEach(b => {
            b.classList.toggle('active', b.dataset.view === viewName);
        });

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

        for (let day = 1; day <= daysInMonth; day++) {
            const currentLoopDate = new Date(date.getFullYear(), date.getMonth(), day);
            const key = currentLoopDate.toISOString().split('T')[0];
            const isToday = key === new Date().toISOString().split('T')[0];

            const entries = State.progress[key] || {};
            const completedCount = Object.values(entries).filter(v => v).length;

            let statusClass = '';
            if (habitsCount > 0) {
                if (completedCount === habitsCount) statusClass = 'full-complete';
                else if (completedCount > 0) statusClass = 'partial-complete';
                else if (new Date() > currentLoopDate && !isToday) statusClass = 'missed';
            }

            html += `
                <div class="calendar-day ${isToday ? 'today' : ''} ${statusClass}" onclick="UI.viewDate('${key}')">
                    ${day}
                </div>
            `;
        }

        this.elements.calendarGrid.innerHTML = html;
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
        if (State.habits.length === 0) {
            list.innerHTML = '<div class="empty-state"><p>No habits to manage.</p></div>';
            return;
        }

        list.innerHTML = State.habits.map(h => `
            <div class="habit-item" onclick="UI.openHabitModal('${h.id}')">
                <div class="habit-icon-wrap" style="background: ${h.color}15; color: ${h.color}">${h.icon}</div>
                <div class="habit-content">
                    <div class="habit-name">${h.name}</div>
                    <div class="habit-streak">Tap to edit</div>
                </div>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:20px; color: var(--text-muted)"><path d="M9 18l6-6-6-6"/></svg>
            </div>
        `).join('');
    },

    // --- MODAL & FORM LOGIC ---
    openHabitModal(id = null) {
        State.editingHabitId = id;
        const modalTitle = document.getElementById('modal-title');
        const nameInput = document.getElementById('habit-name');
        const iconInput = document.getElementById('habit-icon');

        if (id) {
            const habit = State.habits.find(h => h.id === id);
            modalTitle.innerText = 'Edit Habit';
            nameInput.value = habit.name;
            iconInput.value = habit.icon;
            this.elements.deleteBtn.classList.remove('hidden');
            // Set color
            this.elements.colorOptions.forEach(opt => {
                opt.classList.toggle('selected', opt.dataset.color === habit.color);
            });
        } else {
            modalTitle.innerText = 'New Habit';
            nameInput.value = '';
            iconInput.value = '✨';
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
        const color = document.querySelector('.color-option.selected').dataset.color;

        if (State.editingHabitId) {
            const index = State.habits.findIndex(h => h.id === State.editingHabitId);
            State.habits[index] = { ...State.habits[index], name, icon, color };
        } else {
            const newHabit = {
                id: Date.now().toString(),
                name,
                icon,
                color,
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
