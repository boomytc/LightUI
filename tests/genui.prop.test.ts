import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { diffComponents } from "../products/genui/src/contract-diff";
import {
  ROUTE_ERROR_INVALID_PROPS,
  ROUTE_ERROR_UNKNOWN_COMPONENT,
  SANDBOX_FIELD_ORDER,
  SANDBOX_HEIGHT,
  SANDBOX_PROMPT_MAX_LENGTH,
  classifyNativeRoute,
  createJsonObjectStream,
  interpretSandboxHeight,
  isPendingJsonFence,
  readClosedJsonObject,
  registry,
  sandboxEventTrusted,
  sandboxFieldOrderViolations,
  stripJsonCodeFence,
  validateComponentProps,
  validateSandboxCallback,
  validateSandboxPayload,
  type ComponentPropsSchema,
  type RouteComponentSchema,
} from "../products/genui/src/index";
import { arb, assertProperty } from "./pbt";

/** 将字符串按随机切点拆分为任意分块数组 */
const chunkedString = (sourceArb: ReturnType<typeof arb.string>) =>
  arb.map(
    arb.tuple(sourceArb, arb.array(arb.nat(64), { maxLength: 16 })),
    ([text, cuts]) => {
      if (text.length === 0) return [""];
      const sorted = [...new Set(cuts.map((c) => c % (text.length + 1)))].sort((a, b) => a - b);
      const chunks: string[] = [];
      let prev = 0;
      for (const pos of sorted) {
        chunks.push(text.slice(prev, pos));
        prev = pos;
      }
      chunks.push(text.slice(prev));
      return chunks;
    },
  );

