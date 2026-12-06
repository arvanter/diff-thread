export interface WidgetOptions {
  tag: string;
  styleUrl?: string;
}

export declare function Component(options: WidgetOptions): ClassDecorator;
