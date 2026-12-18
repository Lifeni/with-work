const RANDOM_SPACE = 2 ** 53;

export type RandomIntSource = (min: number, max: number) => number;

function rangeSpan(min: number, max: number): number {
  if (!Number.isSafeInteger(min) || !Number.isSafeInteger(max)) {
    throw new RangeError("随机范围必须为安全整数");
  }
  if (max < min) throw new RangeError("最大值不能小于最小值");
  const span = max - min + 1;
  if (!Number.isSafeInteger(span)) throw new RangeError("随机范围过大");
  return span;
}

function randomUnit53(): number {
  const words = new Uint32Array(2);
  crypto.getRandomValues(words);
  return (words[0]! & 0x1fffff) * 2 ** 32 + words[1]!;
}

/** 闭区间 [min, max] 内的均匀随机整数，使用拒绝采样消除取模偏差。 */
export function randomInt(min: number, max: number): number {
  const span = rangeSpan(min, max);
  if (span > RANDOM_SPACE) throw new RangeError("随机范围过大");
  const limit = Math.floor(RANDOM_SPACE / span) * span;
  let value = randomUnit53();
  while (value >= limit) value = randomUnit53();
  return min + (value % span);
}

/** Fisher–Yates 洗牌，不修改原数组。 */
export function shuffle<T>(items: readonly T[], nextInt: RandomIntSource = randomInt): T[] {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index--) {
    const target = nextInt(0, index);
    [result[index], result[target]] = [result[target]!, result[index]!];
  }
  return result;
}

/** 不放回抽取指定数量的项目。 */
export function pickUnique<T>(
  items: readonly T[],
  count: number,
  nextInt: RandomIntSource = randomInt,
): T[] {
  if (!Number.isFinite(count)) throw new RangeError("抽取数量必须为数字");
  const target = Math.max(0, Math.min(Math.trunc(count), items.length));
  return shuffle(items, nextInt).slice(0, target);
}

/** 不放回抽取整数，保持结果顺序为抽中的先后顺序。 */
export function uniqueRandomInts(
  min: number,
  max: number,
  count: number,
  nextInt: RandomIntSource = randomInt,
): number[] {
  const span = rangeSpan(min, max);
  if (!Number.isFinite(count)) throw new RangeError("抽取数量必须为数字");
  const target = Math.max(0, Math.min(Math.trunc(count), span));
  const results: number[] = [];
  const seen = new Set<number>();
  while (results.length < target) {
    const value = nextInt(min, max);
    if (seen.has(value)) continue;
    seen.add(value);
    results.push(value);
  }
  return results;
}

/** 先洗牌再轮流分配，保证各组人数相差不超过 1。 */
export function createGroups<T>(
  items: readonly T[],
  groupCount: number,
  nextInt: RandomIntSource = randomInt,
): T[][] {
  if (items.length === 0) return [];
  if (!Number.isFinite(groupCount)) throw new RangeError("分组数必须为数字");
  const count = Math.max(1, Math.min(Math.trunc(groupCount), items.length));
  const groups = Array.from({ length: count }, () => [] as T[]);
  shuffle(items, nextInt).forEach((item, index) => groups[index % count]!.push(item));
  return groups;
}
