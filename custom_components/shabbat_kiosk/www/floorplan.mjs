/** A detached SVG projection. No source card, HTML or SVG node is mounted. */
import {findFloorplan, visualRules, UnsupportedPlan, requirePlan} from "./floorplan-rules.mjs";

const SVG = "http://www.w3.org/2000/svg";
const elements = new Set(("svg defs style title desc g path circle rect line polygon polyline ellipse text tspan " +
  "pattern linearGradient radialGradient stop filter feDropShadow feGaussianBlur clipPath mask symbol use").split(" "));
const MAX_BYTES = 2 * 1024 * 1024;
const UNKNOWN = {state:"unavailable",attributes:{}};

async function artwork(field, mime, extension, signal) {
  const path = field?.location ?? field;
  requirePlan(typeof path === "string" && path.length <= MAX_BYTES * 1.4);
  const prefix = "data:" + mime + ";base64,";
  if (path.startsWith(prefix)) {
    const bytes = Uint8Array.from(atob(path.slice(prefix.length)), c => c.charCodeAt(0));
    requirePlan(bytes.length <= MAX_BYTES);
    return new TextDecoder("utf-8",{fatal:true}).decode(bytes);
  }
  requirePlan(/^\/local\/[\w./-]+$/.test(path) && !path.split("/").includes("..") && path.endsWith(extension));
  const response = await fetch(path, {signal, credentials:"same-origin", redirect:"error", cache:"no-cache"});
  if (!response.ok) throw new Error("Artwork unavailable");
  const reader = response.body.getReader(), decoder = new TextDecoder("utf-8",{fatal:true});
  let text = "", length = 0;
  while (true) {
    const {done,value} = await reader.read();
    if (done) return text + decoder.decode();
    length += value.length;
    requirePlan(length <= MAX_BYTES);
    text += decoder.decode(value,{stream:true});
  }
}

