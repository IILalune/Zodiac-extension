import { openHierarchy } from "./hierarchy";
import {
  connections,
  markdownReach,
  radius,
  markdownRadius,
} from "./connections";
import {
  forceSimulation,
  forceLink,
  forceManyBody,
  forceX,
  forceY,
  forceCollide,
} from "d3-force";
const api = acquireVsCodeApi(),
  get = (id) => document.getElementById(id),
  details = get("details"),
  search = get("search");
let data,
  selected,
  local = false,
  lookup;
const colors = {
  note: "#ab91ee",
  code: "#45b8ac",
  header: "#6d9bea",
  asset: "#d99460",
  tag: "#e4bc56",
  missing: "#989898",
};
const defaults = {
  note: true,
  code: true,
  header: true,
  asset: false,
  tag: false,
  existing: false,
  orphans: true,
  imports: true,
  inherits: true,
  resources: true,
  vault: false,
  hidden: false,
  outlines: true,
  markdownHubs: true,
  outlineScale: 100,
  outlineOpacity: 100,
  arrows: false,
  labels: false,
  colors: false,
  animate: !matchMedia("(prefers-reduced-motion: reduce)").matches,
  depth: 1,
  direction: "Both",
  fade: 1.6,
  size: 1,
  thickness: 0.85,
  center: 0.34,
  momentum: 0.65,
  repel: 145,
  strength: 0.64,
  distance: 57,
  groups: [],
  sections: {},
};
let opts = structuredClone(defaults),
  initialized = false,
  tags = new Map();
