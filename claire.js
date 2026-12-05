"use strict";

const $ = (id) => document.getElementById(id);
const dates = (options) => new Intl.DateTimeFormat("es-CO", options);
const fullDate = dates({ dateStyle: "full" });
const shortDate = dates({ day: "numeric", month: "short" });
const monthDate = dates({ month: "long" });
const weekdays = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];
const empty = () => ({ entries: [], habits: [], checks: {}, notes: {}, moods: {}, routine: [], overrides: {}, started: false });
const storageKey = "claire-agenda-v1:" + new URL(".", location.href).pathname;
let state = empty();
let readable = true;
try {
  const saved = JSON.parse(localStorage.getItem(storageKey));
  if (saved) state = { ...state, ...saved };
} catch {
  readable = false;
  status("No se pudo abrir tu agenda. Revisa el almacenamiento de Safari.");
}

function parse(day) { return new Date(day + "T12:00:00"); }
function iso(date = new Date()) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
}
function shift(day, amount) {
  const date = parse(day);
  date.setDate(date.getDate() + amount);
  return iso(date);
}
function weekIndex(day) { return (parse(day).getDay() + 6) % 7; }
function status(message) { $("status").textContent = message; }
function save(next, message) {
  try {
    if (!readable) throw Error("Almacenamiento inaccesible");
    localStorage.setItem(storageKey, JSON.stringify(next));
    state = next;
    status(message);
    return true;
  } catch {
    status("No se pudo guardar. Revisa el espacio y el almacenamiento de Safari.");
    return false;
  }
}
function node(tag, text, className) {
  const element = document.createElement(tag);
  if (text) element.textContent = text;
  if (className) element.className = className;
  return element;
}
function button(text, listener) {
  const element = node("button", text);
  element.type = "button";
  element.addEventListener("click", listener);
  return element;
}
function external(text, url) {
  const link = node("a", text);
  Object.assign(link, { href: url, target: "_blank", rel: "noopener noreferrer" });
  return link;
}

let selected = iso();
let view = "day";
let dirtyReflection = false;
let activeEntry;
const entryDialog = $("entry-dialog");
const entryForm = $("entry-form");
const note = $("journal-form").elements.namedItem("note");
const moodField = $("mood-form").elements.namedItem("mood");

function setView(next, day = selected) {
  if (day !== selected && dirtyReflection && !confirm("¿Cambiar de día sin guardar la reflexión?")) return;
  if (day !== selected) {
    dirtyReflection = false;
    $("journal").open = false;
  }
  selected = day;
  view = next;
  draw();
}

function planned(day) {
  const overrides = state.overrides[day] || {};
  const routine = state.routine.filter((block) => block.weekday === weekIndex(day))
    .filter((block) => overrides[block.id] !== null)
    .map((block) => ({
      ...block, ...overrides[block.id], kind: "Rutina", day, routine: true
    }));
  const entries = state.entries.filter((entry) => entry.day <= day && (entry.until || entry.day) >= day);
  const milestones = datedMilestones().filter((milestone) => milestone.day === day);
  return [...routine, ...entries, ...milestones].sort((first, second) =>
    (first.time || "99").localeCompare(second.time || "99")
  );
}

function datedMilestones() {
  return state.entries.filter((entry) => entry.kind === "Proyecto o meta").flatMap((project) =>
    (project.milestones || []).map((milestone, index) => ({
      ...milestone, id: project.id + "-" + index, kind: "Hito", area: project.area,
      time: "", title: project.title + " · " + milestone.title, projectId: project.id
    }))
  );
}

function filtered(entries) {
  const area = $("filter").value;
  return area ? entries.filter((entry) => entry.area === area) : entries;
}