function checkStyles(text) {
  // Only in-document paint, gradient and filter references.
  const css = text.replace(/\/\*[\s\S]*?\*\//g,"").replace(/url\(\s*["']?#[\w.:-]+["']?\s*\)/gi,"");
  requirePlan(!/url\s*\(|@import|@font-face|image-set\s*\(|\\|expression\s*\(/i.test(css));
}

function drawing(xml, css, widget, layers) {
  requirePlan(!/<!DOCTYPE|<\?xml-stylesheet/i.test(xml));
  const doc = new DOMParser().parseFromString(xml,"image/svg+xml");
  const root = doc.documentElement;
  requirePlan(root.namespaceURI === SVG && root.localName === "svg" && !doc.querySelector("parsererror"));
  const ids = new Set();
  for (const node of doc.querySelectorAll("*")) {
    requirePlan(node.namespaceURI === SVG && elements.has(node.localName));
    if (node.id) {
      requirePlan(!ids.has(node.id));
      ids.add(node.id);
    }
    for (const attr of node.attributes) {
      requirePlan(!/^on|^tabindex$|^base$/i.test(attr.localName));
      if (attr.localName === "href") requirePlan(/^#[\w.:-]+$/.test(attr.value));
      if (attr.localName === "style" || /url\s*\(/i.test(attr.value)) checkStyles(attr.value);
    }
    if (node.localName === "style") checkStyles(node.textContent);
  }
  if (css) {
    checkStyles(css);
    const style = doc.createElementNS(SVG,"style");
    style.textContent = css;
    root.prepend(style);
  }
  if (widget.layer) {
    const mode = doc.getElementById("mode");
    requirePlan(mode && layers.includes(widget.layer));
    mode.setAttribute("class",widget.layer);
  }
  if (widget.hide_controls !== false) {
    for (const id of ["nav","open-live","key"]) doc.getElementById(id)?.remove();
  }
  const box = (widget.view_box || root.getAttribute("viewBox") || "").trim().split(/[\s,]+/).map(Number);
  requirePlan(box.length === 4 && box.every(n => Number.isFinite(n) && Math.abs(n) <= 100000)
    && box[2] > 0 && box[3] > 0);
  root.setAttribute("viewBox", box.join(" "));
  root.setAttribute("width",String(box[2]));
  root.setAttribute("height",String(box[3]));
  return doc;
}

export async function loadFloorplan(hass, widget, signal) {
  requirePlan(/^[\w-]{1,100}$/.test(widget.dashboard || ""));
  const read = message => hass.callWS ? hass.callWS(message) : hass.connection.sendMessagePromise(message);
  if (hass.user?.is_admin !== true) {
    // Config access alone does not establish dashboard visibility.
    const listing = await read({type:"lovelace/dashboards/list"});
    if (!hass.user?.id || !listing.some(item => item.url_path === widget.dashboard && item.require_admin === false))
      throw new Error("Dashboard unavailable");
  }
  if (signal.aborted) throw new Error("Cancelled");
  const dashboard = await read({type:"lovelace/config",url_path:widget.dashboard});
  if (signal.aborted) throw new Error("Cancelled");
  const source = findFloorplan(dashboard,widget,hass.user);
  const {bindings, count, layers} = visualRules(source.rules);
  const [xml,css] = await Promise.all([
    artwork(source.image,"image/svg+xml",".svg",signal),
    source.stylesheet ? artwork(source.stylesheet,"text/css",".css",signal) : "",
  ]);
  const doc = drawing(xml,css,widget,layers);
  for (const binding of bindings) {
    binding.node = doc.getElementById(binding.id);
    requirePlan(binding.node && (binding.field !== "text" || ["text","tspan"].includes(binding.node.localName)));
  }
  let first = true;
  return {
    count, layers,
    frame(states) {
      let dirty = first;
      for (const binding of bindings) {
        const entity = states?.[binding.entity] || UNKNOWN;
        const value = String(binding.read(entity) ?? "").slice(0,512);
        if (binding.value === value) continue;
        binding.value = value;
        dirty = true;
        if (binding.field === "text") binding.node.textContent = value;
        else binding.node.setAttribute("class",value);
      }
      if (!dirty) return null;
      first = false;
      const markup = new XMLSerializer().serializeToString(doc.documentElement);
      return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(markup);
    },
  };
}

function clear(view, status) {
  view.floorplan?.abort.abort();
  view.floorplan = null;
  view.map.hidden = true;
  view.map.replaceChildren();
  view.status.hidden = false;
  view.section.dataset.contentState = status;
}

export function disposeFloorplan(view) {
  if (view.map && (view.floorplan || view.widget?.source === "floorplan")) clear(view,"unavailable");
}

function errorState(view, task, error) {
  if (task !== view.floorplan) return;
  clear(view,error instanceof UnsupportedPlan ? "unsupported" : "unavailable");
  view.retryAt = Date.now() + 30000;
  view.status.textContent = error instanceof UnsupportedPlan ? view.words.unsupportedPlan : view.words.showMissing;
}

function paint(card,view,task) {
  const src = task.plan.frame(card._hass.states);
  if (!src) return;
  const image = new Image();
  image.className = "blueprint-art";
  image.draggable = false;
  image.alt = view.widget.label || view.words.blueprint;
  task.image = image;
  image.src = src;
  image.decode().then(() => {
    if (task !== view.floorplan || task.image !== image || !view.section.isConnected) return;
    if (!image.naturalWidth || !image.naturalHeight) throw new Error("Invalid image");
    view.map.replaceChildren(image);
    view.map.hidden = false;
    view.section.dataset.contentState = "ready";
    view.status.hidden = !card.config.preview;
    view.status.textContent = view.words.visualRules + " · " + task.plan.count;
    if (card.config.preview && task.announced !== task.plan) {
      task.announced = task.plan;
      card.dispatchEvent(new CustomEvent("floorplan-ready",{
        detail:{widget:view.widget,layers:task.plan.layers},
      }));
    }
  }).catch(error => {
    if (task.image === image) errorState(view,task,error);
  });
}

export function renderFloorplan(card,view,words) {
  view.words = words;
  view.map.setAttribute("aria-label",view.widget.label || words.blueprint);
  const hass = card._hass, user = hass?.user?.id, admin = hass?.user?.is_admin === true;
  if (!card.connected || !view.section.isConnected || !view.widget.dashboard) {
    clear(view,"unavailable");
    view.retryAt = 0;
    view.status.textContent = words.showMissing;
    return;
  }
  let task = view.floorplan;
  if (task && (task.user !== user || task.admin !== admin || task.connection !== hass.connection)) {
    clear(view,"loading");
    task = null;
  }
  if (task?.plan) {
    try { paint(card,view,task); }
    catch (error) { errorState(view,task,error); return; }
  }
  const now = Date.now();
  if (task?.loading || now < (task?.refreshAt || view.retryAt || 0)) return;
  if (!task) {
    task = view.floorplan = {user,admin,connection:hass.connection,abort:new AbortController()};
    view.status.textContent = words.loadingMap;
    view.section.dataset.contentState = "loading";
  }
  task.loading = true;
  const timeout = setTimeout(() => errorState(view,task,new Error("Timeout")),15000);
  // Avoid a dashboard read for every character typed into the preview.
  const load = () => loadFloorplan(hass,view.widget,task.abort.signal).then(plan => {
    if (view.floorplan !== task || !view.section.isConnected) return;
    task.plan = plan;
    task.loading = false;
    task.refreshAt = Date.now() + 300000;
    paint(card,view,task);
  }).catch(error => errorState(view,task,error)).finally(() => clearTimeout(timeout));
  if (card.config.preview) {
    const delay = setTimeout(load,250);
    task.abort.signal.addEventListener("abort",() => {clearTimeout(delay);clearTimeout(timeout);},{once:true});
  } else load();
}
