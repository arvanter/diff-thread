export interface ComponentOptions {
  selector?: string;
  template?: string;
  templateUrl?: string;
  styleUrl?: string;
  styleUrls?: string[];
}

export declare function Component(options: ComponentOptions): ClassDecorator;
