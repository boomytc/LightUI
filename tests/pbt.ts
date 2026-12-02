export type ShrinkFn<T> = (value: T) => Iterable<T>;

export type Arbitrary<T> = {
  generate: (rng: Rng, size: number) => T;
  shrink?: ShrinkFn<T>;
};

export type Rng = {
  next: () => number;
  int: (min: number, max: number) => number;
  bool: (prob?: number) => boolean;
  pick: <T>(items: readonly T[]) => T;
};

/** 确定性 mulberry32 伪随机数生成器，保证任意属性测试失败均可按种子精确复现。 */
function createRng(seed: number): Rng {
  let state = seed >>> 0;
  const next = () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int: (min: number, max: number) => {
      if (max <= min) return min;
      return min + Math.floor(next() * (max - min + 1));
    },
    bool: (prob = 0.5) => next() < prob,
    pick: <T>(items: readonly T[]): T => items[Math.floor(next() * items.length)]!,
  };
}

function* shrinkInt(value: number, min: number, max: number): Iterable<number> {
  // 区间跨 0 时统一向 0 收缩，避免负数反向增大绝对值。
  const target = min <= 0 && max >= 0 ? 0 : Math.abs(min) <= Math.abs(max) ? min : max;
  if (value === target) return;
  yield target;
  let diff = value - target;
  while (Math.abs(diff) > 1) {
    diff = Math.trunc(diff / 2);
    const candidate = value - diff;
    if (candidate >= min && candidate <= max && candidate !== value) yield candidate;
  }
}

function* shrinkArray<T>(arr: readonly T[], elemShrink?: ShrinkFn<T>): Iterable<T[]> {
  if (arr.length === 0) return;
  yield [];
  if (arr.length > 1) {
    yield arr.slice(0, Math.floor(arr.length / 2));
    yield arr.slice(Math.floor(arr.length / 2));
  }
  for (let i = 0; i < arr.length; i += 1) {
    yield [...arr.slice(0, i), ...arr.slice(i + 1)];
  }
  if (elemShrink) {
    for (let i = 0; i < arr.length; i += 1) {
      for (const shrunk of elemShrink(arr[i]!)) {
        const next = arr.slice();
        next[i] = shrunk;
        yield next;
      }
    }
  }
}

function* shrinkString(value: string): Iterable<string> {
  if (value.length === 0) return;
  yield "";
  if (value.length > 1) {
    yield value.slice(0, Math.floor(value.length / 2));
    yield value.slice(Math.floor(value.length / 2));
  }
  for (let i = 0; i < value.length; i += 1) {
    yield value.slice(0, i) + value.slice(i + 1);
  }
}

