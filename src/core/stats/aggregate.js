/**
 * 통계 집계. DOM과 chrome.*을 모르는 순수 함수.
 */

/**
 * @typedef {Object} CategoryCount
 * @property {string} categoryId
 * @property {string} name
 * @property {number} count
 */

/**
 * 카테고리마다 저장한 항목 수를 센다. 카테고리 순서를 그대로 지킨다.
 * @param {{ categoryId: string }[]} items
 * @param {{ id: string, name: string }[]} categories
 * @returns {CategoryCount[]}
 */
export function countItemsByCategory(items, categories) {
  const counts = new Map(categories.map((category) => [category.id, 0]));
  for (const item of items) {
    if (counts.has(item.categoryId)) counts.set(item.categoryId, counts.get(item.categoryId) + 1);
  }
  return categories.map((category) => ({
    categoryId: category.id,
    name: category.name,
    count: counts.get(category.id) ?? 0,
  }));
}
