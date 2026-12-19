(() => {
  const RING_CIRCUMFERENCE = 2 * Math.PI * 50;

  TodoApp.initShell("analytics", renderAnalytics);

  function renderBars(containerId, items) {
    const container = document.getElementById(containerId);
    container.innerHTML = "";

    items.forEach(({ label, count, total, color }) => {
      const pct = total === 0 ? 0 : Math.round((count / total) * 100);
      const row = document.createElement("div");

      const top = document.createElement("div");
      top.className = "bar-row-top";
      const leftSpan = document.createElement("span");
      leftSpan.textContent = label;
      const rightSpan = document.createElement("span");
      rightSpan.textContent = `${count} (${pct}%)`;
      top.append(leftSpan, rightSpan);

      const track = document.createElement("div");
      track.className = "bar-track";
      const fill = document.createElement("div");
      fill.className = "bar-fill";
      fill.style.width = `${pct}%`;
      fill.style.background = color;
      track.appendChild(fill);

      row.append(top, track);
      container.appendChild(row);
    });
  }

  function renderAnalytics() {
    const tasks = TodoApp.getTasks();
    const stats = TodoApp.getStats(tasks);

    document.getElementById("an-total").textContent = String(stats.total);
    document.getElementById("an-completed").textContent = String(stats.completed);
    document.getElementById("an-pending").textContent = String(stats.pending);
    document.getElementById("an-overdue").textContent = String(stats.overdue);

    document.getElementById("an-rate-pill").textContent = `${stats.rate}%`;
    document.getElementById("an-ring-percent").textContent = `${stats.rate}%`;

    const offset = RING_CIRCUMFERENCE - (stats.rate / 100) * RING_CIRCUMFERENCE;
    const circle = document.getElementById("an-ring-circle");
    if (circle && circle.style) circle.style.strokeDashoffset = String(offset);

    const titleEl = document.getElementById("an-health-title");
    const subEl = document.getElementById("an-health-subtitle");
    if (stats.total === 0) {
      titleEl.textContent = "No tasks recorded yet";
      subEl.textContent = "Add tasks from Dashboard or All Tasks to see live insights.";
    } else if (stats.rate === 100) {
      titleEl.textContent = "100% Completion Achieved";
      subEl.textContent = "Every single task in your workspace is completed!";
    } else if (stats.overdue > 0) {
      titleEl.textContent = `${stats.overdue} overdue task${stats.overdue > 1 ? "s" : ""} need attention`;
      subEl.textContent = "Visit the Calendar page to reschedule or complete overdue items.";
    } else {
      titleEl.textContent = "Healthy task momentum";
      subEl.textContent = `${stats.pending} pending task${stats.pending === 1 ? "" : "s"} remaining with zero overdue deadlines.`;
    }

    document.getElementById("an-high-pending").textContent = String(stats.highPending);
    document.getElementById("an-due-today").textContent = String(stats.dueToday);
    document.getElementById("an-scheduled").textContent = String(tasks.filter((t) => Boolean(t.dueDate)).length);

    renderBars("category-bars", [
      { label: "Study", count: tasks.filter((t) => t.category === "Study").length, total: stats.total, color: "#8b5cf6" },
      { label: "Personal", count: tasks.filter((t) => t.category === "Personal").length, total: stats.total, color: "#0ea5e9" },
      { label: "Work", count: tasks.filter((t) => t.category === "Work").length, total: stats.total, color: "#f97316" }
    ]);

    renderBars("priority-bars", [
      { label: "High Priority", count: tasks.filter((t) => t.priority === "High").length, total: stats.total, color: "#ef4444" },
      { label: "Medium Priority", count: tasks.filter((t) => t.priority === "Medium").length, total: stats.total, color: "#f59e0b" },
      { label: "Low Priority", count: tasks.filter((t) => t.priority === "Low").length, total: stats.total, color: "#10b981" }
    ]);
  }

  renderAnalytics();
})();
