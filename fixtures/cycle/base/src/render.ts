export interface TreeNode {
  label: string;
  children: TreeNode[];
}

export function renderNode(node: TreeNode): string {
  return `<li>${node.label}${renderChildren(node.children)}</li>`;
}

export function renderChildren(children: TreeNode[]): string {
  if (children.length === 0) return '';
  return `<ul>${children.map(renderNode).join('')}</ul>`;
}