function timeLabel(time) {
  if (!time) return "";
  return dates({ hour: "numeric", minute: "2-digit" }).format(new Date("2000-01-01T" + time));
}
function currentTime(date = new Date()) {
  return String(date.getHours()).padStart(2, "0") + ":" + String(date.getMinutes()).padStart(2, "0");
}
function noticeLabel(notice) {
  return { "5": "5 minutos antes", "15": "15 minutos antes", "30": "30 minutos antes", "60": "1 hora antes", "1440": "1 día antes" }[notice] || "";
}
function asMinutes(time) {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}
function clock(minutes) {
  return String(Math.floor(minutes / 60)).padStart(2, "0") + ":" + String(minutes % 60).padStart(2, "0");
}
function calendarUrl(entry) {
  const base = new URL("https://calendar.google.com/calendar/render");
  const cleanDate = (date) => date.toISOString().replace(/[-:]|\.\d{3}/g, "");
  const start = entry.time && new Date(entry.day + "T" + entry.time);
  const finalDay = entry.until || entry.day;
  const end = entry.end ? new Date(finalDay + "T" + entry.end) :
    start && (entry.until ? new Date(finalDay + "T" + entry.time) : new Date(start.getTime() + 30 * 60_000));
  const range = start ? cleanDate(start) + "/" + cleanDate(end) :
    (entry.day + "/" + shift(finalDay, 1)).replaceAll("-", "");
  const details = [entry.notes, entry.notice && "Aviso deseado: " + noticeLabel(entry.notice) + ". Configúralo en la sección de notificaciones."].filter(Boolean);
  base.search = new URLSearchParams({ action: "TEMPLATE", text: entry.title, dates: range, details: details.join("\n\n") });
  return base.href;
}

function entryCard(entry, nextId) {
  const card = node("div", "", "item");
  card.classList.toggle("done", Boolean(entry.done));
  card.classList.toggle("next", entry.id === nextId);
  card.append(node("strong", entry.title));
  const time = [timeLabel(entry.time), timeLabel(entry.end)].filter(Boolean).join(" – ");
  const label = [entry.id === nextId && "Próximo", time, entry.area, entry.kind, entry.fixed && "Fijo", entry.done && "Hecho"].filter(Boolean);
  card.append(node("p", label.join(" · "), "meta"));
  if (entry.notes) card.append(node("p", entry.notes));
  if (entry.notice) card.append(node("p", "Aviso solicitado " + noticeLabel(entry.notice), "meta"));
  const actions = node("div", "", "actions");
  actions.append(button(entry.projectId ? "Abrir proyecto" : entry.routine ? "Editar este día" : "Editar", () => {
    edit(entry.projectId ? state.entries.find((item) => item.id === entry.projectId) : entry);
  }));
  if (entry.kind === "Pendiente") actions.append(button(entry.done ? "Reabrir" : "Marcar hecho", () => {
    const next = { ...state, entries: state.entries.map((item) => item.id === entry.id ? { ...item, done: !item.done } : item) };
    if (save(next, entry.done ? "Pendiente reabierto." : "Pendiente completado.")) drawDay();
  }));
  actions.append(external("Abrir en Google Calendar", calendarUrl(entry)));
  card.append(actions);
  return card;
}

function drawDay() {
  const entries = filtered(planned(selected));
  const scheduled = entries.filter((entry) => entry.time || entry.kind !== "Pendiente");
  const pending = entries.filter((entry) => !entry.time && entry.kind === "Pendiente");
  const nextId = selected === iso() ? scheduled.find((item) => item.time && !item.done && item.time >= currentTime())?.id : null;
  $("schedule").replaceChildren(...(scheduled.length ? scheduled.map((entry) => entryCard(entry, nextId)) : [node("p", "No hay bloques programados para este día.", "empty")]));
  $("tasks").replaceChildren(...(pending.length ? pending.sort((a, b) => Number(a.done) - Number(b.done)).map((entry) => entryCard(entry)) : [node("p", "No hay pendientes sin hora para este día.", "empty")]));
  if (!dirtyReflection) note.value = state.notes[selected] || "";
  moodField.value = state.moods[selected] || "";
  $("habits").replaceChildren(...state.habits.map((habit) => {
    const label = node("label", "", "check");
    const control = document.createElement("input");
    control.type = "checkbox";
    control.checked = Boolean(state.checks[selected]?.[habit.id]);
    control.addEventListener("change", () => {
      const checks = { ...state.checks, [selected]: { ...state.checks[selected], [habit.id]: control.checked } };
      if (!save({ ...state, checks }, "Hábito actualizado.")) control.checked = !control.checked;
    });
    label.append(control, document.createTextNode(habit.title));
    const line = node("div", "", "actions");
    line.append(label, button("Quitar", () => {
      if (!confirm("¿Quitar «" + habit.title + "» de tus hábitos?")) return;
      if (save({ ...state, habits: state.habits.filter((item) => item.id !== habit.id) }, "Hábito quitado.")) drawDay();
    }));
    return line;
  }));
}

