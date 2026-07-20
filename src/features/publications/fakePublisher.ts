import type { PublicationItem, PublicationMode, PublishResult, Publisher } from "./coordinator";

export class FakePublisher implements Publisher {
  readonly calls: Array<{ id: string; mode: PublicationMode }> = [];
  constructor(private readonly outcomes: PublishResult[] = [{ kind: "published", url: "fake://published" }]) {}
  async prepare(_item: PublicationItem): Promise<void> {}
  async publish(item: PublicationItem, mode: PublicationMode): Promise<PublishResult> {
    this.calls.push({ id: item.id, mode });
    return this.outcomes[Math.min(this.calls.length - 1, this.outcomes.length - 1)];
  }
}
