/** Visual subset of HA Floorplan. No code evaluation or service dispatch. */
export class UnsupportedPlan extends Error {}
export function requirePlan(condition) {
  if (!condition) throw new UnsupportedPlan("Unsupported floorplan");
}

const scalar = value => typeof value === "string" || typeof value === "boolean" || Number.isFinite(value);
const token = /"(?:[^"\\]|\\["\\])*"|'(?:[^'\\]|\\['\\])*'|entity\.(?:state|attributes\.[A-Za-z_]\w*)|typeof|null|true|false|-?\d+(?:\.\d+)?|===?|!==?|[<>]=?|&&|\|\||[()+?:]/y;

// Parse once per binding. The functions built here can only read the supplied
// entity and return scalars. Arbitrary identifiers and calls have no grammar.
export function compileValue(value) {
  requirePlan(scalar(value) && String(value).length <= 512);
  if (typeof value !== "string" || !value.includes("${")) return () => value;
  requirePlan(value.startsWith("${") && value.endsWith("}"));
  const tokens = [], source = value.slice(2, -1).trim();
  let offset = 0;
  while (offset < source.length) {
    if (/\s/.test(source[offset])) {offset++; continue;}
    token.lastIndex = offset;
    const match = token.exec(source);
    requirePlan(match && tokens.length < 96);
    tokens.push(match[0]);
    offset = token.lastIndex;
  }
  let pos = 0;
  function accept(expected) {
    if (tokens[pos] !== expected) return false;
    pos++;
    return true;
  }
  function atom() {
    if (accept("typeof")) {
      const operand = atom();
      return entity => typeof operand(entity);
    }
    if (accept("(")) {
      const nested = conditional();
      requirePlan(accept(")"));
      return nested;
    }
    const item = tokens[pos++];
    requirePlan(item);
    if (item === "entity.state") return entity => entity.state;
    if (item.startsWith("entity.attributes.")) {
      const name = item.slice("entity.attributes.".length);
      return entity => {
        const attrs = entity.attributes || {};
        if (!Object.hasOwn(attrs, name)) return undefined;
        return scalar(attrs[name]) ? attrs[name] : null;
      };
    }
    if (/^["']/.test(item)) {
      const literal = item.slice(1, -1).replace(/\\(.)/g, "$1");
      return () => literal;
    }
    requirePlan(["null","true","false"].includes(item) || Number.isFinite(Number(item)));
    const literal = JSON.parse(item);
    return () => literal;
  }
  function binary(next, operators) {
    let read = next();
    while (operators.includes(tokens[pos])) {
      const op = tokens[pos++], left = read, right = next();
      if (op === "+") read = entity => left(entity) + right(entity);
      else if (op === "<") read = entity => left(entity) < right(entity);
      else if (op === ">") read = entity => left(entity) > right(entity);
      else if (op === "<=") read = entity => left(entity) <= right(entity);
      else if (op === ">=") read = entity => left(entity) >= right(entity);
      else if (op === "||") read = entity => left(entity) || right(entity);
      else if (op === "&&") read = entity => left(entity) && right(entity);
      // Preserve the source distinction between numeric strings and numbers.
      else if (op === "==") read = entity => left(entity) == right(entity);
      else if (op === "!=") read = entity => left(entity) != right(entity);
      else if (op === "===") read = entity => left(entity) === right(entity);
      else read = entity => left(entity) !== right(entity);
    }
    return read;
  }
  const sum = () => binary(atom, ["+"]);
  const compare = () => binary(sum, ["<",">","<=",">="]);
  const equality = () => binary(compare, ["==","===","!=","!=="]);
  const and = () => binary(equality, ["&&"]);
  function conditional() {
    const test = binary(and, ["||"]);
    if (!accept("?")) return test;
    const yes = conditional();
    requirePlan(accept(":"));
    const no = conditional();
    return entity => test(entity) ? yes(entity) : no(entity);
  }
  const expression = conditional();
  requirePlan(pos === tokens.length);
  return expression;
}

const list = value => Array.isArray(value) ? value : value ? [value] : [];
export function findFloorplan(dashboard, widget, user) {
  const matches = [];
  function visit(card, depth) {
    requirePlan(depth <= 15);
    if (card?.type === "custom:floorplan-card") matches.push(card.config);
    for (const child of [...list(card?.cards), ...list(card?.card)]) visit(child, depth + 1);
  }
  for (const [index, view] of list(dashboard?.views).entries()) {
    if (widget.view && (view.path ?? String(index)) !== widget.view) continue;
    if (!user?.is_admin && view.visible !== undefined && view.visible !== true &&
        !(Array.isArray(view.visible) && view.visible.some(entry => entry.user === user?.id))) continue;
    for (const group of [view, ...list(view.sections)]) visit(group, 0);
  }
  const source = matches[(widget.card_number ?? 1) - 1];
  if (!source) throw new Error("Missing floorplan");
  requirePlan(typeof source === "object" && !source.pages && !source.defaults?.state_action);
  return source;
}

export function visualRules(rules) {
  requirePlan(Array.isArray(rules) && rules.length <= 1000);
  const bindings = [], layers = new Set();
  let count = 0;
  for (const rule of rules) {
    // Literal mode names are editor choices. No gesture handler survives.
    for (const tap of list(rule.tap_action)) {
      const data = tap?.service_data ?? tap?.data;
      if (tap?.service === "floorplan.class_set" && data?.element === "mode" &&
          typeof data.class === "string" && /^[\w-]{1,80}$/.test(data.class)) layers.add(data.class);
    }
    if (!rule.state_action) continue;
    requirePlan(typeof rule.entity === "string" && /^[a-z0-9_]+\.[a-z0-9_]+$/.test(rule.entity));
    const actions = list(rule.state_action);
    requirePlan(actions.length > 0 && actions.length <= 64);
    for (const action of actions) {
      const field = action?.service === "floorplan.class_set" ? "class" :
        action?.service === "floorplan.text_set" ? "text" : null;
      requirePlan(field && action.action === "call-service" && bindings.length < 4000);
      const data = action.service_data ?? action.data;
      const id = data?.element ?? rule.element;
      requirePlan(typeof id === "string" && id.length > 0 && id.length <= 256 && !data?.elements);
      const read = compileValue(typeof data === "string" ? data : data?.[field]);
      bindings.push({entity:rule.entity, id, field, read});
    }
    count++;
  }
  return {bindings, count, layers:[...layers]};
}
