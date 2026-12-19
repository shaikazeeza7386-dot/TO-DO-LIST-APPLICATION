(() => {
  const todayISO = TodoApp.getTodayISO();
  let selectedDate = todayISO;
  let currentYear = new Date().getFullYear();
  let currentMonth = new Date().getMonth();

  const monthTitleEl = document.getElementById("calendar-month-title");
  const gridEl = document.getElementById("calendar-grid");
  const calForm = document.getElementById("cal-add-form");
  const calInput = document.getElementById("cal-task-input");
  const calTime = document.getElementById("cal-task-time");
  const calValidation = document.getElementById("cal-validation-msg");

  TodoApp.initShell("calendar", renderAll);

  document.getElementById("prev-month-btn").addEventListener("click", () => {
    currentMonth -= 1;
    if (currentMonth < 0) {
      currentMonth = 11;
      currentYear -= 1;
    }
    renderAll();
  });

  document.getElementById("next-month-btn").addEventListener("click", () => {
    currentMonth += 1;
    if (currentMonth > 11) {
      currentMonth = 0;
      currentYear += 1;
    }
    renderAll();
  });

  document.getElementById("today-btn").addEventListener("click", () => {
    const now = new Date();
    currentYear = now.getFullYear();
    currentMonth = now.getMonth();
    selectedDate = todayISO;
    renderAll();
  });

  calInput.addEventListener("input", () => TodoApp.clearError(calInput, calValidation));

  calForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const title = calInput.value.trim();
    if (!title) {
      TodoApp.showError(calInput, calValidation, "Please enter a task before scheduling.");
      return;
    }
    const prefs = TodoApp.getPrefs();
    TodoApp.addTask({
      title,
      category: prefs.defaultCategory,
      priority: prefs.defaultPriority,
      dueDate: selectedDate,
      dueTime: calTime ? calTime.value || "" : ""
    });
    calInput.value = "";
    if (calTime) calTime.value = "";
    TodoApp.clearError(calInput, calValidation);
  });

  function toISO(year, month, day) {
    return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  }

  function renderCalendar(tasks) {
    const monthDate = new Date(currentYear, currentMonth, 1);
    monthTitleEl.textContent = monthDate.toLocaleDateString(undefined, {
      month: "long",
      year: "numeric"
    });

    const firstWeekday = monthDate.getDay();
    const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
    const prevMonthDays = new Date(currentYear, currentMonth, 0).getDate();

    const byDate = {};
    tasks.forEach((t) => {
      if (!t.dueDate) return;
      byDate[t.dueDate] = byDate[t.dueDate] || [];
      byDate[t.dueDate].push(t);
    });

    gridEl.innerHTML = "";
    const totalCells = Math.ceil((firstWeekday + daysInMonth) / 7) * 7;

    for (let i = 0; i < totalCells; i++) {
      let cellYear = currentYear;
      let cellMonth = currentMonth;
      let dayNum;
      let isOtherMonth = false;

      if (i < firstWeekday) {
        dayNum = prevMonthDays - firstWeekday + i + 1;
        cellMonth -= 1;
        if (cellMonth < 0) {
          cellMonth = 11;
          cellYear -= 1;
        }
        isOtherMonth = true;
      } else if (i >= firstWeekday + daysInMonth) {
        dayNum = i - (firstWeekday + daysInMonth) + 1;
        cellMonth += 1;
        if (cellMonth > 11) {
          cellMonth = 0;
          cellYear += 1;
        }
        isOtherMonth = true;
      } else {
        dayNum = i - firstWeekday + 1;
      }

      const iso = toISO(cellYear, cellMonth, dayNum);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "cal-day";
      if (isOtherMonth) btn.classList.add("other-month");
      if (iso === todayISO) btn.classList.add("today");
      if (iso === selectedDate) btn.classList.add("selected");

      const numSpan = document.createElement("span");
      numSpan.className = "cal-day-num";
      numSpan.textContent = String(dayNum);

      const dotsWrap = document.createElement("div");
      dotsWrap.className = "cal-dots";
      const dayTasks = byDate[iso] || [];
      dayTasks.slice(0, 5).forEach((t) => {
        const dot = document.createElement("span");
        dot.className = `cal-dot ${t.completed ? "cal-dot-done" : `cal-dot-${t.priority}`}`;
        dotsWrap.appendChild(dot);
      });

      btn.append(numSpan, dotsWrap);
      btn.addEventListener("click", () => {
        selectedDate = iso;
        if (isOtherMonth) {
          currentYear = cellYear;
          currentMonth = cellMonth;
        }
        renderAll();
      });
      gridEl.appendChild(btn);
    }
  }

  function renderAgenda(tasks) {
    document.getElementById("agenda-date-title").textContent =
      selectedDate === todayISO ? `Today · ${TodoApp.formatDate(selectedDate)}` : TodoApp.formatDate(selectedDate);

    const dayTasks = tasks.filter((t) => t.dueDate === selectedDate);
    document.getElementById("agenda-count").textContent = `${dayTasks.length} task${dayTasks.length === 1 ? "" : "s"}`;

    const listEl = document.getElementById("agenda-list");
    const emptyEl = document.getElementById("agenda-empty");
    listEl.innerHTML = "";

    if (dayTasks.length === 0) {
      emptyEl.hidden = false;
      return;
    }

    emptyEl.hidden = true;
    const frag = document.createDocumentFragment();
    dayTasks.forEach((task) => frag.appendChild(TodoApp.createTaskElement(task)));
    listEl.appendChild(frag);
  }

  function renderOverdue(tasks) {
    const overdue = tasks
      .filter((t) => !t.completed && t.dueDate && TodoApp.getDeadlineInfo(t).isOverdue)
      .sort((a, b) => `${a.dueDate} ${a.dueTime || "23:59"}`.localeCompare(`${b.dueDate} ${b.dueTime || "23:59"}`));

    document.getElementById("overdue-count-pill").textContent = `${overdue.length} overdue`;

    const listEl = document.getElementById("overdue-list");
    const emptyEl = document.getElementById("overdue-empty");
    listEl.innerHTML = "";

    if (overdue.length === 0) {
      emptyEl.hidden = false;
      return;
    }

    emptyEl.hidden = true;
    const frag = document.createDocumentFragment();
    overdue.forEach((task) => frag.appendChild(TodoApp.createTaskElement(task)));
    listEl.appendChild(frag);
  }

  function renderAll() {
    const tasks = TodoApp.getTasks();
    renderCalendar(tasks);
    renderAgenda(tasks);
    renderOverdue(tasks);
  }

  renderAll();
})();
