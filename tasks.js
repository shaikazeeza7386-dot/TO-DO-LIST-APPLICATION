(() => {
  const params = new URLSearchParams(window.location.search);
  let statusFilter = ["all", "pending", "completed"].includes(params.get("filter"))
    ? params.get("filter")
    : "all";
  let categoryFilter = ["all", "Study", "Personal", "Work"].includes(params.get("category"))
    ? params.get("category")
    : "all";
  let priorityFilter = ["all", "High", "Medium", "Low"].includes(params.get("priority"))
    ? params.get("priority")
    : "all";
  let sortBy = "newest";
  let searchQuery = "";

  const taskForm = document.getElementById("task-form");
  const taskInput = document.getElementById("task-input");
  const taskCategory = document.getElementById("task-category");
  const taskPriority = document.getElementById("task-priority");
  const taskDueDate = document.getElementById("task-due-date");
  const taskDueTime = document.getElementById("task-due-time");
  const validationMsg = document.getElementById("validation-msg");

  const searchInput = document.getElementById("search-input");
  const filterButtons = document.querySelectorAll(".filter-btn");
  const categoryButtons = document.querySelectorAll(".cat-btn");
  const prioritySelect = document.getElementById("priority-filter");
  const sortSelect = document.getElementById("sort-select");
  const clearCompletedBtn = document.getElementById("clear-completed-btn");

  const prefs = TodoApp.getPrefs();
  taskCategory.value = categoryFilter !== "all" ? categoryFilter : prefs.defaultCategory;
  taskPriority.value = prefs.defaultPriority;

  TodoApp.initShell("tasks", render);

  if (params.get("new") === "1" && taskInput && typeof taskInput.focus === "function") {
    taskInput.focus();
  }

  // Sync initial button states from URL params
  filterButtons.forEach((b) => b.classList.toggle("active", b.dataset.filter === statusFilter));
  categoryButtons.forEach((b) => b.classList.toggle("active", b.dataset.category === categoryFilter));
  if (prioritySelect) prioritySelect.value = priorityFilter;

  taskInput.addEventListener("input", () => TodoApp.clearError(taskInput, validationMsg));

  taskForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const title = taskInput.value.trim();
    if (!title) {
      TodoApp.showError(taskInput, validationMsg, "Please enter a task before adding.");
      return;
    }
    TodoApp.addTask({
      title,
      category: taskCategory.value,
      priority: taskPriority.value,
      dueDate: taskDueDate.value || "",
      dueTime: taskDueTime.value || ""
    });
    taskInput.value = "";
    taskDueDate.value = "";
    taskDueTime.value = "";
    TodoApp.clearError(taskInput, validationMsg);
    taskInput.focus();
  });

  searchInput.addEventListener("input", (e) => {
    searchQuery = e.target.value.trim().toLowerCase();
    render();
  });

  filterButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      statusFilter = btn.dataset.filter;
      filterButtons.forEach((b) => b.classList.toggle("active", b === btn));
      render();
    });
  });

  categoryButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      categoryFilter = btn.dataset.category;
      categoryButtons.forEach((b) => b.classList.toggle("active", b === btn));
      render();
    });
  });

  prioritySelect.addEventListener("change", (e) => {
    priorityFilter = e.target.value;
    render();
  });

  sortSelect.addEventListener("change", (e) => {
    sortBy = e.target.value;
    render();
  });

  clearCompletedBtn.addEventListener("click", () => {
    TodoApp.clearCompleted();
  });

  document.addEventListener("keydown", (e) => {
    const activeTag = document.activeElement ? document.activeElement.tagName : "";
    const modal = document.getElementById("edit-modal");
    if (
      e.key === "/" &&
      modal &&
      modal.hidden &&
      activeTag !== "INPUT" &&
      activeTag !== "TEXTAREA" &&
      activeTag !== "SELECT"
    ) {
      e.preventDefault();
      searchInput.focus();
    }
  });

  function getFilteredTasks(tasks) {
    const filtered = tasks.filter((t) => {
      if (statusFilter === "completed" && !t.completed) return false;
      if (statusFilter === "pending" && t.completed) return false;
      if (categoryFilter !== "all" && t.category !== categoryFilter) return false;
      if (priorityFilter !== "all" && t.priority !== priorityFilter) return false;
      if (searchQuery && !t.title.toLowerCase().includes(searchQuery)) return false;
      return true;
    });

    if (sortBy === "priority") {
      return [...filtered].sort((a, b) => {
        if (a.completed !== b.completed) return a.completed ? 1 : -1;
        return (TodoApp.PRIORITY_WEIGHT[b.priority] || 0) - (TodoApp.PRIORITY_WEIGHT[a.priority] || 0);
      });
    }

    if (sortBy === "due") {
      return [...filtered].sort((a, b) => {
        if (a.completed !== b.completed) return a.completed ? 1 : -1;
        if (!a.dueDate && !b.dueDate) return 0;
        if (!a.dueDate) return 1;
        if (!b.dueDate) return -1;
        return `${a.dueDate} ${a.dueTime || "23:59"}`.localeCompare(`${b.dueDate} ${b.dueTime || "23:59"}`);
      });
    }

    return filtered;
  }

  function render() {
    const tasks = TodoApp.getTasks();
    const stats = TodoApp.getStats(tasks);

    clearCompletedBtn.hidden = stats.completed === 0;
    document.getElementById("summary-counts").textContent =
      `${stats.total} Total · ${stats.pending} Pending · ${stats.completed} Done`;

    const labels = { all: "All Tasks", pending: "Pending Tasks", completed: "Completed Tasks" };
    const headingParts = [labels[statusFilter] || "All Tasks"];
    if (categoryFilter !== "all") headingParts.push(categoryFilter);
    if (priorityFilter !== "all") headingParts.push(`${priorityFilter} Priority`);
    document.getElementById("list-heading").textContent = headingParts.join(" · ");

    const visible = getFilteredTasks(tasks);
    document.getElementById("visible-count").textContent = `${visible.length} shown`;

    const listEl = document.getElementById("task-list");
    const emptyEl = document.getElementById("empty-state");
    const dragHint = document.getElementById("drag-hint");
    const isCustomOrder = sortBy === "newest";
    if (dragHint) dragHint.hidden = !isCustomOrder || visible.length < 2;

    listEl.innerHTML = "";

    if (visible.length === 0) {
      emptyEl.hidden = false;
      document.getElementById("empty-title").textContent =
        tasks.length === 0 ? "No tasks yet" : "No matching tasks";
      document.getElementById("empty-subtitle").textContent =
        tasks.length === 0
          ? "Add your first task above to get started."
          : "Try adjusting your search or filter selections.";
      return;
    }

    emptyEl.hidden = true;
    const frag = document.createDocumentFragment();
    visible.forEach((task, idx) =>
      frag.appendChild(TodoApp.createTaskElement(task, { draggable: isCustomOrder, index: idx }))
    );
    listEl.appendChild(frag);
  }

  render();
})();
