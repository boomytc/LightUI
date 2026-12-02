export const ROUTE_ERROR_UNKNOWN_COMPONENT = "unknown_component" as const;
export const ROUTE_ERROR_INVALID_PROPS = "invalid_props" as const;

export const ROUTE_ERROR_CODES = [
  ROUTE_ERROR_UNKNOWN_COMPONENT,
  ROUTE_ERROR_INVALID_PROPS,
] as const;

export type RouteErrorCode = (typeof ROUTE_ERROR_CODES)[number];

export const ROUTE_SURFACES = ["text", "native", "iframe"] as const;
export type RouteSurface = (typeof ROUTE_SURFACES)[number];

export const ROUTE_ENVELOPE_IS_COMPONENT = false as const;
export const ROUTE_PARTIAL_JSON_IS_ERROR = false as const;
export const ROUTE_HOST_DISPLAY = "in-place" as const;
export const ROUTE_PARTIAL_JSON_ACTION = "wait-until-closed" as const;

export const ROUTE_CODE_FENCE = {
  optional: true,
  strip: true,
  languages: ["", "json"],
} as const;

export const ROUTE_ENVELOPE = {
  $schema: "https://json-schema.org/draft/2020-12/schema",
  type: "object",
  additionalProperties: false,
  properties: {
    surface: {
      type: "string",
      enum: ["text", "native", "iframe"],
      description: "Target surface for this turn: text, native, or iframe.",
    },
    reason: {
      type: "string",
      description: "One-sentence rationale for choosing this surface.",
    },
    text: {
      type: "string",
      description: "Plain-text response or fallback summary.",
    },
    component: {
      type: "string",
      description: "Native component name from components.json when surface is native.",
    },
    props: {
      type: "object",
      description: "Props object validated against the named component schema when surface is native.",
    },
    document: {
      type: "string",
      description: "Self-contained HTML document when surface is iframe.",
    },
  },
  required: ["surface"],
} as const;

export const RENDER_ROUTE_ERRORS = [
  {
    code: ROUTE_ERROR_UNKNOWN_COMPONENT,
    when: "The component name is not in the contract catalog.",
    host: ROUTE_HOST_DISPLAY,
    fallbackRoute: false as const,
    degradeToText: false as const,
  },
  {
    code: ROUTE_ERROR_INVALID_PROPS,
    when: "Props fail that component's schema.",
    host: ROUTE_HOST_DISPLAY,
    fallbackRoute: false as const,
    degradeToText: false as const,
  },
] as const;

export const SUPPORTED_PROP_TYPES = [
  "string",
  "number",
  "integer",
  "boolean",
  "array",
  "object",
] as const;

export type SupportedPropType = (typeof SUPPORTED_PROP_TYPES)[number];

export type PropFieldSchema = {
  readonly type: string;
  readonly description?: string;
  readonly enum?: readonly unknown[];
  readonly items?: PropFieldSchema;
  readonly properties?: Readonly<Record<string, PropFieldSchema>>;
  readonly required?: readonly string[];
  readonly additionalProperties?: boolean;
};

export type ComponentPropsSchema = {
  readonly type: "object";
  readonly additionalProperties: boolean;
  readonly properties: Readonly<Record<string, PropFieldSchema>>;
  readonly required: readonly string[];
};

export type RouteComponentSchema = {
  readonly name: string;
  readonly props: ComponentPropsSchema;
};

export type RouteSchemaError = {
  path: string;
  code: "not-object" | "missing" | "unexpected" | "type";
  expected?: string;
  received?: string;
};

export type RouteHostError = {
  status: "error";
  errorCode: RouteErrorCode;
  display: typeof ROUTE_HOST_DISPLAY;
  surface: null;
  fallbackRoute: false;
  degradeToText: false;
  requestedComponent: string | null;
  errors: RouteSchemaError[];
};

export type NativeRouteCommit = {
  status: "commit";
  name: string;
  props: Record<string, unknown>;
};

export type ClosedJsonObject =
  | { status: "pending" }
  | { status: "closed"; value: Record<string, unknown> }
  | { status: "malformed"; raw: string; reason: string };

export type JsonObjectStream = {
  push: (chunk: string) => ClosedJsonObject;
  status: () => ClosedJsonObject;
  reset: () => void;
};

