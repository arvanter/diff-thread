export function countStock(id: string, warehouse = 'main'): number {
  return id.length + warehouse.length;
}
