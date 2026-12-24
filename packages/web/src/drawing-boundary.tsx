import { Component, type ReactNode } from 'react';

interface DrawingBoundaryProps {
  children: ReactNode;
  onError: (error: unknown) => void;
}

export class DrawingBoundary extends Component<DrawingBoundaryProps, { hasFailed: boolean }> {
  static getDerivedStateFromError(): { hasFailed: boolean } {
    return { hasFailed: true };
  }

  override state = { hasFailed: false };

  override componentDidCatch(error: unknown): void {
    this.props.onError(error);
  }

  override render(): ReactNode {
    return this.state.hasFailed ? null : this.props.children;
  }
}