const TYPE_CHECK: Readonly<Record<SupportedPropType, (value: unknown) => boolean>> = {
  string: (value) => typeof value === "string",
  number: (value) => typeof value === "number" && Number.isFinite(value),
  integer: (value) => typeof value === "number" && Number.isInteger(value),
  boolean: (value) => typeof value === "boolean",
  array: (value) => Array.isArray(value),
  object: (value) => isPlainObject(value),
};

const OPENING_JSON_FENCE = /^\s*```(?:json)?(?:[ \t]*\r?\n|[ \t]*(?=\{))/i;
const PENDING_JSON_FENCE = /^\s*(?:`{1,3}|```(?:j(?:s(?:o)?)?|(?:json)?[ \t]*\r?))$/i;

/**
 * Strips a leading BOM and an optional Markdown ``` / ```json code fence.
 * A trailing closing ``` fence is only removed once a top-level JSON object closes,
 * so backticks inside an incomplete streamed string are never truncated.
 */
export function stripJsonCodeFence(source: string): string {
  const withoutBom = stripLeadingBom(source);
  const open = OPENING_JSON_FENCE.exec(withoutBom);
  if (!open) return withoutBom;
  const body = withoutBom.slice(open[0].length);
  const start = firstNonWhitespace(body, 0);
  if (start < 0 || body[start] !== "{") return body;
  const end = findClosedObjectEnd(body, start);
  if (end < 0) return body;
  const after = body.slice(end);
  if (/^\s*```[ \t]*\s*$/.test(after)) return body.slice(0, end);
  return body;
}

/** True while the buffer only contains an incomplete opening ``` / ```json fence. */
export function isPendingJsonFence(source: string): boolean {
  return PENDING_JSON_FENCE.test(stripLeadingBom(source));
}

export function validateComponentProps(schema: ComponentPropsSchema, props: unknown): RouteSchemaError[] {
  if (!isPlainObject(props)) {
    return [{ path: "", code: "not-object", received: describeValueType(props) }];
  }
  const errors: RouteSchemaError[] = [];
  validateObjectAgainstSchema(schema, props, "", errors);
  return errors;
}

export function classifyNativeRoute(
  catalog: readonly RouteComponentSchema[],
  component: unknown,
  props: unknown,
): NativeRouteCommit | RouteHostError {
  const requestedComponent = typeof component === "string" ? component : null;
  const known = requestedComponent
    ? catalog.find((entry) => entry.name === requestedComponent)
    : undefined;
  if (!requestedComponent || !known) {
    return hostError(ROUTE_ERROR_UNKNOWN_COMPONENT, requestedComponent, []);
  }
  const errors = validateComponentProps(known.props, props);
  if (errors.length > 0) {
    return hostError(ROUTE_ERROR_INVALID_PROPS, requestedComponent, errors);
  }
  const committed: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(props as Record<string, unknown>)) {
    if (value !== undefined) {
      // 使用 defineProperty 安全写入自有属性，防止 __proto__ 触发原型链 setter 污染原型。
      Object.defineProperty(committed, key, {
        value,
        enumerable: true,
        writable: true,
        configurable: true,
      });
    }
  }
  return {
    status: "commit",
    name: known.name,
    props: committed,
  };
}

/**
 * A partial JSON packet is not an error. Validation waits until the first
 * balanced object closes; trailing prose after that object is not part of the
 * packet and must not keep the turn pending forever. A balanced object whose
 * syntax fails JSON.parse resolves to `malformed` instead of remaining pending.
 */
export function readClosedJsonObject(buffer: string): ClosedJsonObject {
  const withoutBom = stripLeadingBom(buffer);
  const firstWs = firstNonWhitespace(withoutBom, 0);
  if (firstWs < 0) return { status: "pending" };
  if (PENDING_JSON_FENCE.test(withoutBom)) return { status: "pending" };

  const open = OPENING_JSON_FENCE.exec(withoutBom);
  const bodyStart = open ? open[0].length : 0;
  const start = firstNonWhitespace(withoutBom, bodyStart);
  if (start < 0) return { status: "pending" };
  if (withoutBom[start] !== "{") {
    return {
      status: "malformed",
      raw: withoutBom.slice(bodyStart).trim(),
      reason: "JSON packet must start with '{'",
    };
  }

  const end = findClosedObjectEnd(withoutBom, start);
  if (end < 0) return { status: "pending" };

  return parseClosedCandidate(withoutBom.slice(start, end));
}

/**
 * 增量流式 JSON 对象读取器：均摊 O(N) 扫描每个分块，
 * 且对任意分块划分在每个前缀上与 readClosedJsonObject 保持严格等价。
 */
export function createJsonObjectStream(): JsonObjectStream {
  let bomChecked = false;
  let buffer = "";
  let bodyStart = -1;
  let jsonStart = -1;
  let scanPos = 0;
  let depth = 0;
  let inString = false;
  let escaped = false;
  let settled = false;
  let nonObjectMalformed = false;
  let current: ClosedJsonObject = { status: "pending" };

  const reset = () => {
    bomChecked = false;
    buffer = "";
    bodyStart = -1;
    jsonStart = -1;
    scanPos = 0;
    depth = 0;
    inString = false;
    escaped = false;
    settled = false;
    nonObjectMalformed = false;
    current = { status: "pending" };
  };

  const push = (chunk: string): ClosedJsonObject => {
    if (settled) return current;
    if (chunk.length === 0) return current;

    let incoming = chunk;
    if (!bomChecked) {
      bomChecked = true;
      if (incoming.charCodeAt(0) === 0xfeff) {
        incoming = incoming.slice(1);
        if (incoming.length === 0) return current;
      }
    }

    buffer += incoming;

    if (nonObjectMalformed) {
      current = {
        status: "malformed",
        raw: buffer.slice(bodyStart).trim(),
        reason: "JSON packet must start with '{'",
      };
      return current;
    }

    if (jsonStart < 0) {
      if (bodyStart < 0) {
        const first = firstNonWhitespace(buffer, scanPos);
        if (first < 0) {
          scanPos = buffer.length;
          return current;
        }
        if (PENDING_JSON_FENCE.test(buffer)) return current;
        const open = OPENING_JSON_FENCE.exec(buffer);
        bodyStart = open ? open[0].length : 0;
        scanPos = bodyStart;
      }

      const start = firstNonWhitespace(buffer, scanPos);
      if (start < 0) {
        scanPos = buffer.length;
        return current;
      }
      if (buffer[start] !== "{") {
        nonObjectMalformed = true;
        current = {
          status: "malformed",
          raw: buffer.slice(bodyStart).trim(),
          reason: "JSON packet must start with '{'",
        };
        return current;
      }
      jsonStart = start;
      scanPos = start;
    }

    for (let i = scanPos; i < buffer.length; i += 1) {
      const ch = buffer[i];
      if (inString) {
        if (escaped) escaped = false;
        else if (ch === "\\") escaped = true;
        else if (ch === '"') inString = false;
        continue;
      }
      if (ch === '"') inString = true;
      else if (ch === "{") depth += 1;
      else if (ch === "}") {
        depth -= 1;
        if (depth === 0) {
          current = parseClosedCandidate(buffer.slice(jsonStart, i + 1));
          settled = true;
          return current;
        }
      }
    }
    scanPos = buffer.length;
    return current;
  };

  return {
    push,
    status: () => current,
    reset,
  };
}

function validateObjectAgainstSchema(
  schema: {
    readonly additionalProperties?: boolean;
    readonly properties?: Readonly<Record<string, PropFieldSchema>>;
    readonly required?: readonly string[];
  },
  record: Record<string, unknown>,
  prefix: string,
  errors: RouteSchemaError[],
): void {
  const properties = schema.properties ?? {};
  for (const key of schema.required ?? []) {
    if (!Object.hasOwn(record, key) || record[key] === undefined) {
      errors.push({ path: joinPath(prefix, key), code: "missing" });
    }
  }
  for (const [key, value] of Object.entries(record)) {
    const path = joinPath(prefix, key);
    const field = Object.hasOwn(properties, key) ? properties[key] : undefined;
    if (!field) {
      if (schema.additionalProperties === false) {
        errors.push({ path, code: "unexpected" });
      }
      continue;
    }
    if (value === undefined) continue;
    validateFieldValue(field, value, path, errors);
  }
}

function validateFieldValue(
  field: PropFieldSchema,
  value: unknown,
  path: string,
  errors: RouteSchemaError[],
): void {
  const check = Object.hasOwn(TYPE_CHECK, field.type)
    ? TYPE_CHECK[field.type as SupportedPropType]
    : undefined;
  if (!check || !check(value)) {
    errors.push({
      path,
      code: "type",
      expected: field.type,
      received: describeValueType(value),
    });
    return;
  }
  if (field.enum && !field.enum.some((item) => sameJsonValue(item, value))) {
    errors.push({
      path,
      code: "type",
      expected: field.enum.map((item) => JSON.stringify(item)).join(" | "),
      received: JSON.stringify(value),
    });
    return;
  }
  if (field.type === "array" && field.items) {
    const items = value as unknown[];
    for (let index = 0; index < items.length; index += 1) {
      validateFieldValue(field.items, items[index], `${path}[${index}]`, errors);
    }
    return;
  }
  if (field.type === "object" && (field.properties || field.required || field.additionalProperties === false)) {
    validateObjectAgainstSchema(field, value as Record<string, unknown>, path, errors);
  }
}

function joinPath(prefix: string, key: string): string {
  return prefix ? `${prefix}.${key}` : key;
}

function describeValueType(value: unknown): string {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  if (typeof value === "number") {
    if (Number.isNaN(value)) return "nan";
    if (!Number.isFinite(value)) return "infinity";
    return "number";
  }
  if (typeof value === "object") {
    if (isPlainObject(value)) return "object";
    const proto = Object.getPrototypeOf(value) as { constructor?: unknown } | null;
    const ctorName =
      proto && typeof proto.constructor === "function" && typeof proto.constructor.name === "string"
        ? proto.constructor.name
        : "";
    return ctorName && ctorName !== "Object" ? ctorName : "non-plain-object";
  }
  return typeof value;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== "object") return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function sameJsonValue(a: unknown, b: unknown): boolean {
  if (a === b || Object.is(a, b)) return true;
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i += 1) {
      if (!sameJsonValue(a[i], b[i])) return false;
    }
    return true;
  }
  if (isPlainObject(a) && isPlainObject(b)) {
    const keysA = Object.keys(a);
    const keysB = Object.keys(b);
    if (keysA.length !== keysB.length) return false;
    for (const key of keysA) {
      if (!Object.hasOwn(b, key) || !sameJsonValue(a[key], b[key])) return false;
    }
    return true;
  }
  return false;
}

function stripLeadingBom(source: string): string {
  return source.charCodeAt(0) === 0xfeff ? source.slice(1) : source;
}

function firstNonWhitespace(source: string, from: number): number {
  for (let i = from; i < source.length; i += 1) {
    const code = source.charCodeAt(i);
    if (code === 0x20 || code === 0x09 || code === 0x0a || code === 0x0d || code === 0x0c || code === 0x0b) {
      continue;
    }
    if (code > 0x7f && /\s/.test(source[i]!)) continue;
    return i;
  }
  return -1;
}

function parseClosedCandidate(candidate: string): ClosedJsonObject {
  let parsed: unknown;
  try {
    parsed = JSON.parse(candidate);
  } catch (error) {
    return {
      status: "malformed",
      raw: candidate,
      reason: error instanceof Error ? error.message : "invalid JSON",
    };
  }
  if (!isPlainObject(parsed)) {
    return {
      status: "malformed",
      raw: candidate,
      reason: `JSON packet must be an object, got ${describeValueType(parsed)}`,
    };
  }
  return { status: "closed", value: parsed };
}

/** 返回从 start 开始的第一个平衡顶层 `{...}` 的结束索引（不含），未闭合时返回 -1。 */
function findClosedObjectEnd(buffer: string, start: number): number {
  if (start < 0 || buffer[start] !== "{") return -1;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < buffer.length; i += 1) {
    const ch = buffer[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === "{") depth += 1;
    else if (ch === "}") {
      depth -= 1;
      if (depth === 0) return i + 1;
    }
  }
  return -1;
}

function hostError(
  code: RouteErrorCode,
  requestedComponent: string | null,
  errors: RouteSchemaError[],
): RouteHostError {
  const spec = RENDER_ROUTE_ERRORS.find((item) => item.code === code) ?? RENDER_ROUTE_ERRORS[0];
  return {
    status: "error",
    errorCode: code,
    display: spec.host,
    surface: null,
    fallbackRoute: spec.fallbackRoute,
    degradeToText: spec.degradeToText,
    requestedComponent,
    errors,
  };
}
