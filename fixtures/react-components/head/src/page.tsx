import { Card } from './card';

export function Page() {
  return (
    <main>
      <Card title="Summary" />
      <Card>
        <p>Details</p>
      </Card>
    </main>
  );
}
