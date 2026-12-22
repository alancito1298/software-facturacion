import { AsyncLocalStorage } from 'node:async_hooks';
import { Injectable } from '@nestjs/common';

export interface TenantStore {
  businessId: string;
  isAdmin: boolean;
}

@Injectable()
export class TenantContextService {
  private readonly storage = new AsyncLocalStorage<TenantStore>();

  run<T>(store: TenantStore, fn: () => T): T {
    return this.storage.run(store, fn);
  }

  getStore(): TenantStore | undefined {
    return this.storage.getStore();
  }

  getBusinessId(): string {
    const store = this.storage.getStore();
    if (!store?.businessId) {
      throw new Error('Contexto de comercio (businessId) no inicializado.');
    }
    return store.businessId;
  }

  getOptionalBusinessId(): string | undefined {
    return this.storage.getStore()?.businessId;
  }

  isAdmin(): boolean {
    return Boolean(this.storage.getStore()?.isAdmin);
  }
}
