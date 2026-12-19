(() => {
  const RING_CIRCUMFERENCE = 2 * Math.PI * 50;

  // Pomodoro Focus Timer State
  let modeSeconds = 25 * 60;
  let remainingSeconds = modeSeconds;
  let timerId = null;

  const timerDisplay = document.getElementById("timer-display");
  const timerRingLabel = document.getElementById("timer-ring-label");
  const timerRingCircle = document.getElementById("timer-ring-circle");
  const timerStatusText = document.getElementById("timer-status-text");
  const timerStartBtn = document.getElementById("timer-start-btn");
  const timerResetBtn = document.getElementById("timer-reset-btn");
  const timerCustomInput = document.getElementById("timer-custom-minutes");
  const timerSetBtn = document.getElementById("timer-set-btn");
  const modeButtons = document.querySelectorAll(".timer-mode-btn");

  TodoApp.initShell("dashboard", renderDashboard);

  document.getElementById("hero-enable-notif").addEventListener("click", () => {
    TodoApp.requestNotificationPermission();
  });

  function applyCustomMinutes(mins) {
    const clean = Math.min(180, Math.max(1, Math.round(Number(mins) || 25)));
    pauseTimer();
    modeSeconds = clean * 60;
    remainingSeconds = modeSeconds;
    timerCustomInput.value = String(clean);
    modeButtons.forEach((b) => b.classList.toggle("active", Number(b.dataset.minutes) === clean));
    timerStatusText.textContent = `Timer set to ${clean} minute${clean === 1 ? "" : "s"}.`;
    renderTimer();
  }

  modeButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      applyCustomMinutes(btn.dataset.minutes);
    });
  });

  timerSetBtn.addEventListener("click", () => {
    applyCustomMinutes(timerCustomInput.value);
    TodoApp.showToast(`Focus timer set to ${timerCustomInput.value} min.`);
  });

  timerCustomInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      applyCustomMinutes(timerCustomInput.value);
      TodoApp.showToast(`Focus timer set to ${timerCustomInput.value} min.`);
    }
  });

  timerStartBtn.addEventListener("click", () => {
    if (timerId) {
      pauseTimer();
    } else {
      startTimer();
    }
  });

  timerResetBtn.addEventListener("click", () => {
    pauseTimer();
    remainingSeconds = modeSeconds;
    timerStatusText.textContent = "Timer reset and ready.";
    renderTimer();
  });

  function startTimer() {
    if (remainingSeconds <= 0) remainingSeconds = modeSeconds;
    timerStartBtn.textContent = "Pause";
    timerStatusText.textContent = "Focus session in progress...";
    timerId = setInterval(() => {
      remainingSeconds -= 1;
      if (remainingSeconds <= 0) {
        remainingSeconds = 0;
        pauseTimer();
        TodoApp.playBuzzer(true);
        TodoApp.launchConfetti(timerStartBtn);
        TodoApp.showToast("Focus session complete! Great work.");
        timerStatusText.textContent = "Session completed! Take a breather.";
      }
      renderTimer();
    }, 1000);
  }

  function pauseTimer() {
    if (timerId) {
      clearInterval(timerId);
      timerId = null;
    }
    timerStartBtn.textContent =
      remainingSeconds < modeSeconds && remainingSeconds > 0 ? "Resume" : "Start Focus";
  }

  function renderTimer() {
    const mins = Math.floor(remainingSeconds / 60);
    const secs = remainingSeconds % 60;
    timerDisplay.textContent = `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
    timerRingLabel.textContent = `${Math.ceil(remainingSeconds / 60)}m`;

    const progress = modeSeconds === 0 ? 1 : remainingSeconds / modeSeconds;
    const offset = RING_CIRCUMFERENCE * (1 - progress);
    if (timerRingCircle && timerRingCircle.style) {
      timerRingCircle.style.strokeDashoffset = String(offset);
    }
  }

  function updateHeroGreeting(stats) {
    const hour = new Date().getHours();
    const greet = hour < 12 ? "Good Morning!" : hour < 17 ? "Good Afternoon!" : "Good Evening!";
    const greetingEl = document.getElementById("hero-greeting");
    const subEl = document.getElementById("hero-subtext");
    const clockEl = document.getElementById("hero-live-clock");

    if (clockEl) {
      clockEl.textContent = `Live Clock · ${new Date().toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}`;
    }

    if (greetingEl) {
      greetingEl.textContent =
        stats.overdue + stats.dueSoon > 0
          ? `${greet} You have ${stats.overdue + stats.dueSoon} urgent deadline${stats.overdue + stats.dueSoon > 1 ? "s" : ""}.`
          : `${greet} Stay focused and crush today's goals.`;
    }

    if (subEl) {
      subEl.textContent =
        stats.pending === 0
          ? "Zero pending tasks. Open All Tasks to plan your day."
          : `${stats.pending} pending task${stats.pending === 1 ? "" : "s"} · Buzzer turns on automatically when any deadline arrives.`;
    }
  }

  function renderDashboard() {
    const tasks = TodoApp.getTasks();
    const stats = TodoApp.getStats(tasks);

    updateHeroGreeting(stats);

    document.getElementById("total-count").textContent = String(stats.total);
    document.getElementById("pending-count").textContent = String(stats.pending);
    document.getElementById("completed-count").textContent = String(stats.completed);
    document.getElementById("rate-count").textContent = `${stats.rate}%`;

    const offset = RING_CIRCUMFERENCE - (stats.rate / 100) * RING_CIRCUMFERENCE;
    const circle = document.getElementById("progress-ring-circle");
    if (circle && circle.style) circle.style.strokeDashoffset = String(offset);

    document.getElementById("ring-percent").textContent = `${stats.rate}%`;
    document.getElementById("high-priority-count").textContent = String(stats.highPending);
    document.getElementById("due-soon-count").textContent = String(stats.overdue + stats.dueToday);
    document.getElementById("mini-completed-count").textContent = String(stats.completed);

    const motEl = document.getElementById("motivation-text");
    if (stats.total === 0) motEl.textContent = "Ready to plan your day.";
    else if (stats.completed === stats.total) motEl.textContent = "All tasks complete. Outstanding!";
    else motEl.textContent = `${stats.completed} of ${stats.total} tasks completed.`;

    ["Study", "Personal", "Work"].forEach((cat) => {
      const count = tasks.filter((t) => t.category === cat).length;
      const el = document.getElementById(`cat-count-${cat}`);
      if (el) el.textContent = `${count} task${count === 1 ? "" : "s"}`;
    });

    const listEl = document.getElementById("dashboard-task-list");
    const emptyEl = document.getElementById("dashboard-empty");
    const pendingFocus = tasks
      .filter((t) => !t.completed)
      .sort((a, b) => {
        const pw = (TodoApp.PRIORITY_WEIGHT[b.priority] || 0) - (TodoApp.PRIORITY_WEIGHT[a.priority] || 0);
        if (pw !== 0) return pw;
        if (!a.dueDate && !b.dueDate) return 0;
        if (!a.dueDate) return 1;
        if (!b.dueDate) return -1;
        return `${a.dueDate} ${a.dueTime || "23:59"}`.localeCompare(`${b.dueDate} ${b.dueTime || "23:59"}`);
      })
      .slice(0, 5);

    listEl.innerHTML = "";
    if (pendingFocus.length === 0) {
      emptyEl.hidden = false;
      return;
    }
    emptyEl.hidden = true;
    const frag = document.createDocumentFragment();
    pendingFocus.forEach((task, idx) =>
      frag.appendChild(TodoApp.createTaskElement(task, { index: idx }))
    );
    listEl.appendChild(frag);
  }

  renderTimer();
  renderDashboard();
})();
