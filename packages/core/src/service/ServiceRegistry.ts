import { ResourceRegistry } from "../resource/ResourceRegistry.js";
import type { ResourceOwner } from "../resource/ResourceRegistry.js";

export class ServiceRegistry {
  private readonly services = new ResourceRegistry<string>();

  public register(owner: ResourceOwner, name: string, handler: string): void {
    this.services.register(owner, name, handler);
  }

  public resolve(name: string): { owner: ResourceOwner; value: string } | undefined {
    return this.services.get(name);
  }

  public revoke(owner: ResourceOwner): void {
    this.services.revoke(owner);
  }
}
