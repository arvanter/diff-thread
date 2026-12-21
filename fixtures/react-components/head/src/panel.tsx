export interface PanelProps {
  label: string;
}

export const Panel = ({ label }: PanelProps) => <aside>{label}</aside>;