function save() {
  api.setState(opts);
  api.postMessage({ preferences: opts });
}
function matches(n, q) {
  return q
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .every((term) => {
      const id = n.id.toLowerCase(),
        [key, ...rest] = term.split(":"),
        value = rest.join(":");
      if (key === "path" && value) return id.includes(value);
      if (key === "file" && value) return n.label.toLowerCase().includes(value);
      if (key === "ext" && value)
        return id.endsWith("." + value.replace(/^\./, ""));
      if (key === "type" && value) return n.kind === value;
      if ((key === "tag" && value) || term.startsWith("#")) {
        const tag = (key === "tag" ? value : term).replace(/^#/, "");
        const matchesTag = (t) => t === tag || t.startsWith(tag + "/");
        return n.kind === "tag"
          ? matchesTag(n.label.slice(1).toLowerCase())
          : [...(tags.get(n.id) || [])].some(matchesTag);
      }
      return id.includes(term) || n.fields?.includes(term);
    });
}
function recolor() {
  for (const n of points)
    n.group = opts.groups.find(
      (g) => g.query.trim() && matches(n, g.query),
    )?.color;
  paint();
}
function groups() {
  const root = get("groups");
  root.replaceChildren();
  opts.groups.forEach((group, index) => {
    const row = document.createElement("div"),
      q = document.createElement("input"),
      color = document.createElement("input"),
      remove = document.createElement("button");
    row.className = "group";
    q.placeholder = "e.g. tag:project";
    q.value = group.query;
    q.setAttribute("aria-label", "Group query " + (index + 1));
    color.type = "color";
    color.value = group.color;
    color.setAttribute("aria-label", "Group color " + (index + 1));
    remove.textContent = "×";
    remove.title = "Remove group";
    q.oninput = () => {
      group.query = q.value;
      recolor();
      save();
    };
    color.oninput = () => {
      group.color = color.value;
      recolor();
      save();
    };
    remove.onclick = () => {
      opts.groups.splice(index, 1);
      groups();
      recolor();
      save();
    };
    row.append(q, color, remove);
    root.append(row);
  });
}
get("newGroup").onclick = () => {
  opts.groups.push({
    query: "",
    color: ["#e67576", "#52bca5", "#bd90ed", "#e1b555"][opts.groups.length % 4],
  });
  groups();
  save();
  get("groups").lastChild.firstChild.focus();
};
function controls() {
  for (const el of document.querySelectorAll("details")) {
    el.open = opts.sections[el.id] ?? el.id === "filters";
    el.ontoggle = () => {
      if ((opts.sections[el.id] ?? el.id === "filters") !== el.open) {
        opts.sections[el.id] = el.open;
        save();
      }
    };
  }
  for (const id of ["controls", "displayOptions", "physics"])
    get(id).replaceChildren();
  function field(parent, key, text, type = "checkbox", range) {
    const label = document.createElement("label"),
      el = document.createElement(type === "select" ? "select" : "input");
    el.id = "opt-" + key;
    label.append(text);
    if (type === "select") {
      for (const v of range) el.add(new Option(v, v));
      el.value = opts[key];
    } else if (type === "range") {
      el.type = type;
      [el.min, el.max, el.step] = range;
      el.value = opts[key];
      const output = document.createElement("output");
      output.value = opts[key];
      label.append(output);
      label.className = "slider";
    } else {
      el.type = type;
      el.checked = opts[key];
    }
    label.append(el);
    get(parent).append(label);
    el.oninput = () => {
      opts[key] =
        type === "checkbox"
          ? el.checked
          : type === "range"
            ? Number(el.value)
            : el.value;
      if (type === "range") label.firstElementChild.value = el.value;
      save();
      if (key === "hidden") {
        api.postMessage({ includeHidden: opts.hidden });
        return;
      }
      if (parent === "controls" || key === "markdownHubs") draw();
      else if (parent === "physics" || key === "animate") {
        configure();
        restart(0.55);
      } else paint();
    };
  }
  for (const [key, label] of Object.entries({
    vault: "Markdown only",
    hidden: "Include hidden files",
    tag: "Tags",
    asset: "Attachments",
    existing: "Existing files only",
    orphans: "Orphans",
    imports: "Imports and includes",
    inherits: "Inheritance links",
    resources: "File references",
    note: "Notes",
    code: "Source files",
    header: "Headers",
  }))
    field("controls", key, label);
  field("controls", "depth", "Local depth", "select", [1, 2, 3, 4, 5]);
  field("controls", "direction", "Direction", "select", [
    "Both",
    "Incoming",
    "Outgoing",
  ]);
  for (const [key, label] of Object.entries({
    outlines: "Hover outlines",
    markdownHubs: "Emphasize Markdown hubs",
    arrows: "Arrows",
    labels: "Always show labels",
    colors: "Color by file type",
    animate: "Animate transitions",
  }))
    field("displayOptions", key, label);
  for (const [key, title, ...range] of [
    ["outlineScale", "Outline size (%)", 75, 150, 5],
    ["outlineOpacity", "Outline background (%)", 30, 100, 1],
    ["fade", "Text fade threshold", 0, 4, 0.05],
    ["size", "Node size", 0.35, 3, 0.05],
    ["thickness", "Link thickness", 0.1, 4, 0.05],
  ])
    field("displayOptions", key, title, "range", range);
  for (const [key, title, ...range] of [
    ["momentum", "Momentum", 0, 1, 0.05],
    ["center", "Center force", 0, 1, 0.01],
    ["repel", "Repel force", 0, 600, 5],
    ["strength", "Link force", 0, 1, 0.01],
    ["distance", "Link distance", 10, 240, 1],
  ])
    field("physics", key, title, "range", range);
  groups();
}
get("defaults").onclick = () => {
  if (opts.hidden) api.postMessage({ includeHidden: false });
  opts = structuredClone(defaults);
  search.value = query = "";
  controls();
  save();
  draw();
  configure();
  restart(0.5);
};
get("close").onclick = () => panel(false);
function add(tag, text, action) {
  const el = document.createElement(tag);
  el.textContent = text;
  if (action) el.onclick = action;
  details.append(el);
  return el;
}
function pick(id, navigate = false) {
  const filtering = !!query;
  selected = id;
  search.value = "";
  query = "";
  if (local || filtering) draw();
  else {
    sidebar();
    paint();
  }
  if (navigate && !["tag", "missing"].includes(lookup.get(id).kind)) {
    panel(false);
    api.postMessage({ open: id });
  } else {
    panel(true);
    details.scrollIntoView({ block: "nearest" });
  }
}
function list(title, ids) {
  ids = [...new Set(ids)].sort();
  add("h3", title + " · " + ids.length);
  const reasons = new Map();
  if (title === "Outgoing" || title === "Backlinks")
    for (const e of data.edges) {
      const outgoing = title === "Outgoing";
      if ((outgoing ? e.source : e.target) !== selected) continue;
      const id = outgoing ? e.target : e.source;
      if (!reasons.has(id)) reasons.set(id, new Set());
      reasons.get(id).add(e.type);
    }
  for (const id of ids.slice(0, 300)) {
    const button = add("button", id, () => pick(id));
    if (reasons.has(id)) {
      const hint = document.createElement("small");
      hint.textContent = [...reasons.get(id)].join(" · ");
      button.append(hint);
    }
  }
  if (ids.length > 300)
    add("p", "Showing first 300. Search to narrow results.");
}
let fileCounts = new Map();
let vaultIds = new Set(),
  fullData;
function sidebar() {
  details.replaceChildren();
  const query = search.value.toLowerCase();
  if (query)
    return list(
      "Matches",
      data.nodes.filter((n) => matches(n, query)).map((n) => n.id),
    );
  if (!data.nodes.length)
    return add("p", "Open a folder with notes or source files.");
  if (!selected) {
    add(
      "p",
      "Drag a node to move its neighbors. Scroll to zoom. Click to open. Shift-click for connections.",
    );
    return list(
      "Workspace",
      data.nodes.map((n) => n.id),
    );
  }
  const n = lookup.get(selected);
  add("strong", selected);
  const stats = fileCounts.get(selected);
  if (stats)
    add(
      "small",
      stats.files.size +
        " distinct files · " +
        stats.incoming.size +
        " incoming · " +
        stats.outgoing.size +
        " outgoing",
    );
  if (stats?.bonus)
    add(
      "small",
      stats.twoHop +
        " additional Markdown notes two links away · hub sizing active",
    );
  add("button", "Explore local graph", () => {
    local = true;
    draw();
    panel(false);
  }).id = "local";
  if (n.kind === "missing") {
    if (!/\.(?!md$)\w+$/.test(n.label))
      add("button", "Create note", () => api.postMessage({ create: n.label }));
  } else if (n.kind !== "tag")
    add("button", "Open file ↗", () => api.postMessage({ open: selected })).id =
      "open";
  list(
    "Outgoing",
    data.edges.filter((e) => e.source === selected).map((e) => e.target),
  );
  list(
    "Backlinks",
    data.edges.filter((e) => e.target === selected).map((e) => e.source),
  );
}
function draw() {
  if (!data) return;
  data = opts.vault
    ? {
        ...fullData,
        nodes: fullData.nodes.filter((n) => vaultIds.has(n.id)),
        edges: fullData.edges.filter(
          (e) => vaultIds.has(e.source) && vaultIds.has(e.target),
        ),
      }
    : fullData;
  if (opts.vault && selected && !vaultIds.has(selected)) {
    selected = null;
    local = false;
  }
  let visible = new Set(
    data.nodes
      .filter(
        (n) =>
          (local && n.id === selected) ||
          ((n.kind === "missing" ? !opts.existing : opts[n.kind]) &&
            (!query || matches(n, query))),
      )
      .map((n) => n.id),
  );
  let edges = data.edges.filter(
    (e) =>
      (opts.imports || !["import", "include"].includes(e.type)) &&
      (opts.resources || e.type !== "resource") &&
      (opts.inherits || e.type !== "inherits") &&
      visible.has(e.source) &&
      visible.has(e.target),
  );
  fileCounts = connections(data.nodes, edges);
  if (opts.markdownHubs) markdownReach(fileCounts);
  if (local) {
    visible = new Set([selected]);
    for (let i = 0; i < opts.depth; i++) {
      const prev = new Set(visible);
      for (const e of edges) {
        if (opts.direction !== "Incoming" && prev.has(e.source))
          visible.add(e.target);
        if (opts.direction !== "Outgoing" && prev.has(e.target))
          visible.add(e.source);
      }
    }
    edges = edges.filter((e) => visible.has(e.source) && visible.has(e.target));
  }
  const degree = new Set();
  for (const e of edges) {
    degree.add(e.source);
    degree.add(e.target);
  }
  const nodes = data.nodes.filter(
    (n) =>
      visible.has(n.id) &&
      (opts.orphans || degree.has(n.id) || (local && selected === n.id)),
  );
  layout(nodes, edges);
  get("reset").hidden = !local;
  get("notice").textContent = nodes.length
    ? ""
    : "No visible files. Check filters or open a workspace folder.";
  get("status").textContent = [
    local ? "Local" : opts.vault ? "Markdown" : "Workspace",
    nodes.length + " nodes",
    edges.length + " links",
    data.ambiguous ? data.ambiguous + " ambiguous" : "",
    data.skipped ? data.skipped + " skipped" : "",
  ]
    .filter(Boolean)
    .join(" · ");
  sidebar();
}
const canvas = get("canvas"),
  ctx = canvas.getContext("2d");
let width,
  height,
  dpr,
  zoom = 1,
  tx = 0,
  ty = 0,
  points = [],
  links = [],
  hover,
  drag,
  glide,
  toss,
  query = "",
  auto = true,
  frame;
const motion = forceSimulation()
  .stop()
  .on("tick", () => {
    if (auto) fit(false);
    paint();
  });
let palette;
function setTheme(mode) {
  const style = getComputedStyle(document.body);
  const color = (k, fallback) =>
    style.getPropertyValue("--vscode-" + k).trim() || fallback;
  const [bg, fg, node, edge, focus] =
    mode === "LaLune Dorée"
      ? ["#16141f", "#dfdde4", "#c1adea", "#776790", "#fac766"]
      : mode === "LaLune Dorée Light"
        ? ["#f6efdd", "#262421", "#69518e", "#998260", "#834e13"]
        : mode === "Gold"
          ? ["#000", "#fffde0", "#e6df37", "#494949", "#ed344c"]
          : mode === "Ocean"
            ? ["#0c1626", "#e7fcff", "#53d8cd", "#344960", "#ff9675"]
            : [
                color("editor-background", "#181818"),
                color("editor-foreground", "#ddd"),
                color("textLink-foreground", "#69bafa"),
                color("editorLineNumber-foreground", "#777"),
                color("charts-orange", "#ed8844"),
              ];
  const light =
    mode === "LaLune Dorée Light" ||
    (mode === "VS Code" &&
      (document.body.classList.contains("vscode-light") ||
        document.body.classList.contains("vscode-high-contrast-light")));
  palette = { bg, fg, node, edge, focus };
  document.body.dataset.light = String(light);
  document.body.dataset.theme = mode;
  for (const [k, value] of Object.entries(palette))
    document.body.style.setProperty("--" + k, value);
  get("theme").value = mode;
  document
    .querySelectorAll("input[type=checkbox]")
    .forEach((el) => (el.style.accentColor = node));
  paint();
}
get("theme").onchange = (e) => {
  setTheme(e.target.value);
  api.postMessage({ theme: e.target.value });
};
new MutationObserver(() => {
  if (get("theme").value === "VS Code") setTheme("VS Code");
}).observe(document.body, {
  attributes: true,
  attributeFilter: ["class", "data-vscode-theme-id"],
});
setTheme("LaLune Dorée");
function panel(show) {
  if (show) clearPins();
  if (show) glide = null;
  get("panel").hidden = !show;
  get("tools").setAttribute("aria-expanded", String(show));
}
function resize() {
  const oldW = width || 0,
    oldH = height || 0;
  width = canvas.clientWidth;
  height = canvas.clientHeight;
  dpr = Math.min(devicePixelRatio, 2);
  canvas.width = width * dpr;
  canvas.height = height * dpr;
  tx += (width - oldW) / 2;
  ty += (height - oldH) / 2;
  if (auto) fit(true);
  paint();
}
new ResizeObserver(() => {
  dismiss();
  resize();
  for (const entry of pins.values()) placeCard(entry, true);
}).observe(canvas);
resize();
let previousCenter,
  transitionStart = 0,
  zoomTarget,
  zoomAnchor;
// Blend the measured pointer velocity into the spring forces. Use elapsed
// time so a high refresh rate does not shorten the coasting distance.
function coast() {
  if (!toss) return;
  const now = performance.now(),
    dt = Math.min(40, Math.max(0, now - toss.last));
  const { node, tau, x, y } = toss;
  toss.last = now;
  const age = now - toss.start;
  if (age > tau * 2.8 || !opts.animate || !opts.momentum) {
    toss = null;
    return;
  }
  const u = Math.min(1, Math.max(0, (age / tau - 0.55) / 2.25));
  const release = u * u * (3 - 2 * u);
  const step =
    tau * (1 - Math.exp(-dt / tau)) * Math.exp(-Math.max(0, age - dt) / tau);
  const keep = 1 - motion.velocityDecay();
  // Restore the links progressively rather than snapping back at release.
  node.vx = node.vx * release + (x * step * (1 - release)) / keep;
  node.vy = node.vy * release + (y * step * (1 - release)) / keep;
}
function configure() {
  motion
    .force(
      "links",
      forceLink(links)
        .distance((e) => opts.distance + e.source.r + e.target.r)
        .strength(opts.strength),
    )
    .force("charge", forceManyBody().strength(-opts.repel).distanceMax(420))
    .force("x", forceX().strength(opts.center * 0.1))
    .force("y", forceY().strength(opts.center * 0.1))
    .force(
      "collide",
      forceCollide((n) => n.r + 9),
    )
    .alphaDecay(0.044)
    .velocityDecay(0.32)
    .force("coast", coast);
}
function restart(energy) {
  motion.stop().alpha(energy).alphaTarget(0);
  if (!points.length) {
    paint();
    return;
  }
  if (opts.animate) motion.restart();
  else {
    motion.tick(points.length > 800 ? 12 : 60);
    if (auto) fit(true);
    paint();
  }
}
const isMarkdown = (n) => n?.kind === "note" && /\.md$/i.test(n.id);
let lastHub;
const direct = new Set(),
  branches = new Set(),
  outerNotes = new Set();
function updateBranches(hot) {
  if (hot === lastHub) return;
  lastHub = hot;
  branches.clear();
  outerNotes.clear();
  direct.clear();
  const roots = new Set(pins.keys());
  if (hot) roots.add(hot);
  for (const root of roots) {
    for (const n of root.neighbors) {
      direct.add(n);
      if (opts.markdownHubs && isMarkdown(root) && isMarkdown(n))
        branches.add(n);
    }
  }
  for (const branch of branches)
    for (const child of branch.neighbors)
      if (!roots.has(child) && !direct.has(child) && isMarkdown(child))
        outerNotes.add(child);
}
function layout(nodes, edges) {
  const sizeOf = (id) => {
    const stats = fileCounts.get(id);
    const count = stats ? stats.files.size + (stats.bonus || 0) : 0;
    return opts.markdownHubs && isMarkdown(lookup.get(id))
      ? markdownRadius(count)
      : radius(count);
  };
  const center = local ? selected : null,
    existing = new Map(points.map((n) => [n.id, n]));
  const changed =
    center !== previousCenter ||
    points.length !== nodes.length ||
    nodes.some((n) => !existing.has(n.id));
  const relink =
    points.some((n) => n.r !== sizeOf(n.id)) ||
    links.length !== edges.length ||
    links.some(
      (e, i) =>
        edges[i].source !== e.source.id || edges[i].target !== e.target.id,
    );
  previousCenter = center;
  if (!changed && !relink) {
    for (const n of points) Object.assign(n, lookup.get(n.id));
    recolor();
    return;
  }
  clearPins();
  animation = 0;
  const origin = existing.get(center);
  motion.stop().force("links", null);
  hover = drag = glide = toss = null;
  zoomTarget = null;
  points = nodes.map((item, i) => {
    const old = existing.get(item.id);
    const n = { ...item, r: sizeOf(item.id), neighbors: new Set() };
    if (old) {
      n.vx = (old.vx || 0) * 0.4;
      n.vy = (old.vy || 0) * 0.4;
      n.x = old.x;
      n.y = old.y;
    } else if (origin) {
      n.x = origin.x + Math.cos(i) * 10;
      n.y = origin.y + Math.sin(i) * 10;
    }

    n.fromX = old?.sx ?? origin?.sx ?? width / 2;
    n.fromY = old?.sy ?? origin?.sy ?? height / 2;
    n.entering = !old;
    return n;
  });
  const map = new Map(points.map((n) => [n.id, n]));
  links = edges.map((e) => {
    const source = map.get(e.source),
      target = map.get(e.target);
    source.neighbors.add(target);
    target.neighbors.add(source);
    return { source, target };
  });
  motion.nodes(points);
  configure();
  if (changed) {
    auto = true;
    // Seed the first neighborhood in a ring, then let the same forces
    // as the full graph move every node. Preserve shared positions on navigation.
    if (local && Number(opts.depth) === 1) {
      const anchor = map.get(center);
      if (anchor) {
        const x = origin?.x || 0,
          y = origin?.y || 0;
        anchor.x = x;
        anchor.y = y;
        const radius = Math.max(
          opts.distance + 24,
          Math.sqrt(points.length) * 16,
        );
        let i = 0;
        for (const n of points) {
          if (n === anchor) continue;
          const angle = (2 * Math.PI * i++) / (points.length - 1) - Math.PI / 2;
          if (!existing.has(n.id)) {
            n.x = x + radius * Math.cos(angle);
            n.y = y + radius * Math.sin(angle);
          }
        }
      }
    }
    if (points.length < 450)
      motion.alpha(existing.size ? 0.48 : 1).tick(existing.size ? 3 : 8);
    fit(true);
  }
  transitionStart =
    changed && opts.animate && existing.size ? performance.now() : 0;
  restart(changed ? (existing.size ? 0.55 : 0.86) : 0.27);
  recolor();
}
function fit(instant) {
  if (!points.length || !width || !height) return;
  let l = Infinity,
    r = -Infinity,
    t = Infinity,
    b = -Infinity;
  for (const n of points) {
    l = Math.min(l, n.x - n.r);
    r = Math.max(r, n.x + n.r);
    t = Math.min(t, n.y - n.r);
    b = Math.max(b, n.y + n.r);
  }
  if (local) {
    const focus = points.find((n) => n.id === selected);
    if (focus) {
      const rx = Math.max(r - focus.x, focus.x - l),
        ry = Math.max(b - focus.y, focus.y - t);
      r = focus.x + rx;
      l = focus.x - rx;
      b = focus.y + ry;
      t = focus.y - ry;
    }
  }
  const z = Math.min(2.2, (width * 0.88) / (r - l), (height * 0.86) / (b - t));
  const k = instant ? 1 : 0.11;
  zoom += (z - zoom) * k;
  tx += (width / 2 - ((r + l) * zoom) / 2 - tx) * k;
  ty += (height / 2 - ((b + t) * zoom) / 2 - ty) * k;
}
const pins = new Map();
let preview,
  peeking = false;
function clearPins() {
  for (const { card } of pins.values()) card.remove();
  pins.clear();
  lastHub = null;
  dismiss();
}
function peek(on) {
  peeking = on;
  document.body.classList.toggle("peek", on);
  if (on) {
    clearTimeout(exitTimer);
    exitTimer = null;
  }
  paint();
}
document.addEventListener(
  "click",
  (e) => {
    if (peeking) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  },
  true,
);
window.addEventListener("keyup", (e) => {
  if (e.code === "Space" && peeking) peek(false);
});
window.addEventListener("blur", () => {
  if (peeking) peek(false);
});
function placeCard({ card, node }, keepPosition = false) {
  if (!card.isConnected) return;
  const scale = opts.outlineScale / 100;
  card.style.fontSize = 11 * scale + "px";
  card.style.width = Math.min(width - 12, Math.round(258 * scale)) + "px";
  card.style.maxHeight = Math.min(height - 12, Math.round(310 * scale)) + "px";
  card.style.setProperty("--glass", opts.outlineOpacity + "%");
  const gap = Math.max(
    12,
    Math.ceil(node.r * opts.size * zoom ** 0.62 * 1.22) + 6,
  );
  const w = card.offsetWidth;
  const { sx: x, sy: y } = node;
  if (Math.max(x, width - x) < w + gap + 6) {
    card.style.maxHeight =
      Math.max(
        42,
        Math.min(
          parseFloat(card.style.maxHeight),
          Math.max(y, height - y) - gap - 6,
        ),
      ) + "px";
  }
  const h = card.offsetHeight;
  if (keepPosition) {
    card.style.left =
      Math.max(6, Math.min(width - w - 6, card.offsetLeft)) + "px";
    card.style.top =
      Math.max(6, Math.min(height - h - 6, card.offsetTop)) + "px";
    return;
  }
  // Score at opening time so the card stays still while the graph settles.
  const obstacles = [];
  for (const n of points) {
    if (
      n === node ||
      !n.reveal ||
      Math.abs(n.sx - x) > w + gap + 160 ||
      Math.abs(n.sy - y) > h + gap + 50
    )
      continue;
    const important = node.neighbors.has(n) || familyColors.has(n.id);
    const r = n.r * opts.size * zoom ** 0.62;
    obstacles.push([n.sx, n.sy, r + 5, r + 5, important ? 90 : 6]);
    if (important && n.opacity) {
      const half = ctx.measureText(n.label).width / 2 + 6;
      obstacles.push([
        Math.max(half, Math.min(width - half, n.sx)),
        n.sy + (n.sy > height - 36 ? -r - 14 : r + 13),
        half,
        10,
        35,
      ]);
    }
  }
  const occupied = Array.from(pins.values(), (entry) =>
    entry.card.getBoundingClientRect(),
  );
  let best = Infinity;
  function candidate(l, t) {
    const left = Math.max(6, Math.min(width - w - 6, l)),
      top = Math.max(6, Math.min(height - h - 6, t));
    const distance = Math.hypot(
      Math.max(left - x, x - left - w, 0),
      Math.max(top - y, y - top - h, 0),
    );
    let score =
      (distance < gap - 0.1 ? 1000000 : 0) +
      Math.abs(l - left) * 0.002 +
      Math.abs(t - top) * 0.002;
    for (const [px, py, rx, ry, weight] of obstacles)
      if (
        px + rx > left &&
        px - rx < left + w &&
        py + ry > top &&
        py - ry < top + h
      )
        score += weight;
    for (const rect of occupied) {
      const overlapX =
        Math.min(left + w, rect.right + 6) - Math.max(left, rect.left - 6);
      const overlapY =
        Math.min(top + h, rect.bottom + 6) - Math.max(top, rect.top - 6);
      if (overlapX > 0 && overlapY > 0) score += 1000 + overlapX * overlapY;
    }
    if (score < best) {
      best = score;
      card.style.left = left + "px";
      card.style.top = top + "px";
    }
  }
  for (const offset of [18, h - 18, h / 2]) {
    candidate(x + gap, y - offset);
    candidate(x - gap - w, y - offset);
  }
  for (const offset of [w / 2, 18, w - 18]) {
    candidate(x - offset, y - gap - h);
    candidate(x - offset, y + gap);
  }
  if (best >= 1000) {
    for (const l of [6, width - w - 6])
      for (const t of [6, height - h - 6]) candidate(l, t);
    for (const rect of occupied) {
      candidate(rect.left - w - 8, rect.top);
      candidate(rect.right + 8, rect.top);
      candidate(rect.left, rect.bottom + 8);
      candidate(rect.left, rect.top - h - 8);
    }
  }
}

let cardTimer,
  exitTimer,
  request = 0,
  highlight = 0,
  lastFrame = 0,
  animation = 0;
function dismiss() {
  preview?.card.remove();
  preview = null;
  mergeFamilies();
  clearTimeout(cardTimer);
  clearTimeout(exitTimer);
  exitTimer = null;
  request++;
}
function leaveCard() {
  if (peeking || !preview) return;
  clearTimeout(exitTimer);
  exitTimer = setTimeout(() => {
    dismiss();
    hover = null;
    paint();
  }, 260);
}
function schedule(node) {
  dismiss();
  if (
    !opts.outlines ||
    !node ||
    pins.has(node) ||
    !["code", "header", "note"].includes(node.kind) ||
    !get("panel").hidden
  )
    return;
  cardTimer = setTimeout(() => {
    if (node !== hover || drag || glide) return;
    api.postMessage({ outline: node.id, request: ++request });
  }, 320);
}
const familyColors = new Map();
// Invert luminance between themes while keeping relationship hues stable.
const familyPalette = {
  current: ["Current", "#ffda78", "#824000"],
  sibling: ["Sibling", "#ff9ec9", "#9a1655"],
  branch: ["Relative", "#cdc7dc", "#544962"],
  parent: ["Parent", "#76caff", "#00499c"],
  grandparent: ["Grandparent", "#b7a4ff", "#4e29a6"],
  child: ["Child", "#55efba", "#006044"],
  grandchild: ["Grandchild", "#ff996d", "#a0320a"],
  great: ["Great-grandchild", "#ea9dff", "#841393"],
};
function relation({ role, distance: n }) {
  const light = document.body.dataset.light === "true";
  const ancestor = role === "ancestor";
  const key = ancestor
    ? [null, "parent", "grandparent"][n]
    : role === "descendant"
      ? [null, "child", "grandchild", "great"][n]
      : role;
  const pair = familyPalette[key];
  if (pair) return [pair[0], pair[light ? 2 : 1]];
  const hue = ancestor ? 258 + n * 29 : 145 + n * 49;
  return [
    (ancestor ? "Ancestor −" : "Descendant +") + n,
    "hsl(" + (hue % 360) + " 76% " + (light ? 29 : 78) + "%)",
  ];
}
function mergeFamilies() {
  familyColors.clear();
  function add(entry) {
    for (const row of entry.tree || [])
      familyColors.set(row.id, relation(row)[1]);
  }
  for (const entry of pins.values()) add(entry);
  if (preview) add(preview);
}
function outlineCard(msg) {
  if (
    request !== msg.request ||
    hover?.id !== msg.outline ||
    drag ||
    !opts.outlines
  )
    return;
  const { classes, functions } = msg.info;
  if (!classes.length && !functions.length) return;
  const node = hover;
  if (pins.has(node) || preview) return;
  const card = document.createElement("div");
  card.className = "outlineCard";
  card.setAttribute("role", "region");
  card.setAttribute("aria-label", "File outline " + node.id);
  document.body.append(card);
  const entry = { card, node };
  preview = entry;
  function highlightTree(c) {
    entry.tree = c.tree;
    mergeFamilies();
    paint();
  }
  function reposition() {
    placeCard(entry, pins.has(node));
  }
  card.onpointerenter = () => {
    if (preview !== entry) return;
    clearTimeout(exitTimer);
    exitTimer = null;
  };
  card.onpointerleave = () => {
    if (preview === entry) leaveCard();
  };
  function bringForward() {
    for (const other of pins.values()) other.card.style.zIndex = "4";
    card.style.zIndex = "5";
  }
  card.onpointerdown = bringForward;
  bringForward();
  const item = (parent, tag, cls, text) => {
    const el = document.createElement(tag);
    el.className = cls;
    el.textContent = text;
    parent.append(el);
    return el;
  };
  function jump(parent, text, cls, id, line) {
    const el = item(parent, id ? "button" : "span", cls, text);
    if (id) {
      el.title = id + " · line " + (line + 1);
      el.onclick = () => {
        dismiss();
        hover = null;
        paint();
        if (get("familyView").open) get("familyView").close();
        api.postMessage({ jump: id, line });
      };
    }
    return el;
  }
  const head = item(card, "div", "cap", "");
  const handle = item(head, "strong", "", node.label);
  handle.title = "Drag to move the outline";
  handle.onpointerdown = (e) => {
    if (e.button) return;
    handle.setPointerCapture(e.pointerId);
    const dx = e.clientX - card.offsetLeft,
      dy = e.clientY - card.offsetTop;
    handle.onpointermove = (m) => {
      card.style.left =
        Math.max(6, Math.min(width - card.offsetWidth - 6, m.clientX - dx)) +
        "px";
      card.style.top =
        Math.max(6, Math.min(height - card.offsetHeight - 6, m.clientY - dy)) +
        "px";
    };
    handle.onlostpointercapture = () => (handle.onpointermove = null);
  };
  for (const step of [-10, 10]) {
    const resize = item(head, "button", "scale", step < 0 ? "−" : "+");
    resize.title = step < 0 ? "Smaller outline" : "Larger outline";
    resize.setAttribute("aria-label", resize.title);
    resize.onclick = () => {
      opts.outlineScale = Math.max(75, Math.min(150, opts.outlineScale + step));
      const slider = get("opt-outlineScale");
      slider.value = opts.outlineScale;
      slider.previousElementSibling.value = opts.outlineScale;
      save();
      reposition();
    };
  }
  const pin = item(head, "button", "pin", "Pin");
  function updatePin() {
    const pinned = pins.has(node);
    clearTimeout(exitTimer);
    exitTimer = null;
    pin.textContent = pinned ? "Pinned" : "Pin";
    pin.title = pinned ? "Unpin outline" : "Pin outline";
    pin.setAttribute("aria-label", pin.title);
    pin.setAttribute("aria-pressed", String(pinned));
    card.classList.toggle("pinned", pinned);
    hover = node;
    paint();
  }
  pin.onclick = () => {
    if (pins.delete(node)) {
      dismiss();
      preview = entry;
    } else {
      pins.set(node, entry);
      preview = null;
    }
    lastHub = null;
    mergeFamilies();
    updatePin();
  };
  updatePin();
  const close = item(head, "button", "dismiss", "×");
  close.setAttribute("aria-label", "Close outline");
  close.onclick = () => {
    pins.delete(node);
    lastHub = null;
    card.remove();
    dismiss();
    hover = null;
    paint();
  };
  const body = item(card, "div", "symbols", "");
  function method(m) {
    const row = item(body, "div", "method", "");
    const el = jump(row, m.signature, "signature", node.id, m.line);
    item(el, "span", "line", String(m.line + 1));
    if (m.origin) {
      const status = m.origin.contract
        ? "Implements"
        : m.explicit
          ? "Overrides"
          : "Likely override";
      const target = jump(
        row,
        m.origin.contract ? "◇" : m.explicit ? "↥" : "↥?",
        "origin",
        m.origin.id,
        m.origin.line,
      );
      target.title =
        status +
        " " +
        m.origin.name +
        "." +
        m.origin.signature +
        " · " +
        target.title;
      target.setAttribute("aria-label", target.title);
    } else if (m.explicit)
      item(row, "span", "muted", "↥").title =
        "Declared override · parent not resolved";
  }
  function treeRows(parent, c) {
    const branch = item(parent, "div", "treeRows", "");
    const continuing = new Map();
    const guides = [];
    for (let i = c.tree.length - 1; i >= 0; i--) {
      const d = c.tree[i].depth;
      for (const level of continuing.keys())
        if (level > d) continuing.delete(level);
      guides[i] = [...continuing.keys()].filter(
        (level) => level > 0 && level <= d,
      );
      continuing.set(d, true);
    }
    for (const [index, row] of c.tree.entries()) {
      const [role, color] = relation(row);
      const line = jump(branch, "", "treeRow", row.id, row.line);
      line.style.setProperty("--relation", color);
      line.style.setProperty("--indent", Math.min(row.depth, 7));
      line.dataset.role = row.role;
      line.dataset.depth = row.depth;
      for (const level of guides[index])
        if (level < 7) {
          const guide = item(line, "span", "guide", "");
          guide.style.left = level - 0.31 + "em";
        }
      item(line, "span", "branchName", (row.repeat ? "↪ " : "") + row.name);
      item(line, "span", "relation", role);
      line.title =
        row.kind + " " + row.name + " · " + role + " · " + line.title;
      line.setAttribute("aria-label", line.title);
    }
  }
  function treeFor(c) {
    if (!c.tree || c.tree.length < 2) return;
    const block = item(body, "div", "treeBlock", "");
    const title = item(block, "div", "treeTitle", "");
    const toggle = item(title, "button", "toggleTree", "▾ Family tree");
    const expand = item(title, "button", "expandTree", "Open graph ↗");
    expand.title = "Expand family tree";
    expand.setAttribute("aria-label", expand.title);
    treeRows(block, c);
    const rows = block.lastChild;
    toggle.setAttribute("aria-expanded", "true");
    toggle.onclick = () => {
      rows.hidden = !rows.hidden;
      toggle.textContent = (rows.hidden ? "▸" : "▾") + " Family tree";
      toggle.setAttribute("aria-expanded", String(!rows.hidden));
      reposition();
    };
    expand.onclick = () => {
      dismiss();
      hover = null;
      paint();
      openHierarchy(get("familyView"), c, relation, ({ id, line }) =>
        api.postMessage({ jump: id, line }),
      );
    };
    block.onpointerenter = () => highlightTree(c);
  }
  if (classes.length) highlightTree(classes[0]);
  for (const c of classes) {
    const line = item(body, "div", "classRow", "");
    line.onpointerenter = () => highlightTree(c);
    jump(line, c.name, "className", node.id, c.line);
    for (const base of c.bases)
      if (!base.id) item(line, "span", "muted", " → " + base.name);
    for (const m of c.methods) method(m);
    if (c.inherited?.length) {
      const inherited = item(body, "details", "inherited", "");
      item(inherited, "summary", "", "Inherited · " + c.inherited.length);
      for (const m of c.inherited)
        jump(inherited, m.name + "." + m.signature, "base", m.id, m.line);
      inherited.ontoggle = reposition;
    }
    treeFor(c);
  }
  if (classes.length && functions.length)
    item(body, "div", "muted", "Functions");
  for (const f of functions) method(f);
  card.hidden = false;
  reposition();
  paint();
}
function replay() {
  if (!points.length) return;
  dismiss();
  hover = glide = toss = null;
  auto = true;
  zoomTarget = null;
  fit(true);
  const seed =
    points.find((n) => n.id === selected) ||
    points.reduce((a, b) => (a.neighbors.size >= b.neighbors.size ? a : b));
  const order = [seed],
    seen = new Set(order);
  for (let i = 0; i < order.length; i++)
    for (const n of order[i].neighbors)
      if (!seen.has(n)) {
        seen.add(n);
        order.push(n);
      }
  for (const n of points) if (!seen.has(n)) order.push(n);
  const duration = Math.min(4200, Math.max(700, points.length * 22));
  order.forEach((n, i) => (n.delay = (duration * i) / points.length));
  animation = performance.now();
  if (opts.animate) motion.alpha(0.24).restart();
  paint();
}
get("replay").onclick = replay;

function paint() {
  if (frame) return;
  frame = requestAnimationFrame(() => {
    frame = 0;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    if (glide) {
      const now = performance.now(),
        dt = Math.min(48, now - glide.last),
        tau = 85 + opts.momentum * 385;
      const decay = Math.exp(-dt / tau);
      tx += glide.x * tau * (1 - decay);
      ty += glide.y * tau * (1 - decay);
      glide.last = now;
      glide.x *= decay;
      glide.y *= decay;
      if (!opts.animate || Math.hypot(glide.x, glide.y) < 0.016) glide = null;
      else paint();
    }
    const now = performance.now(),
      dt = Math.min(65, now - lastFrame || 16);
    lastFrame = now;
    const hot = drag?.node || hover || pins.keys().next().value;
    const focused = (n) => n === hot || pins.has(n);
    const target = hot ? 1 : 0;
    if (!opts.animate) highlight = target;
    else {
      highlight += (target - highlight) * (1 - Math.exp(-dt / 78));
      if (Math.abs(highlight - target) > 0.006) paint();
      else highlight = target;
    }
    let playing = false;
    if (zoomTarget) {
      const next =
        zoom +
        (zoomTarget - zoom) * (opts.animate ? 1 - Math.exp(-dt / 52) : 1);
      tx = zoomAnchor.x - ((zoomAnchor.x - tx) * next) / zoom;
      ty = zoomAnchor.y - ((zoomAnchor.y - ty) * next) / zoom;
      zoom = next;
      if (Math.abs(zoom - zoomTarget) < 0.0001) zoomTarget = null;
      else paint();
    }
    const progress = transitionStart
      ? Math.min(1, (performance.now() - transitionStart) / 400)
      : 1;
    const blend = progress * progress * (3 - 2 * progress);
    if (progress < 1) paint();
    else transitionStart = 0;
    for (const n of points) {
      const t = animation
        ? Math.min(1, Math.max(0, (now - animation - n.delay) / 480))
        : 1;
      n.reveal = 1 - (1 - t) ** 3;
      if (t < 1) playing = true;
      const destX = n.fromX * (1 - blend) + (n.x * zoom + tx) * blend;
      const destY = n.fromY * (1 - blend) + (n.y * zoom + ty) * blend;
      n.sx = destX + (width / 2 - destX) * (1 - n.reveal) * 0.42;
      n.sy = destY + (height / 2 - destY) * (1 - n.reveal) * 0.42;
    }
    if (playing) paint();
    else animation = 0;
    const x = (n) => n.sx,
      y = (n) => n.sy,
      r = (n) => Math.max(1.1, opts.size * n.r * Math.pow(zoom, 0.62));
    updateBranches(hot);
    const focusColor = hot && relation({ role: "current" })[1];
    const tone = (n) =>
      focused(n) ? focusColor : familyColors.get(n.id) || palette.node;
    const radius = (n) =>
      r(n) *
      (focused(n)
        ? 1 + 0.22 * highlight
        : hot && familyColors.has(n.id)
          ? 1 + 0.12 * highlight
          : 1);
    for (const active of [false, true]) {
      if (active && !hot) break;
      ctx.globalAlpha = active ? 1 : 1 - 0.94 * highlight;
      ctx.lineWidth = active
        ? (opts.thickness * 0.84 + 0.64 * highlight) * 0.75
        : opts.thickness * 0.84;
      ctx.strokeStyle = active ? palette.node : palette.edge;
      ctx.beginPath();
      for (const { source: a, target: b } of links) {
        if (
          outerNotes.size &&
          ((branches.has(a) && outerNotes.has(b)) ||
            (branches.has(b) && outerNotes.has(a)))
        )
          continue;
        if (
          (focused(a) ||
            focused(b) ||
            !!(hot && familyColors.has(a.id) && familyColors.has(b.id))) !==
          active
        )
          continue;
        const amount = Math.min(a.reveal, b.reveal);
        if (amount < 0.05) continue;
        if (amount < 1) {
          const from = a.delay < b.delay ? a : b,
            to = from === a ? b : a;
          ctx.moveTo(x(from), y(from));
          ctx.lineTo(
            x(from) + (x(to) - x(from)) * amount,
            y(from) + (y(to) - y(from)) * amount,
          );
          continue;
        }
        if (active) {
          // Direct edges use the other endpoint's relationship color.
          const color = tone(focused(b) ? a : b);
          ctx.stroke();
          ctx.beginPath();
          ctx.strokeStyle = color;
          ctx.moveTo(x(a), y(a));
          ctx.lineTo(x(b), y(b));
          ctx.stroke();
          ctx.beginPath();
          const dx = x(b) - x(a),
            dy = y(b) - y(a),
            len = Math.hypot(dx, dy);
          const room = len - radius(a) - radius(b);
          if (room > 15) {
            const ux = dx / len,
              uy = dy / len;
            const inset = radius(b) + Math.min(room * 0.38, dy < 0 ? 35 : 16);
            const px = x(b) - ux * inset,
              py = y(b) - uy * inset;
            const size = Math.min(6, room * 0.285);
            ctx.moveTo(px, py);
            ctx.lineTo(
              px - size * ux - size * 0.43 * uy,
              py - size * uy + size * 0.43 * ux,
            );
            ctx.lineTo(
              px - size * ux + size * 0.43 * uy,
              py - size * uy - size * 0.43 * ux,
            );
            ctx.closePath();
            ctx.fillStyle = color;
            ctx.fill();
            ctx.beginPath();
          }
          continue;
        }
        ctx.moveTo(x(a), y(a));
        ctx.lineTo(x(b), y(b));
        if (opts.arrows) {
          const theta = Math.atan2(b.y - a.y, b.x - a.x);
          const px = x(b) - Math.cos(theta) * (r(b) + 2),
            py = y(b) - Math.sin(theta) * (r(b) + 2);
          for (const d of [-0.48, 0.48]) {
            ctx.moveTo(px, py);
            ctx.lineTo(
              px - 6 * Math.cos(theta + d),
              py - 6 * Math.sin(theta + d),
            );
          }
        }
      }
      ctx.stroke();
    }
    // Draw the outer tier as one path. Keep the direct arrows prominent.
    if (outerNotes.size) {
      ctx.beginPath();
      ctx.strokeStyle = palette.node;
      ctx.globalAlpha = 0.65;
      ctx.lineWidth = (opts.thickness * 0.84 + 0.64 * highlight) * 0.75 * 0.68;
      for (const branch of branches)
        for (const leaf of branch.neighbors) {
          if (!outerNotes.has(leaf) || !branch.reveal || !leaf.reveal) continue;
          ctx.moveTo(x(branch), y(branch));
          ctx.lineTo(x(leaf), y(leaf));
        }
      ctx.stroke();
    }
    const labels = [];
    for (const n of points) {
      const match = query && matches(n, query);
      const familyColor = hot && familyColors.get(n.id);
      const outer = outerNotes.has(n);
      const dim =
        hot && !outer && !familyColor && !focused(n) && !direct.has(n);
      if (!n.reveal) continue;
      ctx.globalAlpha =
        (dim || !hot ? 1 - 0.86 * highlight : outer ? 0.85 : 1) *
        n.reveal *
        (n.entering ? blend : 1);
      if (focused(n)) {
        ctx.beginPath();
        ctx.fillStyle = focusColor;
        ctx.globalAlpha = 0.14 * highlight;
        ctx.arc(x(n), y(n), radius(n) + 6 * highlight, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      ctx.fillStyle =
        hot && !dim
          ? tone(n)
          : focused(n)
            ? palette.fg
            : n.id === selected
              ? palette.focus
              : n.group
                ? n.group
                : opts.colors
                  ? colors[n.kind]
                  : n.kind === "missing" || n.kind === "asset"
                    ? "#b0ac92"
                    : palette.node;
      ctx.beginPath();
      ctx.arc(x(n), y(n), radius(n) * n.reveal, 0, 2 * Math.PI);
      ctx.fill();
      ctx.lineWidth = 1;
      if (focused(n)) {
        ctx.strokeStyle = focusColor;
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.arc(x(n), y(n), radius(n) + 3, 0, 2 * Math.PI);
        ctx.stroke();
        if (pins.has(n)) {
          ctx.beginPath();
          ctx.arc(x(n), y(n), radius(n) + 6, 0, 2 * Math.PI);
          ctx.stroke();
        }
      } else if (n.id === selected || match) {
        ctx.strokeStyle = palette.node;
        ctx.beginPath();
        ctx.arc(x(n), y(n), r(n) + 4, 0, 2 * Math.PI);
        ctx.stroke();
      }
      const threshold = opts.fade * (local && points.length < 42 ? 0.3 : 1);
      n.opacity =
        opts.labels || match || focused(n) || familyColor
          ? 1
          : Math.min(1, Math.max(0, (zoom - threshold + 0.3) / 0.55));
      if (
        (n !== preview?.node || peeking) &&
        !dim &&
        (!outer || opts.labels || match || zoom > 2.2) &&
        n.opacity &&
        x(n) > -80 &&
        x(n) < width + 80 &&
        y(n) > -20 &&
        y(n) < height + 20
      )
        labels.push(n);
    }
    ctx.globalAlpha = 1;
    ctx.font = hot ? "600 12px system-ui" : "12px system-ui";
    ctx.textAlign = "center";
    if (hot && labels.includes(hot))
      labels.push(labels.splice(labels.indexOf(hot), 1)[0]);
    for (const n of labels) {
      ctx.globalAlpha = n.opacity * n.reveal * (n.entering ? blend : 1);
      const len = ctx.measureText(n.label).width + 12;
      const px = Math.max(len / 2, Math.min(width - len / 2, x(n))),
        py =
          y(n) > height - 36
            ? y(n) - radius(n) - (focused(n) ? 18 : 10)
            : y(n) + radius(n) + (focused(n) ? 25 : 17);
      ctx.fillStyle = palette.bg;
      ctx.fillRect(px - len / 2, py - 13, len, 18);
      ctx.fillStyle = hot ? tone(n) : palette.fg;
      ctx.fillText(n.label, px, py);
    }
  });
}
function hit(e) {
  let best,
    dist = Infinity;
  for (const n of points) {
    if (n.reveal < 0.5) continue;
    const d = Math.hypot(n.sx - e.clientX, n.sy - e.clientY);
    if (d < Math.max(9, opts.size * n.r * zoom ** 0.62 + 4) && d < dist) {
      best = n;
      dist = d;
    }
  }
  return best;
}
canvas.onpointerdown = (e) => {
  if (e.button !== 0 || peeking) return;
  dismiss();
  zoomTarget = null;
  glide = null;
  canvas.setPointerCapture(e.pointerId);
  const node = hit(e);
  if (node && toss?.node === node) {
    toss = null;
    node.vx = node.vy = 0;
  }
  drag = {
    node,
    vx: 0,
    vy: 0,
    last: e.timeStamp,
    px: e.clientX,
    py: e.clientY,
    x: e.clientX,
    y: e.clientY,
    tx,
    ty,
  };
  canvas.style.cursor = "grabbing";
};
canvas.onpointermove = (e) => {
  if (!drag) {
    if (peeking) return;
    const next = hit(e);
    if (next === hover) {
      if (preview) {
        clearTimeout(exitTimer);
        exitTimer = null;
      }
      return;
    }
    if (preview && !next) {
      if (!exitTimer) leaveCard();
      return;
    }
    schedule(next);
    hover = next;
    canvas.style.cursor = hover ? "pointer" : "grab";
    paint();
    return;
  }
  const dx = e.clientX - drag.x,
    dy = e.clientY - drag.y;
  if (!drag.moved && Math.hypot(dx, dy) < 3) return;
  animation = 0;
  transitionStart = 0;
  const dt = Math.max(4, e.timeStamp - drag.last),
    mix = 1 - Math.exp(-dt / 28);
  drag.vx += ((e.clientX - drag.px) / dt - drag.vx) * mix;
  drag.vy += ((e.clientY - drag.py) / dt - drag.vy) * mix;
  drag.last = e.timeStamp;
  drag.px = e.clientX;
  drag.py = e.clientY;
  drag.moved = true;
  auto = false;
  if (drag.node) {
    const n = drag.node;
    n.fx = n.x = (e.clientX - tx) / zoom;
    n.fy = n.y = (e.clientY - ty) / zoom;
    motion.alphaTarget(0.18).restart();
  } else {
    tx = drag.tx + dx;
    ty = drag.ty + dy;
  }
  paint();
};
canvas.onpointerup = canvas.onpointercancel = (e) => {
  if (!drag) return;
  const { node, moved, vx, vy, last } = drag;
  const speed = Math.hypot(vx, vy);
  const kick =
    moved &&
    opts.animate &&
    opts.momentum &&
    e.type === "pointerup" &&
    speed > 0.065
      ? Math.min(1, 2.1 / speed) *
        opts.momentum *
        Math.exp(-Math.max(0, e.timeStamp - last - 16) / 38)
      : 0;
  if (!node && kick) {
    glide = { x: vx * kick, y: vy * kick, last: performance.now() };
    hover = null;
  }
  drag = null;
  if (node && moved) {
    node.fx = node.fy = null;
    node.vx = node.vy = 0;
    hover = null;
    motion.alphaTarget(0);
    if (kick * speed > 0.025) {
      const now = performance.now();
      const tau = 105 + opts.momentum * 160;
      const gain = Math.min(
        kick * 1.32,
        (Math.min(width, height) * 0.34) / (speed * tau),
      );
      toss = {
        node,
        x: (vx * gain) / zoom,
        y: (vy * gain) / zoom,
        tau,
        start: now,
        last: now,
      };
      motion.alpha(0.17).restart();
    }
  }
  if (!moved && e.type === "pointerup") {
    if (node) pick(node.id, !e.shiftKey);
    else {
      panel(false);
      selected = local ? selected : null;
      if (query) {
        search.value = query = "";
        draw();
      } else sidebarIfReady();
    }
  }
  canvas.style.cursor = "grab";
  paint();
};
canvas.onpointerleave = () => {
  if (peeking) return;
  if (preview) {
    leaveCard();
    return;
  }
  dismiss();
  hover = null;
  paint();
};
canvas.onwheel = (e) => {
  dismiss();
  hover = null;
  glide = null;
  e.preventDefault();
  auto = false;
  zoomTarget = Math.max(
    0.025,
    Math.min(
      12,
      (zoomTarget || zoom) *
        Math.exp(-e.deltaY * (e.deltaMode ? 0.055 : e.ctrlKey ? 0.012 : 0.002)),
    ),
  );
  zoomAnchor = { x: e.clientX, y: e.clientY };
  paint();
};
function sidebarIfReady() {
  if (data) sidebar();
}
get("tools").onclick = () => panel(get("panel").hidden);
get("all").onclick = get("reset").onclick = () => {
  local = false;
  selected = null;
  search.value = query = "";
  draw();
  panel(false);
};
get("fit").onclick = () => {
  glide = toss = null;
  auto = true;
  zoomTarget = null;
  fit(true);
  paint();
  panel(false);
};
get("refresh").onclick = () => api.postMessage({ refresh: true });
search.oninput = () => {
  query = search.value.trim().toLowerCase();
  draw();
};
window.onkeydown = (e) => {
  if (get("familyView").open) return;
  if (
    e.code === "Space" &&
    !e.target.matches("input,select,textarea") &&
    !e.ctrlKey &&
    !e.metaKey &&
    !e.altKey
  ) {
    e.preventDefault();
    if (!e.repeat) peek(true);
    return;
  }

  if (e.key === "Escape") {
    peek(false);
    clearPins();
    hover = null;
    animation = 0;
    panel(false);
    if (query) {
      search.value = query = "";
      draw();
    }
    paint();
  }
  if (e.target === search) {
    if (e.key === "Enter" && query) details.querySelector("button")?.click();
    return;
  }
  if (e.target.matches("input,select")) return;
  if (e.key.toLowerCase() === "f" && !e.metaKey && !e.ctrlKey) {
    e.preventDefault();
    panel(true);
    get("filters").open = true;
    search.focus();
  }
};
window.onmessage = ({ data: msg }) => {
  if (msg.outline) return outlineCard(msg);
  if (msg.theme) setTheme(msg.theme);
  if (
    msg.follow &&
    (!opts.vault || vaultIds.has(msg.follow)) &&
    local &&
    lookup?.has(msg.follow) &&
    selected !== msg.follow
  ) {
    selected = msg.follow;
    query = search.value = "";
    draw();
  }
  if (!msg.nodes) return;
  if (!initialized) {
    Object.assign(defaults, msg.vaultDefaults);
    defaults.vault = !!msg.isVault;
    opts = {
      ...opts,
      ...msg.vaultDefaults,
      vault: defaults.vault,
      ...(msg.preferences || api.getState() || {}),
    };
    initialized = true;
    controls();
  }
  if (typeof msg.includeHidden === "boolean") {
    opts.hidden = msg.includeHidden;
    get("opt-hidden").checked = opts.hidden;
  }
  vaultIds = new Set(
    msg.nodes
      .filter((n) => /\.md$/i.test(n.id) && n.kind === "note")
      .map((n) => n.id),
  );
  const notes = new Set(vaultIds);
  const optional = new Set(
    msg.nodes
      .filter((n) => ["tag", "missing", "asset"].includes(n.kind))
      .map((n) => n.id),
  );
  for (const e of msg.edges)
    if (notes.has(e.source) && optional.has(e.target)) vaultIds.add(e.target);
  tags = new Map();
  for (const e of msg.edges)
    if (e.type === "tag") {
      if (!tags.has(e.source)) tags.set(e.source, new Set());
      tags.get(e.source).add(e.target.slice(5).toLowerCase());
    }
  fullData = data = msg;
  lookup = new Map(data.nodes.map((n) => [n.id, n]));
  if (lookup.has(msg.focus) && (!opts.vault || vaultIds.has(msg.focus))) {
    selected = msg.focus;
    local = true;
    query = search.value = "";
  }
  if (!lookup.has(selected)) {
    local = false;
    selected = null;
  }
  draw();
};
api.postMessage({ ready: true });
