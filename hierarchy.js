const W = 160,
  H = 52,
  step = 90,
  spacing = 184;
function hierarchyLayout(rows) {
  const byKey = new Map(),
    stack = [],
    edges = [];
  for (const row of rows) {
    if (!byKey.has(row.key))
      byKey.set(row.key, { row, children: new Set(), pending: 0, rank: 0 });
    const n = byKey.get(row.key),
      parent = stack[row.depth - 1];
    stack[row.depth] = n;
    if (parent && !parent.children.has(n)) {
      parent.children.add(n);
      n.pending++;
      edges.push([parent, n]);
    }
  }
  // Longest path puts shared subclasses below even their deepest base.
  const nodes = [...byKey.values()],
    queue = nodes.filter((n) => !n.pending);
  for (const n of nodes) n.incoming = n.pending;
  let start = 0;
  for (let i = 0; i < nodes.length; i++) {
    if (i === queue.length) {
      // Break invalid inheritance cycles without looping.
      while (nodes[start].visited) start++;
      queue.push(nodes[start]);
    }
    const n = queue[i];
    n.visited = true;
    for (const child of n.children) {
      if (child.visited) continue;
      child.rank = Math.max(child.rank, n.rank + 1);
      if (!--child.pending) queue.push(child);
    }
  }
  const layers = [];
  for (const n of nodes) (layers[n.rank] ??= []).push(n);
  let width = 0;
  for (let i = layers.length - 1; i >= 0; i--) {
    let next = 0;
    for (const n of layers[i]) {
      let sum = 0,
        count = 0;
      for (const child of n.children)
        if (child.rank > i) {
          sum += child.x;
          count++;
        }
      n.x = Math.max(next, count ? sum / count : 0);
      n.y = i * step;
      next = n.x + spacing;
      width = Math.max(width, n.x + W);
    }
  }
  // Align single-child chains with their parent where there is room.
  for (const layer of layers) {
    for (const n of layer)
      for (const child of n.children) {
        if (
          child.rank > n.rank &&
          layers[child.rank].length === 1 &&
          n.children.size === 1 &&
          child.incoming === 1
        ) {
          child.x = n.x;
        }
      }
  }
  return {
    nodes: layers.flat(),
    edges,
    width,
    height: (layers.length - 1) * step + H,
  };
}
function openHierarchy(dialog, c, relation, jump) {
  const { nodes, edges, width, height } = hierarchyLayout(c.tree);
  dialog.replaceChildren();
  function add(parent, tag, cls, label = "") {
    const el = document.createElement(tag);
    el.className = cls;
    el.textContent = label;
    parent.append(el);
    return el;
  }
  const bar = add(dialog, "div", "familyBar");
  add(bar, "strong", "", c.name + " · Family tree");
  function control(label, title, action) {
    const b = add(bar, "button", "", label);
    b.title = title;
    b.setAttribute("aria-label", title);
    b.onclick = action;
    return b;
  }
  control("−", "Zoom out", () => zoom(0.8));
  const status = add(bar, "span", "percentage");
  control("+", "Zoom in", () => zoom(1.25));
  control("Fit", "Fit family tree", fit);
  control("×", "Close family tree", () => dialog.close());
  const area = add(dialog, "div", "familyArea"),
    stage = add(area, "div", "familyStage");
  add(
    dialog,
    "div",
    "familyHint",
    "Drag to pan  ·  Scroll to zoom  ·  Click a class to open",
  );
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("width", width);
  svg.setAttribute("height", height);
  stage.append(svg);
  for (const n of nodes) {
    const [role, color] = relation(n.row);
    n.color = color;
    n.links = [];
    const b = (n.button = add(stage, "button", "classNode"));
    b.style.left = n.x + "px";
    b.style.top = n.y + "px";
    b.style.width = W + "px";
    b.style.height = H + "px";
    b.style.setProperty("--tone", color);
    b.dataset.role = n.row.role;
    add(b, "strong", "", n.row.name);
    add(b, "span", "", role);
    b.title = n.row.name + " · " + n.row.id + " · " + (n.row.line + 1);
    b.onclick = () => {
      dialog.close();
      jump(n.row);
    };
    function highlight(active) {
      for (const [path, other] of n.links) {
        path.classList.toggle("lit", active);
        other.button.classList.toggle("linked", active);
      }
    }
    b.onmouseenter = () => highlight(true);
    b.onmouseleave = b.onblur = () => highlight(false);
    b.onfocus = () => {
      highlight(true);
      if (b.matches(":focus-visible")) {
        const left = x + n.x * scale,
          top = y + n.y * scale;
        if (
          left < 0 ||
          top < 0 ||
          left + W * scale > area.clientWidth ||
          top + H * scale > area.clientHeight
        ) {
          x = area.clientWidth / 2 - (n.x + W / 2) * scale;
          y = area.clientHeight / 2 - (n.y + H / 2) * scale;
          draw();
        }
      }
    };
  }
  for (const [a, b] of edges) {
    const path = document.createElementNS(svg.namespaceURI, "path");
    const from = a.x + W / 2,
      to = b.x + W / 2,
      top = a.y + H,
      bottom = b.y,
      mid = (top + bottom) / 2;
    let d =
      "M" +
      from +
      " " +
      top +
      " C" +
      from +
      " " +
      mid +
      " " +
      to +
      " " +
      mid +
      " " +
      to +
      " " +
      bottom;
    if (b.rank !== a.rank + 1) {
      const side = width + 12;
      d =
        "M" +
        from +
        " " +
        top +
        " v12 H" +
        side +
        " V" +
        (bottom - 12) +
        " H" +
        to +
        " v12";
      if (b.rank <= a.rank) path.setAttribute("stroke-dasharray", "4 4");
    }
    path.setAttribute("d", d);
    path.setAttribute("stroke", b.color);
    svg.append(path);
    a.links.push([path, b]);
    b.links.push([path, a]);
  }
  let x = 0,
    y = 0,
    scale = 1,
    base = 1,
    drag;
  function draw() {
    stage.style.transform =
      "translate(" + x + "px," + y + "px) scale(" + scale + ")";
    status.textContent = Math.round(scale * 100) + "%";
  }
  function fit() {
    scale = base = Math.max(
      0.001,
      Math.min(
        1.4,
        (area.clientWidth - 36) / width,
        (area.clientHeight - 32) / height,
      ),
    );
    x = (area.clientWidth - width * scale) / 2;
    y = (area.clientHeight - height * scale) / 2;
    draw();
  }
  function zoom(factor, u = area.clientWidth / 2, v = area.clientHeight / 2) {
    const next = Math.min(4, Math.max(base * 0.4, scale * factor));
    x = u + ((x - u) * next) / scale;
    y = v + ((y - v) * next) / scale;
    scale = next;
    draw();
  }
  area.onwheel = (e) => {
    e.preventDefault();
    const r = area.getBoundingClientRect();
    zoom(
      Math.exp(
        -Math.max(-300, Math.min(300, e.deltaY * (e.deltaMode ? 16 : 1))) *
          0.002,
      ),
      e.clientX - r.left,
      e.clientY - r.top,
    );
  };
  area.onpointerdown = (e) => {
    if (e.button || e.target.closest("button")) return;
    area.setPointerCapture(e.pointerId);
    drag = [e.clientX - x, e.clientY - y];
  };
  area.onpointermove = (e) => {
    if (drag) {
      x = e.clientX - drag[0];
      y = e.clientY - drag[1];
      draw();
    }
  };
  area.onlostpointercapture = () => (drag = null);
  dialog.onkeydown = (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    switch (e.key) {
      case "0":
        fit();
        break;
      case "+":
      case "=":
        zoom(1.25);
        break;
      case "-":
        zoom(0.8);
        break;
      case "ArrowUp":
        y += 48;
        break;
      case "ArrowDown":
        y -= 48;
        break;
      case "ArrowLeft":
        x += 48;
        break;
      case "ArrowRight":
        x -= 48;
        break;
      default:
        return;
    }
    e.preventDefault();
    draw();
  };
  dialog.showModal();
  fit();
  const resize = new ResizeObserver(fit);
  resize.observe(area);
  dialog.onclose = () => {
    resize.disconnect();
    dialog.onkeydown = null;
    dialog.replaceChildren();
  };
}
module.exports = { hierarchyLayout, openHierarchy };