export const arb = {
  constant<T>(value: T): Arbitrary<T> {
    return { generate: () => value };
  },

  constantFrom<T>(...values: readonly T[]): Arbitrary<T> {
    return {
      generate: (rng) => rng.pick(values),
      *shrink(value) {
        if (values.length > 0 && value !== values[0]) yield values[0]!;
      },
    };
  },

  bool(): Arbitrary<boolean> {
    return {
      generate: (rng) => rng.bool(),
      *shrink(v) {
        if (v) yield false;
      },
    };
  },

  int(min = -100, max = 100): Arbitrary<number> {
    return {
      generate: (rng) => rng.int(min, max),
      shrink: (v) => shrinkInt(v, min, max),
    };
  },

  nat(max = 100): Arbitrary<number> {
    return arb.int(0, max);
  },

  float(min = -1000, max = 1000): Arbitrary<number> {
    return {
      generate: (rng) => min + rng.next() * (max - min),
      *shrink(v) {
        if (!Number.isFinite(v)) return;
        const truncated = Math.trunc(v);
        if (truncated !== v && truncated >= min && truncated <= max) yield truncated;
        if (min <= 0 && max >= 0 && v !== 0) yield 0;
      },
    };
  },

  string(options?: { minLength?: number; maxLength?: number; alphabet?: string }): Arbitrary<string> {
    const minLength = options?.minLength ?? 0;
    const maxLength = options?.maxLength ?? 24;
    const alphabet =
      options?.alphabet ??
      "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 _-./:#?@\\\"\'{}`$[]()*~";
    return {
      generate: (rng, size) => {
        const cap = Math.max(minLength, Math.min(maxLength, minLength + size));
        const len = rng.int(minLength, cap);
        let out = "";
        for (let i = 0; i < len; i += 1) {
          out += alphabet[rng.int(0, alphabet.length - 1)]!;
        }
        return out;
      },
      *shrink(value) {
        for (const cand of shrinkString(value)) {
          if (cand.length >= minLength) yield cand;
        }
      },
    };
  },

  ident(minLength = 1, maxLength = 12): Arbitrary<string> {
    const head = "abcdefghijklmnopqrstuvwxyz";
    const tail = "abcdefghijklmnopqrstuvwxyz0123456789-_";
    return {
      generate: (rng) => {
        const len = rng.int(minLength, maxLength);
        if (len <= 0) return "";
        let out = head[rng.int(0, head.length - 1)]!;
        for (let i = 1; i < len; i += 1) {
          out += tail[rng.int(0, tail.length - 1)]!;
        }
        return out;
      },
      *shrink(value) {
        if (value.length > minLength) yield value.slice(0, value.length - 1);
      },
    };
  },

  array<T>(elem: Arbitrary<T>, options?: { minLength?: number; maxLength?: number }): Arbitrary<T[]> {
    const minLength = options?.minLength ?? 0;
    const maxLength = options?.maxLength ?? 12;
    return {
      generate: (rng, size) => {
        const cap = Math.max(minLength, Math.min(maxLength, minLength + Math.ceil(size / 2)));
        const len = rng.int(minLength, cap);
        const out: T[] = [];
        for (let i = 0; i < len; i += 1) {
          out.push(elem.generate(rng, Math.max(1, size - 1)));
        }
        return out;
      },
      *shrink(value) {
        for (const cand of shrinkArray(value, elem.shrink)) {
          if (cand.length >= minLength) yield cand;
        }
      },
    };
  },

  tuple<A, B>(a: Arbitrary<A>, b: Arbitrary<B>): Arbitrary<[A, B]> {
    return {
      generate: (rng, size) => [a.generate(rng, size), b.generate(rng, size)],
      *shrink([va, vb]) {
        if (a.shrink) {
          for (const sa of a.shrink(va)) yield [sa, vb];
        }
        if (b.shrink) {
          for (const sb of b.shrink(vb)) yield [va, sb];
        }
      },
    };
  },

  tuple3<A, B, C>(a: Arbitrary<A>, b: Arbitrary<B>, c: Arbitrary<C>): Arbitrary<[A, B, C]> {
    return {
      generate: (rng, size) => [a.generate(rng, size), b.generate(rng, size), c.generate(rng, size)],
      *shrink([va, vb, vc]) {
        if (a.shrink) for (const sa of a.shrink(va)) yield [sa, vb, vc];
        if (b.shrink) for (const sb of b.shrink(vb)) yield [va, sb, vc];
        if (c.shrink) for (const sc of c.shrink(vc)) yield [va, vb, sc];
      },
    };
  },

  oneOf<T>(...arbs: readonly Arbitrary<T>[]): Arbitrary<T> {
    return {
      generate: (rng, size) => rng.pick(arbs).generate(rng, size),
    };
  },

  map<A, B>(source: Arbitrary<A>, fn: (value: A) => B): Arbitrary<B> {
    return {
      generate: (rng, size) => fn(source.generate(rng, size)),
    };
  },

  record<T extends Record<string, unknown>>(
    shape: { [K in keyof T]: Arbitrary<T[K]> },
  ): Arbitrary<T> {
    const entries = Object.entries(shape) as Array<[keyof T, Arbitrary<T[keyof T]>]>;
    return {
      generate: (rng, size) => {
        const out = {} as T;
        for (const [key, itemArb] of entries) {
          out[key] = itemArb.generate(rng, size);
        }
        return out;
      },
      *shrink(value) {
        for (const [key, itemArb] of entries) {
          if (!itemArb.shrink) continue;
          for (const shrunk of itemArb.shrink(value[key])) {
            yield { ...value, [key]: shrunk };
          }
        }
      },
    };
  },

  jsonValue(maxDepth = 2): Arbitrary<unknown> {
    const asUnknown = <T>(a: Arbitrary<T>): Arbitrary<unknown> => ({
      generate: (rng, size) => a.generate(rng, size),
    });
    const primitive = arb.oneOf<unknown>(
      asUnknown(arb.constant(null)),
      asUnknown(arb.bool()),
      asUnknown(arb.int(-1000, 1000)),
      asUnknown(arb.string({ maxLength: 16 })),
    );
    if (maxDepth <= 0) return primitive;
    const child = arb.jsonValue(maxDepth - 1);
    return arb.oneOf<unknown>(
      primitive,
      asUnknown(arb.array(child, { maxLength: 4 })),
      asUnknown(
        arb.map(
          arb.array(arb.tuple(arb.ident(1, 6), child), { maxLength: 4 }),
          (pairs) => Object.fromEntries(pairs),
        ),
      ),
    );
  },

  jsonObject(maxDepth = 2): Arbitrary<Record<string, unknown>> {
    return arb.map(
      arb.array(arb.tuple(arb.ident(1, 8), arb.jsonValue(maxDepth)), { maxLength: 6 }),
      (pairs) => Object.fromEntries(pairs),
    );
  },
};