function drawCalendar() {
  const calendar = $("calendar");
  const date = parse(selected);
  const year = date.getFullYear();
  const month = date.getMonth();
  const first = iso(new Date(year, month, 1));
  if (view === "week") {
    const grid = node("div", "", "week");
    const monday = shift(selected, -weekIndex(selected));
    for (let index = 0; index < 7; index++) {
      const day = shift(monday, index);
      const card = node("article", "", "card");
      card.append(button(weekdays[index] + " " + shortDate.format(parse(day)), () => setView("day", day)));
      for (const entry of filtered(planned(day))) {
        card.append(node("p", [timeLabel(entry.time), entry.title].filter(Boolean).join(" · ")));
      }
      grid.append(card);
    }
    calendar.replaceChildren(grid);
  }
  if (view === "month") {
    const grid = node("div", "", "month");
    weekdays.forEach((name) => grid.append(node("span", name.slice(0, 3))));
    const start = shift(first, -weekIndex(first));
    for (let index = 0; index < 42; index++) {
      const day = shift(start, index);
      const current = parse(day);
      const cell = button(String(current.getDate()), () => setView("day", day));
      cell.setAttribute("aria-label", fullDate.format(current));
      cell.classList.toggle("other", current.getMonth() !== month);
      cell.classList.toggle("current", day === iso());
      const entries = filtered(planned(day));
      entries.slice(0, 2).forEach((item) => cell.append(node("small", item.title)));
      if (entries.length > 2) cell.append(node("small", "+" + (entries.length - 2)));
      grid.append(cell);
    }
    calendar.replaceChildren(grid);
  }
  if (view === "year") {
    const grid = node("div", "", "year");
    const dated = datedMilestones();
    const highlights = filtered([...state.entries, ...dated]).filter((entry) => entry.day <= year + "-12-31" && (entry.until || entry.day) >= year + "-01-01")
      .sort((first, second) => first.day.localeCompare(second.day));
    for (let index = 0; index < 12; index++) {
      const day = iso(new Date(year, index, 1));
      const last = iso(new Date(year, index + 1, 0));
      const card = node("article", "", "card");
      card.append(button(monthDate.format(parse(day)), () => setView("month", day)));
      highlights.filter((entry) => entry.kind !== "Proyecto o meta" && entry.day <= last && (entry.until || entry.day) >= day)
        .forEach((entry) => card.append(node("p", shortDate.format(parse(entry.day < day ? day : entry.day)) + " · " + entry.title)));
      grid.append(card);
    }
    const projects = node("section", "", "card");
    projects.append(node("h2", "Metas y proyectos"));
    const inYear = new Set(highlights.filter((entry) => entry.projectId).map((entry) => entry.projectId));
    const annualProjects = filtered(state.entries).filter((entry) => entry.kind === "Proyecto o meta" && (highlights.includes(entry) || inYear.has(entry.id)));
    if (!annualProjects.length) projects.append(node("p", "Todavía no hay metas ni proyectos para este año.", "empty"));
    annualProjects.forEach((entry) => {
      projects.append(entryCard(entry));
      const stages = (entry.milestones || []).slice().sort((a, b) => a.day.localeCompare(b.day));
      if (!stages.length) return;
      const list = node("ul");
      stages.forEach((stage) => list.append(node("li", shortDate.format(parse(stage.day)) + " · " + stage.title)));
      projects.append(list);
    });
    calendar.replaceChildren(grid, projects);
  }
}

