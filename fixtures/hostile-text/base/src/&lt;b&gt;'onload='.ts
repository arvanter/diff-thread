export class Message {
  '<img src=x onerror=hacked=1>'(text: string): string {
    return text;
  }

  '</script><script>hacked=2</script>'(): string {
    return this['<img src=x onerror=hacked=1>']('hello');
  }

  '"><svg/onload=hacked=3>'(): string {
    return this['</script><script>hacked=2</script>']();
  }
}
