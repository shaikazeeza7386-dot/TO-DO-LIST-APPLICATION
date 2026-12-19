window.TodoApp = (() => {
  const STORAGE_KEY = "todo_tasks_v1";
  const THEME_KEY = "todo_theme_v1";
  const ACCENT_KEY = "todo_accent_v1";
  const PREFS_KEY = "todo_prefs_v1";
  const SOUND_KEY = "todo_sound_v1";
  const ALERTED_KEY = "todo_alerted_v1";
  const SNOOZE_KEY = "todo_snooze_v1";

  const PRIORITY_WEIGHT = { High: 3, Medium: 2, Low: 1 };
  const DUE_SOON_MINUTES = 15;

  let lastDeleted = null;
  let toastTimer = null;
  let changeCallback = null;
  let reminderInterval = null;
  let alarmLoopTimer = null;
  let activeAlertTaskId = null;
  let audioCtx = null;

  // Storage Helpers
  function getTasks() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveTasks(tasks) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
    updateSidebarStats();
    updateAlertPill();
  }

  function getPrefs() {
    const defaults = { defaultCategory: "Personal", defaultPriority: "Medium" };
    try {
      const raw = localStorage.getItem(PREFS_KEY);
      if (!raw) return defaults;
      return { ...defaults, ...JSON.parse(raw) };
    } catch {
      return defaults;
    }
  }

  function savePrefs(prefs) {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  }

  function getMap(key) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }

  function saveMap(key, obj) {
    localStorage.setItem(key, JSON.stringify(obj));
  }

  function isSoundEnabled() {
    const raw = localStorage.getItem(SOUND_KEY);
    return raw === null ? true : raw === "true";
  }

  function setSoundEnabled(enabled) {
    localStorage.setItem(SOUND_KEY, String(Boolean(enabled)));
    updateSoundButton();
  }

  function generateId() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") {
      return window.crypto.randomUUID();
    }
    return `task_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  }

  // Task Mutations
  function addTask({ title, category, priority, dueDate, dueTime }) {
    const tasks = getTasks();
    const newTask = {
      id: generateId(),
      title: title.trim(),
      category: category || "Personal",
      priority: priority || "Medium",
      dueDate: dueDate || "",
      dueTime: dueTime || "",
      completed: false,
      createdAt: Date.now()
    };
    tasks.unshift(newTask);
    saveTasks(tasks);
    notifyChange();
    showToast("Task added to your list.");
    checkDeadlines();
    return newTask;
  }

  function toggleTask(id, anchorEl = null) {
    let becameCompleted = false;
    const tasks = getTasks().map((t) => {
      if (t.id !== id) return t;
      becameCompleted = !t.completed;
      return { ...t, completed: becameCompleted };
    });
    saveTasks(tasks);
    if (becameCompleted) {
      launchConfetti(anchorEl);
    }
    if (activeAlertTaskId === id && becameCompleted) {
      dismissAlertCard();
    }
    notifyChange();
    showToast(becameCompleted ? "Task marked as completed!" : "Task moved back to pending.");
  }

  function reorderTasks(draggedId, targetId) {
    if (!draggedId || !targetId || draggedId === targetId) return;
    const tasks = getTasks();
    const fromIndex = tasks.findIndex((t) => t.id === draggedId);
    const toIndex = tasks.findIndex((t) => t.id === targetId);
    if (fromIndex === -1 || toIndex === -1) return;
    const [moved] = tasks.splice(fromIndex, 1);
    tasks.splice(toIndex, 0, moved);
    saveTasks(tasks);
    notifyChange();
    showToast("Task order updated.");
  }

  function launchConfetti(anchorEl) {
    if (!document || !document.body || typeof document.createElement !== "function") return;
    const colors = ["#5b4df5", "#06b6d4", "#ec4899", "#10b981", "#f59e0b"];
    let originX = 400;
    let originY = 250;
    if (anchorEl && typeof anchorEl.getBoundingClientRect === "function") {
      const rect = anchorEl.getBoundingClientRect();
      originX = rect.left + rect.width / 2;
      originY = rect.top + rect.height / 2;
    }

    for (let i = 0; i < 14; i++) {
      const p = document.createElement("span");
      p.className = "confetti-particle";
      const angle = (Math.PI * 2 * i) / 14 + (Math.random() - 0.5) * 0.4;
      const dist = 36 + Math.random() * 54;
      const tx = `${Math.round(Math.cos(angle) * dist)}px`;
      const ty = `${Math.round(Math.sin(angle) * dist - 14)}px`;
      const rot = `${Math.round((Math.random() - 0.5) * 320)}deg`;
      if (p.style) {
        p.style.left = `${originX}px`;
        p.style.top = `${originY}px`;
        p.style.backgroundColor = colors[i % colors.length];
        if (typeof p.style.setProperty === "function") {
          p.style.setProperty("--tx", tx);
          p.style.setProperty("--ty", ty);
          p.style.setProperty("--rot", rot);
        }
      }
      document.body.appendChild(p);
      setTimeout(() => {
        if (p.parentNode && typeof p.parentNode.removeChild === "function") {
          p.parentNode.removeChild(p);
        }
      }, 800);
    }
  }

  function updateTask(id, updates) {
    const tasks = getTasks().map((t) => (t.id === id ? { ...t, ...updates } : t));
    // Reset alerted state when schedule changes
    const alerted = getMap(ALERTED_KEY);
    delete alerted[id];
    saveMap(ALERTED_KEY, alerted);
    const snoozed = getMap(SNOOZE_KEY);
    delete snoozed[id];
    saveMap(SNOOZE_KEY, snoozed);

    saveTasks(tasks);
    notifyChange();
    showToast("Task updated.");
    checkDeadlines();
  }

  function deleteTask(id) {
    const tasks = getTasks();
    const index = tasks.findIndex((t) => t.id === id);
    if (index === -1) return;
    lastDeleted = { task: tasks[index], index };
    tasks.splice(index, 1);
    saveTasks(tasks);
    const alerted = getMap(ALERTED_KEY);
    delete alerted[id];
    saveMap(ALERTED_KEY, alerted);
    const snoozed = getMap(SNOOZE_KEY);
    delete snoozed[id];
    saveMap(SNOOZE_KEY, snoozed);
    if (activeAlertTaskId === id) dismissAlertCard();
    notifyChange();
    showToast("Task deleted.", true);
  }

  function undoDelete() {
    if (!lastDeleted) return;
    const tasks = getTasks();
    tasks.splice(Math.min(lastDeleted.index, tasks.length), 0, lastDeleted.task);
    lastDeleted = null;
    saveTasks(tasks);
    hideToast();
    notifyChange();
  }

  function clearCompleted() {
    const tasks = getTasks();
    const completedCount = tasks.filter((t) => t.completed).length;
    if (completedCount === 0) return 0;
    saveTasks(tasks.filter((t) => !t.completed));
    notifyChange();
    showToast(`Cleared ${completedCount} completed task${completedCount > 1 ? "s" : ""}.`);
    return completedCount;
  }

  // Date & Deadline Calculations
  function getTodayISO() {
    const now = new Date();
    return [
      now.getFullYear(),
      String(now.getMonth() + 1).padStart(2, "0"),
      String(now.getDate()).padStart(2, "0")
    ].join("-");
  }

  function getTaskDueTimestamp(task) {
    if (!task.dueDate) return null;
    const [y, m, d] = task.dueDate.split("-").map(Number);
    if (!y || !m || !d) return null;
    if (task.dueTime && /^\d{2}:\d{2}$/.test(task.dueTime)) {
      const [hh, mm] = task.dueTime.split(":").map(Number);
      return new Date(y, m - 1, d, hh, mm, 0, 0).getTime();
    }
    return new Date(y, m - 1, d, 23, 59, 59, 999).getTime();
  }

  function formatTime(timeStr) {
    if (!timeStr || !/^\d{2}:\d{2}$/.test(timeStr)) return "";
    const [hh, mm] = timeStr.split(":").map(Number);
    const period = hh >= 12 ? "PM" : "AM";
    const h12 = hh % 12 || 12;
    return `${h12}:${String(mm).padStart(2, "0")} ${period}`;
  }

  function formatDate(dateStr) {
    if (!dateStr) return "";
    const [year, month, day] = dateStr.split("-").map(Number);
    if (!year || !month || !day) return dateStr;
    const date = new Date(year, month - 1, day);
    return date.toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric"
    });
  }

  function getDeadlineInfo(task) {
    if (!task.dueDate) {
      return { hasDeadline: false, isOverdue: false, isDueSoon: false, isDueToday: false, label: "", badgeClass: "" };
    }

    const todayISO = getTodayISO();
    const isDueToday = task.dueDate === todayISO;
    const dueTs = getTaskDueTimestamp(task);
    const nowTs = Date.now();
    const diffMinutes = dueTs !== null ? Math.ceil((dueTs - nowTs) / 60000) : null;
    const timeSuffix = task.dueTime ? ` · ${formatTime(task.dueTime)}` : "";

    if (task.completed) {
      return {
        hasDeadline: true,
        isOverdue: false,
        isDueSoon: false,
        isDueToday,
        minutesRemaining: diffMinutes,
        label: `Due: ${formatDate(task.dueDate)}${timeSuffix}`,
        badgeClass: "badge-due"
      };
    }

    const isOverdue = task.dueTime
      ? diffMinutes !== null && diffMinutes < 0
      : task.dueDate < todayISO;

    const isDueSoon =
      !isOverdue &&
      Boolean(task.dueTime) &&
      diffMinutes !== null &&
      diffMinutes >= 0 &&
      diffMinutes <= DUE_SOON_MINUTES;

    if (isOverdue) {
      return {
        hasDeadline: true,
        isOverdue: true,
        isDueSoon: false,
        isDueToday,
        minutesRemaining: diffMinutes,
        label: `Overdue · ${isDueToday ? "Today" : formatDate(task.dueDate)}${timeSuffix}`,
        badgeClass: "badge-due overdue"
      };
    }

    if (isDueSoon) {
      const countdown = diffMinutes === 0 ? "Due right now!" : `Due in ${diffMinutes}m`;
      return {
        hasDeadline: true,
        isOverdue: false,
        isDueSoon: true,
        isDueToday,
        minutesRemaining: diffMinutes,
        label: `${countdown}${timeSuffix}`,
        badgeClass: "badge-due due-soon"
      };
    }

    if (isDueToday) {
      return {
        hasDeadline: true,
        isOverdue: false,
        isDueSoon: false,
        isDueToday: true,
        minutesRemaining: diffMinutes,
        label: `Due Today${timeSuffix}`,
        badgeClass: "badge-due due-today"
      };
    }

    return {
      hasDeadline: true,
      isOverdue: false,
      isDueSoon: false,
      isDueToday: false,
      minutesRemaining: diffMinutes,
      label: `Due: ${formatDate(task.dueDate)}${timeSuffix}`,
      badgeClass: "badge-due"
    };
  }

  function getStats(tasks = getTasks()) {
    const total = tasks.length;
    const completed = tasks.filter((t) => t.completed).length;
    const pending = total - completed;
    const rate = total === 0 ? 0 : Math.round((completed / total) * 100);
    let overdue = 0;
    let dueToday = 0;
    let dueSoon = 0;

    tasks.forEach((t) => {
      if (t.completed || !t.dueDate) return;
      const info = getDeadlineInfo(t);
      if (info.isOverdue) overdue += 1;
      if (info.isDueToday && !info.isOverdue) dueToday += 1;
      if (info.isDueSoon) dueSoon += 1;
    });

    const highPending = tasks.filter((t) => !t.completed && t.priority === "High").length;
    return { total, completed, pending, rate, overdue, dueToday, dueSoon, highPending };
  }

  // Buzzer (Web Audio API Synthesizer)
  function unlockAudio() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!audioCtx) audioCtx = new AudioCtx();
    if (audioCtx.state === "suspended") {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playBuzzer(force = false) {
    if (!force && !isSoundEnabled()) return false;
    const ctx = unlockAudio();
    if (!ctx) return false;

    try {
      const now = ctx.currentTime;
      const notes = [
        { freq: 880, start: 0, dur: 0.14 },
        { freq: 1108.73, start: 0.17, dur: 0.14 },
        { freq: 1318.51, start: 0.34, dur: 0.24 }
      ];

      notes.forEach(({ freq, start, dur }) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(freq, now + start);
        gain.gain.setValueAtTime(0.001, now + start);
        gain.gain.exponentialRampToValueAtTime(0.18, now + start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + start + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + start);
        osc.stop(now + start + dur + 0.02);
      });
      return true;
    } catch {
      return false;
    }
  }

  // Desktop Browser Notification
  function requestNotificationPermission() {
    if (typeof window.Notification === "undefined") {
      showToast("Browser notifications are not supported here. In-app alerts & buzzer are active.");
      return;
    }
    if (Notification.permission === "granted") {
      showToast("Desktop notifications are already enabled!");
      return;
    }
    Notification.requestPermission().then((perm) => {
      if (perm === "granted") {
        showToast("Desktop deadline notifications enabled!");
      } else {
        showToast("Notifications blocked — using in-app alert banner & buzzer.");
      }
    });
  }

  function sendDesktopNotification(title, body) {
    if (typeof window.Notification === "undefined" || Notification.permission !== "granted") return;
    try {
      new Notification(title, { body });
    } catch {
      // Ignore environments restricting Notification constructor
    }
  }

  // Deadline Alert Banner Injection & Checking
  function ensureAlertBanner() {
    if (document.getElementById("deadline-alert")) return;
    const div = document.createElement("div");
    div.id = "deadline-alert";
    div.className = "deadline-alert";
    div.hidden = true;
    div.setAttribute("role", "alertdialog");
    div.setAttribute("aria-live", "assertive");
    div.innerHTML = `
      <div class="alarm-top">
        <div class="alarm-head">
          <div class="alarm-bell" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/>
              <path d="M13.73 21a2 2 0 0 1-3.46 0"/>
            </svg>
          </div>
          <div>
            <span class="alarm-label" id="alarm-status-label">Deadline Alert</span>
            <div class="alarm-task-title" id="alarm-task-title"></div>
          </div>
        </div>
        <button type="button" id="alarm-close-btn" class="icon-close" aria-label="Dismiss alert">✕</button>
      </div>
      <p class="alarm-meta" id="alarm-meta-text"></p>
      <div class="alarm-actions">
        <button type="button" id="alarm-complete-btn" class="btn btn-primary">Mark Complete</button>
        <button type="button" id="alarm-snooze-btn" class="btn btn-secondary">Snooze 5m</button>
      </div>
    `;
    document.body.appendChild(div);

    document.getElementById("alarm-close-btn").addEventListener("click", dismissAlertCard);
    document.getElementById("alarm-complete-btn").addEventListener("click", () => {
      if (activeAlertTaskId) toggleTask(activeAlertTaskId);
    });
    document.getElementById("alarm-snooze-btn").addEventListener("click", () => {
      if (!activeAlertTaskId) return;
      const snoozed = getMap(SNOOZE_KEY);
      snoozed[activeAlertTaskId] = Date.now() + 5 * 60 * 1000;
      saveMap(SNOOZE_KEY, snoozed);
      dismissAlertCard();
      showToast("Reminder snoozed for 5 minutes.");
    });
  }

  function startAlarmBuzzerLoop() {
    stopAlarmBuzzerLoop();
    if (!isSoundEnabled()) return;
    playBuzzer(true);
    alarmLoopTimer = setInterval(() => {
      if (!activeAlertTaskId || !isSoundEnabled()) {
        stopAlarmBuzzerLoop();
        return;
      }
      playBuzzer(true);
    }, 2800);
  }

  function stopAlarmBuzzerLoop() {
    if (alarmLoopTimer) {
      clearInterval(alarmLoopTimer);
      alarmLoopTimer = null;
    }
  }

  function showAlertCard(task, info, autoRing = true) {
    ensureAlertBanner();
    const banner = document.getElementById("deadline-alert");
    if (!banner) return;
    activeAlertTaskId = task.id;
    document.getElementById("alarm-status-label").textContent = info.isOverdue
      ? "Deadline Reached / Overdue!"
      : "Deadline Approaching!";
    document.getElementById("alarm-task-title").textContent = task.title;
    document.getElementById("alarm-meta-text").textContent = `${task.category} · ${task.priority} Priority · ${info.label}`;
    banner.hidden = false;

    if (autoRing) startAlarmBuzzerLoop();
  }

  function dismissAlertCard() {
    const banner = document.getElementById("deadline-alert");
    if (banner) banner.hidden = true;
    activeAlertTaskId = null;
    stopAlarmBuzzerLoop();
  }

  function checkDeadlines(manualTrigger = false) {
    const tasks = getTasks();
    const alerted = getMap(ALERTED_KEY);
    const snoozed = getMap(SNOOZE_KEY);
    const now = Date.now();

    const urgentList = [];
    tasks.forEach((task) => {
      if (task.completed || !task.dueDate) return;
      const info = getDeadlineInfo(task);
      if (info.isDueSoon || info.isOverdue || (info.isDueToday && task.dueTime)) {
        if (info.isDueSoon || info.isOverdue) {
          urgentList.push({ task, info });
        }
      }
    });

    updateAlertPill(urgentList.length);

    if (manualTrigger) {
      if (urgentList.length > 0) {
        const first = urgentList[0];
        showAlertCard(first.task, first.info, true);
      } else {
        playBuzzer(true);
        showToast("No urgent deadlines right now — buzzer tested!");
      }
      return;
    }

    for (const { task, info } of urgentList) {
      if (snoozed[task.id] && now < snoozed[task.id]) continue;
      const stage = info.isOverdue ? "overdue" : "soon";
      if (alerted[task.id] === stage) continue;

      alerted[task.id] = stage;
      saveMap(ALERTED_KEY, alerted);
      showAlertCard(task, info, true);
      sendDesktopNotification(
        info.isOverdue ? "Task Overdue!" : "Task Deadline Soon!",
        `${task.title} (${info.label})`
      );
      break;
    }
  }

  function updateAlertPill(forcedCount) {
    const pill = document.getElementById("alerts-pill");
    const countEl = document.getElementById("alerts-count-dot");
    if (!pill) return;

    let count = forcedCount;
    if (count === undefined) {
      const stats = getStats();
      count = stats.overdue + stats.dueSoon;
    }

    pill.classList.toggle("has-urgent", count > 0);
    if (countEl) {
      countEl.hidden = count === 0;
      countEl.textContent = String(count);
    }
  }

  function updateSoundButton() {
    const btn = document.getElementById("sound-toggle-btn");
    const label = document.getElementById("sound-label");
    if (!btn) return;
    const on = isSoundEnabled();
    btn.classList.toggle("active-alert", on);
    btn.setAttribute("aria-pressed", String(on));
    if (label) label.textContent = on ? "Buzzer Auto" : "Muted";
  }

  // Theme & Accent
  function applyThemeAndAccent() {
    const isDark = localStorage.getItem(THEME_KEY) === "dark";
    setTheme(isDark);
    const accent = localStorage.getItem(ACCENT_KEY) || "indigo";
    setAccent(accent);
  }

  function setTheme(isDark) {
    document.body.classList.toggle("dark", isDark);
    const btn = document.getElementById("theme-toggle");
    const iconEl = document.getElementById("theme-icon");
    const labelEl = document.getElementById("theme-label");
    if (btn) btn.setAttribute("aria-pressed", String(isDark));
    if (labelEl) labelEl.textContent = isDark ? "Light Mode" : "Dark Mode";
    if (iconEl) {
      iconEl.innerHTML = isDark
        ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>'
        : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';
    }
  }

  function toggleTheme() {
    const isDark = !document.body.classList.contains("dark");
    setTheme(isDark);
    localStorage.setItem(THEME_KEY, isDark ? "dark" : "light");
    return isDark;
  }

  function setAccent(accent) {
    const allowed = ["indigo", "emerald", "ocean", "rose"];
    const clean = allowed.includes(accent) ? accent : "indigo";
    document.body.dataset.accent = clean;
    localStorage.setItem(ACCENT_KEY, clean);
    return clean;
  }

  function getAccent() {
    return localStorage.getItem(ACCENT_KEY) || "indigo";
  }

  // Toast
  function showToast(message, canUndo = false) {
    const toastEl = document.getElementById("toast");
    const msgEl = document.getElementById("toast-message");
    const undoBtn = document.getElementById("toast-undo-btn");
    if (!toastEl || !msgEl) return;

    msgEl.textContent = message;
    if (undoBtn) undoBtn.hidden = !canUndo;
    toastEl.hidden = false;

    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      hideToast();
      lastDeleted = null;
    }, 4500);
  }

  function hideToast() {
    const toastEl = document.getElementById("toast");
    if (toastEl) toastEl.hidden = true;
    if (toastTimer) {
      clearTimeout(toastTimer);
      toastTimer = null;
    }
  }

  // Shared Edit Modal
  function openEditModal(task) {
    const modal = document.getElementById("edit-modal");
    if (!modal) return;
    document.getElementById("edit-task-id").value = task.id;
    document.getElementById("edit-task-title").value = task.title;
    document.getElementById("edit-task-category").value = task.category;
    document.getElementById("edit-task-priority").value = task.priority;
    document.getElementById("edit-task-due").value = task.dueDate || "";
    const dueTimeEl = document.getElementById("edit-task-time");
    if (dueTimeEl) dueTimeEl.value = task.dueTime || "";

    clearError(
      document.getElementById("edit-task-title"),
      document.getElementById("edit-validation-msg")
    );
    modal.hidden = false;
    document.getElementById("edit-task-title").focus();
  }

  function closeEditModal() {
    const modal = document.getElementById("edit-modal");
    if (!modal) return;
    modal.hidden = true;
    clearError(
      document.getElementById("edit-task-title"),
      document.getElementById("edit-validation-msg")
    );
  }

  function initEditModal() {
    const modal = document.getElementById("edit-modal");
    const form = document.getElementById("edit-form");
    if (!modal || !form) return;

    const titleEl = document.getElementById("edit-task-title");
    const errEl = document.getElementById("edit-validation-msg");

    titleEl.addEventListener("input", () => clearError(titleEl, errEl));
    document.getElementById("close-modal-btn").addEventListener("click", closeEditModal);
    document.getElementById("cancel-edit-btn").addEventListener("click", closeEditModal);
    modal.addEventListener("click", (e) => {
      if (e.target === modal) closeEditModal();
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !modal.hidden) closeEditModal();
    });

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const updatedTitle = titleEl.value.trim();
      if (!updatedTitle) {
        showError(titleEl, errEl, "Task name cannot be empty.");
        return;
      }
      const id = document.getElementById("edit-task-id").value;
      const dueTimeEl = document.getElementById("edit-task-time");
      updateTask(id, {
        title: updatedTitle,
        category: document.getElementById("edit-task-category").value,
        priority: document.getElementById("edit-task-priority").value,
        dueDate: document.getElementById("edit-task-due").value || "",
        dueTime: dueTimeEl ? dueTimeEl.value || "" : ""
      });
      closeEditModal();
    });
  }

  // Validation Helpers
  function showError(inputEl, msgEl, message) {
    if (!inputEl || !msgEl) return;
    inputEl.classList.remove("input-error");
    void inputEl.offsetWidth;
    inputEl.classList.add("input-error");
    msgEl.textContent = message;
    inputEl.focus();
  }

  function clearError(inputEl, msgEl) {
    if (!inputEl || !msgEl) return;
    inputEl.classList.remove("input-error");
    msgEl.textContent = "";
  }

  // Shared Task Element Builder
  let draggedTaskId = null;

  function createTaskElement(task, options = {}) {
    const { draggable = false, index = 0 } = options;
    const li = document.createElement("li");
    li.className = `task-item priority-${task.priority}${task.completed ? " completed" : ""}`;
    li.dataset.id = task.id;
    if (li.style) {
      li.style.animationDelay = `${Math.min(index * 40, 280)}ms`;
    }

    if (draggable) {
      li.draggable = true;
      li.addEventListener("dragstart", (e) => {
        draggedTaskId = task.id;
        li.classList.add("dragging");
        if (e.dataTransfer) {
          e.dataTransfer.effectAllowed = "move";
          e.dataTransfer.setData("text/plain", task.id);
        }
      });
      li.addEventListener("dragend", () => {
        draggedTaskId = null;
        li.classList.remove("dragging");
        document.querySelectorAll(".task-item.drag-over").forEach((el) => el.classList.remove("drag-over"));
      });
      li.addEventListener("dragover", (e) => {
        e.preventDefault();
        if (draggedTaskId && draggedTaskId !== task.id) {
          li.classList.add("drag-over");
        }
      });
      li.addEventListener("dragleave", () => {
        li.classList.remove("drag-over");
      });
      li.addEventListener("drop", (e) => {
        e.preventDefault();
        li.classList.remove("drag-over");
        const fromId = draggedTaskId || (e.dataTransfer ? e.dataTransfer.getData("text/plain") : "");
        if (fromId && fromId !== task.id) {
          reorderTasks(fromId, task.id);
        }
      });
    }

    const left = document.createElement("div");
    left.className = "task-left";

    if (draggable) {
      const handle = document.createElement("span");
      handle.className = "drag-handle";
      handle.title = "Drag to reorder";
      handle.setAttribute("aria-label", "Drag to reorder");
      handle.innerHTML =
        '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="9" cy="6" r="1.7"/><circle cx="15" cy="6" r="1.7"/><circle cx="9" cy="12" r="1.7"/><circle cx="15" cy="12" r="1.7"/><circle cx="9" cy="18" r="1.7"/><circle cx="15" cy="18" r="1.7"/></svg>';
      left.appendChild(handle);
    }

    const checkBtn = document.createElement("button");
    checkBtn.type = "button";
    checkBtn.className = "check-btn";
    checkBtn.setAttribute("aria-label", task.completed ? "Mark as pending" : "Mark as complete");
    checkBtn.innerHTML =
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>';
    checkBtn.addEventListener("click", () => toggleTask(task.id, checkBtn));

    const main = document.createElement("div");
    main.className = "task-main";

    const titleEl = document.createElement("div");
    titleEl.className = "task-title";
    titleEl.textContent = task.title;

    const badges = document.createElement("div");
    badges.className = "task-badges";
    badges.appendChild(createBadge(task.category, `badge-category-${task.category}`));
    badges.appendChild(createBadge(`${task.priority} Priority`, `badge-priority-${task.priority}`));

    const deadline = getDeadlineInfo(task);
    if (deadline.hasDeadline) {
      badges.appendChild(createBadge(deadline.label, deadline.badgeClass));
    }

    if (task.completed) {
      badges.appendChild(createBadge("Completed", "badge-status-completed"));
    }

    main.append(titleEl, badges);
    left.append(checkBtn, main);

    const actions = document.createElement("div");
    actions.className = "task-actions";

    const completeBtn = createActionButton(
      task.completed ? "Undo" : "Complete",
      "complete-btn",
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>',
      () => toggleTask(task.id, completeBtn)
    );

    const editBtn = createActionButton(
      "Edit",
      "edit-btn",
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>',
      () => openEditModal(task)
    );

    const deleteBtn = createActionButton(
      "Delete",
      "delete-btn",
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>',
      () => deleteTask(task.id)
    );

    actions.append(completeBtn, editBtn, deleteBtn);
    li.append(left, actions);
    return li;
  }

  function createActionButton(label, extraClass, svgMarkup, onClick) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `action-btn ${extraClass}`;
    btn.innerHTML = svgMarkup;
    const span = document.createElement("span");
    span.textContent = label;
    btn.appendChild(span);
    btn.addEventListener("click", onClick);
    return btn;
  }

  function createBadge(text, extraClass) {
    const span = document.createElement("span");
    span.className = `badge ${extraClass}`;
    span.textContent = text;
    return span;
  }

  function updateSidebarStats() {
    const stats = getStats();
    const pendingBadge = document.getElementById("nav-pending-badge");
    const miniPct = document.getElementById("nav-mini-percent");
    const miniFill = document.getElementById("nav-mini-fill");

    if (pendingBadge) pendingBadge.textContent = String(stats.pending);
    if (miniPct) miniPct.textContent = `${stats.rate}%`;
    if (miniFill && miniFill.style) miniFill.style.width = `${stats.rate}%`;
  }

  function notifyChange() {
    updateSidebarStats();
    updateAlertPill();
    if (typeof changeCallback === "function") {
      changeCallback();
    }
  }

  function injectTopbarAlertControls() {
    const actions = document.querySelector(".topbar-actions");
    if (!actions || document.getElementById("alerts-pill")) return;

    const soundBtn = document.createElement("button");
    soundBtn.type = "button";
    soundBtn.id = "sound-toggle-btn";
    soundBtn.className = "pill-btn";
    soundBtn.innerHTML =
      '<svg class="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/></svg><span id="sound-label">Buzzer Auto</span>';
    soundBtn.addEventListener("click", () => {
      const next = !isSoundEnabled();
      setSoundEnabled(next);
      if (!next) stopAlarmBuzzerLoop();
      showToast(next ? "Deadline buzzer set to Auto-On." : "Deadline buzzer muted.");
    });

    const alertsBtn = document.createElement("button");
    alertsBtn.type = "button";
    alertsBtn.id = "alerts-pill";
    alertsBtn.className = "pill-btn";
    alertsBtn.innerHTML =
      '<svg class="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg><span>Alerts</span><span id="alerts-count-dot" class="alert-count-dot" hidden>0</span>';
    alertsBtn.addEventListener("click", () => checkDeadlines(true));

    actions.insertBefore(soundBtn, actions.firstChild);
    actions.insertBefore(alertsBtn, actions.firstChild);
    updateSoundButton();
  }

  function initShell(activePage, onChange) {
    changeCallback = onChange || null;
    applyThemeAndAccent();
    injectTopbarAlertControls();
    ensureAlertBanner();

    document.querySelectorAll(".nav-link[data-page]").forEach((link) => {
      link.classList.toggle("active", link.dataset.page === activePage);
    });

    const dateEl = document.getElementById("today-date-text");
    if (dateEl) {
      dateEl.textContent = new Date().toLocaleDateString(undefined, {
        weekday: "short",
        month: "short",
        day: "numeric"
      });
    }

    const themeBtn = document.getElementById("theme-toggle");
    if (themeBtn) {
      themeBtn.addEventListener("click", () => {
        toggleTheme();
        if (typeof changeCallback === "function") changeCallback();
      });
    }

    const menuBtn = document.getElementById("mobile-menu-btn");
    const navRail = document.getElementById("nav-rail");
    const navBackdrop = document.getElementById("nav-backdrop");
    if (menuBtn && navRail && navBackdrop) {
      const toggleNav = (open) => {
        navRail.classList.toggle("open", open);
        navBackdrop.classList.toggle("open", open);
      };
      menuBtn.addEventListener("click", () => toggleNav(true));
      navBackdrop.addEventListener("click", () => toggleNav(false));
    }

    const undoBtn = document.getElementById("toast-undo-btn");
    if (undoBtn) {
      undoBtn.addEventListener("click", undoDelete);
    }

    // Unlock Web Audio on user interaction so automatic deadline buzzer can sound immediately
    document.addEventListener("pointerdown", unlockAudio, { once: true });
    document.addEventListener("keydown", unlockAudio, { once: true });

    initEditModal();
    updateSidebarStats();
    checkDeadlines();

    if (reminderInterval) clearInterval(reminderInterval);
    reminderInterval = setInterval(() => checkDeadlines(), 5000);
  }

  return {
    PRIORITY_WEIGHT,
    getTasks,
    saveTasks,
    getPrefs,
    savePrefs,
    addTask,
    toggleTask,
    reorderTasks,
    launchConfetti,
    updateTask,
    deleteTask,
    clearCompleted,
    getStats,
    getDeadlineInfo,
    getTodayISO,
    formatDate,
    formatTime,
    playBuzzer,
    isSoundEnabled,
    setSoundEnabled,
    requestNotificationPermission,
    checkDeadlines,
    toggleTheme,
    setTheme,
    setAccent,
    getAccent,
    showToast,
    showError,
    clearError,
    createTaskElement,
    openEditModal,
    initShell
  };
})();