function refreshGreeting() {
  const now = new Date();
  const hour = now.getHours();
  $("greeting").textContent = (hour >= 5 && hour < 12 ? "Buenos días" : hour >= 12 && hour < 19 ? "Buenas tardes" : "Buenas noches") + ", Claire";
  $("today-label").textContent = fullDate.format(now);
}
function draw() {
  refreshGreeting();
  const date = parse(selected);
  const titles = {
    day: () => fullDate.format(date),
    week: () => {
      const monday = shift(selected, -weekIndex(selected));
      return shortDate.format(parse(monday)) + " – " + shortDate.format(parse(shift(monday, 6)));
    },
    month: () => dates({ month: "long", year: "numeric" }).format(date),
    year: () => String(date.getFullYear())
  };
  $("period").textContent = titles[view]();
  document.querySelectorAll("[data-view]").forEach((control) => control.setAttribute("aria-pressed", String(control.dataset.view === view)));
  $("start").hidden = state.started || view !== "day";
  $("day").hidden = $("extras").hidden = view !== "day";
  $("calendar").hidden = view === "day";
  if (view === "day") drawDay();
  else drawCalendar();
}

function move(direction) {
  const date = parse(selected);
  if (view === "day" || view === "week") return setView(view, shift(selected, direction * (view === "week" ? 7 : 1)));
  const month = date.getMonth() + direction * (view === "year" ? 12 : 1);
  setView(view, iso(new Date(date.getFullYear(), month, 1)));
}

function edit(entry) {
  activeEntry = entry || null;
  entryForm.reset();
  const values = { kind: "Compromiso", date: selected };
  if (entry) Object.assign(values, entry, { date: entry.day });
  for (const key of ["kind", "title", "area", "date", "time", "end", "until", "notes", "notice"]) {
    const field = entryForm.elements.namedItem(key);
    if (values[key] !== undefined && !(key === "kind" && entry?.routine)) field.value = values[key];
    field.disabled = Boolean(entry?.routine && ["date", "kind", "until"].includes(key));
  }
  if (!entry?.routine) entryForm.elements.namedItem("kind").disabled = false;
  entryForm.elements.namedItem("fixed").checked = entry ? Boolean(entry.fixed) : true;
  entryForm.elements.namedItem("milestones").value = (entry?.milestones || []).map((stage) => stage.day + " " + stage.title).join("\n");
  showProjectFields();
  $("entry-title").textContent = entry?.routine ? "Editar la rutina de este día" : entry ? "Editar" : "Añadir";
  $("delete-entry").hidden = !entry;
  entryDialog.showModal();
}

function showProjectFields() {
  const project = !activeEntry?.routine && entryForm.elements.namedItem("kind").value === "Proyecto o meta";
  $("project-fields").hidden = $("project-fields").disabled = !project;
}
entryForm.elements.namedItem("kind").addEventListener("change", showProjectFields);

function readMilestones(input) {
  return (input || "").split("\n").map((line) => line.trim()).filter(Boolean).map((line) => {
    const match = /^(\d{4}-\d{2}-\d{2})\s+(.+)$/u.exec(line);
    if (!match || iso(parse(match[1])) !== match[1]) throw Error("Revisa la fecha de «" + line + "». Usa AAAA-MM-DD seguido del nombre del hito.");
    return { day: match[1], title: match[2] };
  });
}

entryForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const fields = Object.fromEntries(new FormData(entryForm));
  if (!fields.title.trim()) return entryForm.elements.namedItem("title").focus();
  const day = activeEntry?.routine ? selected : fields.date;
  if ((fields.until && fields.until < day) || (fields.end && !fields.time) ||
      (fields.end && (!fields.until || fields.until === day) && fields.end <= fields.time)) {
    alert("Revisa la fecha y hora de fin.");
    return;
  }
  if (activeEntry?.routine && !fields.time) {
    alert("La rutina necesita una hora de inicio.");
    return;
  }
  const item = {
    id: activeEntry?.id || crypto.randomUUID(), title: fields.title.trim(), kind: activeEntry?.routine ? "Rutina" : fields.kind,
    area: fields.area, day, until: fields.until || "", time: fields.time, end: fields.end, notes: fields.notes.trim(),
    fixed: fields.fixed === "on", notice: fields.notice, done: Boolean(activeEntry?.done)
  };
  if (item.kind === "Proyecto o meta") {
    try { item.milestones = readMilestones(fields.milestones); }
    catch (error) { alert(error.message); return; }
  }
  let next = { ...state, started: true };
  if (activeEntry?.routine) next.overrides = { ...state.overrides, [day]: { ...state.overrides[day], [item.id]: item } };
  else next.entries = [...state.entries.filter((entry) => entry.id !== item.id), item];
  if (save(next, "Guardado en tu agenda.")) {
    entryDialog.close();
    setView(view, day);
  }
});
$("delete-entry").onclick = () => {
  if (!activeEntry || !confirm(activeEntry.routine ? "¿Quitar este bloque solo de este día?" : "¿Eliminar esta entrada de la agenda?")) return;
  const next = activeEntry.routine ?
    { ...state, overrides: { ...state.overrides, [selected]: { ...state.overrides[selected], [activeEntry.id]: null } } } :
    { ...state, entries: state.entries.filter((entry) => entry.id !== activeEntry.id) };
  if (save(next, "Entrada eliminada.")) { entryDialog.close(); draw(); }
};

