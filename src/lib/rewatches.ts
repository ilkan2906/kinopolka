import type { Rewatch } from "./types";

// Пересмотры тайтла хранятся массивом в поле rewatches (jsonb в базе).
// Здесь только чистые операции над списком: их удобно проверять тестами и
// переиспользовать в форме редактирования, в карточке и в истории изменений.

// Сырой список для редактирования: мусор отбрасываем, но пустые строки
// оставляем — человек только что нажал «Добавить пересмотр» и ещё не вписал
// даты, такая строка не должна исчезать.
export function rawRewatches(value: unknown): Rewatch[] {
  if (!Array.isArray(value)) return [];
  const result: Rewatch[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const raw = item as { startDate?: unknown; endDate?: unknown };
    const startDate =
      typeof raw.startDate === "string" ? raw.startDate.trim() : "";
    const endDate = typeof raw.endDate === "string" ? raw.endDate.trim() : "";
    result.push({ startDate, endDate });
  }
  return result;
}

// Список для показа и сохранения: пустые записи (без дат) не нужны — иначе в
// базе и счётчиках копились бы «пустые пересмотры».
export function normalizeRewatches(value: unknown): Rewatch[] {
  return rawRewatches(value).filter((item) => item.startDate || item.endDate);
}

// Новый пустой пересмотр добавляется в конец: человек сразу впишет даты.
export function addRewatch(list: Rewatch[] | undefined): Rewatch[] {
  return [...rawRewatches(list), { startDate: "", endDate: "" }];
}

export function updateRewatch(
  list: Rewatch[] | undefined,
  index: number,
  patch: Partial<Rewatch>,
): Rewatch[] {
  return rawRewatches(list).map((item, itemIndex) =>
    itemIndex === index ? { ...item, ...patch } : item,
  );
}

export function removeRewatch(
  list: Rewatch[] | undefined,
  index: number,
): Rewatch[] {
  return rawRewatches(list).filter((_, itemIndex) => itemIndex !== index);
}
