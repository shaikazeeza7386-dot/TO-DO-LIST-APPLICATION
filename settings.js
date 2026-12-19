(() => {
  const defaultCatSelect = document.getElementById("pref-default-category");
  const defaultPriSelect = document.getElementById("pref-default-priority");
  const swatchBtns = document.querySelectorAll(".swatch-btn");
  const confirmModal = document.getElementById("confirm-modal");

  TodoApp.initShell("settings", renderSettings);

  const prefs = TodoApp.getPrefs();
  defaultCatSelect.value = prefs.defaultCategory;
  defaultPriSelect.value = prefs.defaultPriority;

  document.getElementById("settings-theme-btn").addEventListener("click", () => {
    const isDark = TodoApp.toggleTheme();
    TodoApp.showToast(isDark ? "Dark Mode enabled." : "Light Mode enabled.");
  });

  swatchBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const accent = TodoApp.setAccent(btn.dataset.accent);
      updateSwatches(accent);
      TodoApp.showToast(`Accent updated to ${accent}.`);
    });
  });

  defaultCatSelect.addEventListener("change", () => {
    const current = TodoApp.getPrefs();
    TodoApp.savePrefs({ ...current, defaultCategory: defaultCatSelect.value });
    TodoApp.showToast("Default category saved.");
  });

  defaultPriSelect.addEventListener("change", () => {
    const current = TodoApp.getPrefs();
    TodoApp.savePrefs({ ...current, defaultPriority: defaultPriSelect.value });
    TodoApp.showToast("Default priority saved.");
  });

  document.getElementById("settings-enable-notif").addEventListener("click", () => {
    TodoApp.requestNotificationPermission();
  });

  document.getElementById("load-demo-btn").addEventListener("click", () => {
    const today = TodoApp.getTodayISO();
    const d = new Date();
    const soon = new Date(d.getTime() + 10 * 60 * 1000);
    const soonTime = `${String(soon.getHours()).padStart(2, "0")}:${String(soon.getMinutes()).padStart(2, "0")}`;
    const addDays = (days) => {
      const copy = new Date(d);
      copy.setDate(copy.getDate() + days);
      return [
        copy.getFullYear(),
        String(copy.getMonth() + 1).padStart(2, "0"),
        String(copy.getDate()).padStart(2, "0")
      ].join("-");
    };

    const sample = [
      { id: `demo_1_${Date.now()}`, title: "Finalize JavaScript portfolio project", category: "Work", priority: "High", dueDate: today, dueTime: soonTime, completed: false, createdAt: Date.now() },
      { id: `demo_2_${Date.now()}`, title: "Revise CSS Grid & Flexbox notes", category: "Study", priority: "Medium", dueDate: addDays(2), dueTime: "18:00", completed: false, createdAt: Date.now() - 1000 },
      { id: `demo_3_${Date.now()}`, title: "Prepare sprint review presentation", category: "Work", priority: "High", dueDate: addDays(-1), dueTime: "10:00", completed: false, createdAt: Date.now() - 2000 },
      { id: `demo_4_${Date.now()}`, title: "Evening workout & hydration goal", category: "Personal", priority: "Low", dueDate: today, dueTime: "19:30", completed: true, createdAt: Date.now() - 3000 },
      { id: `demo_5_${Date.now()}`, title: "Complete algorithms practice set", category: "Study", priority: "High", dueDate: addDays(4), dueTime: "20:00", completed: true, createdAt: Date.now() - 4000 }
    ];

    const existing = TodoApp.getTasks();
    TodoApp.saveTasks([...sample, ...existing]);
    renderSettings();
    TodoApp.checkDeadlines();
    TodoApp.showToast("Loaded 5 demo tasks (1 due in 10 minutes!).");
  });

  document.getElementById("export-btn").addEventListener("click", () => {
    const tasks = TodoApp.getTasks();
    const blob = new Blob([JSON.stringify(tasks, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `my-todo-backup-${TodoApp.getTodayISO()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    TodoApp.showToast("Exported tasks backup JSON.");
  });

  document.getElementById("import-file").addEventListener("change", (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (!Array.isArray(parsed)) throw new Error("Invalid format");
        const valid = parsed
          .filter((item) => item && typeof item.title === "string" && item.title.trim())
          .map((item) => ({
            id: String(item.id || `imp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`),
            title: item.title.trim(),
            category: ["Study", "Personal", "Work"].includes(item.category) ? item.category : "Personal",
            priority: ["High", "Medium", "Low"].includes(item.priority) ? item.priority : "Medium",
            dueDate: typeof item.dueDate === "string" ? item.dueDate : "",
            dueTime: typeof item.dueTime === "string" ? item.dueTime : "",
            completed: Boolean(item.completed),
            createdAt: Number(item.createdAt) || Date.now()
          }));
        TodoApp.saveTasks(valid);
        renderSettings();
        TodoApp.showToast(`Imported ${valid.length} task${valid.length === 1 ? "" : "s"}.`);
      } catch {
        TodoApp.showToast("Invalid JSON file. Please select a valid backup.");
      }
      e.target.value = "";
    };
    reader.readAsText(file);
  });

  document.getElementById("settings-clear-completed").addEventListener("click", () => {
    const removed = TodoApp.clearCompleted();
    if (removed === 0) TodoApp.showToast("No completed tasks to clear.");
  });

  document.getElementById("reset-all-btn").addEventListener("click", () => {
    confirmModal.hidden = false;
  });

  document.getElementById("close-confirm-btn").addEventListener("click", () => {
    confirmModal.hidden = true;
  });

  document.getElementById("cancel-confirm-btn").addEventListener("click", () => {
    confirmModal.hidden = true;
  });

  document.getElementById("confirm-reset-btn").addEventListener("click", () => {
    TodoApp.saveTasks([]);
    localStorage.removeItem("todo_alerted_v1");
    localStorage.removeItem("todo_snooze_v1");
    confirmModal.hidden = true;
    renderSettings();
    TodoApp.showToast("All tasks cleared from Local Storage.");
  });

  function updateSwatches(activeAccent) {
    swatchBtns.forEach((b) => b.classList.toggle("active", b.dataset.accent === activeAccent));
  }

  function renderSettings() {
    updateSwatches(TodoApp.getAccent());
    const tasks = TodoApp.getTasks();
    const raw = localStorage.getItem("todo_tasks_v1") || "[]";
    const byteLen = typeof Blob === "function" ? new Blob([raw]).size : raw.length;
    const kb = (byteLen / 1024).toFixed(2);
    document.getElementById("storage-status-text").textContent =
      `${tasks.length} task${tasks.length === 1 ? "" : "s"} saved locally in this browser.`;
    document.getElementById("storage-size-pill").textContent = `${kb} KB`;
  }

  renderSettings();
})();