$("habit-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const field = event.currentTarget.elements.namedItem("habit");
  const title = field.value.trim();
  if (title && save({ ...state, habits: [...state.habits, { id: crypto.randomUUID(), title }] }, "Hábito añadido.")) {
    field.value = "";
    drawDay();
    field.focus();
  }
});
note.addEventListener("input", () => { dirtyReflection = note.value !== (state.notes[selected] || ""); });
$("mood-form").addEventListener("submit", (event) => {
  event.preventDefault();
  save({ ...state, moods: { ...state.moods, [selected]: moodField.value } }, "Estado de ánimo guardado en este iPad.");
});
$("journal-form").addEventListener("submit", (event) => {
  event.preventDefault();
  if (save({ ...state, notes: { ...state.notes, [selected]: note.value } }, "Reflexión guardada en este iPad.")) dirtyReflection = false;
});

document.querySelectorAll("[data-view]").forEach((control) => {
  control.onclick = () => setView(control.dataset.view, control.dataset.view === "day" ? iso() : selected);
});
document.querySelectorAll("[data-close]").forEach((control) => {
  control.onclick = () => control.closest("dialog").close();
});
$("back").onclick = () => move(-1);
$("forward").onclick = () => move(1);
$("filter").onchange = draw;
$("add").onclick = () => edit();
$("skip-start").onclick = () => { if (save({ ...state, started: true }, "Tu agenda está lista.")) draw(); };

const assistantDialog = $("assistant-dialog");
const assistantForm = $("assistant-form");
let wizard;

