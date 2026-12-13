export interface TreeNode {
  label: string;
  children: TreeNode[];
}

export function renderNode(node: TreeNode): string {
  // Fixed: labels were inserted unescaped.
  const label = node.label.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  return `<li>${label}${renderChildren(node.children)}</li>`;
}

export function renderChildren(children: TreeNode[]): string {
  if (children.length === 0) return '';
  // Fixed: nested lists lost their class, so styling only applied to the top level.
  return `<ul class="tree">${children.map(renderNode).join('')}</ul>`;
}