export type PropertyOptions = {
  runs?: number;
  seed?: number;
  maxShrinkSteps?: number;
};

/** 执行随机属性测试，失败时自动收缩至最小反例并抛出可读诊断错误。 */
export function assertProperty<T>(
  arbitrary: Arbitrary<T>,
  predicate: (value: T) => void | boolean,
  options?: PropertyOptions,
): void {
  const runs = options?.runs ?? 200;
  const envSeed = process.env.PBT_SEED ? Number(process.env.PBT_SEED) : undefined;
  const seed = options?.seed ?? (Number.isFinite(envSeed) ? envSeed! : 0x51a7c0de);
  const maxShrinkSteps = options?.maxShrinkSteps ?? 64;
  const rng = createRng(seed);

  const check = (value: T): { ok: true } | { ok: false; error: unknown } => {
    try {
      const res = predicate(value);
      if (res === false) return { ok: false, error: new Error("属性断言返回 false") };
      return { ok: true };
    } catch (error) {
      return { ok: false, error };
    }
  };

  for (let run = 0; run < runs; run += 1) {
    const size = Math.min(32, 2 + Math.floor((run / Math.max(1, runs)) * 30));
    const sample = arbitrary.generate(rng, size);
    const outcome = check(sample);
    if (outcome.ok) continue;

    let minimal = sample;
    let minimalError = outcome.error;
    let shrinkCount = 0;

    if (arbitrary.shrink) {
      let improved = true;
      while (improved && shrinkCount < maxShrinkSteps) {
        improved = false;
        for (const candidate of arbitrary.shrink(minimal)) {
          const nextOutcome = check(candidate);
          if (!nextOutcome.ok) {
            minimal = candidate;
            minimalError = nextOutcome.error;
            shrinkCount += 1;
            improved = true;
            break;
          }
        }
      }
    }

    const reason = minimalError instanceof Error ? minimalError.message : String(minimalError);
    let formatted: string;
    try {
      formatted = JSON.stringify(minimal);
    } catch {
      formatted = String(minimal);
    }
    throw new Error(
      `属性测试失败（seed=${seed}, run=${run + 1}/${runs}, shrinks=${shrinkCount}）\n` +
        `最小反例: ${formatted}\n` +
        `原因: ${reason}`,
    );
  }
}