function startAssistant(mode) {
  wizard = { mode, step: 0, answers: {}, preview: null, day: mode === "routine" ? null : selected };
  assistantDialog.showModal();
  drawAssistant();
}
function chosenDays(values = []) {
  const choices = node("fieldset");
  choices.append(node("legend", "Días de trabajo"));
  weekdays.forEach((day, index) => {
    const label = node("label", "", "check");
    const field = document.createElement("input");
    Object.assign(field, { type: "checkbox", name: "days", value: String(index), checked: values.includes(String(index)) });
    label.append(field, document.createTextNode(day));
    choices.append(label);
  });
  return choices;
}
function field(label, name, type, initial, options) {
  const wrapper = node("label", label);
  const input = document.createElement(type === "select" || type === "textarea" ? type : "input");
  input.name = name;
  if (type === "select") options.forEach(([value, text]) => {
    const option = node("option", text);
    option.value = value;
    input.append(option);
  });
  else if (type === "textarea") { input.rows = 4; input.maxLength = 3000; }
  else { input.type = type; if (type === "text") input.maxLength = 120; }
  input.value = initial ?? "";
  wrapper.append(input);
  return wrapper;
}
function routineStep(body, answers) {
  switch (wizard.step) {
    case 0:
      body.append(chosenDays(answers.days));
      return "¿Qué días trabajas normalmente?";
    case 1:
      body.append(field("Empiezo a las", "start", "time", answers.start), field("Termino a las", "finish", "time", answers.finish),
        node("p", "Puedes dejar las horas en blanco si no tienes un horario fijo.", "hint"));
      return "¿A qué hora empieza y termina tu jornada?";
    case 2:
      if (answers.days?.length && answers.start) {
        answers.days.forEach((value) => {
          const line = node("div", "", "form-grid");
          line.append(field(weekdays[value] + " · Inicio", "start-" + value, "time", answers["start-" + value] || answers.start),
            field(weekdays[value] + " · Fin", "end-" + value, "time", answers["end-" + value] || answers.finish));
          body.append(line);
        });
      }
      body.append(field("Bloques semanales", "blocks", "textarea", answers.blocks),
        node("p", "Escribe un bloque por línea. Ejemplo: Martes 07:00-07:30 Desayuno. Usa las horas en formato de 24 horas.", "hint"));
      return "¿Qué días son distintos y qué bloques se repiten?";
    case 3:
      body.append(field("Espacios que quiero reservar", "protected", "textarea", answers.protected),
        node("p", "Usa el mismo formato. Ejemplo: Viernes 16:00-17:00 Tiempo libre.", "hint"));
      return "¿Qué momentos quieres dejar libres o reservar para ti?";
    default:
      for (const [index, day] of weekdays.entries()) {
        const blocks = wizard.preview.filter((block) => block.weekday === index).sort((a, b) => a.time.localeCompare(b.time));
        const card = node("article", "", "item");
        card.append(node("h3", day));
        if (!blocks.length) card.append(node("p", "Día libre.", "hint"));
        blocks.forEach((block) => card.append(node("p", timeLabel(block.time) + " – " + timeLabel(block.end) + " · " + block.title)));
        body.append(card);
      }
      if (state.routine.length) body.append(node("p", "Guardar reemplaza la rutina semanal. Tus planes y notas se conservan.", "hint"));
      return "Así quedaría tu semana";
  }
}
const moods = [["", "Prefiero saltar esta pregunta"], ["Con energía", "Con energía"], ["Tranquila", "Tranquila"], ["Con poca energía", "Con poca energía"], ["Abrumada", "Abrumada"]];
function dailyStep(body, answers) {
  switch (wizard.step) {
    case 0:
      body.append(field("Estado de ánimo (opcional)", "mood", "select", answers.mood ?? state.moods[wizard.day], moods));
      return "¿Cómo te sientes, Claire?";
    case 1: {
      const tasks = planned(wizard.day).filter((item) => item.kind === "Pendiente" && !item.done && !item.time && !item.fixed);
      body.append(field("Pendiente de tu lista", "task", "select", answers.task, [["", "Ninguno"], ...tasks.map((task) => [task.id, task.title])]),
        field("O escribe una prioridad", "priority", "text", answers.priority));
      return "¿Qué te gustaría sacar adelante?";
    }
    case 2:
      body.append(field("Compromiso nuevo", "change", "text", answers.change),
        field("Hora", "time", "time", answers.time),
        field("Duración", "duration", "select", answers.duration || "30", [["15", "15 minutos"], ["30", "30 minutos"], ["60", "1 hora"], ["90", "1 hora y media"]]),
        field("Área", "area", "select", answers.area, [["Personal", "Personal"], ["Trabajo", "Trabajo"]]));
      return "¿Cambió algo en tu horario?";
    case 3:
      body.append(field("Anticipación", "notice", "select", answers.notice, [
        ["", "Sin aviso"], ...["5", "15", "30", "60", "1440"].map((value) => [value, noticeLabel(value)])
      ]), node("p", "El aviso se aplicará a lo nuevo al guardarlo en Google Calendar.", "hint"));
      return "¿Quieres un aviso?";
    default: {
      const proposal = wizard.preview;
      const gentle = ["Con poca energía", "Abrumada"].includes(answers.mood);
      body.append(node("p", gentle ? "Propuesta con una prioridad y pausas de 30 minutos alrededor de los bloques." : "Propuesta con una prioridad en el primer espacio disponible."));
      if (proposal.collision) body.append(node("p", "El compromiso nuevo coincide con un bloque fijo. Puedes ajustar la hora con Atrás.", "hint"));
      proposal.additions.forEach((item) => {
        const label = item.time ? [timeLabel(item.time), timeLabel(item.end)].filter(Boolean).join(" – ") : "Sin hora";
        body.append(node("p", label + " · " + item.title + (item.notice ? " · Aviso " + noticeLabel(item.notice) : ""), "item"));
      });
      proposal.postponed.forEach((item) => body.append(node("p", "Se propone mover «" + item.title + "» para mañana.", "item")));
      proposal.removedSlots.forEach((item) => body.append(node("p", "Se propone quitar «" + item.title + "» solo de este día para hacer espacio.", "item")));
      if (!proposal.additions.length && !proposal.postponed.length && !proposal.removedSlots.length) body.append(node("p", "Tu horario queda como está."));
      return "Revisa la propuesta";
    }
  }
}
function drawAssistant() {
  const body = $("assistant-body");
  body.replaceChildren();
  $("assistant-title").textContent = wizard.mode === "routine" ? routineStep(body, wizard.answers) : dailyStep(body, wizard.answers);
  $("assistant-next").textContent = wizard.step === 4 ? (wizard.mode === "routine" ? "Guardar rutina" : "Aplicar el plan") : "Continuar";
  $("assistant-back").hidden = wizard.step === 0;
  $("assistant-next").disabled = wizard.mode === "daily" && wizard.step === 4 && wizard.preview.collision;
  $("assistant-title").tabIndex = -1;
  $("assistant-title").focus();
}
function routinePreview(answers) {
  const days = answers.days || [];
  const routine = [];
  const add = (weekday, title, time, end, area, fixed = true) => {
    if (!time || !end || end <= time) throw Error("Revisa que cada bloque termine después de la hora de inicio.");
    routine.push({ id: crypto.randomUUID(), weekday, title, time, end, area, fixed });
  };
  if (Boolean(answers.start) !== Boolean(answers.finish)) throw Error("Indica ambas horas de la jornada o déjalas en blanco.");
  if (answers.start) days.forEach((day) => add(Number(day), "Jornada laboral", answers["start-" + day] || answers.start, answers["end-" + day] || answers.finish, "Trabajo"));
  const readLines = (input) => {
    for (const line of (input || "").split("\n").map((text) => text.trim()).filter(Boolean)) {
      const match = /^(\S+)\s+([0-2]\d:[0-5]\d)\s*-\s*([0-2]\d:[0-5]\d)\s+(.+)$/u.exec(line);
      const weekday = match ? weekdays.findIndex((day) => day.localeCompare(match[1], "es", { sensitivity: "base" }) === 0) : -1;
      if (weekday === -1 || asMinutes(match[2]) >= 1440 || asMinutes(match[3]) >= 1440 || Number(match[2].slice(0, 2)) >= 24 || Number(match[3].slice(0, 2)) >= 24) {
        throw Error("Revisa el formato de «" + line + "». Ejemplo: Martes 07:00-07:30 Desayuno.");
      }
      add(weekday, match[4], match[2], match[3], "Personal");
    }
  };
  readLines(answers.blocks);
  readLines(answers.protected);
  return routine;
}
function dailyPreview(answers, day) {
  const flexibleTask = state.entries.find((item) => item.id === answers.task);
  const gentle = ["Con poca energía", "Abrumada"].includes(answers.mood);
  const buffer = gentle ? 30 : 0;
  const existing = planned(day).filter((item) => !item.done && (item.time || item.fixed && ["Compromiso", "Vacaciones"].includes(item.kind)));
  const slot = (item) => !item.time ? [0, 1440] :
    [asMinutes(item.time), item.end ? asMinutes(item.end) : Math.min(asMinutes(item.time) + 30, 1440)];
  const overlaps = (first, second) => first[0] < second[1] && second[0] < first[1];
  const additions = [];
  const postponed = [];
  const removedSlots = [];
  let collision = false;
  const defaults = { area: "Personal", day, until: "", notes: "", notice: answers.notice || "", done: false };
  if (answers.change?.trim()) {
    if (!answers.time) throw Error("Indica la hora del nuevo compromiso.");
    const end = asMinutes(answers.time) + Number(answers.duration || 30);
    if (end >= 1440) throw Error("Elige una hora que termine antes de medianoche.");
    const item = { ...defaults, id: crypto.randomUUID(), title: answers.change.trim(), kind: "Compromiso", area: answers.area, time: answers.time, end: clock(end), fixed: true };
    for (const entry of existing) {
      if (entry.kind === "Rutina" && entry.title === "Jornada laboral" && item.area === "Trabajo") continue;
      if (!overlaps(slot(item), slot(entry))) continue;
      if (entry.fixed || entry.until) collision = true;
      else if (entry.routine) removedSlots.push(entry);
      else postponed.push(entry);
    }
    additions.push(item);
  }
  const priority = answers.priority?.trim() || flexibleTask?.title;
  if (priority) {
    const duration = gentle ? 20 : 35;
    const area = answers.priority?.trim() ? "Personal" : flexibleTask.area;
    const blocked = [...existing, ...additions].filter((entry) => !postponed.includes(entry) && !removedSlots.includes(entry) &&
      !(entry.kind === "Rutina" && entry.title === "Jornada laboral" && area === "Trabajo")).map(slot);
    const now = day === iso() ? asMinutes(currentTime()) : 0;
    const first = Math.max(8 * 60, Math.ceil(now / 15) * 15);
    let time = "";
    let end = "";
    for (let minute = first; minute + duration <= 20 * 60; minute += 15) {
      if (blocked.some((period) => overlaps([minute - buffer, minute + duration + buffer], period))) continue;
      time = clock(minute);
      end = clock(minute + duration);
      break;
    }
    const original = answers.priority?.trim() ? null : flexibleTask;
    additions.push({ ...defaults, ...original, id: original?.id || crypto.randomUUID(), title: priority, kind: "Pendiente", area, time, end, fixed: false, notice: defaults.notice });
  }
  return { additions, postponed, removedSlots, collision };
}

assistantForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (wizard.step === 4) {
    if (wizard.mode === "routine") {
      if (!save({ ...state, started: true, routine: wizard.preview, overrides: {} }, "Rutina semanal guardada.")) return;
    } else {
      const { additions, postponed, removedSlots, collision } = wizard.preview;
      if (collision) return;
      const day = wizard.day;
      const moved = new Set(postponed.map((item) => item.id));
      const edited = new Set(additions.map((item) => item.id));
      const entries = state.entries.filter((item) => !edited.has(item.id))
        .map((item) => moved.has(item.id) ? { ...item, day: shift(day, 1) } : item).concat(additions);
      const overrides = { ...state.overrides[day] };
      removedSlots.forEach((item) => { overrides[item.id] = null; });
      const next = { ...state, started: true, entries, overrides: { ...state.overrides, [day]: overrides }, moods: { ...state.moods, [day]: wizard.answers.mood || "" } };
      if (!save(next, "Plan aplicado. Abre en Google Calendar los elementos para los que quieras activar avisos.")) return;
    }
    assistantDialog.close();
    draw();
    return;
  }
  const formData = new FormData(assistantForm);
  Object.assign(wizard.answers, Object.fromEntries(formData));
  if (wizard.mode === "routine" && wizard.step === 0) wizard.answers.days = formData.getAll("days");
  try {
    if (wizard.mode === "routine" && wizard.step === 1 && (Boolean(wizard.answers.start) !== Boolean(wizard.answers.finish) ||
      (wizard.answers.start && wizard.answers.finish <= wizard.answers.start))) throw Error("Completa ambas horas y verifica que el fin sea posterior al inicio.");
    if (wizard.step === 3) wizard.preview = wizard.mode === "routine" ? routinePreview(wizard.answers) : dailyPreview(wizard.answers, wizard.day);
  } catch (error) {
    const previousError = $("assistant-body").querySelector('[role="alert"]');
    previousError?.remove();
    const message = node("p", error.message);
    message.setAttribute("role", "alert");
    $("assistant-body").append(message);
    return;
  }
  wizard.step++;
  drawAssistant();
});
$("assistant-back").onclick = () => {
  const formData = new FormData(assistantForm);
  Object.assign(wizard.answers, Object.fromEntries(formData));
  wizard.step--;
  drawAssistant();
};
$("configure-start").onclick = $("configure").onclick = () => startAssistant("routine");
$("organize").onclick = () => {
  if (view !== "day") setView("day", iso());
  if (view === "day") startAssistant("daily");
};

draw();
document.addEventListener("visibilitychange", () => { if (!document.hidden) refreshGreeting(); });
setInterval(refreshGreeting, 60_000);
if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) {
  navigator.serviceWorker.register("./sw.js").catch((error) => console.warn("Modo sin conexión no disponible", error));
}