describe("GenUI 协议与流式解析属性测试 (967fc75 / fff1eae / 2563829 / f3f2e93)", () => {
  it("不变量：增量流式解析器与 readClosedJsonObject 对任意分块划分在每个前缀上严格等价", () => {
    const packetArb = arb.oneOf(
      arb.map(
        arb.tuple3(
          arb.constantFrom("", "\uFEFF", "  ", "```json\n", "```json\r\n", "```\n", "```json", "```", "```json "),
          arb.jsonObject(2),
          arb.constantFrom("", "\n```", "\r\n```", " trailing prose", '{"extra":1}'),
        ),
        ([prefix, obj, suffix]) => `${prefix}${JSON.stringify(obj)}${suffix}`,
      ),
      arb.string({ maxLength: 48 }),
      arb.map(arb.string({ maxLength: 20 }), (s) => `{"broken": ${s}}`),
    );

    assertProperty(
      chunkedString(packetArb),
      (chunks) => {
        const stream = createJsonObjectStream();
        let acc = "";
        for (const chunk of chunks) {
          acc += chunk;
          const got = stream.push(chunk);
          const expected = readClosedJsonObject(acc);
          assert.deepEqual(got, expected);
        }
        assert.deepEqual(stream.status(), readClosedJsonObject(acc));
      },
      { runs: 250 },
    );
  });

  it("不变量：合法围栏/无围栏 JSON 对象的任意真前缀绝不会误判为 malformed (fff1eae / f3f2e93)", () => {
    const validFramedArb = arb.tuple3(
      arb.constantFrom("", "\uFEFF", "  \n", "```json\n", "```json\r\n", "```JSON  \r\n", "```\n", "```json ", "```json", "```"),
      arb.jsonObject(2),
      arb.constantFrom("", "\n```", "\r\n```", "  trailing text  ", '{"second":true}'),
    );

    assertProperty(
      validFramedArb,
      ([prefix, obj, suffix]) => {
        const json = JSON.stringify(obj);
        const full = `${prefix}${json}${suffix}`;
        const stream = createJsonObjectStream();
        let closedSeen = false;
        for (let i = 1; i <= full.length; i += 1) {
          const slice = full.slice(0, i);
          const r = readClosedJsonObject(slice);
          const s = stream.push(full[i - 1]!);
          assert.deepEqual(s, r);
          assert.notEqual(r.status, "malformed", `合法前缀不应为 malformed: ${JSON.stringify(slice)}`);
          if (r.status === "closed") {
            assert.deepEqual(r.value, obj);
            closedSeen = true;
          } else {
            assert.equal(closedSeen, false, "一旦闭合后不应退回 pending");
          }
        }
        assert.equal(closedSeen, true);
      },
      { runs: 150 },
    );
  });

  it("回归：尾随文本与相邻 JSON 对象闭合即提交，字符串内转义引号与花括号不提前闭合 (967fc75)", () => {
    assertProperty(
      arb.tuple(
        arb.string({ maxLength: 32, alphabet: 'abc"{}\\ \n\t' }),
        arb.string({ maxLength: 24 }),
      ),
      ([payloadStr, trailing]) => {
        const obj = { content: payloadStr, nested: { brace: "}\"{" } };
        const raw = `${JSON.stringify(obj)}${trailing}`;
        const res = readClosedJsonObject(raw);
        assert.equal(res.status, "closed");
        assert.deepEqual(res.value, obj);
      },
    );

    // 紧贴 { 的围栏与 CRLF 拆分回归
    assert.equal(isPendingJsonFence("```json\r"), true);
    assert.deepEqual(readClosedJsonObject('```json{"a":1}```'), { status: "closed", value: { a: 1 } });
    assert.deepEqual(readClosedJsonObject('```{"a":1}```'), { status: "closed", value: { a: 1 } });
    assert.equal(stripJsonCodeFence('```json\n{"a":"```"}\n```'), '{"a":"```"}');

    // createJsonObjectStream().reset() 完整清空已闭合/错误状态
    const stream = createJsonObjectStream();
    assert.equal(stream.push('{"ok":1}').status, "closed");
    stream.reset();
    assert.deepEqual(stream.status(), { status: "pending" });
    assert.deepEqual(stream.push('```json\n{"next":2}\n```'), { status: "closed", value: { next: 2 } });
    stream.reset();
    assert.equal(stream.push("not-json").status, "malformed");
    stream.reset();
    assert.deepEqual(stream.push('{"recovered":true}'), { status: "closed", value: { recovered: true } });
  });

  it("不变量：validateComponentProps 拒绝非 plain object、原型链属性与非法嵌套，并支持结构化 enum (fff1eae)", () => {
    const schema: ComponentPropsSchema = {
      type: "object",
      additionalProperties: false,
      properties: {
        title: { type: "string" },
        count: { type: "integer" },
        tags: { type: "array", items: { type: "string" } },
        config: {
          type: "object",
          additionalProperties: false,
          properties: {
            mode: { type: "object", enum: [{ k: "a" }, { k: "b" }] },
          },
          required: ["mode"],
        },
      },
      required: ["title"],
    };

    // 非 plain object 必须被拒绝，并给出清晰类型诊断（非含糊的 "object"）
    const nonPlainCases: ReadonlyArray<[unknown, string]> = [
      [null, "null"],
      [undefined, "undefined"],
      [[], "array"],
      [new Date(), "Date"],
      [new Map(), "Map"],
      [/re/, "RegExp"],
      [Object.create({ inherited: 1 }), "non-plain-object"],
      [42, "number"],
      ["str", "string"],
    ];
    for (const [nonPlain, expectedType] of nonPlainCases) {
      const errs = validateComponentProps(schema, nonPlain);
      assert.equal(errs.length, 1);
      assert.equal(errs[0]!.code, "not-object");
      assert.equal(errs[0]!.received, expectedType);
    }
    const nestedDateErrs = validateComponentProps(schema, { title: "ok", config: new Date() });
    assert.equal(nestedDateErrs.length, 1);
    assert.equal(nestedDateErrs[0]!.code, "type");
    assert.equal(nestedDateErrs[0]!.received, "Date");

    // classifyNativeRoute 拷贝 props 时防 __proto__ 原型链污染，并过滤顶层 undefined 键
    const openCatalog: RouteComponentSchema[] = [
      {
        name: "OpenCard",
        props: {
          type: "object",
          additionalProperties: true,
          properties: { a: { type: "string" } },
          required: ["a"],
        },
      },
    ];
    const protoPayload = JSON.parse('{"a":"ok","__proto__":{"polluted":true}}') as Record<string, unknown>;
    const committed = classifyNativeRoute(openCatalog, "OpenCard", protoPayload);
    assert.equal(committed.status, "commit");
    if (committed.status === "commit") {
      assert.equal(Object.getPrototypeOf(committed.props), Object.prototype);
      assert.equal(Object.hasOwn(committed.props, "__proto__"), true);
      assert.equal("polluted" in committed.props, false);
    }
    const filteredUndefined = classifyNativeRoute(openCatalog, "OpenCard", { a: "ok", extra: undefined });
    assert.equal(filteredUndefined.status, "commit");
    if (filteredUndefined.status === "commit") {
      assert.equal("extra" in filteredUndefined.props, false);
    }

    // 原型链键不能绕过 additionalProperties: false
    const protoObj = Object.create(null) as Record<string, unknown>;
    protoObj["title"] = "ok";
    Object.defineProperty(protoObj, "toString", { value: "evil", enumerable: true });
    Object.defineProperty(protoObj, "constructor", { value: "evil", enumerable: true });
    const protoErrs = validateComponentProps(schema, protoObj);
    assert.ok(protoErrs.some((e) => e.path === "toString" && e.code === "unexpected"));
    assert.ok(protoErrs.some((e) => e.path === "constructor" && e.code === "unexpected"));

    // 结构化对象 enum 深度匹配
    assert.deepEqual(
      validateComponentProps(schema, { title: "ok", config: { mode: { k: "a" } } }),
      [],
    );
    assert.ok(
      validateComponentProps(schema, { title: "ok", config: { mode: { k: "c" } } }).length > 0,
    );

    // classifyNativeRoute 动态按 registry 校验，永不降级为 text 且错误码准确
    const registryByName = new Map<string, RouteComponentSchema>(
      registry.map((entry) => [entry.name, entry as RouteComponentSchema]),
    );
    assertProperty(
      arb.tuple(arb.string({ maxLength: 16 }), arb.jsonValue(1)),
      ([compName, props]) => {
        const res = classifyNativeRoute(registry as readonly RouteComponentSchema[], compName, props);
        const matched = registryByName.get(compName);
        if (!matched) {
          assert.equal(res.status, "error");
          assert.equal(res.errorCode, ROUTE_ERROR_UNKNOWN_COMPONENT);
          assert.equal(res.fallbackRoute, false);
          assert.equal(res.degradeToText, false);
        } else if (validateComponentProps(matched.props, props).length === 0) {
          assert.equal(res.status, "commit");
        } else {
          assert.equal(res.status, "error");
          assert.equal(res.errorCode, ROUTE_ERROR_INVALID_PROPS);
          assert.equal(res.fallbackRoute, false);
          assert.equal(res.degradeToText, false);
        }
      },
    );
  });

  it("不变量：interpretSandboxHeight 有限数单调钳制至 [50, 4000] 整数且幂等，非有限数一律丢弃 (fff1eae)", () => {
    for (const bad of [NaN, Infinity, -Infinity, "100", null, undefined, {}]) {
      const res = interpretSandboxHeight(bad);
      assert.equal(res.ok, false);
    }

    assertProperty(arb.tuple(arb.float(-5000, 10000), arb.float(-5000, 10000)), ([a, b]) => {
      const ra = interpretSandboxHeight(a);
      const rb = interpretSandboxHeight(b);
      assert.equal(ra.ok, true);
      assert.equal(rb.ok, true);
      if (!ra.ok || !rb.ok) return;
      assert.ok(Number.isInteger(ra.height));
      assert.ok(ra.height >= SANDBOX_HEIGHT.min && ra.height <= SANDBOX_HEIGHT.max);
      assert.equal(ra.clamped, ra.height !== Math.ceil(a));
      // 幂等性
      const idem = interpretSandboxHeight(ra.height);
      assert.equal(idem.ok, true);
      if (idem.ok) {
        assert.equal(idem.height, ra.height);
        assert.equal(idem.clamped, false);
      }
      // 单调性
      if (a <= b) assert.ok(ra.height <= rb.height);
    });
  });

  it("不变量：validateSandboxCallback 严格拦截凭据与非 https，放行路径中的 @ (2563829 / f3f2e93)", () => {
    // 任意带凭据的 https URL 必被拒绝
    assertProperty(
      arb.tuple3(arb.ident(1, 8), arb.ident(0, 8), arb.ident(1, 10)),
      ([user, pass, host]) => {
        const credUrl = pass ? `https://${user}:${pass}@${host}.example.com/a` : `https://${user}@${host}.example.com/a`;
        const res = validateSandboxCallback("openLink", { url: credUrl });
        assert.equal(res.ok, false);
        if (!res.ok) assert.equal(res.code, "credentials_not_allowed");
      },
    );

    // 路径或反斜杠后的 @ 不是凭据，应合法放行 (f3f2e93)
    assertProperty(arb.tuple(arb.ident(1, 10), arb.ident(1, 8)), ([host, handle]) => {
      const pathAt = validateSandboxCallback("openLink", { url: `https://${host}.example.com/@${handle}` });
      assert.equal(pathAt.ok, true);
      const backslashAt = validateSandboxCallback("openLink", { url: `https://${host}.example.com\\@${handle}` });
      assert.equal(backslashAt.ok, true);
    });

    // 非 https 协议必被拒绝
    for (const proto of ["http:", "javascript:", "data:", "file:", "ftp:"]) {
      const res = validateSandboxCallback("openLink", { url: `${proto}//example.com` });
      assert.equal(res.ok, false);
    }

    // 含控制字符/内部空白的地址在 new URL 解析前即被拒绝，防 "https://\t/example.com" 绕过
    for (const ctrlUrl of [
      "https://\t/example.com",
      "https://\n/example.com",
      "https://\r/example.com",
      "https://example.com/\x00path",
      "https://example.com/a b",
    ]) {
      const res = validateSandboxCallback("openLink", { url: ctrlUrl });
      assert.equal(res.ok, false);
      if (!res.ok) assert.equal(res.code, "invalid_url");
    }

    // sendPrompt 长度边界 [1, 4000] 与 extra_fields 拒绝
    assertProperty(arb.string({ maxLength: 64 }), (text) => {
      const res = validateSandboxCallback("sendPrompt", { text });
      const trimmed = text.trim();
      if (trimmed.length === 0) {
        assert.equal(res.ok, false);
        if (!res.ok) assert.equal(res.code, "empty_text");
      } else {
        assert.equal(res.ok, true);
        if (res.ok && res.name === "sendPrompt") assert.equal(res.text, trimmed);
      }
    });
    const tooLong = validateSandboxCallback("sendPrompt", { text: "a".repeat(SANDBOX_PROMPT_MAX_LENGTH + 1) });
    assert.equal(tooLong.ok, false);
    if (!tooLong.ok) assert.equal(tooLong.code, "text_too_long");

    const extra = validateSandboxCallback("sendPrompt", { text: "hi", extra: 1 });
    assert.equal(extra.ok, false);
    if (!extra.ok) assert.equal(extra.code, "extra_fields");
  });

  it("不变量：validateSandboxPayload 键序置换检出、稀疏数组与非 plain object 拒绝与 sandboxEventTrusted 严格校验", () => {
    assert.equal(validateSandboxPayload(new Date()).ok, false);
    assert.equal(sandboxFieldOrderViolations(SANDBOX_FIELD_ORDER).length, 0);

    // 稀疏字符串数组必须被 isStringArray 拦截，避免展开产出 undefined
    const sparse = new Array<string>(2);
    const sparseRes = validateSandboxPayload({
      initialHeight: 200,
      placeholderMessages: sparse,
      css: "",
      html: [],
      jsFunctions: "",
      jsExpressions: [],
    });
    assert.equal(sparseRes.ok, false);
    if (!sparseRes.ok) {
      assert.ok(sparseRes.issues.some((item) => item.field === "placeholderMessages" && item.code === "type"));
    }

    // 任意相邻交换都会产生至少一个顺序违例
    for (let i = 0; i < SANDBOX_FIELD_ORDER.length - 1; i += 1) {
      const swapped = [...SANDBOX_FIELD_ORDER];
      [swapped[i], swapped[i + 1]] = [swapped[i + 1]!, swapped[i]!];
      assert.ok(sandboxFieldOrderViolations(swapped).length > 0);
    }

    // 重复键必须被判为顺序违例
    assert.ok(sandboxFieldOrderViolations(["css", "css"]).includes("css"));

    // sandboxEventTrusted 严格要求窗口引用一致，nonce 不能替代窗口检查且不能为空
    const winA = {};
    const winB = {};
    assert.equal(sandboxEventTrusted(winA, winA), true);
    assert.equal(sandboxEventTrusted(winA, winB), false);
    assert.equal(sandboxEventTrusted(winA, winB, { expected: "abc", received: "abc" }), false);
    assert.equal(sandboxEventTrusted(winA, winA, { expected: "", received: "" }), false);
    assert.equal(sandboxEventTrusted(winA, winA, { expected: "tok", received: "tok" }), true);
    assert.equal(sandboxEventTrusted(null, null), false);
  });

  it("不变量：contract-diff 拒绝非法 enum、非 boolean additionalProperties、稀疏 required 与缺 properties 的嵌套 required", () => {
    const sparseRequired = new Array<string>(1);
    const sparseEnum = new Array<string>(1);
    const broken = [
      {
        name: "Demo",
        description: "demo",
        props: {
          type: "object",
          additionalProperties: false,
          properties: {
            nested: {
              type: "object",
              additionalProperties: "false",
              required: ["id"],
            },
            badEnumNotArray: {
              type: "string",
              enum: "not-an-array",
            },
            badEnumEmpty: {
              type: "string",
              enum: [],
            },
            badEnumMismatch: {
              type: "string",
              enum: [123],
            },
            badEnumSparse: {
              type: "string",
              enum: sparseEnum,
            },
            nestedSparseReq: {
              type: "object",
              properties: { k: { type: "string" } },
              required: sparseRequired,
            },
          },
          required: sparseRequired,
        },
      },
    ];
    const errs = diffComponents(broken, broken);
    assert.ok(errs.some((e) => e.includes("required requires properties")));
    assert.ok(errs.some((e) => e.includes("additionalProperties must be a boolean")));
    assert.ok(errs.some((e) => e.includes("badEnumNotArray.enum must be a non-empty array")));
    assert.ok(errs.some((e) => e.includes("badEnumEmpty.enum must be a non-empty array")));
    assert.ok(errs.some((e) => e.includes("badEnumMismatch.enum[0] must match type string")));
    assert.ok(errs.some((e) => e.includes("badEnumSparse.enum[0] must match type string")));
    assert.ok(errs.some((e) => e.includes("nestedSparseReq.required must be a string array")));
    assert.ok(errs.some((e) => e.includes("props.required must be a string array")));
  });
});
