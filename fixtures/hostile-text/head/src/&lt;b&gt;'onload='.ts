import { stamp } from 'stamps';
import { post } from '<u>not-installed</u>';

type Handlers = Record<string, () => string>;

export class Message {
  '<img src=x onerror=hacked=1>'(text: string, name = '<b>you</b>'): string {
    return post(stamp(`${text}<svg onload=hacked=4>${name}</svg>`));
  }

  '</script><script>hacked=2</script>'(handlers: Handlers = {}, name = ''): string {
    return (
      handlers['<iframe srcdoc="<script>parent.hacked=4</script>">' + name]?.() ??
      this['"><svg/onload=hacked=3>']()
    );
  }

  '"><svg/onload=hacked=3>'(): string {
    this['<img src=x onerror=hacked=1>']('{{constructor}}');

    return this['</script><script>hacked=2</script>']();
  }
}
